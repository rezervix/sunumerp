/**
 * Takvim Modülü — Saf Müsaitlik (Zamanlama) Asistanı Motoru (D)
 *
 * Seçili katılımcılar ve kaynaklar için ortak boş zaman dilimlerini hesaplar:
 * - Her katılımcının kendi zaman dilimindeki çalışma saatleri ve öğle arası
 * - Tatil günleri ve personel izin günleri
 * - Mevcut etkinlikler (özel etkinlikler yalnızca opak "Meşgul" olarak sayılır; sızıntı YOK)
 * - Gün içi doluluk çubukları (ParticipantBusyRowDTO)
 */

import type {
  CalendarHolidayDTO,
  CalendarLeaveBlockDTO,
  CalendarWorkingHoursDTO,
} from "./types"
import type {
  AvailabilitySlotDTO,
  ParticipantBusyRowDTO,
  ParticipantBusySegment,
} from "./part2Types"
import { DEFAULT_WEEKLY_SCHEDULE } from "./palette"
import { intervalsOverlap, isHolidayOnYmd, type ExistingBusyOccurrence } from "./conflicts"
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

export interface FindSlotsInput {
  startYmd: string
  daysCount?: number // varsayılan 5 iş günü / 7 takvim günü
  durationMinutes: number
  stepMinutes?: number // varsayılan 30
  viewerTimezone: string
  participantUserIds: string[]
  resourceIds: string[]
  usersById: Record<string, { id: string; fullName: string }>
  resourcesById: Record<string, { id: string; name: string }>
  workingHoursByUser: Record<string, CalendarWorkingHoursDTO>
  defaultWorkingHours: CalendarWorkingHoursDTO
  existingOccurrences: ExistingBusyOccurrence[]
  holidays: CalendarHolidayDTO[]
  leaveBlocks: CalendarLeaveBlockDTO[]
  excludeEventId?: string
  limit?: number
}

export function findCommonAvailableSlots(input: FindSlotsInput): AvailabilitySlotDTO[] {
  const viewerTz = safeTimezone(input.viewerTimezone)
  const durationMin = Math.max(15, Math.min(480, input.durationMinutes || 60))
  const stepMin = Math.max(15, Math.min(60, input.stepMinutes || 30))
  const daysCount = Math.max(1, Math.min(14, input.daysCount || 7))
  const limit = Math.max(1, Math.min(20, input.limit || 8))

  const participantSet = new Set(input.participantUserIds.filter(Boolean))
  const resourceSet = new Set(input.resourceIds.filter(Boolean))

  // İlgili meşgul aralıkları önceden süz
  const relevantBusy = input.existingOccurrences.filter((ex) => {
    if (ex.status === "cancelled" || ex.busyStatus === "free") return false
    if (input.excludeEventId && ex.eventId === input.excludeEventId) return false
    const touchesPerson =
      (ex.ownerId && participantSet.has(ex.ownerId)) ||
      (ex.attendeeUserIds || []).some((u) => participantSet.has(u))
    const touchesResource = (ex.resourceIds || []).some((r) => resourceSet.has(r))
    return touchesPerson || touchesResource
  })

  const candidates: AvailabilitySlotDTO[] = []

  for (let d = 0; d < daysCount; d++) {
    const ymd = addDaysToYmd(input.startYmd, d)
    const parsed = parseYmd(ymd)
    if (!parsed) continue

    if (isHolidayOnYmd(ymd, input.holidays)) continue

    // İzinli katılımcı varsa o günü atla
    const anyoneOnLeave = Array.from(participantSet).some((uid) =>
      input.leaveBlocks.some((lv) => lv.userId === uid && ymd >= lv.startDate && ymd <= lv.endDate)
    )
    if (anyoneOnLeave) continue

    const wdViewer = String(getWeekdayOfYmd(ymd))
    const viewerRule =
      (input.defaultWorkingHours.schedule || DEFAULT_WEEKLY_SCHEDULE)[wdViewer]
    if (!viewerRule?.enabled) continue

    const scanStart = Math.max(7 * 60, parseHmToMinutes(viewerRule.start))
    const scanEnd = Math.min(21 * 60, parseHmToMinutes(viewerRule.end))

    for (let m = scanStart; m + durationMin <= scanEnd; m += stepMin) {
      const startUtc = zonedLocalToUtc(
        { year: parsed.year, month: parsed.month, day: parsed.day, hour: Math.floor(m / 60), minute: m % 60 },
        viewerTz
      )
      const endUtc = new Date(startUtc.getTime() + durationMin * 60000)
      const sMs = startUtc.getTime()
      const eMs = endUtc.getTime()

      // Çakışma kontrolü (özel etkinlikler de dahil — yalnızca meşgul kabul edilir)
      const hasCollision = relevantBusy.some((ex) =>
        intervalsOverlap(sMs, eMs, new Date(ex.startDate).getTime(), new Date(ex.endDate).getTime())
      )
      if (hasCollision) continue

      // Tüm katılımcıların kendi zaman dilimlerinde çalışma saatlerine uyum skoru
      let allWithinWorkingHours = true
      let hitsBreak = false
      const notes: string[] = []

      for (const uid of participantSet) {
        const wh = input.workingHoursByUser[uid] || input.defaultWorkingHours
        const pTz = safeTimezone(wh.timezone)
        const pYmd = getYmdInTimezone(startUtc, pTz)
        const pRule = (wh.schedule || DEFAULT_WEEKLY_SCHEDULE)[String(getWeekdayOfYmd(pYmd))]
        if (!pRule?.enabled) {
          allWithinWorkingHours = false
          notes.push(`${input.usersById[uid]?.fullName || "Katılımcı"} için çalışma günü dışı`)
          continue
        }
        const pStart = getMinutesOfDayInTimezone(startUtc, pTz)
        const pEnd = getMinutesOfDayInTimezone(endUtc, pTz)
        if (pStart < parseHmToMinutes(pRule.start) || pEnd > parseHmToMinutes(pRule.end)) {
          allWithinWorkingHours = false
          notes.push(`${input.usersById[uid]?.fullName || "Katılımcı"} çalışma saati dışı (${pTz})`)
        }
        if (pRule.breakStart && pRule.breakEnd) {
          if (
            intervalsOverlap(
              pStart,
              pEnd,
              parseHmToMinutes(pRule.breakStart),
              parseHmToMinutes(pRule.breakEnd)
            )
          ) {
            hitsBreak = true
          }
        }
      }

      // Skor: çalışma saatlerine tam uyum (+50), öğle arası dışı (+20), daha erken gün/saat (+30..0)
      let score = 0
      if (allWithinWorkingHours) score += 50
      if (!hitsBreak) score += 20
      score += Math.max(0, 20 - d * 3)
      if (m >= 9 * 60 + 30 && m <= 16 * 60) score += 10

      const rankLabel =
        allWithinWorkingHours && !hitsBreak
          ? d === 0
            ? "En erken ve tam uyumlu"
            : "Tüm katılımcı mesaisine uyumlu"
          : hitsBreak
            ? "Öğle arası ile kesişiyor"
            : "Bazı katılımcı mesaisi dışında"

      candidates.push({
        startDate: startUtc.toISOString(),
        endDate: endUtc.toISOString(),
        ymd,
        startHm: getTimeHmInTimezone(startUtc, viewerTz),
        endHm: getTimeHmInTimezone(endUtc, viewerTz),
        score,
        rankLabel,
        allWithinWorkingHours,
        notes,
      })
    }
  }

  // En yüksek skor, eşitlikte en erken zaman
  candidates.sort((a, b) => b.score - a.score || a.startDate.localeCompare(b.startDate))

  // Farklı gün ve saatlere dengeli öneri seçimi
  return candidates.slice(0, limit)
}

/**
 * Belirli bir gün (`ymd`) için her seçili katılımcı ve kaynağın 08:00–20:00 doluluk çubuklarını üretir.
 * Özel etkinliklerde yalnızca "Meşgul" etiketi kullanılır.
 */
export function buildDayBusyRows(params: {
  ymd: string
  viewerTimezone: string
  participantUserIds: string[]
  resourceIds: string[]
  usersById: Record<string, { id: string; fullName: string }>
  resourcesById: Record<string, { id: string; name: string }>
  workingHoursByUser: Record<string, CalendarWorkingHoursDTO>
  defaultWorkingHours: CalendarWorkingHoursDTO
  existingOccurrences: ExistingBusyOccurrence[]
  holidays: CalendarHolidayDTO[]
  leaveBlocks: CalendarLeaveBlockDTO[]
  excludeEventId?: string
}): ParticipantBusyRowDTO[] {
  const viewerTz = safeTimezone(params.viewerTimezone)
  const rows: ParticipantBusyRowDTO[] = []
  const hol = isHolidayOnYmd(params.ymd, params.holidays)

  // Kişiler
  for (const uid of Array.from(new Set(params.participantUserIds.filter(Boolean)))) {
    const wh = params.workingHoursByUser[uid] || params.defaultWorkingHours
    const segments: ParticipantBusySegment[] = []

    if (hol) {
      segments.push({ startMinute: 0, endMinute: 24 * 60, kind: "holiday", label: `Tatil: ${hol.title}` })
    }
    const lv = params.leaveBlocks.find(
      (b) => b.userId === uid && params.ymd >= b.startDate && params.ymd <= b.endDate
    )
    if (lv) {
      segments.push({ startMinute: 0, endMinute: 24 * 60, kind: "leave", label: `İzinli (${lv.leaveType})` })
    }

    // Çalışma saati dışı bloklar
    const dayRule = (wh.schedule || DEFAULT_WEEKLY_SCHEDULE)[String(getWeekdayOfYmd(params.ymd))]
    if (!dayRule?.enabled) {
      segments.push({ startMinute: 0, endMinute: 24 * 60, kind: "outside_hours", label: "Çalışma günü dışı" })
    } else {
      const ws = parseHmToMinutes(dayRule.start)
      const we = parseHmToMinutes(dayRule.end)
      if (ws > 0) segments.push({ startMinute: 0, endMinute: ws, kind: "outside_hours", label: "Mesai öncesi" })
      if (we < 24 * 60) segments.push({ startMinute: we, endMinute: 24 * 60, kind: "outside_hours", label: "Mesai sonrası" })
    }

    for (const ex of params.existingOccurrences) {
      if (ex.status === "cancelled" || ex.busyStatus === "free") continue
      if (params.excludeEventId && ex.eventId === params.excludeEventId) continue
      const touches = ex.ownerId === uid || (ex.attendeeUserIds || []).includes(uid)
      if (!touches) continue
      const sYmd = getYmdInTimezone(ex.startDate, viewerTz)
      const eYmd = getYmdInTimezone(ex.endDate, viewerTz)
      if (params.ymd < sYmd || params.ymd > eYmd) continue
      const sMin = sYmd < params.ymd ? 0 : getMinutesOfDayInTimezone(ex.startDate, viewerTz)
      const eMin = eYmd > params.ymd ? 24 * 60 : getMinutesOfDayInTimezone(ex.endDate, viewerTz)
      segments.push({
        startMinute: sMin,
        endMinute: Math.max(sMin + 15, eMin),
        kind: "busy",
        label: ex.isMaskedPrivate ? "Meşgul" : ex.title,
      })
    }

    rows.push({
      id: uid,
      kind: "user",
      name: params.usersById[uid]?.fullName || "Kullanıcı",
      timezone: wh.timezone,
      segments,
    })
  }

  // Kaynaklar
  for (const rid of Array.from(new Set(params.resourceIds.filter(Boolean)))) {
    const segments: ParticipantBusySegment[] = []
    for (const ex of params.existingOccurrences) {
      if (ex.status === "cancelled" || ex.busyStatus === "free") continue
      if (params.excludeEventId && ex.eventId === params.excludeEventId) continue
      if (!(ex.resourceIds || []).includes(rid)) continue
      const sYmd = getYmdInTimezone(ex.startDate, viewerTz)
      const eYmd = getYmdInTimezone(ex.endDate, viewerTz)
      if (params.ymd < sYmd || params.ymd > eYmd) continue
      const sMin = sYmd < params.ymd ? 0 : getMinutesOfDayInTimezone(ex.startDate, viewerTz)
      const eMin = eYmd > params.ymd ? 24 * 60 : getMinutesOfDayInTimezone(ex.endDate, viewerTz)
      segments.push({
        startMinute: sMin,
        endMinute: Math.max(sMin + 15, eMin),
        kind: "busy",
        label: ex.isMaskedPrivate ? "Meşgul" : ex.title,
      })
    }

    rows.push({
      id: rid,
      kind: "resource",
      name: params.resourcesById[rid]?.name || "Kaynak",
      timezone: viewerTz,
      segments,
    })
  }

  return rows
}
