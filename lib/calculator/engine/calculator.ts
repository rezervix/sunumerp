/**
 * Hesaplama ve Teklif Motoru v2 — Ana Saf Hesaplama Motoru
 *
 * 7 Fiyat Modeli + Çoklu Maliyet Katmanı + Ayarlanabilir KDV/Tevkifat +
 * Çoklu Para Birimi & Kur Duyarlılığı + Ters Hesap + Ne-Olurdu Simülasyonu +
 * Soru Formu Değerlendirici.
 *
 * İstemci ve sunucu birebir aynı saf fonksiyonları çalıştırır.
 */

import { evaluateFormula, resolveCalcVariables } from "./formula"
import {
  addMoney,
  applyPriceRoundingStrategy,
  distributeMinorExact,
  mulPercent,
  resolveExchangeRate,
  roundDecimal,
  roundMoney,
  safeDiv,
  subMoney,
} from "./money"
import { evaluatePricingRules } from "./rules"
import {
  COST_LAYER_LABELS,
  DEFAULT_ROUNDING_CONFIG,
  type BundleDistributedItem,
  type CalcLineInput,
  type CalcLineResult,
  type CostComponentInput,
  type CostLayerSummary,
  type CostLayerType,
  type EngineCalculationInput,
  type EngineCalculationResult,
  type EngineRoundingConfig,
  type FxSensitivityRow,
  type PriceTierInput,
  type RoundingMode,
  type SubscriptionMetrics,
  type TierBreakdownItem,
  type UnitConversionEntry,
} from "./types"

// ── Yardımcı: Ölçü Birimi Dönüşümü ──────────────────────────

export function resolveUnitConversionFactor(
  fromUnit: string | undefined,
  toUnit: string | undefined,
  conversions: UnitConversionEntry[] = [],
  explicitFactor?: number
): number {
  if (explicitFactor && explicitFactor > 0) return explicitFactor
  if (!fromUnit || !toUnit) return 1
  const from = fromUnit.trim().toUpperCase()
  const to = toUnit.trim().toUpperCase()
  if (from === to) return 1

  const direct = conversions.find(
    (c) => c.fromUnitCode.toUpperCase() === from && c.toUnitCode.toUpperCase() === to
  )
  if (direct && direct.multiplier > 0) return direct.multiplier

  const inverse = conversions.find(
    (c) => c.fromUnitCode.toUpperCase() === to && c.toUnitCode.toUpperCase() === from
  )
  if (inverse && inverse.multiplier > 0) return 1 / inverse.multiplier

  return 1
}

// ── Model 2: Adet / Kademeli Fiyatlama ──────────────────────

function computeTieredLine(
  quantity: number,
  baseUnitPrice: number,
  tierMode: "volume" | "graduated",
  tiers: PriceTierInput[],
  mode: RoundingMode
): { subtotal: number; effectiveUnitPrice: number; breakdown: TierBreakdownItem[] } {
  const qty = Math.max(0, quantity)
  if (qty <= 0 || tiers.length === 0) {
    const subtotal = roundMoney(qty * baseUnitPrice, mode)
    return { subtotal, effectiveUnitPrice: baseUnitPrice, breakdown: [] }
  }

  const sorted = [...tiers].sort((a, b) => a.minQty - b.minQty)

  const tierEffectivePrice = (t: PriceTierInput): number => {
    if (typeof t.unitPrice === "number" && t.unitPrice >= 0) return t.unitPrice
    if (typeof t.discountPercent === "number" && t.discountPercent >= 0) {
      return roundDecimal(baseUnitPrice * (1 - t.discountPercent / 100), 4, mode)
    }
    return baseUnitPrice
  }

  if (tierMode === "volume") {
    // Tüm miktara uygun kademe fiyatı uygulanır
    let matched = sorted[0]
    for (const t of sorted) {
      const upper = t.maxQty ?? Number.POSITIVE_INFINITY
      if (qty >= t.minQty && qty <= upper) {
        matched = t
        break
      }
      if (qty >= t.minQty) matched = t
    }
    const unitP = tierEffectivePrice(matched)
    const subtotal = roundMoney(qty * unitP, mode)
    return {
      subtotal,
      effectiveUnitPrice: roundDecimal(unitP, 4, mode),
      breakdown: [
        {
          tierName: matched.name || `${matched.minQty}–${matched.maxQty ?? "+"}`,
          minQty: matched.minQty,
          maxQty: matched.maxQty ?? null,
          appliedQty: qty,
          unitPrice: roundDecimal(unitP, 4, mode),
          subtotal,
        },
      ],
    }
  }

  // Dilimli (graduated): her kademe aralığındaki adet kendi fiyatından hesaplanır
  // Kademeler 1–9, 10–49, 50+ biçiminde (1 tabanlı inclusive) veya 0–10 şeklinde olabilir.
  let remaining = qty
  let cumulativeConsumed = 0
  let total = 0
  const breakdown: TierBreakdownItem[] = []

  for (let i = 0; i < sorted.length && remaining > 0; i++) {
    const t = sorted[i]
    const nextTier = sorted[i + 1]
    const upperBound =
      typeof t.maxQty === "number"
        ? t.maxQty
        : nextTier
          ? Math.max(t.minQty, nextTier.minQty - 1)
          : Number.POSITIVE_INFINITY

    const capacity =
      upperBound === Number.POSITIVE_INFINITY
        ? remaining
        : Math.max(0, upperBound - cumulativeConsumed)

    const sliceQty = Math.min(remaining, capacity)
    if (sliceQty <= 0) continue

    const unitP = tierEffectivePrice(t)
    const sliceSub = roundMoney(sliceQty * unitP, mode)
    total = addMoney([total, sliceSub], mode)
    breakdown.push({
      tierName: t.name || `${t.minQty}–${t.maxQty ?? "+"}`,
      minQty: t.minQty,
      maxQty: t.maxQty ?? null,
      appliedQty: sliceQty,
      unitPrice: roundDecimal(unitP, 4, mode),
      subtotal: sliceSub,
    })

    remaining -= sliceQty
    cumulativeConsumed += sliceQty
  }

  if (remaining > 0) {
    const last = sorted[sorted.length - 1]
    const unitP = tierEffectivePrice(last)
    const sliceSub = roundMoney(remaining * unitP, mode)
    total = addMoney([total, sliceSub], mode)
    breakdown.push({
      tierName: last.name || `${last.minQty}+`,
      minQty: last.minQty,
      maxQty: null,
      appliedQty: remaining,
      unitPrice: roundDecimal(unitP, 4, mode),
      subtotal: sliceSub,
    })
  }

  return {
    subtotal: total,
    effectiveUnitPrice: roundDecimal(safeDiv(total, qty, baseUnitPrice), 4, mode),
    breakdown,
  }
}

// ── Model 3: Zaman Bazlı Fiyatlama ──────────────────────────

function computeTimeBasedLine(
  line: CalcLineInput,
  mode: RoundingMode
): {
  subtotal: number
  effectiveQty: number
  effectiveUnitPrice: number
  directCostRaw: number
  breakdown: NonNullable<CalcLineResult["modelDetails"]["timeBreakdown"]>
} {
  const rc = line.rateCard
  const teamSize = Math.max(1, Math.trunc(line.teamSize ?? 1))
  const minDur = rc?.minDuration ?? 0
  const rawDuration = Math.max(0, line.duration ?? line.quantity ?? 0)
  const billableBaseDuration = Math.max(rawDuration, minDur)
  const standardRate = rc?.standardRate ?? line.unitPrice
  const overtimeRate =
    rc?.overtimeRate ?? roundDecimal(standardRate * (rc?.overtimeMultiplier ?? 1.5), 4, mode)
  const weekendRate =
    rc?.weekendRate ?? roundDecimal(standardRate * (rc?.weekendMultiplier ?? 2.0), 4, mode)

  const overtimeUnits = Math.max(0, line.overtimeHours ?? 0)
  const weekendUnits = Math.max(0, line.weekendHours ?? 0)

  const regularAmount = roundMoney(billableBaseDuration * teamSize * standardRate, mode)
  const overtimeAmount = roundMoney(overtimeUnits * teamSize * overtimeRate, mode)
  const weekendAmount = roundMoney(weekendUnits * teamSize * weekendRate, mode)

  // Süre aşımı kuralı: ör. N günü aşan her gün için ek %X
  const billingUnit = rc?.billingUnit ?? "day"
  const durationInDays =
    billingUnit === "hour" ? billableBaseDuration / 8 : billableBaseDuration
  const thresholdDays = rc?.overageThresholdDays ?? null
  const overageExtraPct = rc?.overageExtraPercent ?? 0
  let overageDays = 0
  let overageAmount = 0

  if (thresholdDays !== null && thresholdDays > 0 && durationInDays > thresholdDays && overageExtraPct > 0) {
    overageDays = roundDecimal(durationInDays - thresholdDays, 2, mode)
    const dailyRate = billingUnit === "hour" ? standardRate * 8 : standardRate
    overageAmount = roundMoney(overageDays * teamSize * dailyRate * (overageExtraPct / 100), mode)
  }

  const subtotal = addMoney([regularAmount, overtimeAmount, weekendAmount, overageAmount], mode)
  const totalBillableUnits = roundDecimal(
    (billableBaseDuration + overtimeUnits + weekendUnits) * teamSize,
    2,
    mode
  )

  const costRate = rc?.costRate && rc.costRate > 0 ? rc.costRate : line.unitCost
  const directCostRaw = roundMoney(
    (billableBaseDuration + overtimeUnits * (rc?.overtimeMultiplier ?? 1.5) + weekendUnits * (rc?.weekendMultiplier ?? 2.0)) *
      teamSize *
      costRate,
    mode
  )

  return {
    subtotal,
    effectiveQty: totalBillableUnits,
    effectiveUnitPrice: roundDecimal(safeDiv(subtotal, totalBillableUnits, standardRate), 4, mode),
    directCostRaw,
    breakdown: {
      billableUnits: totalBillableUnits,
      regularAmount,
      overtimeAmount,
      weekendAmount,
      overageDays,
      overageAmount,
      teamSize,
    },
  }
}

// ── Model 4: Alan / Hacim / Ağırlık Bazlı ───────────────────

function computeDimensionLine(
  line: CalcLineInput,
  unitConversions: UnitConversionEntry[],
  mode: RoundingMode
): {
  subtotal: number
  effectiveQty: number
  directCostRaw: number
  breakdown: NonNullable<CalcLineResult["modelDetails"]["dimensionBreakdown"]>
} {
  const dim = line.dimension
  if (!dim) {
    const qty = Math.max(0, line.quantity)
    return {
      subtotal: roundMoney(qty * line.unitPrice, mode),
      effectiveQty: qty,
      directCostRaw: roundMoney(qty * line.unitCost, mode),
      breakdown: {
        rawMeasure: qty,
        convertedMeasure: qty,
        wasteFactorPercent: 0,
        effectiveMeasure: qty,
        minQuantityApplied: false,
        unitCode: line.unitCode || "M2",
      },
    }
  }

  const w = Math.max(0, dim.width ?? 0)
  const l = Math.max(0, dim.length ?? 0)
  const h = Math.max(0, dim.height ?? 0)
  const pieceCount = Math.max(1, line.quantity || 1)

  let rawMeasure = 0
  if (dim.mode === "area") {
    rawMeasure = w * l * pieceCount
  } else if (dim.mode === "volume") {
    rawMeasure = w * l * h * pieceCount
  } else {
    // weight
    if (typeof dim.directWeight === "number" && dim.directWeight > 0) {
      rawMeasure = dim.directWeight * pieceCount
    } else {
      const vol = w > 0 && l > 0 && h > 0 ? w * l * h : w > 0 && l > 0 ? w * l : 1
      rawMeasure = vol * (dim.densityKgPerUnit ?? 1) * pieceCount
    }
  }

  const convFactor = resolveUnitConversionFactor(
    dim.inputUnitCode,
    dim.targetUnitCode,
    unitConversions,
    dim.unitConversionFactor
  )
  const convertedMeasure = roundDecimal(rawMeasure * convFactor, 4, mode)
  const wastePct = Math.max(0, dim.wasteFactorPercent ?? 0)
  const withWaste = roundDecimal(convertedMeasure * (1 + wastePct / 100), 4, mode)
  const minQty = Math.max(0, dim.minQuantity ?? 0)
  const minQuantityApplied = minQty > 0 && withWaste < minQty
  const effectiveMeasure = minQuantityApplied ? minQty : withWaste

  const subtotal = roundMoney(effectiveMeasure * line.unitPrice, mode)
  const directCostRaw = roundMoney(effectiveMeasure * line.unitCost, mode)

  return {
    subtotal,
    effectiveQty: effectiveMeasure,
    directCostRaw,
    breakdown: {
      rawMeasure: roundDecimal(rawMeasure, 4, mode),
      convertedMeasure,
      wasteFactorPercent: wastePct,
      effectiveMeasure,
      minQuantityApplied,
      unitCode: dim.targetUnitCode || line.unitCode || (dim.mode === "area" ? "M2" : dim.mode === "volume" ? "M3" : "KG"),
    },
  }
}

// ── Model 5: Paket / Bundle ─────────────────────────────────

function computeBundleLine(
  line: CalcLineInput,
  mode: RoundingMode
): {
  subtotal: number
  directCostRaw: number
  breakdown: NonNullable<CalcLineResult["modelDetails"]["bundleBreakdown"]>
} {
  const bundle = line.bundle
  const bundleQty = Math.max(1, line.quantity || 1)
  if (!bundle || !bundle.items || bundle.items.length === 0) {
    const subtotal = roundMoney(bundleQty * line.unitPrice, mode)
    const directCostRaw = roundMoney(bundleQty * line.unitCost, mode)
    return {
      subtotal,
      directCostRaw,
      breakdown: {
        originalTotal: subtotal,
        bundleDiscountTotal: 0,
        effectiveBundleTotal: subtotal,
        items: [],
      },
    }
  }

  const activeItems = bundle.items.filter((it) => !it.isOptional || it.isSelected !== false)
  const itemOriginalSubtotals = activeItems.map((it) =>
    roundMoney(it.quantity * bundleQty * it.unitPrice, mode)
  )
  const itemCosts = activeItems.map((it) =>
    roundMoney(it.quantity * bundleQty * it.unitCost, mode)
  )
  const originalTotal = addMoney(itemOriginalSubtotals, mode)
  const directCostRaw = addMoney(itemCosts, mode)

  let effectiveBundleTotal = originalTotal
  if (bundle.pricingMode === "fixed_price" && typeof bundle.fixedPrice === "number") {
    effectiveBundleTotal = roundMoney(bundle.fixedPrice * bundleQty, mode)
  } else if (bundle.pricingMode === "discount_percent") {
    const disc = mulPercent(originalTotal, Math.max(0, Math.min(100, bundle.discountPercent ?? 0)), mode)
    effectiveBundleTotal = subMoney(originalTotal, disc, mode)
  } else if (bundle.pricingMode === "discount_amount") {
    const disc = Math.min(originalTotal, roundMoney((bundle.discountAmount ?? 0) * bundleQty, mode))
    effectiveBundleTotal = subMoney(originalTotal, disc, mode)
  }

  const bundleDiscountTotal = subMoney(originalTotal, effectiveBundleTotal, mode)

  // İndirimi kalemlere dağıt (marj/maliyet raporu için kuruş hassasiyetli)
  const distMethod = bundle.distributionMethod ?? "proportional_price"
  const weights =
    distMethod === "equal"
      ? activeItems.map(() => 1)
      : distMethod === "proportional_cost"
        ? itemCosts
        : itemOriginalSubtotals

  const allocatedDiscounts = distributeMinorExact(bundleDiscountTotal, weights, mode)

  const items: BundleDistributedItem[] = activeItems.map((it, idx) => {
    const orig = itemOriginalSubtotals[idx]
    const allocDisc = allocatedDiscounts[idx] ?? 0
    const effNet = subMoney(orig, allocDisc, mode)
    const cost = itemCosts[idx]
    const profit = subMoney(effNet, cost, mode)
    const marginPercent = roundDecimal(safeDiv(profit * 100, effNet, 0), 2, mode)
    return {
      name: it.name,
      quantity: roundDecimal(it.quantity * bundleQty, 2, mode),
      originalSubtotal: orig,
      allocatedDiscount: allocDisc,
      effectiveNetAmount: effNet,
      costTotal: cost,
      profit,
      marginPercent,
    }
  })

  return {
    subtotal: effectiveBundleTotal,
    directCostRaw,
    breakdown: {
      originalTotal,
      bundleDiscountTotal,
      effectiveBundleTotal,
      items,
    },
  }
}

// ── Model 6: Abonelik / Tekrarlayan ─────────────────────────

function computeSubscriptionLine(
  line: CalcLineInput,
  mode: RoundingMode
): {
  subtotal: number
  directCostRaw: number
  metrics: SubscriptionMetrics
} {
  const sub = line.subscription
  const qty = Math.max(1, line.quantity || 1)
  const period = sub?.billingPeriod ?? "monthly"
  const periodMonths =
    period === "yearly" ? 12 : period === "custom" ? Math.max(1, sub?.customPeriodMonths ?? 3) : 1

  const baseRecurringPrice = sub?.recurringPrice ?? line.unitPrice
  const baseRecurringCost = sub?.recurringCost ?? line.unitCost
  const includedSeats = Math.max(1, sub?.includedSeats ?? 1)
  const seatCount = Math.max(includedSeats, sub?.seatCount ?? includedSeats)
  const extraSeats = Math.max(0, seatCount - includedSeats)

  const periodPricePerSub = addMoney(
    [baseRecurringPrice, roundMoney(extraSeats * (sub?.extraSeatPrice ?? 0), mode)],
    mode
  )
  const periodCostPerSub = addMoney(
    [baseRecurringCost, roundMoney(extraSeats * (sub?.extraSeatCost ?? 0), mode)],
    mode
  )

  const recurringTotal = roundMoney(periodPricePerSub * qty, mode)
  const recurringCostTotal = roundMoney(periodCostPerSub * qty, mode)

  const mrr = roundMoney(recurringTotal / periodMonths, mode)
  const arr = roundMoney(mrr * 12, mode)
  const monthlyCost = roundMoney(recurringCostTotal / periodMonths, mode)

  const firstDiscPct = Math.max(0, Math.min(100, sub?.firstPeriodDiscountPct ?? 0))
  const firstPeriodDiscount = mulPercent(recurringTotal, firstDiscPct, mode)
  const firstPeriodPrice = subMoney(recurringTotal, firstPeriodDiscount, mode)

  const setupFee = roundMoney((sub?.setupFee ?? 0) * qty, mode)
  const setupCost = roundMoney((sub?.setupCost ?? 0) * qty, mode)
  const firstInvoiceTotal = addMoney([firstPeriodPrice, setupFee], mode)
  const firstInvoiceCost = addMoney([recurringCostTotal, setupCost], mode)

  const monthlyGrossMarginPercent = roundDecimal(
    safeDiv((mrr - monthlyCost) * 100, mrr, 0),
    2,
    mode
  )

  const churnPct = Math.max(0, sub?.assumedMonthlyChurnPct ?? 0)
  const maxLifetime = Math.max(1, sub?.assumedLifetimeMonths ?? 24)
  const churnImpliedMonths = churnPct > 0 ? roundDecimal(100 / churnPct, 2, mode) : maxLifetime
  const effectiveLifetimeMonths = roundDecimal(Math.min(maxLifetime, churnImpliedMonths), 2, mode)

  const ltvRevenue = addMoney([roundMoney(mrr * effectiveLifetimeMonths, mode), setupFee], mode)
  const ltvGrossProfit = addMoney(
    [roundMoney((mrr - monthlyCost) * effectiveLifetimeMonths, mode), subMoney(setupFee, setupCost, mode)],
    mode
  )

  const ltvFormulaText =
    "LTV (Brüt Kâr) = (MRR − Aylık Maliyet) × Efektif Ömür (Ay) + (Kurulum Bedeli − Kurulum Maliyeti)"
  const ltvAssumptionsText = `Varsayımlar: Aylık kayıp oranı (churn) %${churnPct}, üst sınır ömür ${maxLifetime} ay → Efektif ömür ${effectiveLifetimeMonths} ay (min(${maxLifetime}; 100/${churnPct || "∞"})).`

  return {
    subtotal: firstInvoiceTotal,
    directCostRaw: firstInvoiceCost,
    metrics: {
      billingPeriod: period,
      periodMonths,
      mrr,
      arr,
      firstPeriodPrice,
      setupFee,
      firstInvoiceTotal,
      recurringTotal,
      monthlyCost,
      monthlyGrossMarginPercent,
      assumedMonthlyChurnPct: churnPct,
      effectiveLifetimeMonths,
      ltvRevenue,
      ltvGrossProfit,
      ltvFormulaText,
      ltvAssumptionsText,
    },
  }
}

// ── Ana Motor Fonksiyonu ────────────────────────────────────

export function runCalculationEngine(input: EngineCalculationInput): EngineCalculationResult {
  const cfg: EngineRoundingConfig = {
    ...DEFAULT_ROUNDING_CONFIG,
    ...(input.roundingConfig || {}),
  }
  const mode = cfg.roundingMode
  const saleCurrency = (input.currency || "TRY").toUpperCase()
  const defaultCostCurrency = (input.costCurrency || saleCurrency).toUpperCase()
  const exchangeRates = input.exchangeRates || []
  const unitConversions = input.unitConversions || []
  const warnings: string[] = []

  // 1. Değişkenleri çöz (kapsam + geçerlilik tarihi + döngüsel bağımlılık kontrolü)
  const varResolution = resolveCalcVariables(
    input.variables || [],
    {
      miktar: input.lines.reduce((s, l) => s + (l.isSelected === false ? 0 : l.quantity), 0),
    },
    input.calculationDate
  )
  for (const err of varResolution.errors) {
    warnings.push(`Değişken hatası (${err.key}): ${err.message}`)
  }
  const resolvedVariables = { ...varResolution.resolved }

  // Ana döviz kuru (maliyet para birimi -> satış para birimi)
  const primaryFx = resolveExchangeRate(
    defaultCostCurrency,
    saleCurrency,
    exchangeRates,
    input.calculationDate
  )
  if (!primaryFx.found && defaultCostCurrency !== saleCurrency) {
    warnings.push(
      `${defaultCostCurrency}/${saleCurrency} için kur tablosunda kayıt bulunamadı; 1.00 varsayıldı.`
    )
  }

  // 2. Satır bazlı ön hesaplama (fiyat modelleri + formül + kur dönüşümü)
  interface PreLine {
    input: CalcLineInput
    lineId: string
    isSelected: boolean
    effectiveQty: number
    unitCode: string
    effectiveUnitPrice: number
    rawSubtotal: number
    lineDiscount: number
    afterLineDiscount: number
    costCurrency: string
    fxRate: number
    directCostInSaleCurrency: number
    modelDetails: CalcLineResult["modelDetails"]
    subscriptionMetrics?: SubscriptionMetrics
  }

  const preLines: PreLine[] = []
  let firstSubscriptionMetrics: SubscriptionMetrics | null = null

  for (let i = 0; i < input.lines.length; i++) {
    const line = input.lines[i]
    const lineId = line.id || `line-${i + 1}`
    const isSelected = line.isSelected !== false
    const lineCostCurrency = (line.costCurrency || defaultCostCurrency).toUpperCase()
    const lineFx = resolveExchangeRate(
      lineCostCurrency,
      saleCurrency,
      exchangeRates,
      input.calculationDate
    )

    if (!isSelected) {
      preLines.push({
        input: line,
        lineId,
        isSelected: false,
        effectiveQty: 0,
        unitCode: line.unitCode || "ADET",
        effectiveUnitPrice: line.unitPrice,
        rawSubtotal: 0,
        lineDiscount: 0,
        afterLineDiscount: 0,
        costCurrency: lineCostCurrency,
        fxRate: lineFx.rate,
        directCostInSaleCurrency: 0,
        modelDetails: {},
      })
      continue
    }

    let effectiveQty = Math.max(0, line.quantity)
    let effectiveUnitPrice = line.unitPrice
    let rawSubtotal = 0
    let directCostRaw = 0
    let unitCode = line.unitCode || "ADET"
    const modelDetails: CalcLineResult["modelDetails"] = {}
    let subMetrics: SubscriptionMetrics | undefined

    switch (line.pricingModel) {
      case "tiered": {
        const tierMode = line.tierMode ?? "volume"
        const res = computeTieredLine(effectiveQty, line.unitPrice, tierMode, line.tiers || [], mode)
        rawSubtotal = res.subtotal
        effectiveUnitPrice = res.effectiveUnitPrice
        directCostRaw = roundMoney(effectiveQty * line.unitCost, mode)
        modelDetails.tierMode = tierMode
        modelDetails.tierBreakdown = res.breakdown
        break
      }

      case "time_based": {
        const res = computeTimeBasedLine(line, mode)
        rawSubtotal = res.subtotal
        effectiveQty = res.effectiveQty
        effectiveUnitPrice = res.effectiveUnitPrice
        directCostRaw = res.directCostRaw
        unitCode = line.rateCard?.billingUnit === "hour" ? "SAAT" : "GÜN"
        modelDetails.timeBreakdown = res.breakdown
        break
      }

      case "dimension_based": {
        const res = computeDimensionLine(line, unitConversions, mode)
        rawSubtotal = res.subtotal
        effectiveQty = res.effectiveQty
        directCostRaw = res.directCostRaw
        unitCode = res.breakdown.unitCode
        modelDetails.dimensionBreakdown = res.breakdown
        break
      }

      case "bundle": {
        const res = computeBundleLine(line, mode)
        rawSubtotal = res.subtotal
        effectiveUnitPrice = roundDecimal(safeDiv(rawSubtotal, Math.max(1, effectiveQty), rawSubtotal), 4, mode)
        directCostRaw = res.directCostRaw
        modelDetails.bundleBreakdown = res.breakdown
        break
      }

      case "subscription": {
        const res = computeSubscriptionLine(line, mode)
        rawSubtotal = res.subtotal
        effectiveUnitPrice = roundDecimal(safeDiv(rawSubtotal, Math.max(1, effectiveQty), rawSubtotal), 4, mode)
        directCostRaw = res.directCostRaw
        subMetrics = res.metrics
        modelDetails.subscriptionMetrics = res.metrics
        if (!firstSubscriptionMetrics) firstSubscriptionMetrics = res.metrics
        break
      }

      case "cost_plus": {
        const mult = line.costMultiplier && line.costMultiplier > 0 ? line.costMultiplier : 1.35
        const unitCostInSale = roundDecimal(line.unitCost * lineFx.rate, 4, mode)
        effectiveUnitPrice = roundDecimal(unitCostInSale * mult, 4, mode)
        rawSubtotal = roundMoney(effectiveQty * effectiveUnitPrice, mode)
        directCostRaw = roundMoney(effectiveQty * line.unitCost, mode)
        modelDetails.costPlusBreakdown = {
          sourceUnitCost: unitCostInSale,
          costMultiplier: mult,
          computedUnitPrice: effectiveUnitPrice,
        }
        break
      }

      case "fixed":
      default: {
        rawSubtotal = roundMoney(effectiveQty * line.unitPrice, mode)
        directCostRaw = roundMoney(effectiveQty * line.unitCost, mode)
        break
      }
    }

    // Satır düzeyinde kullanıcı tanımlı formül varsa güvenli motorla değerlendir
    if (line.formulaExpression && line.formulaExpression.trim().length > 0) {
      try {
        const lineVars: Record<string, number> = {
          ...resolvedVariables,
          miktar: effectiveQty,
          birim_fiyat: effectiveUnitPrice,
          birim_maliyet: roundDecimal(line.unitCost * lineFx.rate, 4, mode),
          ara_toplam: rawSubtotal,
          en: line.dimension?.width ?? 0,
          boy: line.dimension?.length ?? 0,
          yukseklik: line.dimension?.height ?? 0,
          sure: line.duration ?? 0,
          ekip: line.teamSize ?? 1,
          katsayi: line.costMultiplier ?? 1,
        }
        const fRes = evaluateFormula(line.formulaExpression, lineVars)
        rawSubtotal = roundMoney(Math.max(0, fRes.value), mode)
        effectiveUnitPrice = roundDecimal(safeDiv(rawSubtotal, Math.max(1, effectiveQty), rawSubtotal), 4, mode)
        modelDetails.formulaUsed = line.formulaExpression
      } catch (err) {
        warnings.push(
          `Satır '${line.name}' formül hatası: ${err instanceof Error ? err.message : "Geçersiz formül"}`
        )
      }
    }

    // KDV dahil giriş ise net ara toplama çevir
    let netRawSubtotal = rawSubtotal
    if (input.taxIncluded && line.taxRatePercent > 0) {
      netRawSubtotal = roundMoney(rawSubtotal / (1 + line.taxRatePercent / 100), mode)
    }

    // Satır iskontosu
    const lineDiscPctAmt = mulPercent(netRawSubtotal, Math.max(0, Math.min(100, line.discountPercent ?? 0)), mode)
    const lineDiscFixAmt = roundMoney(Math.max(0, line.discountAmount ?? 0), mode)
    const lineDiscount = Math.min(netRawSubtotal, addMoney([lineDiscPctAmt, lineDiscFixAmt], mode))
    const afterLineDiscount = subMoney(netRawSubtotal, lineDiscount, mode)

    const directCostInSaleCurrency = roundMoney(directCostRaw * lineFx.rate, mode)

    preLines.push({
      input: line,
      lineId,
      isSelected: true,
      effectiveQty,
      unitCode,
      effectiveUnitPrice,
      rawSubtotal: netRawSubtotal,
      lineDiscount,
      afterLineDiscount,
      costCurrency: lineCostCurrency,
      fxRate: lineFx.rate,
      directCostInSaleCurrency,
      modelDetails,
      subscriptionMetrics: subMetrics,
    })
  }

  const subtotalBeforeDiscounts = addMoney(preLines.map((p) => p.rawSubtotal), mode)
  const lineDiscountTotal = addMoney(preLines.map((p) => p.lineDiscount), mode)
  const subtotalAfterLineDiscounts = addMoney(preLines.map((p) => p.afterLineDiscount), mode)

  // 3. Genel iskonto (indirim sırası kuralına göre)
  const globalPct = Math.max(0, Math.min(100, input.globalDiscountPercent ?? 0))
  const globalFix = roundMoney(Math.max(0, input.globalDiscountAmount ?? 0), mode)
  let globalDiscountBase = subtotalAfterLineDiscounts
  if (cfg.discountOrder === "global_then_line") {
    globalDiscountBase = subtotalBeforeDiscounts
  }
  const globalDiscountRaw = addMoney([mulPercent(globalDiscountBase, globalPct, mode), globalFix], mode)
  const globalDiscountTotal = Math.min(subtotalAfterLineDiscounts, globalDiscountRaw)
  const afterManualDiscounts = subMoney(subtotalAfterLineDiscounts, globalDiscountTotal, mode)

  // 4. Fiyat Kural Motoru
  const activePricingModels = Array.from(
    new Set(preLines.filter((p) => p.isSelected).map((p) => p.input.pricingModel))
  )
  const totalQuantity = preLines.reduce((s, p) => s + p.effectiveQty, 0)
  const baseShipping = roundMoney(Math.max(0, input.shippingAmount ?? 0), mode)

  const ruleEval = evaluatePricingRules(input.rules || [], {
    customerSegment: input.customerSegment,
    campaignCode: input.campaignCode,
    isFirstOrder: input.isFirstOrder,
    totalQuantity,
    subtotalAmount: afterManualDiscounts,
    shippingAmount: baseShipping,
    pricingModels: activePricingModels,
    currency: saleCurrency,
    asOfDate: input.calculationDate,
    roundingMode: mode,
  })

  const shippingAmount = ruleEval.freeShippingApplied ? 0 : baseShipping

  // Toplam genel + kural bazlı net düzeltme tutarını satırlara oransal dağıt
  const netGlobalAdjustment = subMoney(
    addMoney([globalDiscountTotal, ruleEval.discountTotal], mode),
    ruleEval.surchargeTotal,
    mode
  )
  const activeWeights = preLines.map((p) => (p.isSelected ? p.afterLineDiscount : 0))
  const allocatedAdjustments = distributeMinorExact(netGlobalAdjustment, activeWeights, mode)

  // 5. Satır bazlı KDV, Tevkifat ve Satır Kâr/Marj hesabı
  const lineResults: CalcLineResult[] = []
  let rawSumNet = 0
  let rawSumTax = 0
  let rawSumBuyerWithhold = 0
  let rawSumSellerWithhold = 0

  for (let i = 0; i < preLines.length; i++) {
    const p = preLines[i]
    if (!p.isSelected) {
      lineResults.push({
        lineId: p.lineId,
        name: p.input.name,
        pricingModel: p.input.pricingModel,
        isSelected: false,
        effectiveQuantity: 0,
        unitCode: p.unitCode,
        effectiveUnitPrice: p.effectiveUnitPrice,
        rawSubtotal: 0,
        lineDiscountAmount: 0,
        allocatedGlobalDiscount: 0,
        netAmount: 0,
        taxRatePercent: p.input.taxRatePercent,
        taxAmount: 0,
        withholdingNumerator: 0,
        withholdingDenominator: 10,
        withholdingBuyerVat: 0,
        withholdingSellerVat: 0,
        grossAmount: 0,
        payableAmount: 0,
        costCurrency: p.costCurrency,
        exchangeRateUsed: p.fxRate,
        directCostInSaleCurrency: 0,
        lineProfit: 0,
        lineMarginPercent: 0,
        lineMarkupPercent: 0,
        modelDetails: p.modelDetails,
      })
      continue
    }

    const allocAdj = allocatedAdjustments[i] ?? 0
    const lineNet = Math.max(0, subMoney(p.afterLineDiscount, allocAdj, mode))
    const taxRate = Math.max(0, p.input.taxRatePercent ?? 0)
    const wNum = Math.max(0, p.input.withholdingNumerator ?? 0)
    const wDen = Math.max(1, p.input.withholdingDenominator ?? 10)

    const lineTaxExact = (lineNet * taxRate) / 100
    const lineTax = cfg.roundingPoint === "line" ? roundMoney(lineTaxExact, mode) : lineTaxExact
    const buyerVatExact = wNum > 0 ? (lineTax * wNum) / wDen : 0
    const buyerVat = cfg.roundingPoint === "line" ? roundMoney(buyerVatExact, mode) : buyerVatExact
    const sellerVat = cfg.roundingPoint === "line" ? subMoney(lineTax, buyerVat, mode) : lineTax - buyerVat

    const lineGross = cfg.roundingPoint === "line" ? addMoney([lineNet, lineTax], mode) : lineNet + lineTax
    const linePayable = cfg.roundingPoint === "line" ? addMoney([lineNet, sellerVat], mode) : lineNet + sellerVat

    rawSumNet += lineNet
    rawSumTax += lineTax
    rawSumBuyerWithhold += buyerVat
    rawSumSellerWithhold += sellerVat

    const lineProfit = subMoney(lineNet, p.directCostInSaleCurrency, mode)
    const lineMarginPercent = roundDecimal(safeDiv(lineProfit * 100, lineNet, 0), 2, mode)
    const lineMarkupPercent = roundDecimal(safeDiv(lineProfit * 100, p.directCostInSaleCurrency, 0), 2, mode)

    lineResults.push({
      lineId: p.lineId,
      name: p.input.name,
      pricingModel: p.input.pricingModel,
      isSelected: true,
      effectiveQuantity: p.effectiveQty,
      unitCode: p.unitCode,
      effectiveUnitPrice: p.effectiveUnitPrice,
      rawSubtotal: p.rawSubtotal,
      lineDiscountAmount: p.lineDiscount,
      allocatedGlobalDiscount: allocAdj,
      netAmount: roundMoney(lineNet, mode),
      taxRatePercent: taxRate,
      taxAmount: roundMoney(lineTax, mode),
      withholdingNumerator: wNum,
      withholdingDenominator: wDen,
      withholdingBuyerVat: roundMoney(buyerVat, mode),
      withholdingSellerVat: roundMoney(sellerVat, mode),
      grossAmount: roundMoney(lineGross, mode),
      payableAmount: roundMoney(linePayable, mode),
      costCurrency: p.costCurrency,
      exchangeRateUsed: p.fxRate,
      directCostInSaleCurrency: p.directCostInSaleCurrency,
      lineProfit,
      lineMarginPercent,
      lineMarkupPercent,
      modelDetails: p.modelDetails,
    })
  }

  const netLinesTotal = roundMoney(rawSumNet, mode)
  const netRevenue = addMoney([netLinesTotal, shippingAmount], mode)
  const taxTotal = roundMoney(rawSumTax, mode)
  const withholdingBuyerVatTotal = roundMoney(rawSumBuyerWithhold, mode)
  const withholdingSellerVatTotal = subMoney(taxTotal, withholdingBuyerVatTotal, mode)
  const grossTotal = addMoney([netRevenue, taxTotal], mode)
  const roundedGrandTotal = applyPriceRoundingStrategy(grossTotal, cfg.priceRoundingStrategy, mode)
  const payableByCustomerTotal = addMoney([netRevenue, withholdingSellerVatTotal], mode)

  // 6. Maliyet Katmanları (direkt + işçilik/operasyon + genel gider + satış/dağıtım + diğer)
  const directCostFromLines = addMoney(
    lineResults.map((l) => l.directCostInSaleCurrency),
    mode
  )

  const layerBuckets: Record<CostLayerType, CostLayerSummary["items"]> = {
    direct: [],
    labor: [],
    overhead: [],
    sales_distribution: [],
    other: [],
  }

  if (directCostFromLines > 0) {
    layerBuckets.direct.push({
      code: "LINES_DIRECT",
      name: "Kalem Direkt Maliyetleri (Ürün / Stok / BOM)",
      subCategory: "raw_material",
      valueType: "fixed",
      amount: directCostFromLines,
    })
  }

  let extraDirectCost = 0
  let runningNonSalesCost = directCostFromLines

  const evalCostComp = (comp: CostComponentInput): number => {
    const compCur = (comp.currency || saleCurrency).toUpperCase()
    const compFx = resolveExchangeRate(compCur, saleCurrency, exchangeRates, input.calculationDate)
    if (comp.valueType === "fixed") {
      return roundMoney(Math.max(0, comp.value) * compFx.rate, mode)
    }
    if (comp.valueType === "percent") {
      const base =
        comp.percentBase === "direct_cost"
          ? addMoney([directCostFromLines, extraDirectCost], mode)
          : comp.percentBase === "subtotal_cost"
            ? runningNonSalesCost
            : comp.percentBase === "sales_gross"
              ? grossTotal
              : netRevenue
      return mulPercent(base, Math.max(0, comp.value), mode)
    }
    if (comp.valueType === "formula" && comp.formula?.trim()) {
      try {
        const res = evaluateFormula(comp.formula, {
          ...resolvedVariables,
          direkt_maliyet: addMoney([directCostFromLines, extraDirectCost], mode),
          ara_maliyet: runningNonSalesCost,
          net_satis: netRevenue,
          brut_satis: grossTotal,
          miktar: totalQuantity,
          kargo: shippingAmount,
        })
        return roundMoney(Math.max(0, res.value) * compFx.rate, mode)
      } catch (err) {
        warnings.push(
          `Maliyet kalemi '${comp.name}' formül hatası: ${err instanceof Error ? err.message : "Geçersiz formül"}`
        )
        return 0
      }
    }
    return 0
  }

  // Sıralı değerlendirme: önce direkt/işçilik/genel gider, sonra satış/dağıtım ve diğer
  const layerOrder: CostLayerType[] = ["direct", "labor", "overhead", "sales_distribution", "other"]
  const allComponents = input.costComponents || []

  for (const layer of layerOrder) {
    const comps = allComponents.filter((c) => c.layer === layer)
    for (const comp of comps) {
      const amount = evalCostComp(comp)
      layerBuckets[layer].push({
        code: comp.code,
        name: comp.name,
        subCategory: comp.subCategory ?? null,
        valueType: comp.valueType,
        amount,
        formulaUsed: comp.formula ?? null,
      })
      if (layer === "direct") extraDirectCost = addMoney([extraDirectCost, amount], mode)
      if (layer !== "sales_distribution") {
        runningNonSalesCost = addMoney([runningNonSalesCost, amount], mode)
      }
    }
  }

  const directCostTotal = addMoney([directCostFromLines, extraDirectCost], mode)
  const layerTotals: Record<CostLayerType, number> = {
    direct: addMoney(layerBuckets.direct.map((i) => i.amount), mode),
    labor: addMoney(layerBuckets.labor.map((i) => i.amount), mode),
    overhead: addMoney(layerBuckets.overhead.map((i) => i.amount), mode),
    sales_distribution: addMoney(layerBuckets.sales_distribution.map((i) => i.amount), mode),
    other: addMoney(layerBuckets.other.map((i) => i.amount), mode),
  }

  const totalCost = addMoney(Object.values(layerTotals), mode)
  const additionalCostTotal = subMoney(totalCost, directCostTotal, mode)

  const costLayers: CostLayerSummary[] = layerOrder.map((layer) => ({
    layer,
    label: COST_LAYER_LABELS[layer],
    amount: layerTotals[layer],
    sharePercent: roundDecimal(safeDiv(layerTotals[layer] * 100, totalCost, 0), 2, mode),
    items: layerBuckets[layer],
  }))

  // 7. Brüt Kâr, Net Kâr, Marj (satış üzerinden) ve Markup (maliyet üzerinden)
  const grossProfit = subMoney(netRevenue, directCostTotal, mode)
  const netProfit = subMoney(netRevenue, totalCost, mode)
  const marginPercent = roundDecimal(safeDiv(netProfit * 100, netRevenue, 0), 2, mode)
  const markupPercent = roundDecimal(safeDiv(netProfit * 100, totalCost, 0), 2, mode)

  const marginStatus: EngineCalculationResult["marginStatus"] =
    marginPercent < cfg.criticalMarginPercent
      ? "critical"
      : marginPercent < cfg.marginWarningPercent
        ? "warning"
        : "healthy"

  if (marginStatus === "critical") {
    warnings.push(
      `Kritik marj uyarısı: Net kâr marjı (%${marginPercent}) kritik eşiğin (%${cfg.criticalMarginPercent}) altında.`
    )
  } else if (marginStatus === "warning") {
    warnings.push(
      `Marj uyarısı: Net kâr marjı (%${marginPercent}) hedef uyarı eşiğinin (%${cfg.marginWarningPercent}) altında.`
    )
  }

  // 8. Kur Duyarlılığı Tablosu ("kur %X değişirse kâr nasıl etkilenir")
  const foreignCostLinesTotal = addMoney(
    preLines
      .filter((p) => p.isSelected && p.costCurrency !== saleCurrency)
      .map((p) => p.directCostInSaleCurrency),
    mode
  )
  const baseFxForSensitivity =
    foreignCostLinesTotal > 0
      ? (preLines.find((p) => p.isSelected && p.costCurrency !== saleCurrency)?.fxRate ?? primaryFx.rate)
      : primaryFx.rate

  const fxSensitivity: FxSensitivityRow[] = (cfg.fxSensitivityPoints || []).map((deltaPct) => {
    const factor = 1 + deltaPct / 100
    const simulatedRate = roundDecimal(baseFxForSensitivity * factor, 4, mode)
    // Yabancı para maliyetleri varsa yalnızca o kısım kurdan etkilenir; tüm maliyet aynı dövizdeyse senaryo karşılaştırması için toplam maliyet baz alınır
    const fxExposedBase = foreignCostLinesTotal > 0 ? foreignCostLinesTotal : totalCost
    const nonExposedCost = subMoney(totalCost, fxExposedBase, mode)
    const simulatedCost = addMoney([nonExposedCost, roundMoney(fxExposedBase * factor, mode)], mode)
    const simNetProfit = subMoney(netRevenue, simulatedCost, mode)
    const simMargin = roundDecimal(safeDiv(simNetProfit * 100, netRevenue, 0), 2, mode)
    return {
      deltaPercent: deltaPct,
      simulatedRate,
      convertedTotalCost: simulatedCost,
      netProfit: simNetProfit,
      marginPercent: simMargin,
      profitDelta: subMoney(simNetProfit, netProfit, mode),
    }
  })

  const totalDiscount = addMoney(
    [lineDiscountTotal, globalDiscountTotal, ruleEval.discountTotal],
    mode
  )

  return {
    currency: saleCurrency,
    costCurrency: defaultCostCurrency,
    exchangeRateUsed: primaryFx.rate,
    exchangeRateDate: primaryFx.effectiveDate,
    taxIncluded: Boolean(input.taxIncluded),
    lines: lineResults,
    subtotalBeforeDiscounts,
    lineDiscountTotal,
    globalDiscountTotal,
    ruleDiscountTotal: ruleEval.discountTotal,
    ruleSurchargeTotal: ruleEval.surchargeTotal,
    shippingAmount,
    freeShippingApplied: ruleEval.freeShippingApplied,
    totalDiscount,
    netRevenue,
    taxTotal,
    withholdingBuyerVatTotal,
    withholdingSellerVatTotal,
    grossTotal,
    roundedGrandTotal,
    payableByCustomerTotal,
    directCostTotal,
    additionalCostTotal,
    totalCost,
    costLayers,
    grossProfit,
    netProfit,
    marginPercent,
    markupPercent,
    marginFormulaText: "Marj = (Net Kâr ÷ Net Satış) × 100",
    markupFormulaText: "Markup = (Net Kâr ÷ Toplam Maliyet) × 100",
    marginStatus,
    marginWarningThreshold: cfg.marginWarningPercent,
    criticalMarginThreshold: cfg.criticalMarginPercent,
    appliedRules: ruleEval.traces,
    resolvedVariables,
    fxSensitivity,
    subscriptionSummary: firstSubscriptionMetrics,
    warnings,
    roundingConfig: cfg,
  }
}

// ── Ters Hesap & Başa Baş & Ne-Olurdu Simülasyonu ───────────

export interface TargetMarginSolveResult {
  possible: boolean
  requiredNetPrice: number
  requiredGrossPrice: number
  impliedProfit: number
  impliedMarkupPercent: number
  error?: string
}

/**
 * Hedef Marj (%) -> Gerekli Net & Brüt Satış Fiyatı
 * Formül: Net Satış = Sabit Maliyet / (1 - HedefMarj/100 - SatışYüzdeMaliyet/100)
 */
export function solvePriceForTargetMargin(params: {
  fixedCostTotal: number
  targetMarginPercent: number
  salesPercentCostRate?: number
  taxRatePercent?: number
  roundingMode?: RoundingMode
}): TargetMarginSolveResult {
  const mode = params.roundingMode ?? "half_up"
  const salesPct = Math.max(0, params.salesPercentCostRate ?? 0)
  const denom = 1 - params.targetMarginPercent / 100 - salesPct / 100

  if (denom <= 1e-6) {
    return {
      possible: false,
      requiredNetPrice: 0,
      requiredGrossPrice: 0,
      impliedProfit: 0,
      impliedMarkupPercent: 0,
      error: `Hedef marj (%${params.targetMarginPercent}) + satışa bağlı gider (%${salesPct}) toplamı %100'ü aşamaz.`,
    }
  }

  const requiredNetPrice = roundMoney(params.fixedCostTotal / denom, mode)
  const totalCostAtTarget = addMoney(
    [params.fixedCostTotal, mulPercent(requiredNetPrice, salesPct, mode)],
    mode
  )
  const impliedProfit = subMoney(requiredNetPrice, totalCostAtTarget, mode)
  const impliedMarkupPercent = roundDecimal(safeDiv(impliedProfit * 100, totalCostAtTarget, 0), 2, mode)
  const taxAmt = mulPercent(requiredNetPrice, Math.max(0, params.taxRatePercent ?? 0), mode)
  const requiredGrossPrice = addMoney([requiredNetPrice, taxAmt], mode)

  return {
    possible: true,
    requiredNetPrice,
    requiredGrossPrice,
    impliedProfit,
    impliedMarkupPercent,
  }
}

export interface TargetProfitSolveResult {
  requiredNetRevenue: number
  requiredUnitPriceAtCurrentQty: number
  requiredQuantityAtCurrentPrice: number | null
  contributionPerUnit: number
  note?: string
}

/**
 * Hedef Kâr Tutarı -> Gerekli Satış Fiyatı ve Gerekli Miktar
 */
export function solveForTargetProfit(params: {
  targetProfit: number
  fixedCosts: number
  unitVariableCost: number
  currentUnitPrice: number
  currentQuantity: number
  roundingMode?: RoundingMode
}): TargetProfitSolveResult {
  const mode = params.roundingMode ?? "half_up"
  const qty = Math.max(1, params.currentQuantity)
  const totalCostAtCurrentQty = addMoney(
    [params.fixedCosts, roundMoney(params.unitVariableCost * qty, mode)],
    mode
  )
  const requiredNetRevenue = addMoney([totalCostAtCurrentQty, params.targetProfit], mode)
  const requiredUnitPriceAtCurrentQty = roundMoney(requiredNetRevenue / qty, mode)

  const contributionPerUnit = subMoney(params.currentUnitPrice, params.unitVariableCost, mode)
  let requiredQuantityAtCurrentPrice: number | null = null
  let note: string | undefined

  if (contributionPerUnit > 0) {
    requiredQuantityAtCurrentPrice = Math.ceil(
      (params.fixedCosts + params.targetProfit) / contributionPerUnit
    )
  } else {
    note = "Birim katkı payı (Fiyat − Birim Değişken Maliyet) sıfır veya negatif olduğu için mevcut fiyatla hedef kâra ulaşılamaz."
  }

  return {
    requiredNetRevenue,
    requiredUnitPriceAtCurrentQty,
    requiredQuantityAtCurrentPrice,
    contributionPerUnit,
    note,
  }
}

export interface BreakEvenResult {
  possible: boolean
  breakEvenQuantity: number
  breakEvenRevenue: number
  contributionPerUnit: number
  contributionMarginRatio: number
  note?: string
}

/**
 * Başa Baş (Break-Even) Noktası Hesabı
 */
export function calculateBreakEven(params: {
  fixedCosts: number
  unitPrice: number
  unitVariableCost: number
  roundingMode?: RoundingMode
}): BreakEvenResult {
  const mode = params.roundingMode ?? "half_up"
  const contributionPerUnit = subMoney(params.unitPrice, params.unitVariableCost, mode)
  if (contributionPerUnit <= 0) {
    return {
      possible: false,
      breakEvenQuantity: 0,
      breakEvenRevenue: 0,
      contributionPerUnit,
      contributionMarginRatio: 0,
      note: "Birim satış fiyatı birim değişken maliyetten büyük olmalıdır.",
    }
  }
  const exactQty = params.fixedCosts / contributionPerUnit
  const breakEvenQuantity = Math.ceil(exactQty)
  const breakEvenRevenue = roundMoney(breakEvenQuantity * params.unitPrice, mode)
  const contributionMarginRatio = roundDecimal(safeDiv(contributionPerUnit * 100, params.unitPrice, 0), 2, mode)

  return {
    possible: true,
    breakEvenQuantity,
    breakEvenRevenue,
    contributionPerUnit,
    contributionMarginRatio,
  }
}

/**
 * Ne-Olurdu (What-If) Simülasyonu:
 * Ek iskonto %, hedef toplam net fiyat veya maliyet % değişimi uygular.
 */
export function simulateWhatIf(
  baseInput: EngineCalculationInput,
  overrides: {
    extraDiscountPercent?: number
    targetNetPrice?: number | null
    costDeltaPercent?: number
  }
): EngineCalculationResult {
  const baseResult = runCalculationEngine(baseInput)
  const extraDisc = overrides.extraDiscountPercent ?? 0
  const costDelta = overrides.costDeltaPercent ?? 0

  let targetGlobalDiscPct = (baseInput.globalDiscountPercent ?? 0) + extraDisc
  let targetGlobalDiscAmount = baseInput.globalDiscountAmount ?? 0

  if (typeof overrides.targetNetPrice === "number" && overrides.targetNetPrice >= 0 && baseResult.netRevenue > 0) {
    const diff = baseResult.netRevenue - overrides.targetNetPrice
    if (diff >= 0) {
      targetGlobalDiscAmount = roundMoney(targetGlobalDiscAmount + diff)
    } else {
      // Fiyat artışı simülasyonu: satır fiyatlarını oransal ölçekle
      const scale = overrides.targetNetPrice / baseResult.netRevenue
      const scaledInput: EngineCalculationInput = {
        ...baseInput,
        lines: baseInput.lines.map((l) => ({
          ...l,
          unitPrice: roundDecimal(l.unitPrice * scale, 4),
          unitCost: roundDecimal(l.unitCost * (1 + costDelta / 100), 4),
        })),
      }
      return runCalculationEngine(scaledInput)
    }
  }

  const nextInput: EngineCalculationInput = {
    ...baseInput,
    globalDiscountPercent: Math.max(0, Math.min(100, targetGlobalDiscPct)),
    globalDiscountAmount: Math.max(0, targetGlobalDiscAmount),
    lines:
      costDelta !== 0
        ? baseInput.lines.map((l) => ({
            ...l,
            unitCost: roundDecimal(l.unitCost * (1 + costDelta / 100), 4),
          }))
        : baseInput.lines,
  }

  return runCalculationEngine(nextInput)
}

// ── Soru Formu Değerlendirici (Koşullu Gösterim + Satır Üretimi) ──

export interface QuestionnaireQuestionDef {
  id: string
  code: string
  label: string
  helpText?: string | null
  questionType: "number" | "select" | "multi_select" | "boolean" | "dimension"
  variableKey: string
  options?: Array<{ label: string; value: string; numericValue?: number }>
  conditionalLogic?: {
    dependsOnKey: string
    operator: "equals" | "not_equals" | "gt" | "gte" | "lt" | "lte" | "truthy"
    value?: string | number | boolean
  } | null
  lineMapping?: {
    lineName: string
    pricingModel: Exclude<import("./types").PricingModelType, "mixed">
    unitCode?: string
    unitPrice: number
    unitCost: number
    taxRatePercent?: number
    quantityFormula?: string
    unitPriceFormula?: string
  } | null
  unit?: string | null
  minValue?: number | null
  maxValue?: number | null
  defaultValue?: string | null
  isRequired?: boolean
  sortOrder?: number
}

export function isQuestionVisible(
  q: QuestionnaireQuestionDef,
  answers: Record<string, unknown>
): boolean {
  const cond = q.conditionalLogic
  if (!cond || !cond.dependsOnKey) return true
  const raw = answers[cond.dependsOnKey]

  switch (cond.operator) {
    case "truthy":
      return Boolean(raw) && raw !== "false" && raw !== "0"
    case "equals":
      return String(raw ?? "") === String(cond.value ?? "")
    case "not_equals":
      return String(raw ?? "") !== String(cond.value ?? "")
    case "gt":
      return Number(raw) > Number(cond.value)
    case "gte":
      return Number(raw) >= Number(cond.value)
    case "lt":
      return Number(raw) < Number(cond.value)
    case "lte":
      return Number(raw) <= Number(cond.value)
    default:
      return true
  }
}

/**
 * Anket cevaplarını değişken haritasına ve otomatik hesap satırlarına dönüştürür.
 */
export function evaluateQuestionnaireToLines(
  questions: QuestionnaireQuestionDef[],
  answers: Record<string, unknown>,
  baseVariables: Record<string, number> = {},
  defaultTaxRatePercent = 0
): {
  visibleQuestionIds: string[]
  variables: Record<string, number>
  generatedLines: CalcLineInput[]
} {
  const sorted = [...questions].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  const visibleQuestionIds: string[] = []
  const variables: Record<string, number> = { ...baseVariables }

  for (const q of sorted) {
    if (!isQuestionVisible(q, answers)) continue
    visibleQuestionIds.push(q.id)
    const raw = answers[q.variableKey] ?? q.defaultValue

    if (q.questionType === "boolean") {
      variables[q.variableKey] = raw === true || raw === "true" || raw === 1 ? 1 : 0
    } else if (q.questionType === "number") {
      variables[q.variableKey] = Number(raw) || 0
    } else if (q.questionType === "dimension") {
      if (raw && typeof raw === "object") {
        const d = raw as { width?: number; length?: number; height?: number }
        const w = Number(d.width) || 0
        const l = Number(d.length) || 0
        const h = Number(d.height) || 0
        variables[`${q.variableKey}_en`] = w
        variables[`${q.variableKey}_boy`] = l
        variables[`${q.variableKey}_yukseklik`] = h
        variables[q.variableKey] = h > 0 ? w * l * h : w * l
      } else {
        variables[q.variableKey] = Number(raw) || 0
      }
    } else if (q.questionType === "select") {
      const opt = q.options?.find((o) => o.value === String(raw))
      variables[q.variableKey] = opt?.numericValue ?? (Number(raw) || 0)
    } else if (q.questionType === "multi_select") {
      const selectedValues = Array.isArray(raw) ? raw.map(String) : []
      let sum = 0
      for (const val of selectedValues) {
        const opt = q.options?.find((o) => o.value === val)
        sum += opt?.numericValue ?? 1
      }
      variables[q.variableKey] = sum
      variables[`${q.variableKey}_adet`] = selectedValues.length
    }
  }

  const generatedLines: CalcLineInput[] = []
  for (const q of sorted) {
    if (!visibleQuestionIds.includes(q.id)) continue
    const map = q.lineMapping
    if (!map) continue

    let qty = variables[q.variableKey] ?? 0
    if (map.quantityFormula) {
      try {
        qty = evaluateFormula(map.quantityFormula, variables).value
      } catch {
        qty = 0
      }
    }
    if (qty <= 0) continue

    let unitPrice = map.unitPrice
    if (map.unitPriceFormula) {
      try {
        unitPrice = evaluateFormula(map.unitPriceFormula, variables).value
      } catch {
        unitPrice = map.unitPrice
      }
    }

    generatedLines.push({
      id: `qline-${q.code}`,
      name: map.lineName,
      pricingModel: map.pricingModel,
      quantity: roundDecimal(qty, 2),
      unitCode: map.unitCode || q.unit || "ADET",
      unitPrice: roundMoney(unitPrice),
      unitCost: roundMoney(map.unitCost),
      taxRatePercent: map.taxRatePercent ?? defaultTaxRatePercent,
      isSelected: true,
    })
  }

  return { visibleQuestionIds, variables, generatedLines }
}
