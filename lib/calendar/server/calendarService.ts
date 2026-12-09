/**
 * Takvim Modülü — Ana Sunucu Servisi
 *
 * - Eski ve yeni Appointment kayıtlarını tek tip normalize eder (legacy startTime/notes uyumlu).
 * - Sunucu tarafında tekrar oluşumlarını açar, özel etkinlikleri yetkisiz kullanıcılara
 *   sıfır sızıntı ile "Meşgul" olarak maskeler.
 * - Atomik kaynak kilidi ile çakışma kontrolü + alternatif saat önerisi üretir.
 * - Tekil / "bu ve sonrakiler" / tüm seri güncelleme ve silme işlemlerini yönetir.
 * - ICS dışa aktarma, abonelik beslemesi ve UID çift-kayıt engelli içe aktarma sağlar.
 */

import crypto from "node:crypto"
import { prisma } from "@/lib/db"
import { mockDatabase } from "@/lib/data/mockDatabase"
import type {
  CalendarAttachmentDTO,
  CalendarAttendeeDTO,
  CalendarBusyStatus,
  CalendarCategoryDTO,
  CalendarColorKey,
  CalendarEventOccurrence,
  CalendarEventPriority,
  CalendarEventRecord,
  CalendarEventStatus,
  CalendarEventVisibility,
  CalendarHolidayDTO,
  CalendarIconKey,
  CalendarLeaveBlockDTO,
  CalendarRecurrenceExceptionDTO,
  CalendarResourceDTO,
  CalendarResourceType,
  CalendarWorkingHoursDTO,
  ConflictCheckResult,
  IcsEventInput,
  LegacyCalendarEventType,
  ParsedIcsEvent,
  RecurrenceEditScope,
  WeeklySchedule,
} from "../pure/types"
import { DEFAULT_WEEKLY_SCHEDULE } from "../pure/palette"
import {
  addDaysToYmd,
  allDayYmdToUtcBounds,
  getYmdInTimezone,
  parseYmd,
  safeTimezone,
} from "../pure/timezone"
import {
  expandRecurringEvent,
  parseRRule,
  serializeRRule,
  splitRecurrenceSeries,
} from "../pure/recurrence"
import { detectConflicts, type ExistingBusyOccurrence } from "../pure/conflicts"
import { generateIcsCalendar, parseIcsCalendar } from "../pure/ics"
import { withAtomicResourceLocks } from "./resourceLock"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import { resolveCalendarRelatedRecord } from "./recordLinkWrapper"
import { canEditEvent, canViewEvent, loadBranchShares } from "./accessControl"
import { emitCalendarDomainEvent } from "./eventBusAndWebhooks"
import {
  evaluateApprovalRequirement,
  issueAttendeeInvitesAndNotify,
} from "./inviteApprovalService"
import { executeCalendarWriteBackToSource } from "./autoSyncService"
import { upsertEventReminders } from "./reminderAndCronService"
import { saveEventAgendaAndPrep } from "./agendaMinutesService"
import type { CalendarReminderChannel } from "../pure/part2Types"
import { createNotification } from "@/lib/services/notificationService"

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (!raw) return fallback
  if (typeof raw === "object") return raw as T
  if (typeof raw !== "string") return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function normalizeStatus(raw: unknown): CalendarEventStatus {
  const s = String(raw || "scheduled").toLowerCase()
  if (s === "completed" || s === "done") return "completed"
  if (s === "cancelled" || s === "canceled") return "cancelled"
  return "scheduled"
}

function normalizePriority(raw: unknown): CalendarEventPriority {
  const p = String(raw || "normal").toLowerCase()
  if (p === "low" || p === "high" || p === "urgent") return p
  return "normal"
}

function normalizeVisibility(raw: unknown): CalendarEventVisibility {
  const v = String(raw || "team").toLowerCase()
  if (v === "public" || v === "private" || v === "team") return v
  return "team"
}

function normalizeBusyStatus(raw: unknown): CalendarBusyStatus {
  const b = String(raw || "busy").toLowerCase()
  if (b === "free" || b === "tentative" || b === "out_of_office" || b === "busy") return b
  return "busy"
}

/**
 * Eski JSON DB kayıtları (`startTime`, `endTime`, `notes`, `clientName`) ile
 * yeni Prisma `Appointment` kolonlarını tek biçimde normalize eder.
 */
export function normalizeAppointmentRow(raw: any): CalendarEventRecord {
  const startRaw = raw.startDate ?? raw.startTime ?? new Date().toISOString()
  const startDt = new Date(startRaw)
  const validStart = Number.isNaN(startDt.getTime()) ? new Date() : startDt

  const endRaw = raw.endDate ?? raw.endTime
  const endDt = endRaw ? new Date(endRaw) : new Date(validStart.getTime() + 3600000)
  const validEnd =
    Number.isNaN(endDt.getTime()) || endDt.getTime() <= validStart.getTime()
      ? new Date(validStart.getTime() + 3600000)
      : endDt

  const allDay = Boolean(raw.allDay)
  const tz = safeTimezone(raw.timezone || "Europe/Istanbul")

  const allDayStartDate = allDay
    ? raw.allDayStartDate || getYmdInTimezone(validStart, "UTC")
    : null
  const allDayEndDate = allDay
    ? raw.allDayEndDate || allDayStartDate
    : null

  return {
    id: String(raw.id),
    branchId: String(raw.branchId || "local-debug-branch"),
    title: String(raw.title || "Etkinlik"),
    description: raw.description ?? raw.notes ?? null,
    startDate: validStart.toISOString(),
    endDate: validEnd.toISOString(),
    allDay,
    allDayStartDate,
    allDayEndDate,
    timezone: tz,
    location: raw.location ?? null,
    videoUrl: raw.videoUrl ?? null,
    categoryId: raw.categoryId ?? null,
    color: raw.color ?? null,
    priority: normalizePriority(raw.priority),
    status: normalizeStatus(raw.status),
    visibility: normalizeVisibility(raw.visibility),
    busyStatus: normalizeBusyStatus(raw.busyStatus),
    customerId: raw.customerId ?? null,
    customerName: raw.customerName ?? raw.clientName ?? null,
    relatedType: raw.relatedType ?? (raw.customerId ? "customer" : null),
    relatedId: raw.relatedId ?? raw.customerId ?? null,
    recurrenceRule: raw.recurrenceRule ?? null,
    recurrenceParentId: raw.recurrenceParentId ?? null,
    ownerId: raw.ownerId ?? raw.userId ?? null,
    createdById: raw.createdById ?? raw.userId ?? null,
    assignedTo: raw.assignedTo ?? null,
    sourceType: raw.sourceType ?? "manual",
    sourceId: raw.sourceId ?? null,
    icsUid: raw.icsUid ?? null,
    attachments: safeJsonParse<CalendarAttachmentDTO[]>(raw.attachmentsJson, []),
    version: typeof raw.version === "number" ? raw.version : 1,
    createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : undefined,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : undefined,
  }
}

/**
 * Özel etkinlik (`visibility === "private"`) gizlilik denetimi:
 * Yalnızca etkinlik sahibi, oluşturan veya davetli katılımcı detayı görebilir.
 * Yetkisiz kullanıcıya hiçbir yoldan (API, arama, ICS, hata) detay sızmaz.
 */
export function canViewPrivateEventDetails(
  event: Pick<CalendarEventRecord, "visibility" | "ownerId" | "createdById">,
  viewerUserId: string | null | undefined,
  attendees: CalendarAttendeeDTO[]
): boolean {
  if (event.visibility !== "private") return true
  if (!viewerUserId) return false
  if (event.ownerId && event.ownerId === viewerUserId) return true
  if (event.createdById && event.createdById === viewerUserId) return true
  if (attendees.some((a) => a.userId && a.userId === viewerUserId)) return true
  return false
}

export function maskPrivateOccurrence(occ: CalendarEventOccurrence): CalendarEventOccurrence {
  return {
    id: occ.id,
    masterEventId: occ.masterEventId,
    occurrenceDate: occ.occurrenceDate,
    title: "Meşgul",
    date: occ.date,
    endDate: occ.endDate,
    type: "appointment",
    color: "var(--text-muted)",
    allDay: occ.allDay,
    allDayStartDate: occ.allDayStartDate,
    allDayEndDate: occ.allDayEndDate,
    timezone: occ.timezone,
    status: occ.status,
    visibility: "private",
    busyStatus: occ.busyStatus || "busy",
    isRecurring: occ.isRecurring,
    isMaskedPrivate: true,
    categoryId: null,
    categoryName: "Meşgul",
    colorKey: "slate",
    categoryIcon: "lock",
    ownerId: occ.ownerId,
    ownerName: occ.ownerName,
    resourceIds: occ.resourceIds,
    resources: occ.resources,
    attachments: [],
    attendees: [],
    canEdit: false,
    canDelete: false,
  }
}

export async function loadPersonnelLeaveBlocks(): Promise<CalendarLeaveBlockDTO[]> {
  const blocks: CalendarLeaveBlockDTO[] = []
  try {
    const hrReqs = mockDatabase.getHRRequests()
    for (const r of hrReqs || []) {
      const typeStr = String(r.leaveType || r.type || "").toLowerCase()
      if (!typeStr.includes("izin") && !typeStr.includes("leave")) continue
      const start = r.startDate ? String(r.startDate).slice(0, 10) : null
      const end = r.endDate ? String(r.endDate).slice(0, 10) : start
      if (!start || !parseYmd(start)) continue
      blocks.push({
        id: String(r.id),
        userId: r.employeeId || null,
        userName: r.employeeName || "Personel",
        startDate: start,
        endDate: end && parseYmd(end) ? end : start,
        leaveType: r.leaveType || "İzin",
        status: r.status || "APPROVED",
      })
    }
  } catch {
    // Sınırlı entegrasyon — hata durumunda ana takvimi bloklama
  }
  return blocks
}

export async function resolveWorkingHoursForUser(
  branchId: string,
  userId?: string | null,
  department?: string | null
): Promise<CalendarWorkingHoursDTO> {
  const rows = await prisma.calendarWorkingHours
    .findMany({ where: { branchId } })
    .catch(() => [])

  const parseRow = (row: any): CalendarWorkingHoursDTO => ({
    id: row.id,
    branchId: row.branchId,
    scopeType: row.scopeType,
    userId: row.userId ?? null,
    department: row.department ?? null,
    timezone: safeTimezone(row.timezone || "Europe/Istanbul"),
    weekStartDay: row.weekStartDay === 0 ? 0 : 1,
    schedule: safeJsonParse<WeeklySchedule>(row.scheduleJson, DEFAULT_WEEKLY_SCHEDULE),
    defaultView: row.defaultView ?? null,
    shortcutKey: row.shortcutKey ?? null,
  })

  if (userId) {
    const userRow = (rows as any[]).find((r) => r.scopeType === "user" && r.userId === userId)
    if (userRow) return parseRow(userRow)
  }
  if (department) {
    const teamRow = (rows as any[]).find((r) => r.scopeType === "team" && r.department === department)
    if (teamRow) return parseRow(teamRow)
  }
  const defRow = (rows as any[]).find((r) => r.scopeType === "default")
  if (defRow) return parseRow(defRow)

  return {
    id: "default-fallback",
    branchId,
    scopeType: "default",
    userId: null,
    department: null,
    timezone: "Europe/Istanbul",
    weekStartDay: 1,
    schedule: DEFAULT_WEEKLY_SCHEDULE,
    defaultView: "week",
    shortcutKey: "e",
  }
}

export interface ListCalendarEventsParams {
  branchId: string
  viewerUserId: string | null
  viewerIsAdmin?: boolean
  from: Date
  to: Date
  categoryIds?: string[]
  ownerIds?: string[]
  resourceIds?: string[]
  relatedType?: string | null
  relatedId?: string | null
  priorities?: CalendarEventPriority[]
  statuses?: CalendarEventStatus[]
  search?: string | null
  includeLegacyTypes?: LegacyCalendarEventType[]
  includeAllLegacy?: boolean
  resolveRelated?: boolean
  page?: number
  limit?: number
}

export interface ListCalendarEventsResult {
  items: CalendarEventOccurrence[]
  total: number
  page: number
  limit: number
  hasMore: boolean
}

export async function listCalendarEvents(
  params: ListCalendarEventsParams
): Promise<ListCalendarEventsResult> {
  const { branchId, viewerUserId, viewerIsAdmin = false, from, to } = params

  const [
    rawAppointments,
    rawCategories,
    rawResources,
    rawBookings,
    rawAttendees,
    rawExceptions,
    rawUsers,
    branchShares,
  ] = await Promise.all([
    prisma.appointment.findMany({ where: { branchId } }).catch(() => []),
    prisma.calendarCategory.findMany().catch(() => []),
    prisma.calendarResource.findMany({ where: { branchId } }).catch(() => []),
    prisma.calendarResourceBooking.findMany({ where: { branchId } }).catch(() => []),
    prisma.calendarAttendee.findMany().catch(() => []),
    prisma.calendarRecurrenceException.findMany().catch(() => []),
    prisma.user.findMany().catch(() => []),
    loadBranchShares(branchId),
  ])

  const catMap = new Map<string, CalendarCategoryDTO>()
  for (const c of rawCategories as any[]) {
    catMap.set(c.id, {
      id: c.id,
      branchId: c.branchId ?? null,
      ownerId: c.ownerId ?? null,
      name: c.name,
      slug: c.slug ?? null,
      colorKey: (c.colorKey || "brand") as CalendarColorKey,
      icon: (c.icon || "calendar") as CalendarIconKey,
      scope: c.scope === "personal" ? "personal" : "system",
      isDefault: Boolean(c.isDefault),
      isActive: c.isActive !== false,
      sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : 0,
    })
  }

  const resMap = new Map<string, CalendarResourceDTO>()
  for (const r of rawResources as any[]) {
    resMap.set(r.id, {
      id: r.id,
      branchId: r.branchId,
      name: r.name,
      type: r.type as CalendarResourceType,
      capacity: r.capacity ?? null,
      location: r.location ?? null,
      description: r.description ?? null,
      colorKey: (r.colorKey || "sky") as CalendarColorKey,
      isActive: r.isActive !== false,
      sourceModel: r.sourceModel ?? null,
      sourceRecordId: r.sourceRecordId ?? null,
    })
  }

  const userMap = new Map<string, { id: string; fullName: string; email: string }>()
  for (const u of rawUsers as any[]) {
    userMap.set(u.id, {
      id: u.id,
      fullName: u.fullName || u.name || u.username || "Kullanıcı",
      email: u.email || "",
    })
  }

  const attendeesByEvent = new Map<string, CalendarAttendeeDTO[]>()
  const viewerUserObj = viewerUserId ? (rawUsers as any[]).find((u) => u.id === viewerUserId) : null
  const viewerCtx = {
    userId: viewerUserId,
    isAdmin: viewerIsAdmin,
    department: viewerUserObj?.department ?? null,
    roleName: null,
  }

  for (const a of rawAttendees as any[]) {
    const list = attendeesByEvent.get(a.eventId) || []
    const u = a.userId ? userMap.get(a.userId) : undefined
    list.push({
      id: a.id,
      eventId: a.eventId,
      userId: a.userId ?? null,
      email: a.email ?? u?.email ?? null,
      displayName: a.displayName ?? u?.fullName ?? a.email ?? "Katılımcı",
      role: a.role === "optional" ? "optional" : "required",
      responseStatus: a.responseStatus || "needs_action",
      comment: a.comment ?? null,
      respondedAt: a.respondedAt ? new Date(a.respondedAt).toISOString() : null,
      rsvpToken: a.rsvpToken ?? null,
      rsvpUrl: a.rsvpToken ? `/takvim/davet/${a.rsvpToken}` : null,
      proposedStartDate: a.proposedStartDate ? new Date(a.proposedStartDate).toISOString() : null,
      proposedEndDate: a.proposedEndDate ? new Date(a.proposedEndDate).toISOString() : null,
      proposedNote: a.proposedNote ?? null,
    })
    attendeesByEvent.set(a.eventId, list)
  }

  const bookingsByEvent = new Map<string, string[]>()
  for (const b of rawBookings as any[]) {
    if (b.status === "cancelled") continue
    const list = bookingsByEvent.get(b.eventId) || []
    if (!list.includes(b.resourceId)) list.push(b.resourceId)
    bookingsByEvent.set(b.eventId, list)
  }

  const exceptionsByEvent = new Map<string, CalendarRecurrenceExceptionDTO[]>()
  for (const ex of rawExceptions as any[]) {
    const list = exceptionsByEvent.get(ex.eventId) || []
    list.push({
      id: ex.id,
      eventId: ex.eventId,
      occurrenceDate: ex.occurrenceDate,
      exceptionType: ex.exceptionType === "skip" ? "skip" : "override",
      overrideStartDate: ex.overrideStartDate ? new Date(ex.overrideStartDate).toISOString() : null,
      overrideEndDate: ex.overrideEndDate ? new Date(ex.overrideEndDate).toISOString() : null,
      overrideTitle: ex.overrideTitle ?? null,
      overrideLocation: ex.overrideLocation ?? null,
      overrideDescription: ex.overrideDescription ?? null,
      overrideStatus: ex.overrideStatus ?? null,
      overrideVideoUrl: ex.overrideVideoUrl ?? null,
      overrideCategoryId: ex.overrideCategoryId ?? null,
      overrideBusyStatus: ex.overrideBusyStatus ?? null,
    })
    exceptionsByEvent.set(ex.eventId, list)
  }

  const occurrences: CalendarEventOccurrence[] = []

  // 1. Appointment kayıtlarını oluşumlarına aç
  for (const raw of rawAppointments as any[]) {
    const ev = normalizeAppointmentRow(raw)
    const attendees = attendeesByEvent.get(ev.id) || []
    const resourceIds = bookingsByEvent.get(ev.id) || []
    const exceptions = exceptionsByEvent.get(ev.id) || []

    const viewDecision = canViewEvent(ev, viewerCtx, attendees, branchShares)
    const editDecision = canEditEvent(ev, viewerCtx, branchShares)
    const isAutoSynced = Boolean(ev.sourceType && ev.sourceType.startsWith("auto_"))
    const canSeeDetails = viewDecision === "full"
    const expanded = expandRecurringEvent(
      { ...ev, exceptions },
      { rangeStart: from, rangeEnd: to, maxOccurrences: 400 }
    )

    const ownerUser = ev.ownerId ? userMap.get(ev.ownerId) : undefined
    const creatorUser = ev.createdById ? userMap.get(ev.createdById) : undefined
    const resList = resourceIds
      .map((rid) => resMap.get(rid))
      .filter((r): r is CalendarResourceDTO => Boolean(r))
      .map((r) => ({ id: r.id, name: r.name, type: r.type, colorKey: r.colorKey }))

    for (const occ of expanded) {
      const effCategoryId = occ.overrideCategoryId || ev.categoryId
      const cat = effCategoryId ? catMap.get(effCategoryId) : undefined
      const effTitle = occ.overrideTitle || ev.title
      const effLocation = occ.overrideLocation !== undefined ? occ.overrideLocation : ev.location
      const effDesc = occ.overrideDescription !== undefined ? occ.overrideDescription : ev.description
      const effStatus = normalizeStatus(occ.overrideStatus || ev.status)
      const effVideoUrl = occ.overrideVideoUrl !== undefined ? occ.overrideVideoUrl : ev.videoUrl
      const effBusy = normalizeBusyStatus(occ.overrideBusyStatus || ev.busyStatus)

      const canEdit = editDecision.allowed
      const canDelete = editDecision.allowed && !isAutoSynced

      const fullOcc: CalendarEventOccurrence = {
        id: occ.isRecurring ? `appointment-${ev.id}__${occ.occurrenceDate}` : `appointment-${ev.id}`,
        masterEventId: ev.id,
        occurrenceDate: occ.occurrenceDate,
        title: effTitle,
        date: occ.startDate,
        endDate: occ.endDate,
        type: "appointment",
        color: ev.color || "var(--brand)",
        description: effDesc || undefined,
        status: effStatus,
        allDay: occ.allDay,
        allDayStartDate: occ.allDayStartDate,
        allDayEndDate: occ.allDayEndDate,
        location: effLocation || undefined,
        isRecurring: occ.isRecurring,
        isException: occ.isException,
        recurrenceRule: ev.recurrenceRule,
        recurrenceParentId: ev.recurrenceParentId,
        timezone: ev.timezone,
        videoUrl: effVideoUrl,
        categoryId: effCategoryId,
        categoryName: cat?.name || null,
        colorKey: cat?.colorKey || "brand",
        categoryIcon: cat?.icon || "calendar",
        priority: ev.priority,
        visibility: ev.visibility,
        busyStatus: effBusy,
        isMaskedPrivate: false,
        ownerId: ev.ownerId,
        ownerName: ownerUser?.fullName || null,
        createdById: ev.createdById,
        createdByName: creatorUser?.fullName || null,
        customerId: ev.customerId,
        customerName: ev.customerName,
        relatedType: ev.relatedType,
        relatedId: ev.relatedId,
        sourceType: ev.sourceType,
        sourceId: ev.sourceId,
        icsUid: ev.icsUid,
        attachments: ev.attachments,
        attendees,
        resourceIds,
        resources: resList,
        version: ev.version,
        canEdit,
        canDelete,
        approvalStatus: (raw.approvalStatus || "approved") as any,
        prepNote: raw.prepNote ?? null,
        minutesNoteId: raw.minutesNoteId ?? null,
        minutesText: raw.minutesText ?? null,
        templateId: raw.templateId ?? null,
        actualMinutes: raw.actualMinutes ?? null,
        loggedTimeEntryId: raw.loggedTimeEntryId ?? null,
        rescheduleCount: raw.rescheduleCount ?? 0,
        isAutoSynced,
        isOnBehalf: editDecision.isOnBehalf,
      }

      occurrences.push(canSeeDetails ? fullOcc : maskPrivateOccurrence(fullOcc))
    }
  }

  // 2. Eski API ile tam geriye uyum: Finans, Hatırlatıcı, Görev, İçerik Takvimi öğelerini ekle
  const legacyTypesSet = new Set<LegacyCalendarEventType>(
    params.includeLegacyTypes && params.includeLegacyTypes.length > 0
      ? params.includeLegacyTypes
      : params.includeAllLegacy !== false
        ? ["appointment", "income_payment", "expense_payment", "reminder", "todo", "content_calendar"]
        : ["appointment"]
  )

  const hasNarrowAppointmentFilter = Boolean(
    (params.categoryIds && params.categoryIds.length > 0) ||
      (params.resourceIds && params.resourceIds.length > 0) ||
      (params.relatedType && !["finance", "todo"].includes(params.relatedType))
  )

  if (!hasNarrowAppointmentFilter) {
    const [finances, reminders, todos, contentCalendars] = await Promise.all([
      legacyTypesSet.has("income_payment") || legacyTypesSet.has("expense_payment")
        ? prisma.finance
            .findMany({
              where: {
                branchId,
                date: { gte: from, lte: to },
                type: { in: ["INCOME", "EXPENSE", "DEBT", "EXPECTED_PAYMENT"] },
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      legacyTypesSet.has("reminder")
        ? prisma.reminder
            .findMany({ where: { branchId, dueDate: { gte: from, lte: to } } })
            .catch(() => [])
        : Promise.resolve([]),
      legacyTypesSet.has("todo") && viewerUserId
        ? prisma.todo
            .findMany({ where: { userId: viewerUserId, dueDate: { gte: from, lte: to } } })
            .catch(() => [])
        : Promise.resolve([]),
      legacyTypesSet.has("content_calendar")
        ? prisma.contentCalendar
            .findMany({ where: { branchId, scheduledDate: { gte: from, lte: to } } })
            .catch(() => [])
        : Promise.resolve([]),
    ])

    for (const f of finances as any[]) {
      const isIncome = f.type === "INCOME" || f.type === "EXPECTED_PAYMENT"
      const evType: LegacyCalendarEventType = isIncome ? "income_payment" : "expense_payment"
      if (!legacyTypesSet.has(evType)) continue
      const ymd = getYmdInTimezone(f.date, "UTC")
      occurrences.push({
        id: `finance-${f.id}`,
        title: `${isIncome ? "Alınacak" : "Yapılacak"}: ${f.category}`,
        date: new Date(f.date).toISOString(),
        type: evType,
        color: isIncome ? "var(--ok-fill)" : "var(--bad-fill)",
        colorKey: isIncome ? "ok" : "bad",
        categoryName: isIncome ? "Alınacak Ödeme" : "Yapılacak Ödeme",
        categoryIcon: "wallet",
        description: f.description || undefined,
        amount: f.amount,
        allDay: true,
        allDayStartDate: ymd,
        allDayEndDate: ymd,
        relatedType: "finance",
        relatedId: f.id,
        status: "scheduled",
        priority: isIncome ? "normal" : "high",
        canEdit: false,
        canDelete: false,
      })
    }

    for (const r of reminders as any[]) {
      const ymd = getYmdInTimezone(r.dueDate, "UTC")
      occurrences.push({
        id: `reminder-${r.id}`,
        title: r.title,
        date: new Date(r.dueDate).toISOString(),
        type: "reminder",
        color: "var(--warn-fill)",
        colorKey: "warn",
        categoryName: "Hatırlatıcı",
        categoryIcon: "flag",
        description: r.description || undefined,
        status: r.status || "scheduled",
        allDay: true,
        allDayStartDate: ymd,
        allDayEndDate: ymd,
        priority: "normal",
        canEdit: false,
        canDelete: false,
      })
    }

    for (const t of todos as any[]) {
      if (!t.dueDate || t.isDeleted) continue
      const ymd = getYmdInTimezone(t.dueDate, "UTC")
      occurrences.push({
        id: `todo-${t.id}`,
        title: t.title,
        date: new Date(t.dueDate).toISOString(),
        type: "todo",
        color: "var(--indigo)",
        colorKey: "indigo",
        categoryName: "Yapılacak Görev",
        categoryIcon: "star",
        description: t.description || undefined,
        status: t.status || "scheduled",
        allDay: true,
        allDayStartDate: ymd,
        allDayEndDate: ymd,
        relatedType: "todo",
        relatedId: t.id,
        ownerId: t.userId,
        priority: normalizePriority(t.priority),
        canEdit: false,
        canDelete: false,
      })
    }

    for (const item of contentCalendars as any[]) {
      const ymd = getYmdInTimezone(item.scheduledDate, "UTC")
      occurrences.push({
        id: `content-calendar-${item.id}`,
        title: item.title,
        date: new Date(item.scheduledDate).toISOString(),
        type: "content_calendar",
        color: "var(--sky)",
        colorKey: "sky",
        categoryName: "İçerik Planı",
        categoryIcon: "calendar",
        description: item.description || undefined,
        status: item.status || "scheduled",
        allDay: true,
        allDayStartDate: ymd,
        allDayEndDate: ymd,
        priority: "normal",
        canEdit: false,
        canDelete: false,
      })
    }
  }

  // 3. Filtreleme (ÖZEL ETKİNLİK ARAMADA SIZMAZ!)
  const qLower = (params.search || "").trim().toLowerCase()
  const catFilter = params.categoryIds?.length ? new Set(params.categoryIds) : null
  const ownerFilter = params.ownerIds?.length ? new Set(params.ownerIds) : null
  const resFilter = params.resourceIds?.length ? new Set(params.resourceIds) : null
  const prioFilter = params.priorities?.length ? new Set(params.priorities) : null
  const statusFilter = params.statuses?.length ? new Set(params.statuses) : null

  const filtered = occurrences.filter((occ) => {
    if (catFilter && (!occ.categoryId || !catFilter.has(occ.categoryId))) return false
    if (ownerFilter) {
      const ownerMatch = occ.ownerId && ownerFilter.has(occ.ownerId)
      const attMatch = (occ.attendees || []).some((a) => a.userId && ownerFilter.has(a.userId))
      if (!ownerMatch && !attMatch) return false
    }
    if (resFilter && !(occ.resourceIds || []).some((rid) => resFilter.has(rid))) return false
    if (params.relatedType && occ.relatedType !== params.relatedType) return false
    if (params.relatedId && occ.relatedId !== params.relatedId) return false
    if (prioFilter && (!occ.priority || !prioFilter.has(occ.priority))) return false
    if (statusFilter && (!occ.status || !statusFilter.has(occ.status as CalendarEventStatus))) return false

    if (qLower) {
      // Yetkisiz özel etkinlikler aramada ASLA eşleşmez!
      if (occ.isMaskedPrivate) return false
      const haystack = [
        occ.title,
        occ.location,
        occ.description,
        occ.customerName,
        occ.categoryName,
        occ.ownerName,
        ...(occ.resources || []).map((r) => r.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      if (!haystack.includes(qLower)) return false
    }
    return true
  })

  filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

  // 4. Sayfalama
  const total = filtered.length
  const page = Math.max(1, params.page ?? 1)
  const limit = Math.min(1000, Math.max(1, params.limit ?? 500))
  const startIdx = (page - 1) * limit
  const paged = filtered.slice(startIdx, startIdx + limit)

  // İsteğe bağlı ilişkili kayıt çözümü (sayfalanmış liste için hızlı)
  if (params.resolveRelated && viewerUserId) {
    const cache = new Map<string, any>()
    for (const occ of paged) {
      if (occ.isMaskedPrivate || !occ.relatedType || !occ.relatedId) continue
      const key = `${occ.relatedType}:${occ.relatedId}`
      if (!cache.has(key)) {
        cache.set(
          key,
          await resolveCalendarRelatedRecord(occ.relatedType, occ.relatedId, viewerUserId)
        )
      }
      occ.relatedRecord = cache.get(key)
    }
  }

  return {
    items: paged,
    total,
    page,
    limit,
    hasMore: startIdx + paged.length < total,
  }
}

export async function getCalendarEventById(
  rawId: string,
  actor: CalendarActor
): Promise<CalendarEventOccurrence | null> {
  const cleanId = rawId.replace(/^appointment-/, "").split("__")[0]
  const row = await prisma.appointment.findUnique({ where: { id: cleanId } }).catch(() => null)
  if (!row) return null

  const ev = normalizeAppointmentRow(row)
  const [attendeesRaw, bookingsRaw, resourcesRaw, categoryRaw, ownerUser, creatorUser, branchShares] =
    await Promise.all([
      prisma.calendarAttendee.findMany({ where: { eventId: ev.id } }).catch(() => []),
      prisma.calendarResourceBooking.findMany({ where: { eventId: ev.id } }).catch(() => []),
      prisma.calendarResource.findMany({ where: { branchId: ev.branchId } }).catch(() => []),
      ev.categoryId
        ? prisma.calendarCategory.findUnique({ where: { id: ev.categoryId } }).catch(() => null)
        : Promise.resolve(null),
      ev.ownerId ? prisma.user.findUnique({ where: { id: ev.ownerId } }).catch(() => null) : Promise.resolve(null),
      ev.createdById
        ? prisma.user.findUnique({ where: { id: ev.createdById } }).catch(() => null)
        : Promise.resolve(null),
      loadBranchShares(ev.branchId),
    ])

  const attendees: CalendarAttendeeDTO[] = (attendeesRaw as any[]).map((a) => ({
    id: a.id,
    eventId: a.eventId,
    userId: a.userId ?? null,
    email: a.email ?? null,
    displayName: a.displayName ?? a.email ?? "Katılımcı",
    role: a.role === "optional" ? "optional" : "required",
    responseStatus: a.responseStatus || "needs_action",
    comment: a.comment ?? null,
    respondedAt: a.respondedAt ? new Date(a.respondedAt).toISOString() : null,
    rsvpToken: a.rsvpToken ?? null,
    rsvpUrl: a.rsvpToken ? `/takvim/davet/${a.rsvpToken}` : null,
    proposedStartDate: a.proposedStartDate ? new Date(a.proposedStartDate).toISOString() : null,
    proposedEndDate: a.proposedEndDate ? new Date(a.proposedEndDate).toISOString() : null,
    proposedNote: a.proposedNote ?? null,
  }))

  const activeResourceIds = (bookingsRaw as any[])
    .filter((b) => b.status !== "cancelled")
    .map((b) => b.resourceId)
  const resList = (resourcesRaw as any[])
    .filter((r) => activeResourceIds.includes(r.id))
    .map((r) => ({
      id: r.id,
      name: r.name,
      type: r.type as CalendarResourceType,
      colorKey: (r.colorKey || "sky") as CalendarColorKey,
    }))

  const viewerCtx = { userId: actor.userId, isAdmin: actor.isAdmin, department: actor.department }
  const canSee = canViewEvent(ev, viewerCtx, attendees, branchShares) === "full"
  const editDec = canEditEvent(ev, viewerCtx, branchShares)
  const isAutoSynced = Boolean(ev.sourceType && ev.sourceType.startsWith("auto_"))
  const rawAny = row as any
  const occ: CalendarEventOccurrence = {
    id: `appointment-${ev.id}`,
    masterEventId: ev.id,
    occurrenceDate: ev.allDay
      ? ev.allDayStartDate || getYmdInTimezone(ev.startDate, "UTC")
      : getYmdInTimezone(ev.startDate, ev.timezone),
    title: ev.title,
    date: ev.startDate,
    endDate: ev.endDate,
    type: "appointment",
    color: ev.color || "var(--brand)",
    description: ev.description || undefined,
    status: ev.status,
    allDay: ev.allDay,
    allDayStartDate: ev.allDayStartDate,
    allDayEndDate: ev.allDayEndDate,
    location: ev.location || undefined,
    isRecurring: Boolean(ev.recurrenceRule),
    recurrenceRule: ev.recurrenceRule,
    recurrenceParentId: ev.recurrenceParentId,
    timezone: ev.timezone,
    videoUrl: ev.videoUrl,
    categoryId: ev.categoryId,
    categoryName: (categoryRaw as any)?.name || null,
    colorKey: ((categoryRaw as any)?.colorKey || "brand") as CalendarColorKey,
    categoryIcon: ((categoryRaw as any)?.icon || "calendar") as CalendarIconKey,
    priority: ev.priority,
    visibility: ev.visibility,
    busyStatus: ev.busyStatus,
    isMaskedPrivate: false,
    ownerId: ev.ownerId,
    ownerName: (ownerUser as any)?.fullName || (ownerUser as any)?.name || null,
    createdById: ev.createdById,
    createdByName: (creatorUser as any)?.fullName || (creatorUser as any)?.name || null,
    customerId: ev.customerId,
    customerName: ev.customerName,
    relatedType: ev.relatedType,
    relatedId: ev.relatedId,
    relatedRecord: canSee
      ? await resolveCalendarRelatedRecord(ev.relatedType, ev.relatedId, actor.userId)
      : null,
    sourceType: ev.sourceType,
    sourceId: ev.sourceId,
    icsUid: ev.icsUid,
    attachments: ev.attachments,
    attendees,
    resourceIds: activeResourceIds,
    resources: resList,
    version: ev.version,
    canEdit: canSee && editDec.allowed,
    canDelete: canSee && editDec.allowed && !isAutoSynced,
    approvalStatus: (rawAny.approvalStatus || "approved") as any,
    prepNote: rawAny.prepNote ?? null,
    minutesNoteId: rawAny.minutesNoteId ?? null,
    minutesText: rawAny.minutesText ?? null,
    templateId: rawAny.templateId ?? null,
    actualMinutes: rawAny.actualMinutes ?? null,
    loggedTimeEntryId: rawAny.loggedTimeEntryId ?? null,
    rescheduleCount: rawAny.rescheduleCount ?? 0,
    isAutoSynced,
    isOnBehalf: editDec.isOnBehalf,
  }

  return canSee ? occ : maskPrivateOccurrence(occ)
}

export async function checkServerEventConflicts(params: {
  branchId: string
  viewerUserId: string
  excludeEventId?: string
  occurrenceDate?: string
  startDate: string
  endDate: string
  allDay?: boolean
  allDayStartDate?: string | null
  allDayEndDate?: string | null
  timezone?: string
  busyStatus?: CalendarBusyStatus
  ownerId?: string | null
  attendeeUserIds?: string[]
  resourceIds?: string[]
}): Promise<ConflictCheckResult> {
  const startDt = new Date(params.startDate)
  const endDt = new Date(params.endDate)
  // Alternatif öneri taraması için +8 gün pencere
  const windowStart = new Date(startDt.getTime() - 24 * 3600000)
  const windowEnd = new Date(endDt.getTime() + 8 * 24 * 3600000)

  const [listed, resourcesRaw, usersRaw, holidaysRaw, leaveBlocks] = await Promise.all([
    listCalendarEvents({
      branchId: params.branchId,
      viewerUserId: params.viewerUserId,
      from: windowStart,
      to: windowEnd,
      includeAllLegacy: false,
      limit: 1000,
    }),
    prisma.calendarResource.findMany({ where: { branchId: params.branchId } }).catch(() => []),
    prisma.user.findMany().catch(() => []),
    prisma.calendarHoliday.findMany().catch(() => []),
    loadPersonnelLeaveBlocks(),
  ])

  const ownerUser = params.ownerId
    ? (usersRaw as any[]).find((u) => u.id === params.ownerId)
    : undefined
  const workingHours = await resolveWorkingHoursForUser(
    params.branchId,
    params.ownerId || params.viewerUserId,
    ownerUser?.department || null
  )

  const resourcesById: Record<string, { id: string; name: string }> = {}
  for (const r of resourcesRaw as any[]) {
    resourcesById[r.id] = { id: r.id, name: r.name }
  }

  const usersById: Record<string, { id: string; fullName: string }> = {}
  for (const u of usersRaw as any[]) {
    usersById[u.id] = { id: u.id, fullName: u.fullName || u.name || u.username || "Kullanıcı" }
  }

  const holidays: CalendarHolidayDTO[] = (holidaysRaw as any[])
    .filter((h) => !h.branchId || h.branchId === params.branchId)
    .map((h) => ({
      id: h.id,
      branchId: h.branchId ?? null,
      date: h.date,
      endDate: h.endDate ?? null,
      title: h.title,
      countryCode: h.countryCode || "TR",
      isRecurringYearly: Boolean(h.isRecurringYearly),
      isWorkingDay: Boolean(h.isWorkingDay),
      isSample: Boolean(h.isSample),
      note: h.note ?? null,
    }))

  const existingOccurrences: ExistingBusyOccurrence[] = listed.items.map((o) => ({
    eventId: o.masterEventId || o.id.replace(/^appointment-/, ""),
    occurrenceDate: o.occurrenceDate,
    title: o.title,
    isMaskedPrivate: o.isMaskedPrivate,
    startDate: o.date,
    endDate: o.endDate || new Date(new Date(o.date).getTime() + 3600000).toISOString(),
    allDay: o.allDay,
    status: o.status,
    busyStatus: o.busyStatus,
    ownerId: o.ownerId,
    ownerName: o.ownerName,
    attendeeUserIds: (o.attendees || []).map((a) => a.userId).filter((x): x is string => Boolean(x)),
    resourceIds: o.resourceIds || [],
  }))

  return detectConflicts(
    {
      eventId: params.excludeEventId,
      occurrenceDate: params.occurrenceDate,
      startDate: params.startDate,
      endDate: params.endDate,
      allDay: params.allDay,
      allDayStartDate: params.allDayStartDate,
      allDayEndDate: params.allDayEndDate,
      timezone: params.timezone || workingHours.timezone,
      busyStatus: params.busyStatus || "busy",
      ownerId: params.ownerId || params.viewerUserId,
      attendeeUserIds: params.attendeeUserIds || [],
      resourceIds: params.resourceIds || [],
    },
    {
      existingOccurrences,
      resourcesById,
      usersById,
      workingHours,
      holidays,
      leaveBlocks,
      includeSuggestions: true,
    }
  )
}

export interface UpsertCalendarEventInput {
  title: string
  description?: string | null
  startDate: string
  endDate?: string | null
  allDay?: boolean
  allDayStartDate?: string | null
  allDayEndDate?: string | null
  timezone?: string
  location?: string | null
  videoUrl?: string | null
  categoryId?: string | null
  priority?: CalendarEventPriority
  status?: CalendarEventStatus
  visibility?: CalendarEventVisibility
  busyStatus?: CalendarBusyStatus
  customerId?: string | null
  customerName?: string | null
  relatedType?: string | null
  relatedId?: string | null
  recurrenceRule?: string | null
  ownerId?: string | null
  sourceType?: string | null
  sourceId?: string | null
  icsUid?: string | null
  attachments?: CalendarAttachmentDTO[]
  attendees?: Array<{
    userId?: string | null
    email?: string | null
    displayName?: string | null
    role?: "required" | "optional"
  }>
  resourceIds?: string[]
  // Parça 2 eklemeli alanlar
  prepNote?: string | null
  templateId?: string | null
  clientSyncId?: string | null
  cancelReason?: string | null
  reminders?: Array<{ minutesBefore: number; channels: CalendarReminderChannel[] }>
  agendaItems?: Array<{
    title: string
    durationMinutes?: number
    notes?: string | null
    isActionItem?: boolean
    assigneeUserId?: string | null
    dueDate?: string | null
  }>
}

export async function createCalendarEvent(
  input: UpsertCalendarEventInput,
  actor: CalendarActor
): Promise<
  | { ok: true; event: CalendarEventOccurrence; conflictResult: ConflictCheckResult }
  | { ok: false; status: number; error: string; conflictResult: ConflictCheckResult }
> {
  const tz = safeTimezone(input.timezone || "Europe/Istanbul")
  const allDay = Boolean(input.allDay)
  let startDateIso: string
  let endDateIso: string
  let allDayStartDate: string | null = null
  let allDayEndDate: string | null = null

  if (allDay) {
    const sYmd = input.allDayStartDate || getYmdInTimezone(input.startDate, tz)
    const eYmd = input.allDayEndDate || (input.endDate ? getYmdInTimezone(input.endDate, tz) : sYmd)
    const b = allDayYmdToUtcBounds(sYmd, eYmd)
    startDateIso = b.startUtc.toISOString()
    endDateIso = b.endUtc.toISOString()
    allDayStartDate = b.allDayStartDate
    allDayEndDate = b.allDayEndDate
  } else {
    const s = new Date(input.startDate)
    const e = input.endDate ? new Date(input.endDate) : new Date(s.getTime() + 3600000)
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e.getTime() <= s.getTime()) {
      return {
        ok: false,
        status: 400,
        error: "Bitiş zamanı başlangıç zamanından sonra olmalıdır.",
        conflictResult: { hasBlockingConflict: false, hasWarnings: false, conflicts: [], suggestions: [] },
      }
    }
    startDateIso = s.toISOString()
    endDateIso = e.toISOString()
  }

  const normalizedRule = input.recurrenceRule ? parseRRule(input.recurrenceRule) : null
  const rruleStr = normalizedRule ? serializeRRule(normalizedRule) : null
  const ownerId = input.ownerId || actor.userId
  const resourceIds = Array.from(new Set((input.resourceIds || []).filter(Boolean)))
  const attendeeUserIds = (input.attendees || [])
    .map((a) => a.userId)
    .filter((x): x is string => Boolean(x))

  // Çevrimdışı eşitleme idempotency: aynı clientSyncId daha önce oluşturulduysa çift kayıt üretme
  if (input.clientSyncId) {
    const dup = await prisma.appointment
      .findFirst({ where: { branchId: actor.branchId, clientSyncId: input.clientSyncId } as any })
      .catch(() => null)
    if (dup) {
      const existingHydrated = await getCalendarEventById(dup.id, actor)
      if (existingHydrated) {
        return {
          ok: true as const,
          event: existingHydrated,
          conflictResult: { hasBlockingConflict: false, hasWarnings: false, conflicts: [], suggestions: [] },
        }
      }
    }
  }

  // Paylaşım/delegasyon + onay kuralı kontrolü
  const branchShares = await loadBranchShares(actor.branchId)
  const approvalEval = await evaluateApprovalRequirement({
    branchId: actor.branchId,
    ownerId,
    resourceIds,
    categoryId: input.categoryId ?? null,
    actor,
    shares: branchShares,
  })

  // ATOMİK KAYNAK KİLİDİ: iki eş zamanlı istekten yalnızca biri kazanır
  return await withAtomicResourceLocks(resourceIds, async () => {
    const conflictResult = await checkServerEventConflicts({
      branchId: actor.branchId,
      viewerUserId: actor.userId,
      startDate: startDateIso,
      endDate: endDateIso,
      allDay,
      allDayStartDate,
      allDayEndDate,
      timezone: tz,
      busyStatus: input.busyStatus || "busy",
      ownerId,
      attendeeUserIds,
      resourceIds,
    })

    if (conflictResult.hasBlockingConflict) {
      const firstErr = conflictResult.conflicts.find((c) => c.severity === "error")
      return {
        ok: false as const,
        status: 409,
        error: firstErr?.message || "Seçili kaynak bu zaman aralığında dolu.",
        conflictResult,
      }
    }

    const icsUid = input.icsUid || `${crypto.randomUUID()}@sunum-erp`
    const created = await prisma.appointment.create({
      data: {
        branchId: actor.branchId,
        title: input.title.trim(),
        description: input.description ?? null,
        userId: ownerId,
        ownerId,
        createdById: actor.userId,
        customerId: input.customerId ?? (input.relatedType === "customer" ? input.relatedId ?? null : null),
        customerName: input.customerName ?? null,
        startDate: new Date(startDateIso),
        endDate: new Date(endDateIso),
        allDay,
        allDayStartDate,
        allDayEndDate,
        timezone: tz,
        color: "var(--brand)",
        location: input.location ?? null,
        videoUrl: input.videoUrl ?? null,
        categoryId: input.categoryId ?? null,
        priority: input.priority || "normal",
        status: input.status || "scheduled",
        visibility: input.visibility || "team",
        busyStatus: input.busyStatus || "busy",
        relatedType: input.relatedType ?? null,
        relatedId: input.relatedId ?? null,
        recurrenceRule: rruleStr,
        sourceType: input.sourceType || "manual",
        sourceId: input.sourceId ?? null,
        icsUid,
        attachmentsJson: input.attachments ? JSON.stringify(input.attachments) : null,
        version: 1,
        approvalStatus: approvalEval.requiresApproval ? "pending_approval" : "approved",
        approvalRequestedAt: approvalEval.requiresApproval ? new Date() : null,
        approvalNote: approvalEval.matchedRule ? `Kural: ${approvalEval.matchedRule.name}` : null,
        prepNote: input.prepNote ?? null,
        templateId: input.templateId ?? null,
        clientSyncId: input.clientSyncId ?? null,
        rescheduleCount: 0,
      } as any,
    })

    // Katılımcıları kaydet
    for (const att of input.attendees || []) {
      if (!att.userId && !att.email) continue
      await prisma.calendarAttendee.create({
        data: {
          eventId: created.id,
          userId: att.userId ?? null,
          email: att.email ?? null,
          displayName: att.displayName ?? att.email ?? null,
          role: att.role === "optional" ? "optional" : "required",
          responseStatus: "needs_action",
        },
      })
    }

    // Kaynak rezervasyonlarını kaydet
    for (const resourceId of resourceIds) {
      await prisma.calendarResourceBooking.create({
        data: {
          branchId: actor.branchId,
          eventId: created.id,
          resourceId,
          startDate: new Date(startDateIso),
          endDate: new Date(endDateIso),
          status: "confirmed",
          createdById: actor.userId,
        },
      })
    }

    await logCalendarAudit({
      actor,
      action: "CREATE_CALENDAR_EVENT",
      resourceId: created.id,
      ownerId,
      summary: `Takvim etkinliği oluşturuldu (${input.visibility === "private" ? "Özel etkinlik" : input.title.trim()})`,
      details: {
        startDate: startDateIso,
        endDate: endDateIso,
        resourceCount: resourceIds.length,
        isRecurring: Boolean(rruleStr),
        approvalStatus: approvalEval.requiresApproval ? "pending_approval" : "approved",
      },
    })

    // Hatırlatıcıları & Gündem maddelerini kaydet
    if (input.reminders && input.reminders.length > 0) {
      await upsertEventReminders(created.id, input.reminders, actor).catch(() => {})
    }
    if (input.agendaItems && input.agendaItems.length > 0) {
      await saveEventAgendaAndPrep(created.id, { prepNote: input.prepNote, items: input.agendaItems }, actor).catch(() => {})
    }

    // Katılımcı davet token'ları ve bildirimleri
    if (input.attendees && input.attendees.length > 0) {
      await issueAttendeeInvitesAndNotify({
        eventId: created.id,
        branchId: actor.branchId,
        title: input.title.trim(),
        startDate: startDateIso,
        endDate: endDateIso,
        timezone: tz,
        location: input.location,
        description: input.description,
        version: 1,
        isPrivate: input.visibility === "private",
        mode: "invite",
        actor,
      }).catch(() => {})
    }

    // Onay gerekiyorsa onaylayıcıya bildirim gönder
    if (approvalEval.requiresApproval && approvalEval.approverUserId && approvalEval.approverUserId !== actor.userId) {
      await createNotification({
        userId: approvalEval.approverUserId,
        title: `Takvim Onay Talebi: ${input.visibility === "private" ? "Özel Etkinlik" : input.title.trim()}`,
        message: `${actor.fullName} onayınıza düşen bir etkinlik/kaynak talebi oluşturdu (${approvalEval.matchedRule?.name || "Onay Kuralı"}).`,
        type: "warning",
        moduleType: "takvim",
        link: `/dashboard/takvim?eventId=${encodeURIComponent(created.id)}`,
      }).catch(() => {})
    }

    // Olay yayıncısı & imzalı webhooklar
    void emitCalendarDomainEvent({
      branchId: actor.branchId,
      eventType: "CalendarEventCreated",
      eventId: created.id,
      actorUserId: actor.userId,
      title: input.title.trim(),
      isPrivate: input.visibility === "private",
      data: { startDate: startDateIso, endDate: endDateIso, ownerId, resourceIds },
    })

    const hydrated = await getCalendarEventById(created.id, actor)
    return {
      ok: true as const,
      event: hydrated!,
      conflictResult,
    }
  })
}

export async function updateCalendarEvent(
  rawId: string,
  input: Partial<UpsertCalendarEventInput> & {
    scope?: RecurrenceEditScope
    occurrenceDate?: string
    expectedVersion?: number
    confirmedWriteBack?: boolean
  },
  actor: CalendarActor
): Promise<
  | { ok: true; event: CalendarEventOccurrence; conflictResult: ConflictCheckResult }
  | {
      ok: false
      status: number
      error: string
      conflictResult?: ConflictCheckResult
      versionConflict?: boolean
      serverVersion?: number
      requiresConfirmation?: boolean
      confirmMessage?: string
    }
> {
  const cleanId = rawId.replace(/^appointment-/, "").split("__")[0]
  const existingRow = await prisma.appointment.findUnique({ where: { id: cleanId } }).catch(() => null)
  if (!existingRow) {
    return { ok: false, status: 404, error: "Etkinlik bulunamadı." }
  }

  const existing = normalizeAppointmentRow(existingRow)
  const [existingAttendeesRaw, branchShares] = await Promise.all([
    prisma.calendarAttendee.findMany({ where: { eventId: existing.id } }).catch(() => []),
    loadBranchShares(existing.branchId),
  ])
  const existingAttendees: CalendarAttendeeDTO[] = (existingAttendeesRaw as any[]).map((a) => ({
    id: a.id,
    eventId: a.eventId,
    userId: a.userId ?? null,
    email: a.email ?? null,
    displayName: a.displayName ?? null,
    role: a.role === "optional" ? "optional" : "required",
    responseStatus: a.responseStatus || "needs_action",
  }))

  // Tekil sunucu yetki kontrolü (`canEditEvent`) — asistan/delege destekli, başlık sızdırmaz
  const editDec = canEditEvent(
    existing,
    { userId: actor.userId, isAdmin: actor.isAdmin, department: actor.department },
    branchShares
  )
  if (!editDec.allowed) {
    return { ok: false, status: 403, error: editDec.reason || "Bu etkinliği düzenleme yetkiniz yok." }
  }

  // Çevrimdışı eşitleme iyimser sürüm kontrolü
  if (input.expectedVersion !== undefined && input.expectedVersion !== existing.version) {
    return {
      ok: false,
      status: 409,
      versionConflict: true,
      serverVersion: existing.version,
      error: `Sürüm çakışması: Sunucudaki güncel sürüm v${existing.version} (yerel v${input.expectedVersion}).`,
    }
  }

  // Otomatik modül etkinliği ise yalnızca güvenli beyaz liste + onay ile geri yaz
  if (existing.sourceType && existing.sourceType.startsWith("auto_") && input.startDate) {
    const wb = await executeCalendarWriteBackToSource({
      event: existing,
      newStartIso: input.startDate,
      confirmedWriteBack: input.confirmedWriteBack,
      actor,
    })
    if (!wb.ok) {
      return {
        ok: false,
        status: wb.status,
        error: wb.error,
        requiresConfirmation: wb.requiresConfirmation,
        confirmMessage: wb.confirmMessage,
      }
    }
  }

  const existingBookings = await prisma.calendarResourceBooking
    .findMany({ where: { eventId: existing.id } })
    .catch(() => [])
  const existingResIds = (existingBookings as any[])
    .filter((b) => b.status !== "cancelled")
    .map((b) => b.resourceId)
  const targetResourceIds =
    input.resourceIds !== undefined
      ? Array.from(new Set(input.resourceIds.filter(Boolean)))
      : existingResIds

  const tz = safeTimezone(input.timezone || existing.timezone)
  const allDay = input.allDay !== undefined ? input.allDay : existing.allDay
  let nextStartIso = input.startDate ? new Date(input.startDate).toISOString() : existing.startDate
  let nextEndIso = input.endDate ? new Date(input.endDate).toISOString() : existing.endDate
  let nextAllDayStart = existing.allDayStartDate
  let nextAllDayEnd = existing.allDayEndDate

  if (allDay) {
    const sYmd = input.allDayStartDate || (input.startDate ? getYmdInTimezone(input.startDate, tz) : existing.allDayStartDate || getYmdInTimezone(existing.startDate, tz))
    const eYmd = input.allDayEndDate || (input.endDate ? getYmdInTimezone(input.endDate, tz) : existing.allDayEndDate || sYmd)
    const b = allDayYmdToUtcBounds(sYmd, eYmd)
    nextStartIso = b.startUtc.toISOString()
    nextEndIso = b.endUtc.toISOString()
    nextAllDayStart = b.allDayStartDate
    nextAllDayEnd = b.allDayEndDate
  } else if (new Date(nextEndIso).getTime() <= new Date(nextStartIso).getTime()) {
    return { ok: false, status: 400, error: "Bitiş zamanı başlangıç zamanından sonra olmalıdır." }
  }

  const scope: RecurrenceEditScope =
    existing.recurrenceRule && input.occurrenceDate ? input.scope || "all" : "all"
  const lockIds = Array.from(new Set([...existingResIds, ...targetResourceIds]))

  return await withAtomicResourceLocks(lockIds, async () => {
    const conflictResult = await checkServerEventConflicts({
      branchId: existing.branchId,
      viewerUserId: actor.userId,
      excludeEventId: existing.id,
      occurrenceDate: input.occurrenceDate,
      startDate: nextStartIso,
      endDate: nextEndIso,
      allDay,
      allDayStartDate: nextAllDayStart,
      allDayEndDate: nextAllDayEnd,
      timezone: tz,
      busyStatus: input.busyStatus || existing.busyStatus,
      ownerId: input.ownerId !== undefined ? input.ownerId : existing.ownerId,
      attendeeUserIds: (input.attendees || existingAttendees)
        .map((a) => a.userId)
        .filter((x): x is string => Boolean(x)),
      resourceIds: targetResourceIds,
    })

    if (conflictResult.hasBlockingConflict) {
      const firstErr = conflictResult.conflicts.find((c) => c.severity === "error")
      return {
        ok: false as const,
        status: 409,
        error: firstErr?.message || "Kaynak çakışması nedeniyle işlem yapılamadı.",
        conflictResult,
      }
    }

    // DURUM 1: Tekrarlı etkinlikte yalnızca TEK oluşumu değiştir (override)
    if (scope === "single" && existing.recurrenceRule && input.occurrenceDate) {
      const occYmd = input.occurrenceDate.slice(0, 10)
      const existingEx = await prisma.calendarRecurrenceException
        .findFirst({ where: { eventId: existing.id, occurrenceDate: occYmd } })
        .catch(() => null)

      const overrideData = {
        eventId: existing.id,
        occurrenceDate: occYmd,
        exceptionType: "override",
        overrideStartDate: new Date(nextStartIso),
        overrideEndDate: new Date(nextEndIso),
        overrideTitle: input.title !== undefined ? input.title : null,
        overrideLocation: input.location !== undefined ? input.location : null,
        overrideDescription: input.description !== undefined ? input.description : null,
        overrideStatus: input.status !== undefined ? input.status : null,
        overrideVideoUrl: input.videoUrl !== undefined ? input.videoUrl : null,
        overrideCategoryId: input.categoryId !== undefined ? input.categoryId : null,
        overrideBusyStatus: input.busyStatus !== undefined ? input.busyStatus : null,
        createdById: actor.userId,
      }

      if (existingEx) {
        await prisma.calendarRecurrenceException.update({
          where: { id: existingEx.id },
          data: overrideData,
        })
      } else {
        await prisma.calendarRecurrenceException.create({ data: overrideData })
      }

      await prisma.appointment.update({
        where: { id: existing.id },
        data: { version: existing.version + 1 } as any,
      })

      await logCalendarAudit({
        actor,
        action: "UPDATE_CALENDAR_OCCURRENCE",
        resourceId: existing.id,
        ownerId: existing.ownerId,
        summary: `Tekrarlı etkinliğin ${occYmd} oluşumu güncellendi`,
        details: { occurrenceDate: occYmd },
      })

      const hydrated = await getCalendarEventById(existing.id, actor)
      return { ok: true as const, event: hydrated!, conflictResult }
    }

    // DURUM 2: "Bu ve sonrakiler" -> seriyi böl
    if (scope === "this_and_following" && existing.recurrenceRule && input.occurrenceDate) {
      const exceptionsRaw = await prisma.calendarRecurrenceException
        .findMany({ where: { eventId: existing.id } })
        .catch(() => [])
      const split = splitRecurrenceSeries(
        {
          ...existing,
          exceptions: (exceptionsRaw as any[]).map((e) => ({
            id: e.id,
            eventId: e.eventId,
            occurrenceDate: e.occurrenceDate,
            exceptionType: e.exceptionType,
            overrideStartDate: e.overrideStartDate ? new Date(e.overrideStartDate).toISOString() : null,
            overrideEndDate: e.overrideEndDate ? new Date(e.overrideEndDate).toISOString() : null,
            overrideTitle: e.overrideTitle,
            overrideLocation: e.overrideLocation,
            overrideDescription: e.overrideDescription,
            overrideStatus: e.overrideStatus,
            overrideVideoUrl: e.overrideVideoUrl,
            overrideCategoryId: e.overrideCategoryId,
            overrideBusyStatus: e.overrideBusyStatus,
          })),
        },
        input.occurrenceDate.slice(0, 10),
        {
          startDate: nextStartIso,
          endDate: nextEndIso,
          recurrenceRule: input.recurrenceRule !== undefined ? input.recurrenceRule : undefined,
        }
      )

      if (!split.masterFullyReplaced) {
        // Ana seriyi kırp
        await prisma.appointment.update({
          where: { id: existing.id },
          data: {
            recurrenceRule: split.truncatedMasterRule,
            version: existing.version + 1,
          } as any,
        })

        // Yeni seriyi oluştur
        const newMaster = await prisma.appointment.create({
          data: {
            branchId: existing.branchId,
            title: input.title ?? existing.title,
            description: input.description !== undefined ? input.description : existing.description,
            userId: input.ownerId ?? existing.ownerId ?? actor.userId,
            ownerId: input.ownerId ?? existing.ownerId ?? actor.userId,
            createdById: actor.userId,
            customerId: input.customerId !== undefined ? input.customerId : existing.customerId,
            customerName: input.customerName !== undefined ? input.customerName : existing.customerName,
            startDate: new Date(split.newSeriesStartDate),
            endDate: new Date(split.newSeriesEndDate),
            allDay,
            allDayStartDate: allDay ? getYmdInTimezone(split.newSeriesStartDate, "UTC") : null,
            allDayEndDate: allDay ? getYmdInTimezone(split.newSeriesEndDate, "UTC") : null,
            timezone: tz,
            color: existing.color || "var(--brand)",
            location: input.location !== undefined ? input.location : existing.location,
            videoUrl: input.videoUrl !== undefined ? input.videoUrl : existing.videoUrl,
            categoryId: input.categoryId !== undefined ? input.categoryId : existing.categoryId,
            priority: input.priority ?? existing.priority,
            status: input.status ?? existing.status,
            visibility: input.visibility ?? existing.visibility,
            busyStatus: input.busyStatus ?? existing.busyStatus,
            relatedType: input.relatedType !== undefined ? input.relatedType : existing.relatedType,
            relatedId: input.relatedId !== undefined ? input.relatedId : existing.relatedId,
            recurrenceRule: split.newSeriesRule,
            recurrenceParentId: existing.recurrenceParentId || existing.id,
            sourceType: existing.sourceType || "manual",
            icsUid: `${crypto.randomUUID()}@sunum-erp`,
            attachmentsJson: JSON.stringify(input.attachments ?? existing.attachments),
            version: 1,
          } as any,
        })

        // Gelecek istisnaları yeni seriye taşı
        for (const movedEx of split.movedExceptions) {
          if (movedEx.id) {
            await prisma.calendarRecurrenceException.update({
              where: { id: movedEx.id },
              data: { eventId: newMaster.id },
            })
          }
        }
        // Kaynak ve katılımcıları kopyala
        for (const att of input.attendees || existingAttendees) {
          if (!att.userId && !att.email) continue
          await prisma.calendarAttendee.create({
            data: {
              eventId: newMaster.id,
              userId: att.userId ?? null,
              email: att.email ?? null,
              displayName: att.displayName ?? null,
              role: att.role === "optional" ? "optional" : "required",
              responseStatus: "needs_action",
            },
          })
        }
        for (const rid of targetResourceIds) {
          await prisma.calendarResourceBooking.create({
            data: {
              branchId: existing.branchId,
              eventId: newMaster.id,
              resourceId: rid,
              startDate: new Date(split.newSeriesStartDate),
              endDate: new Date(split.newSeriesEndDate),
              status: "confirmed",
              createdById: actor.userId,
            },
          })
        }

        await logCalendarAudit({
          actor,
          action: "SPLIT_CALENDAR_SERIES",
          resourceId: newMaster.id,
          ownerId: input.ownerId ?? existing.ownerId,
          summary: `Tekrarlı seri ${input.occurrenceDate} tarihinden itibaren bölündü`,
          details: { parentId: existing.id, newSeriesId: newMaster.id },
        })

        const hydrated = await getCalendarEventById(newMaster.id, actor)
        return { ok: true as const, event: hydrated!, conflictResult }
      }
    }

    // DURUM 3: Tüm seriyi veya tekil etkinliği güncelle
    const nextRule =
      input.recurrenceRule !== undefined
        ? input.recurrenceRule
          ? (() => {
              const p = parseRRule(input.recurrenceRule)
              return p ? serializeRRule(p) : null
            })()
          : null
        : existing.recurrenceRule

    const updated = await prisma.appointment.update({
      where: { id: existing.id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        startDate: new Date(nextStartIso),
        endDate: new Date(nextEndIso),
        allDay,
        allDayStartDate: nextAllDayStart,
        allDayEndDate: nextAllDayEnd,
        timezone: tz,
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
        ...(input.busyStatus !== undefined ? { busyStatus: input.busyStatus } : {}),
        ...(input.customerId !== undefined ? { customerId: input.customerId } : {}),
        ...(input.customerName !== undefined ? { customerName: input.customerName } : {}),
        ...(input.relatedType !== undefined ? { relatedType: input.relatedType } : {}),
        ...(input.relatedId !== undefined ? { relatedId: input.relatedId } : {}),
        ...(input.ownerId !== undefined ? { ownerId: input.ownerId, userId: input.ownerId } : {}),
        ...(input.attachments !== undefined ? { attachmentsJson: JSON.stringify(input.attachments) } : {}),
        ...(input.prepNote !== undefined ? { prepNote: input.prepNote } : {}),
        ...(input.cancelReason !== undefined ? { cancelReason: input.cancelReason } : {}),
        ...(input.status === "cancelled" && existing.status !== "cancelled"
          ? { cancelledAt: new Date() }
          : {}),
        ...(input.startDate && new Date(nextStartIso).getTime() !== new Date(existing.startDate).getTime()
          ? { rescheduleCount: Number((existingRow as any).rescheduleCount || 0) + 1 }
          : {}),
        recurrenceRule: nextRule,
        version: existing.version + 1,
      } as any,
    })

    // Katılımcıları senkronize et
    if (input.attendees !== undefined) {
      await prisma.calendarAttendee.deleteMany({ where: { eventId: existing.id } }).catch(() => {})
      for (const att of input.attendees) {
        if (!att.userId && !att.email) continue
        await prisma.calendarAttendee.create({
          data: {
            eventId: existing.id,
            userId: att.userId ?? null,
            email: att.email ?? null,
            displayName: att.displayName ?? att.email ?? null,
            role: att.role === "optional" ? "optional" : "required",
            responseStatus: "needs_action",
          },
        })
      }
    }

    // Kaynak rezervasyonlarını senkronize et
    if (input.resourceIds !== undefined || input.startDate || input.endDate) {
      await prisma.calendarResourceBooking.deleteMany({ where: { eventId: existing.id } }).catch(() => {})
      for (const rid of targetResourceIds) {
        await prisma.calendarResourceBooking.create({
          data: {
            branchId: existing.branchId,
            eventId: existing.id,
            resourceId: rid,
            startDate: new Date(nextStartIso),
            endDate: new Date(nextEndIso),
            status: "confirmed",
            createdById: actor.userId,
          },
        })
      }
    }

    // Toplantı tamamlandı kancası (Notlar/Görevler eventPublisher ile ortak)
    if (input.status === "completed" && existing.status !== "completed") {
      try {
        const { publishActivityEvent } = await import("@/lib/notes-tasks/eventPublisher")
        await publishActivityEvent({
          eventType: "MeetingCompleted",
          entityType: "record",
          entityId: updated.id,
          actorUserId: actor.userId,
          branchId: existing.branchId,
          title: `Toplantı tamamlandı: ${existing.visibility === "private" ? "Etkinlik" : updated.title}`,
          summary: null,
          metadata: { appointmentId: updated.id, completedAt: new Date().toISOString() },
          followerNotificationChannel: "none",
          link: "/dashboard/takvim",
          moduleType: "notes",
        })
      } catch {
        // Kanca hatası ana işlemi etkilemez
      }
    }

    await logCalendarAudit({
      actor,
      action: "UPDATE_CALENDAR_EVENT",
      resourceId: existing.id,
      ownerId: input.ownerId ?? existing.ownerId,
      summary: `Takvim etkinliği güncellendi (${existing.visibility === "private" ? "Özel etkinlik" : updated.title})`,
      details: { scope, version: existing.version + 1 },
    })

    if (input.reminders !== undefined) {
      await upsertEventReminders(existing.id, input.reminders, actor).catch(() => {})
    }

    // Güncelleme / İptal bildirimleri (sürüm no ile)
    const isNowCancelled = input.status === "cancelled" && existing.status !== "cancelled"
    await issueAttendeeInvitesAndNotify({
      eventId: existing.id,
      branchId: existing.branchId,
      title: updated.title,
      startDate: nextStartIso,
      endDate: nextEndIso,
      timezone: tz,
      location: updated.location,
      description: updated.description,
      version: existing.version + 1,
      isPrivate: existing.visibility === "private",
      mode: isNowCancelled ? "cancel" : "update",
      actor,
      cancelReason: input.cancelReason,
    }).catch(() => {})

    void emitCalendarDomainEvent({
      branchId: existing.branchId,
      eventType: isNowCancelled ? "CalendarEventCancelled" : "CalendarEventUpdated",
      eventId: existing.id,
      actorUserId: actor.userId,
      title: updated.title,
      isPrivate: existing.visibility === "private",
      data: { startDate: nextStartIso, endDate: nextEndIso, version: existing.version + 1, status: updated.status },
    })

    const hydrated = await getCalendarEventById(existing.id, actor)
    return { ok: true as const, event: hydrated!, conflictResult }
  })
}

export async function deleteCalendarEvent(
  rawId: string,
  params: { scope?: RecurrenceEditScope; occurrenceDate?: string },
  actor: CalendarActor
): Promise<{ ok: true; deletedScope: RecurrenceEditScope } | { ok: false; status: number; error: string }> {
  const cleanId = rawId.replace(/^appointment-/, "").split("__")[0]
  const existingRow = await prisma.appointment.findUnique({ where: { id: cleanId } }).catch(() => null)
  if (!existingRow) {
    return { ok: false, status: 404, error: "Etkinlik bulunamadı." }
  }
  const existing = normalizeAppointmentRow(existingRow)
  if (existing.sourceType && existing.sourceType.startsWith("auto_")) {
    return {
      ok: false,
      status: 403,
      error: "Otomatik modül etkinlikleri elle silinemez; kaynak kayıt kapatıldığında takvimden otomatik kalkar.",
    }
  }
  const branchShares = await loadBranchShares(existing.branchId)
  const editDec = canEditEvent(
    existing,
    { userId: actor.userId, isAdmin: actor.isAdmin, department: actor.department },
    branchShares
  )
  if (!editDec.allowed) {
    return { ok: false, status: 403, error: "Bu etkinliği silme yetkiniz yok." }
  }

  const scope: RecurrenceEditScope =
    existing.recurrenceRule && params.occurrenceDate ? params.scope || "all" : "all"

  if (scope === "single" && existing.recurrenceRule && params.occurrenceDate) {
    const occYmd = params.occurrenceDate.slice(0, 10)
    const ex = await prisma.calendarRecurrenceException
      .findFirst({ where: { eventId: existing.id, occurrenceDate: occYmd } })
      .catch(() => null)
    if (ex) {
      await prisma.calendarRecurrenceException.update({
        where: { id: ex.id },
        data: { exceptionType: "skip" },
      })
    } else {
      await prisma.calendarRecurrenceException.create({
        data: {
          eventId: existing.id,
          occurrenceDate: occYmd,
          exceptionType: "skip",
          createdById: actor.userId,
        },
      })
    }
    await logCalendarAudit({
      actor,
      action: "SKIP_CALENDAR_OCCURRENCE",
      resourceId: existing.id,
      ownerId: existing.ownerId,
      summary: `Tekrarlı etkinliğin ${occYmd} oluşumu atlandı (EXDATE)`,
    })
    return { ok: true, deletedScope: "single" }
  }

  if (scope === "this_and_following" && existing.recurrenceRule && params.occurrenceDate) {
    const occYmd = params.occurrenceDate.slice(0, 10)
    const anchorYmd = existing.allDay
      ? existing.allDayStartDate || getYmdInTimezone(existing.startDate, "UTC")
      : getYmdInTimezone(existing.startDate, existing.timezone)

    if (occYmd > anchorYmd) {
      const parsed = parseRRule(existing.recurrenceRule)
      if (parsed) {
        const nextRule = serializeRRule({
          ...parsed,
          count: undefined,
          until: addDaysToYmd(occYmd, -1),
        })
        await prisma.appointment.update({
          where: { id: existing.id },
          data: { recurrenceRule: nextRule, version: existing.version + 1 } as any,
        })
        await logCalendarAudit({
          actor,
          action: "TRUNCATE_CALENDAR_SERIES",
          resourceId: existing.id,
          ownerId: existing.ownerId,
          summary: `Tekrarlı seri ${occYmd} tarihinden itibaren sonlandırıldı`,
        })
        return { ok: true, deletedScope: "this_and_following" }
      }
    }
  }

  // Tüm etkinlik / seri silinir
  await Promise.all([
    prisma.calendarAttendee.deleteMany({ where: { eventId: existing.id } }).catch(() => {}),
    prisma.calendarResourceBooking.deleteMany({ where: { eventId: existing.id } }).catch(() => {}),
    prisma.calendarRecurrenceException.deleteMany({ where: { eventId: existing.id } }).catch(() => {}),
  ])
  await prisma.appointment.delete({ where: { id: existing.id } })

  await logCalendarAudit({
    actor,
    action: "DELETE_CALENDAR_EVENT",
    resourceId: existing.id,
    ownerId: existing.ownerId,
    summary: `Takvim etkinliği silindi (${existing.visibility === "private" ? "Özel etkinlik" : existing.title})`,
  })

  return { ok: true, deletedScope: "all" }
}

/**
 * Seçili aralık veya abonelik beslemesi için RFC 5545 ICS içeriği üretir.
 * Özel etkinlikler yetkisiz kullanıcılar ve abonelik beslemeleri için "Meşgul" olarak yazılır.
 */
export async function exportCalendarToIcs(params: {
  branchId: string
  viewerUserId: string | null
  from: Date
  to: Date
  calendarName?: string
  maskAllPrivate?: boolean
  ownerIds?: string[]
  categoryIds?: string[]
}): Promise<string> {
  const [rawAppointments, rawCategories, rawAttendees, rawExceptions] = await Promise.all([
    prisma.appointment.findMany({ where: { branchId: params.branchId } }).catch(() => []),
    prisma.calendarCategory.findMany().catch(() => []),
    prisma.calendarAttendee.findMany().catch(() => []),
    prisma.calendarRecurrenceException.findMany().catch(() => []),
  ])

  const catNameMap = new Map<string, string>()
  for (const c of rawCategories as any[]) catNameMap.set(c.id, c.name)

  const attMap = new Map<string, CalendarAttendeeDTO[]>()
  for (const a of rawAttendees as any[]) {
    const list = attMap.get(a.eventId) || []
    list.push({
      id: a.id,
      eventId: a.eventId,
      userId: a.userId ?? null,
      email: a.email ?? null,
      displayName: a.displayName ?? null,
      role: a.role === "optional" ? "optional" : "required",
      responseStatus: a.responseStatus || "needs_action",
    })
    attMap.set(a.eventId, list)
  }

  const exdateMap = new Map<string, string[]>()
  for (const ex of rawExceptions as any[]) {
    if (ex.exceptionType !== "skip") continue
    const list = exdateMap.get(ex.eventId) || []
    list.push(ex.occurrenceDate)
    exdateMap.set(ex.eventId, list)
  }

  const ownerSet = params.ownerIds?.length ? new Set(params.ownerIds) : null
  const catSet = params.categoryIds?.length ? new Set(params.categoryIds) : null

  const icsEvents: IcsEventInput[] = []

  for (const raw of rawAppointments as any[]) {
    const ev = normalizeAppointmentRow(raw)
    if (ownerSet && (!ev.ownerId || !ownerSet.has(ev.ownerId))) continue
    if (catSet && (!ev.categoryId || !catSet.has(ev.categoryId))) continue

    // Aralıkla kesişmeyen tekrarsız kayıtları ele
    if (!ev.recurrenceRule) {
      const sMs = new Date(ev.startDate).getTime()
      const eMs = new Date(ev.endDate).getTime()
      if (eMs < params.from.getTime() || sMs > params.to.getTime()) continue
    }

    const attendees = attMap.get(ev.id) || []
    const authorized =
      !params.maskAllPrivate && canViewPrivateEventDetails(ev, params.viewerUserId, attendees)

    icsEvents.push({
      uid: ev.icsUid || `${ev.id}@sunum-erp`,
      sequence: ev.version,
      title: authorized ? ev.title : ev.visibility === "private" ? "Meşgul" : ev.title,
      description: authorized ? ev.description : ev.visibility === "private" ? null : ev.description,
      location: authorized ? ev.location : ev.visibility === "private" ? null : ev.location,
      videoUrl: authorized ? ev.videoUrl : ev.visibility === "private" ? null : ev.videoUrl,
      startDate: ev.startDate,
      endDate: ev.endDate,
      allDay: ev.allDay,
      allDayStartDate: ev.allDayStartDate,
      allDayEndDate: ev.allDayEndDate,
      timezone: ev.timezone,
      recurrenceRule: ev.recurrenceRule,
      exdates: exdateMap.get(ev.id) || [],
      status: ev.status,
      visibility: ev.visibility,
      busyStatus: ev.busyStatus,
      priority: ev.priority,
      categoryName: ev.categoryId ? catNameMap.get(ev.categoryId) || null : null,
      attendees: authorized ? attendees : ev.visibility === "private" ? [] : attendees,
    })
  }

  return generateIcsCalendar(icsEvents, {
    calendarName: params.calendarName || "Sunum ERP Takvim",
    maskPrivate: true,
  })
}

export async function previewIcsImport(
  icsText: string,
  branchId: string,
  defaultTimezone = "Europe/Istanbul"
): Promise<{
  events: Array<ParsedIcsEvent & { isDuplicate: boolean; existingEventId?: string }>
  newCount: number
  duplicateCount: number
  warnings: string[]
}> {
  const parsed = parseIcsCalendar(icsText, defaultTimezone)
  const existingRows = await prisma.appointment.findMany({ where: { branchId } }).catch(() => [])
  const uidMap = new Map<string, string>()
  for (const r of existingRows as any[]) {
    if (r.icsUid) uidMap.set(String(r.icsUid), String(r.id))
  }

  let newCount = 0
  let duplicateCount = 0
  const enriched = parsed.events.map((ev) => {
    const existingId = uidMap.get(ev.uid)
    const isDuplicate = Boolean(existingId)
    if (isDuplicate) duplicateCount++
    else newCount++
    return { ...ev, isDuplicate, existingEventId: existingId }
  })

  return { events: enriched, newCount, duplicateCount, warnings: parsed.warnings }
}

export async function commitIcsImport(
  icsText: string,
  actor: CalendarActor,
  options?: { categoryId?: string | null; defaultTimezone?: string }
): Promise<{ importedCount: number; skippedDuplicates: number; warnings: string[] }> {
  const preview = await previewIcsImport(
    icsText,
    actor.branchId,
    options?.defaultTimezone || "Europe/Istanbul"
  )

  let importedCount = 0
  let skippedDuplicates = 0

  for (const ev of preview.events) {
    if (ev.isDuplicate) {
      skippedDuplicates++
      continue
    }

    const created = await prisma.appointment.create({
      data: {
        branchId: actor.branchId,
        title: ev.title,
        description: ev.description,
        userId: actor.userId,
        ownerId: actor.userId,
        createdById: actor.userId,
        startDate: new Date(ev.startDate),
        endDate: new Date(ev.endDate),
        allDay: ev.allDay,
        allDayStartDate: ev.allDayStartDate,
        allDayEndDate: ev.allDayEndDate,
        timezone: ev.timezone,
        color: "var(--brand)",
        location: ev.location,
        videoUrl: ev.videoUrl,
        categoryId: options?.categoryId ?? null,
        priority: ev.priority,
        status: ev.status,
        visibility: ev.visibility,
        busyStatus: ev.busyStatus,
        recurrenceRule: ev.recurrenceRule,
        sourceType: "ics_import",
        icsUid: ev.uid,
        version: ev.sequence || 1,
      } as any,
    })

    for (const exYmd of ev.exdates) {
      await prisma.calendarRecurrenceException
        .create({
          data: {
            eventId: created.id,
            occurrenceDate: exYmd,
            exceptionType: "skip",
            createdById: actor.userId,
          },
        })
        .catch(() => {})
    }

    for (const att of ev.attendees) {
      await prisma.calendarAttendee
        .create({
          data: {
            eventId: created.id,
            userId: att.userId ?? null,
            email: att.email ?? null,
            displayName: att.displayName ?? null,
            role: att.role,
            responseStatus: att.responseStatus,
          },
        })
        .catch(() => {})
    }

    importedCount++
  }

  await logCalendarAudit({
    actor,
    action: "IMPORT_CALENDAR_ICS",
    summary: `ICS içe aktarıldı (${importedCount} yeni, ${skippedDuplicates} mükerrer atlandı)`,
    details: { importedCount, skippedDuplicates },
  })

  return { importedCount, skippedDuplicates, warnings: preview.warnings }
}
