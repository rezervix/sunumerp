import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { diffQuoteVersions, type DiffableVersion } from "@/lib/calculator/engine"
import {
  getCalcCapabilities,
  sanitizeCalculationRecordForRole,
  sanitizeCalculationResultForRole,
} from "@/lib/calculator/server/authAndMasking"
import { assertAllFormulasSafe } from "@/lib/calculator/server/calcServerService"
import { createImmutableQuoteVersion } from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const createVersionSchema = z.object({
  sourceCalculationId: z.string().nullable().optional(),
  revisionReason: z.string().max(500).nullable().optional(),
  title: z.string().min(1).max(240),
  status: z.string().optional(),
  validUntil: z.string().nullable().optional(),
  termsTemplateId: z.string().nullable().optional(),
  termsTextSnapshot: z.string().max(10000).nullable().optional(),
  customerId: z.string().nullable().optional(),
  leadId: z.string().nullable().optional(),
  templateId: z.string().nullable().optional(),
  notes: z.string().max(2000).nullable().optional(),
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
  taxIncluded: z.boolean().optional(),
  globalDiscountPercent: z.number().min(0).max(100).optional(),
  globalDiscountAmount: z.number().min(0).optional(),
  shippingAmount: z.number().min(0).optional(),
  customerSegment: z.string().nullable().optional(),
  campaignCode: z.string().max(64).nullable().optional(),
  isFirstOrder: z.boolean().optional(),
  lines: z.array(z.any()).min(1, "En az bir hesap kalemi zorunludur."),
  costComponents: z.array(z.any()).optional(),
  variables: z.array(z.any()).optional(),
  roundingConfig: z.any().optional(),
})

async function hydrateVersionForDiff(calcId: string, canCost: boolean): Promise<DiffableVersion | null> {
  const rec = await dbAny.calculationHistory.findUnique({ where: { id: calcId } }).catch(() => null)
  if (!rec) return null
  const lines: any[] =
    (await dbAny.calcLine.findMany({ where: { calculationId: calcId }, orderBy: { sortOrder: "asc" } }).catch(() => [])) || []

  // Eski v1 kaydı (satır tablosu yoksa tek sanal satır üret)
  const diffLines =
    lines.length > 0
      ? lines.map((l) => ({
          id: l.id,
          name: l.name,
          productId: l.productId,
          inventoryItemId: l.inventoryItemId,
          quantity: Number(l.quantity || 1),
          unitCode: l.unitCode || "ADET",
          unitPrice: Number(l.unitPrice || 0),
          discountPercent: Number(l.discountPercent || 0),
          taxRatePercent: Number(l.taxRatePercent || 0),
          lineNetAmount: Number(l.lineNetAmount || 0),
          lineTaxAmount: Number(l.lineTaxAmount || 0),
          lineGrossAmount: Number(l.lineGrossAmount || 0),
          lineCostTotal: canCost ? Number(l.lineCostTotal || 0) : 0,
          lineMarginPercent: canCost ? Number(l.lineMarginPercent || 0) : 0,
        }))
      : [
          {
            name: rec.title || "Klasik v1 Hesaplama",
            quantity: 1,
            unitCode: "ADET",
            unitPrice: Number(rec.finalPrice || 0),
            discountPercent: 0,
            taxRatePercent: 0,
            lineNetAmount: Number(rec.finalPrice || 0),
            lineCostTotal: canCost ? Number(rec.totalCost || 0) : 0,
            lineMarginPercent: canCost ? Number(rec.appliedProfitRate || 0) : 0,
          },
        ]

  return {
    id: rec.id,
    quoteNumber: rec.quoteNumber || rec.code,
    code: rec.code,
    versionNo: Number(rec.versionNo || 1),
    title: rec.title,
    status: rec.status,
    currency: rec.currency || "TRY",
    createdAt: rec.createdAt instanceof Date ? rec.createdAt.toISOString() : String(rec.createdAt),
    createdByName: rec.createdByName || null,
    revisionReason: rec.revisionReason || null,
    subtotalAmount: Number(rec.subtotalAmount ?? rec.finalPrice ?? 0),
    discountAmount: Number(rec.discountAmount ?? 0),
    taxAmount: Number(rec.taxAmount ?? 0),
    grandTotal: Number(rec.grandTotal ?? rec.finalPrice ?? 0),
    totalCost: canCost ? Number(rec.totalCost ?? 0) : null,
    netProfit: canCost ? Number(rec.netProfit ?? rec.profitAmount ?? 0) : null,
    marginPercent: canCost ? Number(rec.marginPercent ?? 0) : null,
    lines: diffLines,
  }
}

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const { searchParams } = new URL(req.url)
    const fromId = searchParams.get("fromId")
    const toId = searchParams.get("toId")

    // İki sürüm arası fark karşılaştırması
    if (fromId && toId) {
      const [fromVer, toVer] = await Promise.all([
        hydrateVersionForDiff(fromId, capabilities.canViewCostAndMargin),
        hydrateVersionForDiff(toId, capabilities.canViewCostAndMargin),
      ])
      if (!fromVer || !toVer) {
        return NextResponse.json({ error: "Karşılaştırılacak sürümler bulunamadı." }, { status: 404 })
      }
      const diff = diffQuoteVersions(fromVer, toVer, capabilities.canViewCostAndMargin)
      return NextResponse.json({ fromVersion: fromVer, toVersion: toVer, diff })
    }

    const calculationId = searchParams.get("calculationId")
    let quoteGroupId = searchParams.get("quoteGroupId")

    if (!quoteGroupId && calculationId) {
      const calc = await dbAny.calculationHistory.findUnique({ where: { id: calculationId } }).catch(() => null)
      if (!calc) return NextResponse.json({ error: "Hesaplama bulunamadı." }, { status: 404 })
      if (!calc.quoteGroupId) {
        // Eski tek sürümlü veya v1 kayıt: tekil v1 listesi döndür
        return NextResponse.json({
          quoteGroupId: null,
          quoteNumber: calc.quoteNumber || calc.code || "V1",
          versions: [
            sanitizeCalculationRecordForRole(
              { ...calc, versionNo: Number(calc.versionNo || 1), isLatestVersion: true },
              capabilities.canViewCostAndMargin
            ),
          ],
          activities: [],
        })
      }
      quoteGroupId = calc.quoteGroupId
    }

    if (!quoteGroupId) {
      return NextResponse.json({ error: "calculationId veya quoteGroupId zorunludur." }, { status: 400 })
    }

    const [versions, activities] = await Promise.all([
      dbAny.calculationHistory
        .findMany({ where: { quoteGroupId }, orderBy: { versionNo: "desc" } })
        .catch(() => []),
      dbAny.quoteActivityLog
        .findMany({ where: { quoteGroupId }, orderBy: { createdAt: "desc" } })
        .catch(() => []),
    ])

    const sorted = [...(versions || [])].sort(
      (a: any, b: any) => Number(b.versionNo || 1) - Number(a.versionNo || 1)
    )

    return NextResponse.json({
      quoteGroupId,
      quoteNumber: sorted[0]?.quoteNumber || sorted[0]?.code || null,
      versions: sorted.map((v: any) =>
        sanitizeCalculationRecordForRole(v, capabilities.canViewCostAndMargin)
      ),
      activities: activities || [],
    })
  } catch (error) {
    console.error("[calculator/v2/versions GET] Error:", error)
    return NextResponse.json({ error: "Sürüm geçmişi yüklenemedi." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = createVersionSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz sürüm verisi.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)

    const formulaCheck = assertAllFormulasSafe([
      ...data.lines.map((l: any, idx: number) => ({
        label: `Satır #${idx + 1}`,
        expr: l?.formulaExpression,
      })),
      ...(data.costComponents || []).map((c: any) => ({
        label: `Maliyet (${c?.name || "?"})`,
        expr: c?.formula,
      })),
    ])
    if (!formulaCheck.valid) {
      return NextResponse.json({ error: formulaCheck.error }, { status: 400 })
    }

    const res = await createImmutableQuoteVersion({
      payload,
      sourceCalculationId: data.sourceCalculationId ?? null,
      revisionReason: data.revisionReason ?? null,
      title: data.title,
      status: data.status,
      validUntil: data.validUntil ?? null,
      termsTemplateId: data.termsTemplateId ?? null,
      termsTextSnapshot: data.termsTextSnapshot ?? null,
      customerId: data.customerId ?? null,
      leadId: data.leadId ?? null,
      templateId: data.templateId ?? null,
      notes: data.notes ?? null,
      engineInput: {
        pricingModel: data.pricingModel,
        currency: data.currency,
        costCurrency: data.costCurrency || data.currency,
        taxIncluded: data.taxIncluded,
        globalDiscountPercent: data.globalDiscountPercent ?? 0,
        globalDiscountAmount: data.globalDiscountAmount ?? 0,
        shippingAmount: data.shippingAmount ?? 0,
        customerSegment: data.customerSegment ?? null,
        campaignCode: data.campaignCode ?? null,
        isFirstOrder: data.isFirstOrder ?? false,
        lines: data.lines,
        costComponents: capabilities.canViewCostAndMargin ? data.costComponents || [] : [],
        variables: data.variables || [],
        roundingConfig: data.roundingConfig,
      },
    })

    return NextResponse.json(
      {
        calculation: sanitizeCalculationRecordForRole(
          res.calculation,
          capabilities.canViewCostAndMargin
        ),
        result: sanitizeCalculationResultForRole(
          res.engineResult,
          capabilities.canViewCostAndMargin
        ),
        approvalRequired: res.approvalCheck.requiresApproval,
        approvalTrigger: res.approvalCheck.triggerType,
        approvalRequest: res.approvalRequest,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[calculator/v2/versions POST] Error:", error)
    return NextResponse.json({ error: "Yeni sürüm oluşturulamadı." }, { status: 500 })
  }
}
