/**
 * Takvim Modülü — Saf ICS (RFC 5545) Üretici ve Ayrıştırıcı (İstemci + Sunucu Güvenli)
 *
 * Desteklenen VEVENT alanları:
 * UID, SEQUENCE, DTSTAMP, DTSTART, DTEND, SUMMARY, DESCRIPTION, LOCATION, URL,
 * STATUS, TRANSP, CLASS, PRIORITY, CATEGORIES, RRULE, EXDATE, ATTENDEE.
 *
 * Gizlilik kuralı: maskPrivate=true iken visibility==="private" olan etkinliklerde
 * yalnızca "Meşgul" başlığı ve zaman bloğu yazılır; açıklama, konum, video bağlantısı
 * ve katılımcılar KESİNLİKLE dışa aktarılmaz.
 */

import type {
  CalendarAttendeeDTO,
  CalendarAttendeeResponse,
  CalendarAttendeeRole,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarEventVisibility,
  IcsEventInput,
  ParsedIcsEvent,
} from "./types"
import {
  addDaysToYmd,
  allDayYmdToUtcBounds,
  formatYmd,
  getYmdInTimezone,
  getZonedParts,
  pad2,
  parseYmd,
  safeTimezone,
  zonedLocalToUtc,
} from "./timezone"
import { parseRRule, serializeRRule } from "./recurrence"

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
}

function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
}

/** RFC 5545 75-karakter satır katlama */
function foldIcsLine(line: string): string {
  if (line.length <= 75) return line
  const chunks: string[] = []
  let idx = 0
  chunks.push(line.slice(0, 75))
  idx = 75
  while (idx < line.length) {
    chunks.push(" " + line.slice(idx, idx + 74))
    idx += 74
  }
  return chunks.join("\r\n")
}

function formatUtcIcsDateTime(iso: string): string {
  const d = new Date(iso)
  return (
    String(d.getUTCFullYear()).padStart(4, "0") +
    pad2(d.getUTCMonth() + 1) +
    pad2(d.getUTCDate()) +
    "T" +
    pad2(d.getUTCHours()) +
    pad2(d.getUTCMinutes()) +
    pad2(d.getUTCSeconds()) +
    "Z"
  )
}

function formatIcsDateOnly(ymd: string): string {
  return ymd.slice(0, 10).replace(/-/g, "")
}

function statusToIcs(status?: CalendarEventStatus): string {
  if (status === "cancelled") return "CANCELLED"
  return "CONFIRMED"
}

function statusFromIcs(val?: string): CalendarEventStatus {
  const up = (val || "").toUpperCase()
  if (up === "CANCELLED") return "cancelled"
  return "scheduled"
}

function priorityToIcs(p?: CalendarEventPriority): number {
  switch (p) {
    case "urgent":
      return 1
    case "high":
      return 3
    case "low":
      return 8
    default:
      return 5
  }
}

function priorityFromIcs(val?: string): CalendarEventPriority {
  const n = parseInt(val || "5", 10)
  if (!Number.isFinite(n) || n === 0) return "normal"
  if (n <= 2) return "urgent"
  if (n <= 4) return "high"
  if (n >= 7) return "low"
  return "normal"
}

function partstatToIcs(r: CalendarAttendeeResponse): string {
  switch (r) {
    case "accepted":
      return "ACCEPTED"
    case "declined":
      return "DECLINED"
    case "tentative":
      return "TENTATIVE"
    default:
      return "NEEDS-ACTION"
  }
}

function partstatFromIcs(v?: string): CalendarAttendeeResponse {
  switch ((v || "").toUpperCase()) {
    case "ACCEPTED":
      return "accepted"
    case "DECLINED":
      return "declined"
    case "TENTATIVE":
      return "tentative"
    default:
      return "needs_action"
  }
}

export interface GenerateIcsOptions {
  calendarName?: string
  /** true ise visibility === "private" etkinlikler yalnızca "Meşgul" olarak yazılır */
  maskPrivate?: boolean
  prodId?: string
}

export function generateIcsCalendar(
  events: IcsEventInput[],
  options: GenerateIcsOptions = {}
): string {
  const calName = options.calendarName || "Sunum ERP Takvim"
  const prodId = options.prodId || "-//Sunum ERP//Takvim v1.0//TR"
  const maskPrivate = options.maskPrivate ?? true
  const dtStamp = formatUtcIcsDateTime(new Date().toISOString())

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${prodId}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ]

  for (const ev of events) {
    const isPrivateMasked = maskPrivate && ev.visibility === "private"

    lines.push("BEGIN:VEVENT")
    lines.push(`UID:${ev.uid}`)
    lines.push(`DTSTAMP:${dtStamp}`)
    lines.push(`SEQUENCE:${ev.sequence ?? 1}`)

    if (ev.allDay) {
      const startYmd = ev.allDayStartDate || getYmdInTimezone(ev.startDate, "UTC")
      const inclusiveEndYmd = ev.allDayEndDate || startYmd
      // RFC 5545: VALUE=DATE DTEND dışlayıcıdır (+1 gün)
      const exclusiveEndYmd = addDaysToYmd(inclusiveEndYmd, 1)
      lines.push(`DTSTART;VALUE=DATE:${formatIcsDateOnly(startYmd)}`)
      lines.push(`DTEND;VALUE=DATE:${formatIcsDateOnly(exclusiveEndYmd)}`)
    } else {
      lines.push(`DTSTART:${formatUtcIcsDateTime(ev.startDate)}`)
      lines.push(`DTEND:${formatUtcIcsDateTime(ev.endDate)}`)
      if (ev.timezone && !isPrivateMasked) {
        lines.push(`X-SUNUM-TZID:${ev.timezone}`)
      }
    }

    if (isPrivateMasked) {
      lines.push("SUMMARY:Meşgul")
      lines.push("CLASS:PRIVATE")
      lines.push(`TRANSP:${ev.busyStatus === "free" ? "TRANSPARENT" : "OPAQUE"}`)
      lines.push(`STATUS:${statusToIcs(ev.status)}`)
    } else {
      lines.push(`SUMMARY:${escapeIcsText(ev.title)}`)
      if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`)
      if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`)
      if (ev.videoUrl) lines.push(`URL:${ev.videoUrl}`)
      lines.push(`STATUS:${statusToIcs(ev.status)}`)
      lines.push(`TRANSP:${ev.busyStatus === "free" ? "TRANSPARENT" : "OPAQUE"}`)
      lines.push(`PRIORITY:${priorityToIcs(ev.priority)}`)
      lines.push(
        `CLASS:${ev.visibility === "private" ? "PRIVATE" : ev.visibility === "public" ? "PUBLIC" : "CONFIDENTIAL"}`
      )
      if (ev.categoryName) lines.push(`CATEGORIES:${escapeIcsText(ev.categoryName)}`)

      for (const att of ev.attendees || []) {
        const email = att.email || (att.userId ? `${att.userId}@sunum.local` : null)
        if (!email) continue
        const role = att.role === "optional" ? "OPT-PARTICIPANT" : "REQ-PARTICIPANT"
        const partstat = partstatToIcs(att.responseStatus)
        const cn = att.displayName ? `;CN=${escapeIcsText(att.displayName)}` : ""
        lines.push(`ATTENDEE;ROLE=${role};PARTSTAT=${partstat}${cn}:mailto:${email}`)
      }
    }

    if (ev.recurrenceRule) {
      const parsed = parseRRule(ev.recurrenceRule)
      if (parsed) lines.push(`RRULE:${serializeRRule(parsed)}`)
    }

    if (ev.exdates && ev.exdates.length > 0) {
      if (ev.allDay) {
        const vals = ev.exdates.map((d) => formatIcsDateOnly(d)).join(",")
        lines.push(`EXDATE;VALUE=DATE:${vals}`)
      } else {
        const tz = safeTimezone(ev.timezone)
        const startParts = getZonedParts(ev.startDate, tz)
        const vals = ev.exdates
          .map((d) => {
            const p = parseYmd(d)
            if (!p) return null
            const dt = zonedLocalToUtc(
              {
                year: p.year,
                month: p.month,
                day: p.day,
                hour: startParts.hour,
                minute: startParts.minute,
                second: startParts.second,
              },
              tz
            )
            return formatUtcIcsDateTime(dt.toISOString())
          })
          .filter(Boolean)
          .join(",")
        if (vals) lines.push(`EXDATE:${vals}`)
      }
    }

    lines.push("END:VEVENT")
  }

  lines.push("END:VCALENDAR")
  return lines.map(foldIcsLine).join("\r\n") + "\r\n"
}

function parseIcsDateValue(
  rawVal: string,
  params: Record<string, string>,
  fallbackTz: string
): { iso: string; allDay: boolean; ymd: string; timezone: string } | null {
  const val = rawVal.trim()
  const isDateOnly =
    (params.VALUE || "").toUpperCase() === "DATE" || /^\d{8}$/.test(val)

  if (isDateOnly) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(val)
    if (!m) return null
    const ymd = `${m[1]}-${m[2]}-${m[3]}`
    const b = allDayYmdToUtcBounds(ymd)
    return { iso: b.startUtc.toISOString(), allDay: true, ymd, timezone: fallbackTz }
  }

  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/i.exec(val)
  if (!m) return null
  const year = parseInt(m[1], 10)
  const month = parseInt(m[2], 10)
  const day = parseInt(m[3], 10)
  const hour = parseInt(m[4], 10)
  const minute = parseInt(m[5], 10)
  const second = parseInt(m[6], 10)
  const isUtc = Boolean(m[7])
  const ymd = formatYmd(year, month, day)

  if (isUtc) {
    const dt = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
    return { iso: dt.toISOString(), allDay: false, ymd, timezone: fallbackTz }
  }

  const tz = safeTimezone(params.TZID || fallbackTz)
  const dt = zonedLocalToUtc({ year, month, day, hour, minute, second }, tz)
  return { iso: dt.toISOString(), allDay: false, ymd, timezone: tz }
}

/**
 * RFC 5545 ICS içeriğini ayrıştırır; her VEVENT için normalize edilmiş ParsedIcsEvent döner.
 */
export function parseIcsCalendar(
  icsText: string,
  defaultTimezone = "Europe/Istanbul"
): { events: ParsedIcsEvent[]; warnings: string[] } {
  const warnings: string[] = []
  const events: ParsedIcsEvent[] = []
  if (!icsText || typeof icsText !== "string") {
    return { events, warnings: ["Boş ICS içeriği."] }
  }

  // RFC 5545 satır açma (unfolding)
  const unfolded = icsText
    .replace(/\r\n[ \t]/g, "")
    .replace(/\n[ \t]/g, "")
    .split(/\r\n|\n|\r/)

  let inEvent = false
  let curLines: string[] = []
  let calTimezone = safeTimezone(defaultTimezone)

  const finalizeEvent = (rawLines: string[], idx: number) => {
    let uid = ""
    let sequence = 1
    let title = ""
    let description: string | null = null
    let location: string | null = null
    let videoUrl: string | null = null
    let status: CalendarEventStatus = "scheduled"
    let visibility: CalendarEventVisibility = "team"
    let busyStatus: "busy" | "free" = "busy"
    let priority: CalendarEventPriority = "normal"
    let recurrenceRule: string | null = null
    let eventTz = calTimezone
    const exdates: string[] = []
    const categories: string[] = []
    const attendees: CalendarAttendeeDTO[] = []

    let dtStartRaw: { val: string; params: Record<string, string> } | null = null
    let dtEndRaw: { val: string; params: Record<string, string> } | null = null

    for (const line of rawLines) {
      const colonIdx = line.indexOf(":")
      if (colonIdx === -1) continue
      const left = line.slice(0, colonIdx)
      const val = line.slice(colonIdx + 1)

      const segs = left.split(";")
      const propName = segs[0].trim().toUpperCase()
      const params: Record<string, string> = {}
      for (let i = 1; i < segs.length; i++) {
        const eq = segs[i].indexOf("=")
        if (eq > 0) {
          const pk = segs[i].slice(0, eq).trim().toUpperCase()
          const pv = segs[i].slice(eq + 1).trim().replace(/^"|"$/g, "")
          params[pk] = pv
        }
      }

      switch (propName) {
        case "UID":
          uid = val.trim()
          break
        case "SEQUENCE": {
          const n = parseInt(val.trim(), 10)
          if (Number.isFinite(n) && n >= 0) sequence = n
          break
        }
        case "SUMMARY":
          title = unescapeIcsText(val)
          break
        case "DESCRIPTION":
          description = unescapeIcsText(val)
          break
        case "LOCATION":
          location = unescapeIcsText(val)
          break
        case "URL":
          videoUrl = val.trim() || null
          break
        case "X-SUNUM-TZID":
          eventTz = safeTimezone(val.trim(), calTimezone)
          break
        case "DTSTART":
          dtStartRaw = { val, params }
          if (params.TZID) eventTz = safeTimezone(params.TZID, eventTz)
          break
        case "DTEND":
          dtEndRaw = { val, params }
          break
        case "STATUS":
          status = statusFromIcs(val)
          break
        case "TRANSP":
          busyStatus = val.trim().toUpperCase() === "TRANSPARENT" ? "free" : "busy"
          break
        case "CLASS": {
          const cls = val.trim().toUpperCase()
          if (cls === "PRIVATE") visibility = "private"
          else if (cls === "PUBLIC") visibility = "public"
          else visibility = "team"
          break
        }
        case "PRIORITY":
          priority = priorityFromIcs(val)
          break
        case "CATEGORIES":
          val
            .split(",")
            .map((c) => unescapeIcsText(c.trim()))
            .filter(Boolean)
            .forEach((c) => categories.push(c))
          break
        case "RRULE": {
          const parsed = parseRRule(val)
          if (parsed) recurrenceRule = serializeRRule(parsed)
          break
        }
        case "EXDATE": {
          for (const token of val.split(",").map((s) => s.trim()).filter(Boolean)) {
            const parsedEx = parseIcsDateValue(token, params, eventTz)
            if (parsedEx) {
              exdates.push(parsedEx.allDay ? parsedEx.ymd : getYmdInTimezone(parsedEx.iso, eventTz))
            }
          }
          break
        }
        case "ATTENDEE": {
          const email = val.replace(/^mailto:/i, "").trim()
          if (!email) break
          const role: CalendarAttendeeRole =
            (params.ROLE || "").toUpperCase() === "OPT-PARTICIPANT" ? "optional" : "required"
          attendees.push({
            userId: null,
            email,
            displayName: params.CN ? unescapeIcsText(params.CN) : email.split("@")[0],
            role,
            responseStatus: partstatFromIcs(params.PARTSTAT),
          })
          break
        }
      }
    }

    if (!dtStartRaw) {
      warnings.push(`VEVENT #${idx + 1} atlandı: DTSTART eksik.`)
      return
    }

    const startParsed = parseIcsDateValue(dtStartRaw.val, dtStartRaw.params, eventTz)
    if (!startParsed) {
      warnings.push(`VEVENT #${idx + 1} atlandı: geçersiz DTSTART (${dtStartRaw.val}).`)
      return
    }

    let endIso: string
    let allDayEndDate: string | null = null
    if (dtEndRaw) {
      const endParsed = parseIcsDateValue(dtEndRaw.val, dtEndRaw.params, eventTz)
      if (endParsed) {
        if (startParsed.allDay && endParsed.allDay) {
          // RFC 5545 dışlayıcı DTEND'i dahil bitiş gününe çevir
          const inclusiveEnd = addDaysToYmd(endParsed.ymd, -1)
          allDayEndDate = inclusiveEnd >= startParsed.ymd ? inclusiveEnd : startParsed.ymd
          endIso = allDayYmdToUtcBounds(startParsed.ymd, allDayEndDate).endUtc.toISOString()
        } else {
          endIso = endParsed.iso
        }
      } else {
        endIso = new Date(new Date(startParsed.iso).getTime() + 3600000).toISOString()
      }
    } else if (startParsed.allDay) {
      allDayEndDate = startParsed.ymd
      endIso = allDayYmdToUtcBounds(startParsed.ymd, startParsed.ymd).endUtc.toISOString()
    } else {
      endIso = new Date(new Date(startParsed.iso).getTime() + 3600000).toISOString()
    }

    events.push({
      uid: uid || `imported-${idx + 1}-${startParsed.ymd}@sunum-erp`,
      sequence,
      title: title || "İsimsiz Etkinlik",
      description,
      location,
      videoUrl,
      startDate: startParsed.iso,
      endDate: endIso,
      allDay: startParsed.allDay,
      allDayStartDate: startParsed.allDay ? startParsed.ymd : null,
      allDayEndDate: startParsed.allDay ? allDayEndDate || startParsed.ymd : null,
      timezone: startParsed.timezone,
      recurrenceRule,
      exdates: Array.from(new Set(exdates)),
      status,
      visibility,
      busyStatus,
      priority,
      categories,
      attendees,
    })
  }

  let eventIdx = 0
  for (const rawLine of unfolded) {
    const line = rawLine.trim()
    if (!line) continue
    if (line.startsWith("X-WR-TIMEZONE:") && !inEvent) {
      calTimezone = safeTimezone(line.slice("X-WR-TIMEZONE:".length).trim(), calTimezone)
      continue
    }
    if (line === "BEGIN:VEVENT") {
      inEvent = true
      curLines = []
      continue
    }
    if (line === "END:VEVENT") {
      if (inEvent) {
        finalizeEvent(curLines, eventIdx++)
        inEvent = false
        curLines = []
      }
      continue
    }
    if (inEvent) curLines.push(line)
  }

  return { events, warnings }
}
