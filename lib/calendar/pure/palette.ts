/**
 * Takvim Modülü — Tema Uyumlu Renk Paleti, İkonlar ve Sabitler (İstemci + Sunucu Güvenli)
 *
 * KURAL: Sabit hex renk veya piksel değeri yazılmaz; tüm yüzey/vurgu renkleri
 * app/globals.css tema CSS değişkenlerinden (`--brand`, `--sky`, `--navy`, `--ok`,
 * `--warn`, `--bad`, `--text-2`, `--muted-bg`, `--line`) türetilir.
 */

import type {
  CalendarBusyStatus,
  CalendarColorKey,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarEventVisibility,
  CalendarIconKey,
  CalendarResourceType,
  WeeklySchedule,
} from "./types"

export interface CalendarColorToken {
  key: CalendarColorKey
  label: string
  /** CSS var tabanlı vurgu (kenar şeridi / nokta / ikon) */
  accentCss: string
  /** CSS var tabanlı yumuşak dolgu zemini */
  softCss: string
  /** CSS var tabanlı okunaklı metin rengi */
  textCss: string
  /** CSS var tabanlı kenarlık */
  borderCss: string
}

export const CALENDAR_COLOR_PALETTE: Record<CalendarColorKey, CalendarColorToken> = {
  brand: {
    key: "brand",
    label: "Kurumsal Mavi",
    accentCss: "var(--brand)",
    softCss: "var(--brand-soft)",
    textCss: "var(--brand)",
    borderCss: "var(--brand-line)",
  },
  sky: {
    key: "sky",
    label: "Gök Mavisi",
    accentCss: "var(--sky)",
    softCss: "color-mix(in srgb, var(--sky) 14%, var(--bg))",
    textCss: "color-mix(in srgb, var(--sky) 80%, var(--navy))",
    borderCss: "color-mix(in srgb, var(--sky) 36%, var(--line))",
  },
  navy: {
    key: "navy",
    label: "Lacivert",
    accentCss: "var(--navy)",
    softCss: "color-mix(in srgb, var(--navy) 10%, var(--bg))",
    textCss: "var(--navy)",
    borderCss: "color-mix(in srgb, var(--navy) 28%, var(--line))",
  },
  ok: {
    key: "ok",
    label: "Yeşil (Onay / Tamamlandı)",
    accentCss: "var(--ok-fill)",
    softCss: "var(--ok-soft)",
    textCss: "var(--ok)",
    borderCss: "color-mix(in srgb, var(--ok-fill) 32%, var(--line))",
  },
  warn: {
    key: "warn",
    label: "Amber (Dikkat / Hatırlatma)",
    accentCss: "var(--warn-fill)",
    softCss: "var(--warn-soft)",
    textCss: "var(--warn)",
    borderCss: "color-mix(in srgb, var(--warn-fill) 38%, var(--line))",
  },
  bad: {
    key: "bad",
    label: "Kırmızı (Kritik / Ödeme)",
    accentCss: "var(--bad-fill)",
    softCss: "var(--bad-soft)",
    textCss: "var(--bad)",
    borderCss: "color-mix(in srgb, var(--bad-fill) 34%, var(--line))",
  },
  teal: {
    key: "teal",
    label: "Turkuaz",
    accentCss: "color-mix(in srgb, var(--sky) 55%, var(--ok-fill) 45%)",
    softCss: "color-mix(in srgb, var(--sky) 10%, var(--ok-soft) 90%)",
    textCss: "color-mix(in srgb, var(--navy) 45%, var(--ok) 55%)",
    borderCss: "color-mix(in srgb, var(--sky) 30%, var(--ok-fill) 20%)",
  },
  indigo: {
    key: "indigo",
    label: "İndigo",
    accentCss: "color-mix(in srgb, var(--brand) 65%, var(--bad-fill) 35%)",
    softCss: "color-mix(in srgb, var(--brand-soft) 72%, var(--bad-soft) 28%)",
    textCss: "color-mix(in srgb, var(--navy) 70%, var(--bad) 30%)",
    borderCss: "color-mix(in srgb, var(--brand-line) 70%, var(--bad-fill) 30%)",
  },
  rose: {
    key: "rose",
    label: "Gül",
    accentCss: "color-mix(in srgb, var(--bad-fill) 72%, var(--brand) 28%)",
    softCss: "color-mix(in srgb, var(--bad-soft) 80%, var(--brand-soft) 20%)",
    textCss: "color-mix(in srgb, var(--bad) 80%, var(--navy) 20%)",
    borderCss: "color-mix(in srgb, var(--bad-fill) 35%, var(--brand-line) 65%)",
  },
  slate: {
    key: "slate",
    label: "Arduvaz",
    accentCss: "var(--text-2)",
    softCss: "var(--muted-bg)",
    textCss: "var(--text-2)",
    borderCss: "var(--line)",
  },
}

export const CALENDAR_COLOR_LIST: CalendarColorToken[] = Object.values(CALENDAR_COLOR_PALETTE)

export function getCalendarColorToken(key?: string | null): CalendarColorToken {
  if (key && key in CALENDAR_COLOR_PALETTE) {
    return CALENDAR_COLOR_PALETTE[key as CalendarColorKey]
  }
  return CALENDAR_COLOR_PALETTE.brand
}

export const CALENDAR_ICON_OPTIONS: Array<{ key: CalendarIconKey; label: string }> = [
  { key: "calendar", label: "Takvim" },
  { key: "users", label: "Ekip / Toplantı" },
  { key: "briefcase", label: "Müşteri / Satış" },
  { key: "truck", label: "Teslimat / Lojistik" },
  { key: "wrench", label: "Bakım / Teknik" },
  { key: "wallet", label: "Tahsilat / Finans" },
  { key: "graduation-cap", label: "Eğitim" },
  { key: "video", label: "Online Görüşme" },
  { key: "lock", label: "Özel / Gizli" },
  { key: "star", label: "Önemli" },
  { key: "building", label: "Şube / Saha" },
  { key: "flag", label: "Kilometre Taşı" },
]

export const CALENDAR_PRIORITY_META: Record<
  CalendarEventPriority,
  { label: string; colorKey: CalendarColorKey }
> = {
  low: { label: "Düşük", colorKey: "slate" },
  normal: { label: "Normal", colorKey: "brand" },
  high: { label: "Yüksek", colorKey: "warn" },
  urgent: { label: "Acil", colorKey: "bad" },
}

export const CALENDAR_STATUS_META: Record<
  CalendarEventStatus,
  { label: string; colorKey: CalendarColorKey }
> = {
  scheduled: { label: "Planlı", colorKey: "brand" },
  completed: { label: "Tamamlandı", colorKey: "ok" },
  cancelled: { label: "İptal Edildi", colorKey: "bad" },
}

export const CALENDAR_VISIBILITY_META: Record<
  CalendarEventVisibility,
  { label: string; description: string }
> = {
  public: { label: "Herkese Açık", description: "Şubedeki tüm kullanıcılar tüm detayları görebilir." },
  team: { label: "Ekip", description: "Şube ve ekip üyeleri görebilir." },
  private: {
    label: "Özel",
    description: "Yalnızca siz ve davetli katılımcılar detayı görür; diğerlerine 'Meşgul' görünür.",
  },
}

export const CALENDAR_BUSY_META: Record<CalendarBusyStatus, { label: string }> = {
  busy: { label: "Meşgul" },
  free: { label: "Müsait" },
  tentative: { label: "Belirsiz" },
  out_of_office: { label: "Ofis Dışında" },
}

export const CALENDAR_RESOURCE_TYPE_META: Record<CalendarResourceType, { label: string }> = {
  room: { label: "Toplantı Odası / Alan" },
  vehicle: { label: "Araç" },
  equipment: { label: "Ekipman" },
}

export const COMMON_TIMEZONES: Array<{ value: string; label: string; shortCity: string }> = [
  { value: "Europe/Istanbul", label: "İstanbul (UTC+3)", shortCity: "İstanbul" },
  { value: "Europe/Berlin", label: "Berlin / Orta Avrupa", shortCity: "Berlin" },
  { value: "Europe/London", label: "Londra (GMT/BST)", shortCity: "Londra" },
  { value: "Europe/Paris", label: "Paris (CET/CEST)", shortCity: "Paris" },
  { value: "Europe/Amsterdam", label: "Amsterdam (CET/CEST)", shortCity: "Amsterdam" },
  { value: "Asia/Dubai", label: "Dubai (UTC+4)", shortCity: "Dubai" },
  { value: "America/New_York", label: "New York (EST/EDT)", shortCity: "New York" },
  { value: "America/Chicago", label: "Chicago (CST/CDT)", shortCity: "Chicago" },
  { value: "America/Los_Angeles", label: "Los Angeles (PST/PDT)", shortCity: "Los Angeles" },
  { value: "Asia/Tokyo", label: "Tokyo (UTC+9)", shortCity: "Tokyo" },
  { value: "UTC", label: "UTC (Evrensel)", shortCity: "UTC" },
]

export const DEFAULT_WEEKLY_SCHEDULE: WeeklySchedule = {
  "1": { enabled: true, start: "09:00", end: "18:00", breakStart: "12:30", breakEnd: "13:30" },
  "2": { enabled: true, start: "09:00", end: "18:00", breakStart: "12:30", breakEnd: "13:30" },
  "3": { enabled: true, start: "09:00", end: "18:00", breakStart: "12:30", breakEnd: "13:30" },
  "4": { enabled: true, start: "09:00", end: "18:00", breakStart: "12:30", breakEnd: "13:30" },
  "5": { enabled: true, start: "09:00", end: "18:00", breakStart: "12:30", breakEnd: "13:30" },
  "6": { enabled: false, start: "09:00", end: "13:00" },
  "0": { enabled: false, start: "09:00", end: "13:00" },
}

export const TURKISH_MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const

export const TURKISH_WEEKDAYS_SHORT_MON = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"] as const
export const TURKISH_WEEKDAYS_SHORT_SUN = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"] as const

export const TURKISH_WEEKDAYS_FULL = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const

export const CALENDAR_SHORTCUT_DEFAULT = "e" // Alt+E
