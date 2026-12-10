/**
 * Sunum ERP — Genel Muhasebe Sunucu Servisi
 *
 * Kapsam:
 * - Çoklu şirket & konsolidasyon yönetimi
 * - Hiyerarşik esnek hesap planı (TDHP uyumlu)
 * - Muhasebe dönemleri (OPEN / CLOSED / LOCKED) + dönem kapanışı & açılış bakiyesi devri
 * - Çift taraflı muhasebe fişleri (Mahsup, Tahsilat, Tediye, Açılış, Kapanış, Otomatik, Tahakkuk, Gelecek Dönem, Ters Kayıt)
 * - İdempotency korumalı otomatik fiş oluşturma
 * - Tekrarlayan fiş motoru
 * - Mizan, Bilanço, Gelir Tablosu, Nakit Akış Tablosu, Hesap Hareketleri (Muavin)
 */

import { prisma } from "@/lib/db"
import { roundMoney } from "@/lib/calculator/engine/money"
import {
  assertFiscalPeriodOpen,
  buildReversalLines,
  computeAccountLedger,
  computeBalanceSheet,
  computeCashFlowStatement,
  computeIncomeStatement,
  computeTrialBalance,
  validateJournalEntryLines,
  type JournalLineInput,
} from "../engines/accountingEngine"
import { FinanceDomainError, type JournalEntryType } from "../types"
import {
  createFinanceApprovalRequest,
  recordFinanceAuditChain,
  type FinanceActor,
} from "./financeAuthAndAudit"

const dbAny = prisma as any

// ── ŞİRKETLER ────────────────────────────────────────────────────────────────

export async function listCompanies() {
  const rows: any[] = (await dbAny.finCompany.findMany().catch(() => [])) || []
  return rows.sort((a, b) => Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)))
}

export async function upsertCompany(input: Record<string, any>, actor: FinanceActor) {
  if (!input.code || !input.name) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Şirket kodu ve adı zorunludur.", 400)
  }
  const existing = input.id
    ? await dbAny.finCompany.findUnique({ where: { id: input.id } }).catch(() => null)
    : null

  const payload = {
    code: String(input.code).trim().toUpperCase(),
    name: String(input.name).trim(),
    legalName: String(input.legalName || input.name).trim(),
    taxNumber: input.taxNumber ? String(input.taxNumber).trim() : null,
    taxOffice: input.taxOffice ? String(input.taxOffice).trim() : null,
    baseCurrency: String(input.baseCurrency || "TRY").toUpperCase(),
    consolidationGroup: input.consolidationGroup ? String(input.consolidationGroup).trim() : "SUNUM_GRUP",
    branchIdsJson: JSON.stringify(Array.isArray(input.branchIds) ? input.branchIds : [actor.branchId]),
    isDefault: Boolean(input.isDefault),
    isActive: input.isActive !== false,
  }

  const saved = existing
    ? await dbAny.finCompany.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finCompany.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "COMPANY",
    entityId: saved.id,
    action: existing ? "UPDATE_COMPANY" : "CREATE_COMPANY",
    before: existing,
    after: saved,
  })
  return saved
}

// ── HESAP PLANI ──────────────────────────────────────────────────────────────

export async function listChartOfAccounts(filters?: {
  companyId?: string
  accountType?: string
  includeInactive?: boolean
  search?: string
}) {
  const all: any[] = (await dbAny.finAccount.findMany().catch(() => [])) || []
  const q = (filters?.search || "").trim().toLowerCase()
  return all
    .filter((a) => {
      if (filters?.companyId && a.companyId !== filters.companyId) return false
      if (filters?.accountType && a.accountType !== filters.accountType) return false
      if (!filters?.includeInactive && a.isActive === false) return false
      if (q && !String(a.code).toLowerCase().includes(q) && !String(a.name).toLowerCase().includes(q)) {
        return false
      }
      return true
    })
    .sort((a, b) => String(a.code).localeCompare(String(b.code)))
}

export async function upsertAccount(input: Record<string, any>, actor: FinanceActor) {
  const companyId = input.companyId || actor.companyId
  const code = String(input.code || "").trim()
  const name = String(input.name || "").trim()

  if (!code || !name || !input.accountType) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Hesap kodu, adı ve hesap türü zorunludur.", 400)
  }

  const existing = input.id
    ? await dbAny.finAccount.findUnique({ where: { id: input.id } }).catch(() => null)
    : null

  if (!existing) {
    const dup = (await listChartOfAccounts({ companyId, includeInactive: true })).find(
      (a) => a.code === code
    )
    if (dup) {
      throw new FinanceDomainError("DUPLICATE_ACCOUNT", `${code} hesap kodu bu şirkette zaten tanımlı.`, 409)
    }
  }

  let level = Number(input.level || 1)
  if (!input.level) {
    const segs = code.split(".")
    level = segs.length > 1 ? segs.length + 1 : code.length <= 1 ? 1 : code.length === 2 ? 2 : 3
  }

  const normalBalance =
    input.normalBalance ||
    (["LIABILITY", "EQUITY", "REVENUE"].includes(String(input.accountType)) ? "CREDIT" : "DEBIT")

  const payload = {
    companyId,
    code,
    name,
    parentId: input.parentId || null,
    level,
    accountType: String(input.accountType).toUpperCase(),
    accountGroup: String(input.accountGroup || `${code.slice(0, 2)} Grubu`).trim(),
    normalBalance,
    currency: String(input.currency || "TRY").toUpperCase(),
    isControlAccount: Boolean(input.isControlAccount),
    allowPosting: input.allowPosting !== false,
    isIntercompany: Boolean(input.isIntercompany),
    openingBalance: roundMoney(Number(input.openingBalance || 0)),
    isActive: input.isActive !== false,
    description: input.description ? String(input.description).trim() : null,
  }

  const saved = existing
    ? await dbAny.finAccount.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finAccount.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "ACCOUNT",
    entityId: saved.id,
    action: existing ? "UPDATE_ACCOUNT" : "CREATE_ACCOUNT",
    before: existing,
    after: saved,
  })
  return saved
}

export async function findAccountByCode(companyId: string, code: string) {
  const accounts = await listChartOfAccounts({ companyId, includeInactive: true })
  return (
    accounts.find((a) => a.code === code) ||
    accounts.find((a) => a.code.startsWith(code) && a.allowPosting !== false) ||
    null
  )
}

// ── MUHASEBE DÖNEMLERİ & DÖNEM KAPANIŞI ──────────────────────────────────────

export async function listFiscalPeriods(companyId?: string) {
  const all: any[] = (await dbAny.finFiscalPeriod.findMany().catch(() => [])) || []
  return all
    .filter((p) => !companyId || p.companyId === companyId)
    .sort((a, b) => Number(b.fiscalYear) - Number(a.fiscalYear) || Number(b.month) - Number(a.month))
}

export async function createFiscalPeriod(input: Record<string, any>, actor: FinanceActor) {
  const companyId = input.companyId || actor.companyId
  const fiscalYear = Number(input.fiscalYear)
  const month = Number(input.month)
  if (!fiscalYear || month < 1 || month > 12) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Geçerli mali yıl ve ay (1-12) giriniz.", 400)
  }

  const code = `${fiscalYear}-${String(month).padStart(2, "0")}`
  const existing = (await listFiscalPeriods(companyId)).find((p) => p.code === code)
  if (existing) {
    throw new FinanceDomainError("DUPLICATE_PERIOD", `${code} dönemi zaten tanımlı.`, 409)
  }

  const startDate = new Date(Date.UTC(fiscalYear, month - 1, 1, 0, 0, 0))
  const endDate = new Date(Date.UTC(fiscalYear, month, 0, 23, 59, 59, 999))
  const monthLabel = startDate.toLocaleString("tr-TR", { month: "long", year: "numeric" })

  const created = await dbAny.finFiscalPeriod.create({
    data: {
      companyId,
      code,
      name: input.name || `${monthLabel.charAt(0).toUpperCase()}${monthLabel.slice(1)} Dönemi`,
      fiscalYear,
      month,
      startDate: startDate.toISOString(),
      endDate: endDate.toISOString(),
      status: "OPEN",
      notes: input.notes || null,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "FISCAL_PERIOD",
    entityId: created.id,
    action: "CREATE_PERIOD",
    after: created,
  })
  return created
}

export async function transitionFiscalPeriod(params: {
  periodId: string
  nextStatus: "OPEN" | "CLOSED" | "LOCKED"
  generateClosingEntry?: boolean
  carryForwardOpening?: boolean
  actor: FinanceActor
}) {
  if (!params.actor.canApprove) {
    throw new FinanceDomainError("FORBIDDEN", "Muhasebe dönemi açma/kapatma yetkiniz yok.", 403)
  }
  const period = await dbAny.finFiscalPeriod.findUnique({ where: { id: params.periodId } })
  if (!period) throw new FinanceDomainError("NOT_FOUND", "Muhasebe dönemi bulunamadı.", 404)

  if (period.status === "LOCKED" && !params.actor.isAdmin) {
    throw new FinanceDomainError("PERIOD_LOCKED", "Kilitli dönemi yalnızca Super Admin yeniden açabilir.", 403)
  }

  let closingEntryId = period.closingEntryId ?? null

  // Dönem sonu kapanış fişi (6xx / 7xx gelir-gider hesaplarını 590 Dönem Net Kârı/Zararına kapat)
  if (params.nextStatus === "CLOSED" && params.generateClosingEntry && !closingEntryId) {
    const tb = await getTrialBalance({
      companyId: period.companyId,
      startDate: period.startDate,
      endDate: period.endDate,
    })
    const closingLines: JournalLineInput[] = []
    let netProfit = 0

    for (const row of tb.rows) {
      if (row.accountType === "REVENUE" && row.creditBalance > 0) {
        closingLines.push({
          accountId: row.accountId,
          accountCode: row.code,
          accountName: row.name,
          description: `${period.code} Dönem sonu gelir kapanışı`,
          debit: row.creditBalance,
          credit: 0,
        })
        netProfit = roundMoney(netProfit + row.creditBalance)
      } else if (row.accountType === "EXPENSE" && row.debitBalance > 0) {
        closingLines.push({
          accountId: row.accountId,
          accountCode: row.code,
          accountName: row.name,
          description: `${period.code} Dönem sonu gider kapanışı`,
          debit: 0,
          credit: row.debitBalance,
        })
        netProfit = roundMoney(netProfit - row.debitBalance)
      }
    }

    if (closingLines.length > 0 && Math.abs(netProfit) > 0) {
      const acc590 = await findAccountByCode(period.companyId, "590")
      if (acc590) {
        closingLines.push({
          accountId: acc590.id,
          accountCode: acc590.code,
          accountName: acc590.name,
          description: `${period.code} Dönem net kâr/zarar aktarım kaydı`,
          debit: netProfit < 0 ? Math.abs(netProfit) : 0,
          credit: netProfit > 0 ? netProfit : 0,
        })
        const closingEntry = await createJournalEntry(
          {
            companyId: period.companyId,
            branchId: params.actor.branchId,
            entryType: "KAPANIS",
            entryDate: period.endDate,
            description: `${period.code} Dönem Sonu Gelir-Gider Kapanış Fişi`,
            lines: closingLines,
            autoPost: true,
            idempotencyKey: `period-close:${period.id}`,
          },
          params.actor
        )
        closingEntryId = closingEntry.id
      }
    }
  }

  const updated = await dbAny.finFiscalPeriod.update({
    where: { id: period.id },
    data: {
      status: params.nextStatus,
      closingEntryId,
      openingCarryForward: params.carryForwardOpening ? true : period.openingCarryForward,
      closedBy: params.nextStatus === "OPEN" ? null : params.actor.userId,
      closedAt: params.nextStatus === "OPEN" ? null : new Date().toISOString(),
    },
  })

  await recordFinanceAuditChain({
    actor: params.actor,
    entityType: "FISCAL_PERIOD",
    entityId: updated.id,
    action: `PERIOD_${params.nextStatus}`,
    before: { status: period.status },
    after: { status: updated.status, closingEntryId },
  })

  return updated
}

// ── MUHASEBE FİŞLERİ (ÇİFT TARAFLI + İDEMPOTENCY + TERS KAYIT) ───────────────

export async function listJournalEntries(filters?: {
  companyId?: string
  branchId?: string
  status?: string
  entryType?: string
  startDate?: string
  endDate?: string
  search?: string
}) {
  const [entries, allLines] = await Promise.all([
    dbAny.finJournalEntry.findMany().catch(() => []),
    dbAny.finJournalLine.findMany().catch(() => []),
  ])

  const linesByEntry = new Map<string, any[]>()
  for (const l of allLines as any[]) {
    const arr = linesByEntry.get(l.entryId) || []
    arr.push(l)
    linesByEntry.set(l.entryId, arr)
  }

  const startMs = filters?.startDate ? new Date(filters.startDate).getTime() : null
  const endMs = filters?.endDate ? new Date(filters.endDate).getTime() : null
  const q = (filters?.search || "").trim().toLowerCase()

  return (entries as any[])
    .filter((e) => {
      if (filters?.companyId && e.companyId !== filters.companyId) return false
      if (filters?.branchId && e.branchId !== filters.branchId) return false
      if (filters?.status && e.status !== filters.status) return false
      if (filters?.entryType && e.entryType !== filters.entryType) return false
      const ms = new Date(e.entryDate).getTime()
      if (startMs !== null && ms < startMs) return false
      if (endMs !== null && ms > endMs) return false
      if (
        q &&
        !String(e.entryNo).toLowerCase().includes(q) &&
        !String(e.description).toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    .map((e) => ({
      ...e,
      lines: (linesByEntry.get(e.id) || []).sort((a, b) => Number(a.lineNo) - Number(b.lineNo)),
    }))
    .sort((a, b) => new Date(b.entryDate).getTime() - new Date(a.entryDate).getTime())
}

export async function createJournalEntry(
  input: {
    companyId?: string
    branchId?: string
    entryType?: JournalEntryType
    entryDate: string | Date
    description: string
    currency?: string
    exchangeRate?: number
    sourceModule?: string | null
    sourceRecordId?: string | null
    idempotencyKey?: string | null
    isRecurring?: boolean
    recurrenceRule?: string | null
    nextRunDate?: string | null
    autoPost?: boolean
    bypassApprovalThreshold?: boolean
    lines: JournalLineInput[]
  },
  actor: FinanceActor
) {
  const companyId = input.companyId || actor.companyId
  const branchId = input.branchId || actor.branchId

  // İdempotency kontrolü — aynı olay ikinci kez muhasebeleşmez!
  if (input.idempotencyKey) {
    const existingAll: any[] = (await dbAny.finJournalEntry.findMany().catch(() => [])) || []
    const dup = existingAll.find((e) => e.idempotencyKey === input.idempotencyKey)
    if (dup) {
      const dupLines = await dbAny.finJournalLine.findMany({ where: { entryId: dup.id } }).catch(() => [])
      return { ...dup, lines: dupLines, deduplicated: true }
    }
  }

  // Dönem kilidi kontrolü
  const periods = await listFiscalPeriods(companyId)
  const matchedPeriod = assertFiscalPeriodOpen(input.entryDate, companyId, periods)

  // Hesap planı ve borç=alacak dengesi kontrolü
  const accounts = await listChartOfAccounts({ companyId, includeInactive: true })
  const accMap = new Map(accounts.map((a) => [a.id, a]))

  const normalizedLines: JournalLineInput[] = input.lines.map((l) => {
    const acc = accMap.get(l.accountId) || accounts.find((a) => a.code === l.accountCode)
    return {
      ...l,
      accountId: acc?.id || l.accountId,
      accountCode: acc?.code || l.accountCode || "",
      accountName: acc?.name || l.accountName || "",
      debit: roundMoney(Number(l.debit || 0)),
      credit: roundMoney(Number(l.credit || 0)),
      currency: l.currency || input.currency || "TRY",
      exchangeRate: Number(l.exchangeRate || input.exchangeRate || 1),
    }
  })

  const validation = validateJournalEntryLines(normalizedLines, accMap)
  if (!validation.valid) {
    throw new FinanceDomainError(
      "UNBALANCED_OR_INVALID_JOURNAL",
      validation.errors.join(" "),
      400,
      { errors: validation.errors, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit }
    )
  }

  const allEntries: any[] = (await dbAny.finJournalEntry.findMany().catch(() => [])) || []
  const year = new Date(input.entryDate).getFullYear()
  const entryNo = `FIS-${year}-${String(allEntries.length + 1001).padStart(5, "0")}`

  const needsApproval =
    !input.bypassApprovalThreshold &&
    !input.sourceModule &&
    validation.totalDebit >= 75000 &&
    !actor.isAdmin

  const status = needsApproval
    ? "PENDING_APPROVAL"
    : input.autoPost
      ? "POSTED"
      : "DRAFT"

  const nowIso = new Date().toISOString()

  const created = await dbAny.finJournalEntry.create({
    data: {
      entryNo,
      companyId,
      branchId,
      fiscalPeriodId: matchedPeriod?.id || null,
      entryType: input.entryType || "MAHSUP",
      entryDate: new Date(input.entryDate).toISOString(),
      description: String(input.description || "Muhasebe Fişi").trim(),
      sourceModule: input.sourceModule || null,
      sourceRecordId: input.sourceRecordId || null,
      idempotencyKey: input.idempotencyKey || null,
      currency: (input.currency || "TRY").toUpperCase(),
      exchangeRate: Number(input.exchangeRate || 1),
      totalDebit: validation.totalDebit,
      totalCredit: validation.totalCredit,
      status,
      isRecurring: Boolean(input.isRecurring),
      recurrenceRule: input.recurrenceRule || null,
      nextRunDate: input.nextRunDate || null,
      createdBy: actor.userId,
      approvedBy: status === "POSTED" ? actor.userId : null,
      approvedAt: status === "POSTED" ? nowIso : null,
      postedBy: status === "POSTED" ? actor.userId : null,
      postedAt: status === "POSTED" ? nowIso : null,
    },
  })

  const savedLines: any[] = []
  for (let i = 0; i < normalizedLines.length; i++) {
    const l = normalizedLines[i]
    const lineRow = await dbAny.finJournalLine.create({
      data: {
        entryId: created.id,
        lineNo: i + 1,
        accountId: l.accountId,
        accountCode: l.accountCode || "",
        accountName: l.accountName || "",
        description: l.description || created.description,
        debit: l.debit,
        credit: l.credit,
        currency: l.currency || "TRY",
        foreignDebit: roundMoney(Number(l.foreignDebit || (l.exchangeRate && l.exchangeRate > 1 ? l.debit / l.exchangeRate : l.debit))),
        foreignCredit: roundMoney(Number(l.foreignCredit || (l.exchangeRate && l.exchangeRate > 1 ? l.credit / l.exchangeRate : l.credit))),
        exchangeRate: l.exchangeRate || 1,
        currentAccountId: l.currentAccountId || null,
        costCenterId: l.costCenterId || null,
        department: l.department || null,
        projectId: l.projectId || null,
        branchId: l.branchId || branchId,
        vehicleId: l.vehicleId || null,
      },
    })
    savedLines.push(lineRow)
  }

  if (needsApproval) {
    await createFinanceApprovalRequest({
      entityType: "JOURNAL",
      entityId: created.id,
      entityRefNo: entryNo,
      amount: validation.totalDebit,
      currency: created.currency,
      actor,
      reason: created.description,
    })
  }

  const auditRec = await recordFinanceAuditChain({
    actor,
    entityType: "JOURNAL_ENTRY",
    entityId: created.id,
    action: status === "POSTED" ? "CREATE_AND_POST_JOURNAL" : "CREATE_JOURNAL",
    after: { entryNo, status, totalDebit: validation.totalDebit, totalCredit: validation.totalCredit },
  })

  if (auditRec) {
    await dbAny.finJournalEntry
      .update({
        where: { id: created.id },
        data: { hashPrev: auditRec.prevHash, hashCurr: auditRec.currHash },
      })
      .catch(() => null)
  }

  return { ...created, lines: savedLines }
}

export async function postJournalEntry(entryId: string, actor: FinanceActor) {
  if (!actor.canApprove) {
    throw new FinanceDomainError("FORBIDDEN", "Muhasebe fişi onaylama / deftere aktarma yetkiniz yok.", 403)
  }
  const entry = await dbAny.finJournalEntry.findUnique({ where: { id: entryId }, include: { lines: true } })
  if (!entry) throw new FinanceDomainError("NOT_FOUND", "Muhasebe fişi bulunamadı.", 404)
  if (entry.status === "POSTED") return entry
  if (entry.status === "REVERSED") {
    throw new FinanceDomainError("CONFLICT", "Ters kaydı alınmış fiş yeniden deftere aktarılamaz.", 409)
  }

  const periods = await listFiscalPeriods(entry.companyId)
  assertFiscalPeriodOpen(entry.entryDate, entry.companyId, periods)

  const accounts = await listChartOfAccounts({ companyId: entry.companyId, includeInactive: true })
  const validation = validateJournalEntryLines(entry.lines || [], new Map(accounts.map((a) => [a.id, a])))
  if (!validation.valid) {
    throw new FinanceDomainError("UNBALANCED_JOURNAL", validation.errors.join(" "), 400)
  }

  const nowIso = new Date().toISOString()
  const updated = await dbAny.finJournalEntry.update({
    where: { id: entry.id },
    data: {
      status: "POSTED",
      approvedBy: actor.userId,
      approvedAt: nowIso,
      postedBy: actor.userId,
      postedAt: nowIso,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "JOURNAL_ENTRY",
    entityId: updated.id,
    action: "POST_JOURNAL",
    before: { status: entry.status },
    after: { status: "POSTED", totalDebit: entry.totalDebit },
  })

  return { ...updated, lines: entry.lines }
}

/**
 * Muhasebeleşmiş fişi silmez; ters kayıt (reversal) fişi oluşturur ve orijinali REVERSED işaretler.
 */
export async function reverseJournalEntry(params: {
  entryId: string
  reversalDate?: string | Date
  reason?: string
  actor: FinanceActor
}) {
  if (!params.actor.canApprove) {
    throw new FinanceDomainError("FORBIDDEN", "Ters kayıt oluşturma yetkiniz yok.", 403)
  }
  const entry = await dbAny.finJournalEntry.findUnique({
    where: { id: params.entryId },
    include: { lines: true },
  })
  if (!entry) throw new FinanceDomainError("NOT_FOUND", "Muhasebe fişi bulunamadı.", 404)

  const reversalLines = buildReversalLines(entry)
  const reversalDate = params.reversalDate || new Date().toISOString()

  const reversal = await createJournalEntry(
    {
      companyId: entry.companyId,
      branchId: entry.branchId,
      entryType: "TERS_KAYIT",
      entryDate: reversalDate,
      description: `Ters Kayıt — ${entry.entryNo}${params.reason ? ` (${params.reason})` : ""}`,
      currency: entry.currency,
      exchangeRate: entry.exchangeRate,
      sourceModule: "JOURNAL_REVERSAL",
      sourceRecordId: entry.id,
      idempotencyKey: `reversal:${entry.id}`,
      autoPost: true,
      bypassApprovalThreshold: true,
      lines: reversalLines,
    },
    params.actor
  )

  await dbAny.finJournalEntry.update({
    where: { id: entry.id },
    data: { status: "REVERSED", reversingEntryId: reversal.id },
  })

  await dbAny.finJournalEntry.update({
    where: { id: reversal.id },
    data: { reversedEntryId: entry.id },
  })

  await recordFinanceAuditChain({
    actor: params.actor,
    entityType: "JOURNAL_ENTRY",
    entityId: entry.id,
    action: "REVERSE_JOURNAL",
    before: { status: entry.status },
    after: { status: "REVERSED", reversingEntryId: reversal.id },
  })

  return { originalEntryId: entry.id, reversalEntry: reversal }
}

/**
 * Kod bazlı otomatik muhasebe fişi üreteci (faturalar, tahsilatlar, çekler, krediler, amortisman, kur farkı).
 */
export async function autoPostByAccountCodes(
  params: {
    companyId: string
    branchId: string
    entryType: JournalEntryType
    entryDate: string | Date
    description: string
    sourceModule: string
    sourceRecordId: string
    idempotencyKey: string
    currency?: string
    exchangeRate?: number
    lines: Array<{
      accountCode: string
      debit: number
      credit: number
      description?: string
      currentAccountId?: string | null
      costCenterId?: string | null
      projectId?: string | null
      department?: string | null
      vehicleId?: string | null
    }>
  },
  actor: FinanceActor
) {
  const accounts = await listChartOfAccounts({ companyId: params.companyId, includeInactive: true })
  const resolvedLines: JournalLineInput[] = []

  for (const l of params.lines) {
    if (Number(l.debit || 0) <= 0 && Number(l.credit || 0) <= 0) continue
    const acc =
      accounts.find((a) => a.code === l.accountCode) ||
      accounts.find((a) => a.code.startsWith(l.accountCode) && a.allowPosting !== false) ||
      accounts.find((a) => a.allowPosting !== false)
    if (!acc) continue
    resolvedLines.push({
      accountId: acc.id,
      accountCode: acc.code,
      accountName: acc.name,
      description: l.description || params.description,
      debit: roundMoney(Number(l.debit || 0)),
      credit: roundMoney(Number(l.credit || 0)),
      currency: params.currency || "TRY",
      exchangeRate: params.exchangeRate || 1,
      currentAccountId: l.currentAccountId || null,
      costCenterId: l.costCenterId || null,
      projectId: l.projectId || null,
      department: l.department || null,
      branchId: params.branchId,
      vehicleId: l.vehicleId || null,
    })
  }

  if (resolvedLines.length < 2) return null

  return createJournalEntry(
    {
      companyId: params.companyId,
      branchId: params.branchId,
      entryType: params.entryType,
      entryDate: params.entryDate,
      description: params.description,
      sourceModule: params.sourceModule,
      sourceRecordId: params.sourceRecordId,
      idempotencyKey: params.idempotencyKey,
      currency: params.currency || "TRY",
      exchangeRate: params.exchangeRate || 1,
      autoPost: true,
      bypassApprovalThreshold: true,
      lines: resolvedLines,
    },
    actor
  )
}

// ── MALİ TABLOLAR & KONSOLİDASYON ────────────────────────────────────────────

export async function getTrialBalance(filters?: {
  companyId?: string
  branchId?: string
  costCenterId?: string
  projectId?: string
  startDate?: string
  endDate?: string
  eliminateIntercompany?: boolean
}) {
  const [accounts, entries] = await Promise.all([
    listChartOfAccounts({ companyId: filters?.companyId, includeInactive: true }),
    listJournalEntries({ companyId: filters?.companyId }),
  ])

  return computeTrialBalance({
    accounts,
    entries,
    startDate: filters?.startDate,
    endDate: filters?.endDate,
    branchId: filters?.branchId,
    costCenterId: filters?.costCenterId,
    projectId: filters?.projectId,
    eliminateIntercompany: Boolean(filters?.eliminateIntercompany),
  })
}

export async function getFinancialStatements(filters?: {
  companyId?: string
  branchId?: string
  costCenterId?: string
  projectId?: string
  startDate?: string
  endDate?: string
  consolidateAllCompanies?: boolean
}) {
  const targetCompanyId = filters?.consolidateAllCompanies ? undefined : filters?.companyId
  const [accounts, entries, companies] = await Promise.all([
    listChartOfAccounts({ companyId: targetCompanyId, includeInactive: true }),
    listJournalEntries({ companyId: targetCompanyId }),
    listCompanies(),
  ])

  const trialBalance = computeTrialBalance({
    accounts,
    entries,
    startDate: filters?.startDate,
    endDate: filters?.endDate,
    branchId: filters?.branchId,
    costCenterId: filters?.costCenterId,
    projectId: filters?.projectId,
    eliminateIntercompany: Boolean(filters?.consolidateAllCompanies),
  })

  const incomeStatement = computeIncomeStatement(trialBalance)
  const balanceSheet = computeBalanceSheet(trialBalance, incomeStatement)
  const cashFlowStatement = computeCashFlowStatement({
    accounts,
    entries,
    startDate: filters?.startDate,
    endDate: filters?.endDate,
  })

  return {
    consolidated: Boolean(filters?.consolidateAllCompanies),
    companiesCount: companies.length,
    trialBalance,
    incomeStatement,
    balanceSheet,
    cashFlowStatement,
  }
}

export async function getAccountLedgerReport(params: {
  accountId: string
  startDate?: string
  endDate?: string
}) {
  const account = await dbAny.finAccount.findUnique({ where: { id: params.accountId } })
  if (!account) throw new FinanceDomainError("NOT_FOUND", "Hesap kartı bulunamadı.", 404)
  const entries = await listJournalEntries({ companyId: account.companyId })
  return computeAccountLedger({
    account,
    entries,
    startDate: params.startDate,
    endDate: params.endDate,
  })
}

// ── DÜZENLİ / TEKRARLAYAN PLANLAR ────────────────────────────────────────────

export async function listRecurringSchedules(companyId?: string) {
  const all: any[] = (await dbAny.finRecurringSchedule.findMany().catch(() => [])) || []
  return all
    .filter((r) => !companyId || r.companyId === companyId)
    .sort((a, b) => new Date(a.nextRunDate).getTime() - new Date(b.nextRunDate).getTime())
}

export async function executeRecurringSchedule(scheduleId: string, actor: FinanceActor) {
  const sch = await dbAny.finRecurringSchedule.findUnique({ where: { id: scheduleId } })
  if (!sch) throw new FinanceDomainError("NOT_FOUND", "Düzenli işlem planı bulunamadı.", 404)

  const payload = (() => {
    try {
      return JSON.parse(sch.templatePayloadJson || "{}")
    } catch {
      return {}
    }
  })()

  const runDate = new Date()
  const debitCode = payload.debitAccountCode || "770.02"
  const creditCode = payload.creditAccountCode || "102.01"

  const entry = await autoPostByAccountCodes(
    {
      companyId: sch.companyId,
      branchId: sch.branchId,
      entryType: sch.scheduleKind === "JOURNAL" ? "TAHAKKUK" : "OTOMATIK",
      entryDate: runDate.toISOString(),
      description: `[Düzenli Plan ${sch.code}] ${sch.title}`,
      sourceModule: "RECURRING_SCHEDULE",
      sourceRecordId: sch.id,
      idempotencyKey: `recurring:${sch.id}:${runDate.toISOString().slice(0, 10)}:${Number(sch.runCount || 0) + 1}`,
      currency: sch.currency || "TRY",
      lines: [
        { accountCode: debitCode, debit: Number(sch.amount || 0), credit: 0 },
        { accountCode: creditCode, debit: 0, credit: Number(sch.amount || 0) },
      ],
    },
    actor
  )

  const next = new Date(sch.nextRunDate || runDate)
  if (sch.frequency === "WEEKLY") next.setDate(next.getDate() + 7)
  else if (sch.frequency === "QUARTERLY") next.setMonth(next.getMonth() + 3)
  else if (sch.frequency === "YEARLY") next.setFullYear(next.getFullYear() + 1)
  else next.setMonth(next.getMonth() + 1)

  const updated = await dbAny.finRecurringSchedule.update({
    where: { id: sch.id },
    data: {
      lastRunDate: runDate.toISOString(),
      nextRunDate: next.toISOString(),
      runCount: Number(sch.runCount || 0) + 1,
    },
  })

  return { schedule: updated, journalEntry: entry }
}
