/**
 * Sunum ERP — Saf Genel Muhasebe & Mali Tablo Motoru
 *
 * Kurallar:
 * - Tüm parasal toplamlar kuruş tamsayı aritmetiği (`toMinor` / `fromMinor` / `roundMoney`) ile hesaplanır.
 * - Borç ≠ Alacak olan hiçbir fiş onaylanamaz veya deftere aktarılamaz.
 * - Kilitli veya kapalı muhasebe dönemine kayıt eklenemez.
 * - Muhasebeleşmiş (POSTED) fişler silinmez; ters kayıt (reversal) oluşturulur.
 * - Şirketler arası (intercompany) hesaplar konsolidasyonda otomatik elimine edilir.
 */

import { fromMinor, roundMoney, toMinor } from "@/lib/calculator/engine/money"
import {
  FinanceDomainError,
  type AccountType,
  type FiscalPeriodStatus,
  type NormalBalance,
} from "../types"

export interface AccountRecord {
  id: string
  companyId: string
  code: string
  name: string
  parentId?: string | null
  level: number
  accountType: AccountType | string
  accountGroup: string
  normalBalance: NormalBalance | string
  currency: string
  isControlAccount?: boolean
  allowPosting?: boolean
  isIntercompany?: boolean
  openingBalance?: number
  isActive?: boolean
}

export interface JournalLineInput {
  accountId: string
  accountCode?: string
  accountName?: string
  description?: string | null
  debit: number
  credit: number
  currency?: string
  foreignDebit?: number
  foreignCredit?: number
  exchangeRate?: number
  currentAccountId?: string | null
  costCenterId?: string | null
  department?: string | null
  projectId?: string | null
  branchId?: string | null
  vehicleId?: string | null
}

export interface JournalEntryRecord {
  id: string
  entryNo: string
  companyId: string
  branchId: string
  entryType: string
  entryDate: string | Date
  description: string
  status: string
  currency: string
  exchangeRate: number
  totalDebit: number
  totalCredit: number
  sourceModule?: string | null
  sourceRecordId?: string | null
  reversedEntryId?: string | null
  reversingEntryId?: string | null
  lines: Array<JournalLineInput & { id?: string; lineNo: number; entryId?: string }>
}

export interface FiscalPeriodRecord {
  id: string
  companyId: string
  code: string
  name: string
  fiscalYear: number
  month: number
  startDate: string | Date
  endDate: string | Date
  status: FiscalPeriodStatus | string
}

export interface JournalValidationResult {
  valid: boolean
  errors: string[]
  totalDebit: number
  totalCredit: number
  imbalance: number
}

/**
 * Muhasebe fişinin çift taraflı (borç = alacak) dengesini ve hesap kurallarını doğrular.
 */
export function validateJournalEntryLines(
  lines: JournalLineInput[],
  accountsMap?: Map<string, AccountRecord>
): JournalValidationResult {
  const errors: string[] = []

  if (!Array.isArray(lines) || lines.length < 2) {
    errors.push("Bir muhasebe fişinde en az 2 satır (borç ve alacak) bulunmalıdır.")
  }

  let debitMinor = 0
  let creditMinor = 0

  for (let i = 0; i < (lines || []).length; i++) {
    const line = lines[i]
    const rowLabel = `Satır ${i + 1}`

    if (!line.accountId) {
      errors.push(`${rowLabel}: Hesap seçimi zorunludur.`)
    }

    const d = Number(line.debit ?? 0)
    const c = Number(line.credit ?? 0)
    if (!Number.isFinite(d) || !Number.isFinite(c) || d < 0 || c < 0) {
      errors.push(`${rowLabel}: Borç ve alacak tutarları negatif olamaz.`)
    }
    if (d > 0 && c > 0) {
      errors.push(`${rowLabel}: Aynı satırda hem borç hem alacak tutarı girilemez.`)
    }
    if (d === 0 && c === 0) {
      errors.push(`${rowLabel}: Borç veya alacak tutarından biri sıfırdan büyük olmalıdır.`)
    }

    if (accountsMap && line.accountId) {
      const acc = accountsMap.get(line.accountId)
      if (!acc) {
        errors.push(`${rowLabel}: Hesap planında bulunmayan hesap (${line.accountId}).`)
      } else {
        if (acc.isActive === false) {
          errors.push(`${rowLabel}: Pasif hesaba kayıt yapılamaz (${acc.code} - ${acc.name}).`)
        }
        if (acc.allowPosting === false) {
          errors.push(`${rowLabel}: Grup/üst hesaba doğrudan kayıt yapılamaz, alt hesap seçiniz (${acc.code}).`)
        }
      }
    }

    debitMinor += toMinor(Math.max(0, d))
    creditMinor += toMinor(Math.max(0, c))
  }

  if (debitMinor === 0 && creditMinor === 0) {
    errors.push("Fiş toplamı sıfır olamaz.")
  }

  const imbalanceMinor = debitMinor - creditMinor
  if (imbalanceMinor !== 0) {
    errors.push(
      `Fiş borç/alacak dengesiz: Borç=${fromMinor(debitMinor).toFixed(2)}, Alacak=${fromMinor(creditMinor).toFixed(2)}, Fark=${fromMinor(Math.abs(imbalanceMinor)).toFixed(2)}.`
    )
  }

  return {
    valid: errors.length === 0,
    errors,
    totalDebit: fromMinor(debitMinor),
    totalCredit: fromMinor(creditMinor),
    imbalance: fromMinor(imbalanceMinor),
  }
}

/**
 * Verilen işlem tarihinin açık bir muhasebe dönemine denk geldiğini doğrular.
 */
export function assertFiscalPeriodOpen(
  entryDate: string | Date,
  companyId: string,
  periods: FiscalPeriodRecord[]
): FiscalPeriodRecord | null {
  const targetMs = new Date(entryDate).getTime()
  if (Number.isNaN(targetMs)) {
    throw new FinanceDomainError("INVALID_DATE", "Geçersiz muhasebe fiş tarihi.", 400)
  }

  const matching = periods.find((p) => {
    if (p.companyId !== companyId) return false
    const startMs = new Date(p.startDate).getTime()
    const endMs = new Date(p.endDate).getTime()
    return targetMs >= startMs && targetMs <= endMs
  })

  if (matching && (matching.status === "LOCKED" || matching.status === "CLOSED")) {
    throw new FinanceDomainError(
      "FISCAL_PERIOD_LOCKED",
      `Muhasebe dönemi (${matching.code} - ${matching.name}) ${matching.status === "LOCKED" ? "kilitli" : "kapalı"} olduğu için bu tarihe kayıt işlenemez.`,
      409,
      { periodId: matching.id, periodCode: matching.code, status: matching.status }
    )
  }

  return matching ?? null
}

/**
 * Onaylı/muhasebeleşmiş bir fiş için birebir ters kayıt (reversal) satırlarını üretir.
 */
export function buildReversalLines(entry: JournalEntryRecord): JournalLineInput[] {
  if (entry.status !== "POSTED") {
    throw new FinanceDomainError(
      "INVALID_REVERSAL_STATE",
      "Yalnızca deftere aktarılmış (POSTED) fişler için ters kayıt oluşturulabilir.",
      409
    )
  }
  if (entry.reversingEntryId) {
    throw new FinanceDomainError(
      "ALREADY_REVERSED",
      "Bu fiş için daha önce ters kayıt oluşturulmuş.",
      409
    )
  }

  return entry.lines.map((line) => ({
    accountId: line.accountId,
    accountCode: line.accountCode,
    accountName: line.accountName,
    description: `Ters Kayıt (${entry.entryNo}): ${line.description || entry.description}`,
    debit: roundMoney(Number(line.credit || 0)),
    credit: roundMoney(Number(line.debit || 0)),
    currency: line.currency || entry.currency || "TRY",
    foreignDebit: roundMoney(Number(line.foreignCredit || 0)),
    foreignCredit: roundMoney(Number(line.foreignDebit || 0)),
    exchangeRate: Number(line.exchangeRate || entry.exchangeRate || 1),
    currentAccountId: line.currentAccountId ?? null,
    costCenterId: line.costCenterId ?? null,
    department: line.department ?? null,
    projectId: line.projectId ?? null,
    branchId: line.branchId ?? entry.branchId,
    vehicleId: line.vehicleId ?? null,
  }))
}

export interface TrialBalanceRow {
  accountId: string
  code: string
  name: string
  accountType: AccountType
  accountGroup: string
  normalBalance: NormalBalance
  isIntercompany: boolean
  openingDebit: number
  openingCredit: number
  periodDebit: number
  periodCredit: number
  totalDebit: number
  totalCredit: number
  debitBalance: number
  creditBalance: number
  netSignedBalance: number
}

export interface TrialBalanceReport {
  rows: TrialBalanceRow[]
  totals: {
    openingDebit: number
    openingCredit: number
    periodDebit: number
    periodCredit: number
    totalDebit: number
    totalCredit: number
    debitBalance: number
    creditBalance: number
    isBalanced: boolean
  }
}

/**
 * Mizan (Trial Balance) hesaplar.
 * Opsiyonel konsolidasyon modunda şirketler arası (isIntercompany) hesapları elimine eder.
 */
export function computeTrialBalance(params: {
  accounts: AccountRecord[]
  entries: JournalEntryRecord[]
  startDate?: string | Date | null
  endDate?: string | Date | null
  branchId?: string | null
  costCenterId?: string | null
  projectId?: string | null
  eliminateIntercompany?: boolean
  includeZeroBalances?: boolean
}): TrialBalanceReport {
  const startMs = params.startDate ? new Date(params.startDate).getTime() : null
  const endMs = params.endDate ? new Date(params.endDate).getTime() : null

  const postedEntries = params.entries.filter((e) => e.status === "POSTED")

  const accById = new Map<string, AccountRecord>()
  for (const a of params.accounts) {
    accById.set(a.id, a)
  }

  const bucket = new Map<
    string,
    {
      acc: AccountRecord
      openDrMinor: number
      openCrMinor: number
      perDrMinor: number
      perCrMinor: number
    }
  >()

  for (const acc of params.accounts) {
    if (params.eliminateIntercompany && acc.isIntercompany) continue
    const openBal = Number(acc.openingBalance || 0)
    const openDrMinor =
      openBal > 0 && acc.normalBalance !== "CREDIT"
        ? toMinor(openBal)
        : openBal < 0 && acc.normalBalance === "CREDIT"
          ? toMinor(Math.abs(openBal))
          : 0
    const openCrMinor =
      openBal > 0 && acc.normalBalance === "CREDIT"
        ? toMinor(openBal)
        : openBal < 0 && acc.normalBalance !== "CREDIT"
          ? toMinor(Math.abs(openBal))
          : 0

    bucket.set(acc.id, {
      acc,
      openDrMinor,
      openCrMinor,
      perDrMinor: 0,
      perCrMinor: 0,
    })
  }

  for (const entry of postedEntries) {
    if (params.branchId && entry.branchId !== params.branchId) continue
    const eMs = new Date(entry.entryDate).getTime()
    if (endMs !== null && eMs > endMs) continue

    const isBeforeStart = startMs !== null && eMs < startMs
    const isOpeningType = entry.entryType === "ACILIS"

    for (const line of entry.lines || []) {
      if (params.costCenterId && line.costCenterId !== params.costCenterId) continue
      if (params.projectId && line.projectId !== params.projectId) continue

      const acc = accById.get(line.accountId)
      if (!acc) continue
      if (params.eliminateIntercompany && acc.isIntercompany) continue

      const row = bucket.get(acc.id)
      if (!row) continue

      const dMinor = toMinor(Number(line.debit || 0))
      const cMinor = toMinor(Number(line.credit || 0))

      if (isBeforeStart || isOpeningType) {
        row.openDrMinor += dMinor
        row.openCrMinor += cMinor
      } else {
        row.perDrMinor += dMinor
        row.perCrMinor += cMinor
      }
    }
  }

  const rows: TrialBalanceRow[] = []
  let sumOpenDr = 0
  let sumOpenCr = 0
  let sumPerDr = 0
  let sumPerCr = 0
  let sumTotDr = 0
  let sumTotCr = 0
  let sumBalDr = 0
  let sumBalCr = 0

  for (const item of bucket.values()) {
    const totDrMinor = item.openDrMinor + item.perDrMinor
    const totCrMinor = item.openCrMinor + item.perCrMinor
    const diffMinor = totDrMinor - totCrMinor
    const balDrMinor = diffMinor > 0 ? diffMinor : 0
    const balCrMinor = diffMinor < 0 ? Math.abs(diffMinor) : 0

    if (!params.includeZeroBalances && totDrMinor === 0 && totCrMinor === 0) continue

    const normalBal = (item.acc.normalBalance === "CREDIT" ? "CREDIT" : "DEBIT") as NormalBalance
    const netSignedMinor = normalBal === "CREDIT" ? totCrMinor - totDrMinor : totDrMinor - totCrMinor

    rows.push({
      accountId: item.acc.id,
      code: item.acc.code,
      name: item.acc.name,
      accountType: item.acc.accountType as AccountType,
      accountGroup: item.acc.accountGroup,
      normalBalance: normalBal,
      isIntercompany: Boolean(item.acc.isIntercompany),
      openingDebit: fromMinor(item.openDrMinor),
      openingCredit: fromMinor(item.openCrMinor),
      periodDebit: fromMinor(item.perDrMinor),
      periodCredit: fromMinor(item.perCrMinor),
      totalDebit: fromMinor(totDrMinor),
      totalCredit: fromMinor(totCrMinor),
      debitBalance: fromMinor(balDrMinor),
      creditBalance: fromMinor(balCrMinor),
      netSignedBalance: fromMinor(netSignedMinor),
    })

    sumOpenDr += item.openDrMinor
    sumOpenCr += item.openCrMinor
    sumPerDr += item.perDrMinor
    sumPerCr += item.perCrMinor
    sumTotDr += totDrMinor
    sumTotCr += totCrMinor
    sumBalDr += balDrMinor
    sumBalCr += balCrMinor
  }

  rows.sort((a, b) => a.code.localeCompare(b.code))

  return {
    rows,
    totals: {
      openingDebit: fromMinor(sumOpenDr),
      openingCredit: fromMinor(sumOpenCr),
      periodDebit: fromMinor(sumPerDr),
      periodCredit: fromMinor(sumPerCr),
      totalDebit: fromMinor(sumTotDr),
      totalCredit: fromMinor(sumTotCr),
      debitBalance: fromMinor(sumBalDr),
      creditBalance: fromMinor(sumBalCr),
      isBalanced: sumTotDr === sumTotCr && sumBalDr === sumBalCr,
    },
  }
}

export interface IncomeStatementReport {
  revenues: Array<{ code: string; name: string; group: string; amount: number }>
  costOfSales: Array<{ code: string; name: string; group: string; amount: number }>
  operatingExpenses: Array<{ code: string; name: string; group: string; amount: number }>
  otherIncomeAndExpense: Array<{ code: string; name: string; group: string; amount: number }>
  totalRevenue: number
  totalCostOfSales: number
  grossProfit: number
  grossMarginPct: number
  totalOperatingExpense: number
  operatingProfit: number
  otherNet: number
  netProfit: number
  netMarginPct: number
}

/**
 * Gelir Tablosu (Income Statement) üretir (TDHP 6xx ve 7xx hesap gruplarını sınıflandırır).
 */
export function computeIncomeStatement(trialBalance: TrialBalanceReport): IncomeStatementReport {
  const revenues: IncomeStatementReport["revenues"] = []
  const costOfSales: IncomeStatementReport["costOfSales"] = []
  const operatingExpenses: IncomeStatementReport["operatingExpenses"] = []
  const otherIncomeAndExpense: IncomeStatementReport["otherIncomeAndExpense"] = []

  let revMinor = 0
  let cogsMinor = 0
  let opexMinor = 0
  let otherMinor = 0

  for (const row of trialBalance.rows) {
    const code = row.code
    if (row.accountType === "REVENUE") {
      const amountMinor = toMinor(row.creditBalance - row.debitBalance)
      if (amountMinor === 0) continue
      if (code.startsWith("64") || code.startsWith("67")) {
        otherIncomeAndExpense.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(amountMinor) })
        otherMinor += amountMinor
      } else {
        revenues.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(amountMinor) })
        revMinor += amountMinor
      }
    } else if (row.accountType === "EXPENSE") {
      const amountMinor = toMinor(row.debitBalance - row.creditBalance)
      if (amountMinor === 0) continue
      if (code.startsWith("62") || code.startsWith("61")) {
        costOfSales.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(amountMinor) })
        cogsMinor += amountMinor
      } else if (code.startsWith("65") || code.startsWith("66") || code.startsWith("68")) {
        otherIncomeAndExpense.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(-amountMinor) })
        otherMinor -= amountMinor
      } else {
        operatingExpenses.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(amountMinor) })
        opexMinor += amountMinor
      }
    }
  }

  const grossProfitMinor = revMinor - cogsMinor
  const operatingProfitMinor = grossProfitMinor - opexMinor
  const netProfitMinor = operatingProfitMinor + otherMinor

  const totalRevenue = fromMinor(revMinor)
  const grossProfit = fromMinor(grossProfitMinor)
  const netProfit = fromMinor(netProfitMinor)

  return {
    revenues,
    costOfSales,
    operatingExpenses,
    otherIncomeAndExpense,
    totalRevenue,
    totalCostOfSales: fromMinor(cogsMinor),
    grossProfit,
    grossMarginPct: totalRevenue > 0 ? roundMoney((grossProfit / totalRevenue) * 100) : 0,
    totalOperatingExpense: fromMinor(opexMinor),
    operatingProfit: fromMinor(operatingProfitMinor),
    otherNet: fromMinor(otherMinor),
    netProfit,
    netMarginPct: totalRevenue > 0 ? roundMoney((netProfit / totalRevenue) * 100) : 0,
  }
}

export interface BalanceSheetReport {
  currentAssets: Array<{ code: string; name: string; group: string; amount: number }>
  nonCurrentAssets: Array<{ code: string; name: string; group: string; amount: number }>
  shortTermLiabilities: Array<{ code: string; name: string; group: string; amount: number }>
  longTermLiabilities: Array<{ code: string; name: string; group: string; amount: number }>
  equity: Array<{ code: string; name: string; group: string; amount: number }>
  currentPeriodNetProfit: number
  totalCurrentAssets: number
  totalNonCurrentAssets: number
  totalAssets: number
  totalShortTermLiabilities: number
  totalLongTermLiabilities: number
  totalLiabilities: number
  totalEquity: number
  totalLiabilitiesAndEquity: number
  isBalanced: boolean
  difference: number
}

/**
 * Bilanço (Balance Sheet) üretir; dönem net kârını öz kaynaklara yansıtarak Aktif = Pasif dengesini doğrular.
 */
export function computeBalanceSheet(
  trialBalance: TrialBalanceReport,
  incomeStatement?: IncomeStatementReport
): BalanceSheetReport {
  const is = incomeStatement ?? computeIncomeStatement(trialBalance)

  const currentAssets: BalanceSheetReport["currentAssets"] = []
  const nonCurrentAssets: BalanceSheetReport["nonCurrentAssets"] = []
  const shortTermLiabilities: BalanceSheetReport["shortTermLiabilities"] = []
  const longTermLiabilities: BalanceSheetReport["longTermLiabilities"] = []
  const equity: BalanceSheetReport["equity"] = []

  let caMinor = 0
  let ncaMinor = 0
  let stlMinor = 0
  let ltlMinor = 0
  let eqMinor = 0

  for (const row of trialBalance.rows) {
    const code = row.code
    if (row.accountType === "ASSET") {
      // Aktif düzenleyici hesaplar (ör. 257 Birikmiş Amortisman) alacak bakiyesi verir -> negatif aktif
      const valMinor = toMinor(row.debitBalance - row.creditBalance)
      if (valMinor === 0) continue
      if (code.startsWith("2")) {
        nonCurrentAssets.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(valMinor) })
        ncaMinor += valMinor
      } else {
        currentAssets.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(valMinor) })
        caMinor += valMinor
      }
    } else if (row.accountType === "LIABILITY") {
      const valMinor = toMinor(row.creditBalance - row.debitBalance)
      if (valMinor === 0) continue
      if (code.startsWith("4")) {
        longTermLiabilities.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(valMinor) })
        ltlMinor += valMinor
      } else {
        shortTermLiabilities.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(valMinor) })
        stlMinor += valMinor
      }
    } else if (row.accountType === "EQUITY") {
      const valMinor = toMinor(row.creditBalance - row.debitBalance)
      if (valMinor === 0) continue
      equity.push({ code, name: row.name, group: row.accountGroup, amount: fromMinor(valMinor) })
      eqMinor += valMinor
    }
  }

  const netProfitMinor = toMinor(is.netProfit)
  if (netProfitMinor !== 0) {
    equity.push({
      code: "590",
      name: "Dönem Net Kârı / (Zararı) [Hesaplanan]",
      group: "59 Dönem Net Kârı/Zararı",
      amount: fromMinor(netProfitMinor),
    })
    eqMinor += netProfitMinor
  }

  const totalAssetsMinor = caMinor + ncaMinor
  const totalLiabMinor = stlMinor + ltlMinor
  const totalLiabEqMinor = totalLiabMinor + eqMinor
  const diffMinor = totalAssetsMinor - totalLiabEqMinor

  return {
    currentAssets,
    nonCurrentAssets,
    shortTermLiabilities,
    longTermLiabilities,
    equity,
    currentPeriodNetProfit: fromMinor(netProfitMinor),
    totalCurrentAssets: fromMinor(caMinor),
    totalNonCurrentAssets: fromMinor(ncaMinor),
    totalAssets: fromMinor(totalAssetsMinor),
    totalShortTermLiabilities: fromMinor(stlMinor),
    totalLongTermLiabilities: fromMinor(ltlMinor),
    totalLiabilities: fromMinor(totalLiabMinor),
    totalEquity: fromMinor(eqMinor),
    totalLiabilitiesAndEquity: fromMinor(totalLiabEqMinor),
    isBalanced: Math.abs(diffMinor) <= 1,
    difference: fromMinor(diffMinor),
  }
}

export interface CashFlowStatementReport {
  operatingCashIn: number
  operatingCashOut: number
  netOperatingCashFlow: number
  investingCashIn: number
  investingCashOut: number
  netInvestingCashFlow: number
  financingCashIn: number
  financingCashOut: number
  netFinancingCashFlow: number
  netCashChange: number
  openingCashBalance: number
  closingCashBalance: number
}

/**
 * Doğrudan Yöntemle Nakit Akış Tablosu (Operating / Investing / Financing) hesaplar.
 */
export function computeCashFlowStatement(params: {
  entries: JournalEntryRecord[]
  accounts: AccountRecord[]
  startDate?: string | Date | null
  endDate?: string | Date | null
}): CashFlowStatementReport {
  const cashAccountIds = new Set(
    params.accounts
      .filter((a) => a.code.startsWith("100") || a.code.startsWith("102") || a.code.startsWith("108"))
      .map((a) => a.id)
  )

  const startMs = params.startDate ? new Date(params.startDate).getTime() : null
  const endMs = params.endDate ? new Date(params.endDate).getTime() : null

  let openingMinor = params.accounts
    .filter((a) => cashAccountIds.has(a.id))
    .reduce((sum, a) => sum + toMinor(Number(a.openingBalance || 0)), 0)

  let opIn = 0
  let opOut = 0
  let invIn = 0
  let invOut = 0
  let finIn = 0
  let finOut = 0

  for (const entry of params.entries) {
    if (entry.status !== "POSTED") continue
    const eMs = new Date(entry.entryDate).getTime()
    if (endMs !== null && eMs > endMs) continue

    const cashLines = (entry.lines || []).filter((l) => cashAccountIds.has(l.accountId))
    if (cashLines.length === 0) continue

    const cashDeltaMinor = cashLines.reduce(
      (sum, l) => sum + toMinor(Number(l.debit || 0)) - toMinor(Number(l.credit || 0)),
      0
    )

    if ((startMs !== null && eMs < startMs) || entry.entryType === "ACILIS") {
      openingMinor += cashDeltaMinor
      continue
    }

    const counterCodes = (entry.lines || [])
      .filter((l) => !cashAccountIds.has(l.accountId))
      .map((l) => l.accountCode || "")

    const isInvesting = counterCodes.some((c) => c.startsWith("25") || c.startsWith("26") || c.startsWith("24"))
    const isFinancing = counterCodes.some((c) => c.startsWith("30") || c.startsWith("40") || c.startsWith("50"))

    if (isInvesting) {
      if (cashDeltaMinor >= 0) invIn += cashDeltaMinor
      else invOut += Math.abs(cashDeltaMinor)
    } else if (isFinancing) {
      if (cashDeltaMinor >= 0) finIn += cashDeltaMinor
      else finOut += Math.abs(cashDeltaMinor)
    } else {
      if (cashDeltaMinor >= 0) opIn += cashDeltaMinor
      else opOut += Math.abs(cashDeltaMinor)
    }
  }

  const netOp = opIn - opOut
  const netInv = invIn - invOut
  const netFin = finIn - finOut
  const netChange = netOp + netInv + netFin

  return {
    operatingCashIn: fromMinor(opIn),
    operatingCashOut: fromMinor(opOut),
    netOperatingCashFlow: fromMinor(netOp),
    investingCashIn: fromMinor(invIn),
    investingCashOut: fromMinor(invOut),
    netInvestingCashFlow: fromMinor(netInv),
    financingCashIn: fromMinor(finIn),
    financingCashOut: fromMinor(finOut),
    netFinancingCashFlow: fromMinor(netFin),
    netCashChange: fromMinor(netChange),
    openingCashBalance: fromMinor(openingMinor),
    closingCashBalance: fromMinor(openingMinor + netChange),
  }
}

/**
 * Hesap hareketleri (Muavin Defter) yürüyen bakiye listesi üretir.
 */
export function computeAccountLedger(params: {
  account: AccountRecord
  entries: JournalEntryRecord[]
  startDate?: string | Date | null
  endDate?: string | Date | null
}) {
  const startMs = params.startDate ? new Date(params.startDate).getTime() : null
  const endMs = params.endDate ? new Date(params.endDate).getTime() : null
  const isCreditNormal = params.account.normalBalance === "CREDIT"

  let runningMinor = toMinor(Number(params.account.openingBalance || 0))
  const movements: Array<{
    entryId: string
    entryNo: string
    entryDate: string
    entryType: string
    description: string
    debit: number
    credit: number
    runningBalance: number
    costCenterId?: string | null
    currentAccountId?: string | null
  }> = []

  const sorted = [...params.entries]
    .filter((e) => e.status === "POSTED")
    .sort((a, b) => new Date(a.entryDate).getTime() - new Date(b.entryDate).getTime())

  for (const entry of sorted) {
    const eMs = new Date(entry.entryDate).getTime()
    if (endMs !== null && eMs > endMs) continue

    for (const line of entry.lines || []) {
      if (line.accountId !== params.account.id) continue
      const dMinor = toMinor(Number(line.debit || 0))
      const cMinor = toMinor(Number(line.credit || 0))
      const deltaMinor = isCreditNormal ? cMinor - dMinor : dMinor - cMinor
      runningMinor += deltaMinor

      if (startMs === null || eMs >= startMs) {
        movements.push({
          entryId: entry.id,
          entryNo: entry.entryNo,
          entryDate: new Date(entry.entryDate).toISOString(),
          entryType: entry.entryType,
          description: line.description || entry.description,
          debit: fromMinor(dMinor),
          credit: fromMinor(cMinor),
          runningBalance: fromMinor(runningMinor),
          costCenterId: line.costCenterId ?? null,
          currentAccountId: line.currentAccountId ?? null,
        })
      }
    }
  }

  return {
    account: params.account,
    closingBalance: fromMinor(runningMinor),
    movements,
  }
}
