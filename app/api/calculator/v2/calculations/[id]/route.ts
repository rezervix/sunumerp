import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import {
  getCalcCapabilities,
  sanitizeCalculationRecordForRole,
} from "@/lib/calculator/server/authAndMasking"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const patchSchema = z.object({
  title: z.string().min(1).max(240).optional(),
  status: z.enum(["draft", "calculated", "quoted", "approved", "archived"]).optional(),
  notes: z.string().max(2000).nullable().optional(),
})

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const { id } = await context.params
    const capabilities = await getCalcCapabilities(payload)
    const record = await dbAny.calculationHistory.findUnique({ where: { id } })
    if (!record) {
      return NextResponse.json({ error: "Hesaplama kaydı bulunamadı." }, { status: 404 })
    }
    if (record.userId !== payload.userId && !capabilities.canManageSettings) {
      return NextResponse.json({ error: "Bu kayda erişim yetkiniz yok." }, { status: 403 })
    }

    const lines: any[] = (await dbAny.calcLine.findMany({
      where: { calculationId: id },
      orderBy: { sortOrder: "asc" },
    }).catch(() => [])) || []

    const safeLines = capabilities.canViewCostAndMargin
      ? lines
      : lines.map((l) => ({
          ...l,
          unitCost: 0,
          lineCostTotal: 0,
          lineProfit: 0,
          lineMarginPercent: 0,
        }))

    const safeRecord = sanitizeCalculationRecordForRole(
      {
        ...record,
        schemaVersion: Number(record.schemaVersion || 1),
        pricingModel: record.pricingModel || (Number(record.schemaVersion || 1) === 1 ? "legacy_v1" : "fixed"),
        currency: record.currency || "TRY",
      },
      capabilities.canViewCostAndMargin
    )

    return NextResponse.json({
      calculation: safeRecord,
      lines: safeLines,
    })
  } catch (error) {
    console.error("[calculator/v2/calculations/[id] GET] Error:", error)
    return NextResponse.json({ error: "Kayıt getirilemedi." }, { status: 500 })
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requirePermission("hesaplama", "update")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const { id } = await context.params
    const body = await req.json()
    const parsed = patchSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz güncelleme verisi." }, { status: 400 })
    }

    const capabilities = await getCalcCapabilities(payload)
    const record = await dbAny.calculationHistory.findUnique({ where: { id } })
    if (!record) {
      return NextResponse.json({ error: "Hesaplama kaydı bulunamadı." }, { status: 404 })
    }
    if (record.userId !== payload.userId && !capabilities.canManageSettings) {
      return NextResponse.json({ error: "Bu kaydı güncelleme yetkiniz yok." }, { status: 403 })
    }

    const updated = await dbAny.calculationHistory.update({
      where: { id },
      data: {
        ...parsed.data,
        updatedAt: new Date(),
      },
    })

    await createAuditLog({
      userId: payload.userId,
      action: "CALCULATOR_V2_PATCH",
      resource: "hesaplama",
      resourceId: id,
      details: parsed.data,
    })

    return NextResponse.json({
      calculation: sanitizeCalculationRecordForRole(updated, capabilities.canViewCostAndMargin),
    })
  } catch (error) {
    console.error("[calculator/v2/calculations/[id] PATCH] Error:", error)
    return NextResponse.json({ error: "Kayıt güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requirePermission("hesaplama", "delete")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const { id } = await context.params
    const capabilities = await getCalcCapabilities(payload)
    const record = await dbAny.calculationHistory.findUnique({ where: { id } })
    if (!record) {
      return NextResponse.json({ error: "Hesaplama kaydı bulunamadı." }, { status: 404 })
    }
    if (record.userId !== payload.userId && !capabilities.canManageSettings) {
      return NextResponse.json({ error: "Bu kaydı silme yetkiniz yok." }, { status: 403 })
    }

    await dbAny.calcLine.deleteMany({ where: { calculationId: id } }).catch(() => null)
    await dbAny.calculationHistory.delete({ where: { id } })

    await createAuditLog({
      userId: payload.userId,
      action: "CALCULATOR_V2_DELETE",
      resource: "hesaplama",
      resourceId: id,
      details: { code: record.code, title: record.title },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[calculator/v2/calculations/[id] DELETE] Error:", error)
    return NextResponse.json({ error: "Kayıt silinemedi." }, { status: 500 })
  }
}
