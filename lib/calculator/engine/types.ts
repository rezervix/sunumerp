/**
 * Hesaplama ve Teklif Motoru v2 — Saf Tipler ve Sabitler
 * İstemci ("use client") ve sunucu arasında ortak kullanılır; sunucu bağımlılığı YOKTUR.
 */

export type PricingModelType =
  | "fixed"
  | "tiered"
  | "time_based"
  | "dimension_based"
  | "bundle"
  | "subscription"
  | "cost_plus"
  | "mixed"

export type TierPricingMode = "volume" | "graduated"
export type BillingTimeUnit = "hour" | "day" | "man_day"
export type SubscriptionPeriod = "monthly" | "yearly" | "custom"
export type SubscriptionTier = "starter" | "professional" | "enterprise"
export type BundlePricingMode = "fixed_price" | "discount_percent" | "discount_amount"
export type BundleDistributionMethod = "proportional_price" | "equal" | "proportional_cost"

export type RoundingMode = "half_up" | "bankers" | "ceil" | "floor"
export type RoundingPoint = "line" | "total"
export type PriceRoundingStrategy = "none" | "hundred" | "90" | "99" | "premium"
export type DiscountOrder = "line_then_global" | "global_then_line" | "compound"

export type CostLayerType =
  | "direct"
  | "labor"
  | "overhead"
  | "sales_distribution"
  | "other"

export type CostValueType = "fixed" | "percent" | "formula"
export type CostPercentBase = "direct_cost" | "subtotal_cost" | "sales_net" | "sales_gross"

export type RuleConflictResolution =
  | "stack"
  | "highest_priority"
  | "exclusive"
  | "best_for_customer"

export type RuleEffectType =
  | "discount_percent"
  | "discount_amount"
  | "surcharge_percent"
  | "surcharge_amount"
  | "free_shipping"

export type QuestionType = "number" | "select" | "multi_select" | "boolean" | "dimension"

export interface EngineRoundingConfig {
  roundingMode: RoundingMode
  roundingPoint: RoundingPoint
  priceRoundingStrategy: PriceRoundingStrategy
  discountOrder: DiscountOrder
  marginWarningPercent: number
  criticalMarginPercent: number
  fxSensitivityPoints: number[]
}

export const DEFAULT_ROUNDING_CONFIG: EngineRoundingConfig = {
  roundingMode: "half_up",
  roundingPoint: "line",
  priceRoundingStrategy: "none",
  discountOrder: "line_then_global",
  marginWarningPercent: 15,
  criticalMarginPercent: 5,
  fxSensitivityPoints: [-10, -5, 0, 5, 10, 15, 20],
}

export interface PriceTierInput {
  id?: string
  name?: string
  minQty: number
  maxQty?: number | null
  unitPrice?: number | null
  discountPercent?: number | null
  sortOrder?: number
}

export interface RateCardInput {
  id?: string
  code?: string
  name?: string
  billingUnit: BillingTimeUnit
  standardRate: number
  overtimeRate?: number | null
  weekendRate?: number | null
  overtimeMultiplier?: number
  weekendMultiplier?: number
  minDuration?: number
  overageThresholdDays?: number | null
  overageExtraPercent?: number
  costRate?: number
  currency?: string
}

export interface BundleItemInput {
  id?: string
  productId?: string | null
  inventoryItemId?: string | null
  name: string
  quantity: number
  unitCode?: string
  unitPrice: number
  unitCost: number
  isOptional?: boolean
  isSelected?: boolean
}

export interface BundleConfigInput {
  id?: string
  name?: string
  pricingMode: BundlePricingMode
  fixedPrice?: number | null
  discountPercent?: number
  discountAmount?: number
  distributionMethod?: BundleDistributionMethod
  items: BundleItemInput[]
}

export interface SubscriptionConfigInput {
  id?: string
  name?: string
  tier: SubscriptionTier
  billingPeriod: SubscriptionPeriod
  customPeriodMonths?: number | null
  recurringPrice: number
  recurringCost?: number
  setupFee?: number
  setupCost?: number
  trialDays?: number
  firstPeriodDiscountPct?: number
  includedSeats?: number
  seatCount?: number
  extraSeatPrice?: number
  extraSeatCost?: number
  assumedMonthlyChurnPct?: number
  assumedLifetimeMonths?: number
  commitmentMonths?: number
}

export interface DimensionConfigInput {
  mode: "area" | "volume" | "weight"
  width?: number
  length?: number
  height?: number
  densityKgPerUnit?: number
  directWeight?: number
  inputUnitCode?: string
  targetUnitCode?: string
  unitConversionFactor?: number
  wasteFactorPercent?: number
  minQuantity?: number
}

export interface UnitConversionEntry {
  fromUnitCode: string
  toUnitCode: string
  multiplier: number
  offset?: number
}

export interface ExchangeRateEntry {
  baseCurrency: string
  quoteCurrency: string
  rate: number
  effectiveDate: string
  providerName?: string
}

export interface CalcVariableInput {
  id?: string
  scope?: "global" | "template" | "calculation"
  scopeId?: string | null
  key: string
  label: string
  valueType: "number" | "percent" | "currency" | "formula"
  numericValue?: number
  formulaExpression?: string | null
  unit?: string | null
  effectiveFrom?: string | null
  effectiveTo?: string | null
}

export interface CostComponentInput {
  id?: string
  code?: string
  name: string
  layer: CostLayerType
  subCategory?: string | null
  valueType: CostValueType
  value: number
  formula?: string | null
  percentBase?: CostPercentBase
  currency?: string
}

export interface PricingRuleConditions {
  customerSegments?: string[]
  campaignCode?: string
  firstOrderOnly?: boolean
  minQuantity?: number
  maxQuantity?: number
  minSubtotal?: number
  maxSubtotal?: number
  pricingModels?: string[]
  currencies?: string[]
}

export interface PricingRuleInput {
  id: string
  code: string
  name: string
  description?: string | null
  priority: number
  conflictResolution: RuleConflictResolution
  conditions: PricingRuleConditions
  effectType: RuleEffectType
  effectValue: number
  effectCurrency?: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
  isActive?: boolean
}

export interface CalcLineInput {
  id?: string
  lineType?: "item" | "service" | "bundle" | "subscription" | "fee"
  name: string
  description?: string | null
  productId?: string | null
  inventoryItemId?: string | null
  bomId?: string | null
  pricingModelConfigId?: string | null
  rateCardId?: string | null
  bundleId?: string | null
  subscriptionPlanId?: string | null
  pricingModel: Exclude<PricingModelType, "mixed">
  quantity: number
  unitCode?: string
  unitPrice: number
  unitCost: number
  costCurrency?: string
  discountPercent?: number
  discountAmount?: number
  taxRateId?: string | null
  taxRatePercent: number
  withholdingRateId?: string | null
  withholdingNumerator?: number | null
  withholdingDenominator?: number | null
  formulaExpression?: string | null
  isOptional?: boolean
  isSelected?: boolean

  // Model-spesifik alanlar
  tierMode?: TierPricingMode
  tiers?: PriceTierInput[]
  rateCard?: RateCardInput
  duration?: number
  overtimeHours?: number
  weekendHours?: number
  teamSize?: number
  dimension?: DimensionConfigInput
  bundle?: BundleConfigInput
  subscription?: SubscriptionConfigInput
  costMultiplier?: number
}

export interface EngineCalculationInput {
  pricingModel: PricingModelType
  currency: string
  costCurrency?: string
  calculationDate?: string
  taxIncluded?: boolean
  globalDiscountPercent?: number
  globalDiscountAmount?: number
  shippingAmount?: number
  customerSegment?: string | null
  campaignCode?: string | null
  isFirstOrder?: boolean
  lines: CalcLineInput[]
  costComponents?: CostComponentInput[]
  variables?: CalcVariableInput[]
  rules?: PricingRuleInput[]
  exchangeRates?: ExchangeRateEntry[]
  unitConversions?: UnitConversionEntry[]
  roundingConfig?: Partial<EngineRoundingConfig>
}

// ── Sonuç Tipleri ──────────────────────────────────────────

export interface TierBreakdownItem {
  tierName: string
  minQty: number
  maxQty: number | null
  appliedQty: number
  unitPrice: number
  subtotal: number
}

export interface BundleDistributedItem {
  name: string
  quantity: number
  originalSubtotal: number
  allocatedDiscount: number
  effectiveNetAmount: number
  costTotal: number
  profit: number
  marginPercent: number
}

export interface SubscriptionMetrics {
  billingPeriod: SubscriptionPeriod
  periodMonths: number
  mrr: number
  arr: number
  firstPeriodPrice: number
  setupFee: number
  firstInvoiceTotal: number
  recurringTotal: number
  monthlyCost: number
  monthlyGrossMarginPercent: number
  assumedMonthlyChurnPct: number
  effectiveLifetimeMonths: number
  ltvRevenue: number
  ltvGrossProfit: number
  ltvFormulaText: string
  ltvAssumptionsText: string
}

export interface CalcLineResult {
  lineId: string
  name: string
  pricingModel: Exclude<PricingModelType, "mixed">
  isSelected: boolean
  effectiveQuantity: number
  unitCode: string
  effectiveUnitPrice: number
  rawSubtotal: number
  lineDiscountAmount: number
  allocatedGlobalDiscount: number
  netAmount: number
  taxRatePercent: number
  taxAmount: number
  withholdingNumerator: number
  withholdingDenominator: number
  withholdingBuyerVat: number
  withholdingSellerVat: number
  grossAmount: number
  payableAmount: number
  costCurrency: string
  exchangeRateUsed: number
  directCostInSaleCurrency: number
  lineProfit: number
  lineMarginPercent: number
  lineMarkupPercent: number
  modelDetails: {
    tierMode?: TierPricingMode
    tierBreakdown?: TierBreakdownItem[]
    timeBreakdown?: {
      billableUnits: number
      regularAmount: number
      overtimeAmount: number
      weekendAmount: number
      overageDays: number
      overageAmount: number
      teamSize: number
    }
    dimensionBreakdown?: {
      rawMeasure: number
      convertedMeasure: number
      wasteFactorPercent: number
      effectiveMeasure: number
      minQuantityApplied: boolean
      unitCode: string
    }
    bundleBreakdown?: {
      originalTotal: number
      bundleDiscountTotal: number
      effectiveBundleTotal: number
      items: BundleDistributedItem[]
    }
    subscriptionMetrics?: SubscriptionMetrics
    costPlusBreakdown?: {
      sourceUnitCost: number
      costMultiplier: number
      computedUnitPrice: number
    }
    formulaUsed?: string
  }
}

export interface CostLayerSummary {
  layer: CostLayerType
  label: string
  amount: number
  sharePercent: number
  items: Array<{
    code?: string
    name: string
    subCategory?: string | null
    valueType: CostValueType
    amount: number
    formulaUsed?: string | null
  }>
}

export interface AppliedRuleTrace {
  ruleId: string
  code: string
  name: string
  priority: number
  conflictResolution: RuleConflictResolution
  effectType: RuleEffectType
  effectValue: number
  matched: boolean
  applied: boolean
  skippedReason?: string
  impactAmount: number
}

export interface FxSensitivityRow {
  deltaPercent: number
  simulatedRate: number
  convertedTotalCost: number
  netProfit: number
  marginPercent: number
  profitDelta: number
}

export interface EngineCalculationResult {
  currency: string
  costCurrency: string
  exchangeRateUsed: number
  exchangeRateDate: string | null
  taxIncluded: boolean
  lines: CalcLineResult[]
  subtotalBeforeDiscounts: number
  lineDiscountTotal: number
  globalDiscountTotal: number
  ruleDiscountTotal: number
  ruleSurchargeTotal: number
  shippingAmount: number
  freeShippingApplied: boolean
  totalDiscount: number
  netRevenue: number
  taxTotal: number
  withholdingBuyerVatTotal: number
  withholdingSellerVatTotal: number
  grossTotal: number
  roundedGrandTotal: number
  payableByCustomerTotal: number
  directCostTotal: number
  additionalCostTotal: number
  totalCost: number
  costLayers: CostLayerSummary[]
  grossProfit: number
  netProfit: number
  marginPercent: number
  markupPercent: number
  marginFormulaText: string
  markupFormulaText: string
  marginStatus: "healthy" | "warning" | "critical"
  marginWarningThreshold: number
  criticalMarginThreshold: number
  appliedRules: AppliedRuleTrace[]
  resolvedVariables: Record<string, number>
  fxSensitivity: FxSensitivityRow[]
  subscriptionSummary: SubscriptionMetrics | null
  warnings: string[]
  roundingConfig: EngineRoundingConfig
}

export const PRICING_MODEL_LABELS: Record<PricingModelType, string> = {
  fixed: "Sabit Birim Fiyat",
  tiered: "Adet / Kademeli Fiyat",
  time_based: "Zaman Bazlı (Saat / Gün / Adam-Gün)",
  dimension_based: "Alan / Hacim / Ağırlık Bazlı",
  bundle: "Paket / Bundle Fiyatlama",
  subscription: "Abonelik / Tekrarlayan",
  cost_plus: "Maliyet + Katsayı",
  mixed: "Karma Çoklu Kalem",
}

export const COST_LAYER_LABELS: Record<CostLayerType, string> = {
  direct: "Direkt Maliyet (Hammadde / Ürün)",
  labor: "İşçilik / Operasyon",
  overhead: "Genel Gider",
  sales_distribution: "Satış / Dağıtım (Komisyon, Ödeme, Kargo, Pazarlama)",
  other: "Diğer Maliyetler",
}

export const FORMULA_FUNCTION_DOCS: Array<{
  name: string
  alias: string
  signature: string
  description: string
}> = [
  { name: "EĞER", alias: "IF", signature: "EĞER(koşul; doğruysa; yanlışsa)", description: "Koşul doğruysa ikinci, yanlışsa üçüncü değeri döndürür." },
  { name: "MIN", alias: "MIN", signature: "MIN(a; b; ...)", description: "Verilen sayıların en küçüğünü döndürür." },
  { name: "MAX", alias: "MAX", signature: "MAX(a; b; ...)", description: "Verilen sayıların en büyüğünü döndürür." },
  { name: "YUVARLA", alias: "ROUND", signature: "YUVARLA(sayı; ondalık)", description: "Sayıyı belirtilen ondalık basamağa yuvarlar." },
  { name: "TAVAN", alias: "CEIL", signature: "TAVAN(sayı)", description: "Sayıyı yukarı en yakın tamsayıya yuvarlar." },
  { name: "TABAN", alias: "FLOOR", signature: "TABAN(sayı)", description: "Sayıyı aşağı en yakın tamsayıya yuvarlar." },
  { name: "MUTLAK", alias: "ABS", signature: "MUTLAK(sayı)", description: "Sayının mutlak değerini döndürür." },
  { name: "TOPLA", alias: "SUM", signature: "TOPLA(a; b; ...)", description: "Tüm argümanların toplamını hesaplar." },
  { name: "ORTALAMA", alias: "AVG", signature: "ORTALAMA(a; b; ...)", description: "Argümanların aritmetik ortalamasını döndürür." },
  { name: "VE", alias: "AND", signature: "VE(k1; k2; ...)", description: "Tüm koşullar doğruysa 1, aksi halde 0 döndürür." },
  { name: "VEYA", alias: "OR", signature: "VEYA(k1; k2; ...)", description: "Koşullardan en az biri doğruysa 1 döndürür." },
  { name: "DEĞİL", alias: "NOT", signature: "DEĞİL(koşul)", description: "Koşulun mantıksal tersini (0 veya 1) döndürür." },
]
