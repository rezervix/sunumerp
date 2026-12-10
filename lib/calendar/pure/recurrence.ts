/**
 * Takvim Modülü — Saf Tekrar Motoru (RRULE Alt Kümesi, EXDATE, Override, Seri Bölme)
 *
 * Sıfır harici kütüphane; sunucu ve istemci tarafından ortak kullanılır.
 * Tekrar kuralları etkinliğin IANA zaman dilimindeki yerel saatte yorumlanır;
 * DST geçişleri ve ay sonu 31. gün kuralları doğru ele alınır.
 */

import type {
  CalendarEventRecord,
  CalendarRecurrenceExceptionDTO,
  ParsedRRule,
  RecurrenceFreq,
  WeekdayCode,
} from "./types"
import {
  addDaysToYmd,
  allDayYmdToUtcBounds,
  daysInMonth,
  diffDaysYmd,
  formatYmd,
  getWeekdayOfYmd,
  getYmdInTimezone,
  getZonedParts,
  parseYmd,
  safeTimezone,
  zonedLocalToUtc,
} from "./timezone"

const WEEKDAY_TO_JS: Record<WeekdayCode, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
}

const JS_TO_WEEKDAY: WeekdayCode[] = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"]

const WEEKDAY_LABELS_TR: Record<WeekdayCode, string> = {
  MO: "Pzt",
  TU: "Sal",
  WE: "Çar",
  TH: "Per",
  FR: "Cum",
  SA: "Cmt",
  SU: "Paz",
}

const FREQ_SET = new Set<RecurrenceFreq>(["DAILY", "WEEKLY", "MONTHLY", "YEARLY"])

export interface ExpandedOccurrence {
  occurrenceDate: string // YYYY-MM-DD (etkinliğin yerel zaman diliminde orijinal oluşum tarihi)
  startDate: string // UTC ISO
  endDate: string // UTC ISO
  allDay: boolean
  allDayStartDate: string | null
  allDayEndDate: string | null
  isRecurring: boolean
  isException: boolean
  overrideTitle?: string | null
  overrideLocation?: string | null
  overrideDescription?: string | null
  overrideStatus?: string | null
  overrideVideoUrl?: string | null
  overrideCategoryId?: string | null
  overrideBusyStatus?: string | null
}

export interface ExpandOptions {
  /** Görüntüleme penceresi başlangıcı (UTC Date veya ISO) */
  rangeStart: Date | string
  /** Görüntüleme penceresi bitişi (UTC Date veya ISO) */
  rangeEnd: Date | string
  /** Sonsuz serilerde güvenlik sınırı (varsayılan 500) */
  maxOccurrences?: number
  /** true ise 31. gün gibi ay içinde olmayan tarihler atlanır; false (varsayılan) ise ayın son gününe çekilir */
  strictMonthDay?: boolean
}

export function parseRRule(rruleStr: string | null | undefined): ParsedRRule | null {
  if (!rruleStr || typeof rruleStr !== "string") return null
  const cleaned = rruleStr.trim().replace(/^RRULE:/i, "")
  if (!cleaned) return null

  const parts = cleaned.split(";").filter(Boolean)
  let freq: RecurrenceFreq | null = null
  let interval = 1
  let byDay: string[] | undefined
  let byMonthDay: number | undefined
  let bySetPos: number | undefined
  let byMonth: number | undefined
  let count: number | undefined
  let until: string | undefined
  let wkst: WeekdayCode | undefined

  for (const rawPart of parts) {
    const eqIdx = rawPart.indexOf("=")
    if (eqIdx === -1) continue
    const key = rawPart.slice(0, eqIdx).trim().toUpperCase()
    const val = rawPart.slice(eqIdx + 1).trim()
    if (!val) continue

    switch (key) {
      case "FREQ": {
        const up = val.toUpperCase() as RecurrenceFreq
        if (FREQ_SET.has(up)) freq = up
        break
      }
      case "INTERVAL": {
        const n = parseInt(val, 10)
        if (Number.isFinite(n) && n >= 1 && n <= 999) interval = n
        break
      }
      case "BYDAY": {
        const tokens = val
          .toUpperCase()
          .split(",")
          .map((t) => t.trim())
          .filter((t) => /^([+-]?[1-5])?(MO|TU|WE|TH|FR|SA|SU)$/.test(t))
        if (tokens.length > 0) byDay = tokens
        break
      }
      case "BYMONTHDAY": {
        const n = parseInt(val, 10)
        if (Number.isFinite(n) && ((n >= 1 && n <= 31) || n === -1)) {
          byMonthDay = n
        }
        break
      }
      case "BYSETPOS": {
        const n = parseInt(val, 10)
        if (Number.isFinite(n) && ((n >= 1 && n <= 5) || n === -1)) {
          bySetPos = n
        }
        break
      }
      case "BYMONTH": {
        const n = parseInt(val, 10)
        if (Number.isFinite(n) && n >= 1 && n <= 12) {
          byMonth = n
        }
        break
      }
      case "COUNT": {
        const n = parseInt(val, 10)
        if (Number.isFinite(n) && n >= 1 && n <= 10000) count = n
        break
      }
      case "UNTIL": {
        // YYYYMMDD, YYYYMMDDTHHMMSSZ veya YYYY-MM-DD destekle
        const basicDate = /^(\d{4})(\d{2})(\d{2})(T(\d{2})(\d{2})(\d{2})Z?)?$/i.exec(val)
        if (basicDate) {
          until = `${basicDate[1]}-${basicDate[2]}-${basicDate[3]}`
        } else if (parseYmd(val.slice(0, 10))) {
          until = val.slice(0, 10)
        }
        break
      }
      case "WKST": {
        const up = val.toUpperCase() as WeekdayCode
        if (up in WEEKDAY_TO_JS) wkst = up
        break
      }
    }
  }

  if (!freq) return null
  return { freq, interval, byDay, byMonthDay, bySetPos, byMonth, count, until, wkst }
}

export function serializeRRule(rule: ParsedRRule): string {
  const parts: string[] = [`FREQ=${rule.freq}`]
  if (rule.interval && rule.interval > 1) parts.push(`INTERVAL=${Math.trunc(rule.interval)}`)
  if (rule.byMonth) parts.push(`BYMONTH=${rule.byMonth}`)
  if (rule.byDay && rule.byDay.length > 0) parts.push(`BYDAY=${rule.byDay.join(",")}`)
  if (rule.byMonthDay !== undefined) parts.push(`BYMONTHDAY=${rule.byMonthDay}`)
  if (rule.bySetPos !== undefined) parts.push(`BYSETPOS=${rule.bySetPos}`)
  if (rule.count !== undefined && rule.count > 0) {
    parts.push(`COUNT=${Math.trunc(rule.count)}`)
  } else if (rule.until) {
    const clean = rule.until.slice(0, 10).replace(/-/g, "")
    if (/^\d{8}$/.test(clean)) {
      parts.push(`UNTIL=${clean}T235959Z`)
    }
  }
  if (rule.wkst) parts.push(`WKST=${rule.wkst}`)
  return parts.join(";")
}

export function describeRRuleTr(rruleStr: string | null | undefined): string {
  const rule = parseRRule(rruleStr)
  if (!rule) return "Tekrarlanmaz"

  const every = rule.interval > 1 ? `Her ${rule.interval} ` : "Her "
  let base = ""

  if (rule.freq === "DAILY") {
    base = rule.interval > 1 ? `Her ${rule.interval} günde bir` : "Her gün"
  } else if (rule.freq === "WEEKLY") {
    const days = rule.byDay
      ?.map((d) => {
        const code = d.slice(-2) as WeekdayCode
        return WEEKDAY_LABELS_TR[code] || d
      })
      .join(", ")
    base = rule.interval > 1 ? `Her ${rule.interval} haftada bir` : "Her hafta"
    if (days) base += ` (${days})`
  } else if (rule.freq === "MONTHLY") {
    base = rule.interval > 1 ? `Her ${rule.interval} ayda bir` : "Her ay"
    if (rule.byDay && rule.byDay.length > 0) {
      const m = /^([+-]?[1-5])?(MO|TU|WE|TH|FR|SA|SU)$/.exec(rule.byDay[0])
      if (m) {
        const ord = m[1] ? parseInt(m[1], 10) : rule.bySetPos
        const wdLabel = WEEKDAY_LABELS_TR[m[2] as WeekdayCode]
        if (ord === -1) base += ` (son ${wdLabel})`
        else if (ord && ord > 0) base += ` (${ord}. ${wdLabel})`
        else base += ` (${wdLabel})`
      }
    } else if (rule.byMonthDay === -1) {
      base += " (ayın son günü)"
    } else if (rule.byMonthDay) {
      base += ` (ayın ${rule.byMonthDay}. günü)`
    }
  } else if (rule.freq === "YEARLY") {
    base = `${every}yıl`
  }

  if (rule.count) base += `, ${rule.count} kez`
  else if (rule.until) base += `, ${rule.until} tarihine kadar`

  return base
}

/**
 * Bir aydaki belirli bir ordinal haftanın gününü bulur (ör: 2. Salı, -1. Cuma).
 */
function findNthWeekdayInMonth(
  year: number,
  month: number,
  weekdayJs: number,
  ordinal: number
): number | null {
  const totalDays = daysInMonth(year, month)
  const matches: number[] = []
  for (let d = 1; d <= totalDays; d++) {
    const wd = new Date(Date.UTC(year, month - 1, d)).getUTCDay()
    if (wd === weekdayJs) matches.push(d)
  }
  if (matches.length === 0) return null
  if (ordinal > 0) return matches[ordinal - 1] ?? null
  if (ordinal < 0) return matches[matches.length + ordinal] ?? null
  return null
}

/**
 * Verilen yıl/ay için MONTHLY veya YEARLY kuralına göre eşleşen ayın günlerini (1..31) döner.
 */
function resolveMonthlyDays(
  year: number,
  month: number,
  anchorDay: number,
  rule: ParsedRRule,
  strictMonthDay: boolean
): number[] {
  const maxDay = daysInMonth(year, month)

  // BYDAY (ör. 2TU, -1FR veya BYDAY=MO,TU,WE,TH,FR + BYSETPOS=-1)
  if (rule.byDay && rule.byDay.length > 0) {
    const hasOrdinalInToken = rule.byDay.some((t) => /^[+-]?[1-5]/.test(t))
    if (hasOrdinalInToken) {
      const days: number[] = []
      for (const token of rule.byDay) {
        const m = /^([+-]?[1-5])?(MO|TU|WE|TH|FR|SA|SU)$/.exec(token)
        if (!m) continue
        const wd = WEEKDAY_TO_JS[m[2] as WeekdayCode]
        const ord = m[1] ? parseInt(m[1], 10) : rule.bySetPos ?? 1
        const found = findNthWeekdayInMonth(year, month, wd, ord)
        if (found) days.push(found)
      }
      return Array.from(new Set(days)).sort((a, b) => a - b)
    }

    // Plain BYDAY listesi (ör. BYDAY=TU;BYSETPOS=2 veya tüm eşleşen günler)
    const allowedJs = new Set(rule.byDay.map((d) => WEEKDAY_TO_JS[d as WeekdayCode]))
    const allMatches: number[] = []
    for (let d = 1; d <= maxDay; d++) {
      if (allowedJs.has(new Date(Date.UTC(year, month - 1, d)).getUTCDay())) {
        allMatches.push(d)
      }
    }
    if (rule.bySetPos !== undefined) {
      const idx = rule.bySetPos > 0 ? rule.bySetPos - 1 : allMatches.length + rule.bySetPos
      return allMatches[idx] ? [allMatches[idx]] : []
    }
    return allMatches
  }

  // BYMONTHDAY veya anchor günü
  const targetDay = rule.byMonthDay ?? anchorDay
  if (targetDay === -1) return [maxDay]
  if (targetDay <= maxDay) return [targetDay]
  // Ay sonu 31. gün kuralı: Şubat (28/29) ve 30 günlük aylarda taşma (3 Mart gibi) ASLA olmaz
  return strictMonthDay ? [] : [maxDay]
}

/**
 * Tekil veya tekrarlı bir etkinliği verilen UTC [rangeStart, rangeEnd] penceresi için
 * tüm oluşumlarına açar; EXDATE atlama ve override istisnalarını uygular.
 */
export function expandRecurringEvent(
  event: Pick<
    CalendarEventRecord,
    | "startDate"
    | "endDate"
    | "allDay"
    | "allDayStartDate"
    | "allDayEndDate"
    | "timezone"
    | "recurrenceRule"
    | "exceptions"
  >,
  options: ExpandOptions
): ExpandedOccurrence[] {
  const tz = safeTimezone(event.timezone)
  const rangeStartDate =
    options.rangeStart instanceof Date ? options.rangeStart : new Date(options.rangeStart)
  const rangeEndDate =
    options.rangeEnd instanceof Date ? options.rangeEnd : new Date(options.rangeEnd)
  const rangeStartMs = rangeStartDate.getTime()
  const rangeEndMs = rangeEndDate.getTime()

  const masterStart = new Date(event.startDate)
  const masterEnd = event.endDate ? new Date(event.endDate) : new Date(masterStart.getTime() + 3600000)
  const durationMs = Math.max(60000, masterEnd.getTime() - masterStart.getTime())

  const anchorYmd = event.allDay && event.allDayStartDate
    ? event.allDayStartDate
    : getYmdInTimezone(masterStart, tz)
  const allDaySpanDays =
    event.allDay && event.allDayStartDate && event.allDayEndDate
      ? Math.max(0, diffDaysYmd(event.allDayStartDate, event.allDayEndDate))
      : 0

  const rule = parseRRule(event.recurrenceRule)

  // Tekrarsız etkinlik
  if (!rule) {
    if (event.allDay) {
      const bounds = allDayYmdToUtcBounds(anchorYmd, addDaysToYmd(anchorYmd, allDaySpanDays))
      if (bounds.endUtc.getTime() < rangeStartMs || bounds.startUtc.getTime() > rangeEndMs) {
        return []
      }
      return [
        {
          occurrenceDate: anchorYmd,
          startDate: bounds.startUtc.toISOString(),
          endDate: bounds.endUtc.toISOString(),
          allDay: true,
          allDayStartDate: bounds.allDayStartDate,
          allDayEndDate: bounds.allDayEndDate,
          isRecurring: false,
          isException: false,
        },
      ]
    }
    if (masterEnd.getTime() < rangeStartMs || masterStart.getTime() > rangeEndMs) {
      return []
    }
    return [
      {
        occurrenceDate: anchorYmd,
        startDate: masterStart.toISOString(),
        endDate: masterEnd.toISOString(),
        allDay: false,
        allDayStartDate: null,
        allDayEndDate: null,
        isRecurring: false,
        isException: false,
      },
    ]
  }

  // İstisna haritası (occurrenceDate YYYY-MM-DD -> exception)
  const exceptionMap = new Map<string, CalendarRecurrenceExceptionDTO>()
  for (const ex of event.exceptions || []) {
    exceptionMap.set(ex.occurrenceDate.slice(0, 10), ex)
  }

  const anchorParts = getZonedParts(masterStart, tz)
  const anchorCivil = parseYmd(anchorYmd) ?? {
    year: anchorParts.year,
    month: anchorParts.month,
    day: anchorParts.day,
  }
  const rangeEndYmd = addDaysToYmd(getYmdInTimezone(rangeEndDate, tz), 2)
  const untilYmd = rule.until ? rule.until.slice(0, 10) : null
  const hardStopYmd = untilYmd && untilYmd < rangeEndYmd ? untilYmd : rangeEndYmd

  const maxOccurrences = options.maxOccurrences ?? 500
  const strictMonthDay = options.strictMonthDay ?? false

  const results: ExpandedOccurrence[] = []
  let generatedCount = 0

  const emitCandidateYmd = (candYmd: string): boolean => {
    if (candYmd < anchorYmd) return true
    if (untilYmd && candYmd > untilYmd) return false
    if (candYmd > hardStopYmd) return false

    generatedCount++
    if (rule.count && generatedCount > rule.count) return false
    if (results.length >= maxOccurrences) return false

    const ex = exceptionMap.get(candYmd)
    if (ex && ex.exceptionType === "skip") {
      // EXDATE atlandı — RFC 5545 gereği seri ilerlemeye devam eder
      return true
    }

    let occStart: Date
    let occEnd: Date
    let occAllDayStart: string | null = null
    let occAllDayEnd: string | null = null

    if (ex && ex.exceptionType === "override" && ex.overrideStartDate) {
      occStart = new Date(ex.overrideStartDate)
      occEnd = ex.overrideEndDate
        ? new Date(ex.overrideEndDate)
        : new Date(occStart.getTime() + durationMs)
      if (event.allDay) {
        const ovStartYmd = getYmdInTimezone(occStart, "UTC")
        const ovEndYmd = ex.overrideEndDate
          ? getYmdInTimezone(occEnd, "UTC")
          : addDaysToYmd(ovStartYmd, allDaySpanDays)
        const b = allDayYmdToUtcBounds(ovStartYmd, ovEndYmd)
        occStart = b.startUtc
        occEnd = b.endUtc
        occAllDayStart = b.allDayStartDate
        occAllDayEnd = b.allDayEndDate
      }
    } else if (event.allDay) {
      const b = allDayYmdToUtcBounds(candYmd, addDaysToYmd(candYmd, allDaySpanDays))
      occStart = b.startUtc
      occEnd = b.endUtc
      occAllDayStart = b.allDayStartDate
      occAllDayEnd = b.allDayEndDate
    } else {
      const cp = parseYmd(candYmd)!
      occStart = zonedLocalToUtc(
        {
          year: cp.year,
          month: cp.month,
          day: cp.day,
          hour: anchorParts.hour,
          minute: anchorParts.minute,
          second: anchorParts.second,
        },
        tz
      )
      occEnd = new Date(occStart.getTime() + durationMs)
    }

    // Görünüm aralığı kesişim kontrolü
    if (occEnd.getTime() >= rangeStartMs && occStart.getTime() <= rangeEndMs) {
      results.push({
        occurrenceDate: candYmd,
        startDate: occStart.toISOString(),
        endDate: occEnd.toISOString(),
        allDay: event.allDay,
        allDayStartDate: occAllDayStart,
        allDayEndDate: occAllDayEnd,
        isRecurring: true,
        isException: Boolean(ex && ex.exceptionType === "override"),
        overrideTitle: ex?.overrideTitle ?? undefined,
        overrideLocation: ex?.overrideLocation ?? undefined,
        overrideDescription: ex?.overrideDescription ?? undefined,
        overrideStatus: ex?.overrideStatus ?? undefined,
        overrideVideoUrl: ex?.overrideVideoUrl ?? undefined,
        overrideCategoryId: ex?.overrideCategoryId ?? undefined,
        overrideBusyStatus: ex?.overrideBusyStatus ?? undefined,
      })
    }

    return true
  }

  // Frekansa göre aday üretimi (sonsuz döngüye karşı hard cap: 5000 iterasyon)
  if (rule.freq === "DAILY") {
    let curYmd = anchorYmd
    for (let iter = 0; iter < 5000; iter++) {
      if (curYmd > hardStopYmd) break
      if (!emitCandidateYmd(curYmd)) break
      curYmd = addDaysToYmd(curYmd, rule.interval)
    }
  } else if (rule.freq === "WEEKLY") {
    const anchorWd = getWeekdayOfYmd(anchorYmd)
    const allowedWds =
      rule.byDay && rule.byDay.length > 0
        ? rule.byDay
            .map((d) => WEEKDAY_TO_JS[d.slice(-2) as WeekdayCode])
            .filter((n) => n !== undefined)
        : [anchorWd]
    // Pazartesi bazlı hafta ofseti (0..6)
    const toMonIdx = (wd: number) => (wd === 0 ? 6 : wd - 1)
    const sortedOffsets = Array.from(new Set(allowedWds.map(toMonIdx))).sort((a, b) => a - b)

    const anchorWeekStart = addDaysToYmd(anchorYmd, -toMonIdx(anchorWd))
    let weekStart = anchorWeekStart

    outerWeekly: for (let w = 0; w < 2000; w++) {
      if (weekStart > hardStopYmd) break
      for (const off of sortedOffsets) {
        const candYmd = addDaysToYmd(weekStart, off)
        if (candYmd < anchorYmd) continue
        if (candYmd > hardStopYmd) break outerWeekly
        if (!emitCandidateYmd(candYmd)) break outerWeekly
      }
      weekStart = addDaysToYmd(weekStart, 7 * rule.interval)
    }
  } else if (rule.freq === "MONTHLY") {
    let curYear = anchorCivil.year
    let curMonth = anchorCivil.month

    outerMonthly: for (let step = 0; step < 1200; step++) {
      const monthFirstYmd = formatYmd(curYear, curMonth, 1)
      if (monthFirstYmd > hardStopYmd) break

      const days = resolveMonthlyDays(curYear, curMonth, anchorCivil.day, rule, strictMonthDay)
      for (const d of days) {
        const candYmd = formatYmd(curYear, curMonth, d)
        if (candYmd < anchorYmd) continue
        if (candYmd > hardStopYmd) break outerMonthly
        if (!emitCandidateYmd(candYmd)) break outerMonthly
      }

      const nextTotalMonth = curYear * 12 + (curMonth - 1) + rule.interval
      curYear = Math.floor(nextTotalMonth / 12)
      curMonth = (nextTotalMonth % 12) + 1
    }
  } else if (rule.freq === "YEARLY") {
    let curYear = anchorCivil.year
    const targetMonth = rule.byMonth ?? anchorCivil.month

    outerYearly: for (let step = 0; step < 200; step++) {
      const yearFirstYmd = formatYmd(curYear, targetMonth, 1)
      if (yearFirstYmd > hardStopYmd) break

      const days = resolveMonthlyDays(curYear, targetMonth, anchorCivil.day, rule, strictMonthDay)
      for (const d of days) {
        const candYmd = formatYmd(curYear, targetMonth, d)
        if (candYmd < anchorYmd) continue
        if (candYmd > hardStopYmd) break outerYearly
        if (!emitCandidateYmd(candYmd)) break outerYearly
      }

      curYear += rule.interval
    }
  }

  // İstisna ile pencere dışından pencere içine taşınmış override varsa kaçırma
  const seenOcc = new Set(results.map((r) => r.occurrenceDate))
  for (const ex of exceptionMap.values()) {
    if (ex.exceptionType !== "override" || !ex.overrideStartDate) continue
    if (seenOcc.has(ex.occurrenceDate)) continue
    const ovStart = new Date(ex.overrideStartDate)
    const ovEnd = ex.overrideEndDate
      ? new Date(ex.overrideEndDate)
      : new Date(ovStart.getTime() + durationMs)
    if (ovEnd.getTime() >= rangeStartMs && ovStart.getTime() <= rangeEndMs) {
      results.push({
        occurrenceDate: ex.occurrenceDate,
        startDate: ovStart.toISOString(),
        endDate: ovEnd.toISOString(),
        allDay: event.allDay,
        allDayStartDate: event.allDay ? getYmdInTimezone(ovStart, "UTC") : null,
        allDayEndDate: event.allDay ? getYmdInTimezone(ovEnd, "UTC") : null,
        isRecurring: true,
        isException: true,
        overrideTitle: ex.overrideTitle ?? undefined,
        overrideLocation: ex.overrideLocation ?? undefined,
        overrideDescription: ex.overrideDescription ?? undefined,
        overrideStatus: ex.overrideStatus ?? undefined,
        overrideVideoUrl: ex.overrideVideoUrl ?? undefined,
        overrideCategoryId: ex.overrideCategoryId ?? undefined,
        overrideBusyStatus: ex.overrideBusyStatus ?? undefined,
      })
    }
  }

  results.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime())
  return results
}

export interface SplitSeriesResult {
  /** Ana serinin yeni (kırpılmış) RRULE metni; split ilk oluşumdaysa null olabilir */
  truncatedMasterRule: string | null
  /** Ana serinin tamamen silinmesi/yerini yeni seriye bırakması gerekiyor mu? */
  masterFullyReplaced: boolean
  /** Yeni ayrılan serinin başlangıç UTC tarihi */
  newSeriesStartDate: string
  /** Yeni ayrılan serinin bitiş UTC tarihi */
  newSeriesEndDate: string
  /** Yeni ayrılan serinin RRULE metni */
  newSeriesRule: string | null
  /** Ana seride kalacak istisnalar */
  masterExceptions: CalendarRecurrenceExceptionDTO[]
  /** Yeni seriye taşınacak istisnalar */
  movedExceptions: CalendarRecurrenceExceptionDTO[]
}

/**
 * "Bu ve sonrakiler" (this_and_following) düzenlemesi için tekrarlı seriyi temizce ikiye böler.
 */
export function splitRecurrenceSeries(
  master: Pick<
    CalendarEventRecord,
    "startDate" | "endDate" | "allDay" | "allDayStartDate" | "allDayEndDate" | "timezone" | "recurrenceRule" | "exceptions"
  >,
  splitOccurrenceDate: string,
  newTimes?: { startDate?: string; endDate?: string; recurrenceRule?: string | null }
): SplitSeriesResult {
  const tz = safeTimezone(master.timezone)
  const anchorYmd =
    master.allDay && master.allDayStartDate
      ? master.allDayStartDate
      : getYmdInTimezone(master.startDate, tz)

  const parsedMaster = parseRRule(master.recurrenceRule)
  const durationMs = Math.max(
    60000,
    new Date(master.endDate).getTime() - new Date(master.startDate).getTime()
  )
  const anchorParts = getZonedParts(master.startDate, tz)

  // Yeni serinin başlangıç/bitişi
  let newStartUtc: Date
  if (newTimes?.startDate) {
    newStartUtc = new Date(newTimes.startDate)
  } else {
    const sp = parseYmd(splitOccurrenceDate) ?? {
      year: anchorParts.year,
      month: anchorParts.month,
      day: anchorParts.day,
    }
    newStartUtc = master.allDay
      ? allDayYmdToUtcBounds(splitOccurrenceDate).startUtc
      : zonedLocalToUtc(
          {
            year: sp.year,
            month: sp.month,
            day: sp.day,
            hour: anchorParts.hour,
            minute: anchorParts.minute,
            second: anchorParts.second,
          },
          tz
        )
  }
  const newEndUtc = newTimes?.endDate
    ? new Date(newTimes.endDate)
    : new Date(newStartUtc.getTime() + durationMs)

  const allExceptions = master.exceptions ?? []
  const masterExceptions = allExceptions.filter((e) => e.occurrenceDate < splitOccurrenceDate)
  const movedExceptions = allExceptions.filter((e) => e.occurrenceDate > splitOccurrenceDate)

  // Eğer bölme noktası zaten ilk oluşumsa, ana seri tamamen değiştirilir
  if (splitOccurrenceDate <= anchorYmd) {
    return {
      truncatedMasterRule: newTimes?.recurrenceRule !== undefined ? newTimes.recurrenceRule : master.recurrenceRule,
      masterFullyReplaced: true,
      newSeriesStartDate: newStartUtc.toISOString(),
      newSeriesEndDate: newEndUtc.toISOString(),
      newSeriesRule: newTimes?.recurrenceRule !== undefined ? newTimes.recurrenceRule : master.recurrenceRule,
      masterExceptions: [],
      movedExceptions,
    }
  }

  const prevDayYmd = addDaysToYmd(splitOccurrenceDate, -1)

  let truncatedMasterRule: string | null = master.recurrenceRule
  let newSeriesRule: string | null =
    newTimes?.recurrenceRule !== undefined ? newTimes.recurrenceRule : master.recurrenceRule

  if (parsedMaster) {
    // Ana seriyi split gününden 1 gün önce bitir
    const masterCopy: ParsedRRule = { ...parsedMaster, until: prevDayYmd }
    delete masterCopy.count
    truncatedMasterRule = serializeRRule(masterCopy)

    // Yeni seride COUNT varsa, bölme öncesi gerçekleşen adet düşülür
    if (newTimes?.recurrenceRule === undefined && parsedMaster.count) {
      const priorOccs = expandRecurringEvent(
        { ...master, exceptions: [] },
        {
          rangeStart: new Date(new Date(master.startDate).getTime() - 86400000),
          rangeEnd: new Date(newStartUtc.getTime() - 1000),
          maxOccurrences: parsedMaster.count + 5,
        }
      ).filter((o) => o.occurrenceDate < splitOccurrenceDate)
      const remaining = Math.max(1, parsedMaster.count - priorOccs.length)
      newSeriesRule = serializeRRule({ ...parsedMaster, count: remaining })
    }
  }

  return {
    truncatedMasterRule,
    masterFullyReplaced: false,
    newSeriesStartDate: newStartUtc.toISOString(),
    newSeriesEndDate: newEndUtc.toISOString(),
    newSeriesRule,
    masterExceptions,
    movedExceptions,
  }
}

export function weekdayJsToCode(jsDay: number): WeekdayCode {
  return JS_TO_WEEKDAY[((jsDay % 7) + 7) % 7]
}
