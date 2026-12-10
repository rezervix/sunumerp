/**
 * Notlar ve Yapılacaklar — Saf (İstemci-Güvenli) Sabitler, Etiketler ve Yardımcılar
 *
 * Renkler için sabit hex/px kullanılmaz; yalnızca tema token adları kullanılır.
 */

import type {
  LinkableRecordMeta,
  LinkableRecordType,
  NoteContentFormat,
  NoteSharePermission,
  NoteShareTargetType,
  NoteTemplateDTO,
  NoteVisibility,
  RenderedTemplateResult,
  TaskDependencyType,
  TaskPriority,
  TaskStatusCategory,
  TaskVisibility,
  ThemeColorToken,
} from "./types"

export const NOTE_VISIBILITIES: readonly NoteVisibility[] = [
  "private",
  "shared",
  "role",
  "department",
  "branch",
  "workspace",
] as const

export const NOTE_VISIBILITY_LABELS: Record<NoteVisibility, string> = {
  private: "Özel (Sadece Ben)",
  shared: "Seçili Kişiler",
  role: "Rol Bazlı",
  department: "Departman Bazlı",
  branch: "Şube İçi",
  workspace: "Tüm Çalışma Alanı",
}

export const NOTE_CONTENT_FORMATS: readonly NoteContentFormat[] = [
  "rich_text",
  "markdown",
  "plain",
  "html",
] as const

export const NOTE_SHARE_TARGET_TYPES: readonly NoteShareTargetType[] = [
  "user",
  "role",
  "department",
] as const

export const NOTE_SHARE_PERMISSIONS: readonly NoteSharePermission[] = [
  "view",
  "comment",
  "edit",
  "manage",
] as const

export const NOTE_SHARE_PERMISSION_LABELS: Record<NoteSharePermission, string> = {
  view: "Görüntüleme",
  comment: "Yorum Yapma",
  edit: "Düzenleme",
  manage: "Yönetim & Paylaşım",
}

export const TASK_PRIORITIES: readonly TaskPriority[] = [
  "low",
  "medium",
  "high",
  "urgent",
] as const

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Düşük",
  medium: "Orta",
  high: "Yüksek",
  urgent: "Acil",
}

export const TASK_PRIORITY_TOKENS: Record<TaskPriority, ThemeColorToken> = {
  low: "muted",
  medium: "info",
  high: "warning",
  urgent: "destructive",
}

export const TASK_STATUS_CATEGORIES: readonly TaskStatusCategory[] = [
  "todo",
  "in_progress",
  "waiting",
  "done",
  "cancelled",
] as const

export const TASK_VISIBILITIES: readonly TaskVisibility[] = [
  "private",
  "shared",
  "department",
  "workspace",
] as const

export const TASK_DEPENDENCY_TYPES: readonly TaskDependencyType[] = [
  "finish_to_start",
  "start_to_start",
  "finish_to_finish",
  "start_to_finish",
] as const

export const TASK_DEPENDENCY_LABELS: Record<TaskDependencyType, string> = {
  finish_to_start: "Bitişte Başla (FS)",
  start_to_start: "Başlangıçta Başla (SS)",
  finish_to_finish: "Bitişte Bitir (FF)",
  start_to_finish: "Başlangıçta Bitir (SF)",
}

export const THEME_COLOR_TOKENS: readonly ThemeColorToken[] = [
  "primary",
  "secondary",
  "accent",
  "muted",
  "destructive",
  "info",
  "success",
  "warning",
] as const

/**
 * Sistemde gerçekten mevcut olan bağlanabilir kayıt türleri meta kayıt defteri.
 */
export const LINKABLE_RECORD_META: Record<LinkableRecordType, LinkableRecordMeta> = {
  customer: {
    type: "customer",
    label: "Müşteri",
    pluralLabel: "Müşteriler",
    permissionResource: "customers",
    category: "crm",
    baseUrl: "/dashboard/customers",
  },
  lead: {
    type: "lead",
    label: "Potansiyel Müşteri (Lead)",
    pluralLabel: "Potansiyel Müşteriler",
    permissionResource: "leads",
    category: "crm",
    baseUrl: "/dashboard/leads",
  },
  order: {
    type: "order",
    label: "Sipariş",
    pluralLabel: "Siparişler",
    permissionResource: "orders",
    category: "crm",
    baseUrl: "/dashboard/orders",
  },
  project: {
    type: "project",
    label: "Proje",
    pluralLabel: "Projeler",
    permissionResource: "projects",
    category: "crm",
    baseUrl: "/dashboard/projects",
  },
  finance: {
    type: "finance",
    label: "Finans / Fatura Kaydı",
    pluralLabel: "Finans Kayıtları",
    permissionResource: "financial",
    category: "finans",
    baseUrl: "/dashboard/financial",
  },
  product: {
    type: "product",
    label: "Ürün",
    pluralLabel: "Ürünler",
    permissionResource: "stok",
    category: "lojistik",
    baseUrl: "/dashboard/stok",
  },
  inventory_item: {
    type: "inventory_item",
    label: "Stok Kartı",
    pluralLabel: "Stok Kartları",
    permissionResource: "stok",
    category: "lojistik",
    baseUrl: "/dashboard/stok",
  },
  supplier: {
    type: "supplier",
    label: "Tedarikçi",
    pluralLabel: "Tedarikçiler",
    permissionResource: "lojistik_tedarikci",
    category: "lojistik",
    baseUrl: "/dashboard/satinalma",
  },
  purchase_order: {
    type: "purchase_order",
    label: "Satın Alma Siparişi",
    pluralLabel: "Satın Alma Siparişleri",
    permissionResource: "lojistik_tedarikci",
    category: "lojistik",
    baseUrl: "/dashboard/satinalma",
  },
  rma: {
    type: "rma",
    label: "İade / RMA",
    pluralLabel: "İadeler (RMA)",
    permissionResource: "lojistik_iade",
    category: "lojistik",
    baseUrl: "/dashboard/omnichannel",
  },
  vehicle: {
    type: "vehicle",
    label: "Araç",
    pluralLabel: "Araçlar",
    permissionResource: "lojistik_filo",
    category: "lojistik",
    baseUrl: "/dashboard/filo",
  },
  shipment: {
    type: "shipment",
    label: "Sevkiyat / Sefer",
    pluralLabel: "Sevkiyatlar",
    permissionResource: "lojistik_sevkiyat_rota",
    category: "lojistik",
    baseUrl: "/dashboard/sevkiyat",
  },
  work_order: {
    type: "work_order",
    label: "Üretim İş Emri",
    pluralLabel: "Üretim İş Emirleri",
    permissionResource: "uretim_is_emri",
    category: "uretim",
    baseUrl: "/dashboard/uretim",
  },
  rent_reservation: {
    type: "rent_reservation",
    label: "Araç Kiralama Rezervasyonu",
    pluralLabel: "Kiralama Rezervasyonları",
    permissionResource: "turizm_rentacar",
    category: "turizm",
    baseUrl: "/dashboard/arac-kiralama",
  },
  hotel_reservation: {
    type: "hotel_reservation",
    label: "Otel Rezervasyonu",
    pluralLabel: "Otel Rezervasyonları",
    permissionResource: "turizm_otel",
    category: "turizm",
    baseUrl: "/dashboard/otel",
  },
  tour_booking: {
    type: "tour_booking",
    label: "Tur Rezervasyonu",
    pluralLabel: "Tur Rezervasyonları",
    permissionResource: "turizm_tur",
    category: "turizm",
    baseUrl: "/dashboard/tur",
  },
  partner_company: {
    type: "partner_company",
    label: "B2B Partner Firma",
    pluralLabel: "Partner Firmalar",
    permissionResource: "turizm_b2b",
    category: "turizm",
    baseUrl: "/dashboard/partner-agi",
  },
  support_ticket: {
    type: "support_ticket",
    label: "Destek Talebi",
    pluralLabel: "Destek Talepleri",
    permissionResource: "dashboard",
    category: "genel",
    baseUrl: "/dashboard/support-tickets",
  },
  user: {
    type: "user",
    label: "Personel",
    pluralLabel: "Personel",
    permissionResource: "users",
    category: "genel",
    baseUrl: "/dashboard/users",
  },
}

export const LINKABLE_RECORD_TYPES = Object.keys(
  LINKABLE_RECORD_META
) as LinkableRecordType[]

export function isValidLinkableRecordType(value: unknown): value is LinkableRecordType {
  return typeof value === "string" && value in LINKABLE_RECORD_META
}

export function isValidNoteVisibility(value: unknown): value is NoteVisibility {
  return typeof value === "string" && (NOTE_VISIBILITIES as readonly string[]).includes(value)
}

export function isValidNoteContentFormat(value: unknown): value is NoteContentFormat {
  return typeof value === "string" && (NOTE_CONTENT_FORMATS as readonly string[]).includes(value)
}

export function isValidTaskPriority(value: unknown): value is TaskPriority {
  return typeof value === "string" && (TASK_PRIORITIES as readonly string[]).includes(value)
}

export function isValidTaskDependencyType(value: unknown): value is TaskDependencyType {
  return typeof value === "string" && (TASK_DEPENDENCY_TYPES as readonly string[]).includes(value)
}

/**
 * Türkçe karakter uyumlu slug üretici.
 */
export function slugifyTr(input: string): string {
  const trMap: Record<string, string> = {
    ç: "c",
    Ç: "c",
    ğ: "g",
    Ğ: "g",
    ı: "i",
    İ: "i",
    ö: "o",
    Ö: "o",
    ş: "s",
    Ş: "s",
    ü: "u",
    Ü: "u",
  }
  return input
    .replace(/[çÇğĞıİöÖşŞüÜ]/g, (ch) => trMap[ch] || ch)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
}

/**
 * Metin içinden @kullanici_adi etiketlerini çıkarır (HTML etiketlerinden arındırarak).
 */
export function extractMentionUsernames(content: string): string[] {
  if (!content) return []
  const stripped = content.replace(/<[^>]+>/g, " ")
  const matches = stripped.match(/(^|[\s(>])@([a-zA-Z0-9._-]{2,40})/g)
  if (!matches) return []
  const set = new Set<string>()
  for (const m of matches) {
    const username = m.replace(/^[^@]*@/, "").trim().toLowerCase()
    if (username) set.add(username)
  }
  return Array.from(set)
}

/**
 * Şablon içeriğindeki `{{parametre}}` yer tutucularını verilen değerlerle doldurur.
 */
export function renderNoteTemplate(
  template: Pick<NoteTemplateDTO, "titleTemplate" | "contentTemplate" | "contentFormat" | "variables">,
  values: Record<string, string | undefined | null>
): RenderedTemplateResult {
  const resolved: Record<string, string> = {}
  const missingVariables: string[] = []

  for (const v of template.variables || []) {
    const raw = values[v.key]
    const trimmed = typeof raw === "string" ? raw.trim() : ""
    if (trimmed) {
      resolved[v.key] = trimmed
    } else if (v.defaultValue) {
      resolved[v.key] = v.defaultValue
    } else {
      if (v.required) missingVariables.push(v.key)
      resolved[v.key] = ""
    }
  }

  for (const [k, val] of Object.entries(values)) {
    if (!(k in resolved) && typeof val === "string") {
      resolved[k] = val
    }
  }

  const replaceTokens = (text: string) =>
    text.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => {
      return resolved[key] !== undefined ? resolved[key] : ""
    })

  return {
    title: replaceTokens(template.titleTemplate).trim(),
    content: replaceTokens(template.contentTemplate),
    contentFormat: template.contentFormat || "rich_text",
    missingVariables,
  }
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function toIsoStringOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null
  if (typeof value === "string") return value
  return value.toISOString()
}

export function toIsoString(value: Date | string | null | undefined): string {
  if (!value) return new Date().toISOString()
  if (typeof value === "string") return value
  return value.toISOString()
}

/**
 * Metin içinde geçen olası 11 haneli TC Kimlik Numaralarını KVKK maskeleme kalıbıyla maskeler.
 */
export function maskSensitiveInlineText(text: string | null | undefined): string {
  if (!text) return ""
  return text.replace(/\b([1-9]\d{10})\b/g, (tc) => `${tc.slice(0, 3)}*****${tc.slice(-3)}`)
}
