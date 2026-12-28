/**
 * Hesaplama ve Teklif Motoru v2 — Sunucu Veri ve ERP Entegrasyon Servisi
 *
 * Mevcut ERP altyapısını yeniden kullanır:
 * - Product + BranchPrice + InventoryItem (güncel fiyat ve maliyet)
 * - BomHeader + BomComponent (canlı BOM birim maliyet hesabı)
 * - Customer (segment, firma) + Lead (fırsat bağı)
 * - UnitConversion + UnitOfMeasure / UnitOfMeasureConversion
 */

import { prisma } from "@/lib/db"
import {
  DEFAULT_ROUNDING_CONFIG,
  roundMoney,
  validateFormula,
  type CalcLineInput,
  type CalcVariableInput,
  type CostComponentInput,
  type EngineRoundingConfig,
  type PricingRuleInput,
  type UnitConversionEntry,
} from "../engine"
import { getExchangeRateProvider } from "./exchangeRateProvider"
import { maskCustomerRecord } from "./authAndMasking"

const dbAny = prisma as any

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (raw === null || raw === undefined) return fallback
  if (typeof raw !== "string") return raw as T
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export async function getEngineSettings(branchId?: string | null): Promise<{
  id: string | null
  branchId: string | null
  defaultCurrency: string
  roundingConfig: EngineRoundingConfig
  defaultTaxIncluded: boolean
  exchangeRateProvider: string
}> {
  const rows: any[] = (await dbAny.calcEngineSetting.findMany({})) || []
  const matched =
    (branchId ? rows.find((r) => r.branchId === branchId) : null) ||
    rows.find((r) => !r.branchId) ||
    rows[0] ||
    null

  if (!matched) {
    return {
      id: null,
      branchId: branchId ?? null,
      defaultCurrency: "TRY",
      roundingConfig: { ...DEFAULT_ROUNDING_CONFIG },
      defaultTaxIncluded: false,
      exchangeRateProvider: "manual_table",
    }
  }

  return {
    id: matched.id,
    branchId: matched.branchId ?? null,
    defaultCurrency: matched.defaultCurrency || "TRY",
    defaultTaxIncluded: Boolean(matched.defaultTaxIncluded),
    exchangeRateProvider: matched.exchangeRateProvider || "manual_table",
    roundingConfig: {
      roundingMode: matched.roundingMode || "half_up",
      roundingPoint: matched.roundingPoint || "line",
      priceRoundingStrategy: matched.defaultPriceRounding || "none",
      discountOrder: matched.discountOrder || "line_then_global",
      marginWarningPercent: Number(matched.defaultMarginWarningPercent ?? 15),
      criticalMarginPercent: Number(matched.criticalMarginPercent ?? 5),
      fxSensitivityPoints: safeJsonParse<number[]>(
        matched.fxSensitivityPointsJson,
        DEFAULT_ROUNDING_CONFIG.fxSensitivityPoints
      ),
    },
  }
}

/**
 * Mevcut BOM reçetesinden canlı birim maliyet hesaplar (malzeme + fire + işçilik + genel gider).
 */
export async function computeLiveBomUnitCost(bomId: string): Promise<{
  bomId: string
  code: string
  name: string
  unitCost: number
  materialCostPerUnit: number
  laborCostPerUnit: number
  overheadCostPerUnit: number
  outputUnit: string
  currency: string
} | null> {
  const boms: any[] = (await dbAny.bomHeader.findMany({})) || []
  const bom = boms.find((b) => b.id === bomId)
  if (!bom) return null

  const [components, items] = await Promise.all([
    dbAny.bomComponent.findMany({ where: { bomId } }).catch(() => []),
    dbAny.inventoryItem.findMany({}).catch(() => []),
  ])
  const itemById = new Map<string, any>((items || []).map((it: any) => [it.id, it]))

  const outputQty = Math.max(1, Number(bom.outputQty || 1))
  let batchMaterialCost = 0
  for (const comp of components || []) {
    if (comp.isOptional) continue
    const inv = itemById.get(comp.componentItemId)
    const compUnitCost = Number(
      inv?.currentAvgCost || inv?.standardCost || inv?.fifoUnitCost || inv?.lastPurchaseCost || 0
    )
    const scrapMult = 1 + Math.max(0, Number(comp.scrapPercent || 0)) / 100
    batchMaterialCost += Number(comp.quantity || 0) * scrapMult * compUnitCost
  }

  const batchScrapMult = 1 + Math.max(0, Number(bom.scrapRatePercent || 0)) / 100
  const materialCostPerUnit = roundMoney((batchMaterialCost * batchScrapMult) / outputQty)
  const laborCostPerUnit = roundMoney(Number(bom.laborCostPerBatch || 0) / outputQty)
  const overheadCostPerUnit = roundMoney(Number(bom.overheadCostPerBatch || 0) / outputQty)
  const unitCost = roundMoney(materialCostPerUnit + laborCostPerUnit + overheadCostPerUnit)

  const finishedInv = itemById.get(bom.finishedItemId)
  return {
    bomId: bom.id,
    code: bom.code,
    name: bom.name,
    unitCost,
    materialCostPerUnit,
    laborCostPerUnit,
    overheadCostPerUnit,
    outputUnit: bom.outputUnit || finishedInv?.baseUnit || "Adet",
    currency: finishedInv?.currency || "TRY",
  }
}

/**
 * ERP katalog verisini (Ürünler, Stok Kalemleri, BOM Reçeteleri, Müşteriler, Fırsatlar) getirir.
 */
export async function getErpCatalogForCalculator(options: {
  branchId?: string | null
  canViewCostAndMargin: boolean
}) {
  const [products, branchPrices, inventoryItems, boms, customers, leads] = await Promise.all([
    dbAny.product.findMany({ where: { isActive: true } }).catch(() => []),
    dbAny.branchPrice.findMany({}).catch(() => []),
    dbAny.inventoryItem.findMany({ where: { isActive: true } }).catch(() => []),
    dbAny.bomHeader.findMany({ where: { isActive: true } }).catch(() => []),
    dbAny.customer.findMany({}).catch(() => []),
    dbAny.lead.findMany({}).catch(() => []),
  ])

  const invByProductId = new Map<string, any>()
  for (const inv of inventoryItems || []) {
    if (inv.productId) invByProductId.set(inv.productId, inv)
  }

  const priceByProductId = new Map<string, number>()
  for (const bp of branchPrices || []) {
    if (!priceByProductId.has(bp.productId) || bp.branchId === options.branchId) {
      priceByProductId.set(bp.productId, Number(bp.price || 0))
    }
  }

  const catalogProducts = (products || []).map((p: any) => {
    const linkedInv = invByProductId.get(p.id)
    const branchPrice = priceByProductId.get(p.id) ?? Number(linkedInv?.salesPrice || 0)
    const rawCost = Number(
      linkedInv?.currentAvgCost ||
        linkedInv?.standardCost ||
        linkedInv?.fifoUnitCost ||
        linkedInv?.lastPurchaseCost ||
        0
    )
    return {
      id: p.id,
      source: "product" as const,
      name: p.name,
      unit: p.unit || linkedInv?.baseUnit || "Adet",
      salesPrice: branchPrice,
      unitCost: options.canViewCostAndMargin ? rawCost : 0,
      currency: linkedInv?.currency || "TRY",
      inventoryItemId: linkedInv?.id || null,
    }
  })

  const catalogInventory = (inventoryItems || []).map((inv: any) => {
    const rawCost = Number(
      inv.currentAvgCost || inv.standardCost || inv.fifoUnitCost || inv.lastPurchaseCost || 0
    )
    return {
      id: inv.id,
      source: "inventory" as const,
      sku: inv.sku,
      name: inv.name,
      category: inv.category || "Genel",
      unit: inv.baseUnit || "Adet",
      salesPrice: Number(inv.salesPrice || 0),
      unitCost: options.canViewCostAndMargin ? rawCost : 0,
      currency: inv.currency || "TRY",
      weightKg: Number(inv.weightKg || 0),
      volumeM3: Number(inv.volumeM3 || 0),
      productId: inv.productId || null,
    }
  })

  const catalogBoms = await Promise.all(
    (boms || []).map(async (b: any) => {
      const costInfo = await computeLiveBomUnitCost(b.id)
      return {
        id: b.id,
        code: b.code,
        name: b.name,
        finishedItemId: b.finishedItemId,
        outputUnit: costInfo?.outputUnit || b.outputUnit || "Adet",
        unitCost: options.canViewCostAndMargin ? (costInfo?.unitCost ?? 0) : 0,
        materialCostPerUnit: options.canViewCostAndMargin ? (costInfo?.materialCostPerUnit ?? 0) : 0,
        laborCostPerUnit: options.canViewCostAndMargin ? (costInfo?.laborCostPerUnit ?? 0) : 0,
        overheadCostPerUnit: options.canViewCostAndMargin ? (costInfo?.overheadCostPerUnit ?? 0) : 0,
        currency: costInfo?.currency || "TRY",
      }
    })
  )

  const catalogCustomers = (customers || []).map((c: any) =>
    maskCustomerRecord(c, options.canViewCostAndMargin)
  )

  const catalogLeads = (leads || []).map((l: any) => ({
    id: l.id,
    name: l.name,
    company: l.company || null,
    status: l.status || "new",
  }))

  return {
    products: catalogProducts,
    inventoryItems: catalogInventory,
    boms: catalogBoms,
    customers: catalogCustomers,
    leads: catalogLeads,
  }
}

/**
 * Satırların `cost_plus` veya ürün/stok/BOM bağlantılı maliyetlerini sunucuda güncel DB verisiyle tazeler.
 */
export async function hydrateLinesWithLiveCosts(lines: CalcLineInput[]): Promise<CalcLineInput[]> {
  const needsLookup = lines.some((l) => l.pricingModel === "cost_plus" && (l.bomId || l.inventoryItemId))
  if (!needsLookup) return lines

  const inventoryItems: any[] = (await dbAny.inventoryItem.findMany({})) || []
  const invById = new Map<string, any>(inventoryItems.map((i) => [i.id, i]))

  const out: CalcLineInput[] = []
  for (const line of lines) {
    if (line.pricingModel === "cost_plus") {
      if (line.bomId) {
        const bomCost = await computeLiveBomUnitCost(line.bomId)
        if (bomCost && bomCost.unitCost > 0) {
          out.push({
            ...line,
            unitCost: bomCost.unitCost,
            costCurrency: line.costCurrency || bomCost.currency,
          })
          continue
        }
      }
      if (line.inventoryItemId) {
        const inv = invById.get(line.inventoryItemId)
        if (inv) {
          const liveCost = Number(
            inv.currentAvgCost || inv.standardCost || inv.fifoUnitCost || inv.lastPurchaseCost || 0
          )
          if (liveCost > 0) {
            out.push({
              ...line,
              unitCost: liveCost,
              costCurrency: line.costCurrency || inv.currency || "TRY",
            })
            continue
          }
        }
      }
    }
    out.push(line)
  }
  return out
}

/**
 * Tüm aktif motor referans tablolarını (vergi, tevkifat, kur, birim, değişken, kural, maliyet kalemi) yükler.
 */
export async function loadActiveEngineReferenceData(branchId?: string | null) {
  const settings = await getEngineSettings(branchId)
  const fxProvider = getExchangeRateProvider(settings.exchangeRateProvider)

  const [
    taxRates,
    withholdingRates,
    exchangeRates,
    units,
    uomConversions,
    legacyUnitConversions,
    variables,
    rules,
    costComponents,
    tiers,
    rateCards,
    bundles,
    bundleItems,
    subscriptionPlans,
    pricingModelConfigs,
    templateCategories,
    templates,
    questionnaireForms,
    questions,
  ] = await Promise.all([
    dbAny.taxRate.findMany({ orderBy: { rate: "asc" } }).catch(() => []),
    dbAny.withholdingRate.findMany({ orderBy: { numerator: "asc" } }).catch(() => []),
    fxProvider.listRates(),
    dbAny.unitOfMeasure.findMany({ orderBy: { dimension: "asc" } }).catch(() => []),
    dbAny.unitOfMeasureConversion.findMany({}).catch(() => []),
    dbAny.unitConversion.findMany({}).catch(() => []),
    dbAny.calcVariable.findMany({ orderBy: { key: "asc" } }).catch(() => []),
    dbAny.pricingRule.findMany({ orderBy: { priority: "asc" } }).catch(() => []),
    dbAny.costComponent.findMany({ orderBy: { sortOrder: "asc" } }).catch(() => []),
    dbAny.priceTier.findMany({ orderBy: { sortOrder: "asc" } }).catch(() => []),
    dbAny.rateCard.findMany({ orderBy: { category: "asc" } }).catch(() => []),
    dbAny.bundle.findMany({ orderBy: { name: "asc" } }).catch(() => []),
    dbAny.bundleItem.findMany({ orderBy: { sortOrder: "asc" } }).catch(() => []),
    dbAny.subscriptionPlan.findMany({ orderBy: { recurringPrice: "asc" } }).catch(() => []),
    dbAny.pricingModelConfig.findMany({ orderBy: { name: "asc" } }).catch(() => []),
    dbAny.templateCategory.findMany({ orderBy: { sortOrder: "asc" } }).catch(() => []),
    dbAny.calcTemplate.findMany({ orderBy: { name: "asc" } }).catch(() => []),
    dbAny.questionnaireForm.findMany({}).catch(() => []),
    dbAny.question.findMany({ orderBy: { sortOrder: "asc" } }).catch(() => []),
  ])

  const unitConversions: UnitConversionEntry[] = [
    ...(uomConversions || [])
      .filter((c: any) => c.isActive !== false)
      .map((c: any) => ({
        fromUnitCode: String(c.fromUnitCode).toUpperCase(),
        toUnitCode: String(c.toUnitCode).toUpperCase(),
        multiplier: Number(c.multiplier) || 1,
        offset: Number(c.offset || 0),
      })),
    ...(legacyUnitConversions || []).map((c: any) => ({
      fromUnitCode: String(c.fromUnit || "").toUpperCase(),
      toUnitCode: String(c.toUnit || "").toUpperCase(),
      multiplier: Number(c.multiplier) || 1,
    })),
  ]

  const hydratedBundles = (bundles || []).map((b: any) => ({
    ...b,
    items: (bundleItems || []).filter((it: any) => it.bundleId === b.id),
  }))

  const hydratedForms = (questionnaireForms || []).map((f: any) => ({
    ...f,
    questions: (questions || [])
      .filter((q: any) => q.formId === f.id)
      .map((q: any) => ({
        ...q,
        options: safeJsonParse(q.optionsJson, []),
        conditionalLogic: safeJsonParse(q.conditionalLogicJson, null),
        lineMapping: safeJsonParse(q.lineMappingJson, null),
      })),
  }))

  const hydratedTemplates = (templates || []).map((t: any) => ({
    ...t,
    defaultLines: safeJsonParse(t.defaultLinesJson, []),
    defaultCostComponents: safeJsonParse(t.defaultCostComponentsJson, []),
    defaultVariables: safeJsonParse(t.defaultVariablesJson, []),
    formulas: safeJsonParse(t.formulasJson, {}),
    roundingConfig: safeJsonParse(t.roundingConfigJson, null),
    questionnaireForms: hydratedForms.filter((f: any) => f.templateId === t.id),
  }))

  const parsedRules: PricingRuleInput[] = (rules || []).map((r: any) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description ?? null,
    priority: Number(r.priority ?? 100),
    conflictResolution: r.conflictResolution || "stack",
    conditions: safeJsonParse(r.conditionsJson, {}),
    effectType: r.effectType,
    effectValue: Number(r.effectValue ?? 0),
    effectCurrency: r.effectCurrency || "TRY",
    effectiveFrom: r.effectiveFrom ? new Date(r.effectiveFrom).toISOString() : null,
    effectiveTo: r.effectiveTo ? new Date(r.effectiveTo).toISOString() : null,
    isActive: r.isActive !== false,
  }))

  const parsedVariables: CalcVariableInput[] = (variables || [])
    .filter((v: any) => v.isActive !== false)
    .map((v: any) => ({
      id: v.id,
      scope: v.scope || "global",
      scopeId: v.scopeId ?? null,
      key: v.key,
      label: v.label,
      valueType: v.valueType || "number",
      numericValue: Number(v.numericValue ?? 0),
      formulaExpression: v.formulaExpression ?? null,
      unit: v.unit ?? null,
      effectiveFrom: v.effectiveFrom ? new Date(v.effectiveFrom).toISOString() : null,
      effectiveTo: v.effectiveTo ? new Date(v.effectiveTo).toISOString() : null,
    }))

  const parsedCostComponents: CostComponentInput[] = (costComponents || [])
    .filter((c: any) => c.isActive !== false)
    .map((c: any) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      layer: c.layer,
      subCategory: c.subCategory ?? null,
      valueType: c.valueType || "fixed",
      value: Number(c.value ?? 0),
      formula: c.formula ?? null,
      percentBase: c.percentBase || "sales_net",
      currency: c.currency || "TRY",
    }))

  return {
    settings,
    taxRates: taxRates || [],
    withholdingRates: withholdingRates || [],
    exchangeRates,
    units: units || [],
    unitConversions,
    rawVariables: variables || [],
    variables: parsedVariables,
    rawRules: rules || [],
    rules: parsedRules,
    rawCostComponents: costComponents || [],
    costComponents: parsedCostComponents,
    tiers: tiers || [],
    rateCards: rateCards || [],
    bundles: hydratedBundles,
    subscriptionPlans: subscriptionPlans || [],
    pricingModelConfigs: pricingModelConfigs || [],
    templateCategories: templateCategories || [],
    templates: hydratedTemplates,
    questionnaireForms: hydratedForms,
  }
}

/**
 * Değişken "nerede kullanılıyor" listesini çıkarır.
 */
export async function findVariableWhereUsed(variableKey: string) {
  const [variables, templates, costComponents, questions, calcLines] = await Promise.all([
    dbAny.calcVariable.findMany({}).catch(() => []),
    dbAny.calcTemplate.findMany({}).catch(() => []),
    dbAny.costComponent.findMany({}).catch(() => []),
    dbAny.question.findMany({}).catch(() => []),
    dbAny.calcLine.findMany({}).catch(() => []),
  ])

  const usages: Array<{
    entityType: "variable" | "template" | "cost_component" | "question" | "calculation_line"
    entityId: string
    name: string
    field: string
    expression?: string
  }> = []

  const checkExpr = (expr: string | null | undefined): boolean => {
    if (!expr || typeof expr !== "string") return false
    const v = validateFormula(expr)
    return v.referencedVariables.includes(variableKey)
  }

  for (const v of variables || []) {
    if (v.key !== variableKey && checkExpr(v.formulaExpression)) {
      usages.push({
        entityType: "variable",
        entityId: v.id,
        name: `${v.label} (${v.key})`,
        field: "formulaExpression",
        expression: v.formulaExpression,
      })
    }
  }

  for (const c of costComponents || []) {
    if (checkExpr(c.formula)) {
      usages.push({
        entityType: "cost_component",
        entityId: c.id,
        name: c.name,
        field: "formula",
        expression: c.formula,
      })
    }
  }

  for (const q of questions || []) {
    if (q.variableKey === variableKey) {
      usages.push({
        entityType: "question",
        entityId: q.id,
        name: q.label,
        field: "variableKey",
      })
    } else {
      const mapping = safeJsonParse<any>(q.lineMappingJson, null)
      if (checkExpr(mapping?.quantityFormula) || checkExpr(mapping?.unitPriceFormula)) {
        usages.push({
          entityType: "question",
          entityId: q.id,
          name: q.label,
          field: "lineMappingFormula",
          expression: mapping?.quantityFormula || mapping?.unitPriceFormula,
        })
      }
    }
  }

  for (const t of templates || []) {
    const formulas = safeJsonParse<Record<string, string>>(t.formulasJson, {})
    const lines = safeJsonParse<any[]>(t.defaultLinesJson, [])
    const vars = safeJsonParse<any[]>(t.defaultVariablesJson, [])
    let matchedExpr: string | undefined
    for (const expr of Object.values(formulas)) {
      if (checkExpr(expr)) matchedExpr = expr
    }
    if (!matchedExpr) {
      for (const l of lines) {
        if (checkExpr(l?.formulaExpression)) matchedExpr = l.formulaExpression
      }
    }
    const inDefaultVars = vars.some((dv) => dv?.key === variableKey)
    if (matchedExpr || inDefaultVars) {
      usages.push({
        entityType: "template",
        entityId: t.id,
        name: t.name,
        field: matchedExpr ? "formula" : "defaultVariables",
        expression: matchedExpr,
      })
    }
  }

  for (const line of calcLines || []) {
    if (checkExpr(line.formulaExpression)) {
      usages.push({
        entityType: "calculation_line",
        entityId: line.calculationId,
        name: line.name,
        field: "formulaExpression",
        expression: line.formulaExpression,
      })
    }
  }

  return usages
}

/**
 * Fiyat kuralının hangi hesaplamalarda uygulandığını listeler ("bu kural hangi hesapta uygulandı").
 */
export async function findPricingRuleUsages(ruleIdOrCode: string) {
  const calcs: any[] = (await dbAny.calculationHistory.findMany({ orderBy: { createdAt: "desc" } })) || []
  const matched: Array<{
    calculationId: string
    code: string | null
    title: string | null
    createdAt: string
    currency: string
    grandTotal: number
    impactAmount: number
  }> = []

  for (const c of calcs) {
    if (!c.appliedRulesJson) continue
    const traces = safeJsonParse<any[]>(c.appliedRulesJson, [])
    const hit = traces.find(
      (t) => t?.applied === true && (t.ruleId === ruleIdOrCode || t.code === ruleIdOrCode)
    )
    if (hit) {
      matched.push({
        calculationId: c.id,
        code: c.code ?? null,
        title: c.title ?? `Hesaplama #${String(c.id).slice(0, 8)}`,
        createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
        currency: c.currency || "TRY",
        grandTotal: Number(c.grandTotal ?? c.finalPrice ?? 0),
        impactAmount: Number(hit.impactAmount ?? 0),
      })
    }
  }

  return matched
}

/**
 * Sunucu tarafında gönderilen formüllerin tamamını beyaz listeli ayrıştırıcıyla doğrular.
 */
export function assertAllFormulasSafe(expressions: Array<{ label: string; expr?: string | null }>) {
  for (const item of expressions) {
    if (!item.expr || !item.expr.trim()) continue
    const check = validateFormula(item.expr)
    if (!check.valid) {
      return {
        valid: false as const,
        error: `${item.label}: ${check.error?.message || "Geçersiz formül"}`,
        position: check.error?.position ?? 0,
      }
    }
  }
  return { valid: true as const }
}
