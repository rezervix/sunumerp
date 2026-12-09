/**
 * Sunum ERP — Cari Hesap Yönetimi, Risk Analizi, Faturalandırma,
 * E-Dönüşüm (e-Fatura / e-Arşiv / e-İrsaliye), 3-Yönlü Satın Alma Eşleştirme
 * ve Akıllı Belge (OCR) Servisi
 */

import crypto from "crypto"
import { prisma } from "@/lib/db"
import { roundMoney } from "@/lib/calculator/engine/money"
import { ManualTableExchangeRateProvider } from "@/lib/calculator/server/exchangeRateProvider"
import { DemoDbEDocumentProvider } from "@/lib/logistics/providers/efatura-irsaliye"
import {
  calculateDsoAndDpo,
  computeAgingReport,
  evaluateCustomerRiskAndCollection,
} from "../engines/agingCostAndAssetEngine"
import {
  calculateRealizedFxDifference,
  convertCurrencyHistorical,
} from "../engines/loanAndFxEngine"
import { extractSmartDocumentDemoOcr } from "../engines/cashFlowSimulationAndIntelligenceEngine"
import { FinanceDomainError, type InvoiceType } from "../types"
import { autoPostByAccountCodes } from "./accountingService"
import {
  createFinanceApprovalRequest,
  recordFinanceAuditChain,
  type FinanceActor,
} from "./financeAuthAndAudit"
import { recordCashBankTransaction } from "./treasuryService"

const dbAny = prisma as any
const fxProvider = new ManualTableExchangeRateProvider()
const gibDemoProvider = new DemoDbEDocumentProvider()

// ── 1. BİRLEŞİK CARİ HESAPLAR & RİSK SKORU ───────────────────────────────────

export async function listCurrentAccounts(filters?: {
  companyId?: string
  partyType?: string
  search?: string
  customerId?: string
  supplierId?: string
}) {
  const [accounts, movements, checks] = await Promise.all([
    dbAny.finCurrentAccount.findMany().catch(() => []),
    dbAny.finCurrentAccountMovement.findMany().catch(() => []),
    dbAny.finCheckNote.findMany().catch(() => []),
  ])

  const q = (filters?.search || "").trim().toLowerCase()
  const nowMs = Date.now()

  return (accounts as any[])
    .filter((a) => {
      if (filters?.companyId && a.companyId !== filters.companyId) return false
      if (filters?.partyType && a.partyType !== filters.partyType) return false
      if (filters?.customerId && a.customerId !== filters.customerId) return false
      if (filters?.supplierId && a.supplierId !== filters.supplierId) return false
      if (
        q &&
        !String(a.title).toLowerCase().includes(q) &&
        !String(a.code).toLowerCase().includes(q) &&
        !String(a.taxNumber || "").toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    .map((acc) => {
      const accMoves = (movements as any[]).filter((m) => m.currentAccountId === acc.id)
      const totalDebit = roundMoney(
        accMoves.filter((m) => m.direction === "DEBIT").reduce((s, m) => s + Number(m.baseAmount || 0), 0)
      )
      const totalCredit = roundMoney(
        accMoves.filter((m) => m.direction === "CREDIT").reduce((s, m) => s + Number(m.baseAmount || 0), 0)
      )
      // Borç bakiyesi (+): Müşteriden alacağımız; Alacak bakiyesi (-): Tedarikçiye borcumuz
      const netBalance = roundMoney(totalDebit - totalCredit)
      const openMoves = accMoves.filter((m) => !m.isClosed && Number(m.remainingAmount || 0) > 0)
      const overdueMoves = openMoves.filter((m) => m.dueDate && new Date(m.dueDate).getTime() < nowMs)
      const overdueAmount = roundMoney(overdueMoves.reduce((s, m) => s + Number(m.remainingAmount || 0), 0))
      const maxOverdueDays = overdueMoves.reduce((max, m) => {
        const d = Math.floor((nowMs - new Date(m.dueDate).getTime()) / 86_400_000)
        return d > max ? d : max
      }, 0)

      const closedMoves = accMoves.filter((m) => m.isClosed)
      const onTimeRatio =
        accMoves.length > 0
          ? Math.round(((accMoves.length - overdueMoves.length) / accMoves.length) * 100)
          : 95
      const bouncedCount = (checks as any[]).filter(
        (c) => c.currentAccountId === acc.id && c.status === "BOUNCED"
      ).length

      const riskEval = evaluateCustomerRiskAndCollection({
        openBalance: Math.max(0, netBalance),
        overdueBalance: overdueAmount,
        maxOverdueDays,
        creditLimit: Number(acc.creditLimit || 0),
        riskLimit: Number(acc.riskLimit || 0),
        bouncedCheckCount: bouncedCount,
        onTimePaymentRatioPct: onTimeRatio,
        isDoubtful: Boolean(acc.isDoubtful),
      })

      return {
        ...acc,
        totalDebit,
        totalCredit,
        netBalance,
        openItemCount: openMoves.length,
        closedItemCount: closedMoves.length,
        overdueAmount,
        maxOverdueDays,
        bouncedCheckCount: bouncedCount,
        computedRisk: riskEval,
      }
    })
    .sort((a, b) => Math.abs(b.netBalance) - Math.abs(a.netBalance))
}

export async function upsertCurrentAccount(input: Record<string, any>, actor: FinanceActor) {
  if (!input.title || !input.partyType) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Cari hesap unvanı ve türü zorunludur.", 400)
  }
  const existing = input.id
    ? await dbAny.finCurrentAccount.findUnique({ where: { id: input.id } }).catch(() => null)
    : null

  const code = String(
    input.code || existing?.code || `CARI-${String(input.partyType).slice(0, 3)}-${Date.now().toString().slice(-4)}`
  ).toUpperCase()

  const payload = {
    code,
    partyType: String(input.partyType).toUpperCase(),
    customerId: input.customerId || null,
    supplierId: input.supplierId || null,
    userId: input.userId || null,
    companyId: input.companyId || actor.companyId,
    branchId: input.branchId || actor.branchId,
    title: String(input.title).trim(),
    taxNumber: input.taxNumber ? String(input.taxNumber).trim() : null,
    taxOffice: input.taxOffice ? String(input.taxOffice).trim() : null,
    email: input.email ? String(input.email).trim() : null,
    phone: input.phone ? String(input.phone).trim() : null,
    currency: String(input.currency || "TRY").toUpperCase(),
    creditLimit: roundMoney(Number(input.creditLimit || 0)),
    riskLimit: roundMoney(Number(input.riskLimit || input.creditLimit || 0)),
    paymentTermDays: Math.max(0, Number(input.paymentTermDays ?? 30)),
    paymentTermsLabel: input.paymentTermsLabel || `${Number(input.paymentTermDays ?? 30)} Gün Vadeli`,
    isDoubtful: Boolean(input.isDoubtful),
    doubtfulProvisionAmount: roundMoney(Number(input.doubtfulProvisionAmount || 0)),
    assignedCollectorId: input.assignedCollectorId || null,
    notes: input.notes || null,
    isActive: input.isActive !== false,
  }

  const saved = existing
    ? await dbAny.finCurrentAccount.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finCurrentAccount.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "CURRENT_ACCOUNT",
    entityId: saved.id,
    action: existing ? "UPDATE_CURRENT_ACCOUNT" : "CREATE_CURRENT_ACCOUNT",
    before: existing,
    after: saved,
  })
  return saved
}

export async function getCurrentAccountStatement(currentAccountId: string) {
  const accounts = await listCurrentAccounts()
  const account = accounts.find((a) => a.id === currentAccountId)
  if (!account) throw new FinanceDomainError("NOT_FOUND", "Cari hesap bulunamadı.", 404)

  const [movements, invoices, checks] = await Promise.all([
    dbAny.finCurrentAccountMovement.findMany({ where: { currentAccountId } }).catch(() => []),
    dbAny.finInvoice.findMany({ where: { currentAccountId } }).catch(() => []),
    dbAny.finCheckNote.findMany({ where: { currentAccountId } }).catch(() => []),
  ])

  const sorted = [...(movements as any[])].sort(
    (a, b) => new Date(a.movementDate).getTime() - new Date(b.movementDate).getTime()
  )
  let running = 0
  const lines = sorted.map((m) => {
    const delta = m.direction === "DEBIT" ? Number(m.baseAmount || 0) : -Number(m.baseAmount || 0)
    running = roundMoney(running + delta)
    return { ...m, runningBalance: running }
  })

  return {
    account,
    movements: lines,
    invoices,
    checks,
  }
}

/**
 * Cari Hesap Mahsuplaştırma (Borç/Alacak Kapama veya Avans Mahsubu)
 */
export async function createCurrentAccountOffset(
  input: {
    debitCurrentAccountId: string
    creditCurrentAccountId: string
    amount: number
    description?: string
  },
  actor: FinanceActor
) {
  const amt = roundMoney(Number(input.amount || 0))
  if (amt <= 0) throw new FinanceDomainError("VALIDATION_ERROR", "Mahsup tutarı sıfırdan büyük olmalıdır.", 400)

  const [debAcc, credAcc] = await Promise.all([
    dbAny.finCurrentAccount.findUnique({ where: { id: input.debitCurrentAccountId } }),
    dbAny.finCurrentAccount.findUnique({ where: { id: input.creditCurrentAccountId } }),
  ])
  if (!debAcc || !credAcc) throw new FinanceDomainError("NOT_FOUND", "Mahsuplaştırılacak cari hesaplar bulunamadı.", 404)

  const docNo = `MHS-${Date.now().toString().slice(-6)}`
  const nowIso = new Date().toISOString()

  const je = await autoPostByAccountCodes(
    {
      companyId: debAcc.companyId,
      branchId: debAcc.branchId,
      entryType: "MAHSUP",
      entryDate: nowIso,
      description: input.description || `Cari Mahsuplaştırma (${debAcc.title} ↔ ${credAcc.title})`,
      sourceModule: "CURRENT_OFFSET",
      sourceRecordId: docNo,
      idempotencyKey: `offset:${docNo}`,
      lines: [
        { accountCode: "320.01", debit: amt, credit: 0, currentAccountId: debAcc.id },
        { accountCode: "120.01", debit: 0, credit: amt, currentAccountId: credAcc.id },
      ],
    },
    actor
  )

  await dbAny.finCurrentAccountMovement.create({
    data: {
      currentAccountId: debAcc.id,
      companyId: debAcc.companyId,
      branchId: debAcc.branchId,
      movementDate: nowIso,
      documentNo: docNo,
      documentType: "OFFSET",
      direction: "DEBIT",
      originalCurrency: "TRY",
      originalAmount: amt,
      exchangeRate: 1,
      baseAmount: amt,
      paidAmount: amt,
      remainingAmount: 0,
      isClosed: true,
      journalEntryId: je?.id || null,
      notes: input.description || `Karşı cari mahsubu: ${credAcc.title}`,
    },
  })

  await dbAny.finCurrentAccountMovement.create({
    data: {
      currentAccountId: credAcc.id,
      companyId: credAcc.companyId,
      branchId: credAcc.branchId,
      movementDate: nowIso,
      documentNo: docNo,
      documentType: "OFFSET",
      direction: "CREDIT",
      originalCurrency: "TRY",
      originalAmount: amt,
      exchangeRate: 1,
      baseAmount: amt,
      paidAmount: amt,
      remainingAmount: 0,
      isClosed: true,
      journalEntryId: je?.id || null,
      notes: input.description || `Karşı cari mahsubu: ${debAcc.title}`,
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "CURRENT_OFFSET",
    entityId: docNo,
    action: "CURRENT_ACCOUNT_OFFSET",
    after: { docNo, debit: debAcc.title, credit: credAcc.title, amount: amt },
  })
  return { documentNo: docNo, journalEntry: je }
}

export async function getAgingAndDsoDpoReport(companyId?: string) {
  const [accounts, invoices] = await Promise.all([
    listCurrentAccounts({ companyId }),
    dbAny.finInvoice.findMany().catch(() => []),
  ])
  const accMap = new Map(accounts.map((a) => [a.id, a]))

  const openItems = (invoices as any[])
    .filter((i) => (!companyId || i.companyId === companyId) && !["PAID", "CANCELLED"].includes(i.status) && Number(i.remainingAmount || 0) > 0)
    .map((i) => ({
      id: i.id,
      currentAccountId: i.currentAccountId,
      partyTitle: accMap.get(i.currentAccountId)?.title || i.invoiceNo,
      documentNo: i.invoiceNo,
      dueDate: i.dueDate,
      remainingAmount: roundMoney(Number(i.remainingAmount) * Number(i.exchangeRate || 1)),
      direction: (i.invoiceType === "PURCHASE" || i.invoiceType === "SALES_RETURN" ? "PAYABLE" : "RECEIVABLE") as "RECEIVABLE" | "PAYABLE",
      currency: i.currency,
    }))

  const receivableAging = computeAgingReport({ items: openItems, direction: "RECEIVABLE" })
  const payableAging = computeAgingReport({ items: openItems, direction: "PAYABLE" })

  const salesTotal = (invoices as any[])
    .filter((i) => (!companyId || i.companyId === companyId) && i.invoiceType === "SALES" && i.status !== "CANCELLED")
    .reduce((s, i) => s + Number(i.baseGrandTotal || 0), 0)
  const purchaseTotal = (invoices as any[])
    .filter((i) => (!companyId || i.companyId === companyId) && i.invoiceType === "PURCHASE" && i.status !== "CANCELLED")
    .reduce((s, i) => s + Number(i.baseGrandTotal || 0), 0)

  const dsoDpo = calculateDsoAndDpo({
    totalReceivables: receivableAging.summary.totalOpen,
    creditSalesPeriod: Math.max(1, salesTotal),
    totalPayables: payableAging.summary.totalOpen,
    creditPurchasesPeriod: Math.max(1, purchaseTotal),
    periodDays: 90,
  })

  return {
    receivableAging,
    payableAging,
    ...dsoDpo,
    proactiveCollectionQueue: accounts
      .filter((a) => (a.partyType === "CUSTOMER" || a.partyType === "BOTH") && a.netBalance > 0)
      .map((a) => ({
        currentAccountId: a.id,
        title: a.title,
        netBalance: a.netBalance,
        overdueAmount: a.overdueAmount,
        maxOverdueDays: a.maxOverdueDays,
        creditLimit: a.creditLimit,
        ...a.computedRisk,
      }))
      .sort((a, b) => a.riskScore - b.riskScore || b.overdueAmount - a.overdueAmount),
  }
}

// ── 2. FATURA, E-DÖNÜŞÜM & 3-YÖNLÜ SATIN ALMA EŞLEŞTİRME ─────────────────────

function buildUblTrXmlPreview(inv: any, partyTitle: string, taxNumber: string): string {
  const lines: any[] = (() => {
    try {
      return JSON.parse(inv.linesJson || "[]")
    } catch {
      return []
    }
  })()
  const linesXml = lines
    .map(
      (l, idx) =>
        `  <cac:InvoiceLine><cbc:ID>${idx + 1}</cbc:ID><cbc:InvoicedQuantity>${l.quantity}</cbc:InvoicedQuantity><cbc:LineExtensionAmount currencyID="${inv.currency}">${Number(l.lineNet || 0).toFixed(2)}</cbc:LineExtensionAmount><cac:Item><cbc:Name>${String(l.name || "Kalem").replace(/[<>&]/g, "")}</cbc:Name></cac:Item></cac:InvoiceLine>`
    )
    .join("\n")

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:UBLVersionID>2.1</cbc:UBLVersionID>
  <cbc:CustomizationID>TR1.2</cbc:CustomizationID>
  <cbc:ProfileID>${inv.eDocProfile}</cbc:ProfileID>
  <cbc:ID>${inv.invoiceNo}</cbc:ID>
  <cbc:UUID>${inv.ettnUuid || "TASLAK"}</cbc:UUID>
  <cbc:IssueDate>${String(inv.invoiceDate).slice(0, 10)}</cbc:IssueDate>
  <cbc:DocumentCurrencyCode>${inv.currency}</cbc:DocumentCurrencyCode>
  <cac:AccountingCustomerParty><cac:Party><cac:PartyIdentification><cbc:ID>${taxNumber || "1111111111"}</cbc:ID></cac:PartyIdentification><cac:PartyName><cbc:Name>${partyTitle.replace(/[<>&]/g, "")}</cbc:Name></cac:PartyName></cac:Party></cac:AccountingCustomerParty>
  <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="${inv.currency}">${Number(inv.subtotal).toFixed(2)}</cbc:LineExtensionAmount><cbc:TaxInclusiveAmount currencyID="${inv.currency}">${Number(inv.grandTotal).toFixed(2)}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="${inv.currency}">${Number(inv.grandTotal).toFixed(2)}</cbc:PayableAmount></cac:LegalMonetaryTotal>
${linesXml}
</Invoice>`
}

export async function listTaxAndWithholdingConfig() {
  const [taxRates, withholdingRates] = await Promise.all([
    dbAny.taxRate.findMany().catch(() => []),
    dbAny.withholdingRate.findMany().catch(() => []),
  ])
  return {
    taxRates: (taxRates as any[]).filter((t) => t.isActive !== false),
    withholdingRates: (withholdingRates as any[]).filter((w) => w.isActive !== false),
    disclaimer:
      "Vergi ve tevkifat oranları yapılandırılabilir tablolardan (TaxRate / WithholdingRate) okunur; güncel Türkiye mevzuatına göre mali müşavirinizle doğrulayıp güncelleyebilirsiniz.",
  }
}

export async function listInvoices(filters?: {
  companyId?: string
  invoiceType?: string
  status?: string
  currentAccountId?: string
  search?: string
}) {
  const [invoices, parties, edocs] = await Promise.all([
    dbAny.finInvoice.findMany().catch(() => []),
    dbAny.finCurrentAccount.findMany().catch(() => []),
    dbAny.eDocumentRecord.findMany().catch(() => []),
  ])
  const pMap = new Map<string, any>((parties as any[]).map((p) => [p.id, p]))
  const eMap = new Map<string, any>((edocs as any[]).map((e) => [e.id, e]))
  const nowMs = Date.now()
  const q = (filters?.search || "").trim().toLowerCase()

  return (invoices as any[])
    .filter((i) => {
      if (filters?.companyId && i.companyId !== filters.companyId) return false
      if (filters?.invoiceType && i.invoiceType !== filters.invoiceType) return false
      if (filters?.status && i.status !== filters.status) return false
      if (filters?.currentAccountId && i.currentAccountId !== filters.currentAccountId) return false
      if (
        q &&
        !String(i.invoiceNo).toLowerCase().includes(q) &&
        !String(pMap.get(i.currentAccountId)?.title || "").toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    .map((i) => {
      const party = pMap.get(i.currentAccountId)
      const isOverdue = !["PAID", "CANCELLED"].includes(i.status) && new Date(i.dueDate).getTime() < nowMs
      return {
        ...i,
        partyTitle: party?.title || "Cari Hesap",
        partyTaxNumber: party?.taxNumber || null,
        eDocument: i.eDocumentId ? eMap.get(i.eDocumentId) || null : null,
        isOverdue,
      }
    })
    .sort((a, b) => new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime())
}

export async function createInvoice(
  input: {
    invoiceType: InvoiceType
    eDocProfile?: string
    companyId?: string
    branchId?: string
    currentAccountId: string
    orderId?: string | null
    purchaseOrderId?: string | null
    projectId?: string | null
    costCenterId?: string | null
    invoiceDate?: string
    dueDate?: string
    currency?: string
    exchangeRate?: number | null
    extraChargesTotal?: number
    withholdingRatePct?: number
    lines: Array<{ name: string; quantity: number; unit?: string; unitPrice: number; discountPct?: number; vatRate?: number; sku?: string }>
    installmentCount?: number
    notes?: string
    idempotencyKey?: string | null
    sourceModule?: string | null
    sourceRecordId?: string | null
  },
  actor: FinanceActor
) {
  const party = await dbAny.finCurrentAccount.findUnique({ where: { id: input.currentAccountId } })
  if (!party) throw new FinanceDomainError("NOT_FOUND", "Fatura kesilecek cari hesap bulunamadı.", 404)
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Faturada en az 1 kalem olmalıdır.", 400)
  }

  if (input.idempotencyKey) {
    const dup = ((await dbAny.finInvoice.findMany().catch(() => [])) || []).find(
      (inv: any) => inv.idempotencyKey === input.idempotencyKey
    )
    if (dup) return { invoice: dup, deduplicated: true }
  }

  const companyId = input.companyId || party.companyId || actor.companyId
  const branchId = input.branchId || party.branchId || actor.branchId
  const invoiceDateIso = new Date(input.invoiceDate || new Date()).toISOString()
  const termDays = Number(party.paymentTermDays ?? 30)
  const dueDateIso = input.dueDate
    ? new Date(input.dueDate).toISOString()
    : new Date(new Date(invoiceDateIso).getTime() + termDays * 86_400_000).toISOString()

  const currency = String(input.currency || party.currency || "TRY").toUpperCase()
  const rates = await fxProvider.listRates()
  const conv = convertCurrencyHistorical({
    amount: 1,
    fromCurrency: currency,
    toCurrency: "TRY",
    rates,
    asOfDate: invoiceDateIso,
    explicitRate: input.exchangeRate,
  })
  const appliedRate = conv.exchangeRate

  // Kuruş hassasiyetli satır toplamları
  let subtotal = 0
  let discountTotal = 0
  let vatTotal = 0
  const computedLines = input.lines.map((l) => {
    const qty = Math.max(0.001, Number(l.quantity || 1))
    const unitPrice = Math.max(0, Number(l.unitPrice || 0))
    const grossLine = roundMoney(qty * unitPrice)
    const discPct = Math.max(0, Math.min(100, Number(l.discountPct || 0)))
    const discAmt = roundMoney((grossLine * discPct) / 100)
    const lineNet = roundMoney(grossLine - discAmt)
    const vatRate = Math.max(0, Number(l.vatRate ?? 20))
    const lineVat = roundMoney((lineNet * vatRate) / 100)
    subtotal = roundMoney(subtotal + lineNet)
    discountTotal = roundMoney(discountTotal + discAmt)
    vatTotal = roundMoney(vatTotal + lineVat)
    return { ...l, quantity: qty, unitPrice, discountPct: discPct, discountAmount: discAmt, lineNet, vatRate, lineVat }
  })

  const extraChargesTotal = roundMoney(Math.max(0, Number(input.extraChargesTotal || 0)))
  const withholdingPct = Math.max(0, Math.min(100, Number(input.withholdingRatePct || 0)))
  const withholdingTotal = roundMoney((vatTotal * withholdingPct) / 100)
  const grandTotal = roundMoney(subtotal + extraChargesTotal + vatTotal - withholdingTotal)
  const baseGrandTotal = roundMoney(grandTotal * appliedRate)

  // 3-Yönlü Satın Alma Eşleştirme (PO ↔ ASN Mal Kabul ↔ Tedarikçi Faturası)
  let threeWayMatchStatus = "NOT_APPLICABLE"
  let threeWayMatchObj: any = null
  if (input.invoiceType === "PURCHASE" && input.purchaseOrderId) {
    const po = await dbAny.lojistikPurchaseOrder.findUnique({ where: { id: input.purchaseOrderId } }).catch(() => null)
    if (po) {
      const asns: any[] = (await dbAny.lojistikSupplierAsn.findMany().catch(() => [])) || []
      const matchedAsns = asns.filter((a) => a.poId === po.id || a.poNumber === po.poNumber)
      const poAmount = roundMoney(Number(po.agreedTotalAmount || 0))
      const amountVariance = roundMoney(baseGrandTotal - poAmount)
      const invTotalQty = computedLines.reduce((s, l) => s + l.quantity, 0)
      const receivedQty = Number(po.totalReceivedQty || 0)
      const qtyVariance = Number((invTotalQty - receivedQty).toFixed(2))
      const withinTolerance = Math.abs(amountVariance) <= Math.max(50, poAmount * 0.02) && Math.abs(qtyVariance) <= 2

      threeWayMatchStatus = withinTolerance ? "MATCHED" : "VARIANCE"
      threeWayMatchObj = {
        poNumber: po.poNumber,
        poAgreedAmount: poAmount,
        invoiceBaseAmount: baseGrandTotal,
        amountVariance,
        poOrderedQty: Number(po.totalOrderedQty || 0),
        poReceivedQty: receivedQty,
        invoicedQty: invTotalQty,
        qtyVariance,
        asnCount: matchedAsns.length,
        checkedAt: new Date().toISOString(),
      }
    }
  }

  const allInvs: any[] = (await dbAny.finInvoice.findMany().catch(() => [])) || []
  const prefixMap: Record<InvoiceType, string> = {
    SALES: "SAT",
    PURCHASE: "ALS",
    SALES_RETURN: "IAD",
    PURCHASE_RETURN: "AID",
  }
  const invoiceNo = `${prefixMap[input.invoiceType]}${new Date(invoiceDateIso).getFullYear()}${String(allInvs.length + 10001).padStart(6, "0")}`
  const ettnUuid = crypto.randomUUID().toUpperCase()

  // Taksitli ödeme planı (opsiyonel)
  const instCount = Math.max(1, Math.min(24, Number(input.installmentCount || 1)))
  const paymentPlan = Array.from({ length: instCount }).map((_, idx) => {
    const dt = new Date(dueDateIso)
    dt.setMonth(dt.getMonth() + idx)
    const part = idx === instCount - 1
      ? roundMoney(grandTotal - roundMoney(grandTotal / instCount) * (instCount - 1))
      : roundMoney(grandTotal / instCount)
    return { installmentNo: idx + 1, dueDate: dt.toISOString(), amount: part, status: "PENDING" }
  })

  const eDocProfile = String(input.eDocProfile || "E_FATURA").toUpperCase()
  const direction = input.invoiceType === "PURCHASE" || input.invoiceType === "SALES_RETURN" ? "INCOMING" : "OUTGOING"

  const baseSubtotal = roundMoney((subtotal + extraChargesTotal) * appliedRate)
  const baseVat = roundMoney((vatTotal - withholdingTotal) * appliedRate)

  // Otomatik muhasebe fişi (Satış: 120 B / 600 + 391 A; Alış: 153/770 + 191 B / 320 A)
  const isSalesSide = input.invoiceType === "SALES"
  const isPurchaseSide = input.invoiceType === "PURCHASE"
  const jeLines = isSalesSide
    ? [
        { accountCode: "120.01", debit: baseGrandTotal, credit: 0, currentAccountId: party.id, projectId: input.projectId || null, costCenterId: input.costCenterId || null },
        { accountCode: "600.01", debit: 0, credit: baseSubtotal, projectId: input.projectId || null, costCenterId: input.costCenterId || null },
        ...(baseVat > 0 ? [{ accountCode: "391.01", debit: 0, credit: baseVat }] : []),
      ]
    : isPurchaseSide
      ? [
          { accountCode: input.purchaseOrderId ? "153.01" : "770.01", debit: baseSubtotal, credit: 0, projectId: input.projectId || null, costCenterId: input.costCenterId || null },
          ...(baseVat > 0 ? [{ accountCode: "191.01", debit: baseVat, credit: 0 }] : []),
          { accountCode: "320.01", debit: 0, credit: baseGrandTotal, currentAccountId: party.id },
        ]
      : input.invoiceType === "SALES_RETURN"
        ? [
            { accountCode: "610.01", debit: baseSubtotal, credit: 0 },
            ...(baseVat > 0 ? [{ accountCode: "191.01", debit: baseVat, credit: 0 }] : []),
            { accountCode: "120.01", debit: 0, credit: baseGrandTotal, currentAccountId: party.id },
          ]
        : [
            { accountCode: "320.01", debit: baseGrandTotal, credit: 0, currentAccountId: party.id },
            { accountCode: "153.01", debit: 0, credit: baseSubtotal },
            ...(baseVat > 0 ? [{ accountCode: "391.01", debit: 0, credit: baseVat }] : []),
          ]

  const je = await autoPostByAccountCodes(
    {
      companyId,
      branchId,
      entryType: "OTOMATIK",
      entryDate: invoiceDateIso,
      description: `Fatura Muhasebe Kaydı (${invoiceNo} — ${party.title})`,
      sourceModule: "INVOICE",
      sourceRecordId: invoiceNo,
      idempotencyKey: `inv-je:${invoiceNo}`,
      currency,
      exchangeRate: appliedRate,
      lines: jeLines,
    },
    actor
  )

  const invoiceDraftObj = {
    invoiceNo,
    invoiceType: input.invoiceType,
    eDocProfile,
    direction,
    companyId,
    branchId,
    currentAccountId: party.id,
    customerId: party.customerId || null,
    supplierId: party.supplierId || null,
    orderId: input.orderId || null,
    purchaseOrderId: input.purchaseOrderId || null,
    projectId: input.projectId || null,
    costCenterId: input.costCenterId || null,
    invoiceDate: invoiceDateIso,
    dueDate: dueDateIso,
    currency,
    exchangeRate: appliedRate,
    subtotal,
    discountTotal,
    extraChargesTotal,
    vatTotal,
    withholdingTotal,
    grandTotal,
    baseGrandTotal,
    paidAmount: 0,
    remainingAmount: grandTotal,
    status: threeWayMatchStatus === "VARIANCE" ? "PENDING_APPROVAL" : "APPROVED",
    ettnUuid,
    gibStatusCode: "TASLAK",
    gibStatusText: "Gönderim Bekliyor (Demo Simülatör Hazır)",
    providerMode: process.env.LOJISTIK_EDOC_API_URL ? "EXTERNAL_INTEGRATOR" : "DEMO_SIMULATOR",
    threeWayMatchStatus,
    threeWayMatchJson: threeWayMatchObj ? JSON.stringify(threeWayMatchObj) : null,
    linesJson: JSON.stringify(computedLines),
    paymentPlanJson: JSON.stringify(paymentPlan),
    historyJson: JSON.stringify([
      { at: new Date().toISOString(), actor: actor.fullName, action: "CREATED", note: `Fatura oluşturuldu (${invoiceNo})` },
    ]),
    journalEntryId: je?.id || null,
    sourceModule: input.sourceModule || null,
    sourceRecordId: input.sourceRecordId || null,
    idempotencyKey: input.idempotencyKey || null,
    notes: input.notes || null,
    createdBy: actor.userId,
    approvedBy: threeWayMatchStatus === "VARIANCE" ? null : actor.userId,
  }

  const xmlArchive = buildUblTrXmlPreview(invoiceDraftObj, party.title, party.taxNumber || "")
  const created = await dbAny.finInvoice.create({ data: { ...invoiceDraftObj, xmlArchive } })

  // Cari hesap hareketi ekle
  const moveDirection = isSalesSide || input.invoiceType === "PURCHASE_RETURN" ? "DEBIT" : "CREDIT"
  await dbAny.finCurrentAccountMovement.create({
    data: {
      currentAccountId: party.id,
      companyId,
      branchId,
      movementDate: invoiceDateIso,
      dueDate: dueDateIso,
      documentNo: invoiceNo,
      documentType: isSalesSide
        ? "SALES_INVOICE"
        : isPurchaseSide
          ? "PURCHASE_INVOICE"
          : "RETURN_INVOICE",
      direction: moveDirection,
      originalCurrency: currency,
      originalAmount: grandTotal,
      exchangeRate: appliedRate,
      baseAmount: baseGrandTotal,
      paidAmount: 0,
      remainingAmount: baseGrandTotal,
      isClosed: false,
      sourceModule: "INVOICE",
      sourceRecordId: created.id,
      journalEntryId: je?.id || null,
      invoiceId: created.id,
      notes: input.notes || null,
    },
  })

  // 3-yönlü eşleşme sapması varsa onay talebi aç
  if (threeWayMatchStatus === "VARIANCE") {
    await createFinanceApprovalRequest({
      entityType: "INVOICE",
      entityId: created.id,
      entityRefNo: invoiceNo,
      amount: baseGrandTotal,
      currency: "TRY",
      actor,
      reason: `3-Yönlü Eşleşme Sapması (${threeWayMatchObj?.poNumber}): Tutar farkı ${threeWayMatchObj?.amountVariance} TL`,
    })
  }

  // Vade kaydını Takvim'e (appointment) idempotent yansıt
  await syncSingleInvoiceToCalendar(created, party.title).catch(() => null)

  await recordFinanceAuditChain({
    actor,
    entityType: "INVOICE",
    entityId: created.id,
    action: "CREATE_INVOICE",
    after: { invoiceNo, grandTotal, currency, baseGrandTotal, threeWayMatchStatus },
  })

  return { invoice: created, journalEntry: je, threeWayMatch: threeWayMatchObj }
}

/**
 * Fatura tahsilatı / ödemesi kaydeder (kısmi veya tam), gerçekleşmiş kur farkını hesaplar,
 * cari hareketini kapatır ve bağlı Sipariş (`order`) / Satın Alma (`lojistikPurchaseOrder`) ödeme durumunu GÜNCELLER!
 */
export async function recordInvoicePayment(
  params: {
    invoiceId: string
    cashBankAccountId: string
    amount: number
    paymentDate?: string
    exchangeRate?: number | null
    referenceNo?: string
    notes?: string
  },
  actor: FinanceActor
) {
  const inv = await dbAny.finInvoice.findUnique({ where: { id: params.invoiceId } })
  if (!inv) throw new FinanceDomainError("NOT_FOUND", "Fatura bulunamadı.", 404)
  if (inv.status === "CANCELLED" || inv.status === "PAID") {
    throw new FinanceDomainError("CONFLICT", "İptal edilmiş veya tamamen ödenmiş faturaya ödeme işlenemez.", 409)
  }

  const payAmt = roundMoney(Math.min(Number(inv.remainingAmount), Number(params.amount || 0)))
  if (payAmt <= 0) throw new FinanceDomainError("VALIDATION_ERROR", "Ödeme tutarı sıfırdan büyük olmalıdır.", 400)

  const payDateIso = new Date(params.paymentDate || new Date()).toISOString()
  const rates = await fxProvider.listRates()
  const conv = convertCurrencyHistorical({
    amount: payAmt,
    fromCurrency: inv.currency,
    toCurrency: "TRY",
    rates,
    asOfDate: payDateIso,
    explicitRate: params.exchangeRate,
  })

  const isInflow = inv.invoiceType === "SALES" || inv.invoiceType === "PURCHASE_RETURN"
  const fxDiff =
    inv.currency !== "TRY"
      ? calculateRealizedFxDifference({
          foreignAmount: payAmt,
          currency: inv.currency,
          originalRate: Number(inv.exchangeRate || 1),
          settlementRate: conv.exchangeRate,
          positionSide: isInflow ? "RECEIVABLE" : "PAYABLE",
        })
      : null

  const txRes = await recordCashBankTransaction(
    {
      cashBankAccountId: params.cashBankAccountId,
      txType: isInflow ? "HAVALE_IN" : "HAVALE_OUT",
      direction: isInflow ? "IN" : "OUT",
      txDate: payDateIso,
      amount: conv.baseAmount,
      description: `Fatura ${isInflow ? "Tahsilatı" : "Ödemesi"} (${inv.invoiceNo})`,
      referenceNo: params.referenceNo || inv.invoiceNo,
      currentAccountId: inv.currentAccountId,
      invoiceId: inv.id,
      counterGlAccountCode: isInflow ? "120.01" : "320.01",
    },
    actor
  )

  // Gerçekleşmiş kur farkı varsa 646 / 656 fişi üret
  if (fxDiff && Math.abs(fxDiff.fxDiffAmount) >= 0.01) {
    await autoPostByAccountCodes(
      {
        companyId: inv.companyId,
        branchId: inv.branchId,
        entryType: "KUR_FARKI",
        entryDate: payDateIso,
        description: `Gerçekleşmiş Kur Farkı (${inv.invoiceNo})`,
        sourceModule: "INVOICE_FX_DIFF",
        sourceRecordId: inv.id,
        idempotencyKey: `inv-fxdiff:${inv.id}:${txRes.transaction.id}`,
        lines:
          fxDiff.fxDiffAmount > 0
            ? [
                { accountCode: isInflow ? "120.01" : "320.01", debit: fxDiff.fxDiffAmount, credit: 0, currentAccountId: inv.currentAccountId },
                { accountCode: "646.01", debit: 0, credit: fxDiff.fxDiffAmount },
              ]
            : [
                { accountCode: "656.01", debit: Math.abs(fxDiff.fxDiffAmount), credit: 0 },
                { accountCode: isInflow ? "120.01" : "320.01", debit: 0, credit: Math.abs(fxDiff.fxDiffAmount), currentAccountId: inv.currentAccountId },
              ],
      },
      actor
    )
  }

  const newPaid = roundMoney(Number(inv.paidAmount || 0) + payAmt)
  const newRemaining = roundMoney(Math.max(0, Number(inv.grandTotal) - newPaid))
  const nextStatus = newRemaining <= 0.01 ? "PAID" : "PARTIAL_PAID"

  const updatedInv = await dbAny.finInvoice.update({
    where: { id: inv.id },
    data: {
      paidAmount: newPaid,
      remainingAmount: newRemaining,
      status: nextStatus,
    },
  })

  // Cari hareketi güncelle + ödeme hareketi ekle
  const invMoves: any[] = (await dbAny.finCurrentAccountMovement.findMany({ where: { invoiceId: inv.id } }).catch(() => [])) || []
  for (const m of invMoves) {
    if (["SALES_INVOICE", "PURCHASE_INVOICE", "RETURN_INVOICE"].includes(m.documentType)) {
      const basePaid = roundMoney(newPaid * Number(inv.exchangeRate || 1))
      const baseRem = roundMoney(Math.max(0, Number(m.baseAmount) - basePaid))
      await dbAny.finCurrentAccountMovement.update({
        where: { id: m.id },
        data: { paidAmount: basePaid, remainingAmount: baseRem, isClosed: baseRem <= 0.01 },
      })
    }
  }

  await dbAny.finCurrentAccountMovement.create({
    data: {
      currentAccountId: inv.currentAccountId,
      companyId: inv.companyId,
      branchId: inv.branchId,
      movementDate: payDateIso,
      documentNo: txRes.transaction.txNo,
      documentType: isInflow ? "COLLECTION" : "PAYMENT",
      direction: isInflow ? "CREDIT" : "DEBIT",
      originalCurrency: inv.currency,
      originalAmount: payAmt,
      exchangeRate: conv.exchangeRate,
      baseAmount: conv.baseAmount,
      paidAmount: conv.baseAmount,
      remainingAmount: 0,
      isClosed: true,
      invoiceId: inv.id,
      journalEntryId: txRes.transaction.journalEntryId,
      notes: params.notes || `${inv.invoiceNo} fatura tahsilat/ödemesi`,
    },
  })

  // ÇİFT YÖNLÜ ENTEGRASYON: Bağlı Satış Siparişi (`order`) ödeme durumunu güncelle
  if (inv.orderId) {
    const orderPayStatus = nextStatus === "PAID" ? "paid" : "partial"
    await dbAny.order
      .update({ where: { id: inv.orderId }, data: { paymentStatus: orderPayStatus } })
      .catch(() => null)
  }

  // ÇİFT YÖNLÜ ENTEGRASYON: Bağlı Satın Alma (`lojistikPurchaseOrder`) borç durumunu güncelle
  if (inv.purchaseOrderId) {
    await dbAny.lojistikPurchaseOrder
      .update({
        where: { id: inv.purchaseOrderId },
        data: {
          financePaymentStatus: nextStatus,
          financePaidAmount: roundMoney(newPaid * Number(inv.exchangeRate || 1)),
          financeRemainingDebt: roundMoney(newRemaining * Number(inv.exchangeRate || 1)),
        },
      })
      .catch(() => null)
  }

  // Fatura kapandıysa Takvim vade kaydını tamamlandı işaretle
  if (nextStatus === "PAID") {
    await markCalendarFinanceMaturityClosed(`fin_invoice:${inv.id}`).catch(() => null)
  }

  await recordFinanceAuditChain({
    actor,
    entityType: "INVOICE_PAYMENT",
    entityId: inv.id,
    action: "RECORD_INVOICE_PAYMENT",
    after: { invoiceNo: inv.invoiceNo, paid: payAmt, remaining: newRemaining, status: nextStatus, fxDiff },
  })

  return { invoice: updatedInv, transaction: txRes.transaction, realizedFxDiff: fxDiff }
}

/**
 * E-Belge GİB Gönderimi (Demo Simülatör vs Harici Özel Entegratör açıkça ayrılır!)
 */
export async function submitInvoiceEDocument(invoiceId: string, actor: FinanceActor) {
  const inv = await dbAny.finInvoice.findUnique({ where: { id: invoiceId } })
  if (!inv) throw new FinanceDomainError("NOT_FOUND", "Fatura bulunamadı.", 404)
  const party = await dbAny.finCurrentAccount.findUnique({ where: { id: inv.currentAccountId } })

  const lines: any[] = (() => {
    try {
      return JSON.parse(inv.linesJson || "[]")
    } catch {
      return []
    }
  })()

  const result = await gibDemoProvider.submitEDocument({
    documentType: inv.eDocProfile === "E_IRSALIYE" ? "E_IRSALIYE" : "E_FATURA",
    relatedOrderNo: inv.invoiceNo,
    receiverTitle: party?.title || "Alıcı",
    receiverVknTckn: party?.taxNumber || "1111111111",
    receiverTaxOffice: party?.taxOffice || "Merkez V.D.",
    lines: lines.map((l) => ({
      sku: l.sku || "HZM",
      name: l.name,
      quantity: l.quantity,
      unit: l.unit || "Adet",
      unitPrice: l.unitPrice,
      vatRate: l.vatRate,
    })),
  })

  const createdEdoc = await dbAny.eDocumentRecord
    .findFirst({ where: { ettnUuid: result.ettnUuid } })
    .catch(() => null)

  const history: any[] = (() => {
    try {
      return JSON.parse(inv.historyJson || "[]")
    } catch {
      return []
    }
  })()
  history.push({
    at: new Date().toISOString(),
    actor: actor.fullName,
    action: "GIB_SUBMIT_DEMO_SIMULATOR",
    note: `[SİMÜLASYON SAĞLAYICISI] ETTN: ${result.ettnUuid} — Gerçek GİB gönderimi değildir; demo simülasyon kaydı oluşturuldu.`,
  })

  const updated = await dbAny.finInvoice.update({
    where: { id: inv.id },
    data: {
      eDocumentId: createdEdoc?.id || null,
      ettnUuid: result.ettnUuid,
      gibStatusCode: "1300-SIM",
      gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)",
      providerMode: "DEMO_SIMULATOR",
      historyJson: JSON.stringify(history),
    },
  })

  await recordFinanceAuditChain({
    actor,
    entityType: "E_DOCUMENT",
    entityId: updated.id,
    action: "SUBMIT_EDOC_DEMO_SIMULATOR",
    after: { invoiceNo: inv.invoiceNo, ettnUuid: result.ettnUuid, providerMode: "DEMO_SIMULATOR" },
  })

  return { invoice: updated, submission: result, isDemoSimulation: true }
}

// ── 3. AKILLI BELGE (OCR) İŞLEME & TEKRAR KONTROLÜ ───────────────────────────

export async function listSmartDocuments(companyId?: string) {
  const all: any[] = (await dbAny.finSmartDocument.findMany().catch(() => [])) || []
  return all
    .filter((d) => !companyId || d.companyId === companyId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export async function processSmartDocumentOcr(
  input: { fileName: string; fileUrl?: string; rawHintText?: string; docType?: string },
  actor: FinanceActor
) {
  if (!input.fileName) throw new FinanceDomainError("VALIDATION_ERROR", "Belge dosya adı zorunludur.", 400)

  const extracted = extractSmartDocumentDemoOcr({
    fileName: input.fileName,
    rawHintText: input.rawHintText,
    docType: input.docType,
  })

  // Tekrarlanan belge kontrolü (aynı belge no veya aynı tedarikçi+tutar)
  const existingDocs = await listSmartDocuments(actor.companyId)
  const existingInvs: any[] = (await dbAny.finInvoice.findMany().catch(() => [])) || []
  const dupDoc = existingDocs.find((d) => {
    try {
      const ex = JSON.parse(d.extractedJson || "{}")
      return (
        ex.documentNo === extracted.documentNo ||
        (ex.supplierName === extracted.supplierName &&
          Math.abs(Number(ex.grossAmount || 0) - extracted.grossAmount) < 0.01 &&
          ex.documentDate === extracted.documentDate)
      )
    } catch {
      return false
    }
  })
  const dupInv = existingInvs.find((i) => i.invoiceNo === extracted.documentNo)

  const parties: any[] = (await dbAny.finCurrentAccount.findMany().catch(() => [])) || []
  const matchedParty = parties.find(
    (p) =>
      (p.taxNumber && p.taxNumber === extracted.taxNumber) ||
      String(p.title || "").toLowerCase().includes(extracted.supplierName.toLowerCase().slice(0, 10))
  )

  const created = await dbAny.finSmartDocument.create({
    data: {
      docNo: extracted.documentNo,
      fileName: input.fileName,
      fileUrl: input.fileUrl || null,
      docType: String(input.docType || "INVOICE").toUpperCase(),
      companyId: actor.companyId,
      branchId: actor.branchId,
      providerMode: extracted.providerMode,
      extractedJson: JSON.stringify(extracted),
      suggestedGlAccountCode: extracted.suggestedGlAccountCode,
      suggestedCategory: extracted.suggestedCategory,
      suggestedCurrentAccountId: matchedParty?.id || null,
      isDuplicateWarning: Boolean(dupDoc || dupInv),
      duplicateOfId: dupDoc?.id || dupInv?.id || null,
      confidenceScore: extracted.confidenceScore,
      status: "PARSED",
      uploadedBy: actor.fullName,
    },
  })

  return { document: created, extracted, isDuplicateWarning: created.isDuplicateWarning }
}

export async function convertSmartDocumentToExpenseOrInvoice(
  params: { smartDocId: string; targetType: "INVOICE" | "FINANCE_EXPENSE"; currentAccountId?: string },
  actor: FinanceActor
) {
  const doc = await dbAny.finSmartDocument.findUnique({ where: { id: params.smartDocId } })
  if (!doc) throw new FinanceDomainError("NOT_FOUND", "Akıllı belge bulunamadı.", 404)
  if (doc.status === "CONVERTED") {
    throw new FinanceDomainError("CONFLICT", "Bu belge zaten finansal kayda dönüştürülmüş.", 409)
  }

  const ex = JSON.parse(doc.extractedJson || "{}")

  if (params.targetType === "INVOICE") {
    const partyId = params.currentAccountId || doc.suggestedCurrentAccountId
    let resolvedPartyId = partyId
    if (!resolvedPartyId) {
      const sup = (await listCurrentAccounts({ partyType: "SUPPLIER" }))[0]
      if (!sup) throw new FinanceDomainError("VALIDATION_ERROR", "Fatura oluşturmak için tedarikçi cari hesabı seçin.", 400)
      resolvedPartyId = sup.id
    }

    const res = await createInvoice(
      {
        invoiceType: "PURCHASE",
        eDocProfile: "E_FATURA",
        currentAccountId: resolvedPartyId,
        invoiceDate: ex.documentDate,
        currency: ex.currency || "TRY",
        lines: [
          {
            name: `[OCR: ${doc.fileName}] ${ex.suggestedCategory || "Belge Gideri"}`,
            quantity: 1,
            unitPrice: Number(ex.netAmount || 0),
            vatRate: Number(ex.vatRate ?? 20),
          },
        ],
        notes: `Akıllı Belge OCR dönüştürme (${doc.docNo})`,
        idempotencyKey: `smartdoc-inv:${doc.id}`,
      },
      actor
    )

    const updated = await dbAny.finSmartDocument.update({
      where: { id: doc.id },
      data: { status: "CONVERTED", convertedInvoiceId: res.invoice.id },
    })
    return { document: updated, invoice: res.invoice }
  }

  const fin = await dbAny.finance.create({
    data: {
      branchId: doc.branchId,
      type: "EXPENSE",
      amount: Number(ex.grossAmount || 0),
      category: doc.suggestedCategory || "Ofis İhtiyaçları",
      description: `[OCR ${doc.docNo}] ${ex.supplierName} — ${doc.fileName}`,
      receiptUrl: doc.fileUrl || null,
      status: actor.canApprove ? "approved" : "pending",
      approvedBy: actor.canApprove ? actor.userId : null,
      date: new Date(ex.documentDate || new Date()).toISOString(),
    },
  })

  const updated = await dbAny.finSmartDocument.update({
    where: { id: doc.id },
    data: { status: "CONVERTED", convertedFinanceId: fin.id },
  })
  return { document: updated, financeRecord: fin }
}

// ── TAKVİM VADE SENKRON YARDIMCILARI ─────────────────────────────────────────

export async function syncSingleInvoiceToCalendar(inv: any, partyTitle: string) {
  const sourceId = `fin_invoice:${inv.id}`
  const existingAll: any[] = (await dbAny.appointment.findMany().catch(() => [])) || []
  const existing = existingAll.find((a) => a.sourceType === "auto_finance_invoice" && a.sourceId === sourceId)

  const title = `[Fatura Vadesi] ${inv.invoiceNo} — ${partyTitle} (${Number(inv.remainingAmount).toLocaleString("tr-TR")} ${inv.currency})`
  const dueIso = new Date(inv.dueDate).toISOString()

  if (existing) {
    await dbAny.appointment.update({
      where: { id: existing.id },
      data: {
        title,
        startDate: dueIso,
        endDate: dueIso,
        status: inv.status === "PAID" ? "completed" : inv.status === "CANCELLED" ? "cancelled" : "scheduled",
      },
    })
  } else {
    await dbAny.appointment.create({
      data: {
        branchId: inv.branchId || "local-debug-branch",
        title,
        description: `Otomatik finans vade hatırlatması (${inv.invoiceType})`,
        startDate: dueIso,
        endDate: dueIso,
        allDay: true,
        priority: inv.invoiceType === "PURCHASE" ? "high" : "normal",
        status: inv.status === "PAID" ? "completed" : "scheduled",
        relatedType: "finance",
        relatedId: inv.id,
        sourceType: "auto_finance_invoice",
        sourceId,
      },
    })
  }
}

export async function markCalendarFinanceMaturityClosed(sourceId: string) {
  const existingAll: any[] = (await dbAny.appointment.findMany().catch(() => [])) || []
  const matches = existingAll.filter((a) => a.sourceId === sourceId)
  for (const m of matches) {
    await dbAny.appointment.update({ where: { id: m.id }, data: { status: "completed" } }).catch(() => null)
  }
}
