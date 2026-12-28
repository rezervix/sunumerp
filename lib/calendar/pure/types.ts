/**
 * Takvim Modülü — Paylaşılan Saf Tipler (İstemci + Sunucu Güvenli)
 * Sunucu modülü (fs, db, audit) İÇERMEZ.
 */

export type CalendarViewMode = "day" | "week" | "month" | "agenda" | "resource"
export type CalendarEventPriority = "low" | "normal" | "high" | "urgent"
export type CalendarEventStatus = "scheduled" | "completed" | "cancelled"
export type CalendarEventVisibility = "public" | "team" | "private"
export type CalendarBusyStatus = "busy" | "free" | "tentative" | "out_of_office"
export type CalendarResourceType = "room" | "vehicle" | "equipment"
export type CalendarCategoryScope = "system" | "personal"
export type CalendarAttendeeRole = "required" | "optional"
export type CalendarAttendeeResponse = "needs_action" | "accepted" | "declined" | "tentative"
export type RecurrenceEditScope = "single" | "this_and_following" | "all"

export type CalendarColorKey =
  | "brand"
  | "sky"
  | "navy"
  | "ok"
  | "warn"
  | "bad"
  | "teal"
  | "indigo"
  | "rose"
  | "slate"

export type CalendarIconKey =
  | "calendar"
  | "users"
  | "briefcase"
  | "truck"
  | "wrench"
  | "wallet"
  | "graduation-cap"
  | "video"
  | "lock"
  | "star"
  | "building"
  | "flag"

export type LegacyCalendarEventType =
  | "appointment"
  | "income_payment"
  | "expense_payment"
  | "reminder"
  | "todo"
  | "content_calendar"

export interface CalendarAttachmentDTO {
  name: string
  url: string
  size?: number
  mimeType?: string
}

export interface CalendarCategoryDTO {
  id: string
  branchId: string | null
  ownerId: string | null
  name: string
  slug: string | null
  colorKey: CalendarColorKey
  icon: CalendarIconKey
  scope: CalendarCategoryScope
  isDefault: boolean
  isActive: boolean
  sortOrder: number
}

export interface CalendarAttendeeDTO {
  id?: string
  eventId?: string
  userId: string | null
  email: string | null
  displayName: string | null
  role: CalendarAttendeeRole
  responseStatus: CalendarAttendeeResponse
  comment?: string | null
  respondedAt?: string | null
  rsvpToken?: string | null
  rsvpUrl?: string | null
  proposedStartDate?: string | null
  proposedEndDate?: string | null
  proposedNote?: string | null
}

export interface CalendarResourceDTO {
  id: string
  branchId: string
  name: string
  type: CalendarResourceType
  capacity: number | null
  location: string | null
  description: string | null
  colorKey: CalendarColorKey
  isActive: boolean
  sourceModel: string | null
  sourceRecordId: string | null
}

export interface CalendarResourceBookingDTO {
  id: string
  branchId: string
  eventId: string
  resourceId: string
  resourceName?: string
  resourceType?: CalendarResourceType
  startDate: string
  endDate: string
  status: "confirmed" | "cancelled"
  notes?: string | null
}

export interface CalendarRecurrenceExceptionDTO {
  id?: string
  eventId: string
  occurrenceDate: string // YYYY-MM-DD (etkinliğin yerel zaman diliminde)
  exceptionType: "skip" | "override"
  overrideStartDate?: string | null
  overrideEndDate?: string | null
  overrideTitle?: string | null
  overrideLocation?: string | null
  overrideDescription?: string | null
  overrideStatus?: CalendarEventStatus | null
  overrideVideoUrl?: string | null
  overrideCategoryId?: string | null
  overrideBusyStatus?: CalendarBusyStatus | null
}

export interface DayWorkingHours {
  enabled: boolean
  start: string // HH:mm
  end: string // HH:mm
  breakStart?: string // HH:mm
  breakEnd?: string // HH:mm
}

/** 0 = Pazar, 1 = Pazartesi ... 6 = Cumartesi */
export type WeeklySchedule = Record<string, DayWorkingHours>

export interface CalendarWorkingHoursDTO {
  id: string
  branchId: string
  scopeType: "default" | "team" | "user"
  userId: string | null
  department: string | null
  timezone: string
  weekStartDay: 0 | 1
  schedule: WeeklySchedule
  defaultView?: CalendarViewMode | null
  shortcutKey?: string | null
}

export interface CalendarHolidayDTO {
  id: string
  branchId: string | null
  date: string // YYYY-MM-DD
  endDate: string | null
  title: string
  countryCode: string
  isRecurringYearly: boolean
  isWorkingDay: boolean
  isSample: boolean
  note: string | null
}

export interface CalendarLeaveBlockDTO {
  id: string
  userId: string | null
  userName: string
  startDate: string // YYYY-MM-DD
  endDate: string // YYYY-MM-DD
  leaveType: string
  status: string
}

export interface CalendarFeedTokenDTO {
  id: string
  branchId: string
  userId: string
  label: string
  token: string
  feedUrl?: string
  includePrivateAsBusy: boolean
  filterJson: string | null
  expiresAt: string | null
  revokedAt: string | null
  lastAccessedAt: string | null
  createdAt: string
}

export interface CalendarSavedFilterPayload {
  categoryIds?: string[]
  ownerIds?: string[]
  resourceIds?: string[]
  priorities?: CalendarEventPriority[]
  relatedTypes?: string[]
  statuses?: CalendarEventStatus[]
  search?: string
  viewMode?: CalendarViewMode
  includeLegacyTypes?: LegacyCalendarEventType[]
}

export interface CalendarSavedFilterDTO {
  id: string
  branchId: string
  userId: string
  name: string
  isShared: boolean
  isDefault: boolean
  filter: CalendarSavedFilterPayload
}

export interface CalendarRelatedSummary {
  recordType: string
  recordId: string
  typeLabel: string
  title: string
  subtitle?: string | null
  code?: string | null
  status?: string | null
  url: string
  exists: boolean
}

/** Veritabanındaki ana etkinlik kaydı (normalize edilmiş) */
export interface CalendarEventRecord {
  id: string
  branchId: string
  title: string
  description: string | null
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  allDay: boolean
  allDayStartDate: string | null // YYYY-MM-DD
  allDayEndDate: string | null // YYYY-MM-DD
  timezone: string
  location: string | null
  videoUrl: string | null
  categoryId: string | null
  color: string | null
  priority: CalendarEventPriority
  status: CalendarEventStatus
  visibility: CalendarEventVisibility
  busyStatus: CalendarBusyStatus
  customerId: string | null
  customerName: string | null
  relatedType: string | null
  relatedId: string | null
  recurrenceRule: string | null
  recurrenceParentId: string | null
  ownerId: string | null
  createdById: string | null
  assignedTo: string | null
  sourceType: string | null
  sourceId: string | null
  icsUid: string | null
  attachments: CalendarAttachmentDTO[]
  version: number
  createdAt?: string
  updatedAt?: string
  attendees?: CalendarAttendeeDTO[]
  resourceIds?: string[]
  exceptions?: CalendarRecurrenceExceptionDTO[]
}

/**
 * Genişletilmiş takvim etkinliği / oluşumu.
 * Eski GET /api/calendar/events sözleşmesi alanları (id, title, date, endDate, type, color, description, amount, status, allDay, location)
 * eksiksiz korunur; tüm yeni alanlar opsiyonel/eklemelidir.
 */
export interface CalendarEventOccurrence {
  // Geriye uyumlu alanlar
  id: string
  title: string
  date: string // UTC ISO (startDate)
  endDate?: string // UTC ISO
  type: LegacyCalendarEventType
  color: string // Eski tüketiciler için; UI tema-uyumlu colorKey kullanır
  description?: string
  amount?: number
  status?: string
  allDay?: boolean
  location?: string

  // Parça 1 yeni alanlar
  masterEventId?: string
  occurrenceDate?: string // YYYY-MM-DD (yerel)
  isRecurring?: boolean
  isException?: boolean
  recurrenceRule?: string | null
  recurrenceParentId?: string | null
  timezone?: string
  allDayStartDate?: string | null
  allDayEndDate?: string | null
  videoUrl?: string | null
  categoryId?: string | null
  categoryName?: string | null
  colorKey?: CalendarColorKey
  categoryIcon?: CalendarIconKey
  priority?: CalendarEventPriority
  visibility?: CalendarEventVisibility
  busyStatus?: CalendarBusyStatus
  isMaskedPrivate?: boolean
  ownerId?: string | null
  ownerName?: string | null
  createdById?: string | null
  createdByName?: string | null
  customerId?: string | null
  customerName?: string | null
  relatedType?: string | null
  relatedId?: string | null
  relatedRecord?: CalendarRelatedSummary | null
  sourceType?: string | null
  sourceId?: string | null
  icsUid?: string | null
  attachments?: CalendarAttachmentDTO[]
  attendees?: CalendarAttendeeDTO[]
  resourceIds?: string[]
  resources?: Array<{ id: string; name: string; type: CalendarResourceType; colorKey: CalendarColorKey }>
  version?: number
  canEdit?: boolean
  canDelete?: boolean
  // Parça 2 eklemeli alanlar
  approvalStatus?: "approved" | "pending_approval" | "rejected"
  prepNote?: string | null
  minutesNoteId?: string | null
  minutesText?: string | null
  templateId?: string | null
  actualMinutes?: number | null
  loggedTimeEntryId?: string | null
  rescheduleCount?: number
  isAutoSynced?: boolean
  isOnBehalf?: boolean
  shareDisplayColorKey?: CalendarColorKey | null
}

export type WeekdayCode = "MO" | "TU" | "WE" | "TH" | "FR" | "SA" | "SU"
export type RecurrenceFreq = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"

export interface ParsedRRule {
  freq: RecurrenceFreq
  interval: number
  byDay?: string[] // "MO", "WE", "2TU", "-1FR"
  byMonthDay?: number // 1..31 or -1
  bySetPos?: number // 1..5 or -1
  byMonth?: number // 1..12
  count?: number
  until?: string // YYYY-MM-DD veya UTC ISO
  wkst?: WeekdayCode
}

export type ConflictSeverity = "error" | "warning"
export type ConflictKind =
  | "owner_overlap"
  | "attendee_overlap"
  | "resource_overlap"
  | "outside_working_hours"
  | "holiday"
  | "leave_day"

export interface ConflictItem {
  kind: ConflictKind
  severity: ConflictSeverity
  message: string
  conflictingEventId?: string
  conflictingTitle?: string
  resourceId?: string
  resourceName?: string
  userId?: string
  userName?: string
  date?: string
}

export interface ConflictSlotSuggestion {
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  label: string
}

export interface ConflictCheckResult {
  hasBlockingConflict: boolean
  hasWarnings: boolean
  conflicts: ConflictItem[]
  suggestions: ConflictSlotSuggestion[]
}

export interface PositionedDayEvent<T = CalendarEventOccurrence> {
  event: T
  startMinute: number
  endMinute: number
  column: number
  totalColumns: number
  colSpan: number
  topPct: number
  heightPct: number
}

export interface MultiDayBar<T = CalendarEventOccurrence> {
  event: T
  lane: number
  startCol: number // 0..6
  spanCols: number // 1..7
  continuesLeft: boolean
  continuesRight: boolean
}

export interface IcsEventInput {
  uid: string
  sequence?: number
  title: string
  description?: string | null
  location?: string | null
  videoUrl?: string | null
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  allDay?: boolean
  allDayStartDate?: string | null
  allDayEndDate?: string | null
  timezone?: string
  recurrenceRule?: string | null
  exdates?: string[] // YYYY-MM-DD
  status?: CalendarEventStatus
  visibility?: CalendarEventVisibility
  busyStatus?: CalendarBusyStatus
  priority?: CalendarEventPriority
  categoryName?: string | null
  attendees?: CalendarAttendeeDTO[]
}

export interface ParsedIcsEvent {
  uid: string
  sequence: number
  title: string
  description: string | null
  location: string | null
  videoUrl: string | null
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  allDay: boolean
  allDayStartDate: string | null
  allDayEndDate: string | null
  timezone: string
  recurrenceRule: string | null
  exdates: string[] // YYYY-MM-DD
  status: CalendarEventStatus
  visibility: CalendarEventVisibility
  busyStatus: CalendarBusyStatus
  priority: CalendarEventPriority
  categories: string[]
  attendees: CalendarAttendeeDTO[]
}

export interface CalendarUserSummary {
  id: string
  fullName: string
  email: string
  department: string | null
  position: string | null
}
