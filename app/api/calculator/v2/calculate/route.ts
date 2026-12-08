import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import {
  runCalculationEngine,
  type CalcLineInput,
  type CostComponentInput,
  type EngineCalculationInput,
} from "@/lib/calculator/engine"
import {
  getCalcCapabilities,
  sanitizeCalculationResultForRole,
} from "@/lib/calculator/server/authAndMasking"
import {
  assertAllFormulasSafe,
  hydrateLinesWithLiveCosts,
  loadActiveEngineReferenceData,
} from "@/lib/calculator/server/calcServerService"

const dbAny = prisma as any

const calcLineSchema = z.object({
  id: z.string().optional(),
  lineType: z.enum(["item", "service", "bundle", "subscription", "fee"]).optional(),
  name: z.string().min(1).max(240),
  description: z.string().max(1000).nullable().optional(),
  productId: z.string().nullable().optional(),
  inventoryItemId: z.string().nullable().optional(),
  bomId: z.string().nullable().optional(),
  pricingModelConfigId: z.string().nullable().optional(),
  rateCardId: z.string().nullable().optional(),
  bundleId: z.string().nullable().optional(),
  subscriptionPlanId: z.string().nullable().optional(),
  pricingModel: z.enum([
    "fixed",
    "tiered",
    "time_based",
    "dimension_based",
    "bundle",
    "subscription",
    "cost_plus",
  ]),
  quantity: z.number().min(0).max(1_000_000_000),
  unitCode: z.string().max(32).optional(),
  unitPrice: z.number().min(0).max(1_000_000_000_000),
  unitCost: z.number().min(0).max(1_000_000_000_000).default(0),
  costCurrency: z.string().max(8).optional(),
  discountPercent: z.number().min(0).max(100).optional(),
  discountAmount: z.number().min(0).optional(),
  taxRateId: z.string().nullable().optional(),
  taxRatePercent: z.number().min(0).max(100).default(0),
  withholdingRateId: z.string().nullable().optional(),
  withholdingNumerator: z.number().int().min(0).max(100).nullable().optional(),
  withholdingDenominator: z.number().int().min(1).max(100).nullable().optional(),
  formulaExpression: z.string().max(1000).nullable().optional(),
  isOptional: z.boolean().optional(),
  isSelected: z.boolean().optional(),
  tierMode: z.enum(["volume", "graduated"]).optional(),
  tiers: z.array(z.any()).optional(),
  rateCard: z.any().optional(),
  duration: z.number().min(0).optional(),
  overtimeHours: z.number().min(0).optional(),
  weekendHours: z.number().min(0).optional(),
  teamSize: z.number().int().min(1).max(500).optional(),
  dimension: z.any().optional(),
  bundle: z.any().optional(),
  subscription: z.any().optional(),
  costMultiplier: z.number().min(0.01).max(100).optional(),
})

const costComponentSchema = z.object({
  id: z.string().optional(),
  code: z.string().optional(),
  name: z.string().min(1).max(200),
  layer: z.enum(["direct", "labor", "overhead", "sales_distribution", "other"]),
  subCategory: z.string().max(64).nullable().optional(),
  valueType: z.enum(["fixed", "percent", "formula"]),
  value: z.number().min(0).default(0),
  formula: z.string().max(1000).nullable().optional(),
  percentBase: z.enum(["direct_cost", "subtotal_cost", "sales_net", "sales_gross"]).optional(),
  currency: z.string().max(8).optional(),
})

const calculateRequestSchema = z.object({
  mode: z.enum(["preview", "save", "update"]).default("preview"),
  calculationId: z.string().optional(),
  title: z.string().max(240).optional(),
  code: z.string().max(64).optional(),
  status: z.enum(["draft", "calculated", "quoted", "approved", "archived"]).optional(),
  pricingModel: z.enum([
    "fixed",
    "tiered",
    "time_based",
    "dimension_based",
    "bundle",
    "subscription",
    "cost_plus",
    "mixed",
  ]),
  currency: z.string().min(3).max(8).default("TRY"),
  costCurrency: z.string().min(3).max(8).optional(),
  calculationDate: z.string().optional(),
  taxIncluded: z.boolean().optional(),
  globalDiscountPercent: z.number().min(0).max(100).optional(),
  globalDiscountAmount: z.number().min(0).optional(),
  shippingAmount: z.number().min(0).optional(),
  customerId: z.string().nullable().optional(),
  leadId: z.string().nullable().optional(),
  orderId: z.string().nullable().optional(),
  templateId: z.string().nullable().optional(),
  customerSegment: z.string().nullable().optional(),
  campaignCode: z.string().max(64).nullable().optional(),
  isFirstOrder: z.boolean().optional(),
  lines: z.array(calcLineSchema).min(1, "En az bir hesap kalemi eklemelisiniz."),
  costComponents: z.array(costComponentSchema).optional(),
  variables: z.array(z.any()).optional(),
  questionnaireAnswers: z.record(z.string(), z.unknown()).optional(),
  roundingConfig: z.any().optional(),
  notes: z.string().max(2000).nullable().optional(),
})

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = calculateRequestSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz hesaplama parametreleri.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)

    if ((data.mode === "save" || data.mode === "update") && !capabilities.canWrite) {
      return NextResponse.json(
        { error: "Hesaplama kaydetmek için yazma yetkiniz bulunmamaktadır." },
        { status: 403 }
      )
    }

    // 1. Sunucu tarafında tüm formülleri beyaz listeli ayrıştırıcıyla doğrula
    const formulasToCheck: Array<{ label: string; expr?: string | null }> = [
      ...data.lines.map((l, idx) => ({ label: `Satır #${idx + 1} (${l.name})`, expr: l.formulaExpression })),
      ...(data.costComponents || []).map((c) => ({ label: `Maliyet kalemi (${c.name})`, expr: c.formula })),
      ...(data.variables || []).map((v: any) => ({
        label: `Değişken (${v?.key || "?"})`,
        expr: v?.formulaExpression,
      })),
    ]
    const formulaCheck = assertAllFormulasSafe(formulasToCheck)
    if (!formulaCheck.valid) {
      return NextResponse.json(
        { error: formulaCheck.error, position: formulaCheck.position },
        { status: 400 }
      )
    }

    // 2. Referans tabloları yükle (kur, birim dönüşümü, kurallar, değişkenler, motor ayarları)
    const refData = await loadActiveEngineReferenceData(payload.branchId)

    // Müşteri seçiliyse segment bilgisini doğrudan DB'den çöz
    let resolvedSegment = data.customerSegment ?? null
    if (data.customerId && !resolvedSegment) {
      const cust = await dbAny.customer
        .findUnique({ where: { id: data.customerId } })
        .catch(() => null)
      if (cust?.segment) resolvedSegment = cust.segment
    }

    // 3. Maliyet+katsayı satırlarında güncel stok/BOM maliyetini sunucudan çek
    const hydratedLines = await hydrateLinesWithLiveCosts(data.lines as CalcLineInput[])

    // Maliyet yetkisi olmayan kullanıcı kaydederken stok/BOM gerçek maliyetini sunucu doldurur,
    // ancak sonucu dönerken maliyet alanları maskelenir
    const mergedVariables = [...refData.variables, ...(data.variables || [])]
    const activeCostComponents: CostComponentInput[] =
      data.costComponents && data.costComponents.length > 0
        ? (data.costComponents as CostComponentInput[])
        : []

    const engineInput: EngineCalculationInput = {
      pricingModel: data.pricingModel,
      currency: data.currency,
      costCurrency: data.costCurrency || data.currency,
      calculationDate: data.calculationDate || new Date().toISOString(),
      taxIncluded: data.taxIncluded ?? refData.settings.defaultTaxIncluded,
      globalDiscountPercent: data.globalDiscountPercent ?? 0,
      globalDiscountAmount: data.globalDiscountAmount ?? 0,
      shippingAmount: data.shippingAmount ?? 0,
      customerSegment: resolvedSegment,
      campaignCode: data.campaignCode ?? null,
      isFirstOrder: data.isFirstOrder ?? false,
      lines: hydratedLines,
      costComponents: activeCostComponents,
      variables: mergedVariables,
      rules: refData.rules,
      exchangeRates: refData.exchangeRates,
      unitConversions: refData.unitConversions,
      roundingConfig: {
        ...refData.settings.roundingConfig,
        ...(data.roundingConfig || {}),
      },
    }

    // 4. Tek gerçek kaynak: sunucu hesabı
    const engineResult = runCalculationEngine(engineInput)

    let savedCalculation: any = null

    if (data.mode === "save" || data.mode === "update") {
      const now = new Date()
      const genCode =
        data.code?.trim() ||
        `HSP-${now.getFullYear()}-${String(Date.now()).slice(-5)}`

      const persistFields = {
        userId: payload.userId,
        // v1 geriye uyumluluk kolonları
        productCost: engineResult.directCostTotal,
        totalCost: engineResult.totalCost,
        appliedProfitRate: engineResult.markupPercent,
        profitAmount: engineResult.netProfit,
        totalPrice: engineResult.grossTotal,
        finalPrice: engineResult.roundedGrandTotal,
        roundingStrategy: engineResult.roundingConfig.priceRoundingStrategy || "none",
        // v2 ek kolonlar
        schemaVersion: 2,
        code: genCode,
        title:
          data.title?.trim() ||
          `${data.lines[0]?.name || "Hesaplama"} (${data.currency})`,
        pricingModel: data.pricingModel,
        currency: engineResult.currency,
        costCurrency: engineResult.costCurrency,
        exchangeRate: engineResult.exchangeRateUsed,
        exchangeRateDate: engineResult.exchangeRateDate
          ? new Date(engineResult.exchangeRateDate)
          : null,
        customerId: data.customerId ?? null,
        leadId: data.leadId ?? null,
        orderId: data.orderId ?? null,
        branchId: payload.branchId ?? null,
        status: data.status || "calculated",
        templateId: data.templateId ?? null,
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
        campaignCode: data.campaignCode ?? null,
        isFirstOrder: Boolean(data.isFirstOrder),
        taxIncluded: Boolean(engineResult.taxIncluded),
        appliedRulesJson: JSON.stringify(engineResult.appliedRules),
        costBreakdownJson: JSON.stringify(engineResult.costLayers),
        variablesSnapshotJson: JSON.stringify(engineResult.resolvedVariables),
        questionnaireAnswersJson: data.questionnaireAnswers
          ? JSON.stringify(data.questionnaireAnswers)
          : null,
        calculationInputJson: JSON.stringify({
          pricingModel: data.pricingModel,
          currency: data.currency,
          costCurrency: data.costCurrency,
          taxIncluded: data.taxIncluded,
          globalDiscountPercent: data.globalDiscountPercent,
          globalDiscountAmount: data.globalDiscountAmount,
          shippingAmount: data.shippingAmount,
          customerSegment: resolvedSegment,
          campaignCode: data.campaignCode,
          isFirstOrder: data.isFirstOrder,
          lines: hydratedLines,
          costComponents: activeCostComponents,
          roundingConfig: engineResult.roundingConfig,
        }),
        calculationResultJson: JSON.stringify(engineResult),
        notes: data.notes ?? null,
        updatedAt: now,
      }

      if (data.mode === "update" && data.calculationId) {
        const existing = await dbAny.calculationHistory
          .findUnique({ where: { id: data.calculationId } })
          .catch(() => null)
        if (!existing) {
          return NextResponse.json({ error: "Güncellenecek hesaplama bulunamadı." }, { status: 404 })
        }
        if (existing.userId !== payload.userId && !capabilities.canManageSettings) {
          return NextResponse.json({ error: "Bu hesaplamayı güncelleme yetkiniz yok." }, { status: 403 })
        }
        savedCalculation = await dbAny.calculationHistory.update({
          where: { id: data.calculationId },
          data: {
            ...persistFields,
            code: existing.code || genCode,
            versionNo: Number(existing.versionNo || 1) + 1,
          },
        })
        await dbAny.calcLine.deleteMany({ where: { calculationId: data.calculationId } }).catch(() => null)
      } else {
        savedCalculation = await dbAny.calculationHistory.create({
          data: { ...persistFields, versionNo: 1 },
        })
      }

      // CalcLine satırlarını kaydet
      const calcId = savedCalculation.id
      for (let idx = 0; idx < hydratedLines.length; idx++) {
        const inp = hydratedLines[idx]
        const res = engineResult.lines[idx]
        await dbAny.calcLine.create({
          data: {
            calculationId: calcId,
            sortOrder: idx + 1,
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
            targetUnitCode: inp.dimension?.targetUnitCode ?? null,
            unitConversionFactor: inp.dimension?.unitConversionFactor ?? 1,
            width: inp.dimension?.width ?? null,
            length: inp.dimension?.length ?? null,
            height: inp.dimension?.height ?? null,
            wasteFactorPercent: inp.dimension?.wasteFactorPercent ?? 0,
            duration: inp.duration ?? null,
            durationUnit: inp.rateCard?.billingUnit ?? null,
            overtimeHours: inp.overtimeHours ?? 0,
            weekendHours: inp.weekendHours ?? 0,
            teamSize: inp.teamSize ?? 1,
            unitPrice: res?.effectiveUnitPrice ?? inp.unitPrice,
            unitCost: inp.unitCost,
            costCurrency: inp.costCurrency || engineResult.costCurrency,
            discountPercent: inp.discountPercent ?? 0,
            discountAmount: inp.discountAmount ?? 0,
            taxRateId: inp.taxRateId ?? null,
            taxRatePercent: inp.taxRatePercent ?? 0,
            withholdingRateId: inp.withholdingRateId ?? null,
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

      // Uygulanan kuralların kullanım sayacını artır
      for (const trace of engineResult.appliedRules) {
        if (trace.applied && trace.ruleId) {
          const ruleRow = refData.rawRules.find((r: any) => r.id === trace.ruleId)
          if (ruleRow) {
            await dbAny.pricingRule
              .update({
                where: { id: trace.ruleId },
                data: { appliedCount: Number(ruleRow.appliedCount || 0) + 1 },
              })
              .catch(() => null)
          }
        }
      }

      // Şablon kullanım sayacını artır
      if (data.templateId) {
        const tmpl = refData.templates.find((t: any) => t.id === data.templateId)
        if (tmpl) {
          await dbAny.calcTemplate
            .update({
              where: { id: data.templateId },
              data: { usageCount: Number(tmpl.usageCount || 0) + 1 },
            })
            .catch(() => null)
        }
      }

      await createAuditLog({
        userId: payload.userId,
        action: data.mode === "update" ? "CALCULATOR_V2_UPDATE" : "CALCULATOR_V2_SAVE",
        resource: "hesaplama",
        resourceId: calcId,
        details: {
          code: savedCalculation.code,
          pricingModel: data.pricingModel,
          currency: engineResult.currency,
          grandTotal: engineResult.roundedGrandTotal,
          lineCount: hydratedLines.length,
        },
      })
    }

    const safeResult = sanitizeCalculationResultForRole(
      engineResult,
      capabilities.canViewCostAndMargin
    )

    return NextResponse.json({
      result: safeResult,
      savedId: savedCalculation?.id ?? null,
      savedCode: savedCalculation?.code ?? null,
      versionNo: savedCalculation?.versionNo ?? null,
    })
  } catch (error) {
    console.error("[calculator/v2/calculate] Error:", error)
    return NextResponse.json(
      { error: "Hesaplama sırasında sunucu hatası oluştu." },
      { status: 500 }
    )
  }
}
