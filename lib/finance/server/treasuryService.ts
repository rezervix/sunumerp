/**
 * Sunum ERP — Kasa, Banka, Nakit, Banka Mutabakatı, Ödeme Talimatı,
 * Çek & Senet, Kredi/Taksit ve Çoklu Döviz / Kur Değerleme Servisi
 */

import { prisma } from "@/lib/db"
import { roundMoney } from "@/lib/calculator/engine/money"
import { ManualTableExchangeRateProvider } from "@/lib/calculator/server/exchangeRateProvider"
import {
  calculateLoanEarlyPayoff,
  computePeriodEndFxRevaluation,
  convertCurrencyHistorical,
  generateLoanAmortizationSchedule,
} from "../engines/loanAndFxEngine"
import {
  parseBankStatementContent,
  suggestBankStatementMatch,
} from "../engines/cashFlowSimulationAndIntelligenceEngine"
import {
  canTransitionCheckNoteStatus,
  FinanceDomainError,
  type CheckNoteStatus,
} from "../types"
import { autoPostByAccountCodes } from "./accountingService"
import {
  createFinanceApprovalRequest,
  recordFinanceAuditChain,
  type FinanceActor,
} from "./financeAuthAndAudit"

const dbAny = prisma as any
const fxProvider = new ManualTableExchangeRateProvider()

// ── 1. KASA & BANKA HESAPLARI ────────────────────────────────────────────────

export async function listCashBankAccounts(filters?: { companyId?: string; accountKind?: string }) {
  const all: any[] = (await dbAny.finCashBankAccount.findMany().catch(() => [])) || []
  const rates = await fxProvider.listRates()

  return all
    .filter((a) => {
      if (filters?.companyId && a.companyId !== filters.companyId) return false
      if (filters?.accountKind && a.accountKind !== filters.accountKind) return false
      return true
    })
    .map((a) => {
      const conv = convertCurrencyHistorical({
        amount: Number(a.currentBalance || 0),
        fromCurrency: a.currency || "TRY",
        toCurrency: "TRY",
        rates,
      })
      return {
        ...a,
        baseCurrencyBalanceTry: conv.baseAmount,
        appliedFxRate: conv.exchangeRate,
      }
    })
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export async function upsertCashBankAccount(input: Record<string, any>, actor: FinanceActor) {
  if (!input.name || !input.accountKind) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Hesap adı ve türü (Kasa/Banka/KK/POS) zorunludur.", 400)
  }
  const existing = input.id
    ? await dbAny.finCashBankAccount.findUnique({ where: { id: input.id } }).catch(() => null)
    : null

  const code = String(input.code || `${String(input.accountKind).slice(0, 3)}-${Date.now().toString().slice(-4)}`).toUpperCase()
  const opening = roundMoney(Number(input.openingBalance ?? existing?.openingBalance ?? 0))

  const payload = {
    code,
    accountKind: String(input.accountKind).toUpperCase(),
    companyId: input.companyId || actor.companyId,
    branchId: input.branchId || actor.branchId,
    name: String(input.name).trim(),
    bankName: input.bankName ? String(input.bankName).trim() : null,
    bankBranch: input.bankBranch ? String(input.bankBranch).trim() : null,
    iban: input.iban ? String(input.iban).trim().toUpperCase() : null,
    accountNumber: input.accountNumber ? String(input.accountNumber).trim() : null,
    currency: String(input.currency || "TRY").toUpperCase(),
    glAccountId: input.glAccountId || null,
    openingBalance: opening,
    currentBalance: existing ? Number(existing.currentBalance) : opening,
    creditLimit: roundMoney(Number(input.creditLimit || 0)),
    commissionRatePct: Number(input.commissionRatePct || 0),
    posProvider: input.posProvider ? String(input.posProvider).trim() : null,
    isActive: input.isActive !== false,
  }

  const saved = existing
    ? await dbAny.finCashBankAccount.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finCashBankAccount.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "CASH_BANK_ACCOUNT",
    entityId: saved.id,
    action: existing ? "UPDATE_ACCOUNT" : "CREATE_ACCOUNT",
    before: existing,
    after: saved,
  })
  return saved
}

export async function getCashPositionSummary(companyId?: string) {
  const accounts = await listCashBankAccounts({ companyId })
  const active = accounts.filter((a) => a.isActive !== false)
  const cashTry = roundMoney(
    active.filter((a) => a.accountKind === "CASH").reduce((s, a) => s + a.baseCurrencyBalanceTry, 0)
  )
  const bankTry = roundMoney(
    active.filter((a) => a.accountKind === "BANK").reduce((s, a) => s + a.baseCurrencyBalanceTry, 0)
  )
  const posTry = roundMoney(
    active.filter((a) => a.accountKind === "VIRTUAL_POS").reduce((s, a) => s + a.baseCurrencyBalanceTry, 0)
  )
  const ccDebtTry = roundMoney(
    active.filter((a) => a.accountKind === "CREDIT_CARD").reduce((s, a) => s + Math.abs(Math.min(0, a.baseCurrencyBalanceTry)), 0)
  )

  return {
    cashBalanceTry: cashTry,
    bankBalanceTry: bankTry,
    virtualPosBalanceTry: posTry,
    creditCardDebtTry: ccDebtTry,
    totalLiquidCashTry: roundMoney(cashTry + bankTry + posTry),
    netCashPositionTry: roundMoney(cashTry + bankTry + posTry - ccDebtTry),
    accounts,
  }
}

// ── 2. KASA / BANKA HAREKETLERİ & TRANSFERLER ────────────────────────────────

export async function listCashBankTransactions(filters?: {
  companyId?: string
  cashBankAccountId?: string
  direction?: string
  reconciliationStatus?: string
}) {
  const [txs, accounts] = await Promise.all([
    dbAny.finCashBankTransaction.findMany().catch(() => []),
    dbAny.finCashBankAccount.findMany().catch(() => []),
  ])
  const accMap = new Map<string, any>((accounts as any[]).map((a) => [a.id, a]))

  return (txs as any[])
    .filter((t) => {
      if (filters?.companyId && t.companyId !== filters.companyId) return false
      if (filters?.cashBankAccountId && t.cashBankAccountId !== filters.cashBankAccountId) return false
      if (filters?.direction && t.direction !== filters.direction) return false
      if (filters?.reconciliationStatus && t.reconciliationStatus !== filters.reconciliationStatus) return false
      return true
    })
    .map((t) => ({
      ...t,
      accountName: accMap.get(t.cashBankAccountId)?.name || t.cashBankAccountId,
      accountKind: accMap.get(t.cashBankAccountId)?.accountKind || "BANK",
    }))
    .sort((a, b) => new Date(b.txDate).getTime() - new Date(a.txDate).getTime())
}

export async function recordCashBankTransaction(
  input: {
    cashBankAccountId: string
    txType: string
    direction: "IN" | "OUT"
    txDate?: string | Date
    amount: number
    feeAmount?: number
    exchangeRate?: number
    description: string
    referenceNo?: string | null
    currentAccountId?: string | null
    invoiceId?: string | null
    paymentOrderId?: string | null
    counterGlAccountCode?: string
    costCenterId?: string | null
    idempotencyKey?: string | null
    skipJournal?: boolean
  },
  actor: FinanceActor
) {
  const account = await dbAny.finCashBankAccount.findUnique({ where: { id: input.cashBankAccountId } })
  if (!account) throw new FinanceDomainError("NOT_FOUND", "Kasa/Banka hesabı bulunamadı.", 404)

  const amount = roundMoney(Number(input.amount || 0))
  const feeAmount = roundMoney(Math.max(0, Number(input.feeAmount || 0)))
  if (amount <= 0) throw new FinanceDomainError("VALIDATION_ERROR", "İşlem tutarı sıfırdan büyük olmalıdır.", 400)

  // İdempotency kontrolü
  if (input.idempotencyKey) {
    const existing = ((await dbAny.finCashBankTransaction.findMany().catch(() => [])) || []).find(
      (t: any) => t.idempotencyKey === input.idempotencyKey
    )
    if (existing) return { transaction: existing, deduplicated: true }
  }

  const txDateIso = new Date(input.txDate || new Date()).toISOString()
  const rates = await fxProvider.listRates()
  const conv = convertCurrencyHistorical({
    amount,
    fromCurrency: account.currency || "TRY",
    toCurrency: "TRY",
    rates,
    asOfDate: txDateIso,
    explicitRate: input.exchangeRate,
  })
  const feeBase = roundMoney(feeAmount * conv.exchangeRate)

  const allTxs: any[] = (await dbAny.finCashBankTransaction.findMany().catch(() => [])) || []
  const txNo = `KBH-${new Date(txDateIso).getFullYear()}-${String(allTxs.length + 1001).padStart(5, "0")}`

  const netDelta = input.direction === "IN" ? roundMoney(amount - feeAmount) : roundMoney(-(amount + feeAmount))
  const newBalance = roundMoney(Number(account.currentBalance || 0) + netDelta)

  await dbAny.finCashBankAccount.update({
    where: { id: account.id },
    data: { currentBalance: newBalance },
  })

  let journalEntryId: string | null = null
  if (!input.skipJournal) {
    const accCode = account.accountKind === "CASH" ? "100.01" : account.accountKind === "VIRTUAL_POS" ? "108.01" : "102.01"
    const counterCode =
      input.counterGlAccountCode ||
      (input.direction === "IN" ? "120.01" : "320.01")

    const lines: Array<{ accountCode: string; debit: number; credit: number; currentAccountId?: string | null; costCenterId?: string | null }> = []
    if (input.direction === "IN") {
      lines.push({ accountCode: accCode, debit: roundMoney(conv.baseAmount - feeBase), credit: 0 })
      if (feeBase > 0) lines.push({ accountCode: "770.05", debit: feeBase, credit: 0 })
      lines.push({
        accountCode: counterCode,
        debit: 0,
        credit: conv.baseAmount,
        currentAccountId: input.currentAccountId || null,
        costCenterId: input.costCenterId || null,
      })
    } else {
      lines.push({
        accountCode: counterCode,
        debit: conv.baseAmount,
        credit: 0,
        currentAccountId: input.currentAccountId || null,
        costCenterId: input.costCenterId || null,
      })
      if (feeBase > 0) lines.push({ accountCode: "770.05", debit: feeBase, credit: 0 })
      lines.push({ accountCode: accCode, debit: 0, credit: roundMoney(conv.baseAmount + feeBase) })
    }

    const je = await autoPostByAccountCodes(
      {
        companyId: account.companyId,
        branchId: account.branchId,
        entryType: input.direction === "IN" ? "TAHSILAT" : "TEDIYE",
        entryDate: txDateIso,
        description: `[${txNo}] ${input.description}`,
        sourceModule: "CASH_BANK_TX",
        sourceRecordId: txNo,
        idempotencyKey: input.idempotencyKey || `kbh:${txNo}`,
        currency: account.currency,
        exchangeRate: conv.exchangeRate,
        lines,
      },
      actor
    )
    journalEntryId = je?.id || null
  }

  const created = await dbAny.finCashBankTransaction.create({
    data: {
      txNo,
      cashBankAccountId: account.id,
      companyId: account.companyId,
      branchId: account.branchId,
      txType: input.txType,
      direction: input.direction,
      txDate: txDateIso,
      valueDate: txDateIso,
      amount,
      currency: account.currency || "TRY",
      exchangeRate: conv.exchangeRate,
      baseAmount: conv.baseAmount,
      feeAmount,
      description: input.description,
      referenceNo: input.referenceNo || null,
      currentAccountId: input.currentAccountId || null,
      invoiceId: input.invoiceId || null,
      paymentOrderId: input.paymentOrderId || null,
      journalEntryId,
      reconciliationStatus: "UNMATCHED",
      status: "POSTED",
      idempotencyKey: input.idempotencyKey || null,
      createdBy: actor.userId,
      approvedBy: actor.userId,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "CASH_BANK_TX",
    entityId: created.id,
    action: "CREATE_CASH_BANK_TX",
    after: { txNo, account: account.name, direction: input.direction, amount, newBalance },
  })

  return { transaction: created, newBalance }
}

/**
 * Bankalar arası, kasalar arası, kasa->banka ve banka->kasa virman / transfer işlemi.
 */
export async function executeAccountTransfer(
  input: {
    sourceAccountId: string
    targetAccountId: string
    amount: number
    feeAmount?: number
    txDate?: string
    description?: string
  },
  actor: FinanceActor
) {
  if (input.sourceAccountId === input.targetAccountId) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Kaynak ve hedef hesap aynı olamaz.", 400)
  }
  const [src, dst] = await Promise.all([
    dbAny.finCashBankAccount.findUnique({ where: { id: input.sourceAccountId } }),
    dbAny.finCashBankAccount.findUnique({ where: { id: input.targetAccountId } }),
  ])
  if (!src || !dst) throw new FinanceDomainError("NOT_FOUND", "Kaynak veya hedef hesap bulunamadı.", 404)

  const amt = roundMoney(Number(input.amount || 0))
  const fee = roundMoney(Math.max(0, Number(input.feeAmount || 0)))
  if (amt <= 0) throw new FinanceDomainError("VALIDATION_ERROR", "Transfer tutarı sıfırdan büyük olmalıdır.", 400)

  const txDateIso = new Date(input.txDate || new Date()).toISOString()
  const rates = await fxProvider.listRates()
  const convSrcToBase = convertCurrencyHistorical({ amount: amt, fromCurrency: src.currency, toCurrency: "TRY", rates, asOfDate: txDateIso })
  const convBaseToDst = convertCurrencyHistorical({ amount: convSrcToBase.baseAmount, fromCurrency: "TRY", toCurrency: dst.currency, rates, asOfDate: txDateIso })
  const dstAmount = src.currency === dst.currency ? amt : convBaseToDst.baseAmount

  const refNo = `VRM-${Date.now().toString().slice(-6)}`
  const desc = input.description?.trim() || `${src.name} -> ${dst.name} Virman Transferi`

  const srcCode = src.accountKind === "CASH" ? "100.01" : "102.01"
  const dstCode = dst.accountKind === "CASH" ? "100.01" : "102.01"
  const feeBase = roundMoney(fee * convSrcToBase.exchangeRate)

  const je = await autoPostByAccountCodes(
    {
      companyId: src.companyId,
      branchId: src.branchId,
      entryType: "MAHSUP",
      entryDate: txDateIso,
      description: `[${refNo}] ${desc}`,
      sourceModule: "TREASURY_TRANSFER",
      sourceRecordId: refNo,
      idempotencyKey: `transfer:${refNo}`,
      currency: src.currency,
      exchangeRate: convSrcToBase.exchangeRate,
      lines: [
        { accountCode: dstCode, debit: convSrcToBase.baseAmount, credit: 0 },
        ...(feeBase > 0 ? [{ accountCode: "770.05", debit: feeBase, credit: 0 }] : []),
        { accountCode: srcCode, debit: 0, credit: roundMoney(convSrcToBase.baseAmount + feeBase) },
      ],
    },
    actor
  )

  const outRes = await recordCashBankTransaction(
    {
      cashBankAccountId: src.id,
      txType: "TRANSFER_OUT",
      direction: "OUT",
      txDate: txDateIso,
      amount: amt,
      feeAmount: fee,
      description: `${desc} (Çıkış)`,
      referenceNo: refNo,
      skipJournal: true,
    },
    actor
  )

  const inRes = await recordCashBankTransaction(
    {
      cashBankAccountId: dst.id,
      txType: "TRANSFER_IN",
      direction: "IN",
      txDate: txDateIso,
      amount: dstAmount,
      description: `${desc} (Giriş)`,
      referenceNo: refNo,
      skipJournal: true,
    },
    actor
  )

  if (je?.id) {
    await dbAny.finCashBankTransaction.update({ where: { id: outRes.transaction.id }, data: { journalEntryId: je.id, counterAccountId: dst.id } })
    await dbAny.finCashBankTransaction.update({ where: { id: inRes.transaction.id }, data: { journalEntryId: je.id, counterAccountId: src.id } })
  }

  return { referenceNo: refNo, outTransaction: outRes.transaction, inTransaction: inRes.transaction, journalEntry: je }
}

// ── 3. KASA SAYIMI & KASA FARKI ──────────────────────────────────────────────

export async function listCashCounts(cashBankAccountId?: string) {
  const all: any[] = (await dbAny.finCashCount.findMany().catch(() => [])) || []
  return all
    .filter((c) => !cashBankAccountId || c.cashBankAccountId === cashBankAccountId)
    .sort((a, b) => new Date(b.countDate).getTime() - new Date(a.countDate).getTime())
}

export async function recordCashCount(
  input: {
    cashBankAccountId: string
    countedBalance: number
    countDate?: string
    denominations?: Record<string, number>
    notes?: string
  },
  actor: FinanceActor
) {
  const account = await dbAny.finCashBankAccount.findUnique({ where: { id: input.cashBankAccountId } })
  if (!account || account.accountKind !== "CASH") {
    throw new FinanceDomainError("VALIDATION_ERROR", "Geçerli bir kasa hesabı seçilmelidir.", 400)
  }
  const sysBal = roundMoney(Number(account.currentBalance || 0))
  const counted = roundMoney(Number(input.countedBalance || 0))
  const diff = roundMoney(counted - sysBal) // + = sayım fazlası (397), - = sayım noksanı (197)

  const all: any[] = (await dbAny.finCashCount.findMany().catch(() => [])) || []
  const countNo = `KSY-${new Date().getFullYear()}-${String(all.length + 101).padStart(4, "0")}`
  const countDateIso = new Date(input.countDate || new Date()).toISOString()

  let journalEntryId: string | null = null
  if (Math.abs(diff) > 0.005) {
    const je = await autoPostByAccountCodes(
      {
        companyId: account.companyId,
        branchId: account.branchId,
        entryType: "MAHSUP",
        entryDate: countDateIso,
        description: `[${countNo}] Kasa Sayım ${diff > 0 ? "Fazlası" : "Noksanı"} (${account.name})`,
        sourceModule: "CASH_COUNT",
        sourceRecordId: countNo,
        idempotencyKey: `cash-count:${countNo}`,
        lines:
          diff > 0
            ? [
                { accountCode: "100.01", debit: diff, credit: 0 },
                { accountCode: "397.01", debit: 0, credit: diff },
              ]
            : [
                { accountCode: "197.01", debit: Math.abs(diff), credit: 0 },
                { accountCode: "100.01", debit: 0, credit: Math.abs(diff) },
              ],
      },
      actor
    )
    journalEntryId = je?.id || null
    await dbAny.finCashBankAccount.update({
      where: { id: account.id },
      data: { currentBalance: counted },
    })
  }

  const created = await dbAny.finCashCount.create({
    data: {
      countNo,
      cashBankAccountId: account.id,
      countDate: countDateIso,
      systemBalance: sysBal,
      countedBalance: counted,
      differenceAmount: diff,
      denominationsJson: input.denominations ? JSON.stringify(input.denominations) : null,
      status: "POSTED",
      journalEntryId,
      countedBy: actor.fullName,
      notes: input.notes || null,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "CASH_COUNT",
    entityId: created.id,
    action: "POST_CASH_COUNT",
    after: { countNo, systemBalance: sysBal, countedBalance: counted, differenceAmount: diff },
  })
  return created
}

// ── 4. BANKA EKSTRESİ YÜKLEME (CSV & MT940) + EŞLEŞTİRME (ÇİFT MUHASEBE ENGELİ)

export async function listBankStatementLines(cashBankAccountId?: string) {
  const all: any[] = (await dbAny.finBankStatementLine.findMany().catch(() => [])) || []
  return all
    .filter((l) => !cashBankAccountId || l.cashBankAccountId === cashBankAccountId)
    .sort((a, b) => new Date(b.statementDate).getTime() - new Date(a.statementDate).getTime())
}

export async function listBankMatchingRules() {
  const all: any[] = (await dbAny.finBankMatchingRule.findMany().catch(() => [])) || []
  return all.sort((a, b) => Number(a.priority || 10) - Number(b.priority || 10))
}

export async function upsertBankMatchingRule(input: Record<string, any>, actor: FinanceActor) {
  if (!input.name) throw new FinanceDomainError("VALIDATION_ERROR", "Kural adı zorunludur.", 400)
  const existing = input.id
    ? await dbAny.finBankMatchingRule.findUnique({ where: { id: input.id } }).catch(() => null)
    : null
  const payload = {
    name: String(input.name).trim(),
    cashBankAccountId: input.cashBankAccountId || null,
    keywordPattern: input.keywordPattern ? String(input.keywordPattern).trim() : null,
    counterpartyIban: input.counterpartyIban ? String(input.counterpartyIban).trim().toUpperCase() : null,
    direction: input.direction || null,
    targetGlAccountId: input.targetGlAccountId || null,
    targetCurrentAccountId: input.targetCurrentAccountId || null,
    targetCostCenterId: input.targetCostCenterId || null,
    autoPost: Boolean(input.autoPost),
    priority: Number(input.priority || 10),
    isActive: input.isActive !== false,
  }
  const saved = existing
    ? await dbAny.finBankMatchingRule.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finBankMatchingRule.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "BANK_MATCHING_RULE",
    entityId: saved.id,
    action: existing ? "UPDATE_RULE" : "CREATE_RULE",
    after: saved,
  })
  return saved
}

export async function importBankStatementAndSuggestMatches(
  input: {
    cashBankAccountId: string
    rawContent: string
    format?: "CSV" | "MT940" | "AUTO"
  },
  actor: FinanceActor
) {
  const account = await dbAny.finCashBankAccount.findUnique({ where: { id: input.cashBankAccountId } })
  if (!account) throw new FinanceDomainError("NOT_FOUND", "Banka hesabı bulunamadı.", 404)

  const parsed = parseBankStatementContent(input.rawContent, input.format || "AUTO", account.currency || "TRY")
  if (parsed.length === 0) {
    throw new FinanceDomainError("EMPTY_STATEMENT", "Ekstre içeriğinde geçerli hareket satırı bulunamadı (CSV veya MT940 formatını kontrol edin).", 400)
  }

  const [txs, invoices, rules] = await Promise.all([
    listCashBankTransactions({ cashBankAccountId: account.id }),
    dbAny.finInvoice.findMany().catch(() => []),
    listBankMatchingRules(),
  ])
  const unmatchedTxs = txs.filter((t) => t.reconciliationStatus !== "MATCHED" && t.reconciliationStatus !== "RECONCILED")
  const openInvoices = (invoices as any[]).filter((i) => !["PAID", "CANCELLED"].includes(i.status) && Number(i.remainingAmount || 0) > 0)

  const batchId = `BCH-${Date.now().toString().slice(-6)}`
  const createdLines: any[] = []

  for (const row of parsed) {
    const lineRec = await dbAny.finBankStatementLine.create({
      data: {
        batchId,
        cashBankAccountId: account.id,
        statementDate: row.statementDate,
        valueDate: row.valueDate,
        amount: row.amount,
        currency: row.currency,
        direction: row.direction,
        description: row.description,
        referenceNo: row.referenceNo,
        counterpartyName: row.counterpartyName,
        counterpartyIban: row.counterpartyIban,
        matchStatus: "UNMATCHED",
      },
    })

    const suggestion = suggestBankStatementMatch({
      line: lineRec,
      unmatchedTxs,
      openInvoices,
      rules,
    })

    if (suggestion) {
      const updated = await dbAny.finBankStatementLine.update({
        where: { id: lineRec.id },
        data: {
          matchStatus: "SUGGESTED",
          matchedTxId: suggestion.matchedTxId,
          matchedInvoiceId: suggestion.matchedInvoiceId,
          matchConfidence: suggestion.confidence,
          matchRuleApplied: suggestion.ruleApplied,
        },
      })
      createdLines.push(updated)
    } else {
      createdLines.push(lineRec)
    }
  }

  await recordFinanceAuditChain({
    actor,
    entityType: "BANK_STATEMENT",
    entityId: batchId,
    action: "IMPORT_BANK_STATEMENT",
    after: { batchId, accountName: account.name, lineCount: createdLines.length },
  })

  return { batchId, importedCount: createdLines.length, lines: createdLines }
}

/**
 * Banka ekstresi satırını mevcut finansal hareketle eşleştirir.
 * KRİTİK KURAL: Mevcut bir finansal hareketle (txId) eşleştirildiğinde ASLA ikinci kez muhasebe fişi oluşturmaz!
 */
export async function confirmBankStatementMatch(
  input: {
    statementLineId: string
    matchedTxId?: string | null
    createNewTransactionIfUnlinked?: boolean
    counterGlAccountCode?: string
  },
  actor: FinanceActor
) {
  const line = await dbAny.finBankStatementLine.findUnique({ where: { id: input.statementLineId } })
  if (!line) throw new FinanceDomainError("NOT_FOUND", "Banka ekstresi satırı bulunamadı.", 404)
  if (line.matchStatus === "MATCHED") {
    return { statementLine: line, createdJournal: false, message: "Bu satır zaten eşleştirilmiş." }
  }

  const targetTxId = input.matchedTxId || line.matchedTxId || null

  if (targetTxId) {
    const tx = await dbAny.finCashBankTransaction.findUnique({ where: { id: targetTxId } })
    if (!tx) throw new FinanceDomainError("NOT_FOUND", "Eşleştirilecek kasa/banka hareketi bulunamadı.", 404)

    // İkinci muhasebeleştirme YOK — yalnızca mutabakat bağını kur!
    await dbAny.finCashBankTransaction.update({
      where: { id: tx.id },
      data: { reconciliationStatus: "MATCHED", matchedStatementLineId: line.id },
    })
    const updatedLine = await dbAny.finBankStatementLine.update({
      where: { id: line.id },
      data: { matchStatus: "MATCHED", matchedTxId: tx.id, matchConfidence: 100 },
    })

    await recordFinanceAuditChain({
      actor,
      entityType: "BANK_MATCH",
      entityId: line.id,
      action: "MATCH_EXISTING_TX_NO_DUPLICATE_POST",
      after: { statementLineId: line.id, matchedTxId: tx.id, duplicatePostingPrevented: true },
    })

    return { statementLine: updatedLine, createdJournal: false }
  }

  if (input.createNewTransactionIfUnlinked) {
    const res = await recordCashBankTransaction(
      {
        cashBankAccountId: line.cashBankAccountId,
        txType: line.direction === "IN" ? "EFT_IN" : "EFT_OUT",
        direction: line.direction,
        txDate: line.statementDate,
        amount: line.amount,
        description: `[Ekstre Eşleştirme] ${line.description}`,
        referenceNo: line.referenceNo,
        counterGlAccountCode: input.counterGlAccountCode || (line.direction === "IN" ? "120.01" : "770.05"),
        idempotencyKey: `stmt-line:${line.id}`,
      },
      actor
    )

    await dbAny.finCashBankTransaction.update({
      where: { id: res.transaction.id },
      data: { reconciliationStatus: "MATCHED", matchedStatementLineId: line.id },
    })
    const updatedLine = await dbAny.finBankStatementLine.update({
      where: { id: line.id },
      data: { matchStatus: "MATCHED", matchedTxId: res.transaction.id, matchConfidence: 100 },
    })
    return { statementLine: updatedLine, transaction: res.transaction, createdJournal: true }
  }

  throw new FinanceDomainError(
    "VALIDATION_ERROR",
    "Eşleştirilecek mevcut hareket seçin veya yeni finansal kayıt oluşturma seçeneğini işaretleyin.",
    400
  )
}

// ── 5. ÖDEME TALİMATLARI & TOPLU ÖDEME ───────────────────────────────────────

export async function listPaymentOrders(companyId?: string) {
  const all: any[] = (await dbAny.finPaymentOrder.findMany().catch(() => [])) || []
  return all
    .filter((p) => !companyId || p.companyId === companyId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export async function createPaymentOrder(
  input: {
    cashBankAccountId: string
    title: string
    scheduledDate: string
    items: Array<{ beneficiaryName: string; iban?: string; amount: number; currentAccountId?: string; invoiceId?: string; description?: string }>
    notes?: string
  },
  actor: FinanceActor
) {
  const account = await dbAny.finCashBankAccount.findUnique({ where: { id: input.cashBankAccountId } })
  if (!account) throw new FinanceDomainError("NOT_FOUND", "Ödeme yapılacak banka hesabı bulunamadı.", 404)
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Ödeme talimatında en az 1 ödeme kalemi olmalıdır.", 400)
  }
  const totalAmount = roundMoney(input.items.reduce((s, i) => s + Number(i.amount || 0), 0))
  const all: any[] = (await dbAny.finPaymentOrder.findMany().catch(() => [])) || []
  const orderNo = `ODM-${new Date().getFullYear()}-${String(all.length + 101).padStart(4, "0")}`

  const created = await dbAny.finPaymentOrder.create({
    data: {
      orderNo,
      companyId: account.companyId,
      branchId: account.branchId,
      cashBankAccountId: account.id,
      title: String(input.title || "Toplu Ödeme Talimatı").trim(),
      scheduledDate: new Date(input.scheduledDate || new Date()).toISOString(),
      totalAmount,
      currency: account.currency || "TRY",
      itemCount: input.items.length,
      itemsJson: JSON.stringify(input.items),
      status: "PENDING_APPROVAL",
      requestedBy: actor.userId,
      notes: input.notes || null,
    },
  })

  await createFinanceApprovalRequest({
    entityType: "PAYMENT_ORDER",
    entityId: created.id,
    entityRefNo: orderNo,
    amount: totalAmount,
    currency: created.currency,
    actor,
    reason: created.title,
  })

  return created
}

export async function executePaymentOrder(orderId: string, actor: FinanceActor) {
  if (!actor.canApprove) {
    throw new FinanceDomainError("FORBIDDEN", "Ödeme talimatı gerçekleştirme yetkiniz yok.", 403)
  }
  const order = await dbAny.finPaymentOrder.findUnique({ where: { id: orderId } })
  if (!order) throw new FinanceDomainError("NOT_FOUND", "Ödeme talimatı bulunamadı.", 404)
  if (order.status === "EXECUTED") return order

  const items: any[] = (() => {
    try {
      return JSON.parse(order.itemsJson || "[]")
    } catch {
      return []
    }
  })()

  for (let i = 0; i < items.length; i++) {
    const it = items[i]
    await recordCashBankTransaction(
      {
        cashBankAccountId: order.cashBankAccountId,
        txType: "EFT_OUT",
        direction: "OUT",
        txDate: new Date().toISOString(),
        amount: Number(it.amount || 0),
        description: `[${order.orderNo}] ${it.beneficiaryName} — ${it.description || "Toplu Ödeme"}`,
        referenceNo: `${order.orderNo}-${i + 1}`,
        currentAccountId: it.currentAccountId || null,
        invoiceId: it.invoiceId || null,
        paymentOrderId: order.id,
        idempotencyKey: `payorder:${order.id}:${i + 1}`,
      },
      actor
    )
  }

  const updated = await dbAny.finPaymentOrder.update({
    where: { id: order.id },
    data: { status: "EXECUTED", approvedBy: actor.userId, executedAt: new Date().toISOString() },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "PAYMENT_ORDER",
    entityId: updated.id,
    action: "EXECUTE_BATCH_PAYMENT",
    after: { orderNo: order.orderNo, totalAmount: order.totalAmount, itemCount: items.length },
  })
  return updated
}

// ── 6. ÇEK VE SENET YÖNETİMİ ─────────────────────────────────────────────────

export async function listCheckNotes(filters?: { companyId?: string; instrumentType?: string; status?: string }) {
  const [items, parties, banks] = await Promise.all([
    dbAny.finCheckNote.findMany().catch(() => []),
    dbAny.finCurrentAccount.findMany().catch(() => []),
    dbAny.finCashBankAccount.findMany().catch(() => []),
  ])
  const pMap = new Map<string, any>((parties as any[]).map((p) => [p.id, p]))
  const bMap = new Map<string, any>((banks as any[]).map((b) => [b.id, b]))
  const nowMs = Date.now()

  return (items as any[])
    .filter((c) => {
      if (filters?.companyId && c.companyId !== filters.companyId) return false
      if (filters?.instrumentType && c.instrumentType !== filters.instrumentType) return false
      if (filters?.status && c.status !== filters.status) return false
      return true
    })
    .map((c) => {
      const dueMs = new Date(c.dueDate).getTime()
      const daysToDue = Math.ceil((dueMs - nowMs) / 86_400_000)
      return {
        ...c,
        currentAccountTitle: pMap.get(c.currentAccountId)?.title || c.drawerName,
        bankAccountName: c.bankAccountId ? bMap.get(c.bankAccountId)?.name || null : null,
        daysToDue,
        dueSoonWarning:
          !["COLLECTED", "PAID", "CANCELLED", "RETURNED"].includes(c.status) && daysToDue <= 7,
      }
    })
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
}

export async function createCheckNote(input: Record<string, any>, actor: FinanceActor) {
  if (!input.instrumentNo || !input.instrumentType || !input.currentAccountId || !input.amount || !input.dueDate) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Çek/Senet no, tür, cari hesap, tutar ve vade tarihi zorunludur.", 400)
  }

  const companyId = input.companyId || actor.companyId
  const branchId = input.branchId || actor.branchId
  const amount = roundMoney(Number(input.amount))
  const currency = String(input.currency || "TRY").toUpperCase()
  const issueDateIso = new Date(input.issueDate || new Date()).toISOString()
  const dueDateIso = new Date(input.dueDate).toISOString()

  const rates = await fxProvider.listRates()
  const conv = convertCurrencyHistorical({ amount, fromCurrency: currency, toCurrency: "TRY", rates, asOfDate: issueDateIso })

  const isReceived = String(input.instrumentType).startsWith("RECEIVED")
  const isCheck = String(input.instrumentType).endsWith("CHECK")
  const portfoyAcc = isReceived ? (isCheck ? "101.01" : "121.01") : (isCheck ? "103.01" : "321.01")
  const partyAcc = isReceived ? "120.01" : "320.01"

  const je = await autoPostByAccountCodes(
    {
      companyId,
      branchId,
      entryType: "OTOMATIK",
      entryDate: issueDateIso,
      description: `Çek/Senet Portföy Girişi (${input.instrumentNo})`,
      sourceModule: "CHECK_NOTE",
      sourceRecordId: String(input.instrumentNo),
      idempotencyKey: `chk-create:${input.instrumentNo}`,
      currency,
      exchangeRate: conv.exchangeRate,
      lines: isReceived
        ? [
            { accountCode: portfoyAcc, debit: conv.baseAmount, credit: 0 },
            { accountCode: partyAcc, debit: 0, credit: conv.baseAmount, currentAccountId: input.currentAccountId },
          ]
        : [
            { accountCode: partyAcc, debit: conv.baseAmount, credit: 0, currentAccountId: input.currentAccountId },
            { accountCode: portfoyAcc, debit: 0, credit: conv.baseAmount },
          ],
    },
    actor
  )

  const created = await dbAny.finCheckNote.create({
    data: {
      instrumentNo: String(input.instrumentNo).trim().toUpperCase(),
      instrumentType: String(input.instrumentType).toUpperCase(),
      companyId,
      branchId,
      currentAccountId: input.currentAccountId,
      bankAccountId: input.bankAccountId || null,
      drawerName: String(input.drawerName || "Keşideci").trim(),
      beneficiaryName: String(input.beneficiaryName || "Sunum A.Ş.").trim(),
      bankName: input.bankName || null,
      bankBranch: input.bankBranch || null,
      iban: input.iban || null,
      amount,
      currency,
      exchangeRate: conv.exchangeRate,
      baseAmount: conv.baseAmount,
      issueDate: issueDateIso,
      dueDate: dueDateIso,
      status: "PORTFOLIO",
      journalEntryId: je?.id || null,
      historyJson: JSON.stringify([
        {
          from: null,
          to: "PORTFOLIO",
          at: new Date().toISOString(),
          actorName: actor.fullName,
          note: "Portföye alındı",
        },
      ]),
      notes: input.notes || null,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "CHECK_NOTE",
    entityId: created.id,
    action: "CREATE_CHECK_NOTE",
    after: created,
  })
  return created
}

export async function transitionCheckNoteStatus(params: {
  id: string
  nextStatus: CheckNoteStatus
  bankAccountId?: string | null
  endorsedToCurrentAccountId?: string | null
  note?: string
  actor: FinanceActor
}) {
  const rec = await dbAny.finCheckNote.findUnique({ where: { id: params.id } })
  if (!rec) throw new FinanceDomainError("NOT_FOUND", "Çek/Senet kaydı bulunamadı.", 404)

  const currentStatus = rec.status as CheckNoteStatus
  if (!canTransitionCheckNoteStatus(currentStatus, params.nextStatus)) {
    throw new FinanceDomainError(
      "INVALID_TRANSITION",
      `Geçersiz çek/senet durum geçişi: ${currentStatus} -> ${params.nextStatus}`,
      409
    )
  }

  const history: any[] = (() => {
    try {
      return JSON.parse(rec.historyJson || "[]")
    } catch {
      return []
    }
  })()
  history.push({
    from: currentStatus,
    to: params.nextStatus,
    at: new Date().toISOString(),
    actorName: params.actor.fullName,
    note: params.note || `Durum ${params.nextStatus} olarak güncellendi`,
  })

  const isReceived = String(rec.instrumentType).startsWith("RECEIVED")
  const isCheck = String(rec.instrumentType).endsWith("CHECK")
  const portfoyAcc = isReceived ? (isCheck ? "101.01" : "121.01") : (isCheck ? "103.01" : "321.01")
  const targetBankId = params.bankAccountId || rec.bankAccountId

  // Tahsil edildi veya Ödendi -> Banka hareketi ve muhasebe fişi oluştur
  if (params.nextStatus === "COLLECTED" || params.nextStatus === "PAID") {
    if (targetBankId) {
      await recordCashBankTransaction(
        {
          cashBankAccountId: targetBankId,
          txType: params.nextStatus === "COLLECTED" ? "HAVALE_IN" : "HAVALE_OUT",
          direction: params.nextStatus === "COLLECTED" ? "IN" : "OUT",
          amount: Number(rec.amount),
          description: `Çek/Senet ${params.nextStatus === "COLLECTED" ? "Tahsili" : "Ödemesi"} (${rec.instrumentNo})`,
          referenceNo: rec.instrumentNo,
          currentAccountId: rec.currentAccountId,
          counterGlAccountCode: portfoyAcc,
          idempotencyKey: `chk-settle:${rec.id}:${params.nextStatus}`,
        },
        params.actor
      )
    } else {
      await autoPostByAccountCodes(
        {
          companyId: rec.companyId,
          branchId: rec.branchId,
          entryType: params.nextStatus === "COLLECTED" ? "TAHSILAT" : "TEDIYE",
          entryDate: new Date().toISOString(),
          description: `Çek/Senet ${params.nextStatus === "COLLECTED" ? "Tahsili" : "Ödemesi"} (${rec.instrumentNo})`,
          sourceModule: "CHECK_NOTE_SETTLE",
          sourceRecordId: rec.id,
          idempotencyKey: `chk-settle-je:${rec.id}:${params.nextStatus}`,
          lines:
            params.nextStatus === "COLLECTED"
              ? [
                  { accountCode: "102.01", debit: Number(rec.baseAmount), credit: 0 },
                  { accountCode: portfoyAcc, debit: 0, credit: Number(rec.baseAmount) },
                ]
              : [
                  { accountCode: portfoyAcc, debit: Number(rec.baseAmount), credit: 0 },
                  { accountCode: "102.01", debit: 0, credit: Number(rec.baseAmount) },
                ],
        },
        params.actor
      )
    }
  } else if (params.nextStatus === "ENDORSED" && params.endorsedToCurrentAccountId) {
    await autoPostByAccountCodes(
      {
        companyId: rec.companyId,
        branchId: rec.branchId,
        entryType: "MAHSUP",
        entryDate: new Date().toISOString(),
        description: `Çek/Senet Cirosu (${rec.instrumentNo})`,
        sourceModule: "CHECK_NOTE_ENDORSE",
        sourceRecordId: rec.id,
        idempotencyKey: `chk-endorse:${rec.id}`,
        lines: [
          { accountCode: "320.01", debit: Number(rec.baseAmount), credit: 0, currentAccountId: params.endorsedToCurrentAccountId },
          { accountCode: portfoyAcc, debit: 0, credit: Number(rec.baseAmount) },
        ],
      },
      params.actor
    )
  } else if (params.nextStatus === "BOUNCED") {
    await autoPostByAccountCodes(
      {
        companyId: rec.companyId,
        branchId: rec.branchId,
        entryType: "MAHSUP",
        entryDate: new Date().toISOString(),
        description: `Karşılıksız Çek/Senet İadesi (${rec.instrumentNo})`,
        sourceModule: "CHECK_NOTE_BOUNCE",
        sourceRecordId: rec.id,
        idempotencyKey: `chk-bounce:${rec.id}`,
        lines: [
          { accountCode: "120.01", debit: Number(rec.baseAmount), credit: 0, currentAccountId: rec.currentAccountId },
          { accountCode: portfoyAcc, debit: 0, credit: Number(rec.baseAmount) },
        ],
      },
      params.actor
    )
  }

  const updated = await dbAny.finCheckNote.update({
    where: { id: rec.id },
    data: {
      status: params.nextStatus,
      bankAccountId: targetBankId || null,
      endorsedToCurrentAccountId: params.endorsedToCurrentAccountId || rec.endorsedToCurrentAccountId || null,
      historyJson: JSON.stringify(history),
    },
  })

  await recordFinanceAuditChain({
    actor: params.actor,
    entityType: "CHECK_NOTE",
    entityId: updated.id,
    action: `CHECK_NOTE_${params.nextStatus}`,
    before: { status: currentStatus },
    after: { status: params.nextStatus },
  })
  return updated
}

// ── 7. KREDİ, BORÇ VE TAKSİT YÖNETİMİ ────────────────────────────────────────

export async function listLoansWithInstallments(companyId?: string) {
  const [loans, installments] = await Promise.all([
    dbAny.finLoan.findMany().catch(() => []),
    dbAny.finLoanInstallment.findMany().catch(() => []),
  ])
  const instMap = new Map<string, any[]>()
  for (const inst of installments as any[]) {
    const arr = instMap.get(inst.loanId) || []
    arr.push(inst)
    instMap.set(inst.loanId, arr)
  }
  const nowMs = Date.now()

  return (loans as any[])
    .filter((l) => !companyId || l.companyId === companyId)
    .map((l) => {
      const rows = (instMap.get(l.id) || [])
        .map((r) => ({
          ...r,
          isOverdue: r.status !== "PAID" && r.status !== "EARLY_SETTLED" && new Date(r.dueDate).getTime() < nowMs,
        }))
        .sort((a, b) => Number(a.installmentNo) - Number(b.installmentNo))
      const remainingInterest = roundMoney(
        rows.filter((r) => r.status !== "PAID" && r.status !== "EARLY_SETTLED").reduce((s, r) => s + Number(r.interestAmount || 0), 0)
      )
      return {
        ...l,
        installments: rows,
        remainingInterestObligation: remainingInterest,
        paidInstallmentCount: rows.filter((r) => r.status === "PAID").length,
        overdueInstallmentCount: rows.filter((r) => r.isOverdue).length,
      }
    })
    .sort((a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime())
}

export async function createLoanWithSchedule(input: Record<string, any>, actor: FinanceActor) {
  const principal = roundMoney(Number(input.principalAmount || 0))
  const termMonths = Math.max(1, Math.round(Number(input.termMonths || 12)))
  const annualRate = Math.max(0, Number(input.annualInterestRatePct || 0))
  const taxPct = Math.max(0, Number(input.taxBsmvKkdfPct ?? 15))
  const commission = roundMoney(Math.max(0, Number(input.commissionAmount || 0)))
  const firstPaymentDate = input.firstPaymentDate || new Date(Date.now() + 30 * 86_400_000).toISOString()

  const schedule = generateLoanAmortizationSchedule({
    principalAmount: principal,
    annualInterestRatePct: annualRate,
    termMonths,
    firstPaymentDate,
    taxBsmvKkdfPct: taxPct,
    commissionAmount: commission,
  })

  const all: any[] = (await dbAny.finLoan.findMany().catch(() => [])) || []
  const loanNo = String(input.loanNo || `KRD-${new Date().getFullYear()}-${String(all.length + 101).padStart(4, "0")}`).toUpperCase()
  const companyId = input.companyId || actor.companyId
  const branchId = input.branchId || actor.branchId

  const loan = await dbAny.finLoan.create({
    data: {
      loanNo,
      loanType: String(input.loanType || "BANK_LOAN").toUpperCase(),
      companyId,
      branchId,
      lenderOrPartyName: String(input.lenderOrPartyName || "Kurumsal Banka").trim(),
      currentAccountId: input.currentAccountId || null,
      bankAccountId: input.bankAccountId || null,
      principalAmount: principal,
      currency: String(input.currency || "TRY").toUpperCase(),
      exchangeRate: Number(input.exchangeRate || 1),
      interestType: String(input.interestType || "FIXED").toUpperCase(),
      annualInterestRatePct: annualRate,
      commissionAmount: commission,
      taxBsmvKkdfPct: taxPct,
      termMonths,
      startDate: new Date(input.startDate || new Date()).toISOString(),
      firstPaymentDate: new Date(firstPaymentDate).toISOString(),
      remainingPrincipal: principal,
      totalInterestPlanned: schedule.totalInterest,
      status: "ACTIVE",
      notes: input.notes || null,
    },
  })

  const savedInstallments: any[] = []
  for (const row of schedule.rows) {
    const inst = await dbAny.finLoanInstallment.create({
      data: {
        loanId: loan.id,
        installmentNo: row.installmentNo,
        dueDate: row.dueDate,
        principalAmount: row.principalAmount,
        interestAmount: row.interestAmount,
        taxAndFeeAmount: row.taxAndFeeAmount,
        totalAmount: row.totalAmount,
        paidAmount: 0,
        remainingPrincipalAfter: row.remainingPrincipalAfter,
        status: "PENDING",
      },
    })
    savedInstallments.push(inst)
  }

  // Banka kredisinin hesaba giriş fişi (102 Bankalar Borç / 300 Banka Kredileri Alacak)
  if (loan.loanType === "BANK_LOAN" || loan.loanType === "COMMERCIAL_LOAN") {
    await autoPostByAccountCodes(
      {
        companyId,
        branchId,
        entryType: "OTOMATIK",
        entryDate: loan.startDate,
        description: `Kredi Kullanımı (${loanNo} — ${loan.lenderOrPartyName})`,
        sourceModule: "LOAN_CREATE",
        sourceRecordId: loan.id,
        idempotencyKey: `loan-open:${loan.id}`,
        lines: [
          { accountCode: "102.01", debit: principal, credit: 0 },
          { accountCode: "300.01", debit: 0, credit: principal },
        ],
      },
      actor
    )
  }

  await recordFinanceAuditChain({
    actor,
    entityType: "LOAN",
    entityId: loan.id,
    action: "CREATE_LOAN",
    after: { loanNo, principal, termMonths, annualRate },
  })

  return { loan, schedule, installments: savedInstallments }
}

export async function payLoanInstallment(params: {
  installmentId: string
  payAmount?: number
  bankAccountId?: string | null
  actor: FinanceActor
}) {
  const inst = await dbAny.finLoanInstallment.findUnique({ where: { id: params.installmentId } })
  if (!inst) throw new FinanceDomainError("NOT_FOUND", "Kredi taksiti bulunamadı.", 404)
  if (inst.status === "PAID" || inst.status === "EARLY_SETTLED") {
    throw new FinanceDomainError("CONFLICT", "Bu taksit zaten ödenmiş.", 409)
  }

  const loan = await dbAny.finLoan.findUnique({ where: { id: inst.loanId } })
  if (!loan) throw new FinanceDomainError("NOT_FOUND", "Bağlı kredi kaydı bulunamadı.", 404)

  const remainingDue = roundMoney(Number(inst.totalAmount) - Number(inst.paidAmount || 0))
  const paying = roundMoney(
    params.payAmount && params.payAmount > 0 ? Math.min(remainingDue, Number(params.payAmount)) : remainingDue
  )
  const newPaid = roundMoney(Number(inst.paidAmount || 0) + paying)
  const isFull = newPaid >= Number(inst.totalAmount) - 0.01
  const ratio = paying / Math.max(0.01, Number(inst.totalAmount))
  const paidPrincipalPart = roundMoney(Number(inst.principalAmount) * ratio)
  const paidInterestPart = roundMoney(paying - paidPrincipalPart)

  const isCustomerInstallment = loan.loanType === "CUSTOMER_INSTALLMENT"
  const je = await autoPostByAccountCodes(
    {
      companyId: loan.companyId,
      branchId: loan.branchId,
      entryType: isCustomerInstallment ? "TAHSILAT" : "TEDIYE",
      entryDate: new Date().toISOString(),
      description: `${loan.loanNo} #${inst.installmentNo} Taksit ${isCustomerInstallment ? "Tahsili" : "Ödemesi"}`,
      sourceModule: "LOAN_INSTALLMENT",
      sourceRecordId: inst.id,
      idempotencyKey: `loan-inst-pay:${inst.id}:${newPaid}`,
      lines: isCustomerInstallment
        ? [
            { accountCode: "102.01", debit: paying, credit: 0 },
            { accountCode: "120.01", debit: 0, credit: paidPrincipalPart },
            ...(paidInterestPart > 0 ? [{ accountCode: "642.01", debit: 0, credit: paidInterestPart }] : []),
          ]
        : [
            { accountCode: "300.01", debit: paidPrincipalPart, credit: 0 },
            ...(paidInterestPart > 0 ? [{ accountCode: "780.01", debit: paidInterestPart, credit: 0 }] : []),
            { accountCode: "102.01", debit: 0, credit: paying },
          ],
    },
    params.actor
  )

  const bankId = params.bankAccountId || loan.bankAccountId
  let bankTxId: string | null = null
  if (bankId) {
    const tx = await recordCashBankTransaction(
      {
        cashBankAccountId: bankId,
        txType: isCustomerInstallment ? "HAVALE_IN" : "HAVALE_OUT",
        direction: isCustomerInstallment ? "IN" : "OUT",
        amount: paying,
        description: `${loan.loanNo} #${inst.installmentNo} Taksit`,
        referenceNo: `${loan.loanNo}-T${inst.installmentNo}`,
        skipJournal: true,
      },
      params.actor
    )
    bankTxId = tx.transaction.id
  }

  const updatedInst = await dbAny.finLoanInstallment.update({
    where: { id: inst.id },
    data: {
      paidAmount: newPaid,
      status: isFull ? "PAID" : "PARTIAL",
      paidAt: new Date().toISOString(),
      bankTransactionId: bankTxId,
      journalEntryId: je?.id || null,
    },
  })

  const newRemainingPrincipal = roundMoney(Math.max(0, Number(loan.remainingPrincipal) - paidPrincipalPart))
  const updatedLoan = await dbAny.finLoan.update({
    where: { id: loan.id },
    data: {
      remainingPrincipal: newRemainingPrincipal,
      status: newRemainingPrincipal <= 0.01 ? "PAID_OFF" : loan.status,
    },
  })

  return { installment: updatedInst, loan: updatedLoan, journalEntry: je }
}

export async function previewOrExecuteLoanEarlyPayoff(params: {
  loanId: string
  daysSinceLastInstallment?: number
  earlyClosureFeePct?: number
  execute?: boolean
  actor: FinanceActor
}) {
  const loans = await listLoansWithInstallments()
  const loan = loans.find((l) => l.id === params.loanId)
  if (!loan) throw new FinanceDomainError("NOT_FOUND", "Kredi bulunamadı.", 404)

  const calc = calculateLoanEarlyPayoff({
    remainingPrincipal: Number(loan.remainingPrincipal),
    annualInterestRatePct: Number(loan.annualInterestRatePct),
    taxBsmvKkdfPct: Number(loan.taxBsmvKkdfPct || 0),
    daysSinceLastInstallment: Number(params.daysSinceLastInstallment ?? 15),
    earlyClosureFeePct: Number(params.earlyClosureFeePct ?? 1),
    remainingPlannedInterest: Number(loan.remainingInterestObligation || 0),
  })

  if (!params.execute) {
    return { preview: calc, executed: false }
  }

  const financeCost = roundMoney(calc.accruedInterest + calc.accruedTax + calc.earlyClosurePenalty)
  const je = await autoPostByAccountCodes(
    {
      companyId: loan.companyId,
      branchId: loan.branchId,
      entryType: "TEDIYE",
      entryDate: new Date().toISOString(),
      description: `Erken Kredi Kapaması (${loan.loanNo})`,
      sourceModule: "LOAN_EARLY_PAYOFF",
      sourceRecordId: loan.id,
      idempotencyKey: `loan-early-close:${loan.id}`,
      lines: [
        { accountCode: "300.01", debit: calc.remainingPrincipal, credit: 0 },
        ...(financeCost > 0 ? [{ accountCode: "780.01", debit: financeCost, credit: 0 }] : []),
        { accountCode: "102.01", debit: 0, credit: calc.totalPayoffAmount },
      ],
    },
    params.actor
  )

  for (const inst of loan.installments || []) {
    if (inst.status !== "PAID") {
      await dbAny.finLoanInstallment.update({
        where: { id: inst.id },
        data: { status: "EARLY_SETTLED", paidAt: new Date().toISOString() },
      })
    }
  }

  await dbAny.finLoan.update({
    where: { id: loan.id },
    data: { remainingPrincipal: 0, status: "EARLY_CLOSED" },
  })

  return { preview: calc, executed: true, journalEntry: je }
}

// ── 8. ÇOKLU DÖVİZ, TCMB SAĞLAYICI & DÖNEM SONU KUR DEĞERLEMESİ ──────────────

export async function listExchangeRatesWithProviders() {
  const rates = await fxProvider.listRates()
  return {
    providerInfo: {
      activeMode: process.env.TCMB_LIVE_ENABLED === "true" ? "TCMB_LIVE" : "DEMO_TCMB_SIMULATOR",
      displayName:
        process.env.TCMB_LIVE_ENABLED === "true"
          ? "TCMB Günlük Resmi Kur Servisi"
          : "TCMB Kur Adaptörü (Demo Simülasyon + Yerel Tarihli Kur Tablosu)",
    },
    rates,
  }
}

export async function upsertManualFxRate(
  input: { baseCurrency: string; quoteCurrency?: string; rate: number; effectiveDate?: string; notes?: string },
  actor: FinanceActor
) {
  const base = String(input.baseCurrency || "").trim().toUpperCase()
  const quote = String(input.quoteCurrency || "TRY").trim().toUpperCase()
  const rate = Number(input.rate)
  if (!base || !Number.isFinite(rate) || rate <= 0) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Geçerli para birimi ve pozitif kur değeri giriniz.", 400)
  }

  const created = await dbAny.exchangeRate.create({
    data: {
      baseCurrency: base,
      quoteCurrency: quote,
      rate,
      effectiveDate: new Date(input.effectiveDate || new Date()).toISOString(),
      providerName: "manual_table",
      sourceType: "manual",
      notes: input.notes || `Manuel kur girişi (${actor.fullName})`,
      isActive: true,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "EXCHANGE_RATE",
    entityId: created.id,
    action: "UPSERT_FX_RATE",
    after: { baseCurrency: base, quoteCurrency: quote, rate },
  })
  return created
}

export async function syncTcmbDemoRates(actor: FinanceActor) {
  const todayIso = new Date().toISOString()
  const demoFeeds = [
    { baseCurrency: "USD", rate: 35.12 },
    { baseCurrency: "EUR", rate: 37.98 },
    { baseCurrency: "GBP", rate: 44.75 },
    { baseCurrency: "CHF", rate: 39.85 },
  ]
  const inserted: any[] = []
  for (const f of demoFeeds) {
    const rec = await dbAny.exchangeRate.create({
      data: {
        baseCurrency: f.baseCurrency,
        quoteCurrency: "TRY",
        rate: f.rate,
        effectiveDate: todayIso,
        providerName: "demo_tcmb_simulator",
        sourceType: "demo_tcmb",
        notes: "TCMB Demo Sağlayıcı Güncellemesi (Simülasyon)",
        isActive: true,
      },
    })
    inserted.push(rec)
  }
  await recordFinanceAuditChain({
    actor,
    entityType: "EXCHANGE_RATE",
    entityId: `tcmb-demo-${todayIso.slice(0, 10)}`,
    action: "SYNC_TCMB_DEMO_RATES",
    after: { providerMode: "DEMO_TCMB_SIMULATOR", count: inserted.length },
  })
  return { providerMode: "DEMO_TCMB_SIMULATOR", rates: inserted }
}

export async function runPeriodEndFxRevaluation(params: {
  companyId?: string
  valuationDate?: string
  postJournal?: boolean
  actor: FinanceActor
}) {
  const companyId = params.companyId || params.actor.companyId
  const valuationDate = params.valuationDate || new Date().toISOString()

  const [rates, invoices, bankAccounts] = await Promise.all([
    fxProvider.listRates(),
    dbAny.finInvoice.findMany().catch(() => []),
    dbAny.finCashBankAccount.findMany().catch(() => []),
  ])

  const positions: Array<{
    id: string
    label: string
    positionSide: "RECEIVABLE" | "PAYABLE" | "CASH_BANK"
    currency: string
    foreignAmount: number
    historicalRate: number
  }> = []

  for (const inv of invoices as any[]) {
    if (inv.companyId !== companyId) continue
    if (inv.currency === "TRY" || ["PAID", "CANCELLED"].includes(inv.status)) continue
    const rem = Number(inv.remainingAmount || 0)
    if (rem <= 0) continue
    positions.push({
      id: inv.id,
      label: `Fatura ${inv.invoiceNo}`,
      positionSide: inv.invoiceType === "PURCHASE" || inv.invoiceType === "SALES_RETURN" ? "PAYABLE" : "RECEIVABLE",
      currency: inv.currency,
      foreignAmount: rem,
      historicalRate: Number(inv.exchangeRate || 1),
    })
  }

  for (const acc of bankAccounts as any[]) {
    if (acc.companyId !== companyId || acc.currency === "TRY") continue
    const bal = Number(acc.currentBalance || 0)
    if (bal === 0) continue
    const hist = convertCurrencyHistorical({
      amount: 1,
      fromCurrency: acc.currency,
      toCurrency: "TRY",
      rates,
      asOfDate: acc.createdAt || valuationDate,
    })
    positions.push({
      id: acc.id,
      label: `Hesap ${acc.name}`,
      positionSide: "CASH_BANK",
      currency: acc.currency,
      foreignAmount: bal,
      historicalRate: hist.exchangeRate,
    })
  }

  const report = computePeriodEndFxRevaluation({ valuationDate, positions, rates, baseCurrency: "TRY" })

  let journalEntry: any = null
  if (params.postJournal && Math.abs(report.netUnrealizedFxImpact) > 0.01) {
    const net = report.netUnrealizedFxImpact
    journalEntry = await autoPostByAccountCodes(
      {
        companyId,
        branchId: params.actor.branchId,
        entryType: "KUR_FARKI",
        entryDate: valuationDate,
        description: `Dönem Sonu Kur Değerlemesi (${valuationDate.slice(0, 10)})`,
        sourceModule: "FX_REVALUATION",
        sourceRecordId: valuationDate.slice(0, 10),
        idempotencyKey: `fx-reval:${companyId}:${valuationDate.slice(0, 10)}`,
        lines:
          net > 0
            ? [
                { accountCode: "120.01", debit: net, credit: 0 },
                { accountCode: "646.01", debit: 0, credit: net },
              ]
            : [
                { accountCode: "656.01", debit: Math.abs(net), credit: 0 },
                { accountCode: "120.01", debit: 0, credit: Math.abs(net) },
              ],
      },
      params.actor
    )
  }

  return { report, journalEntry }
}
