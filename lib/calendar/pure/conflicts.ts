/**
 * Takvim Modülü — Saf Çakışma Tespiti & Alternatif Slot Önerisi (İstemci + Sunucu Güvenli)
 *
 * - Kişi (sahip), katılımcı ve kaynak bazlı zaman çakışması (tekrarlı oluşumlar dahil).
 * - Çalışma saatleri dışı, tatil günü ve personel izin günü uyarıları.
 * - Çakışma halinde çalışma saatleri içinde müsait alternatif zaman önerisi.
 */

import type {
  CalendarBusyStatus,
  CalendarHolidayDTO,
  CalendarLeaveBlockDTO,
  CalendarWorkingHoursDTO,
  ConflictCheckResult,
  ConflictItem,
  ConflictSlotSuggestion,
  WeeklySchedule,
} from "./types"
import { DEFAULT_WEEKLY_SCHEDULE } from "./palette"
import {
  addDaysToYmd,
  getMinutesOfDayInTimezone,
  getTimeHmInTimezone,
  getWeekdayOfYmd,
  getYmdInTimezone,
  parseHmToMinutes,
  parseYmd,
  safeTimezone,
  zonedLocalToUtc,
} from "./timezone"

export interface ConflictCandidate {
  eventId?: string // Güncelleme sırasında kendini hariç tutmak için
  occurrenceDate?: string
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  allDay?: boolean
  allDayStartDate?: string | null
  allDayEndDate?: string | null
  timezone?: string
  busyStatus?: CalendarBusyStatus
  ownerId?: string | null
  ownerName?: string | null
  attendeeUserIds?: string[]
  resourceIds?: string[]
}

export interface ExistingBusyOccurrence {
  eventId: string
  occurrenceDate?: string
  title: string
  isMaskedPrivate?: boolean
  startDate: string
  endDate: string
  allDay?: boolean
  status?: string
  busyStatus?: CalendarBusyStatus
  ownerId?: string | null
  ownerName?: string | null
  attendeeUserIds?: string[]
  resourceIds?: string[]
}

export interface ConflictCheckContext {
  existingOccurrences: ExistingBusyOccurrence[]
  resourcesById?: Record<string, { id: string; name: string }>
  usersById?: Record<string, { id: string; fullName: string }>
  workingHours?: CalendarWorkingHoursDTO | null
  holidays?: CalendarHolidayDTO[]
  leaveBlocks?: CalendarLeaveBlockDTO[]
  /** Alternatif öneri üretilsin mi (varsayılan true) */
  includeSuggestions?: boolean
}

export function intervalsOverlap(aStartMs: number, aEndMs: number, bStartMs: number, bEndMs: number): boolean {
  return aStartMs < bEndMs && bStartMs < aEndMs
}

export function isHolidayOnYmd(ymd: string, holidays: CalendarHolidayDTO[]): CalendarHolidayDTO | null {
  const mmdd = ymd.slice(5, 10)
  for (const h of holidays) {
    if (h.isWorkingDay) continue
    const start = h.date.slice(0, 10)
    const end = (h.endDate || h.date).slice(0, 10)
    if (ymd >= start && ymd <= end) return h
    if (h.isRecurringYearly) {
      const hStartMmdd = start.slice(5, 10)
      const hEndMmdd = end.slice(5, 10)
      if (mmdd >= hStartMmdd && mmdd <= hEndMmdd) return h
    }
  }
  return null
}

export function checkWorkingHoursWarning(
  startIso: string,
  endIso: string,
  allDay: boolean,
  workingHours?: CalendarWorkingHoursDTO | null
): ConflictItem | null {
  if (allDay) return null
  const tz = safeTimezone(workingHours?.timezone || "Europe/Istanbul")
  const schedule: WeeklySchedule = workingHours?.schedule || DEFAULT_WEEKLY_SCHEDULE
  const startYmd = getYmdInTimezone(startIso, tz)
  const wdKey = String(getWeekdayOfYmd(startYmd))
  const dayRule = schedule[wdKey]

  if (!dayRule || !dayRule.enabled) {
    return {
      kind: "outside_working_hours",
      severity: "warning",
      message: `${startYmd} çalışma günü değil (çalışma saatleri dışında).`,
      date: startYmd,
    }
  }

  const startMin = getMinutesOfDayInTimezone(startIso, tz)
  const endMin = getMinutesOfDayInTimezone(endIso, tz)
  const workStart = parseHmToMinutes(dayRule.start)
  const workEnd = parseHmToMinutes(dayRule.end)

  if (startMin < workStart || (endMin > workEnd && endMin > startMin)) {
    return {
      kind: "outside_working_hours",
      severity: "warning",
      message: `Etkinlik çalışma saatleri (${dayRule.start}–${dayRule.end}) dışında kalıyor.`,
      date: startYmd,
    }
  }

  if (dayRule.breakStart && dayRule.breakEnd) {
    const bStart = parseHmToMinutes(dayRule.breakStart)
    const bEnd = parseHmToMinutes(dayRule.breakEnd)
    if (intervalsOverlap(startMin, endMin, bStart, bEnd)) {
      return {
        kind: "outside_working_hours",
        severity: "warning",
        message: `Etkinlik öğle arası (${dayRule.breakStart}–${dayRule.breakEnd}) ile kesişiyor.`,
        date: startYmd,
      }
    }
  }

  return null
}

export function detectConflicts(
  candidate: ConflictCandidate,
  context: ConflictCheckContext
): ConflictCheckResult {
  const conflicts: ConflictItem[] = []
  const cStartMs = new Date(candidate.startDate).getTime()
  const cEndMs = new Date(candidate.endDate).getTime()
  const candidateResources = new Set(candidate.resourceIds || [])
  const candidateAttendees = new Set(candidate.attendeeUserIds || [])

  // 1. Etkinlik çakışmaları (Sahip, Katılımcı, Kaynak)
  if (candidate.busyStatus !== "free") {
    for (const ex of context.existingOccurrences) {
      if (ex.status === "cancelled") continue
      if (ex.busyStatus === "free") continue
      // Aynı kaydın aynı oluşumunu kendisiyle çarpıştırma
      if (
        candidate.eventId &&
        ex.eventId === candidate.eventId &&
        (!candidate.occurrenceDate || !ex.occurrenceDate || ex.occurrenceDate === candidate.occurrenceDate)
      ) {
        continue
      }

      const eStartMs = new Date(ex.startDate).getTime()
      const eEndMs = new Date(ex.endDate).getTime()
      if (!intervalsOverlap(cStartMs, cEndMs, eStartMs, eEndMs)) continue

      // Özel etkinlik başlığını asla sızdırma
      const safeTitle = ex.isMaskedPrivate ? "Meşgul" : ex.title

      // Kaynak çakışması (ENGELLENİR — error)
      for (const rId of ex.resourceIds || []) {
        if (candidateResources.has(rId)) {
          const rName = context.resourcesById?.[rId]?.name || rId
          conflicts.push({
            kind: "resource_overlap",
            severity: "error",
            message: `Kaynak çakışması: "${rName}" bu saat aralığında dolu (${safeTitle}).`,
            conflictingEventId: ex.isMaskedPrivate ? undefined : ex.eventId,
            conflictingTitle: safeTitle,
            resourceId: rId,
            resourceName: rName,
          })
        }
      }

      // Kişi (sahip) çakışması (uyarı)
      if (candidate.ownerId && ex.ownerId && candidate.ownerId === ex.ownerId) {
        const uName = context.usersById?.[candidate.ownerId]?.fullName || ex.ownerName || "Kullanıcı"
        conflicts.push({
          kind: "owner_overlap",
          severity: "warning",
          message: `Kişi çakışması: ${uName} bu saatte başka bir etkinlikte (${safeTitle}).`,
          conflictingEventId: ex.isMaskedPrivate ? undefined : ex.eventId,
          conflictingTitle: safeTitle,
          userId: candidate.ownerId,
          userName: uName,
        })
      }

      // Katılımcı çakışması (uyarı)
      const exPeople = new Set<string>([
        ...(ex.ownerId ? [ex.ownerId] : []),
        ...(ex.attendeeUserIds || []),
      ])
      for (const attUid of candidateAttendees) {
        if (attUid === candidate.ownerId) continue
        if (exPeople.has(attUid)) {
          const uName = context.usersById?.[attUid]?.fullName || "Katılımcı"
          conflicts.push({
            kind: "attendee_overlap",
            severity: "warning",
            message: `Katılımcı çakışması: ${uName} bu saatte meşgul (${safeTitle}).`,
            conflictingEventId: ex.isMaskedPrivate ? undefined : ex.eventId,
            conflictingTitle: safeTitle,
            userId: attUid,
            userName: uName,
          })
        }
      }
    }
  }

  // 2. Çalışma saatleri uyarısı
  const whWarning = checkWorkingHoursWarning(
    candidate.startDate,
    candidate.endDate,
    Boolean(candidate.allDay),
    context.workingHours
  )
  if (whWarning) conflicts.push(whWarning)

  // 3. Tatil günü uyarısı
  const tz = safeTimezone(candidate.timezone || context.workingHours?.timezone || "Europe/Istanbul")
  const checkYmd = candidate.allDay && candidate.allDayStartDate
    ? candidate.allDayStartDate
    : getYmdInTimezone(candidate.startDate, tz)

  if (context.holidays && context.holidays.length > 0) {
    const hol = isHolidayOnYmd(checkYmd, context.holidays)
    if (hol) {
      conflicts.push({
        kind: "holiday",
        severity: "warning",
        message: `Tatil günü uyarısı: ${hol.title} (${checkYmd}).`,
        date: checkYmd,
      })
    }
  }

  // 4. Personel izin günü uyarısı
  if (context.leaveBlocks && context.leaveBlocks.length > 0) {
    const involvedUsers = new Set<string>([
      ...(candidate.ownerId ? [candidate.ownerId] : []),
      ...candidateAttendees,
    ])
    for (const leave of context.leaveBlocks) {
      if (checkYmd >= leave.startDate && checkYmd <= leave.endDate) {
        if (!leave.userId || involvedUsers.has(leave.userId)) {
          conflicts.push({
            kind: "leave_day",
            severity: "warning",
            message: `İzin uyarısı: ${leave.userName} bu tarihte izinde (${leave.leaveType}).`,
            userId: leave.userId || undefined,
            userName: leave.userName,
            date: checkYmd,
          })
        }
      }
    }
  }

  const hasBlockingConflict = conflicts.some((c) => c.severity === "error")
  const hasWarnings = conflicts.some((c) => c.severity === "warning")

  // 5. Çakışma varsa alternatif boş saat önerileri üret
  const suggestions =
    (hasBlockingConflict || conflicts.some((c) => c.kind === "owner_overlap")) &&
    context.includeSuggestions !== false &&
    !candidate.allDay
      ? suggestAlternativeSlots(candidate, context, 3)
      : []

  return {
    hasBlockingConflict,
    hasWarnings,
    conflicts,
    suggestions,
  }
}

export function suggestAlternativeSlots(
  candidate: ConflictCandidate,
  context: ConflictCheckContext,
  limit = 3
): ConflictSlotSuggestion[] {
  const tz = safeTimezone(candidate.timezone || context.workingHours?.timezone || "Europe/Istanbul")
  const schedule = context.workingHours?.schedule || DEFAULT_WEEKLY_SCHEDULE
  const durationMs = Math.max(
    15 * 60000,
    new Date(candidate.endDate).getTime() - new Date(candidate.startDate).getTime()
  )
  const durationMin = Math.ceil(durationMs / 60000)

  const baseYmd = getYmdInTimezone(candidate.startDate, tz)
  const baseMin = getMinutesOfDayInTimezone(candidate.startDate, tz)
  const suggestions: ConflictSlotSuggestion[] = []

  for (let dayOffset = 0; dayOffset < 7 && suggestions.length < limit; dayOffset++) {
    const ymd = addDaysToYmd(baseYmd, dayOffset)
    if (context.holidays && isHolidayOnYmd(ymd, context.holidays)) continue

    const wdKey = String(getWeekdayOfYmd(ymd))
    const dayRule = schedule[wdKey]
    if (!dayRule || !dayRule.enabled) continue

    const workStart = parseHmToMinutes(dayRule.start)
    const workEnd = parseHmToMinutes(dayRule.end)
    const bStart = dayRule.breakStart ? parseHmToMinutes(dayRule.breakStart) : -1
    const bEnd = dayRule.breakEnd ? parseHmToMinutes(dayRule.breakEnd) : -1

    const scanStart =
      dayOffset === 0
        ? Math.max(workStart, Math.ceil((baseMin + 30) / 30) * 30)
        : workStart

    const parsed = parseYmd(ymd)
    if (!parsed) continue

    for (let min = scanStart; min + durationMin <= workEnd && suggestions.length < limit; min += 30) {
      if (bStart >= 0 && bEnd > bStart && intervalsOverlap(min, min + durationMin, bStart, bEnd)) {
        continue
      }
      const startUtc = zonedLocalToUtc(
        {
          year: parsed.year,
          month: parsed.month,
          day: parsed.day,
          hour: Math.floor(min / 60),
          minute: min % 60,
        },
        tz
      )
      const endUtc = new Date(startUtc.getTime() + durationMs)

      const check = detectConflicts(
        {
          ...candidate,
          startDate: startUtc.toISOString(),
          endDate: endUtc.toISOString(),
        },
        { ...context, includeSuggestions: false }
      )

      const hasOverlap = check.conflicts.some(
        (c) =>
          c.kind === "resource_overlap" ||
          c.kind === "owner_overlap" ||
          c.kind === "attendee_overlap"
      )
      if (!hasOverlap) {
        suggestions.push({
          startDate: startUtc.toISOString(),
          endDate: endUtc.toISOString(),
          label: `${ymd} ${getTimeHmInTimezone(startUtc, tz)} – ${getTimeHmInTimezone(endUtc, tz)}`,
        })
      }
    }
  }

  return suggestions
}
