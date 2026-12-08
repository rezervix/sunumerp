/**
 * İstemci Sayfa Kayıt Bağlamı Köprüsü (Saf İstemci Yardımcı — sunucu importu yok)
 *
 * - Herhangi bir ERP kayıt sayfasında `<RecordContextPanel>` veya detay modalı açıldığında
 *   aktif kaydı bildirir; Hızlı Erişim Çekmecesi yeni not/görev oluştururken bu kaydı
 *   otomatik olarak bağlam (recordType + recordId + label) şeklinde doldurur.
 * - Açık bir kayıt detayı yoksa mevcut pathname'e göre varsayılan kayıt türünü belirler.
 */

import type { LinkableRecordType } from "./types"

export interface ActivePageRecordContext {
  recordType: LinkableRecordType
  recordId: string | null
  recordLabel: string | null
  pathname?: string
}

const CONTEXT_EVENT = "sunum-erp:notes-tasks-page-context"
let currentContext: ActivePageRecordContext | null = null

export const ROUTE_TO_RECORD_TYPE: Array<{ prefix: string; recordType: LinkableRecordType; moduleLabel: string }> = [
  { prefix: "/dashboard/customers", recordType: "customer", moduleLabel: "Müşteriler" },
  { prefix: "/dashboard/orders", recordType: "order", moduleLabel: "Siparişler" },
  { prefix: "/dashboard/finance", recordType: "finance", moduleLabel: "Finans / Fatura" },
  { prefix: "/dashboard/financial", recordType: "finance", moduleLabel: "Finans / Fatura" },
  { prefix: "/dashboard/filo", recordType: "vehicle", moduleLabel: "Filo & Araçlar" },
  { prefix: "/dashboard/sevkiyat", recordType: "shipment", moduleLabel: "Sevkiyat & Sefer" },
  { prefix: "/dashboard/satinalma", recordType: "purchase_order", moduleLabel: "Satın Alma / PO" },
  { prefix: "/dashboard/omnichannel", recordType: "rma", moduleLabel: "İade & RMA" },
  { prefix: "/dashboard/uretim/is-emirleri", recordType: "work_order", moduleLabel: "Üretim İş Emirleri" },
  { prefix: "/dashboard/arac-kiralama", recordType: "rent_reservation", moduleLabel: "Araç Kiralama" },
  { prefix: "/dashboard/otel", recordType: "hotel_reservation", moduleLabel: "Otel Rezervasyonları" },
  { prefix: "/dashboard/tur", recordType: "tour_booking", moduleLabel: "Tur Rezervasyonları" },
  { prefix: "/dashboard/projects", recordType: "project", moduleLabel: "Projeler" },
  { prefix: "/dashboard/leads", recordType: "lead", moduleLabel: "Müşteri Adayları" },
  { prefix: "/dashboard/support-tickets", recordType: "support_ticket", moduleLabel: "Destek Talepleri" },
  { prefix: "/dashboard/branches", recordType: "branch", moduleLabel: "Şubeler" },
  { prefix: "/dashboard/stok", recordType: "stock_item", moduleLabel: "Stok Kartları" },
]

export function inferRecordTypeFromPathname(pathname: string | null | undefined): {
  recordType: LinkableRecordType
  moduleLabel: string
} | null {
  if (!pathname) return null
  for (const item of ROUTE_TO_RECORD_TYPE) {
    if (pathname === item.prefix || pathname.startsWith(`${item.prefix}/`)) {
      return { recordType: item.recordType, moduleLabel: item.moduleLabel }
    }
  }
  return null
}

export function publishActiveRecordContext(ctx: ActivePageRecordContext | null): void {
  currentContext = ctx
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(CONTEXT_EVENT, { detail: ctx }))
  }
}

export function getActiveRecordContext(): ActivePageRecordContext | null {
  return currentContext
}

export function subscribeActiveRecordContext(
  listener: (ctx: ActivePageRecordContext | null) => void
): () => void {
  if (typeof window === "undefined") return () => {}
  const handler = (ev: Event) => {
    const ce = ev as CustomEvent<ActivePageRecordContext | null>
    listener(ce.detail ?? null)
  }
  window.addEventListener(CONTEXT_EVENT, handler)
  return () => window.removeEventListener(CONTEXT_EVENT, handler)
}
