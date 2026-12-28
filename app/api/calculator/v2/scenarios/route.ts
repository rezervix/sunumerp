import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { runCalculationEngine, type EngineCalculationInput } from "@/lib/calculator/engine"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import { loadActiveEngineReferenceData } from "@/lib/calculator/server/calcServerService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const scenarioSchema = z.object({
  action: z.enum(["create", "clone"]).default("create"),
  calculationId: z.string().min(1),
  sourceScenarioId: z.string().optional(),
  scenarioKey: z.string().min(1).max(16).optional(),
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(600).nullable().optional(),
  deliveryDays: z.number().int().min(0).max(3650).nullable().optional(),
  deliveryNote: z.string().max(240).nullable().optional(),
  isRecommended: z.boolean().optional(),
  priceMultiplier: z.number().min(0.2).max(5).optional(),
  extraDiscountPercent: z.number().min(0).max(80).optional(),
  input: z.any().optional(),
})

function maskScenario(sc: any, canCost: boolean) {
  if (canCost) return sc
  return {
    ...sc,
    totalCost: 0,
    netProfit: 0,
    marginPercent: 0,
  }
}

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

    const rows: any[] =
      (await dbAny.quoteScenario
        .findMany({ where: { calculationId }, orderBy: { sortOrder: "asc" } })
        .catch(() => [])) || []

    return NextResponse.json({
      scenarios: rows.map((r) => maskScenario(r, capabilities.canViewCostAndMargin)),
    })
  } catch (error) {
    console.error("[calculator/v2/scenarios GET] Error:", error)
    return NextResponse.json({ error: "Senaryolar yüklenemedi." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = scenarioSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz senaryo verisi.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)
    const calc = await dbAny.calculationHistory.findUnique({ where: { id: data.calculationId } })
    if (!calc) return NextResponse.json({ error: "Teklif kaydı bulunamadı." }, { status: 404 })

    const existing: any[] =
      (await dbAny.quoteScenario.findMany({ where: { calculationId: calc.id } }).catch(() => [])) || []
    const nextLetter = String.fromCharCode(65 + (existing.length % 26))

    let scenarioInput: any = data.input
    let baseName = data.name || `Senaryo ${nextLetter}`
    let deliveryDays = data.deliveryDays ?? null
    let deliveryNote = data.deliveryNote ?? null

    if (data.action === "clone" && data.sourceScenarioId) {
      const src = existing.find((s) => s.id === data.sourceScenarioId)
      if (!src) return NextResponse.json({ error: "Kopyalanacak senaryo bulunamadı." }, { status: 404 })
      scenarioInput = JSON.parse(src.inputJson)
      baseName = data.name || `${src.name} (Kopya)`
      deliveryDays = data.deliveryDays ?? src.deliveryDays ?? null
      deliveryNote = data.deliveryNote ?? src.deliveryNote ?? null
    } else if (!scenarioInput) {
      scenarioInput = calc.calculationInputJson ? JSON.parse(calc.calculationInputJson) : null
    }

    if (!scenarioInput || !Array.isArray(scenarioInput.lines) || scenarioInput.lines.length === 0) {
      return NextResponse.json({ error: "Senaryo kalem verisi eksik." }, { status: 400 })
    }

    // Opsiyonel fiyat çarpanı / ek iskonto (ör. Gold +15% kapsam veya Standart -5% iskonto)
    if (data.priceMultiplier && data.priceMultiplier !== 1) {
      scenarioInput = {
        ...scenarioInput,
        lines: scenarioInput.lines.map((l: any) => ({
          ...l,
          unitPrice: Number((Number(l.unitPrice || 0) * data.priceMultiplier!).toFixed(2)),
        })),
      }
    }
    if (typeof data.extraDiscountPercent === "number" && data.extraDiscountPercent > 0) {
      scenarioInput = {
        ...scenarioInput,
        globalDiscountPercent: Math.min(
          100,
          Number(scenarioInput.globalDiscountPercent || 0) + data.extraDiscountPercent
        ),
      }
    }

    const refData = await loadActiveEngineReferenceData(payload.branchId)
    const fullInput: EngineCalculationInput = {
      ...scenarioInput,
      variables: refData.variables,
      rules: refData.rules,
      exchangeRates: refData.exchangeRates,
      unitConversions: refData.unitConversions,
      roundingConfig: refData.settings.roundingConfig,
    }
    const result = runCalculationEngine(fullInput)

    const created = await dbAny.quoteScenario.create({
      data: {
        calculationId: calc.id,
        quoteGroupId: calc.quoteGroupId ?? null,
        scenarioKey: data.scenarioKey || nextLetter,
        name: baseName,
        description: data.description ?? null,
        deliveryDays,
        deliveryNote,
        isRecommended: Boolean(data.isRecommended),
        isCustomerSelected: false,
        inputJson: JSON.stringify(scenarioInput),
        resultJson: JSON.stringify(result),
        netRevenue: result.netRevenue,
        taxTotal: result.taxTotal,
        grandTotal: result.roundedGrandTotal,
        totalCost: result.totalCost,
        netProfit: result.netProfit,
        marginPercent: result.marginPercent,
        currency: result.currency,
        sortOrder: existing.length + 1,
      },
    })

    await createAuditLog({
      userId: payload.userId,
      action: "QUOTE_SCENARIO_CREATE",
      resource: "hesaplama",
      resourceId: created.id,
      details: { calculationId: calc.id, scenarioKey: created.scenarioKey, name: created.name },
    })

    return NextResponse.json(
      { scenario: maskScenario(created, capabilities.canViewCostAndMargin) },
      { status: 201 }
    )
  } catch (error) {
    console.error("[calculator/v2/scenarios POST] Error:", error)
    return NextResponse.json({ error: "Senaryo kaydedilemedi." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const guard = await requirePermission("hesaplama", "update")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const id = String(body?.id || "")
    if (!id) return NextResponse.json({ error: "Senaryo ID zorunludur." }, { status: 400 })

    const existing = await dbAny.quoteScenario.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Senaryo bulunamadı." }, { status: 404 })

    const capabilities = await getCalcCapabilities(payload)
    const updateData: Record<string, any> = { updatedAt: new Date() }
    if (typeof body.name === "string") updateData.name = body.name.trim()
    if (body.description !== undefined) updateData.description = body.description
    if (body.deliveryDays !== undefined) updateData.deliveryDays = body.deliveryDays
    if (body.deliveryNote !== undefined) updateData.deliveryNote = body.deliveryNote
    if (typeof body.isRecommended === "boolean") updateData.isRecommended = body.isRecommended

    if (body.isCustomerSelected === true) {
      const siblings: any[] =
        (await dbAny.quoteScenario
          .findMany({ where: { calculationId: existing.calculationId } })
          .catch(() => [])) || []
      for (const s of siblings) {
        if (s.id !== id && s.isCustomerSelected) {
          await dbAny.quoteScenario.update({ where: { id: s.id }, data: { isCustomerSelected: false } })
        }
      }
      updateData.isCustomerSelected = true
      await dbAny.calculationHistory
        .update({ where: { id: existing.calculationId }, data: { selectedScenarioId: id } })
        .catch(() => null)
    }

    const updated = await dbAny.quoteScenario.update({ where: { id }, data: updateData })
    return NextResponse.json({ scenario: maskScenario(updated, capabilities.canViewCostAndMargin) })
  } catch (error) {
    console.error("[calculator/v2/scenarios PATCH] Error:", error)
    return NextResponse.json({ error: "Senaryo güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const guard = await requirePermission("hesaplama", "delete")
  if (guard instanceof NextResponse) return guard

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Senaryo ID zorunludur." }, { status: 400 })
    await dbAny.quoteScenario.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[calculator/v2/scenarios DELETE] Error:", error)
    return NextResponse.json({ error: "Senaryo silinemedi." }, { status: 500 })
  }
}
