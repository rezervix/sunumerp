"use client"

import type {
  CalcLineInput,
  CostComponentInput,
  EngineRoundingConfig,
  ExchangeRateEntry,
  PricingRuleInput,
  UnitConversionEntry,
} from "@/lib/calculator/engine"

export interface CalcCapabilitiesUi {
  canRead: boolean
  canWrite: boolean
  canViewCostAndMargin: boolean
  canManageSettings: boolean
  canPublishTemplates: boolean
  canApproveQuotes?: boolean
  canConvertToOrder?: boolean
  roleNames: string[]
}

export interface CalcBootstrapData {
  capabilities: CalcCapabilitiesUi
  settings: {
    id: string | null
    branchId: string | null
    defaultCurrency: string
    roundingConfig: EngineRoundingConfig
    defaultTaxIncluded: boolean
    exchangeRateProvider: string
  }
  exchangeRateProviders: Array<{
    providerId: string
    displayName: string
    mode: string
    requiresApiKey: boolean
  }>
  taxRates: Array<{
    id: string
    code: string
    name: string
    rate: number
    taxType: string
    effectiveFrom: string
    effectiveTo?: string | null
    isDefault: boolean
    isSample: boolean
    notes?: string | null
    isActive: boolean
  }>
  withholdingRates: Array<{
    id: string
    code: string
    name: string
    numerator: number
    denominator: number
    ratePercent: number
    effectiveFrom: string
    effectiveTo?: string | null
    isSample: boolean
    notes?: string | null
    isActive: boolean
  }>
  exchangeRates: Array<ExchangeRateEntry & { id?: string; notes?: string | null }>
  units: Array<{
    id: string
    code: string
    name: string
    symbol: string
    dimension: string
    isBaseUnit: boolean
    factorToBase: number
    isActive: boolean
  }>
  unitConversions: UnitConversionEntry[]
  variables: Array<{
    id: string
    scope: "global" | "template" | "calculation"
    scopeId?: string | null
    key: string
    label: string
    description?: string | null
    valueType: "number" | "percent" | "currency" | "formula"
    numericValue: number
    formulaExpression?: string | null
    unit?: string | null
    effectiveFrom: string
    effectiveTo?: string | null
    isActive: boolean
  }>
  rules: Array<PricingRuleInput & { appliedCount?: number }>
  costComponents: Array<CostComponentInput & { id: string; isDefault?: boolean; isActive?: boolean; notes?: string | null }>
  tiers: Array<{
    id: string
    pricingModelConfigId?: string | null
    tierGroupCode: string
    name?: string | null
    minQty: number
    maxQty?: number | null
    unitPrice?: number | null
    discountPercent?: number | null
    mode: "volume" | "graduated"
    currency: string
    sortOrder: number
    isActive: boolean
  }>
  rateCards: Array<{
    id: string
    code: string
    name: string
    roleTitle: string
    category: string
    billingUnit: "hour" | "day" | "man_day"
    standardRate: number
    overtimeRate?: number | null
    weekendRate?: number | null
    overtimeMultiplier: number
    weekendMultiplier: number
    minDuration: number
    overageThresholdDays?: number | null
    overageExtraPercent: number
    costRate: number
    currency: string
    isActive: boolean
  }>
  bundles: Array<{
    id: string
    code: string
    name: string
    description?: string | null
    category: string
    pricingMode: "fixed_price" | "discount_percent" | "discount_amount"
    fixedPrice?: number | null
    discountPercent: number
    discountAmount: number
    distributionMethod: "proportional_price" | "equal" | "proportional_cost"
    currency: string
    items: Array<{
      id: string
      productId?: string | null
      inventoryItemId?: string | null
      name: string
      quantity: number
      unitCode: string
      unitPrice: number
      unitCost: number
      isOptional: boolean
      defaultSelected: boolean
    }>
  }>
  subscriptionPlans: Array<{
    id: string
    code: string
    name: string
    tier: "starter" | "professional" | "enterprise"
    description?: string | null
    billingPeriod: "monthly" | "yearly" | "custom"
    customPeriodMonths?: number | null
    recurringPrice: number
    recurringCost: number
    setupFee: number
    setupCost: number
    trialDays: number
    firstPeriodDiscountPct: number
    includedSeats: number
    extraSeatPrice: number
    extraSeatCost: number
    assumedMonthlyChurnPct: number
    assumedLifetimeMonths: number
    currency: string
  }>
  pricingModelConfigs: any[]
  templateCategories: Array<{
    id: string
    code: string
    name: string
    description?: string | null
    icon?: string | null
    sortOrder: number
  }>
  templates: Array<{
    id: string
    code: string
    name: string
    description?: string | null
    categoryId?: string | null
    sector: string
    pricingModel: string
    currency: string
    isPublic: boolean
    isSystem: boolean
    ownerUserId?: string | null
    defaultLines: CalcLineInput[]
    defaultCostComponents: CostComponentInput[]
    defaultVariables: any[]
    formulas: Record<string, string>
    roundingConfig?: Partial<EngineRoundingConfig> | null
    notes?: string | null
    usageCount: number
    questionnaireForms: Array<{
      id: string
      templateId: string
      code: string
      name: string
      description?: string | null
      questions: Array<{
        id: string
        code: string
        label: string
        helpText?: string | null
        questionType: "number" | "select" | "multi_select" | "boolean" | "dimension"
        variableKey: string
        options?: Array<{ label: string; value: string; numericValue?: number }>
        conditionalLogic?: any
        lineMapping?: any
        unit?: string | null
        minValue?: number | null
        maxValue?: number | null
        defaultValue?: string | null
        isRequired: boolean
        sortOrder: number
      }>
    }>
  }>
  termsTemplates?: Array<{
    id: string
    code: string
    name: string
    category: string
    bodyText: string
    isDefault: boolean
    isSample: boolean
    isActive: boolean
  }>
  part2Policy?: {
    approvalMinMarginPct: number
    approvalDiscountThresholdPct: number
    approverRoleNames: string[]
    approverUserIds: string[]
    defaultValidityDays: number
    expiryWarningDaysBefore: number
    followUpReminderDays: number
    autoCreateInvoiceOnConvert: boolean
    defaultTermsTemplateId?: string | null
  }
  catalog: {
    products: Array<{
      id: string
      source: "product"
      name: string
      unit: string
      salesPrice: number
      unitCost: number
      currency: string
      inventoryItemId?: string | null
    }>
    inventoryItems: Array<{
      id: string
      source: "inventory"
      sku: string
      name: string
      category: string
      unit: string
      salesPrice: number
      unitCost: number
      currency: string
      weightKg: number
      volumeM3: number
      productId?: string | null
    }>
    boms: Array<{
      id: string
      code: string
      name: string
      finishedItemId: string
      outputUnit: string
      unitCost: number
      materialCostPerUnit: number
      laborCostPerUnit: number
      overheadCostPerUnit: number
      currency: string
    }>
    customers: Array<{
      id: string
      name: string
      company?: string | null
      segment?: string | null
      status: string
      email?: string | null
      phone?: string | null
    }>
    leads: Array<{
      id: string
      name: string
      company?: string | null
      status: string
    }>
  }
}

export function formatMoney(amount: number, currency = "TRY"): string {
  const sym =
    currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "₺"
  const num = Number.isFinite(amount) ? amount : 0
  return `${num.toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${sym}`
}
