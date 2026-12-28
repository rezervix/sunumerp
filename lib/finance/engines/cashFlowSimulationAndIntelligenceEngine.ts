/**
 * Sunum ERP — Nakit Akışı Projeksiyonu, What-If Simülasyon Motoru,
 * Deterministik Finansal Anomali Tespiti, Banka Ekstresi (CSV & MT940) Ayrıştırıcı,
 * Akıllı Belge Demo OCR Motoru ve SHA-256 Değişiklik Kanıt Zinciri
 */

import crypto from "crypto"
import { fromMinor, roundDecimal, roundMoney, toMinor } from "@/lib/calculator/engine/money"
import { generateLoanAmortizationSchedule } from "./loanAndFxEngine"
import type { AnomalySeverity, AnomalyType } from "../types"

// ── 1. ÇOK UFUKLU NAKİT AKIŞI ÖNGÖRÜSÜ (ANTI-DOUBLE-COUNTING) ───────────────

export type CashFlowGranularity = "DAILY" | "WEEKLY" | "MONTHLY" | "ANNUAL"

export interface CashFlowForecastItem {
  id: string
  dedupeKey: string // Aynı finansal hareketin tahminlerde iki kez sayılmasını önler
  date: string
  direction: "INFLOW" | "OUTFLOW"
  amount: number
  category:
    | "AR_INVOICE"
    | "AP_INVOICE"
    | "CHECK_NOTE"
    | "LOAN_INSTALLMENT"
    | "RECURRING"
    | "PAYROLL"
    | "PLANNED_PO"
    | "PLANNED_SALES"
  certainty: "COMMITTED" | "LIKELY" | "PLANNED"
  label: string
}

export interface CashFlowBucketPoint {
  bucketKey: string
  label: string
  inflowCommitted: number
  inflowPlanned: number
  totalInflow: number
  outflowCommitted: number
  outflowPlanned: number
  totalOutflow: number
  netFlow: number
  projectedEndingBalance: number
  pessimisticBalance: number
  optimisticBalance: number
  isDeficitRisk: boolean
  sourcesBreakdown: Record<string, number>
}

export interface CashFlowForecastReport {
  granularity: CashFlowGranularity
  openingCashAndBankBalance: number
  totalExpectedInflows: number
  totalExpectedOutflows: number
  netProjectedChange: number
  endingProjectedBalance: number
  minProjectedBalance: number
  maxFinancingNeed: number
  cashSurplusPeak: number
  riskyPeriods: Array<{ bucketKey: string; label: string; deficitAmount: number }>
  deduplicatedCount: number
  uncertaintyNotes: string[]
  buckets: CashFlowBucketPoint[]
}

function getBucketInfo(date: Date, granularity: CashFlowGranularity): { key: string; label: string } {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")

  if (granularity === "DAILY") {
    return { key: `${y}-${m}-${d}`, label: `${d}.${m}.${y}` }
  }
  if (granularity === "WEEKLY") {
    const startOfYear = new Date(y, 0, 1)
    const diffDays = Math.floor((date.getTime() - startOfYear.getTime()) / 86_400_000)
    const week = Math.floor(diffDays / 7) + 1
    return { key: `${y}-W${String(week).padStart(2, "0")}`, label: `${y} H${week}` }
  }
  if (granularity === "ANNUAL") {
    return { key: `${y}`, label: `${y} Yılı` }
  }
  return {
    key: `${y}-${m}`,
    label: date.toLocaleString("tr-TR", { month: "short", year: "numeric" }),
  }
}

export function computeCashFlowForecast(params: {
  openingCashAndBankBalance: number
  items: CashFlowForecastItem[]
  granularity: CashFlowGranularity
  horizonCount: number
  startDate?: Date
}): CashFlowForecastReport {
  const start = new Date(params.startDate ?? new Date())
  start.setHours(0, 0, 0, 0)

  // Çift sayım önleme: dedupeKey bazında tekilleştir
  const seenKeys = new Set<string>()
  const uniqueItems: CashFlowForecastItem[] = []
  let deduplicatedCount = 0

  for (const item of params.items) {
    if (seenKeys.has(item.dedupeKey)) {
      deduplicatedCount++
      continue
    }
    seenKeys.add(item.dedupeKey)
    uniqueItems.push(item)
  }

  // Zaman dilimi kovalarını kronolojik oluştur
  const bucketsMap = new Map<
    string,
    {
      label: string
      inComm: number
      inPlan: number
      outComm: number
      outPlan: number
      sources: Record<string, number>
    }
  >()

  const count = Math.max(1, Math.min(36, params.horizonCount))
  for (let i = 0; i < count; i++) {
    const dt = new Date(start.getTime())
    if (params.granularity === "DAILY") dt.setDate(dt.getDate() + i)
    else if (params.granularity === "WEEKLY") dt.setDate(dt.getDate() + i * 7)
    else if (params.granularity === "ANNUAL") dt.setFullYear(dt.getFullYear() + i)
    else dt.setMonth(dt.getMonth() + i)

    const info = getBucketInfo(dt, params.granularity)
    if (!bucketsMap.has(info.key)) {
      bucketsMap.set(info.key, {
        label: info.label,
        inComm: 0,
        inPlan: 0,
        outComm: 0,
        outPlan: 0,
        sources: {},
      })
    }
  }

  for (const item of uniqueItems) {
    const dt = new Date(item.date)
    if (Number.isNaN(dt.getTime())) continue
    const effectiveDt = dt.getTime() < start.getTime() ? start : dt
    const info = getBucketInfo(effectiveDt, params.granularity)
    const bucket = bucketsMap.get(info.key)
    if (!bucket) continue

    const minor = toMinor(Math.max(0, Number(item.amount || 0)))
    const isCommitted = item.certainty === "COMMITTED"
    if (item.direction === "INFLOW") {
      if (isCommitted) bucket.inComm += minor
      else bucket.inPlan += minor
      bucket.sources[item.category] = roundMoney((bucket.sources[item.category] || 0) + fromMinor(minor))
    } else {
      if (isCommitted) bucket.outComm += minor
      else bucket.outPlan += minor
      bucket.sources[item.category] = roundMoney((bucket.sources[item.category] || 0) - fromMinor(minor))
    }
  }

  let runningMinor = toMinor(params.openingCashAndBankBalance)
  let pessMinor = runningMinor
  let optMinor = runningMinor
  let totalInMinor = 0
  let totalOutMinor = 0
  let minBalanceMinor = runningMinor
  let maxSurplusMinor = runningMinor

  const buckets: CashFlowBucketPoint[] = []
  const riskyPeriods: CashFlowForecastReport["riskyPeriods"] = []

  for (const [bucketKey, b] of bucketsMap.entries()) {
    const totIn = b.inComm + b.inPlan
    const totOut = b.outComm + b.outPlan
    const net = totIn - totOut

    totalInMinor += totIn
    totalOutMinor += totOut
    runningMinor += net

    // Belirsizlik bandı: planlı girişlerde -%25 / +%10, planlı çıkışlarda +%15 / -%5
    const pessNet = Math.round(b.inComm * 0.92 + b.inPlan * 0.72) - Math.round(b.outComm + b.outPlan * 1.15)
    const optNet = Math.round(b.inComm + b.inPlan * 1.1) - Math.round(b.outComm * 0.98 + b.outPlan * 0.92)
    pessMinor += pessNet
    optMinor += optNet

    if (runningMinor < minBalanceMinor) minBalanceMinor = runningMinor
    if (runningMinor > maxSurplusMinor) maxSurplusMinor = runningMinor

    const isDeficitRisk = runningMinor < 0 || pessMinor < 0
    if (runningMinor < 0) {
      riskyPeriods.push({
        bucketKey,
        label: b.label,
        deficitAmount: fromMinor(Math.abs(runningMinor)),
      })
    }

    buckets.push({
      bucketKey,
      label: b.label,
      inflowCommitted: fromMinor(b.inComm),
      inflowPlanned: fromMinor(b.inPlan),
      totalInflow: fromMinor(totIn),
      outflowCommitted: fromMinor(b.outComm),
      outflowPlanned: fromMinor(b.outPlan),
      totalOutflow: fromMinor(totOut),
      netFlow: fromMinor(net),
      projectedEndingBalance: fromMinor(runningMinor),
      pessimisticBalance: fromMinor(pessMinor),
      optimisticBalance: fromMinor(optMinor),
      isDeficitRisk,
      sourcesBreakdown: b.sources,
    })
  }

  return {
    granularity: params.granularity,
    openingCashAndBankBalance: roundMoney(params.openingCashAndBankBalance),
    totalExpectedInflows: fromMinor(totalInMinor),
    totalExpectedOutflows: fromMinor(totalOutMinor),
    netProjectedChange: fromMinor(totalInMinor - totalOutMinor),
    endingProjectedBalance: fromMinor(runningMinor),
    minProjectedBalance: fromMinor(minBalanceMinor),
    maxFinancingNeed: minBalanceMinor < 0 ? fromMinor(Math.abs(minBalanceMinor)) : 0,
    cashSurplusPeak: maxSurplusMinor > 0 ? fromMinor(maxSurplusMinor) : 0,
    riskyPeriods,
    deduplicatedCount,
    uncertaintyNotes: [
      "Kesinleşmiş (COMMITTED) kalemler: Açık faturalar, portföydeki çek/senetler ve kredi taksitleri.",
      "Planlanan (PLANNED/LIKELY) kalemler: Onaylı satın alma siparişleri, teklif/sipariş hattı, düzenli giderler ve bordro tahakkukları.",
      "Kötümser bant: Planlanan tahsilatlarda %28 gecikme/kayıp ve planlanan giderlerde %15 maliyet artışı varsayar.",
      deduplicatedCount > 0
        ? `Çift sayım koruması: ${deduplicatedCount} adet çakışan kalem otomatik tekilleştirildi.`
        : "Çift sayım koruması aktif: Fatura/çek/taksit çakışması bulunmadı.",
    ],
    buckets,
  }
}

// ── 2. WHAT-IF FİNANSAL SİMÜLASYON MOTORU (ZERO DB SIDE-EFFECT) ──────────────

export interface WhatIfBaseline {
  monthlyRevenue: number
  monthlyCogs: number
  monthlyOperatingExpense: number
  currentCashAndBank: number
  openReceivables: number
  openPayables: number
  monthlyBudgetExpense: number
}

export interface WhatIfAssumptions {
  horizonMonths: number
  revenueChangePct?: number // ör. +10
  expenseChangePct?: number // ör. +15
  supplierPriceIncreasePct?: number // COGS etkisi
  newHireCount?: number
  avgMonthlyCostPerHire?: number
  newBranchSetupCapex?: number
  newBranchMonthlyOpex?: number
  customerPaymentDelayDays?: number // ör. +15 gün gecikme
  newLoanPrincipal?: number
  newLoanAnnualRatePct?: number
  newLoanTermMonths?: number
  capexAssetCost?: number // araç/makine alımı
  capexUsefulLifeYears?: number
}

export interface WhatIfSimulationResult {
  horizonMonths: number
  baseline: {
    totalRevenue: number
    totalCostAndExpense: number
    grossProfit: number
    netProfit: number
    endingCash: number
    budgetUtilizationPct: number
  }
  projected: {
    totalRevenue: number
    totalCostAndExpense: number
    grossProfit: number
    netProfit: number
    endingCash: number
    endingReceivables: number
    endingPayables: number
    budgetUtilizationPct: number
    newLoanMonthlyPayment: number
    additionalMonthlyDepreciation: number
  }
  delta: {
    revenueDelta: number
    expenseDelta: number
    grossProfitDelta: number
    netProfitDelta: number
    cashDelta: number
    budgetImpactDelta: number
  }
  monthlySeries: Array<{
    month: string
    baselineCash: number
    projectedCash: number
    baselineNetProfit: number
    projectedNetProfit: number
  }>
  risks: Array<{ severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"; title: string; detail: string }>
}

export function runWhatIfSimulation(
  baseline: WhatIfBaseline,
  assumptions: WhatIfAssumptions
): WhatIfSimulationResult {
  const months = Math.max(1, Math.min(36, Math.round(assumptions.horizonMonths || 6)))

  const revMult = 1 + (Number(assumptions.revenueChangePct || 0) / 100)
  const expMult = 1 + (Number(assumptions.expenseChangePct || 0) / 100)
  const supMult = 1 + (Number(assumptions.supplierPriceIncreasePct || 0) / 100)

  const newHiresMonthly =
    Math.max(0, Number(assumptions.newHireCount || 0)) *
    Math.max(0, Number(assumptions.avgMonthlyCostPerHire || 0))
  const branchCapex = Math.max(0, Number(assumptions.newBranchSetupCapex || 0))
  const branchMonthlyOpex = Math.max(0, Number(assumptions.newBranchMonthlyOpex || 0))
  const delayDays = Math.max(0, Number(assumptions.customerPaymentDelayDays || 0))
  const capexAsset = Math.max(0, Number(assumptions.capexAssetCost || 0))
  const capexLifeYears = Math.max(1, Number(assumptions.capexUsefulLifeYears || 5))
  const additionalMonthlyDepreciation = capexAsset > 0 ? roundMoney(capexAsset / (capexLifeYears * 12)) : 0

  let newLoanMonthlyPayment = 0
  let newLoanMonthlyInterestAvg = 0
  const loanPrincipal = Math.max(0, Number(assumptions.newLoanPrincipal || 0))
  if (loanPrincipal > 0) {
    const sched = generateLoanAmortizationSchedule({
      principalAmount: loanPrincipal,
      annualInterestRatePct: Math.max(0, Number(assumptions.newLoanAnnualRatePct || 36)),
      termMonths: Math.max(1, Number(assumptions.newLoanTermMonths || 24)),
      firstPaymentDate: new Date().toISOString(),
    })
    newLoanMonthlyPayment = sched.monthlyInstallment
    newLoanMonthlyInterestAvg = roundMoney(sched.totalInterest / Math.max(1, sched.rows.length))
  }

  // Baz & Projeksiyon aylık akış
  const baseMonthlyRev = roundMoney(baseline.monthlyRevenue)
  const baseMonthlyCogs = roundMoney(baseline.monthlyCogs)
  const baseMonthlyOpex = roundMoney(baseline.monthlyOperatingExpense)
  const baseMonthlyGross = roundMoney(baseMonthlyRev - baseMonthlyCogs)
  const baseMonthlyNet = roundMoney(baseMonthlyGross - baseMonthlyOpex)

  const projMonthlyRev = roundMoney(baseMonthlyRev * revMult)
  const projMonthlyCogs = roundMoney(baseMonthlyCogs * revMult * supMult)
  const projMonthlyOpex = roundMoney(
    baseMonthlyOpex * expMult +
      newHiresMonthly +
      branchMonthlyOpex +
      additionalMonthlyDepreciation +
      newLoanMonthlyInterestAvg
  )
  const projMonthlyGross = roundMoney(projMonthlyRev - projMonthlyCogs)
  const projMonthlyNet = roundMoney(projMonthlyGross - projMonthlyOpex)

  // Gecikmenin işletme sermayesi (AR) nakit kilitleme etkisi
  const workingCapitalDrag = roundMoney((projMonthlyRev / 30) * delayDays)

  let baseCash = roundMoney(baseline.currentCashAndBank)
  // Kredi girişi + şube/demirbaş başlangıç nakit çıkışı (1. ayda)
  let projCash = roundMoney(baseline.currentCashAndBank + loanPrincipal - branchCapex - capexAsset)

  const monthlySeries: WhatIfSimulationResult["monthlySeries"] = []
  const now = new Date()

  for (let m = 1; m <= months; m++) {
    const dt = new Date(now.getFullYear(), now.getMonth() + m, 1)
    const label = dt.toLocaleString("tr-TR", { month: "short", year: "numeric" })

    baseCash = roundMoney(baseCash + baseMonthlyNet)

    // Nakit akışında amortisman nakit dışı giderdir, kredi anapara ödemesi nakit çıkışıdır
    const loanPrincipalPart = Math.max(0, newLoanMonthlyPayment - newLoanMonthlyInterestAvg)
    const monthDelayCashHit = m === 1 ? workingCapitalDrag : 0
    const projMonthlyCashDelta = roundMoney(
      projMonthlyNet + additionalMonthlyDepreciation - loanPrincipalPart - monthDelayCashHit
    )
    projCash = roundMoney(projCash + projMonthlyCashDelta)

    monthlySeries.push({
      month: label,
      baselineCash: baseCash,
      projectedCash: projCash,
      baselineNetProfit: baseMonthlyNet,
      projectedNetProfit: projMonthlyNet,
    })
  }

  const baseTotalRev = roundMoney(baseMonthlyRev * months)
  const baseTotalExp = roundMoney((baseMonthlyCogs + baseMonthlyOpex) * months)
  const projTotalRev = roundMoney(projMonthlyRev * months)
  const projTotalExp = roundMoney((projMonthlyCogs + projMonthlyOpex) * months)

  const totalBudget = roundMoney(baseline.monthlyBudgetExpense * months)
  const baseBudgetPct = totalBudget > 0 ? roundDecimal((baseTotalExp / totalBudget) * 100, 1) : 0
  const projBudgetPct = totalBudget > 0 ? roundDecimal((projTotalExp / totalBudget) * 100, 1) : 0

  const risks: WhatIfSimulationResult["risks"] = []
  const minProjCash = Math.min(...monthlySeries.map((s) => s.projectedCash))
  if (minProjCash < 0) {
    risks.push({
      severity: "CRITICAL",
      title: "Nakit Açığı Riski",
      detail: `Simülasyon ufkunda nakit bakiyesi ${minProjCash.toLocaleString("tr-TR")} ₺ seviyesine düşüyor.`,
    })
  }
  if (projMonthlyNet < 0) {
    risks.push({
      severity: "HIGH",
      title: "Negatif Aylık Kârlılık",
      detail: `Aylık net kâr ${projMonthlyNet.toLocaleString("tr-TR")} ₺ düzeyine geriliyor; maliyet/fiyatlama revizyonu gerekli.`,
    })
  }
  if (projBudgetPct > 100) {
    risks.push({
      severity: "HIGH",
      title: "Bütçe Aşımı",
      detail: `Öngörülen toplam harcama mevcut bütçenin %${projBudgetPct}'ine ulaşıyor.`,
    })
  }
  if (delayDays >= 15) {
    risks.push({
      severity: "MEDIUM",
      title: "İşletme Sermayesi Sıkışması",
      detail: `Müşteri tahsilatlarının ${delayDays} gün gecikmesi yaklaşık ${workingCapitalDrag.toLocaleString("tr-TR")} ₺ nakdi alacaklarda kilitliyor.`,
    })
  }
  if (risks.length === 0) {
    risks.push({
      severity: "LOW",
      title: "Dengeli Senaryo",
      detail: "Öngörülen senaryoda nakit pozisyonu pozitif ve bütçe sınırları içinde kalmaktadır.",
    })
  }

  return {
    horizonMonths: months,
    baseline: {
      totalRevenue: baseTotalRev,
      totalCostAndExpense: baseTotalExp,
      grossProfit: roundMoney(baseMonthlyGross * months),
      netProfit: roundMoney(baseMonthlyNet * months),
      endingCash: baseCash,
      budgetUtilizationPct: baseBudgetPct,
    },
    projected: {
      totalRevenue: projTotalRev,
      totalCostAndExpense: projTotalExp,
      grossProfit: roundMoney(projMonthlyGross * months),
      netProfit: roundMoney(projMonthlyNet * months),
      endingCash: projCash,
      endingReceivables: roundMoney(baseline.openReceivables + workingCapitalDrag),
      endingPayables: roundMoney(baseline.openPayables + loanPrincipal),
      budgetUtilizationPct: projBudgetPct,
      newLoanMonthlyPayment,
      additionalMonthlyDepreciation,
    },
    delta: {
      revenueDelta: roundMoney(projTotalRev - baseTotalRev),
      expenseDelta: roundMoney(projTotalExp - baseTotalExp),
      grossProfitDelta: roundMoney((projMonthlyGross - baseMonthlyGross) * months),
      netProfitDelta: roundMoney((projMonthlyNet - baseMonthlyNet) * months),
      cashDelta: roundMoney(projCash - baseCash),
      budgetImpactDelta: roundDecimal(projBudgetPct - baseBudgetPct, 1),
    },
    monthlySeries,
    risks,
  }
}

// ── 3. DETERMİNİSTİK FİNANSAL ANOMALİ TESPİT MOTORU ──────────────────────────

export interface AnomalyDetectionInput {
  expenses: Array<{ id: string; refNo?: string; category: string; amount: number; date: string; description: string; branchId: string }>
  payments: Array<{ id: string; refNo?: string; counterparty: string; amount: number; date: string; branchId: string }>
  invoices: Array<{ id: string; invoiceNo: string; partyName: string; amount: number; date: string; status: string; branchId: string }>
  bankTransactions: Array<{ id: string; txNo: string; amount: number; direction: string; date: string; description: string; branchId: string }>
  budgets: Array<{ id: string; code: string; name: string; plannedExpense: number; actualExpense: number; branchId: string }>
  monthlyProfitHistory?: Array<{ month: string; netProfit: number }>
}

export interface DetectedAnomalyCandidate {
  anomalyType: AnomalyType
  severity: AnomalySeverity
  title: string
  reason: string
  sourceEntityType: string
  sourceEntityId: string
  sourceRefNo: string
  amount: number
  branchId: string
  recommendedAction: string
}

export function detectFinancialAnomalies(input: AnomalyDetectionInput): DetectedAnomalyCandidate[] {
  const alerts: DetectedAnomalyCandidate[] = []

  // 1) Normalden yüksek gider (kategori ortalamasının > 2.0 katı ve en az 5.000 TL)
  const byCat = new Map<string, number[]>()
  for (const e of input.expenses) {
    const arr = byCat.get(e.category) || []
    arr.push(Number(e.amount || 0))
    byCat.set(e.category, arr)
  }
  for (const e of input.expenses) {
    const list = byCat.get(e.category) || []
    if (list.length < 2) continue
    const mean = list.reduce((a, b) => a + b, 0) / list.length
    if (mean > 0 && e.amount > mean * 2.1 && e.amount >= 5000) {
      alerts.push({
        anomalyType: "HIGH_EXPENSE",
        severity: e.amount > mean * 3 ? "CRITICAL" : "HIGH",
        title: `Olağandışı Yüksek Gider (${e.category})`,
        reason: `${e.amount.toLocaleString("tr-TR")} ₺ tutarındaki gider, "${e.category}" kategori ortalamasının (${roundMoney(mean).toLocaleString("tr-TR")} ₺) ${(e.amount / mean).toFixed(1)} katıdır.`,
        sourceEntityType: "finance",
        sourceEntityId: e.id,
        sourceRefNo: e.refNo || e.id,
        amount: e.amount,
        branchId: e.branchId,
        recommendedAction: "Fatura ekini, satın alma onayını ve masraf merkezi dağıtımını doğrulayın.",
      })
    }
  }

  // 2) Aynı tutarda 7 gün içinde tekrarlanan ödeme
  const sortedPays = [...input.payments].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
  for (let i = 1; i < sortedPays.length; i++) {
    const prev = sortedPays[i - 1]
    const curr = sortedPays[i]
    const diffDays = Math.abs(new Date(curr.date).getTime() - new Date(prev.date).getTime()) / 86_400_000
    if (
      Math.abs(curr.amount - prev.amount) < 0.01 &&
      curr.counterparty.toLowerCase() === prev.counterparty.toLowerCase() &&
      diffDays <= 7 &&
      curr.amount >= 1000
    ) {
      alerts.push({
        anomalyType: "DUPLICATE_PAYMENT",
        severity: "HIGH",
        title: `Tekrarlanan Ödeme Şüphesi (${curr.counterparty})`,
        reason: `${curr.counterparty} carisine ${Math.round(diffDays)} gün arayla aynı tutarda (${curr.amount.toLocaleString("tr-TR")} ₺) iki ödeme tespit edildi.`,
        sourceEntityType: "finCashBankTransaction",
        sourceEntityId: curr.id,
        sourceRefNo: curr.refNo || curr.id,
        amount: curr.amount,
        branchId: curr.branchId,
        recommendedAction: "Mükerrer havale/EFT olasılığına karşı banka ekstresi ve fatura kapamasını inceleyin.",
      })
    }
  }

  // 3) Tekrarlanan fatura (aynı cari + aynı tutar + 5 gün içinde veya aynı fatura no)
  const invSeenNo = new Map<string, string>()
  for (const inv of input.invoices) {
    if (inv.status === "CANCELLED") continue
    const key = inv.invoiceNo.trim().toUpperCase()
    if (invSeenNo.has(key)) {
      alerts.push({
        anomalyType: "DUPLICATE_INVOICE",
        severity: "CRITICAL",
        title: `Mükerrer Fatura Numarası (${inv.invoiceNo})`,
        reason: `${inv.invoiceNo} numaralı fatura sistemde birden fazla kez kayıtlı görünüyor (${inv.partyName}).`,
        sourceEntityType: "finInvoice",
        sourceEntityId: inv.id,
        sourceRefNo: inv.invoiceNo,
        amount: inv.amount,
        branchId: inv.branchId,
        recommendedAction: "Ödeme öncesi mükerrer fatura kaydını iptal edin veya ters kayıt oluşturun.",
      })
    } else {
      invSeenNo.set(key, inv.id)
    }
  }

  // 4) Olağandışı banka hareketi (ortalamanın 2.5 katı üstü tek seferlik çıkış)
  const outTxs = input.bankTransactions.filter((t) => t.direction === "OUT")
  if (outTxs.length >= 3) {
    const avgOut = outTxs.reduce((s, t) => s + t.amount, 0) / outTxs.length
    for (const tx of outTxs) {
      if (tx.amount > avgOut * 2.5 && tx.amount >= 25000) {
        alerts.push({
          anomalyType: "UNUSUAL_BANK_TX",
          severity: "MEDIUM",
          title: `Yüksek Tutarlı Banka Çıkışı (${tx.txNo})`,
          reason: `${tx.amount.toLocaleString("tr-TR")} ₺ çıkış, ortalama banka çıkış tutarının (${roundMoney(avgOut).toLocaleString("tr-TR")} ₺) üzerinde.`,
          sourceEntityType: "finCashBankTransaction",
          sourceEntityId: tx.id,
          sourceRefNo: tx.txNo,
          amount: tx.amount,
          branchId: tx.branchId,
          recommendedAction: "Ödeme talimatı ve yetkili onay zincirini kontrol edin.",
        })
      }
    }
  }

  // 5) Bütçe dışı harcama
  for (const b of input.budgets) {
    if (b.plannedExpense > 0 && b.actualExpense > b.plannedExpense) {
      const pct = roundDecimal((b.actualExpense / b.plannedExpense) * 100, 1)
      alerts.push({
        anomalyType: "OFF_BUDGET_SPEND",
        severity: pct > 115 ? "CRITICAL" : "HIGH",
        title: `Bütçe Aşımı (${b.name})`,
        reason: `Planlanan ${b.plannedExpense.toLocaleString("tr-TR")} ₺ bütçeye karşılık ${b.actualExpense.toLocaleString("tr-TR")} ₺ (%${pct}) gerçekleşti.`,
        sourceEntityType: "finBudget",
        sourceEntityId: b.id,
        sourceRefNo: b.code,
        amount: roundMoney(b.actualExpense - b.plannedExpense),
        branchId: b.branchId,
        recommendedAction: "Revize bütçe talebi açın veya ilgili masraf merkezinde harcama kısıtı uygulayın.",
      })
    }
  }

  // 6) Beklenmeyen kâr düşüşü
  if (input.monthlyProfitHistory && input.monthlyProfitHistory.length >= 2) {
    const last = input.monthlyProfitHistory[input.monthlyProfitHistory.length - 1]
    const prev = input.monthlyProfitHistory[input.monthlyProfitHistory.length - 2]
    if (prev.netProfit > 0 && last.netProfit < prev.netProfit * 0.7) {
      const dropPct = roundDecimal(((prev.netProfit - last.netProfit) / prev.netProfit) * 100, 1)
      alerts.push({
        anomalyType: "PROFIT_DROP",
        severity: dropPct > 50 ? "CRITICAL" : "HIGH",
        title: `Dönemsel Kârlılık Düşüşü (%${dropPct})`,
        reason: `${last.month} net kârı (${last.netProfit.toLocaleString("tr-TR")} ₺), önceki döneme (${prev.netProfit.toLocaleString("tr-TR")} ₺) kıyasla %${dropPct} geriledi.`,
        sourceEntityType: "finReport",
        sourceEntityId: last.month,
        sourceRefNo: last.month,
        amount: roundMoney(prev.netProfit - last.netProfit),
        branchId: "local-debug-branch",
        recommendedAction: "Ürün/proje kârlılık raporunu ve COGS/operasyon sapmalarını inceleyin.",
      })
    }
  }

  return alerts
}

// ── 4. BANKA EKSTRESİ AYRIŞTIRICI (CSV & SWIFT MT940) + EŞLEŞTİRME MOTORU ────

export interface ParsedBankStatementRow {
  statementDate: string
  valueDate: string
  direction: "IN" | "OUT"
  amount: number
  currency: string
  referenceNo: string
  description: string
  counterpartyName: string
  counterpartyIban: string
}

/**
 * CSV (virgül veya noktalı virgül) ya da SWIFT MT940 (`:61:` / `:86:`) banka ekstresini ayrıştırır.
 */
export function parseBankStatementContent(
  rawText: string,
  format: "CSV" | "MT940" | "AUTO" = "AUTO",
  defaultCurrency = "TRY"
): ParsedBankStatementRow[] {
  const text = (rawText || "").trim()
  if (!text) return []

  const isMt940 = format === "MT940" || (format === "AUTO" && text.includes(":61:"))

  if (isMt940) {
    const rows: ParsedBankStatementRow[] = []
    const lines = text.split(/\r?\n/)
    let currency = defaultCurrency
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (line.startsWith(":60F:") || line.startsWith(":60M:")) {
        const curMatch = line.match(/[CD]\d{6}([A-Z]{3})/)
        if (curMatch) currency = curMatch[1]
      }
      if (line.startsWith(":61:")) {
        // :61:YYMMDD[MMDD](C|D)amount...
        const m = line.match(/^:61:(\d{6})(?:\d{4})?([CD])R?([\d,\.]+)[A-Z]{4}(.*)$/)
        if (!m) continue
        const [, yymmdd, cd, amtStr, rest] = m
        const year = 2000 + Number(yymmdd.slice(0, 2))
        const month = yymmdd.slice(2, 4)
        const day = yymmdd.slice(4, 6)
        const isoDate = `${year}-${month}-${day}T12:00:00.000Z`
        const amount = roundMoney(Number(amtStr.replace(",", ".")))
        const nextLine = lines[i + 1]?.trim().startsWith(":86:") ? lines[i + 1].trim().slice(4) : ""
        const ibanMatch = nextLine.match(/TR\d{2}[0-9A-Z]{22}/i)
        rows.push({
          statementDate: isoDate,
          valueDate: isoDate,
          direction: cd === "C" ? "IN" : "OUT",
          amount,
          currency,
          referenceNo: rest.split("//")[0]?.trim() || `MT940-${i}`,
          description: nextLine || `MT940 Hareket (${rest})`,
          counterpartyName: nextLine.split("/")[0]?.trim() || "Banka Karşı Taraf",
          counterpartyIban: ibanMatch ? ibanMatch[0].toUpperCase() : "",
        })
      }
    }
    return rows
  }

  // CSV ayrıştırma
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length === 0) return []
  const delimiter = lines[0].includes(";") ? ";" : ","
  const startIdx = /tarih|date|tutar|amount/i.test(lines[0]) ? 1 : 0
  const rows: ParsedBankStatementRow[] = []

  for (let i = startIdx; i < lines.length; i++) {
    const cols = lines[i].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ""))
    if (cols.length < 3) continue
    const dateRaw = cols[0]
    const desc = cols[1] || "Banka Ekstresi Hareketi"
    const amtRaw = cols[2].replace(/\s/g, "").replace(/\.(?=\d{3})/g, "").replace(",", ".")
    const parsedAmt = Number(amtRaw)
    if (!Number.isFinite(parsedAmt) || parsedAmt === 0) continue

    const dirRaw = (cols[3] || "").toUpperCase()
    const direction: "IN" | "OUT" =
      dirRaw === "IN" || dirRaw === "ALACAK" || dirRaw === "GIRIS" || dirRaw === "C"
        ? "IN"
        : dirRaw === "OUT" || dirRaw === "BORC" || dirRaw === "CIKIS" || dirRaw === "D"
          ? "OUT"
          : parsedAmt >= 0
            ? "IN"
            : "OUT"

    const dt = new Date(dateRaw)
    const isoDate = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString()

    rows.push({
      statementDate: isoDate,
      valueDate: isoDate,
      direction,
      amount: roundMoney(Math.abs(parsedAmt)),
      currency: (cols[4] || defaultCurrency).toUpperCase(),
      referenceNo: cols[5] || `CSV-${i}`,
      description: desc,
      counterpartyName: cols[6] || desc.slice(0, 40),
      counterpartyIban: cols[7] || "",
    })
  }

  return rows
}

export interface BankMatchSuggestion {
  statementLineId: string
  matchedTxId: string | null
  matchedInvoiceId: string | null
  confidence: number
  ruleApplied: string
}

export function suggestBankStatementMatch(params: {
  line: {
    id: string
    amount: number
    direction: string
    statementDate: string | Date
    description: string
    referenceNo?: string | null
    counterpartyIban?: string | null
  }
  unmatchedTxs: Array<{
    id: string
    txNo: string
    amount: number
    direction: string
    txDate: string | Date
    description: string
    referenceNo?: string | null
  }>
  openInvoices: Array<{
    id: string
    invoiceNo: string
    invoiceType: string
    remainingAmount: number
  }>
  rules?: Array<{
    id: string
    name: string
    keywordPattern?: string | null
    counterpartyIban?: string | null
    direction?: string | null
    priority?: number
  }>
}): BankMatchSuggestion | null {
  const { line } = params
  const lineMs = new Date(line.statementDate).getTime()
  const descLower = (line.description || "").toLowerCase()
  const refLower = (line.referenceNo || "").toLowerCase()

  // 1) Mevcut kasa/banka hareketiyle birebir tutar + yön + tarih/referans eşleşmesi
  let bestTx: { id: string; score: number; reason: string } | null = null
  for (const tx of params.unmatchedTxs) {
    if (tx.direction !== line.direction) continue
    if (Math.abs(tx.amount - line.amount) > 0.05) continue
    const dayDiff = Math.abs(new Date(tx.txDate).getTime() - lineMs) / 86_400_000
    if (dayDiff > 10) continue

    let score = 75
    let reason = "Tutar + Yön + Tarih Yakınlığı"
    if (refLower && tx.referenceNo && tx.referenceNo.toLowerCase() === refLower) {
      score = 98
      reason = "Referans No + Tutar Birebir Eşleşme"
    } else if (dayDiff <= 2) {
      score = 88
    }
    if (!bestTx || score > bestTx.score) {
      bestTx = { id: tx.id, score, reason }
    }
  }

  if (bestTx) {
    return {
      statementLineId: line.id,
      matchedTxId: bestTx.id,
      matchedInvoiceId: null,
      confidence: bestTx.score,
      ruleApplied: bestTx.reason,
    }
  }

  // 2) Açık fatura numarası veya tutar eşleşmesi
  for (const inv of params.openInvoices) {
    const expectsIn = inv.invoiceType === "SALES" || inv.invoiceType === "PURCHASE_RETURN"
    if ((expectsIn && line.direction !== "IN") || (!expectsIn && line.direction !== "OUT")) continue
    const hasInvNo = descLower.includes(inv.invoiceNo.toLowerCase()) || refLower.includes(inv.invoiceNo.toLowerCase())
    const exactAmt = Math.abs(inv.remainingAmount - line.amount) <= 0.05
    if (hasInvNo && exactAmt) {
      return {
        statementLineId: line.id,
        matchedTxId: null,
        matchedInvoiceId: inv.id,
        confidence: 96,
        ruleApplied: `Fatura No (${inv.invoiceNo}) + Tutar Eşleşmesi`,
      }
    }
    if (exactAmt) {
      return {
        statementLineId: line.id,
        matchedTxId: null,
        matchedInvoiceId: inv.id,
        confidence: 72,
        ruleApplied: `Açık Fatura Tutarı (${inv.invoiceNo})`,
      }
    }
  }

  // 3) Kullanıcı tanımlı eşleştirme kuralları
  const sortedRules = [...(params.rules || [])].sort((a, b) => (a.priority || 10) - (b.priority || 10))
  for (const rule of sortedRules) {
    if (rule.direction && rule.direction !== line.direction) continue
    if (rule.counterpartyIban && line.counterpartyIban && line.counterpartyIban.includes(rule.counterpartyIban)) {
      return {
        statementLineId: line.id,
        matchedTxId: null,
        matchedInvoiceId: null,
        confidence: 90,
        ruleApplied: `Kural: ${rule.name} (IBAN)`,
      }
    }
    if (rule.keywordPattern && descLower.includes(rule.keywordPattern.toLowerCase())) {
      return {
        statementLineId: line.id,
        matchedTxId: null,
        matchedInvoiceId: null,
        confidence: 82,
        ruleApplied: `Kural: ${rule.name} (Anahtar Kelime)`,
      }
    }
  }

  return null
}

// ── 5. AKILLI BELGE DEMO OCR MOTORU ──────────────────────────────────────────

export interface DemoOcrExtractionResult {
  providerMode: "DEMO_OCR" | "EXTERNAL_OCR"
  documentNo: string
  documentDate: string
  supplierName: string
  taxNumber: string
  currency: string
  netAmount: number
  vatRate: number
  vatAmount: number
  grossAmount: number
  suggestedGlAccountCode: string
  suggestedCategory: string
  confidenceScore: number
}

export function extractSmartDocumentDemoOcr(params: {
  fileName: string
  rawHintText?: string
  docType?: string
}): DemoOcrExtractionResult {
  const combined = `${params.fileName} ${params.rawHintText || ""}`
  const lower = combined.toLowerCase()

  const docNoMatch = combined.match(/(?:FTR|EFT|EAR|MKZ|INV)[-_/ ]?(\d{4}[-_/]?\d{3,8})/i)
  const documentNo = docNoMatch
    ? docNoMatch[0].toUpperCase().replace(/\s+/g, "-")
    : `OCR-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`

  const dateMatch = combined.match(/(\d{4}-\d{2}-\d{2})|(\d{2}\.\d{2}\.\d{4})/)
  let documentDate = new Date().toISOString().slice(0, 10)
  if (dateMatch) {
    if (dateMatch[1]) documentDate = dateMatch[1]
    else if (dateMatch[2]) {
      const [dd, mm, yyyy] = dateMatch[2].split(".")
      documentDate = `${yyyy}-${mm}-${dd}`
    }
  }

  const vknMatch = combined.match(/\b(\d{10,11})\b/)
  const taxNumber = vknMatch ? vknMatch[1] : "8472910382"

  const amountMatch = combined.match(/(\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s*(?:TL|TRY|₺|USD|EUR)/i)
  const parsedGross = amountMatch
    ? Number(amountMatch[1].replace(/\.(?=\d{3})/g, "").replace(",", "."))
    : 14400
  const grossAmount = roundMoney(Number.isFinite(parsedGross) && parsedGross > 0 ? parsedGross : 14400)

  const currency = /EUR|€/i.test(combined) ? "EUR" : /USD|\$/i.test(combined) ? "USD" : "TRY"

  let suggestedCategory = "Ofis İhtiyaçları"
  let suggestedGlAccountCode = "770.01"
  let supplierName = "Genel Tedarikçi A.Ş."
  let vatRate = 20

  if (/yakıt|yakit|opet|shell|bp|petrol/i.test(lower)) {
    suggestedCategory = "Araç & Yakıt"
    suggestedGlAccountCode = "760.02"
    supplierName = "Opet Petrolcülük A.Ş."
  } else if (/kira|plaza|ofis/i.test(lower)) {
    suggestedCategory = "Kira"
    suggestedGlAccountCode = "770.02"
    supplierName = "Levent Gayrimenkul Yatırım A.Ş."
  } else if (/yazılım|bulut|aws|google|microsoft|saas|lisans/i.test(lower)) {
    suggestedCategory = "Donanım & Yazılım"
    suggestedGlAccountCode = "770.04"
    supplierName = "Bulut Teknoloji Hizmetleri Ltd."
  } else if (/çiçek|flora|yalova|sera|stok/i.test(lower)) {
    suggestedCategory = "Ticari Mal Alımı"
    suggestedGlAccountCode = "153.01"
    supplierName = "Royal Flora Holland İthalat Konsorsiyumu"
    vatRate = 10
  } else if (/elektrik|su|doğalgaz|enerji|internet|turkcell|telekom/i.test(lower)) {
    suggestedCategory = "Faturalar (Elektrik, Su, vs.)"
    suggestedGlAccountCode = "770.03"
    supplierName = "CK Boğaziçi Elektrik A.Ş."
  } else if (/bakım|servis|yedek|lastik/i.test(lower)) {
    suggestedCategory = "Bakım Onarım"
    suggestedGlAccountCode = "760.03"
    supplierName = "Sunum Yetkili Filo Servisi"
  }

  const netAmount = roundMoney(grossAmount / (1 + vatRate / 100))
  const vatAmount = roundMoney(grossAmount - netAmount)

  return {
    providerMode: "DEMO_OCR",
    documentNo,
    documentDate,
    supplierName,
    taxNumber,
    currency,
    netAmount,
    vatRate,
    vatAmount,
    grossAmount,
    suggestedGlAccountCode,
    suggestedCategory,
    confidenceScore: amountMatch && docNoMatch ? 95 : 86,
  }
}

// ── 6. SHA-256 DEĞİŞİKLİK KANIT ZİNCİRİ (HASH CHAIN) ─────────────────────────

export const GENESIS_AUDIT_HASH = "0000000000000000000000000000000000000000000000000000000000000000"

export interface AuditChainPayload {
  seqNo: number
  entityType: string
  entityId: string
  action: string
  actorUserId: string
  beforeJson?: string | null
  afterJson?: string | null
  createdAtIso: string
  prevHash: string
}

export function computeAuditChainHash(payload: AuditChainPayload): string {
  const canonical = [
    payload.prevHash,
    String(payload.seqNo),
    payload.entityType,
    payload.entityId,
    payload.action,
    payload.actorUserId,
    payload.beforeJson || "",
    payload.afterJson || "",
    payload.createdAtIso,
  ].join("|")
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex")
}

export function verifyAuditChain(
  records: Array<{
    seqNo: number
    entityType: string
    entityId: string
    action: string
    actorUserId: string
    beforeJson?: string | null
    afterJson?: string | null
    createdAt: string | Date
    prevHash: string
    currHash: string
  }>
): { valid: boolean; checkedCount: number; brokenAtSeqNo: number | null; reason: string | null } {
  const sorted = [...records].sort((a, b) => a.seqNo - b.seqNo)
  let expectedPrev = GENESIS_AUDIT_HASH

  for (const rec of sorted) {
    if (rec.prevHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: sorted.length,
        brokenAtSeqNo: rec.seqNo,
        reason: `Sıra #${rec.seqNo} için prevHash eşleşmedi (zincir kopukluğu).`,
      }
    }
    const createdAtIso =
      rec.createdAt instanceof Date ? rec.createdAt.toISOString() : String(rec.createdAt)
    const recomputed = computeAuditChainHash({
      seqNo: rec.seqNo,
      entityType: rec.entityType,
      entityId: rec.entityId,
      action: rec.action,
      actorUserId: rec.actorUserId,
      beforeJson: rec.beforeJson ?? null,
      afterJson: rec.afterJson ?? null,
      createdAtIso,
      prevHash: rec.prevHash,
    })
    if (recomputed !== rec.currHash) {
      return {
        valid: false,
        checkedCount: sorted.length,
        brokenAtSeqNo: rec.seqNo,
        reason: `Sıra #${rec.seqNo} içeriği değiştirilmiş (SHA-256 özeti uyuşmuyor).`,
      }
    }
    expectedPrev = rec.currHash
  }

  return {
    valid: true,
    checkedCount: sorted.length,
    brokenAtSeqNo: null,
    reason: null,
  }
}
