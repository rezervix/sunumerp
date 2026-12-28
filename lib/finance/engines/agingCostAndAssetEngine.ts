/**
 * Sunum ERP — Cari Yaşlandırma, Risk Skoru, Tahsilat Asistanı,
 * Stok Maliyetlendirme (FIFO/LIFO/Ortalama), Masraf Dağıtımı,
 * Kârlılık ve Sabit Kıymet Amortisman Motoru
 */

import {
  distributeMinorExact,
  fromMinor,
  roundDecimal,
  roundMoney,
  safeDiv,
  toMinor,
} from "@/lib/calculator/engine/money"
import type {
  CostAllocationMethod,
  DepreciationMethod,
  InventoryCostMethod,
} from "../types"

// ── 1. CARİ YAŞLANDIRMA, DSO/DPO & RİSK PUANLAMA ─────────────────────────────

export interface AgingOpenItem {
  id: string
  currentAccountId: string
  partyTitle: string
  documentNo: string
  dueDate: string | Date
  remainingAmount: number
  direction: "RECEIVABLE" | "PAYABLE"
  currency?: string
}

export interface AgingBucketSummary {
  current: number
  days1to30: number
  days31to60: number
  days61to90: number
  days90Plus: number
  totalOpen: number
  totalOverdue: number
}

export interface PartyAgingRow extends AgingBucketSummary {
  currentAccountId: string
  partyTitle: string
  itemCount: number
  oldestOverdueDays: number
}

export function computeAgingReport(params: {
  items: AgingOpenItem[]
  direction: "RECEIVABLE" | "PAYABLE"
  asOfDate?: Date | string
}): { summary: AgingBucketSummary; byParty: PartyAgingRow[] } {
  const refMs = new Date(params.asOfDate ?? new Date()).getTime()
  const dayMs = 86_400_000

  const partyMap = new Map<
    string,
    {
      partyTitle: string
      current: number
      d1: number
      d31: number
      d61: number
      d90: number
      count: number
      maxOverdue: number
    }
  >()

  let sCurr = 0
  let s1 = 0
  let s31 = 0
  let s61 = 0
  let s90 = 0

  for (const item of params.items) {
    if (item.direction !== params.direction) continue
    const remMinor = toMinor(Math.max(0, Number(item.remainingAmount || 0)))
    if (remMinor <= 0) continue

    const dueMs = new Date(item.dueDate).getTime()
    const overdueDays = Number.isNaN(dueMs) ? 0 : Math.floor((refMs - dueMs) / dayMs)

    const p = partyMap.get(item.currentAccountId) || {
      partyTitle: item.partyTitle,
      current: 0,
      d1: 0,
      d31: 0,
      d61: 0,
      d90: 0,
      count: 0,
      maxOverdue: 0,
    }
    p.count += 1
    if (overdueDays > p.maxOverdue) p.maxOverdue = overdueDays

    if (overdueDays <= 0) {
      p.current += remMinor
      sCurr += remMinor
    } else if (overdueDays <= 30) {
      p.d1 += remMinor
      s1 += remMinor
    } else if (overdueDays <= 60) {
      p.d31 += remMinor
      s31 += remMinor
    } else if (overdueDays <= 90) {
      p.d61 += remMinor
      s61 += remMinor
    } else {
      p.d90 += remMinor
      s90 += remMinor
    }
    partyMap.set(item.currentAccountId, p)
  }

  const byParty: PartyAgingRow[] = Array.from(partyMap.entries())
    .map(([currentAccountId, p]) => {
      const overdue = p.d1 + p.d31 + p.d61 + p.d90
      return {
        currentAccountId,
        partyTitle: p.partyTitle,
        current: fromMinor(p.current),
        days1to30: fromMinor(p.d1),
        days31to60: fromMinor(p.d31),
        days61to90: fromMinor(p.d61),
        days90Plus: fromMinor(p.d90),
        totalOverdue: fromMinor(overdue),
        totalOpen: fromMinor(p.current + overdue),
        itemCount: p.count,
        oldestOverdueDays: p.maxOverdue,
      }
    })
    .sort((a, b) => b.totalOverdue - a.totalOverdue || b.totalOpen - a.totalOpen)

  const totalOverdueMinor = s1 + s31 + s61 + s90
  return {
    summary: {
      current: fromMinor(sCurr),
      days1to30: fromMinor(s1),
      days31to60: fromMinor(s31),
      days61to90: fromMinor(s61),
      days90Plus: fromMinor(s90),
      totalOverdue: fromMinor(totalOverdueMinor),
      totalOpen: fromMinor(sCurr + totalOverdueMinor),
    },
    byParty,
  }
}

export function calculateDsoAndDpo(params: {
  totalReceivables: number
  creditSalesPeriod: number
  totalPayables: number
  creditPurchasesPeriod: number
  periodDays?: number
}): { dsoDays: number; dpoDays: number } {
  const days = Math.max(1, params.periodDays ?? 365)
  const dsoDays = roundDecimal(safeDiv(params.totalReceivables, params.creditSalesPeriod, 0) * days, 1)
  const dpoDays = roundDecimal(safeDiv(params.totalPayables, params.creditPurchasesPeriod, 0) * days, 1)
  return { dsoDays, dpoDays }
}

export interface CustomerRiskInput {
  openBalance: number
  overdueBalance: number
  maxOverdueDays: number
  creditLimit: number
  riskLimit: number
  bouncedCheckCount: number
  onTimePaymentRatioPct: number
  isDoubtful?: boolean
}

export interface CustomerRiskEvaluation {
  riskScore: number // 0 (en riskli) - 100 (en güvenli)
  riskSegment: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
  creditLimitUtilizationPct: number
  creditLimitExceeded: boolean
  riskLimitExceeded: boolean
  delayProbabilityPct: number
  recommendedAction: string
  suggestedCommunicationApproach: string
  expectedCollectionDelayDays: number
}

export function evaluateCustomerRiskAndCollection(input: CustomerRiskInput): CustomerRiskEvaluation {
  let score = 100

  const overdueRatio = input.openBalance > 0 ? input.overdueBalance / input.openBalance : 0
  score -= Math.round(overdueRatio * 35)
  score -= Math.min(25, Math.floor(Math.max(0, input.maxOverdueDays) / 4))
  score -= Math.min(25, input.bouncedCheckCount * 15)

  const onTimePenalty = Math.round(Math.max(0, 100 - input.onTimePaymentRatioPct) * 0.2)
  score -= onTimePenalty

  const utilPct =
    input.creditLimit > 0 ? roundDecimal((input.openBalance / input.creditLimit) * 100, 1) : 0
  const creditLimitExceeded = input.creditLimit > 0 && input.openBalance > input.creditLimit
  const riskLimitExceeded = input.riskLimit > 0 && input.openBalance > input.riskLimit

  if (creditLimitExceeded) score -= 12
  if (riskLimitExceeded) score -= 10
  if (input.isDoubtful) score -= 25

  const clampedScore = Math.max(0, Math.min(100, score))
  const riskSegment: CustomerRiskEvaluation["riskSegment"] =
    clampedScore >= 75 ? "LOW" : clampedScore >= 50 ? "MEDIUM" : clampedScore >= 25 ? "HIGH" : "CRITICAL"

  const delayProbabilityPct = Math.min(98, Math.max(5, 100 - clampedScore))
  const expectedCollectionDelayDays =
    riskSegment === "LOW" ? 0 : riskSegment === "MEDIUM" ? 8 : riskSegment === "HIGH" ? 21 : 45

  let recommendedAction = "Standart vade öncesi otomatik hatırlatma gönderin."
  let suggestedCommunicationApproach = "Nazik vade hatırlatma e-postası ve güncel cari ekstre paylaşımı."

  if (riskSegment === "CRITICAL") {
    recommendedAction = "Yeni sevk/kredi blokajı uygulayın, yapılandırma planı ve hukuki inceleme başlatın."
    suggestedCommunicationApproach = "Finans Direktörü seviyesinde resmi mutabakat çağrısı ve taksitli ödeme protokolü."
  } else if (riskSegment === "HIGH") {
    recommendedAction = "Öncelikli tahsilat görevi atayın ve kısmi ödeme / çek-senet teminatı talep edin."
    suggestedCommunicationApproach = "Doğrudan telefon görüşmesi + 7 günlük taahhütlü ödeme planı önerisi."
  } else if (riskSegment === "MEDIUM") {
    recommendedAction = "Vade +3 gün kontrol görevi oluşturun ve erken ödeme iskontosu sunun."
    suggestedCommunicationApproach = "Kişiselleştirilmiş WhatsApp / e-posta hatırlatması + online ödeme bağlantısı."
  }

  return {
    riskScore: clampedScore,
    riskSegment,
    creditLimitUtilizationPct: utilPct,
    creditLimitExceeded,
    riskLimitExceeded,
    delayProbabilityPct,
    recommendedAction,
    suggestedCommunicationApproach,
    expectedCollectionDelayDays,
  }
}

// ── 2. STOK MALİYETLENDİRME (FIFO / LIFO / AĞIRLIKLI ORTALAMA) ───────────────

export interface StockCostLayerInput {
  itemId: string
  warehouseId?: string
  layerDate: string | Date
  remainingQty: number
  unitCost: number
}

export interface InventoryValuationResult {
  method: InventoryCostMethod
  totalQty: number
  totalInventoryValue: number
  averageUnitCost: number
  simulatedCogsForQty?: {
    requestedQty: number
    consumedQty: number
    totalCogs: number
    unitCogs: number
  }
}

export function evaluateInventoryCosting(params: {
  layers: StockCostLayerInput[]
  method: InventoryCostMethod
  simulateIssueQty?: number
}): InventoryValuationResult {
  const activeLayers = params.layers
    .filter((l) => Number(l.remainingQty || 0) > 0)
    .map((l) => ({
      ...l,
      ts: new Date(l.layerDate).getTime(),
      qty: Number(l.remainingQty || 0),
      unitCost: Number(l.unitCost || 0),
    }))

  const totalQty = roundDecimal(activeLayers.reduce((s, l) => s + l.qty, 0), 4)
  const totalValueMinor = activeLayers.reduce((s, l) => s + toMinor(l.qty * l.unitCost), 0)
  const totalInventoryValue = fromMinor(totalValueMinor)
  const averageUnitCost = totalQty > 0 ? roundMoney(totalInventoryValue / totalQty) : 0

  let simulatedCogsForQty: InventoryValuationResult["simulatedCogsForQty"]

  if (params.simulateIssueQty && params.simulateIssueQty > 0) {
    const reqQty = Number(params.simulateIssueQty)
    if (params.method === "WEIGHTED_AVERAGE") {
      const consumedQty = Math.min(reqQty, totalQty)
      const totalCogs = roundMoney(consumedQty * averageUnitCost)
      simulatedCogsForQty = {
        requestedQty: reqQty,
        consumedQty,
        totalCogs,
        unitCogs: consumedQty > 0 ? roundMoney(totalCogs / consumedQty) : 0,
      }
    } else {
      const ordered = [...activeLayers].sort((a, b) =>
        params.method === "LIFO" ? b.ts - a.ts : a.ts - b.ts
      )
      let left = reqQty
      let cogsMinor = 0
      let consumed = 0
      for (const layer of ordered) {
        if (left <= 0) break
        const take = Math.min(left, layer.qty)
        cogsMinor += toMinor(take * layer.unitCost)
        consumed += take
        left -= take
      }
      const totalCogs = fromMinor(cogsMinor)
      simulatedCogsForQty = {
        requestedQty: reqQty,
        consumedQty: roundDecimal(consumed, 4),
        totalCogs,
        unitCogs: consumed > 0 ? roundMoney(totalCogs / consumed) : 0,
      }
    }
  }

  return {
    method: params.method,
    totalQty,
    totalInventoryValue,
    averageUnitCost,
    simulatedCogsForQty,
  }
}

// ── 3. MASRAF MERKEZİ DAĞITIMI & KÂRLILIK ────────────────────────────────────

export interface CostAllocationTargetInput {
  costCenterId: string
  costCenterName: string
  weight?: number
}

export interface CostAllocationLineResult {
  costCenterId: string
  costCenterName: string
  ratioPct: number
  amount: number
}

/**
 * Bir gideri birden fazla masraf merkezine eşit, oransal veya özel dağıtım anahtarıyla
 * kuruş sapması olmadan dağıtır.
 */
export function distributeCostToCenters(params: {
  totalAmount: number
  method: Exclude<CostAllocationMethod, "DIRECT">
  targets: CostAllocationTargetInput[]
}): CostAllocationLineResult[] {
  if (!params.targets || params.targets.length === 0) return []

  const weights = params.targets.map((t) =>
    params.method === "EQUAL" ? 1 : Math.max(0, Number(t.weight || 0))
  )
  const weightSum = weights.reduce((a, b) => a + b, 0)
  const effectiveWeights = weightSum > 0 ? weights : params.targets.map(() => 1)
  const effectiveSum = effectiveWeights.reduce((a, b) => a + b, 0)

  const amounts = distributeMinorExact(params.totalAmount, effectiveWeights)

  return params.targets.map((t, idx) => ({
    costCenterId: t.costCenterId,
    costCenterName: t.costCenterName,
    ratioPct: roundDecimal((effectiveWeights[idx] / effectiveSum) * 100, 2),
    amount: amounts[idx],
  }))
}

export interface ProfitabilityMetrics {
  revenue: number
  directCost: number
  allocatedOverhead: number
  grossProfit: number
  netProfit: number
  grossMarginPct: number
  netMarginPct: number
  costVariance: number
}

export function computeProfitabilityMetrics(params: {
  revenue: number
  directCost: number
  allocatedOverhead?: number
  estimatedCost?: number
}): ProfitabilityMetrics {
  const rev = roundMoney(Number(params.revenue || 0))
  const direct = roundMoney(Number(params.directCost || 0))
  const overhead = roundMoney(Number(params.allocatedOverhead || 0))
  const grossProfit = roundMoney(rev - direct)
  const netProfit = roundMoney(grossProfit - overhead)
  const actualCost = roundMoney(direct + overhead)
  const est = params.estimatedCost !== undefined ? roundMoney(Number(params.estimatedCost)) : actualCost

  return {
    revenue: rev,
    directCost: direct,
    allocatedOverhead: overhead,
    grossProfit,
    netProfit,
    grossMarginPct: rev > 0 ? roundDecimal((grossProfit / rev) * 100, 2) : 0,
    netMarginPct: rev > 0 ? roundDecimal((netProfit / rev) * 100, 2) : 0,
    costVariance: roundMoney(actualCost - est),
  }
}

// ── 4. SABİT KIYMET AMORTİSMAN & ELDEN ÇIKARMA MOTORU ────────────────────────

export interface DepreciationScheduleRow {
  yearIndex: number
  fiscalYear: number
  openingBookValue: number
  depreciationAmount: number
  accumulatedDepreciation: number
  closingBookValue: number
}

export function generateDepreciationSchedule(params: {
  acquisitionCost: number
  salvageValue?: number
  usefulLifeYears: number
  acquisitionDate: string | Date
  method: DepreciationMethod
  impairmentLoss?: number
}): DepreciationScheduleRow[] {
  const cost = roundMoney(Math.max(0, Number(params.acquisitionCost || 0)))
  const salvage = roundMoney(Math.max(0, Math.min(cost, Number(params.salvageValue || 0))))
  const impairment = roundMoney(Math.max(0, Number(params.impairmentLoss || 0)))
  const years = Math.max(1, Math.round(Number(params.usefulLifeYears || 5)))
  const startYear = new Date(params.acquisitionDate).getFullYear()

  const depreciableBase = Math.max(0, roundMoney(cost - salvage - impairment))
  const rows: DepreciationScheduleRow[] = []

  let bookValueMinor = toMinor(Math.max(salvage, cost - impairment))
  let accumMinor = 0
  const salvageMinor = toMinor(salvage)

  const straightRate = 1 / years
  const decliningRate = Math.min(0.5, straightRate * 2) // VUK azalan bakiyeler üst sınırı %50

  for (let y = 1; y <= years; y++) {
    const openingMinor = bookValueMinor
    let depMinor: number

    if (y === years) {
      depMinor = Math.max(0, openingMinor - salvageMinor)
    } else if (params.method === "DECLINING_BALANCE") {
      depMinor = Math.round(openingMinor * decliningRate)
      if (openingMinor - depMinor < salvageMinor) {
        depMinor = Math.max(0, openingMinor - salvageMinor)
      }
    } else {
      depMinor = Math.round(toMinor(depreciableBase) / years)
      if (openingMinor - depMinor < salvageMinor) {
        depMinor = Math.max(0, openingMinor - salvageMinor)
      }
    }

    accumMinor += depMinor
    bookValueMinor = Math.max(salvageMinor, openingMinor - depMinor)

    rows.push({
      yearIndex: y,
      fiscalYear: startYear + (y - 1),
      openingBookValue: fromMinor(openingMinor),
      depreciationAmount: fromMinor(depMinor),
      accumulatedDepreciation: fromMinor(accumMinor),
      closingBookValue: fromMinor(bookValueMinor),
    })
  }

  return rows
}

export function calculateAssetDisposal(params: {
  acquisitionCost: number
  accumulatedDepreciation: number
  impairmentLoss?: number
  disposalProceeds: number
}): { netBookValue: number; gainLoss: number; isGain: boolean } {
  const nbv = roundMoney(
    Math.max(
      0,
      Number(params.acquisitionCost || 0) -
        Number(params.accumulatedDepreciation || 0) -
        Number(params.impairmentLoss || 0)
    )
  )
  const proceeds = roundMoney(Math.max(0, Number(params.disposalProceeds || 0)))
  const gainLoss = roundMoney(proceeds - nbv)
  return { netBookValue: nbv, gainLoss, isGain: gainLoss >= 0 }
}
