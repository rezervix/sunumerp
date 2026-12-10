import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import {
  assertAllFormulasSafe,
  findPricingRuleUsages,
  findVariableWhereUsed,
} from "@/lib/calculator/server/calcServerService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const RESOURCE_TYPES = [
  "engine_setting",
  "tax_rate",
  "withholding_rate",
  "exchange_rate",
  "unit",
  "unit_conversion",
  "variable",
  "rule",
  "cost_component",
  "tier",
  "rate_card",
  "bundle",
  "subscription_plan",
  "template_category",
  "terms_template",
] as const

type SettingsResource = (typeof RESOURCE_TYPES)[number]

const writePayloadSchema = z.object({
  resource: z.enum(RESOURCE_TYPES),
  id: z.string().optional(),
  data: z.record(z.string(), z.any()),
})

function modelNameFor(resource: SettingsResource): string {
  const map: Record<SettingsResource, string> = {
    engine_setting: "calcEngineSetting",
    tax_rate: "taxRate",
    withholding_rate: "withholdingRate",
    exchange_rate: "exchangeRate",
    unit: "unitOfMeasure",
    unit_conversion: "unitOfMeasureConversion",
    variable: "calcVariable",
    rule: "pricingRule",
    cost_component: "costComponent",
    tier: "priceTier",
    rate_card: "rateCard",
    bundle: "bundle",
    subscription_plan: "subscriptionPlan",
    template_category: "templateCategory",
    terms_template: "quoteTermsTemplate",
  }
  return map[resource]
}

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard

  try {
    const { searchParams } = new URL(req.url)
    const query = searchParams.get("query")

    if (query === "where_used") {
      const key = (searchParams.get("key") || "").trim()
      if (!key) return NextResponse.json({ error: "Değişken anahtarı zorunludur." }, { status: 400 })
      const usages = await findVariableWhereUsed(key)
      return NextResponse.json({ key, usages })
    }

    if (query === "rule_usage") {
      const ruleId = (searchParams.get("ruleId") || "").trim()
      if (!ruleId) return NextResponse.json({ error: "Kural ID zorunludur." }, { status: 400 })
      const usages = await findPricingRuleUsages(ruleId)
      return NextResponse.json({ ruleId, usages })
    }

    const resource = searchParams.get("resource") as SettingsResource | null
    if (!resource || !RESOURCE_TYPES.includes(resource)) {
      return NextResponse.json({ error: "Geçersiz ayar kaynağı." }, { status: 400 })
    }

    const rows = await dbAny[modelNameFor(resource)].findMany({}).catch(() => [])
    return NextResponse.json({ data: rows })
  } catch (error) {
    console.error("[calculator/v2/settings GET] Error:", error)
    return NextResponse.json({ error: "Ayar verisi okunamadı." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "update")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    if (!capabilities.canManageSettings) {
      return NextResponse.json(
        { error: "Hesaplama motoru ayarlarını değiştirmek için yönetici yetkisi gereklidir." },
        { status: 403 }
      )
    }

    const body = await req.json()
    const parsed = writePayloadSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz ayar verisi.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { resource, id, data } = parsed.data
    const model = dbAny[modelNameFor(resource)]

    // Sunucu formül doğrulaması
    if (resource === "variable" && data.valueType === "formula") {
      const check = assertAllFormulasSafe([
        { label: `Değişken (${data.key || "?"})`, expr: data.formulaExpression },
      ])
      if (!check.valid) return NextResponse.json({ error: check.error }, { status: 400 })
    }
    if (resource === "cost_component" && data.valueType === "formula") {
      const check = assertAllFormulasSafe([
        { label: `Maliyet kalemi (${data.name || "?"})`, expr: data.formula },
      ])
      if (!check.valid) return NextResponse.json({ error: check.error }, { status: 400 })
    }

    // Özel veri normalizasyonları
    const recordData: Record<string, any> = { ...data, updatedAt: new Date() }

    if (resource === "engine_setting") {
      if (Array.isArray(recordData.fxSensitivityPoints)) {
        recordData.fxSensitivityPointsJson = JSON.stringify(recordData.fxSensitivityPoints)
        delete recordData.fxSensitivityPoints
      }
      if (Array.isArray(recordData.approverRoleNames)) {
        recordData.approverRoleNamesJson = JSON.stringify(recordData.approverRoleNames)
        delete recordData.approverRoleNames
      }
      if (Array.isArray(recordData.approverUserIds)) {
        recordData.approverUserIdsJson = JSON.stringify(recordData.approverUserIds)
        delete recordData.approverUserIds
      }
      recordData.updatedById = payload.userId
    }
    if (resource === "rule") {
      if (recordData.conditions && typeof recordData.conditions === "object") {
        recordData.conditionsJson = JSON.stringify(recordData.conditions)
        delete recordData.conditions
      }
      if (!recordData.code) recordData.code = `KRL-${String(Date.now()).slice(-5)}`
      if (!id) recordData.createdById = payload.userId
    }
    if (resource === "withholding_rate") {
      const num = Math.max(1, Number(recordData.numerator || 5))
      const den = Math.max(1, Number(recordData.denominator || 10))
      recordData.numerator = num
      recordData.denominator = den
      recordData.ratePercent = Number(((num / den) * 100).toFixed(2))
    }
    if (resource === "exchange_rate") {
      recordData.baseCurrency = String(recordData.baseCurrency || "USD").toUpperCase()
      recordData.quoteCurrency = String(recordData.quoteCurrency || "TRY").toUpperCase()
      recordData.rate = Number(recordData.rate)
      if (!Number.isFinite(recordData.rate) || recordData.rate <= 0) {
        return NextResponse.json({ error: "Kur değeri sıfırdan büyük olmalıdır." }, { status: 400 })
      }
      recordData.effectiveDate = recordData.effectiveDate
        ? new Date(recordData.effectiveDate)
        : new Date()
      recordData.providerName = recordData.providerName || "manual_table"
      recordData.sourceType = "manual"
    }
    if (resource === "tax_rate" || resource === "withholding_rate" || resource === "variable") {
      if (recordData.effectiveFrom) recordData.effectiveFrom = new Date(recordData.effectiveFrom)
      if (recordData.effectiveTo) recordData.effectiveTo = new Date(recordData.effectiveTo)
    }

    // Bundle + BundleItem birlikte kaydetme
    let bundleItemsPayload: any[] | null = null
    if (resource === "bundle" && Array.isArray(recordData.items)) {
      bundleItemsPayload = recordData.items
      delete recordData.items
    }

    let saved: any
    if (id) {
      saved = await model.update({ where: { id }, data: recordData })
    } else if (resource === "engine_setting") {
      const existingList: any[] = (await model.findMany({})) || []
      const existing = existingList.find((r) => r.branchId === (recordData.branchId ?? null)) || existingList[0]
      if (existing) {
        saved = await model.update({ where: { id: existing.id }, data: recordData })
      } else {
        saved = await model.create({ data: recordData })
      }
    } else {
      saved = await model.create({ data: recordData })
    }

    if (resource === "bundle" && bundleItemsPayload) {
      await dbAny.bundleItem.deleteMany({ where: { bundleId: saved.id } }).catch(() => null)
      for (let i = 0; i < bundleItemsPayload.length; i++) {
        const it = bundleItemsPayload[i]
        await dbAny.bundleItem.create({
          data: {
            bundleId: saved.id,
            productId: it.productId ?? null,
            inventoryItemId: it.inventoryItemId ?? null,
            name: String(it.name || `Kalem ${i + 1}`),
            quantity: Number(it.quantity || 1),
            unitCode: it.unitCode || "ADET",
            unitPrice: Number(it.unitPrice || 0),
            unitCost: Number(it.unitCost || 0),
            isOptional: Boolean(it.isOptional),
            defaultSelected: it.defaultSelected !== false,
            sortOrder: i + 1,
          },
        })
      }
    }

    await createAuditLog({
      userId: payload.userId,
      action: id ? `CALCULATOR_SETTING_UPDATE_${resource.toUpperCase()}` : `CALCULATOR_SETTING_CREATE_${resource.toUpperCase()}`,
      resource: "hesaplama",
      resourceId: saved.id,
      details: { resource, code: saved.code || saved.key || saved.baseCurrency || saved.id },
    })

    return NextResponse.json({ record: saved }, { status: id ? 200 : 201 })
  } catch (error) {
    console.error("[calculator/v2/settings POST] Error:", error)
    return NextResponse.json({ error: "Ayar kaydı işlenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const guard = await requirePermission("hesaplama", "delete")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    if (!capabilities.canManageSettings) {
      return NextResponse.json(
        { error: "Ayar kaydını silmek için yönetici yetkisi gereklidir." },
        { status: 403 }
      )
    }

    const { searchParams } = new URL(req.url)
    const resource = searchParams.get("resource") as SettingsResource | null
    const id = searchParams.get("id")
    if (!resource || !RESOURCE_TYPES.includes(resource) || !id) {
      return NextResponse.json({ error: "Geçersiz kaynak veya ID." }, { status: 400 })
    }

    if (resource === "bundle") {
      await dbAny.bundleItem.deleteMany({ where: { bundleId: id } }).catch(() => null)
    }
    await dbAny[modelNameFor(resource)].delete({ where: { id } })

    await createAuditLog({
      userId: payload.userId,
      action: `CALCULATOR_SETTING_DELETE_${resource.toUpperCase()}`,
      resource: "hesaplama",
      resourceId: id,
      details: { resource, id },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[calculator/v2/settings DELETE] Error:", error)
    return NextResponse.json({ error: "Ayar kaydı silinemedi." }, { status: 500 })
  }
}
