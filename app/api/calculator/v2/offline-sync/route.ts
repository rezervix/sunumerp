import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import { assertAllFormulasSafe } from "@/lib/calculator/server/calcServerService"
import { createImmutableQuoteVersion } from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const syncSchema = z.object({
  clientSyncId: z.string().min(6).max(120),
  baseServerCalculationId: z.string().nullable().optional(),
  baseServerVersionNo: z.number().int().nullable().optional(),
  conflictResolution: z.enum(["check", "create_new_version"]).default("check"),
  title: z.string().min(1).max(240),
  customerId: z.string().nullable().optional(),
  leadId: z.string().nullable().optional(),
  templateId: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
  validUntil: z.string().nullable().optional(),
  localGrandTotal: z.number(),
  input: z.object({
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
    currency: z.string().default("TRY"),
    costCurrency: z.string().optional(),
    taxIncluded: z.boolean().optional(),
    globalDiscountPercent: z.number().optional(),
    globalDiscountAmount: z.number().optional(),
    shippingAmount: z.number().optional(),
    customerSegment: z.string().nullable().optional(),
    campaignCode: z.string().nullable().optional(),
    isFirstOrder: z.boolean().optional(),
    lines: z.array(z.any()).min(1),
    costComponents: z.array(z.any()).optional(),
    variables: z.array(z.any()).optional(),
  }),
})

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = syncSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz çevrimdışı eşitleme verisi.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)

    // 1. İdempotency: aynı clientSyncId daha önce eşitlendiyse çift kayıt oluşturma!
    const existingList: any[] =
      (await dbAny.calculationHistory
        .findMany({ where: { clientSyncId: data.clientSyncId } })
        .catch(() => [])) || []
    if (existingList.length > 0) {
      const dup = existingList[0]
      return NextResponse.json({
        duplicateIgnored: true,
        calculationId: dup.id,
        quoteNumber: dup.quoteNumber || dup.code,
        versionNo: Number(dup.versionNo || 1),
        serverGrandTotal: Number(dup.grandTotal ?? dup.finalPrice ?? 0),
        serverRecalcDelta: Number(dup.serverRecalcDelta ?? 0),
      })
    }

    // 2. Sürüm çakışması denetimi (baseServerCalculationId varsa)
    if (data.baseServerCalculationId && data.conflictResolution === "check") {
      const baseCalc = await dbAny.calculationHistory
        .findUnique({ where: { id: data.baseServerCalculationId } })
        .catch(() => null)
      if (baseCalc?.quoteGroupId) {
        const siblings: any[] =
          (await dbAny.calculationHistory
            .findMany({ where: { quoteGroupId: baseCalc.quoteGroupId } })
            .catch(() => [])) || []
        const latest = siblings.sort(
          (a, b) => Number(b.versionNo || 1) - Number(a.versionNo || 1)
        )[0]
        const latestVer = Number(latest?.versionNo || 1)
        if (latest && data.baseServerVersionNo && latestVer > data.baseServerVersionNo) {
          return NextResponse.json(
            {
              error: `Sunucuda daha güncel sürüm (v${latestVer}) mevcut. Veri kaybı olmadan yeni sürüm olarak kaydedebilir veya sunucu sürümünü koruyabilirsiniz.`,
              conflict: {
                serverVersionNo: latestVer,
                serverGrandTotal: Number(latest.grandTotal ?? latest.finalPrice ?? 0),
                serverUpdatedAt:
                  latest.updatedAt instanceof Date
                    ? latest.updatedAt.toISOString()
                    : String(latest.updatedAt || latest.createdAt),
              },
            },
            { status: 409 }
          )
        }
      }
    }

    // 3. Formül güvenliği
    const fCheck = assertAllFormulasSafe(
      data.input.lines.map((l: any, i: number) => ({
        label: `Çevrimdışı satır #${i + 1}`,
        expr: l?.formulaExpression,
      }))
    )
    if (!fCheck.valid) {
      return NextResponse.json({ error: fCheck.error }, { status: 400 })
    }

    // 4. Sunucu yeniden hesabı + değiştirilemez sürüm kaydı
    const created = await createImmutableQuoteVersion({
      payload,
      sourceCalculationId: data.baseServerCalculationId ?? null,
      revisionReason: "Çevrimdışı taslaktan eşitlendi",
      title: data.title,
      status: "draft",
      validUntil: data.validUntil ?? null,
      customerId: data.customerId ?? null,
      leadId: data.leadId ?? null,
      templateId: data.templateId ?? null,
      notes: data.notes ?? null,
      clientSyncId: data.clientSyncId,
      syncedFromOffline: true,
      offlineClientTotal: data.localGrandTotal,
      engineInput: {
        ...data.input,
        costComponents: capabilities.canViewCostAndMargin ? data.input.costComponents || [] : [],
      },
    })

    return NextResponse.json(
      {
        duplicateIgnored: false,
        calculationId: created.calculation.id,
        quoteNumber: created.calculation.quoteNumber || created.calculation.code,
        versionNo: Number(created.calculation.versionNo || 1),
        serverGrandTotal: created.engineResult.roundedGrandTotal,
        localGrandTotal: data.localGrandTotal,
        serverRecalcDelta: created.serverRecalcDelta ?? 0,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[calculator/v2/offline-sync POST] Error:", error)
    return NextResponse.json({ error: "Çevrimdışı eşitleme başarısız oldu." }, { status: 500 })
  }
}
