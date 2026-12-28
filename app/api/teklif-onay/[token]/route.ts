/**
 * Herkese Açık, Süreli ve Tahmin Edilemez Müşteri Teklif Onayı API'si
 *
 * GÜVENLİK VE GİZLİLİK:
 * - Kimlik doğrulamasız çalışır ancak yalnızca CSPRNG 192-bit token ile erişilir.
 * - Rate limiter (mevcut `lib/security/rateLimiter.ts`) uygulanır.
 * - Maliyet, kâr, marj, markup ve şirket içi notlar ASLA yanıt gövdesine girmez.
 * - Süresi dolmuş veya iptal edilmiş bağlantılarda HTTP 410 GONE döner.
 * - IP adresi mevcut gizlilik kalıbına göre maskelenip karma özeti ile saklanır.
 */

import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { BRAND_CONFIG } from "@/lib/config/brand"
import { checkRateLimit, resolveRequestClientIp } from "@/lib/security/rateLimiter"
import { createNotification } from "@/lib/services/notificationService"
import { formatQuotePdfCode } from "@/lib/calculator/engine"
import {
  logQuoteActivity,
  maskClientIp,
  syncQuoteToCrmLead,
} from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const responseSchema = z.object({
  action: z.enum(["accepted", "rejected", "revision_requested"]),
  selectedScenarioId: z.string().nullable().optional(),
  customerName: z.string().min(2, "Ad soyad en az 2 karakter olmalıdır.").max(120),
  customerNote: z.string().max(1500).nullable().optional(),
  signatureDataUrl: z
    .string()
    .max(350_000)
    .refine((v) => v.startsWith("data:image/png;base64,"), "İmza geçerli PNG formatında olmalıdır.")
    .nullable()
    .optional(),
})

async function loadTokenContext(token: string) {
  const share = await dbAny.quoteShareToken.findUnique({ where: { token } }).catch(() => null)
  if (!share) return { status: 404 as const, error: "Teklif onay bağlantısı bulunamadı." }
  if (share.isRevoked) {
    return { status: 410 as const, error: "Bu teklif bağlantısı satıcı tarafından iptal edilmiştir." }
  }
  const expMs = new Date(share.expiresAt).getTime()
  if (Number.isFinite(expMs) && expMs < Date.now()) {
    return { status: 410 as const, error: "Bu teklif bağlantısının geçerlilik süresi dolmuştur." }
  }
  const calc = await dbAny.calculationHistory
    .findUnique({ where: { id: share.calculationId } })
    .catch(() => null)
  if (!calc) return { status: 404 as const, error: "Bağlı teklif kaydı bulunamadı." }

  return { status: 200 as const, share, calc }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const ip = resolveRequestClientIp(req.headers)
  const rl = checkRateLimit(`public-quote-view:${ip}`, 45, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Çok fazla istek gönderildi, lütfen kısa süre sonra tekrar deneyin." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  try {
    const { token } = await context.params
    const loaded = await loadTokenContext(token)
    if (loaded.status !== 200) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status })
    }

    const { share, calc } = loaded
    const now = new Date()

    await dbAny.quoteShareToken
      .update({
        where: { id: share.id },
        data: { viewCount: Number(share.viewCount || 0) + 1, lastViewedAt: now },
      })
      .catch(() => null)

    const [lines, scenarios, customer, existingResponses] = await Promise.all([
      dbAny.calcLine
        .findMany({ where: { calculationId: calc.id }, orderBy: { sortOrder: "asc" } })
        .catch(() => []),
      dbAny.quoteScenario
        .findMany({ where: { calculationId: calc.id }, orderBy: { sortOrder: "asc" } })
        .catch(() => []),
      calc.customerId
        ? dbAny.customer.findUnique({ where: { id: calc.customerId } }).catch(() => null)
        : null,
      dbAny.quoteCustomerResponse
        .findMany({ where: { shareTokenId: share.id }, orderBy: { respondedAt: "desc" } })
        .catch(() => []),
    ])

    await logQuoteActivity({
      calculationId: calc.id,
      quoteGroupId: calc.quoteGroupId,
      versionNo: Number(calc.versionNo || 1),
      eventType: "customer_viewed",
      actorType: "customer",
      actorName: customer?.company || customer?.name || "Müşteri",
      summary: "Müşteri onay bağlantısı üzerinden teklifi görüntüledi.",
      ipMasked: maskClientIp(ip),
    })

    // YALNIZCA müşteriye açık alanlar — maliyet, kâr, marj, iç notlar KESİNLİKLE HARİÇ!
    return NextResponse.json(
      {
        brand: {
          companyName: BRAND_CONFIG.companyName,
          productName: BRAND_CONFIG.productName,
        },
        share: {
          expiresAt: share.expiresAt,
          allowScenarioSelect: Boolean(share.allowScenarioSelect),
          allowSignature: Boolean(share.allowSignature),
          usedAt: share.usedAt || null,
        },
        quote: {
          quoteNumber: calc.quoteNumber || calc.code,
          versionNo: Number(calc.versionNo || 1),
          pdfLabel: formatQuotePdfCode(calc.quoteNumber || calc.code, Number(calc.versionNo || 1)),
          title: calc.title || "Fiyat Teklifi",
          status: calc.status,
          currency: calc.currency || "TRY",
          validUntil: calc.validUntil || share.expiresAt,
          createdAt: calc.createdAt,
          subtotalAmount: Number(calc.subtotalAmount ?? calc.finalPrice ?? 0),
          discountAmount: Number(calc.discountAmount ?? 0),
          taxAmount: Number(calc.taxAmount ?? 0),
          withholdingAmount: Number(calc.withholdingAmount ?? 0),
          grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
          termsText: calc.termsTextSnapshot || null,
          customerTitle: customer?.company || customer?.name || null,
        },
        lines: (lines || [])
          .filter((l: any) => l.isSelected !== false)
          .map((l: any) => ({
            id: l.id,
            name: l.name,
            description: l.description || null,
            quantity: Number(l.quantity || 1),
            unitCode: l.unitCode || "ADET",
            unitPrice: Number(l.unitPrice || 0),
            discountPercent: Number(l.discountPercent || 0),
            taxRatePercent: Number(l.taxRatePercent || 0),
            lineNetAmount: Number(l.lineNetAmount || 0),
            lineTaxAmount: Number(l.lineTaxAmount || 0),
            lineGrossAmount: Number(l.lineGrossAmount || 0),
          })),
        scenarios: (scenarios || []).map((s: any) => ({
          id: s.id,
          scenarioKey: s.scenarioKey,
          name: s.name,
          description: s.description || null,
          deliveryDays: s.deliveryDays ?? null,
          deliveryNote: s.deliveryNote || null,
          isRecommended: Boolean(s.isRecommended),
          isCustomerSelected: Boolean(s.isCustomerSelected),
          netRevenue: Number(s.netRevenue || 0),
          taxTotal: Number(s.taxTotal || 0),
          grandTotal: Number(s.grandTotal || 0),
          currency: s.currency || calc.currency || "TRY",
        })),
        latestResponse: existingResponses?.[0]
          ? {
              action: existingResponses[0].action,
              selectedScenarioName: existingResponses[0].selectedScenarioName,
              customerName: existingResponses[0].customerName,
              customerNote: existingResponses[0].customerNote,
              respondedAt: existingResponses[0].respondedAt,
            }
          : null,
      },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    console.error("[public teklif-onay GET] Error:", error)
    return NextResponse.json({ error: "Teklif yüklenemedi." }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const ip = resolveRequestClientIp(req.headers)
  const rl = checkRateLimit(`public-quote-submit:${ip}`, 15, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Çok fazla yanıt denemesi yapıldı." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    )
  }

  try {
    const { token } = await context.params
    const loaded = await loadTokenContext(token)
    if (loaded.status !== 200) {
      return NextResponse.json({ error: loaded.error }, { status: loaded.status })
    }

    const body = await req.json()
    const parsed = responseSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Lütfen zorunlu alanları doğru doldurun.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { share, calc } = loaded
    const data = parsed.data
    const now = new Date()
    const maskedIp = maskClientIp(ip)
    const ua = (req.headers.get("user-agent") || "bilinmiyor").slice(0, 140)

    let selectedScenarioName: string | null = null
    if (data.selectedScenarioId && share.allowScenarioSelect) {
      const scenarios: any[] =
        (await dbAny.quoteScenario.findMany({ where: { calculationId: calc.id } }).catch(() => [])) || []
      for (const s of scenarios) {
        const isTarget = s.id === data.selectedScenarioId
        if (isTarget) selectedScenarioName = `${s.scenarioKey} - ${s.name}`
        await dbAny.quoteScenario
          .update({ where: { id: s.id }, data: { isCustomerSelected: isTarget } })
          .catch(() => null)
      }
    }

    const savedResponse = await dbAny.quoteCustomerResponse.create({
      data: {
        shareTokenId: share.id,
        calculationId: calc.id,
        quoteGroupId: calc.quoteGroupId ?? null,
        versionNo: Number(calc.versionNo || 1),
        action: data.action,
        selectedScenarioId: data.selectedScenarioId ?? null,
        selectedScenarioName,
        customerName: data.customerName.trim(),
        customerNote: data.customerNote?.trim() || null,
        signatureDataUrl: share.allowSignature ? data.signatureDataUrl ?? null : null,
        ipHashOrMasked: maskedIp,
        userAgentSummary: ua,
        respondedAt: now,
      },
    })

    await dbAny.quoteShareToken
      .update({ where: { id: share.id }, data: { usedAt: now } })
      .catch(() => null)

    const nextStatus =
      data.action === "accepted"
        ? "approved"
        : data.action === "rejected"
          ? "rejected"
          : "customer_pending"

    if (nextStatus === "approved" && calc.quoteGroupId) {
      const siblings: any[] =
        (await dbAny.calculationHistory
          .findMany({ where: { quoteGroupId: calc.quoteGroupId } })
          .catch(() => [])) || []
      for (const s of siblings) {
        if (s.id !== calc.id && s.isLatestApproved) {
          await dbAny.calculationHistory.update({
            where: { id: s.id },
            data: { isLatestApproved: false },
          })
        }
      }
    }

    await dbAny.calculationHistory.update({
      where: { id: calc.id },
      data: {
        status: nextStatus,
        selectedScenarioId: data.selectedScenarioId ?? calc.selectedScenarioId ?? null,
        ...(nextStatus === "approved"
          ? { isLatestApproved: true, isLocked: true, approvedAt: now }
          : {}),
        ...(nextStatus === "rejected"
          ? { rejectedAt: now, rejectionReason: data.customerNote || "Müşteri tarafından reddedildi." }
          : {}),
        updatedAt: now,
      },
    })

    const actionLabels = {
      accepted: "Kabul Etti",
      rejected: "Reddetti",
      revision_requested: "Revize İstedi",
    }

    await logQuoteActivity({
      calculationId: calc.id,
      quoteGroupId: calc.quoteGroupId,
      versionNo: Number(calc.versionNo || 1),
      eventType: `customer_${data.action}`,
      actorType: "customer",
      actorName: data.customerName.trim(),
      summary: `Müşteri (${data.customerName.trim()}) teklifi ${actionLabels[data.action]}${selectedScenarioName ? ` [Senaryo: ${selectedScenarioName}]` : ""}${data.customerNote ? ` — Not: ${data.customerNote}` : ""}.`,
      ipMasked: maskedIp,
    })

    await createNotification({
      userId: calc.userId,
      title: `Müşteri Teklif Yanıtı (${actionLabels[data.action]}): ${calc.quoteNumber || calc.code}`,
      message: `${data.customerName.trim()} teklifiniz için "${actionLabels[data.action]}" yanıtını kaydetti.${selectedScenarioName ? ` Seçilen senaryo: ${selectedScenarioName}.` : ""}`,
      type: data.action === "accepted" ? "success" : data.action === "rejected" ? "error" : "warning",
      moduleType: "hesaplama",
      link: `/dashboard/hesaplama-araci?calcId=${calc.id}`,
    }).catch(() => null)

    await syncQuoteToCrmLead({
      leadId: calc.leadId,
      calculationId: calc.id,
      quoteCode: calc.quoteNumber || calc.code || calc.id,
      status: nextStatus,
      grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
    })

    return NextResponse.json({
      success: true,
      responseId: savedResponse.id,
      recordedAt: now.toISOString(),
      status: nextStatus,
    })
  } catch (error) {
    console.error("[public teklif-onay POST] Error:", error)
    return NextResponse.json({ error: "Müşteri yanıtı kaydedilemedi." }, { status: 500 })
  }
}
