/**
 * Notlar ve Yapılacaklar — Kayıt Bağlantı Çözücü (Record Link Resolver)
 *
 * Yalnızca sistemde gerçekten VAR olan kayıt türlerini kapsayan kayıt defteri:
 * - tür → görünen ad, kayıt başlığı/özet çözümü, sayfa URL'i
 * - kullanıcının o kayda erişim kontrolü (rol izni + şube + tedarikçi/partner kiracı izolasyonu)
 * - kayıt seçici (picker) arama servisi
 *
 * Kişisel veriler (telefon, TC kimlik) mevcut KVKK maskeleme kalıbıyla maskelenir.
 */

import { prisma } from "@/lib/db"
import { checkPermission, isSuperAdminUser } from "@/lib/auth/server-permission"
import { maskPhone } from "@/lib/logistics/fleet/constantsAndHelpers"
import {
  LINKABLE_RECORD_META,
  LINKABLE_RECORD_TYPES,
  isValidLinkableRecordType,
} from "./constants"
import type {
  LinkableRecordMeta,
  LinkableRecordType,
  RecordPickerItem,
  ResolvedRecordSummary,
} from "./types"

interface RecordResolverAdapter {
  meta: LinkableRecordMeta
  fetchById: (id: string) => Promise<any | null>
  fetchList: () => Promise<any[]>
  toSummary: (raw: any) => Omit<ResolvedRecordSummary, "exists" | "recordType" | "typeLabel">
  matchesQuery: (raw: any, qLower: string) => boolean
  checkTenantScope?: (raw: any, user: { supplierId?: string | null; partnerCompanyId?: string | null }) => boolean
}

function includesLower(value: unknown, qLower: string): boolean {
  if (value === null || value === undefined) return false
  return String(value).toLowerCase().includes(qLower)
}

const RECORD_ADAPTERS: Record<LinkableRecordType, RecordResolverAdapter> = {
  customer: {
    meta: LINKABLE_RECORD_META.customer,
    fetchById: (id) => prisma.customer.findUnique({ where: { id } }),
    fetchList: () => prisma.customer.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.company || r.name || "İsimsiz Müşteri",
      subtitle: [r.name && r.company ? r.name : null, maskPhone(r.phone)].filter(Boolean).join(" · ") || null,
      code: null,
      status: r.status ?? null,
      url: `/dashboard/customers?id=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.name, q) || includesLower(r.company, q) || includesLower(r.email, q),
  },

  lead: {
    meta: LINKABLE_RECORD_META.lead,
    fetchById: (id) => prisma.lead.findUnique({ where: { id } }),
    fetchList: () => prisma.lead.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.company || r.name || "Potansiyel Müşteri",
      subtitle: [r.source, maskPhone(r.phone)].filter(Boolean).join(" · ") || null,
      code: null,
      status: r.status ?? null,
      url: `/dashboard/leads?id=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.name, q) || includesLower(r.company, q) || includesLower(r.source, q),
  },

  order: {
    meta: LINKABLE_RECORD_META.order,
    fetchById: (id) => prisma.order.findUnique({ where: { id } }),
    fetchList: () => prisma.order.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.orderNumber ? `${r.orderNumber} — ${r.title || "Sipariş"}` : (r.title || "Sipariş"),
      subtitle: r.orderType ?? null,
      code: r.orderNumber ?? null,
      status: r.status ?? null,
      url: `/dashboard/orders?id=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.orderNumber, q) || includesLower(r.title, q) || includesLower(r.description, q),
  },

  project: {
    meta: LINKABLE_RECORD_META.project,
    fetchById: (id) => prisma.project.findUnique({ where: { id } }),
    fetchList: () => prisma.project.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.name || "Proje",
      subtitle: typeof r.progress === "number" ? `İlerleme: %${r.progress}` : null,
      code: null,
      status: r.status ?? null,
      url: `/dashboard/projects?id=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) => includesLower(r.name, q) || includesLower(r.description, q),
  },

  finance: {
    meta: LINKABLE_RECORD_META.finance,
    fetchById: async (id) => {
      const legacy = await prisma.finance.findUnique({ where: { id } }).catch(() => null)
      if (legacy) return legacy
      const inv = await (prisma as any).finInvoice?.findUnique({ where: { id } }).catch(() => null)
      if (inv) return { ...inv, _finKind: "invoice" }
      const ca = await (prisma as any).finCurrentAccount?.findUnique({ where: { id } }).catch(() => null)
      if (ca) return { ...ca, _finKind: "current_account" }
      const chk = await (prisma as any).finCheckNote?.findUnique({ where: { id } }).catch(() => null)
      if (chk) return { ...chk, _finKind: "check_note" }
      return null
    },
    fetchList: async () => {
      const [legacy, invs, cas] = await Promise.all([
        prisma.finance.findMany({ take: 100 }).catch(() => []),
        (prisma as any).finInvoice?.findMany({ take: 50 }).catch(() => []) || [],
        (prisma as any).finCurrentAccount?.findMany({ take: 50 }).catch(() => []) || [],
      ])
      return [
        ...(legacy as any[]),
        ...(invs as any[]).map((x) => ({ ...x, _finKind: "invoice" })),
        ...(cas as any[]).map((x) => ({ ...x, _finKind: "current_account" })),
      ]
    },
    toSummary: (r) => {
      if (r._finKind === "invoice") {
        return {
          recordId: r.id,
          title: `Fatura ${r.invoiceNo} (${r.invoiceType})`,
          subtitle: `${Number(r.grandTotal || 0).toLocaleString("tr-TR")} ${r.currency || "TRY"} · Kalan: ${Number(r.remainingAmount || 0).toLocaleString("tr-TR")}`,
          code: r.invoiceNo ?? null,
          status: r.status ?? null,
          url: `/dashboard/finance/faturalar?id=${encodeURIComponent(r.id)}`,
          branchId: r.branchId ?? null,
        }
      }
      if (r._finKind === "current_account") {
        return {
          recordId: r.id,
          title: `Cari: ${r.title}`,
          subtitle: `${r.code} · Risk Skoru: ${r.riskScore ?? "-"}/100`,
          code: r.code ?? null,
          status: r.riskSegment ?? null,
          url: `/dashboard/finance/cari-hesaplar?id=${encodeURIComponent(r.id)}`,
          branchId: r.branchId ?? null,
        }
      }
      if (r._finKind === "check_note") {
        return {
          recordId: r.id,
          title: `Çek/Senet ${r.instrumentNo}`,
          subtitle: `${Number(r.amount || 0).toLocaleString("tr-TR")} ${r.currency || "TRY"}`,
          code: r.instrumentNo ?? null,
          status: r.status ?? null,
          url: `/dashboard/finance/cek-senet-kredi?id=${encodeURIComponent(r.id)}`,
          branchId: r.branchId ?? null,
        }
      }
      return {
        recordId: r.id,
        title: `${r.category || "Finans"} (${r.type || "KAYIT"})`,
        subtitle: [
          typeof r.amount === "number" ? `${r.amount.toLocaleString("tr-TR")} TL` : null,
          r.description ? String(r.description).slice(0, 60) : null,
        ]
          .filter(Boolean)
          .join(" · ") || null,
        code: null,
        status: r.status ?? null,
        url: `/dashboard/finance?id=${encodeURIComponent(r.id)}`,
        branchId: r.branchId ?? null,
      }
    },
    matchesQuery: (r, q) =>
      includesLower(r.category, q) ||
      includesLower(r.description, q) ||
      includesLower(r.type, q) ||
      includesLower(r.invoiceNo, q) ||
      includesLower(r.title, q) ||
      includesLower(r.code, q),
  },

  product: {
    meta: LINKABLE_RECORD_META.product,
    fetchById: (id) => prisma.product.findUnique({ where: { id } }),
    fetchList: () => prisma.product.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.name || "Ürün",
      subtitle: r.unit ? `Birim: ${r.unit}` : null,
      code: null,
      status: r.isActive === false ? "PASSIVE" : "ACTIVE",
      url: `/dashboard/stok?productId=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) => includesLower(r.name, q) || includesLower(r.description, q),
  },

  inventory_item: {
    meta: LINKABLE_RECORD_META.inventory_item,
    fetchById: (id) => prisma.inventoryItem.findUnique({ where: { id } }),
    fetchList: () => prisma.inventoryItem.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.sku ? `${r.sku} — ${r.name || "Stok Kartı"}` : (r.name || "Stok Kartı"),
      subtitle: r.barcode ? `Barkod: ${r.barcode}` : null,
      code: r.sku ?? null,
      status: r.isActive === false ? "PASSIVE" : "ACTIVE",
      url: `/dashboard/stok?itemId=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.sku, q) || includesLower(r.name, q) || includesLower(r.barcode, q),
  },

  supplier: {
    meta: LINKABLE_RECORD_META.supplier,
    fetchById: (id) => prisma.supplier.findUnique({ where: { id } }),
    fetchList: () => prisma.supplier.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.name || "Tedarikçi",
      subtitle: [r.code, r.city].filter(Boolean).join(" · ") || null,
      code: r.code ?? null,
      status: r.isActive === false ? "PASSIVE" : "ACTIVE",
      url: `/dashboard/satinalma?supplierId=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.name, q) || includesLower(r.code, q) || includesLower(r.taxNumber, q),
    checkTenantScope: (r, user) => {
      if (user.supplierId) return r.id === user.supplierId
      return true
    },
  },

  purchase_order: {
    meta: LINKABLE_RECORD_META.purchase_order,
    fetchById: (id) => prisma.lojistikPurchaseOrder.findUnique({ where: { id } }),
    fetchList: () => prisma.lojistikPurchaseOrder.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.poNumber || "Satın Alma Siparişi",
      subtitle: r.priority ? `Öncelik: ${r.priority}` : null,
      code: r.poNumber ?? null,
      status: r.status ?? null,
      url: `/dashboard/satinalma?poId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.poNumber, q) || includesLower(r.notes, q) || includesLower(r.status, q),
    checkTenantScope: (r, user) => {
      if (user.supplierId) return r.supplierId === user.supplierId
      return true
    },
  },

  rma: {
    meta: LINKABLE_RECORD_META.rma,
    fetchById: (id) => prisma.returnRmaRecord.findUnique({ where: { id } }),
    fetchList: () => prisma.returnRmaRecord.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: [r.rmaNumber, r.customerName || r.orderNumber].filter(Boolean).join(" — ") || "İade / RMA",
      subtitle: r.channelCode ? `Kanal: ${r.channelCode}` : null,
      code: r.rmaNumber ?? null,
      status: r.status ?? null,
      url: `/dashboard/omnichannel?rmaId=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.rmaNumber, q) ||
      includesLower(r.orderNumber, q) ||
      includesLower(r.customerName, q),
  },

  vehicle: {
    meta: LINKABLE_RECORD_META.vehicle,
    fetchById: (id) => prisma.lojistikVehicle.findUnique({ where: { id } }),
    fetchList: () => prisma.lojistikVehicle.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: [r.plate, `${r.brand || ""} ${r.model || ""}`.trim()].filter(Boolean).join(" — ") || "Araç",
      subtitle: [r.code, r.vehicleType].filter(Boolean).join(" · ") || null,
      code: r.plate ?? r.code ?? null,
      status: r.status ?? null,
      url: `/dashboard/filo?vehicleId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.plate, q) ||
      includesLower(r.code, q) ||
      includesLower(r.brand, q) ||
      includesLower(r.model, q),
  },

  shipment: {
    meta: LINKABLE_RECORD_META.shipment,
    fetchById: (id) => prisma.lojistikShipmentTrip.findUnique({ where: { id } }),
    fetchList: () => prisma.lojistikShipmentTrip.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: [r.tripNumber, r.title || r.originLabel].filter(Boolean).join(" — ") || "Sevkiyat",
      subtitle: r.originLabel ?? null,
      code: r.tripNumber ?? null,
      status: r.status ?? null,
      url: `/dashboard/sevkiyat?tripId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.tripNumber, q) || includesLower(r.title, q) || includesLower(r.originLabel, q),
  },

  work_order: {
    meta: LINKABLE_RECORD_META.work_order,
    fetchById: (id) => prisma.uretimWorkOrder.findUnique({ where: { id } }),
    fetchList: () => prisma.uretimWorkOrder.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.workOrderNumber || "Üretim İş Emri",
      subtitle: r.plannedQuantity ? `Plan: ${r.plannedQuantity} ${r.unit || "Adet"}` : null,
      code: r.workOrderNumber ?? null,
      status: r.status ?? null,
      url: `/dashboard/uretim?workOrderId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.workOrderNumber, q) ||
      includesLower(r.sourceDocumentNumber, q) ||
      includesLower(r.notes, q),
  },

  rent_reservation: {
    meta: LINKABLE_RECORD_META.rent_reservation,
    fetchById: (id) => prisma.turizmRentReservation.findUnique({ where: { id } }),
    fetchList: () => prisma.turizmRentReservation.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.reservationNo || "Kiralama Rezervasyonu",
      subtitle: [r.pickupLocationLabel, r.returnLocationLabel].filter(Boolean).join(" → ") || null,
      code: r.reservationNo ?? null,
      status: r.status ?? null,
      url: `/dashboard/arac-kiralama?reservationId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.reservationNo, q) ||
      includesLower(r.pickupLocationLabel, q) ||
      includesLower(r.returnLocationLabel, q),
    checkTenantScope: (r, user) => {
      if (user.partnerCompanyId) {
        return r.partnerCompanyId === user.partnerCompanyId || r.ownerCompanyId === user.partnerCompanyId
      }
      return true
    },
  },

  hotel_reservation: {
    meta: LINKABLE_RECORD_META.hotel_reservation,
    fetchById: (id) => prisma.turizmHotelReservation.findUnique({ where: { id } }),
    fetchList: () => prisma.turizmHotelReservation.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.reservationNo || "Otel Rezervasyonu",
      subtitle: r.boardType ? `Pansiyon: ${r.boardType}` : null,
      code: r.reservationNo ?? null,
      status: r.status ?? null,
      url: `/dashboard/otel?reservationId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.reservationNo, q) || includesLower(r.voucherNo, q) || includesLower(r.notes, q),
    checkTenantScope: (r, user) => {
      if (user.partnerCompanyId) {
        return r.partnerCompanyId === user.partnerCompanyId
      }
      return true
    },
  },

  tour_booking: {
    meta: LINKABLE_RECORD_META.tour_booking,
    fetchById: (id) => prisma.turizmTourBooking.findUnique({ where: { id } }),
    fetchList: () => prisma.turizmTourBooking.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: [r.bookingNo, r.groupName].filter(Boolean).join(" — ") || "Tur Rezervasyonu",
      subtitle: r.bookingType ?? null,
      code: r.bookingNo ?? null,
      status: r.status ?? null,
      url: `/dashboard/tur?bookingId=${encodeURIComponent(r.id)}`,
      branchId: r.branchId ?? null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.bookingNo, q) || includesLower(r.groupName, q) || includesLower(r.notes, q),
    checkTenantScope: (r, user) => {
      if (user.partnerCompanyId) {
        return r.partnerCompanyId === user.partnerCompanyId
      }
      return true
    },
  },

  partner_company: {
    meta: LINKABLE_RECORD_META.partner_company,
    fetchById: (id) => prisma.turizmPartnerCompany.findUnique({ where: { id } }),
    fetchList: () => prisma.turizmPartnerCompany.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.name || "Partner Firma",
      subtitle: [r.code, r.city].filter(Boolean).join(" · ") || null,
      code: r.code ?? null,
      status: r.status ?? null,
      url: `/dashboard/partner-agi?companyId=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.name, q) || includesLower(r.code, q) || includesLower(r.city, q),
    checkTenantScope: (r, user) => {
      if (user.partnerCompanyId) return r.id === user.partnerCompanyId
      return true
    },
  },

  support_ticket: {
    meta: LINKABLE_RECORD_META.support_ticket,
    fetchById: (id) => prisma.supportTicket.findUnique({ where: { id } }),
    fetchList: () => prisma.supportTicket.findMany({ take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.title || "Destek Talebi",
      subtitle: [r.category, r.priority].filter(Boolean).join(" · ") || null,
      code: null,
      status: r.status ?? null,
      url: `/dashboard/support-tickets?id=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.title, q) || includesLower(r.description, q) || includesLower(r.category, q),
  },

  user: {
    meta: LINKABLE_RECORD_META.user,
    fetchById: (id) => prisma.user.findUnique({ where: { id } }),
    fetchList: () => prisma.user.findMany({ where: { isActive: true }, take: 200 }),
    toSummary: (r) => ({
      recordId: r.id,
      title: r.fullName || r.username || "Personel",
      subtitle: [r.department, r.position].filter(Boolean).join(" · ") || null,
      code: r.username ?? null,
      status: r.isActive === false ? "PASSIVE" : "ACTIVE",
      url: `/dashboard/users?id=${encodeURIComponent(r.id)}`,
      branchId: null,
    }),
    matchesQuery: (r, q) =>
      includesLower(r.fullName, q) ||
      includesLower(r.username, q) ||
      includesLower(r.department, q) ||
      includesLower(r.position, q),
  },
}

/**
 * Tek bir kaydın başlık, URL ve özet bilgilerini çözer.
 */
export async function resolveRecordSummary(
  recordType: LinkableRecordType | string | null | undefined,
  recordId: string | null | undefined
): Promise<ResolvedRecordSummary | null> {
  if (!recordType || !recordId || !isValidLinkableRecordType(recordType)) {
    return null
  }
  const adapter = RECORD_ADAPTERS[recordType]
  try {
    const raw = await adapter.fetchById(recordId)
    if (!raw) {
      return {
        recordType,
        recordId,
        typeLabel: adapter.meta.label,
        title: `${adapter.meta.label} (#${recordId.slice(0, 8)})`,
        url: adapter.meta.baseUrl,
        exists: false,
      }
    }
    const base = adapter.toSummary(raw)
    return {
      ...base,
      recordType,
      typeLabel: adapter.meta.label,
      exists: true,
    }
  } catch (err) {
    console.warn(`[RecordLinkResolver] ${recordType}:${recordId} çözülemedi:`, err)
    return null
  }
}

/**
 * Birden fazla (recordType, recordId) çiftini tekilleştirerek çözer.
 */
export async function resolveRecordSummariesBatch(
  refs: Array<{ recordType?: string | null; recordId?: string | null }>
): Promise<Map<string, ResolvedRecordSummary>> {
  const result = new Map<string, ResolvedRecordSummary>()
  const uniquePairs = new Map<string, { recordType: LinkableRecordType; recordId: string }>()

  for (const ref of refs) {
    if (!ref.recordType || !ref.recordId || !isValidLinkableRecordType(ref.recordType)) continue
    const key = `${ref.recordType}:${ref.recordId}`
    if (!uniquePairs.has(key)) {
      uniquePairs.set(key, { recordType: ref.recordType, recordId: ref.recordId })
    }
  }

  await Promise.all(
    Array.from(uniquePairs.entries()).map(async ([key, { recordType, recordId }]) => {
      const summary = await resolveRecordSummary(recordType, recordId)
      if (summary) result.set(key, summary)
    })
  )

  return result
}

/**
 * Kullanıcının belirli bir kayıt türüne ve kayda erişip erişemediğini doğrular.
 * Kontrol sırası: Super Admin -> Modül okuma izni -> Harici kiracı izolasyonu -> Şube kapsamı.
 */
export async function canUserAccessRecord(
  userId: string,
  branchId: string | undefined,
  recordType: LinkableRecordType | string,
  recordId: string
): Promise<boolean> {
  if (!isValidLinkableRecordType(recordType) || !recordId) return false

  if (await isSuperAdminUser(userId)) {
    return true
  }

  // Kullanıcı kendi personel kartına erişebilir
  if (recordType === "user" && recordId === userId) {
    return true
  }

  const adapter = RECORD_ADAPTERS[recordType]
  const hasModuleRead = await checkPermission(
    userId,
    branchId,
    adapter.meta.permissionResource,
    "read"
  )
  if (!hasModuleRead) {
    return false
  }

  try {
    const [user, raw] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      adapter.fetchById(recordId),
    ])
    if (!raw) return false

    // Harici Tedarikçi veya Partner kullanıcı izolasyonu
    if (user?.supplierId || user?.partnerCompanyId) {
      if (adapter.checkTenantScope) {
        return adapter.checkTenantScope(raw, user)
      }
      return false
    }

    // Şube kapsamı kontrolü (kayıt branchId taşıyorsa kullanıcının o şubede rolü olmalı)
    if (raw.branchId) {
      const hasAllBranches = await checkPermission(
        userId,
        branchId,
        adapter.meta.permissionResource,
        "view_all_branches"
      )
      if (!hasAllBranches) {
        const userBranches = await prisma.userBranchRole.findMany({ where: { userId } })
        if (userBranches.length > 0 && !userBranches.some((ub: any) => ub.branchId === raw.branchId)) {
          return false
        }
      }
    }

    return true
  } catch {
    return false
  }
}

/**
 * Kullanıcının erişebildiği bağlanabilir kayıt türlerini döndürür.
 */
export async function getAccessibleRecordTypesForUser(
  userId: string,
  branchId?: string
): Promise<LinkableRecordMeta[]> {
  if (await isSuperAdminUser(userId)) {
    return LINKABLE_RECORD_TYPES.map((t) => LINKABLE_RECORD_META[t])
  }

  const user = await prisma.user.findUnique({ where: { id: userId } })
  const allowed: LinkableRecordMeta[] = []

  for (const type of LINKABLE_RECORD_TYPES) {
    const meta = LINKABLE_RECORD_META[type]
    if (user?.supplierId && type !== "supplier" && type !== "purchase_order") continue
    if (
      user?.partnerCompanyId &&
      type !== "partner_company" &&
      type !== "rent_reservation" &&
      type !== "hotel_reservation" &&
      type !== "tour_booking"
    ) {
      continue
    }
    const ok = await checkPermission(userId, branchId, meta.permissionResource, "read")
    if (ok) allowed.push(meta)
  }

  return allowed
}

/**
 * Kayıt Seçici (Record Picker) arama servisi.
 * Kullanıcının yetkili olduğu türler içinde arama yapar ve maskeli özet döndürür.
 */
export async function searchLinkableRecords(params: {
  userId: string
  branchId?: string
  query?: string
  types?: LinkableRecordType[]
  limit?: number
}): Promise<RecordPickerItem[]> {
  const limit = Math.max(1, Math.min(params.limit ?? 25, 100))
  const qLower = (params.query || "").trim().toLowerCase()

  const accessibleTypes = await getAccessibleRecordTypesForUser(params.userId, params.branchId)
  const accessibleSet = new Set(accessibleTypes.map((m) => m.type))

  const targetTypes =
    params.types && params.types.length > 0
      ? params.types.filter((t) => accessibleSet.has(t))
      : accessibleTypes.map((m) => m.type)

  if (targetTypes.length === 0) return []

  const isSuper = await isSuperAdminUser(params.userId)
  const [user, userBranches] = await Promise.all([
    prisma.user.findUnique({ where: { id: params.userId } }),
    isSuper ? Promise.resolve([]) : prisma.userBranchRole.findMany({ where: { userId: params.userId } }),
  ])
  const userBranchIds = new Set(userBranches.map((ub: any) => ub.branchId))

  const results: RecordPickerItem[] = []
  const perTypeCap = targetTypes.length === 1 ? limit : Math.max(4, Math.ceil(limit / Math.min(targetTypes.length, 6)))

  for (const type of targetTypes) {
    if (results.length >= limit) break
    const adapter = RECORD_ADAPTERS[type]
    try {
      const rows = await adapter.fetchList()
      let addedForType = 0
      for (const raw of rows) {
        if (results.length >= limit || addedForType >= perTypeCap) break

        // Harici kiracı izolasyonu
        if (!isSuper && (user?.supplierId || user?.partnerCompanyId)) {
          if (!adapter.checkTenantScope || !adapter.checkTenantScope(raw, user)) continue
        }

        // Şube izolasyonu
        if (!isSuper && raw.branchId && userBranchIds.size > 0 && !userBranchIds.has(raw.branchId)) {
          continue
        }

        if (qLower && !adapter.matchesQuery(raw, qLower)) continue

        const summary = adapter.toSummary(raw)
        results.push({
          recordType: type,
          recordId: summary.recordId,
          typeLabel: adapter.meta.label,
          title: summary.title,
          subtitle: summary.subtitle ?? null,
          code: summary.code ?? null,
          status: summary.status ?? null,
          url: summary.url,
        })
        addedForType++
      }
    } catch (err) {
      console.warn(`[RecordPicker] ${type} araması atlandı:`, err)
    }
  }

  return results
}
