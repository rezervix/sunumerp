/**
 * Hesaplama ve Teklif Motoru v2 (Parça 2) — Teklif Yaşam Döngüsü Sunucu Servisi
 *
 * - Değiştirilemez sürümleme (v1, v2, v3...) ve eski sürümden revizyon başlatma
 * - Ayarlanabilir marj/iskonto eşiği ile iç onay akışı + bildirimler
 * - A/B/C alternatif senaryolar
 * - Süreli, tahmin edilemez CSPRNG müşteri onay token'ı + müşteri onayı kaydı
 * - PDF arşivi ve e-posta adaptörü
 * - Onaylı sürümden Sipariş / Fatura Taslağı / Proje / Üretim İş Emri / Abonelik Planı dönüşümü (idempotent)
 * - CRM Fırsat (Lead) çift yönlü senkronizasyon
 */

import crypto from "crypto"
import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { createNotification } from "@/lib/services/notificationService"
import { DemoDbEDocumentProvider } from "@/lib/logistics/providers/efatura-irsaliye"
import { createWorkOrderFromDb } from "@/lib/services/productionWorkOrderServerDb"
import {
  formatQuotePdfCode,
  normalizeQuoteStatus,
  roundDecimal,
  roundMoney,
  runCalculationEngine,
  safeDiv,
  type CalcLineInput,
  type EngineCalculationInput,
  type EngineCalculationResult,
} from "../engine"
import {
  hydrateLinesWithLiveCosts,
  loadActiveEngineReferenceData,
} from "./calcServerService"
import type { AuthPayload } from "@/lib/auth/server-permission"

const dbAny = prisma as any

function safeParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback
  if (typeof raw !== "string") return raw as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function maskClientIp(rawIp: string | null | undefined): string {
  if (!rawIp) return "gizli"
  const clean = rawIp.trim()
  const hash = crypto.createHash("sha256").update(clean).digest("hex").slice(0, 10)
  if (clean.includes(".")) {
    const parts = clean.split(".")
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.* (#${hash})`
  }
  return `ip-mask-#${hash}`
}

export async function getPart2EnginePolicy(branchId?: string | null) {
  const rows: any[] = (await dbAny.calcEngineSetting.findMany({})) || []
  const matched =
    (branchId ? rows.find((r) => r.branchId === branchId) : null) ||
    rows.find((r) => !r.branchId) ||
    rows[0] ||
    null

  return {
    approvalMinMarginPct: Number(matched?.approvalMinMarginPct ?? matched?.defaultMarginWarningPercent ?? 18),
    approvalDiscountThresholdPct: Number(matched?.approvalDiscountThresholdPct ?? 15),
    approverRoleNames: safeParse<string[]>(
      matched?.approverRoleNamesJson,
      ["Super Admin", "Şube Müdürü", "Muhasebe & Finans"]
    ),
    approverUserIds: safeParse<string[]>(matched?.approverUserIdsJson, []),
    defaultValidityDays: Number(matched?.defaultValidityDays ?? 15),
    expiryWarningDaysBefore: Number(matched?.expiryWarningDaysBefore ?? 3),
    followUpReminderDays: Number(matched?.followUpReminderDays ?? 4),
    autoCreateInvoiceOnConvert: Boolean(matched?.autoCreateInvoiceOnConvert ?? false),
    defaultTermsTemplateId: matched?.defaultTermsTemplateId ?? null,
  }
}

export async function logQuoteActivity(params: {
  calculationId: string
  quoteGroupId?: string | null
  versionNo?: number
  eventType: string
  actorType?: "user" | "customer" | "system_cron"
  actorId?: string | null
  actorName?: string | null
  summary: string
  metadata?: Record<string, any>
  ipMasked?: string | null
}) {
  try {
    await dbAny.quoteActivityLog.create({
      data: {
        calculationId: params.calculationId,
        quoteGroupId: params.quoteGroupId ?? null,
        versionNo: params.versionNo ?? 1,
        eventType: params.eventType,
        actorType: params.actorType ?? "user",
        actorId: params.actorId ?? null,
        actorName: params.actorName ?? null,
        summary: params.summary,
        metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
        ipMasked: params.ipMasked ?? null,
      },
    })
  } catch (err) {
    console.error("[quoteActivityLog] Error:", err)
  }
}

/**
 * Teklif tutar ve durumunu bağlı CRM Fırsat (Lead) kaydına geri yazar.
 */
export async function syncQuoteToCrmLead(params: {
  leadId?: string | null
  calculationId: string
  quoteCode: string
  status: string
  grandTotal: number
}) {
  if (!params.leadId) return
  try {
    const existing = await dbAny.lead.findUnique({ where: { id: params.leadId } }).catch(() => null)
    if (!existing) return

    const leadStatusMap: Record<string, string | undefined> = {
      sent: "contacted",
      customer_pending: "qualified",
      approved: "qualified",
      converted: "qualified",
      rejected: "lost",
    }
    const nextLeadStatus = leadStatusMap[params.status]

    await dbAny.lead.update({
      where: { id: params.leadId },
      data: {
        amount: roundMoney(params.grandTotal),
        lastQuoteId: params.calculationId,
        lastQuoteCode: params.quoteCode,
        lastQuoteStatus: params.status,
        lastQuoteAmount: roundMoney(params.grandTotal),
        ...(nextLeadStatus ? { status: nextLeadStatus } : {}),
        updatedAt: new Date(),
      },
    })
  } catch (err) {
    console.error("[syncQuoteToCrmLead] Error:", err)
  }
}

/**
 * Onaycı kullanıcı ID'lerini ayarlardan (roller + seçili kullanıcılar) çözer.
 */
export async function resolveApproverUserIds(branchId?: string | null): Promise<string[]> {
  const policy = await getPart2EnginePolicy(branchId)
  const ids = new Set<string>(policy.approverUserIds || [])
  try {
    const [ubrs, roles] = await Promise.all([
      dbAny.userBranchRole.findMany({}).catch(() => []),
      dbAny.role.findMany({}).catch(() => []),
    ])
    const roleNameById = new Map<string, string>(
      (roles || []).map((r: any) => [r.id, String(r.name || "").toLocaleLowerCase("tr-TR")])
    )
    const allowedRoles = new Set(policy.approverRoleNames.map((r) => r.toLocaleLowerCase("tr-TR")))
    for (const u of ubrs || []) {
      const rName = roleNameById.get(u.roleId)
      if (rName && allowedRoles.has(rName)) ids.add(u.userId)
    }
  } catch {
    // ignore
  }
  if (ids.size === 0) ids.add("user-admin")
  return Array.from(ids)
}

/**
 * Bir hesaplama sonucunun ayarlanabilir marj veya iskonto eşiği nedeniyle iç onay gerektirip
 * gerektirmediğini denetler.
 */
export function evaluateApprovalNeed(
  result: EngineCalculationResult,
  policy: { approvalMinMarginPct: number; approvalDiscountThresholdPct: number }
) {
  const effectiveDiscountPct = roundDecimal(
    safeDiv(result.totalDiscount * 100, result.subtotalBeforeDiscounts, 0),
    2
  )
  const lowMargin = result.marginPercent < policy.approvalMinMarginPct
  const highDiscount = effectiveDiscountPct > policy.approvalDiscountThresholdPct

  const requiresApproval = lowMargin || highDiscount
  const triggerType: "low_margin" | "high_discount" | "both" | "none" =
    lowMargin && highDiscount
      ? "both"
      : lowMargin
        ? "low_margin"
        : highDiscount
          ? "high_discount"
          : "none"

  return {
    requiresApproval,
    triggerType,
    currentMarginPct: result.marginPercent,
    currentDiscountPct: effectiveDiscountPct,
  }
}

/**
 * Yeni değiştirilemez teklif sürümü (v1, v2, v3...) oluşturur.
 * Eski sürümleri salt okunur/kilitli işaretler; mevcut sürüm geçmişini asla silmez.
 */
export async function createImmutableQuoteVersion(params: {
  payload: AuthPayload
  sourceCalculationId?: string | null
  revisionReason?: string | null
  title: string
  status?: string
  validUntil?: string | null
  termsTemplateId?: string | null
  termsTextSnapshot?: string | null
  customerId?: string | null
  leadId?: string | null
  templateId?: string | null
  notes?: string | null
  clientSyncId?: string | null
  syncedFromOffline?: boolean
  offlineClientTotal?: number | null
  engineInput: Omit<EngineCalculationInput, "exchangeRates" | "unitConversions" | "rules">
}) {
  const refData = await loadActiveEngineReferenceData(params.payload.branchId)
  const policy = await getPart2EnginePolicy(params.payload.branchId)
  const hydratedLines = await hydrateLinesWithLiveCosts(params.engineInput.lines as CalcLineInput[])

  // Müşteri segmentini çöz
  let segment = params.engineInput.customerSegment ?? null
  if (params.customerId && !segment) {
    const c = await dbAny.customer.findUnique({ where: { id: params.customerId } }).catch(() => null)
    if (c?.segment) segment = c.segment
  }

  const fullInput: EngineCalculationInput = {
    ...params.engineInput,
    customerSegment: segment,
    lines: hydratedLines,
    variables: [...refData.variables, ...(params.engineInput.variables || [])],
    rules: refData.rules,
    exchangeRates: refData.exchangeRates,
    unitConversions: refData.unitConversions,
    roundingConfig: {
      ...refData.settings.roundingConfig,
      ...(params.engineInput.roundingConfig || {}),
    },
  }

  const engineResult = runCalculationEngine(fullInput)

  // Sürüm grubu & numarası belirleme
  let quoteGroupId = `qgrp-${crypto.randomUUID()}`
  let quoteNumber = `TKL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`
  let nextVersionNo = 1
  let parentVersionId: string | null = null

  if (params.sourceCalculationId) {
    const src = await dbAny.calculationHistory
      .findUnique({ where: { id: params.sourceCalculationId } })
      .catch(() => null)
    if (src) {
      parentVersionId = src.id
      quoteGroupId = src.quoteGroupId || `qgrp-${src.id}`
      quoteNumber = src.quoteNumber || src.code || quoteNumber

      // Eski kayda quoteGroupId yoksa geriye dönük bağla
      if (!src.quoteGroupId) {
        await dbAny.calculationHistory
          .update({
            where: { id: src.id },
            data: { quoteGroupId, quoteNumber, isLocked: true, isLatestVersion: false },
          })
          .catch(() => null)
      }

      const siblings: any[] =
        (await dbAny.calculationHistory.findMany({ where: { quoteGroupId } }).catch(() => [])) || []
      const maxVer = siblings.reduce((m, s) => Math.max(m, Number(s.versionNo || 1)), Number(src.versionNo || 1))
      nextVersionNo = maxVer + 1

      // Önceki tüm sürümleri pasif/salt okunur kilitle
      for (const sib of siblings) {
        await dbAny.calculationHistory
          .update({
            where: { id: sib.id },
            data: { isLatestVersion: false, isLocked: true },
          })
          .catch(() => null)
      }
    }
  }

  // Onay eşiği değerlendirmesi
  const approvalCheck = evaluateApprovalNeed(engineResult, policy)
  let finalStatus = normalizeQuoteStatus(params.status || "draft")
  if (
    approvalCheck.requiresApproval &&
    (finalStatus === "sent" || finalStatus === "customer_pending" || finalStatus === "pending_approval")
  ) {
    finalStatus = "pending_approval"
  }

  const now = new Date()
  const validUntilDate = params.validUntil
    ? new Date(params.validUntil)
    : new Date(now.getTime() + policy.defaultValidityDays * 86400000)

  // Şart & koşul metni anlık görüntüsü
  let termsSnapshot = params.termsTextSnapshot ?? null
  let termsId = params.termsTemplateId ?? policy.defaultTermsTemplateId
  if (!termsSnapshot && termsId) {
    const tmpl = await dbAny.quoteTermsTemplate.findUnique({ where: { id: termsId } }).catch(() => null)
    if (tmpl?.bodyText) termsSnapshot = tmpl.bodyText
  }

  const serverRecalcDelta =
    typeof params.offlineClientTotal === "number"
      ? roundMoney(engineResult.roundedGrandTotal - params.offlineClientTotal)
      : null

  const actorUser = await dbAny.user.findUnique({ where: { id: params.payload.userId } }).catch(() => null)
  const actorName = actorUser?.fullName || params.payload.username || "Kullanıcı"

  const versionCode = `${quoteNumber}-v${nextVersionNo}`
  const created = await dbAny.calculationHistory.create({
    data: {
      userId: params.payload.userId,
      productCost: engineResult.directCostTotal,
      totalCost: engineResult.totalCost,
      appliedProfitRate: engineResult.markupPercent,
      profitAmount: engineResult.netProfit,
      totalPrice: engineResult.grossTotal,
      finalPrice: engineResult.roundedGrandTotal,
      roundingStrategy: engineResult.roundingConfig.priceRoundingStrategy || "none",
      schemaVersion: 2,
      code: versionCode,
      quoteGroupId,
      quoteNumber,
      parentVersionId,
      revisionReason: params.revisionReason?.trim() || (nextVersionNo === 1 ? "İlk teklif sürümü" : `v${nextVersionNo} revizyonu`),
      createdByName: actorName,
      isLatestVersion: true,
      isLocked: false,
      isLatestApproved: false,
      title: params.title.trim() || `${quoteNumber} Teklifi`,
      pricingModel: params.engineInput.pricingModel,
      currency: engineResult.currency,
      costCurrency: engineResult.costCurrency,
      exchangeRate: engineResult.exchangeRateUsed,
      exchangeRateDate: engineResult.exchangeRateDate ? new Date(engineResult.exchangeRateDate) : null,
      customerId: params.customerId ?? null,
      leadId: params.leadId ?? null,
      branchId: params.payload.branchId ?? null,
      status: finalStatus,
      templateId: params.templateId ?? null,
      versionNo: nextVersionNo,
      validUntil: validUntilDate,
      termsTemplateId: termsId ?? null,
      termsTextSnapshot: termsSnapshot,
      subtotalAmount: engineResult.subtotalBeforeDiscounts,
      discountAmount: engineResult.totalDiscount,
      taxAmount: engineResult.taxTotal,
      withholdingAmount: engineResult.withholdingBuyerVatTotal,
      grandTotal: engineResult.roundedGrandTotal,
      grossProfit: engineResult.grossProfit,
      netProfit: engineResult.netProfit,
      marginPercent: engineResult.marginPercent,
      markupPercent: engineResult.markupPercent,
      marginWarning: engineResult.marginStatus !== "healthy",
      campaignCode: params.engineInput.campaignCode ?? null,
      isFirstOrder: Boolean(params.engineInput.isFirstOrder),
      taxIncluded: Boolean(engineResult.taxIncluded),
      appliedRulesJson: JSON.stringify(engineResult.appliedRules),
      costBreakdownJson: JSON.stringify(engineResult.costLayers),
      variablesSnapshotJson: JSON.stringify(engineResult.resolvedVariables),
      calculationInputJson: JSON.stringify({
        ...params.engineInput,
        customerSegment: segment,
        lines: hydratedLines,
      }),
      calculationResultJson: JSON.stringify(engineResult),
      notes: params.notes ?? null,
      clientSyncId: params.clientSyncId ?? null,
      syncedFromOffline: Boolean(params.syncedFromOffline),
      offlineClientTotal: params.offlineClientTotal ?? null,
      serverRecalcDelta,
      updatedAt: now,
    },
  })

  // Satırları oluştur
  for (let i = 0; i < hydratedLines.length; i++) {
    const inp = hydratedLines[i]
    const res = engineResult.lines[i]
    await dbAny.calcLine.create({
      data: {
        calculationId: created.id,
        sortOrder: i + 1,
        lineType: inp.lineType || "item",
        name: inp.name,
        description: inp.description ?? null,
        productId: inp.productId ?? null,
        inventoryItemId: inp.inventoryItemId ?? null,
        bomId: inp.bomId ?? null,
        pricingModelConfigId: inp.pricingModelConfigId ?? null,
        rateCardId: inp.rateCardId ?? null,
        bundleId: inp.bundleId ?? null,
        subscriptionPlanId: inp.subscriptionPlanId ?? null,
        pricingModel: inp.pricingModel,
        quantity: inp.quantity,
        unitCode: res?.unitCode || inp.unitCode || "ADET",
        unitPrice: res?.effectiveUnitPrice ?? inp.unitPrice,
        unitCost: inp.unitCost,
        costCurrency: inp.costCurrency || engineResult.costCurrency,
        discountPercent: inp.discountPercent ?? 0,
        discountAmount: inp.discountAmount ?? 0,
        taxRatePercent: inp.taxRatePercent ?? 0,
        withholdingNumerator: inp.withholdingNumerator ?? null,
        withholdingDenominator: inp.withholdingDenominator ?? null,
        formulaExpression: inp.formulaExpression ?? null,
        isOptional: Boolean(inp.isOptional),
        isSelected: inp.isSelected !== false,
        lineNetAmount: res?.netAmount ?? 0,
        lineDiscountAmount: res?.lineDiscountAmount ?? 0,
        lineTaxAmount: res?.taxAmount ?? 0,
        lineWithholdingAmount: res?.withholdingBuyerVat ?? 0,
        lineGrossAmount: res?.grossAmount ?? 0,
        lineCostTotal: res?.directCostInSaleCurrency ?? 0,
        lineProfit: res?.lineProfit ?? 0,
        lineMarginPercent: res?.lineMarginPercent ?? 0,
        metadataJson: JSON.stringify(res?.modelDetails || {}),
      },
    })
  }

  // Onay talebi otomatik oluştur (gerekiyorsa ve pending_approval ise)
  let approvalRequest: any = null
  if (finalStatus === "pending_approval") {
    approvalRequest = await createQuoteApprovalRequest({
      calculation: created,
      requestedById: params.payload.userId,
      requestedByName: actorName,
      triggerType: approvalCheck.triggerType === "none" ? "manual" : approvalCheck.triggerType,
      currentMarginPct: approvalCheck.currentMarginPct,
      currentDiscountPct: approvalCheck.currentDiscountPct,
      policy,
      reason: params.revisionReason || "Eşik kontrolü nedeniyle yönetici onayı gerekiyor.",
    })
  }

  await logQuoteActivity({
    calculationId: created.id,
    quoteGroupId,
    versionNo: nextVersionNo,
    eventType: nextVersionNo === 1 ? "quote_created" : "version_created",
    actorId: params.payload.userId,
    actorName,
    summary:
      nextVersionNo === 1
        ? `${quoteNumber} v1 oluşturuldu (${formatQuotePdfCode(quoteNumber, nextVersionNo)}).`
        : `${quoteNumber} v${nextVersionNo} revizyonu oluşturuldu: ${created.revisionReason}`,
  })

  await syncQuoteToCrmLead({
    leadId: params.leadId,
    calculationId: created.id,
    quoteCode: versionCode,
    status: finalStatus,
    grandTotal: engineResult.roundedGrandTotal,
  })

  await createAuditLog({
    userId: params.payload.userId,
    action: nextVersionNo === 1 ? "QUOTE_VERSION_CREATE" : "QUOTE_REVISION_CREATE",
    resource: "hesaplama",
    resourceId: created.id,
    details: { quoteNumber, versionNo: nextVersionNo, status: finalStatus, grandTotal: engineResult.roundedGrandTotal },
  })

  return {
    calculation: created,
    engineResult,
    approvalCheck,
    approvalRequest,
    serverRecalcDelta,
  }
}

export async function createQuoteApprovalRequest(params: {
  calculation: any
  requestedById: string
  requestedByName: string
  triggerType: "low_margin" | "high_discount" | "both" | "manual"
  currentMarginPct: number
  currentDiscountPct: number
  policy: { approvalMinMarginPct: number; approvalDiscountThresholdPct: number }
  reason?: string
}) {
  // Aynı sürüm için açık talep varsa yenisini açma
  const existing: any[] =
    (await dbAny.quoteApprovalRequest
      .findMany({ where: { calculationId: params.calculation.id, status: "pending" } })
      .catch(() => [])) || []
  if (existing.length > 0) return existing[0]

  const req = await dbAny.quoteApprovalRequest.create({
    data: {
      calculationId: params.calculation.id,
      quoteGroupId: params.calculation.quoteGroupId ?? null,
      quoteNumber: params.calculation.quoteNumber || params.calculation.code,
      versionNo: Number(params.calculation.versionNo || 1),
      requestedById: params.requestedById,
      requestedByName: params.requestedByName,
      reason: params.reason || null,
      triggerType: params.triggerType,
      currentMarginPct: params.currentMarginPct,
      currentDiscountPct: params.currentDiscountPct,
      thresholdSnapshotJson: JSON.stringify(params.policy),
      status: "pending",
    },
  })

  // Onaycılara bildirim gönder (mevcut notificationService)
  const approvers = await resolveApproverUserIds(params.calculation.branchId)
  for (const approverId of approvers) {
    await createNotification({
      userId: approverId,
      title: `Teklif Onayı Bekliyor: ${params.calculation.quoteNumber || params.calculation.code} v${params.calculation.versionNo || 1}`,
      message: `${params.requestedByName} tarafından oluşturulan teklif (${params.triggerType === "low_margin" ? "marj eşiği altı" : params.triggerType === "high_discount" ? "iskonto eşiği üstü" : "marj & iskonto eşiği"}) yönetici onayınızı bekliyor.`,
      type: "warning",
      moduleType: "hesaplama",
      link: `/dashboard/hesaplama-araci?calcId=${params.calculation.id}`,
    }).catch(() => null)
  }

  return req
}

/**
 * Onaylı sürümü satış akışına dönüştürür (Order / E-Fatura Taslağı / Proje / İş Emri / Abonelik Planı).
 * İdempotent anahtar ile çift dönüşümü kesin olarak engeller.
 */
export async function convertApprovedQuote(params: {
  calculationId: string
  targets: Array<"order" | "invoice_draft" | "project" | "work_order" | "subscription_schedule">
  payload: AuthPayload
  branchId: string
}) {
  const calc = await dbAny.calculationHistory.findUnique({ where: { id: params.calculationId } })
  if (!calc) throw new Error("Teklif kaydı bulunamadı.")

  const st = normalizeQuoteStatus(calc.status)
  if (st !== "approved" && st !== "converted" && !calc.isLatestApproved) {
    throw new Error("Yalnızca ONAYLANMIŞ teklif sürümleri satış akışına dönüştürülebilir.")
  }

  const lines: any[] =
    (await dbAny.calcLine
      .findMany({ where: { calculationId: calc.id }, orderBy: { sortOrder: "asc" } })
      .catch(() => [])) || []

  const customer = calc.customerId
    ? await dbAny.customer.findUnique({ where: { id: calc.customerId } }).catch(() => null)
    : null

  const existingLogs: any[] =
    (await dbAny.quoteConversionLog.findMany({ where: { calculationId: calc.id } }).catch(() => [])) || []
  const existingByTarget = new Map<string, any>(existingLogs.map((l) => [l.targetType, l]))

  const createdTargets: Array<{ targetType: string; entityId: string; referenceNo: string; alreadyExisted: boolean }> = []
  const patchCalc: Record<string, any> = {}

  for (const target of params.targets) {
    const idempotencyKey = `${calc.id}:${target}`
    const prev = existingByTarget.get(target)
    if (prev) {
      createdTargets.push({
        targetType: target,
        entityId: prev.targetEntityId,
        referenceNo: prev.targetReferenceNo || prev.targetEntityId,
        alreadyExisted: true,
      })
      continue
    }

    if (target === "order") {
      const orderNo = `ORD-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`
      const order = await dbAny.order.create({
        data: {
          branchId: params.branchId,
          customerId: calc.customerId ?? null,
          orderNumber: orderNo,
          title: `${calc.title || calc.quoteNumber} (${formatQuotePdfCode(calc.quoteNumber || calc.code, calc.versionNo || 1)})`,
          description: `Hesaplama/Teklif Motorundan dönüştürüldü. Teklif ID: ${calc.id}`,
          orderType: calc.pricingModel || "quote_conversion",
          quantity: Math.max(1, Math.round(lines.reduce((s, l) => s + Number(l.quantity || 1), 0))),
          priority: "normal",
          status: "approved",
          paymentStatus: "unpaid",
          totalAmount: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
          customerName: customer?.name ?? null,
          companyName: customer?.company ?? null,
          customerPhone: customer?.phone ?? null,
        },
      })
      patchCalc.convertedOrderId = order.id
      patchCalc.orderId = order.id
      await dbAny.quoteConversionLog.create({
        data: {
          calculationId: calc.id,
          quoteGroupId: calc.quoteGroupId ?? null,
          versionNo: Number(calc.versionNo || 1),
          targetType: "order",
          idempotencyKey,
          targetEntityId: order.id,
          targetReferenceNo: orderNo,
          mappedLinesJson: JSON.stringify(lines.map((l) => ({ name: l.name, qty: l.quantity, net: l.lineNetAmount }))),
          convertedById: params.payload.userId,
        },
      })
      createdTargets.push({ targetType: "order", entityId: order.id, referenceNo: orderNo, alreadyExisted: false })
    }

    if (target === "invoice_draft") {
      const provider = new DemoDbEDocumentProvider()
      const eDocRes = await provider.submitEDocument({
        documentType: "EFATURA",
        relatedOrderNo: calc.quoteNumber || calc.code || calc.id,
        receiverTitle: customer?.company || customer?.name || "Kurumsal Müşteri",
        receiverVknTckn: customer?.tckn || "1111111111",
        lines: lines.map((l, idx) => ({
          sku: l.productId || l.inventoryItemId || `KALEM-${idx + 1}`,
          name: l.name,
          quantity: Number(l.quantity || 1),
          unit: l.unitCode || "ADET",
          unitPrice: Number(l.unitPrice || 0),
          vatRate: Number(l.taxRatePercent || 0),
        })),
      })
      // Finans beklenen tahsilat taslağı (mevcut Finance tablosu)
      await dbAny.finance
        .create({
          data: {
            branchId: params.branchId,
            type: "EXPECTED_PAYMENT",
            amount: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
            category: "Teklif Tahsilatı",
            description: `${calc.quoteNumber || calc.code} v${calc.versionNo || 1} — E-Belge: ${eDocRes.documentNo}`,
            status: "pending",
            date: new Date(),
          },
        })
        .catch(() => null)

      patchCalc.convertedInvoiceDocNo = eDocRes.documentNo
      await dbAny.quoteConversionLog.create({
        data: {
          calculationId: calc.id,
          quoteGroupId: calc.quoteGroupId ?? null,
          versionNo: Number(calc.versionNo || 1),
          targetType: "invoice_draft",
          idempotencyKey,
          targetEntityId: eDocRes.ettnUuid,
          targetReferenceNo: eDocRes.documentNo,
          mappedLinesJson: JSON.stringify(lines.map((l) => ({ name: l.name, net: l.lineNetAmount, vat: l.lineTaxAmount }))),
          convertedById: params.payload.userId,
        },
      })
      createdTargets.push({ targetType: "invoice_draft", entityId: eDocRes.ettnUuid, referenceNo: eDocRes.documentNo, alreadyExisted: false })
    }

    if (target === "project") {
      const proj = await dbAny.project.create({
        data: {
          branchId: params.branchId,
          name: `${calc.title || calc.quoteNumber} Projesi`,
          description: `Teklif ${calc.quoteNumber || calc.code} v${calc.versionNo || 1} onayından oluşturuldu.`,
          status: "active",
          progress: 0,
          startDate: new Date(),
          customerNotes: customer?.company || customer?.name || null,
        },
      })
      patchCalc.convertedProjectId = proj.id
      await dbAny.quoteConversionLog.create({
        data: {
          calculationId: calc.id,
          quoteGroupId: calc.quoteGroupId ?? null,
          versionNo: Number(calc.versionNo || 1),
          targetType: "project",
          idempotencyKey,
          targetEntityId: proj.id,
          targetReferenceNo: proj.name,
          convertedById: params.payload.userId,
        },
      })
      createdTargets.push({ targetType: "project", entityId: proj.id, referenceNo: proj.name, alreadyExisted: false })
    }

    if (target === "work_order") {
      const bomLine = lines.find((l) => l.inventoryItemId || l.bomId)
      if (!bomLine?.inventoryItemId) {
        throw new Error("Üretim iş emri oluşturmak için onaylı üretim BOM'una bağlı stok kalemi bulunamadı.")
      }
      const wo = await createWorkOrderFromDb({
        itemId: bomLine.inventoryItemId,
        plannedQuantity: Math.max(1, Number(bomLine.quantity || 1)),
        bomId: bomLine.bomId || undefined,
        notes: `Teklif ${calc.quoteNumber || calc.code} v${calc.versionNo || 1} dönüşümü`,
      })
      const woId = String((wo as any)?.id || (wo as any)?.workOrder?.id || "")
      const woNo = String((wo as any)?.workOrderNo || (wo as any)?.workOrder?.workOrderNo || woId)
      patchCalc.convertedWorkOrderId = woId
      await dbAny.quoteConversionLog.create({
        data: {
          calculationId: calc.id,
          quoteGroupId: calc.quoteGroupId ?? null,
          versionNo: Number(calc.versionNo || 1),
          targetType: "work_order",
          idempotencyKey,
          targetEntityId: woId,
          targetReferenceNo: woNo,
          convertedById: params.payload.userId,
        },
      })
      createdTargets.push({ targetType: "work_order", entityId: woId, referenceNo: woNo, alreadyExisted: false })
    }

    if (target === "subscription_schedule") {
      const parsedRes = safeParse<any>(calc.calculationResultJson, null)
      const subSummary = parsedRes?.subscriptionSummary
      const subLine = lines.find((l) => l.pricingModel === "subscription") || lines[0]
      const periodMonths = Number(subSummary?.periodMonths || 1)
      const startDate = new Date()
      const nextBillingDate = new Date(startDate)
      nextBillingDate.setMonth(nextBillingDate.getMonth() + periodMonths)

      const sched = await dbAny.subscriptionBillingSchedule.create({
        data: {
          calculationId: calc.id,
          quoteNumber: calc.quoteNumber || calc.code,
          customerId: calc.customerId ?? null,
          planName: subLine?.name || calc.title || "Abonelik Planı",
          billingPeriod: subSummary?.billingPeriod || "monthly",
          periodMonths,
          recurringAmount: Number(subSummary?.recurringTotal ?? calc.grandTotal ?? 0),
          setupFee: Number(subSummary?.setupFee ?? 0),
          mrr: Number(subSummary?.mrr ?? 0),
          arr: Number(subSummary?.arr ?? 0),
          currency: calc.currency || "TRY",
          startDate,
          nextBillingDate,
          status: "active",
          createdById: params.payload.userId,
        },
      })
      patchCalc.convertedSubscriptionScheduleId = sched.id
      await dbAny.quoteConversionLog.create({
        data: {
          calculationId: calc.id,
          quoteGroupId: calc.quoteGroupId ?? null,
          versionNo: Number(calc.versionNo || 1),
          targetType: "subscription_schedule",
          idempotencyKey,
          targetEntityId: sched.id,
          targetReferenceNo: `ABN-${sched.id.slice(0, 8)}`,
          convertedById: params.payload.userId,
        },
      })
      createdTargets.push({
        targetType: "subscription_schedule",
        entityId: sched.id,
        referenceNo: `ABN-${sched.id.slice(0, 8)}`,
        alreadyExisted: false,
      })
    }
  }

  const now = new Date()
  const updatedCalc = await dbAny.calculationHistory.update({
    where: { id: calc.id },
    data: {
      ...patchCalc,
      status: "converted",
      isLocked: true,
      convertedAt: calc.convertedAt || now,
      updatedAt: now,
    },
  })

  await logQuoteActivity({
    calculationId: calc.id,
    quoteGroupId: calc.quoteGroupId,
    versionNo: Number(calc.versionNo || 1),
    eventType: "quote_converted",
    actorId: params.payload.userId,
    actorName: params.payload.username,
    summary: `Teklif satış akışına dönüştürüldü: ${createdTargets.map((t) => `${t.targetType}(${t.referenceNo})`).join(", ")}`,
    metadata: { targets: createdTargets },
  })

  await syncQuoteToCrmLead({
    leadId: calc.leadId,
    calculationId: calc.id,
    quoteCode: calc.quoteNumber || calc.code || calc.id,
    status: "converted",
    grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
  })

  await createAuditLog({
    userId: params.payload.userId,
    action: "QUOTE_CONVERT_TO_SALES",
    resource: "hesaplama",
    resourceId: calc.id,
    details: { targets: createdTargets },
  })

  return { calculation: updatedCalc, convertedTargets: createdTargets }
}
