/**
 * Takvim Modülü — Parça 2 Saf Tipler ve Sabitler (İstemci + Sunucu Güvenli)
 */

import type {
  CalendarAttendeeDTO,
  CalendarColorKey,
  CalendarEventOccurrence,
  CalendarResourceType,
} from "./types"

// ── A) Yetki ve Delegasyon ──
export type CalendarShareLevel = "free_busy" | "view_details" | "edit" | "delegate"
export type CalendarShareTargetType = "user" | "role" | "department"

export const CALENDAR_SHARE_LEVEL_META: Record<
  CalendarShareLevel,
  { label: string; description: string; rank: number }
> = {
  free_busy: {
    label: "Yalnızca Meşgul / Müsait",
    description: "Etkinlik başlığı ve detayı gizlenir; yalnızca zaman bloğu görünür.",
    rank: 1,
  },
  view_details: {
    label: "Etkinlik Detaylarını Gör",
    description: "Özel olmayan etkinliklerin tüm detaylarını salt okunur görüntüler.",
    rank: 2,
  },
  edit: {
    label: "Düzenle (Asistan / Editör)",
    description: "Takvim sahibi adına etkinlik oluşturabilir, taşıyabilir ve düzenleyebilir.",
    rank: 3,
  },
  delegate: {
    label: "Delege (Tam Yetkili Asistan)",
    description: "Sahibi adına davetlere yanıt verir; izin verildiyse özel etkinlikleri de görür.",
    rank: 4,
  },
}

export interface CalendarShareDTO {
  id: string
  branchId: string
  ownerUserId: string
  ownerName?: string
  targetType: CalendarShareTargetType
  targetUserId: string | null
  targetUserName?: string | null
  targetRoleName: string | null
  targetDepartment: string | null
  level: CalendarShareLevel
  canViewPrivate: boolean
  isAssistant: boolean
  displayColorKey: CalendarColorKey | null
  isVisibleInSidebar: boolean
  createdAt?: string
}

// ── B) Davet, Yanıt & Onay Akışı ──
export type CalendarApprovalStatus = "approved" | "pending_approval" | "rejected"
export type CalendarApprovalRuleType = "owner_non_delegate" | "resource" | "category"

export interface CalendarApprovalRuleDTO {
  id: string
  branchId: string
  name: string
  ruleType: CalendarApprovalRuleType
  targetOwnerId: string | null
  targetResourceId: string | null
  targetCategoryId: string | null
  approverUserId: string | null
  approverRoleName: string | null
  isActive: boolean
}

export interface ExtendedAttendeeDTO extends CalendarAttendeeDTO {
  rsvpToken?: string | null
  rsvpUrl?: string | null
  proposedStartDate?: string | null
  proposedEndDate?: string | null
  proposedNote?: string | null
  invitedAt?: string | null
}

// ── C) Hatırlatıcılar ──
export type CalendarReminderChannel = "in_app" | "web_push" | "email" | "sms"
export type CalendarReminderStatus = "pending" | "sent" | "snoozed" | "dismissed"

export interface CalendarReminderDTO {
  id: string
  branchId: string
  eventId: string
  eventTitle?: string
  eventStartDate?: string
  userId: string
  minutesBefore: number
  channels: CalendarReminderChannel[]
  status: CalendarReminderStatus
  snoozeUntil: string | null
  lastSentOccurrenceDate: string | null
  sentAt: string | null
}

export const REMINDER_PRESET_MINUTES = [
  { minutes: 5, label: "5 dakika önce" },
  { minutes: 10, label: "10 dakika önce" },
  { minutes: 15, label: "15 dakika önce" },
  { minutes: 30, label: "30 dakika önce" },
  { minutes: 60, label: "1 saat önce" },
  { minutes: 120, label: "2 saat önce" },
  { minutes: 1440, label: "1 gün önce" },
] as const

// ── D) Müsaitlik (Zamanlama) Asistanı ──
export interface AvailabilitySlotDTO {
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  ymd: string
  startHm: string
  endHm: string
  score: number
  rankLabel: string
  allWithinWorkingHours: boolean
  notes: string[]
}

export interface ParticipantBusySegment {
  startMinute: number // 0..1440 (görüntüleyen TZ'de)
  endMinute: number
  kind: "busy" | "outside_hours" | "leave" | "holiday"
  label: string
}

export interface ParticipantBusyRowDTO {
  id: string
  kind: "user" | "resource"
  name: string
  timezone: string
  segments: ParticipantBusySegment[]
}

// ── E) Toplantı Şablonları ──
export interface TemplateAgendaPreset {
  title: string
  durationMinutes: number
  isActionItem?: boolean
}

export interface CalendarMeetingTemplateDTO {
  id: string
  branchId: string | null
  ownerId: string | null
  scope: "personal" | "shared"
  name: string
  defaultTitle: string
  durationMinutes: number
  categoryId: string | null
  defaultResourceIds: string[]
  defaultAttendees: Array<{ userId?: string | null; email?: string | null; displayName?: string; role: "required" | "optional" }>
  defaultReminders: Array<{ minutesBefore: number; channels: CalendarReminderChannel[] }>
  agendaItems: TemplateAgendaPreset[]
  relatedType: string | null
  descriptionTemplate: string | null
  linkedNoteTemplateId: string | null
  isActive: boolean
}

export function renderMeetingTemplateVariables(
  templateText: string | null | undefined,
  vars: Record<string, string | null | undefined>
): string {
  if (!templateText) return ""
  return templateText.replace(/\{([a-zA-Z0-9_çğıöşüÇĞİÖŞÜ]+)\}/g, (match, key) => {
    const k = String(key).toLowerCase()
    const found = vars[k] ?? vars[key]
    return found !== undefined && found !== null && found !== "" ? found : match
  })
}

// ── F) Gündem ve Aksiyonlar ──
export interface CalendarAgendaItemDTO {
  id: string
  eventId: string
  sortOrder: number
  title: string
  durationMinutes: number
  notes: string | null
  isActionItem: boolean
  assigneeUserId: string | null
  assigneeName?: string | null
  dueDate: string | null
  linkedTodoId: string | null
  isCompleted: boolean
}

// ── G) Otomatik Modül Senkronu ──
export type CalendarSyncModuleKey =
  | "todo"
  | "order"
  | "finance"
  | "purchase_order"
  | "shipment"
  | "vehicle_doc"
  | "vehicle_maintenance"
  | "rma"
  | "leave"
  | "rent_reservation"
  | "hotel_reservation"
  | "tour_booking"

export interface CalendarSyncModuleMeta {
  key: CalendarSyncModuleKey
  label: string
  description: string
  relatedType: string
  supportsWriteBack: boolean
  writeBackWarning?: string
  defaultColorKey: CalendarColorKey
}

/** Yalnızca Sunum ERP keşif özetinde gerçekte VAR olan modüller */
export const AUTO_SYNC_MODULES_CATALOG: CalendarSyncModuleMeta[] = [
  {
    key: "todo",
    label: "Görev Bitiş / Hatırlatma",
    description: "Yapılacaklar (Todo) bitiş tarihlerini takvime yansıtır.",
    relatedType: "todo",
    supportsWriteBack: true,
    writeBackWarning: "Görevin bitiş tarihi (dueDate) güncellenecek.",
    defaultColorKey: "indigo",
  },
  {
    key: "order",
    label: "Sipariş Teslimat Tarihi",
    description: "Siparişlerin teslimat tarihlerini takvime yansıtır.",
    relatedType: "order",
    supportsWriteBack: true,
    writeBackWarning: "Siparişin teslimat tarihi (deliveryDate) güncellenecek.",
    defaultColorKey: "teal",
  },
  {
    key: "finance",
    label: "Fatura / Finans Vadesi",
    description: "Tahsilat ve ödeme vadelerini takvime yansıtır.",
    relatedType: "finance",
    supportsWriteBack: false,
    defaultColorKey: "ok",
  },
  {
    key: "purchase_order",
    label: "Satın Alma / Tedarikçi Teslimi",
    description: "Beklenen satın alma teslim tarihlerini yansıtır.",
    relatedType: "purchase_order",
    supportsWriteBack: false,
    defaultColorKey: "warn",
  },
  {
    key: "shipment",
    label: "Sevkiyat / Sefer Planı",
    description: "Lojistik sefer çıkış ve tahmini varış tarihlerini yansıtır.",
    relatedType: "shipment",
    supportsWriteBack: false,
    defaultColorKey: "teal",
  },
  {
    key: "vehicle_doc",
    label: "Araç Belge / Sigorta Vadesi",
    description: "Filo araç muayene, kasko ve trafik sigortası bitiş tarihleri.",
    relatedType: "vehicle",
    supportsWriteBack: false,
    defaultColorKey: "bad",
  },
  {
    key: "vehicle_maintenance",
    label: "Araç Bakım Planı & İş Emri",
    description: "Filo periyodik bakım ve servis tarihleri.",
    relatedType: "vehicle",
    supportsWriteBack: false,
    defaultColorKey: "warn",
  },
  {
    key: "rma",
    label: "İade (RMA) Süre Dolumu",
    description: "Açık iade taleplerinin SLA / işlem süresi bitişleri.",
    relatedType: "rma",
    supportsWriteBack: false,
    defaultColorKey: "rose",
  },
  {
    key: "leave",
    label: "Personel İzin Kayıtları",
    description: "Onaylı/bekleyen personel izin günlerini yansıtır (sınırlı entegrasyon).",
    relatedType: "user",
    supportsWriteBack: false,
    defaultColorKey: "slate",
  },
  {
    key: "rent_reservation",
    label: "Araç Kiralama Rezervasyonu",
    description: "Rent-a-car teslim alış/bırakış tarihleri.",
    relatedType: "rent_reservation",
    supportsWriteBack: false,
    defaultColorKey: "sky",
  },
  {
    key: "hotel_reservation",
    label: "Otel Check-in / Check-out",
    description: "Otel konaklama giriş ve çıkış kayıtları.",
    relatedType: "hotel_reservation",
    supportsWriteBack: false,
    defaultColorKey: "navy",
  },
  {
    key: "tour_booking",
    label: "Tur Kalkış Tarihleri",
    description: "Planlı tur rezervasyon kalkış tarihleri.",
    relatedType: "tour_booking",
    supportsWriteBack: false,
    defaultColorKey: "brand",
  },
]

export interface CalendarSyncConfigDTO {
  id?: string
  branchId: string
  sourceModule: CalendarSyncModuleKey
  enabled: boolean
  allowWriteBack: boolean
  categoryId: string | null
}

// ── I) Webhook & Olay Altyapısı ──
export type CalendarWebhookEventType =
  | "CalendarEventCreated"
  | "CalendarEventUpdated"
  | "CalendarEventCancelled"
  | "CalendarEventResponded"
  | "CalendarReminderSent"

export const CALENDAR_WEBHOOK_EVENTS: Array<{ type: CalendarWebhookEventType; label: string }> = [
  { type: "CalendarEventCreated", label: "Etkinlik Oluşturuldu" },
  { type: "CalendarEventUpdated", label: "Etkinlik Güncellendi" },
  { type: "CalendarEventCancelled", label: "Etkinlik İptal Edildi" },
  { type: "CalendarEventResponded", label: "Katılımcı Yanıt Verdi (RSVP)" },
  { type: "CalendarReminderSent", label: "Hatırlatıcı Gönderildi" },
]

export interface CalendarWebhookSubscriptionDTO {
  id: string
  branchId: string
  name: string
  url: string
  secretMasked: string
  events: CalendarWebhookEventType[]
  isActive: boolean
  maxRetries: number
  createdAt: string
}

export interface CalendarWebhookDeliveryLogDTO {
  id: string
  subscriptionId: string
  subscriptionName?: string
  eventType: string
  eventId: string | null
  attempt: number
  status: "success" | "failed" | "retrying"
  httpStatus: number | null
  responseSnippet: string | null
  errorMessage: string | null
  deliveredAt: string
}

// ── J) Çevrimdışı Eşitleme ──
export type CalendarOfflineStatus = "QUEUED" | "SYNCING" | "SYNCED" | "CONFLICT" | "ERROR"

export interface CalendarOfflineQueueItem {
  clientSyncId: string
  action: "create" | "update"
  targetEventId?: string | null
  baseVersion?: number | null
  payload: Record<string, any>
  savedAt: string
  status: CalendarOfflineStatus
  errorMessage?: string | null
  conflictDetail?: {
    kind: "version" | "resource"
    serverVersion?: number
    message: string
    suggestions?: Array<{ startDate: string; endDate: string; label: string }>
  } | null
}

export interface CalendarOfflineCacheSnapshot {
  cachedAt: string
  branchId: string
  fromYmd: string
  toYmd: string
  events: CalendarEventOccurrence[]
}

// ── K) Analitik ve Raporlar ──
export interface CalendarAnalyticsDTO {
  range: { from: string; to: string }
  summary: {
    totalEvents: number
    totalHours: number
    outsideWorkingHoursCount: number
    cancelledCount: number
    rescheduledCount: number
    pendingApprovalCount: number
    avgResponseAcceptPct: number
    autoSyncedCount: number
  }
  workloadByUser: Array<{
    userId: string
    fullName: string
    department: string | null
    eventCount: number
    totalHours: number
    outsideHoursCount: number
  }>
  categoryDistribution: Array<{
    categoryId: string
    categoryName: string
    colorKey: CalendarColorKey
    count: number
    hours: number
  }>
  resourceUtilization: Array<{
    resourceId: string
    resourceName: string
    type: CalendarResourceType
    bookingCount: number
    bookedHours: number
    utilizationPct: number
  }>
  rsvpStats: {
    totalInvites: number
    accepted: number
    declined: number
    tentative: number
    needsAction: number
  }
  busiestDays: Array<{ weekday: number; label: string; count: number; hours: number }>
  busiestHours: Array<{ hour: number; label: string; count: number }>
  relatedModuleDistribution: Array<{ module: string; label: string; count: number }>
}
