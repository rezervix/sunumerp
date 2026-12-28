import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { normalizeQuoteStatus } from "@/lib/calculator/engine"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import {
  convertApprovedQuote,
  getPart2EnginePolicy,
} from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const convertSchema = z.object({
  calculationId: z.string().min(1),
  targets: z
    .array(z.enum(["order", "invoice_draft", "project", "work_order", "subscription_schedule"]))
    .min(1, "En az bir dönüşüm hedefi seçmelisiniz."),
})

/**
 * Dönüşüm önizlemesi: kalem eşleme, mevcut dönüşüm kayıtları (çift dönüşüm kontrolü)
 * ve üretim BOM/Rota müsaitliği (yoksa work_order seçeneği gizlenir!).
 */
export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const { searchParams } = new URL(req.url)
    const calculationId = searchParams.get("calculationId")
    if (!calculationId) {
      return NextResponse.json({ error: "calculationId zorunludur." }, { status: 400 })
    }

    const calc = await dbAny.calculationHistory.findUnique({ where: { id: calculationId } })
    if (!calc) return NextResponse.json({ error: "Teklif bulunamadı." }, { status: 404 })

    const [lines, existingLogs, uretimBoms, uretimRoutings, policy] = await Promise.all([
      dbAny.calcLine
        .findMany({ where: { calculationId }, orderBy: { sortOrder: "asc" } })
        .catch(() => []),
      dbAny.quoteConversionLog.findMany({ where: { calculationId } }).catch(() => []),
      dbAny.uretimBomHeader.findMany({ where: { status: "APPROVED", isActive: true } }).catch(() => []),
      dbAny.uretimRoutingHeader.findMany({ where: { status: "APPROVED", isActive: true } }).catch(() => []),
      getPart2EnginePolicy(payload.branchId),
    ])

    const activeLines = (lines || []).filter((l: any) => l.isSelected !== false)
    const hasSubscriptionLines = activeLines.some((l: any) => l.pricingModel === "subscription")

    // Üretim iş emri seçeneği yalnızca onaylı üretim BOM ve Rota gerçekten varsa görünür
    const bomItemIds = new Set((uretimBoms || []).map((b: any) => b.finishedItemId))
    const routingItemIds = new Set((uretimRoutings || []).map((r: any) => r.finishedItemId))
    const workOrderEligible = activeLines.some(
      (l: any) => l.inventoryItemId && bomItemIds.has(l.inventoryItemId) && routingItemIds.has(l.inventoryItemId)
    )

    const st = normalizeQuoteStatus(calc.status)
    const canConvertStatus = st === "approved" || st === "converted" || Boolean(calc.isLatestApproved)

    return NextResponse.json({
      canConvertToOrder: capabilities.canConvertToOrder,
      canConvertStatus,
      currentStatus: st,
      autoCreateInvoiceOnConvert: policy.autoCreateInvoiceOnConvert,
      availableTargets: {
        order: true,
        invoice_draft: true,
        project: true,
        work_order: workOrderEligible,
        subscription_schedule: hasSubscriptionLines,
      },
      existingConversions: existingLogs || [],
      mappedLines: activeLines.map((l: any) => ({
        id: l.id,
        name: l.name,
        pricingModel: l.pricingModel,
        quantity: Number(l.quantity || 1),
        unitCode: l.unitCode || "ADET",
        unitPrice: Number(l.unitPrice || 0),
        taxRatePercent: Number(l.taxRatePercent || 0),
        lineNetAmount: Number(l.lineNetAmount || 0),
        lineGrossAmount: Number(l.lineGrossAmount || 0),
        productId: l.productId || null,
        inventoryItemId: l.inventoryItemId || null,
      })),
    })
  } catch (error) {
    console.error("[calculator/v2/convert GET] Error:", error)
    return NextResponse.json({ error: "Dönüşüm önizlemesi alınamadı." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    if (!capabilities.canConvertToOrder) {
      return NextResponse.json(
        { error: "Teklifi siparişe/satış akışına dönüştürme yetkiniz bulunmamaktadır." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const parsed = convertSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz dönüşüm parametreleri.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const result = await convertApprovedQuote({
      calculationId: parsed.data.calculationId,
      targets: parsed.data.targets,
      payload,
      branchId: payload.branchId || "local-debug-branch",
    })

    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    console.error("[calculator/v2/convert POST] Error:", error)
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Dönüşüm sırasında hata oluştu." },
      { status: 400 }
    )
  }
}
