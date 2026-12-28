/**
 * Hesaplama ve Teklif Motoru v2 (Parça 2) — Saf Raporlama ve Analitik Motoru
 * Tüm değerler gerçek veritabanı kayıtlarından hesaplanır; sahte veri YOKTUR.
 */

import { roundDecimal, roundMoney, safeDiv } from "./money"
import { normalizeQuoteStatus } from "./quoteDiff"
import { PRICING_MODEL_LABELS, type PricingModelType } from "./types"

export interface ReportQuoteRecord {
  id: string
  quoteGroupId?: string | null
  quoteNumber?: string | null
  code?: string | null
  title?: string | null
  versionNo?: number
  isLatestVersion?: boolean
  pricingModel?: string | null
  status?: string | null
  currency?: string | null
  costCurrency?: string | null
  customerId?: string | null
  customerName?: string | null
  userId?: string | null
  createdByName?: string | null
  subtotalAmount?: number | null
  discountAmount?: number | null
  taxAmount?: number | null
  grandTotal?: number | null
  finalPrice?: number | null
  totalCost?: number | null
  netProfit?: number | null
  marginPercent?: number | null
  validUntil?: string | null
  createdAt: string
  calculationResultJson?: string | null
}

export interface ReportScenarioRecord {
  id: string
  calculationId: string
  scenarioKey: string
  name: string
  isCustomerSelected: boolean
  grandTotal: number
  currency: string
}

export interface ReportApprovalRecord {
  id: string
  calculationId: string
  quoteNumber?: string | null
  versionNo: number
  requestedByName?: string | null
  triggerType: string
  currentMarginPct: number
  currentDiscountPct: number
  status: string
  createdAt: string
}

export interface QuoteAnalyticsReport {
  generatedAt: string
  canViewCostAndMargin: boolean
  kpis: {
    totalQuotes: number
    totalPipelineAmount: number
    wonAmount: number
    winRatePercent: number
    conversionRatePercent: number
    avgMarginPercent: number | null
    totalNetProfit: number | null
    pendingApprovalCount: number
    expiringSoonCount: number
  }
  byStatus: Array<{ status: string; count: number; totalAmount: number }>
  byModel: Array<{
    pricingModel: string
    label: string
    count: number
    wonCount: number
    totalRevenue: number
    totalCost: number | null
    netProfit: number | null
    avgMarginPercent: number | null
  }>
  discountDistribution: Array<{ bucket: string; count: number; totalDiscountAmount: number }>
  scenarioPreferences: Array<{
    scenarioKey: string
    name: string
    totalOffered: number
    customerSelectedCount: number
    selectionRatePercent: number
  }>
  subscriptionSummary: {
    quoteCount: number
    totalMrr: number
    totalArr: number
    avgMrr: number
  }
  fxSensitivitySummary: {
    foreignCurrencyQuotes: number
    totalForeignCostInTry: number | null
    estimatedProfitImpactAtPlus10Pct: number | null
    byCurrencyPair: Array<{ pair: string; count: number; totalAmount: number }>
  }
  pendingApprovals: ReportApprovalRecord[]
  expiringSoon: Array<{
    id: string
    code: string
    title: string
    customerName: string | null
    grandTotal: number
    currency: string
    validUntil: string
    daysRemaining: number
    status: string
  }>
}

export function buildQuoteAnalyticsReport(params: {
  quotes: ReportQuoteRecord[]
  scenarios: ReportScenarioRecord[]
  approvals: ReportApprovalRecord[]
  canViewCostAndMargin: boolean
  nowIso?: string
}): QuoteAnalyticsReport {
  const now = params.nowIso ? new Date(params.nowIso) : new Date()
  const nowMs = now.getTime()
  const canCost = params.canViewCostAndMargin

  // Aynı teklif grubundaki sürümlerden yalnızca en son sürümü raporlama tabanına al (çift sayım önlenir)
  const latestOnly = params.quotes.filter((q) => q.isLatestVersion !== false)

  let totalPipelineAmount = 0
  let wonAmount = 0
  let sentOrBeyond = 0
  let wonCount = 0
  let convertedCount = 0
  let marginSum = 0
  let marginCount = 0
  let totalNetProfit = 0

  const statusMap = new Map<string, { count: number; totalAmount: number }>()
  const modelMap = new Map<
    string,
    { count: number; wonCount: number; revenue: number; cost: number; profit: number; marginSum: number; marginN: number }
  >()
  const discBuckets: Record<string, { count: number; amount: number }> = {
    "%0 (İskontosuz)": { count: 0, amount: 0 },
    "%0,1 – %5": { count: 0, amount: 0 },
    "%5,1 – %10": { count: 0, amount: 0 },
    "%10,1 – %15": { count: 0, amount: 0 },
    "%15 Üstü": { count: 0, amount: 0 },
  }

  let subCount = 0
  let totalMrr = 0
  let totalArr = 0

  let fxCount = 0
  let fxCostSum = 0
  let fxPlus10Impact = 0
  const fxPairs = new Map<string, { count: number; totalAmount: number }>()

  const expiringSoon: QuoteAnalyticsReport["expiringSoon"] = []

  for (const q of latestOnly) {
    const st = normalizeQuoteStatus(q.status)
    const grand = Number(q.grandTotal ?? q.finalPrice ?? 0)
    const sub = Number(q.subtotalAmount ?? grand)
    const disc = Number(q.discountAmount ?? 0)
    const cost = Number(q.totalCost ?? 0)
    const profit = Number(q.netProfit ?? 0)
    const margin = q.marginPercent !== null && q.marginPercent !== undefined ? Number(q.marginPercent) : null

    totalPipelineAmount += grand

    const stEntry = statusMap.get(st) || { count: 0, totalAmount: 0 }
    stEntry.count++
    stEntry.totalAmount = roundMoney(stEntry.totalAmount + grand)
    statusMap.set(st, stEntry)

    if (st !== "draft" && st !== "pending_approval") sentOrBeyond++
    if (st === "approved" || st === "converted") {
      wonCount++
      wonAmount += grand
    }
    if (st === "converted") convertedCount++

    if (canCost && margin !== null && Number.isFinite(margin)) {
      marginSum += margin
      marginCount++
      totalNetProfit += profit
    }

    const modelKey = q.pricingModel || "fixed"
    const mEntry = modelMap.get(modelKey) || {
      count: 0,
      wonCount: 0,
      revenue: 0,
      cost: 0,
      profit: 0,
      marginSum: 0,
      marginN: 0,
    }
    mEntry.count++
    if (st === "approved" || st === "converted") mEntry.wonCount++
    mEntry.revenue = roundMoney(mEntry.revenue + grand)
    if (canCost) {
      mEntry.cost = roundMoney(mEntry.cost + cost)
      mEntry.profit = roundMoney(mEntry.profit + profit)
      if (margin !== null) {
        mEntry.marginSum += margin
        mEntry.marginN++
      }
    }
    modelMap.set(modelKey, mEntry)

    // İskonto dağılımı
    const discPct = sub > 0 ? (disc / sub) * 100 : 0
    const bKey =
      discPct <= 0.01
        ? "%0 (İskontosuz)"
        : discPct <= 5
          ? "%0,1 – %5"
          : discPct <= 10
            ? "%5,1 – %10"
            : discPct <= 15
              ? "%10,1 – %15"
              : "%15 Üstü"
    discBuckets[bKey].count++
    discBuckets[bKey].amount = roundMoney(discBuckets[bKey].amount + disc)

    // Abonelik MRR/ARR & Kur Duyarlılığı (calculationResultJson içinden)
    let parsedRes: any = null
    if (q.calculationResultJson) {
      try {
        parsedRes = JSON.parse(q.calculationResultJson)
      } catch {
        parsedRes = null
      }
    }
    if (parsedRes?.subscriptionSummary) {
      subCount++
      totalMrr = roundMoney(totalMrr + Number(parsedRes.subscriptionSummary.mrr || 0))
      totalArr = roundMoney(totalArr + Number(parsedRes.subscriptionSummary.arr || 0))
    }

    const saleCur = (q.currency || "TRY").toUpperCase()
    const costCur = (q.costCurrency || saleCur).toUpperCase()
    if (saleCur !== "TRY" || costCur !== "TRY" || saleCur !== costCur) {
      fxCount++
      const pair = `${costCur}/${saleCur}`
      const pEntry = fxPairs.get(pair) || { count: 0, totalAmount: 0 }
      pEntry.count++
      pEntry.totalAmount = roundMoney(pEntry.totalAmount + grand)
      fxPairs.set(pair, pEntry)
      if (canCost) {
        fxCostSum = roundMoney(fxCostSum + cost)
        const plus10 = Array.isArray(parsedRes?.fxSensitivity)
          ? parsedRes.fxSensitivity.find((r: any) => Number(r.deltaPercent) === 10)
          : null
        if (plus10) {
          fxPlus10Impact = roundMoney(fxPlus10Impact + Number(plus10.profitDelta || 0))
        }
      }
    }

    // Süresi dolmak üzere olanlar (önümüzdeki 7 gün veya gecikmiş ama hâlâ açık)
    if (
      q.validUntil &&
      (st === "sent" || st === "customer_pending" || st === "draft" || st === "pending_approval")
    ) {
      const expMs = new Date(q.validUntil).getTime()
      const daysRemaining = Math.ceil((expMs - nowMs) / 86400000)
      if (Number.isFinite(daysRemaining) && daysRemaining <= 7) {
        expiringSoon.push({
          id: q.id,
          code: q.quoteNumber || q.code || q.id.slice(0, 8),
          title: q.title || "Teklif",
          customerName: q.customerName ?? null,
          grandTotal: grand,
          currency: saleCur,
          validUntil: q.validUntil,
          daysRemaining,
          status: st,
        })
      }
    }
  }

  // Senaryo tercihleri
  const scenMap = new Map<string, { name: string; offered: number; selected: number }>()
  for (const sc of params.scenarios) {
    const key = sc.scenarioKey || sc.name
    const cur = scenMap.get(key) || { name: sc.name, offered: 0, selected: 0 }
    cur.offered++
    if (sc.isCustomerSelected) cur.selected++
    scenMap.set(key, cur)
  }

  const pendingApprovals = params.approvals.filter((a) => a.status === "pending")
  expiringSoon.sort((a, b) => a.daysRemaining - b.daysRemaining)

  return {
    generatedAt: now.toISOString(),
    canViewCostAndMargin: canCost,
    kpis: {
      totalQuotes: latestOnly.length,
      totalPipelineAmount: roundMoney(totalPipelineAmount),
      wonAmount: roundMoney(wonAmount),
      winRatePercent: roundDecimal(safeDiv(wonCount * 100, Math.max(1, sentOrBeyond), 0), 1),
      conversionRatePercent: roundDecimal(safeDiv(convertedCount * 100, Math.max(1, latestOnly.length), 0), 1),
      avgMarginPercent: canCost && marginCount > 0 ? roundDecimal(marginSum / marginCount, 2) : null,
      totalNetProfit: canCost ? roundMoney(totalNetProfit) : null,
      pendingApprovalCount: pendingApprovals.length,
      expiringSoonCount: expiringSoon.length,
    },
    byStatus: Array.from(statusMap.entries()).map(([status, v]) => ({
      status,
      count: v.count,
      totalAmount: v.totalAmount,
    })),
    byModel: Array.from(modelMap.entries()).map(([pricingModel, v]) => ({
      pricingModel,
      label: PRICING_MODEL_LABELS[pricingModel as PricingModelType] || pricingModel,
      count: v.count,
      wonCount: v.wonCount,
      totalRevenue: v.revenue,
      totalCost: canCost ? v.cost : null,
      netProfit: canCost ? v.profit : null,
      avgMarginPercent: canCost && v.marginN > 0 ? roundDecimal(v.marginSum / v.marginN, 2) : null,
    })),
    discountDistribution: Object.entries(discBuckets).map(([bucket, v]) => ({
      bucket,
      count: v.count,
      totalDiscountAmount: v.amount,
    })),
    scenarioPreferences: Array.from(scenMap.entries()).map(([scenarioKey, v]) => ({
      scenarioKey,
      name: v.name,
      totalOffered: v.offered,
      customerSelectedCount: v.selected,
      selectionRatePercent: roundDecimal(safeDiv(v.selected * 100, Math.max(1, v.offered), 0), 1),
    })),
    subscriptionSummary: {
      quoteCount: subCount,
      totalMrr,
      totalArr,
      avgMrr: subCount > 0 ? roundMoney(totalMrr / subCount) : 0,
    },
    fxSensitivitySummary: {
      foreignCurrencyQuotes: fxCount,
      totalForeignCostInTry: canCost ? fxCostSum : null,
      estimatedProfitImpactAtPlus10Pct: canCost ? fxPlus10Impact : null,
      byCurrencyPair: Array.from(fxPairs.entries()).map(([pair, v]) => ({
        pair,
        count: v.count,
        totalAmount: v.totalAmount,
      })),
    },
    pendingApprovals,
    expiringSoon,
  }
}
