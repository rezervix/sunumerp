/**
 * Takvim Modülü — Saf Zaman Dilimi, DST ve Tüm Gün Tarih Yardımcıları
 *
 * - Yalnızca standart ECMAScript Intl API kullanır (yeni paket yok).
 * - Zamanlar UTC saklanır; tekrarlar ve gösterim IANA zaman diliminde yorumlanır.
 * - Gün ışığı tasarrufu (DST) ilkbahar atlaması ve sonbahar geri alımı doğru ele alınır.
 * - Tüm gün etkinlikleri saat içermeyen YYYY-MM-DD medeni tarihler olarak işlenir.
 */

import { COMMON_TIMEZONES } from "./palette"

export interface ZonedDateParts {
  year: number
  month: number // 1..12
  day: number // 1..31
  hour: number // 0..23
  minute: number // 0..59
  second: number // 0..59
  weekday: number // 0=Pazar .. 6=Cumartesi
}

export interface CivilDateParts {
  year: number
  month: number // 1..12
  day: number // 1..31
}

const WEEKDAY_SHORT_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
}

const formatterCache = new Map<string, Intl.DateTimeFormat>()

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      weekday: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
    formatterCache.set(timeZone, fmt)
  }
  return fmt
}

export function isValidTimezone(tz: string | null | undefined): boolean {
  if (!tz || typeof tz !== "string") return false
  try {
    Intl.DateTimeFormat("en-US", { timeZone: tz })
    return true
  } catch {
    return false
  }
}

export function safeTimezone(tz: string | null | undefined, fallback = "Europe/Istanbul"): string {
  if (tz && isValidTimezone(tz)) return tz
  return isValidTimezone(fallback) ? fallback : "UTC"
}

export function getZonedParts(input: Date | string | number, timeZone: string): ZonedDateParts {
  const date = input instanceof Date ? input : new Date(input)
  const tz = safeTimezone(timeZone)
  const parts = getPartsFormatter(tz).formatToParts(date)
  let year = 1970
  let month = 1
  let day = 1
  let hour = 0
  let minute = 0
  let second = 0
  let weekday = 0

  for (const p of parts) {
    if (p.type === "year") year = parseInt(p.value, 10)
    else if (p.type === "month") month = parseInt(p.value, 10)
    else if (p.type === "day") day = parseInt(p.value, 10)
    else if (p.type === "hour") hour = parseInt(p.value, 10) % 24
    else if (p.type === "minute") minute = parseInt(p.value, 10)
    else if (p.type === "second") second = parseInt(p.value, 10)
    else if (p.type === "weekday") weekday = WEEKDAY_SHORT_MAP[p.value] ?? 0
  }

  return { year, month, day, hour, minute, second, weekday }
}

/**
 * Belirli bir UTC anı için verilen IANA zaman diliminin UTC ofsetini dakika cinsinden döner.
 * Örn: Europe/Istanbul (+03:00) -> +180; America/New_York (-05:00) -> -300.
 */
export function getTimezoneOffsetMinutes(date: Date, timeZone: string): number {
  const parts = getZonedParts(date, timeZone)
  const asUtcMs = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second
  )
  // Saniye altı farkı temizle
  const truncatedUtcMs = Math.floor(date.getTime() / 1000) * 1000
  return Math.round((asUtcMs - truncatedUtcMs) / 60000)
}

/**
 * Yerel tarih-saat bileşenlerini verilen IANA zaman dilimine göre doğru UTC Date nesnesine çevirir.
 *
 * DST Kenar Durumları:
 * 1. İlkbahar atlaması (non-existent local time, ör. 02:30 Europe/Berlin):
 *    Sonraki geçerli yerel saate (ör. 03:30 CEST) taşır.
 * 2. Sonbahar geri alımı (ambiguous local time, ör. 02:30 Europe/Berlin iki kez yaşanır):
 *    İlk gerçekleşmeyi (DST/yaz saati ofseti, daha erken UTC anı) seçer.
 */
export function zonedLocalToUtc(
  local: {
    year: number
    month: number
    day: number
    hour?: number
    minute?: number
    second?: number
  },
  timeZone: string
): Date {
  const tz = safeTimezone(timeZone)
  const h = local.hour ?? 0
  const m = local.minute ?? 0
  const s = local.second ?? 0

  const targetLocalMs = Date.UTC(local.year, local.month - 1, local.day, h, m, s)

  // Önce -12..+14 aralığında aday ofsetleri deneyerek kesin eşleşme ara
  const initialGuess = new Date(targetLocalMs)
  const off0 = getTimezoneOffsetMinutes(initialGuess, tz)
  const cand1 = new Date(targetLocalMs - off0 * 60000)
  const off1 = getTimezoneOffsetMinutes(cand1, tz)
  const cand2 = new Date(targetLocalMs - off1 * 60000)

  // Sonbahar çakışması kontrolü: 1 saat öncesini de dene; ikisi de aynı yerel saati veriyorsa erken UTC kazanır
  const candEarlier = new Date(cand2.getTime() - 3600000)
  const pEarlier = getZonedParts(candEarlier, tz)
  if (
    pEarlier.year === local.year &&
    pEarlier.month === local.month &&
    pEarlier.day === local.day &&
    pEarlier.hour === h &&
    pEarlier.minute === m &&
    pEarlier.second === s
  ) {
    return candEarlier
  }

  const p2 = getZonedParts(cand2, tz)
  if (
    p2.year === local.year &&
    p2.month === local.month &&
    p2.day === local.day &&
    p2.hour === h &&
    p2.minute === m &&
    p2.second === s
  ) {
    return cand2
  }

  // İlkbahar DST boşluğu (non-existent wall time):
  // Geçiş öncesi (daha küçük) ofseti çıkararak tam olarak boşluk sonrası geçerli saate (ör. 02:30 -> 03:30) ilerle.
  const offBefore = Math.min(off0, off1, getTimezoneOffsetMinutes(new Date(cand2.getTime() - 3600000), tz))
  return new Date(targetLocalMs - offBefore * 60000)
}

export function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, "0")
}

export function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`
}

export function parseYmd(ymd: string): CivilDateParts | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim())
  if (!match) return null
  const year = parseInt(match[1], 10)
  const month = parseInt(match[2], 10)
  const day = parseInt(match[3], 10)
  if (month < 1 || month > 12) return null
  const maxDay = daysInMonth(year, month)
  if (day < 1 || day > maxDay) return null
  return { year, month, day }
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  if (month === 4 || month === 6 || month === 9 || month === 11) return 30
  return 31
}

export function addDaysToYmd(ymd: string, deltaDays: number): string {
  const p = parseYmd(ymd)
  if (!p) return ymd
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day + deltaDays))
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())
}

export function diffDaysYmd(startYmd: string, endYmd: string): number {
  const a = parseYmd(startYmd)
  const b = parseYmd(endYmd)
  if (!a || !b) return 0
  const aMs = Date.UTC(a.year, a.month - 1, a.day)
  const bMs = Date.UTC(b.year, b.month - 1, b.day)
  return Math.round((bMs - aMs) / 86400000)
}

/** 0=Pazar, 1=Pazartesi .. 6=Cumartesi */
export function getWeekdayOfYmd(ymd: string): number {
  const p = parseYmd(ymd)
  if (!p) return 0
  return new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()
}

export function getYmdInTimezone(input: Date | string, timeZone: string): string {
  const p = getZonedParts(input, timeZone)
  return formatYmd(p.year, p.month, p.day)
}

export function getTimeHmInTimezone(input: Date | string, timeZone: string): string {
  const p = getZonedParts(input, timeZone)
  return `${pad2(p.hour)}:${pad2(p.minute)}`
}

export function getMinutesOfDayInTimezone(input: Date | string, timeZone: string): number {
  const p = getZonedParts(input, timeZone)
  return p.hour * 60 + p.minute
}

/** ISO-8601 hafta numarası (1..53) */
export function getIsoWeekNumber(ymd: string): number {
  const p = parseYmd(ymd)
  if (!p) return 1
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day))
  const dayNum = dt.getUTCDay() || 7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1))
  return Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}

export function startOfWeekYmd(ymd: string, weekStartDay: 0 | 1 = 1): string {
  const wd = getWeekdayOfYmd(ymd)
  const diff = weekStartDay === 1 ? (wd === 0 ? -6 : 1 - wd) : -wd
  return addDaysToYmd(ymd, diff)
}

export function getCityLabelForTimezone(tz: string): string {
  const known = COMMON_TIMEZONES.find((z) => z.value === tz)
  if (known) return known.shortCity
  const parts = tz.split("/")
  return (parts[parts.length - 1] || tz).replace(/_/g, " ")
}

/**
 * Etkinlik zaman dilimi kullanıcının zaman diliminden farklıysa
 * kısa ikincil saat etiketi döner (ör. "Berlin 10:00").
 */
export function formatSecondaryTimezoneBadge(
  utcIso: string,
  eventTimezone: string | null | undefined,
  userTimezone: string
): string | null {
  if (!eventTimezone) return null
  const eTz = safeTimezone(eventTimezone)
  const uTz = safeTimezone(userTimezone)
  if (eTz === uTz) return null
  const hm = getTimeHmInTimezone(utcIso, eTz)
  return `${getCityLabelForTimezone(eTz)} ${hm}`
}

export function formatTimeRangeInTimezone(
  startIso: string,
  endIso: string | undefined,
  timeZone: string,
  allDay?: boolean
): string {
  if (allDay) return "Tüm gün"
  const tz = safeTimezone(timeZone)
  const startHm = getTimeHmInTimezone(startIso, tz)
  if (!endIso) return startHm
  const endHm = getTimeHmInTimezone(endIso, tz)
  return `${startHm} – ${endHm}`
}

export function formatLongDateTr(ymd: string): string {
  const p = parseYmd(ymd)
  if (!p) return ymd
  const dt = new Date(Date.UTC(p.year, p.month - 1, p.day, 12, 0, 0))
  return dt.toLocaleDateString("tr-TR", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
}

export function parseHmToMinutes(hm: string): number {
  const [hStr, mStr] = hm.split(":")
  const h = parseInt(hStr || "0", 10)
  const m = parseInt(mStr || "0", 10)
  return Math.max(0, Math.min(24 * 60, h * 60 + m))
}

/** Tüm gün etkinliği için UTC sınırları üretir (DB sorgu uyumu için gün ortası/başı UTC) */
export function allDayYmdToUtcBounds(
  startYmd: string,
  endYmd?: string | null
): { startUtc: Date; endUtc: Date; allDayStartDate: string; allDayEndDate: string } {
  const s = parseYmd(startYmd) ? startYmd : getYmdInTimezone(new Date(), "UTC")
  const eRaw = endYmd && parseYmd(endYmd) && endYmd >= s ? endYmd : s
  const sp = parseYmd(s)!
  const ep = parseYmd(eRaw)!
  return {
    startUtc: new Date(Date.UTC(sp.year, sp.month - 1, sp.day, 0, 0, 0)),
    endUtc: new Date(Date.UTC(ep.year, ep.month - 1, ep.day, 23, 59, 59)),
    allDayStartDate: s,
    allDayEndDate: eRaw,
  }
}
