/**
 * Sunum ERP — Kurumsal Finans Modülü Ortak Tipleri, Sabitler ve Hata Sınıfı
 */

export class FinanceDomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 400,
    public readonly details?: Record<string, unknown>
  ) {
    super(message)
    this.name = "FinanceDomainError"
  }
}

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE"
export type NormalBalance = "DEBIT" | "CREDIT"

export type JournalEntryType =
  | "MAHSUP"
  | "TAHSILAT"
  | "TEDIYE"
  | "ACILIS"
  | "KAPANIS"
  | "OTOMATIK"
  | "TAHAKKUK"
  | "KUR_FARKI"
  | "AMORTISMAN"
  | "TERS_KAYIT"
  | "GELECEK_DONEM"

export type JournalStatus = "DRAFT" | "PENDING_APPROVAL" | "POSTED" | "REVERSED"
export type FiscalPeriodStatus = "OPEN" | "CLOSED" | "LOCKED"

export type CheckNoteType = "RECEIVED_CHECK" | "GIVEN_CHECK" | "RECEIVED_NOTE" | "GIVEN_NOTE"
export type CheckNoteStatus =
  | "PORTFOLIO"
  | "SENT_TO_COLLECTION"
  | "DELIVERED_TO_BANK"
  | "ENDORSED"
  | "COLLECTED"
  | "PAID"
  | "BOUNCED"
  | "RETURNED"
  | "CANCELLED"

export type LoanType =
  | "BANK_LOAN"
  | "COMMERCIAL_LOAN"
  | "CREDIT_CARD_INSTALLMENT"
  | "CUSTOMER_INSTALLMENT"
  | "SUPPLIER_INSTALLMENT"

export type InvoiceType = "SALES" | "PURCHASE" | "SALES_RETURN" | "PURCHASE_RETURN"
export type EDocProfile = "E_FATURA" | "E_ARSIV" | "E_IRSALIYE" | "PAPER"

export type BudgetPeriodType = "ANNUAL" | "QUARTERLY" | "MONTHLY"
export type BudgetScope =
  | "COMPANY"
  | "BRANCH"
  | "DEPARTMENT"
  | "PROJECT"
  | "COST_CENTER"
  | "HR"
  | "OPERATIONS"
  | "PROCUREMENT"

export type CostCenterType =
  | "DEPARTMENT"
  | "BRANCH"
  | "PROJECT"
  | "PRODUCT"
  | "CUSTOMER"
  | "VEHICLE"
  | "TOUR"
  | "OPERATION"

export type CostAllocationMethod = "DIRECT" | "EQUAL" | "PROPORTIONAL" | "CUSTOM_KEY"
export type InventoryCostMethod = "FIFO" | "LIFO" | "WEIGHTED_AVERAGE"
export type DepreciationMethod = "STRAIGHT_LINE" | "DECLINING_BALANCE"

export type ReconciliationType = "BANK" | "CASH" | "CUSTOMER" | "SUPPLIER" | "INTERCOMPANY"

export type AnomalyType =
  | "HIGH_EXPENSE"
  | "DUPLICATE_PAYMENT"
  | "DUPLICATE_INVOICE"
  | "UNUSUAL_BANK_TX"
  | "CURRENT_ACCOUNT_SPIKE"
  | "COST_SURGE"
  | "SUSPICIOUS_PAYMENT_BEHAVIOR"
  | "OFF_BUDGET_SPEND"
  | "PROFIT_DROP"

export type AnomalySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"

export const CHECK_NOTE_ALLOWED_TRANSITIONS: Record<CheckNoteStatus, readonly CheckNoteStatus[]> = {
  PORTFOLIO: ["SENT_TO_COLLECTION", "DELIVERED_TO_BANK", "ENDORSED", "COLLECTED", "PAID", "BOUNCED", "RETURNED", "CANCELLED"],
  SENT_TO_COLLECTION: ["DELIVERED_TO_BANK", "COLLECTED", "BOUNCED", "RETURNED", "PORTFOLIO"],
  DELIVERED_TO_BANK: ["COLLECTED", "PAID", "BOUNCED", "RETURNED", "PORTFOLIO"],
  ENDORSED: ["COLLECTED", "PAID", "BOUNCED", "RETURNED"],
  COLLECTED: [],
  PAID: [],
  BOUNCED: ["RETURNED", "COLLECTED", "CANCELLED"],
  RETURNED: ["CANCELLED"],
  CANCELLED: [],
}

export function canTransitionCheckNoteStatus(from: CheckNoteStatus, to: CheckNoteStatus): boolean {
  if (from === to) return false
  const allowed = CHECK_NOTE_ALLOWED_TRANSITIONS[from]
  return Array.isArray(allowed) && allowed.includes(to)
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  ASSET: "Varlık (Aktif)",
  LIABILITY: "Yükümlülük (Pasif)",
  EQUITY: "Öz Kaynak",
  REVENUE: "Gelir",
  EXPENSE: "Gider / Maliyet",
}

export const JOURNAL_TYPE_LABELS: Record<JournalEntryType, string> = {
  MAHSUP: "Mahsup Fişi",
  TAHSILAT: "Tahsilat Fişi",
  TEDIYE: "Tediye Fişi",
  ACILIS: "Açılış Fişi",
  KAPANIS: "Kapanış Fişi",
  OTOMATIK: "Otomatik Muhasebe Fişi",
  TAHAKKUK: "Tahakkuk Kaydı",
  KUR_FARKI: "Kur Farkı Fişi",
  AMORTISMAN: "Amortisman Fişi",
  TERS_KAYIT: "Ters Kayıt / Düzeltme",
  GELECEK_DONEM: "Gelecek Dönem Gelir/Gideri",
}

export const CHECK_NOTE_STATUS_LABELS: Record<CheckNoteStatus, string> = {
  PORTFOLIO: "Portföyde",
  SENT_TO_COLLECTION: "Tahsilata Gönderildi",
  DELIVERED_TO_BANK: "Bankaya Teslim",
  ENDORSED: "Ciro Edildi",
  COLLECTED: "Tahsil Edildi",
  PAID: "Ödendi",
  BOUNCED: "Karşılıksız",
  RETURNED: "İade Edildi",
  CANCELLED: "İptal",
}

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Taslak",
  PENDING_APPROVAL: "Onay Bekliyor",
  APPROVED: "Onaylandı",
  PARTIAL_PAID: "Kısmi Ödendi",
  PAID: "Ödendi",
  OVERDUE: "Gecikmiş",
  CANCELLED: "İptal",
}

export const SUPPORTED_CURRENCIES = ["TRY", "USD", "EUR", "GBP", "CHF"] as const
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]

export function formatMoneyTr(amount: number, currency = "TRY"): string {
  const num = Number.isFinite(amount) ? amount : 0
  const symbolMap: Record<string, string> = {
    TRY: "₺",
    USD: "$",
    EUR: "€",
    GBP: "£",
    CHF: "CHF ",
  }
  const sym = symbolMap[currency.toUpperCase()] ?? `${currency} `
  const formatted = Math.abs(num).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  return `${num < 0 ? "-" : ""}${sym}${formatted}`
}
