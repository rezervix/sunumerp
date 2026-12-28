/**
 * Sunum ERP — Kredi / Taksit Planı, Erken Kapama ve Çoklu Döviz / Kur Farkı Motoru
 *
 * - Gerçek anüite formülü (PMT) ile kredi/taksit amortisman tablosu
 * - BSMV/KKDF ve komisyon destekli faiz ayrımı
 * - Erken ödeme / erken kapama tasarruf ve kalan borç hesabı
 * - Tarihsel kur koruma, çapraz kur, gerçekleşmiş ve gerçekleşmemiş kur farkı hesabı
 */

import {
  fromMinor,
  resolveExchangeRate,
  roundDecimal,
  roundMoney,
  toMinor,
} from "@/lib/calculator/engine/money"
import type { ExchangeRateEntry } from "@/lib/calculator/engine/types"
import { FinanceDomainError } from "../types"

export interface LoanScheduleInput {
  principalAmount: number
  annualInterestRatePct: number
  termMonths: number
  firstPaymentDate: string | Date
  taxBsmvKkdfPct?: number
  commissionAmount?: number
}

export interface LoanInstallmentScheduleRow {
  installmentNo: number
  dueDate: string
  principalAmount: number
  interestAmount: number
  taxAndFeeAmount: number
  totalAmount: number
  remainingPrincipalAfter: number
}

export interface LoanScheduleSummary {
  monthlyInstallment: number
  totalPrincipal: number
  totalInterest: number
  totalTaxAndFee: number
  totalPayable: number
  effectiveAnnualRatePct: number
  rows: LoanInstallmentScheduleRow[]
}

/**
 * Standart eşit taksitli anüite (PMT) yöntemiyle kredi / taksit geri ödeme planı oluşturur.
 * Son taksitte kuruş yuvarlama farkı kalan anaparaya tam kapatılır.
 */
export function generateLoanAmortizationSchedule(input: LoanScheduleInput): LoanScheduleSummary {
  const principal = roundMoney(Number(input.principalAmount || 0))
  const n = Math.max(1, Math.round(Number(input.termMonths || 1)))
  const annualRate = Math.max(0, Number(input.annualInterestRatePct || 0))
  const taxPct = Math.max(0, Number(input.taxBsmvKkdfPct || 0))
  const commission = roundMoney(Math.max(0, Number(input.commissionAmount || 0)))

  if (principal <= 0) {
    throw new FinanceDomainError("INVALID_PRINCIPAL", "Anapara tutarı sıfırdan büyük olmalıdır.", 400)
  }

  const baseMonthlyRate = annualRate / 100 / 12
  const effectiveMonthlyRate = baseMonthlyRate * (1 + taxPct / 100)

  const rawMonthlyPayment =
    effectiveMonthlyRate === 0
      ? principal / n
      : (principal * (effectiveMonthlyRate * Math.pow(1 + effectiveMonthlyRate, n))) /
        (Math.pow(1 + effectiveMonthlyRate, n) - 1)

  const fixedPmtMinor = toMinor(rawMonthlyPayment)
  let remainingMinor = toMinor(principal)

  const startDt = new Date(input.firstPaymentDate)
  if (Number.isNaN(startDt.getTime())) {
    throw new FinanceDomainError("INVALID_DATE", "İlk taksit tarihi geçersiz.", 400)
  }

  const rows: LoanInstallmentScheduleRow[] = []
  let totalInterestMinor = 0
  let totalTaxFeeMinor = toMinor(commission)

  for (let i = 1; i <= n; i++) {
    const due = new Date(startDt.getTime())
    due.setMonth(due.getMonth() + (i - 1))

    const interestMinor = Math.round(remainingMinor * baseMonthlyRate)
    const taxMinor = Math.round(interestMinor * (taxPct / 100))

    let principalMinor: number
    let totalMinor: number

    if (i === n) {
      principalMinor = remainingMinor
      totalMinor = principalMinor + interestMinor + taxMinor
    } else {
      principalMinor = Math.max(0, fixedPmtMinor - interestMinor - taxMinor)
      if (principalMinor > remainingMinor) principalMinor = remainingMinor
      totalMinor = principalMinor + interestMinor + taxMinor
    }

    remainingMinor = Math.max(0, remainingMinor - principalMinor)
    totalInterestMinor += interestMinor
    totalTaxFeeMinor += taxMinor

    rows.push({
      installmentNo: i,
      dueDate: due.toISOString(),
      principalAmount: fromMinor(principalMinor),
      interestAmount: fromMinor(interestMinor),
      taxAndFeeAmount: fromMinor(taxMinor),
      totalAmount: fromMinor(totalMinor),
      remainingPrincipalAfter: fromMinor(remainingMinor),
    })
  }

  const totalPayableMinor = toMinor(principal) + totalInterestMinor + totalTaxFeeMinor
  const effectiveAnnual =
    effectiveMonthlyRate > 0 ? roundDecimal((Math.pow(1 + effectiveMonthlyRate, 12) - 1) * 100, 2) : 0

  return {
    monthlyInstallment: rows[0]?.totalAmount ?? 0,
    totalPrincipal: principal,
    totalInterest: fromMinor(totalInterestMinor),
    totalTaxAndFee: fromMinor(totalTaxFeeMinor),
    totalPayable: fromMinor(totalPayableMinor),
    effectiveAnnualRatePct: effectiveAnnual,
    rows,
  }
}

export interface EarlyPayoffInput {
  remainingPrincipal: number
  annualInterestRatePct: number
  taxBsmvKkdfPct?: number
  daysSinceLastInstallment: number
  earlyClosureFeePct?: number
  remainingPlannedInterest: number
}

export interface EarlyPayoffResult {
  remainingPrincipal: number
  accruedInterest: number
  accruedTax: number
  earlyClosurePenalty: number
  totalPayoffAmount: number
  interestSavings: number
}

/**
 * Erken kapama / erken ödeme tutarını ve elde edilecek faiz tasarrufunu hesaplar.
 */
export function calculateLoanEarlyPayoff(input: EarlyPayoffInput): EarlyPayoffResult {
  const remP = roundMoney(Math.max(0, Number(input.remainingPrincipal || 0)))
  const annualRate = Math.max(0, Number(input.annualInterestRatePct || 0))
  const taxPct = Math.max(0, Number(input.taxBsmvKkdfPct || 0))
  const days = Math.max(0, Math.round(Number(input.daysSinceLastInstallment || 0)))
  const feePct = Math.max(0, Number(input.earlyClosureFeePct ?? 1))
  const plannedInterest = roundMoney(Math.max(0, Number(input.remainingPlannedInterest || 0)))

  const accruedInterest = roundMoney(remP * (annualRate / 100) * (days / 365))
  const accruedTax = roundMoney(accruedInterest * (taxPct / 100))
  const earlyClosurePenalty = roundMoney(remP * (feePct / 100))
  const totalPayoffAmount = roundMoney(remP + accruedInterest + accruedTax + earlyClosurePenalty)
  const interestSavings = roundMoney(Math.max(0, plannedInterest - accruedInterest - accruedTax - earlyClosurePenalty))

  return {
    remainingPrincipal: remP,
    accruedInterest,
    accruedTax,
    earlyClosurePenalty,
    totalPayoffAmount,
    interestSavings,
  }
}

// ── ÇOKLU DÖVİZ & KUR FARKI MOTORU ───────────────────────────────────────────

export interface FxConversionResult {
  originalAmount: number
  originalCurrency: string
  baseCurrency: string
  exchangeRate: number
  baseAmount: number
  effectiveDate: string | null
  isCross: boolean
  found: boolean
}

export function convertCurrencyHistorical(params: {
  amount: number
  fromCurrency: string
  toCurrency?: string
  rates: ExchangeRateEntry[]
  asOfDate?: string
  explicitRate?: number | null
}): FxConversionResult {
  const from = (params.fromCurrency || "TRY").toUpperCase()
  const to = (params.toCurrency || "TRY").toUpperCase()
  const orig = roundMoney(Number(params.amount || 0))

  if (from === to) {
    return {
      originalAmount: orig,
      originalCurrency: from,
      baseCurrency: to,
      exchangeRate: 1,
      baseAmount: orig,
      effectiveDate: params.asOfDate ?? null,
      isCross: false,
      found: true,
    }
  }

  if (params.explicitRate && params.explicitRate > 0) {
    return {
      originalAmount: orig,
      originalCurrency: from,
      baseCurrency: to,
      exchangeRate: roundDecimal(params.explicitRate, 6),
      baseAmount: roundMoney(orig * params.explicitRate),
      effectiveDate: params.asOfDate ?? null,
      isCross: false,
      found: true,
    }
  }

  const resolved = resolveExchangeRate(from, to, params.rates, params.asOfDate)
  return {
    originalAmount: orig,
    originalCurrency: from,
    baseCurrency: to,
    exchangeRate: resolved.rate,
    baseAmount: roundMoney(orig * resolved.rate),
    effectiveDate: resolved.effectiveDate,
    isCross: resolved.isCross,
    found: resolved.found,
  }
}

export interface RealizedFxDiffResult {
  foreignAmount: number
  currency: string
  originalRate: number
  settlementRate: number
  originalBaseAmount: number
  settlementBaseAmount: number
  fxDiffAmount: number // + = Kambiyo Kârı (646), - = Kambiyo Zararı (656)
  isGain: boolean
  glAccountCode: "646" | "656" | null
}

/**
 * Gerçekleşmiş Kur Farkı Hesabı:
 * - RECEIVABLE (Alacak tahsilatı): Kur yükselirse KÂR (+), düşerse ZARAR (-)
 * - PAYABLE (Borç ödemesi): Kur yükselirse ZARAR (-), düşerse KÂR (+)
 */
export function calculateRealizedFxDifference(params: {
  foreignAmount: number
  currency: string
  originalRate: number
  settlementRate: number
  positionSide: "RECEIVABLE" | "PAYABLE"
}): RealizedFxDiffResult {
  const amt = roundMoney(Math.abs(Number(params.foreignAmount || 0)))
  const origRate = Number(params.originalRate || 1)
  const setRate = Number(params.settlementRate || 1)

  const origBase = roundMoney(amt * origRate)
  const setBase = roundMoney(amt * setRate)
  const rawDiff = roundMoney(setBase - origBase)
  const signedGainLoss = params.positionSide === "RECEIVABLE" ? rawDiff : roundMoney(-rawDiff)

  return {
    foreignAmount: amt,
    currency: params.currency.toUpperCase(),
    originalRate: origRate,
    settlementRate: setRate,
    originalBaseAmount: origBase,
    settlementBaseAmount: setBase,
    fxDiffAmount: signedGainLoss,
    isGain: signedGainLoss > 0,
    glAccountCode: signedGainLoss > 0 ? "646" : signedGainLoss < 0 ? "656" : null,
  }
}

export interface OpenFxPositionItem {
  id: string
  label: string
  positionSide: "RECEIVABLE" | "PAYABLE" | "CASH_BANK"
  currency: string
  foreignAmount: number
  historicalRate: number
}

export interface FxRevaluationLine {
  id: string
  label: string
  positionSide: "RECEIVABLE" | "PAYABLE" | "CASH_BANK"
  currency: string
  foreignAmount: number
  historicalRate: number
  valuationRate: number
  historicalBaseAmount: number
  revaluedBaseAmount: number
  unrealizedGainLoss: number
  glAccountCode: "646" | "656" | null
}

export interface FxRevaluationReport {
  valuationDate: string
  lines: FxRevaluationLine[]
  totalUnrealizedGain: number
  totalUnrealizedLoss: number
  netUnrealizedFxImpact: number
  currencySummary: Array<{
    currency: string
    valuationRate: number
    totalAssetsForeign: number
    totalLiabilitiesForeign: number
    netForeignPosition: number
    netBaseEquivalent: number
    netUnrealizedDiff: number
  }>
}

/**
 * Dönem Sonu Kur Değerlemesi (Gerçekleşmemiş Kur Farkları ve Döviz Pozisyon Raporu).
 */
export function computePeriodEndFxRevaluation(params: {
  valuationDate: string
  positions: OpenFxPositionItem[]
  rates: ExchangeRateEntry[]
  baseCurrency?: string
}): FxRevaluationReport {
  const base = (params.baseCurrency || "TRY").toUpperCase()
  const lines: FxRevaluationLine[] = []
  let gainMinor = 0
  let lossMinor = 0

  const byCurrency = new Map<
    string,
    {
      valuationRate: number
      assetsForeign: number
      liabForeign: number
      diffMinor: number
    }
  >()

  for (const pos of params.positions) {
    const curr = (pos.currency || base).toUpperCase()
    if (curr === base || pos.foreignAmount === 0) continue

    const resolved = resolveExchangeRate(curr, base, params.rates, params.valuationDate)
    const valRate = resolved.rate

    const sideForCalc = pos.positionSide === "PAYABLE" ? "PAYABLE" : "RECEIVABLE"
    const diff = calculateRealizedFxDifference({
      foreignAmount: pos.foreignAmount,
      currency: curr,
      originalRate: pos.historicalRate,
      settlementRate: valRate,
      positionSide: sideForCalc,
    })

    lines.push({
      id: pos.id,
      label: pos.label,
      positionSide: pos.positionSide,
      currency: curr,
      foreignAmount: pos.foreignAmount,
      historicalRate: pos.historicalRate,
      valuationRate: valRate,
      historicalBaseAmount: diff.originalBaseAmount,
      revaluedBaseAmount: diff.settlementBaseAmount,
      unrealizedGainLoss: diff.fxDiffAmount,
      glAccountCode: diff.glAccountCode,
    })

    if (diff.fxDiffAmount > 0) gainMinor += toMinor(diff.fxDiffAmount)
    else if (diff.fxDiffAmount < 0) lossMinor += toMinor(Math.abs(diff.fxDiffAmount))

    const curBucket = byCurrency.get(curr) || {
      valuationRate: valRate,
      assetsForeign: 0,
      liabForeign: 0,
      diffMinor: 0,
    }
    if (pos.positionSide === "PAYABLE") {
      curBucket.liabForeign = roundMoney(curBucket.liabForeign + pos.foreignAmount)
    } else {
      curBucket.assetsForeign = roundMoney(curBucket.assetsForeign + pos.foreignAmount)
    }
    curBucket.diffMinor += toMinor(diff.fxDiffAmount)
    byCurrency.set(curr, curBucket)
  }

  const currencySummary = Array.from(byCurrency.entries()).map(([currency, info]) => {
    const netForeign = roundMoney(info.assetsForeign - info.liabForeign)
    return {
      currency,
      valuationRate: info.valuationRate,
      totalAssetsForeign: info.assetsForeign,
      totalLiabilitiesForeign: info.liabForeign,
      netForeignPosition: netForeign,
      netBaseEquivalent: roundMoney(netForeign * info.valuationRate),
      netUnrealizedDiff: fromMinor(info.diffMinor),
    }
  })

  return {
    valuationDate: params.valuationDate,
    lines,
    totalUnrealizedGain: fromMinor(gainMinor),
    totalUnrealizedLoss: fromMinor(lossMinor),
    netUnrealizedFxImpact: fromMinor(gainMinor - lossMinor),
    currencySummary,
  }
}
