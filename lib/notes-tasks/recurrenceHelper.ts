/**
 * Görevler — Saf (İstemci + Sunucu) Tekrarlama Kuralı Ayrıştırıcı ve Tarih Hesaplayıcı
 *
 * Hem JSON yapısını hem standart RRULE biçimini (`FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE`) destekler.
 */

export type RecurrenceFrequency = "daily" | "weekly" | "monthly" | "yearly" | "custom"

export type RecurrenceEndType = "never" | "until" | "count"

export interface RecurrenceConfig {
  frequency: RecurrenceFrequency
  interval: number
  /** 0=Paz, 1=Pzt, 2=Sal, 3=Çar, 4=Per, 5=Cum, 6=Cmt */
  byWeekDays?: number[]
  endType: RecurrenceEndType
  endDate?: string | null
  maxCount?: number | null
}

const RRULE_DAY_TO_NUM: Record<string, number> = {
  SU: 0,
  MO: 1,
  TU: 2,
  WE: 3,
  TH: 4,
  FR: 5,
  SA: 6,
}

export const WEEKDAY_SHORT_TR: Record<number, string> = {
  1: "Pzt",
  2: "Sal",
  3: "Çar",
  4: "Per",
  5: "Cum",
  6: "Cmt",
  0: "Paz",
}

export const RECURRENCE_FREQ_LABELS: Record<RecurrenceFrequency, string> = {
  daily: "Günlük",
  weekly: "Haftalık",
  monthly: "Aylık",
  yearly: "Yıllık",
  custom: "Özel (Belirli Günler)",
}

export function parseRecurrenceRule(raw: string | null | undefined): RecurrenceConfig | null {
  if (!raw || !raw.trim()) return null
  const trimmed = raw.trim()

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<RecurrenceConfig>
      if (!parsed.frequency) return null
      return {
        frequency: parsed.frequency,
        interval: Math.max(1, Number(parsed.interval || 1)),
        byWeekDays: Array.isArray(parsed.byWeekDays)
          ? parsed.byWeekDays.map(Number).filter((n) => n >= 0 && n <= 6)
          : undefined,
        endType: parsed.endType || (parsed.endDate ? "until" : parsed.maxCount ? "count" : "never"),
        endDate: parsed.endDate ?? null,
        maxCount: parsed.maxCount ?? null,
      }
    } catch {
      return null
    }
  }

  // RRULE formatı (ör. FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;COUNT=10)
  if (trimmed.toUpperCase().includes("FREQ=")) {
    const parts = Object.fromEntries(
      trimmed.split(";").map((seg) => {
        const [k, v] = seg.split("=")
        return [String(k || "").trim().toUpperCase(), String(v || "").trim()]
      })
    )
    const freqMap: Record<string, RecurrenceFrequency> = {
      DAILY: "daily",
      WEEKLY: "weekly",
      MONTHLY: "monthly",
      YEARLY: "yearly",
    }
    const baseFreq = freqMap[parts.FREQ] || "weekly"
    const byWeekDays = parts.BYDAY
      ? parts.BYDAY.split(",")
          .map((d) => RRULE_DAY_TO_NUM[d.toUpperCase()])
          .filter((n) => typeof n === "number")
      : undefined
    const frequency: RecurrenceFrequency =
      byWeekDays && byWeekDays.length > 1 && baseFreq === "weekly" ? "custom" : baseFreq
    const maxCount = parts.COUNT ? Number.parseInt(parts.COUNT, 10) : null
    const endDate = parts.UNTIL || null
    const endType: RecurrenceEndType = endDate ? "until" : maxCount ? "count" : "never"
    return {
      frequency,
      interval: Math.max(1, Number.parseInt(parts.INTERVAL || "1", 10) || 1),
      byWeekDays,
      endType,
      endDate,
      maxCount: Number.isFinite(maxCount) ? maxCount : null,
    }
  }

  return null
}

export function serializeRecurrenceRule(cfg: RecurrenceConfig | null): string | null {
  if (!cfg) return null
  return JSON.stringify({
    frequency: cfg.frequency,
    interval: Math.max(1, Math.round(cfg.interval || 1)),
    ...(cfg.byWeekDays && cfg.byWeekDays.length > 0 ? { byWeekDays: Array.from(new Set(cfg.byWeekDays)).sort() } : {}),
    endType: cfg.endType || "never",
    ...(cfg.endType === "until" && cfg.endDate ? { endDate: cfg.endDate } : {}),
    ...(cfg.endType === "count" && cfg.maxCount ? { maxCount: Math.max(1, Math.round(cfg.maxCount)) } : {}),
  })
}

export function formatRecurrenceLabel(raw: string | RecurrenceConfig | null | undefined): string {
  const cfg = typeof raw === "string" ? parseRecurrenceRule(raw) : raw
  if (!cfg) return "Tekrarlanmaz"

  const every = cfg.interval > 1 ? `Her ${cfg.interval} ` : "Her "
  let base = ""
  switch (cfg.frequency) {
    case "daily":
      base = cfg.interval > 1 ? `${every}günde bir` : "Her gün"
      break
    case "weekly":
      base = cfg.interval > 1 ? `${every}haftada bir` : "Her hafta"
      if (cfg.byWeekDays && cfg.byWeekDays.length > 0) {
        base += ` (${cfg.byWeekDays.map((d) => WEEKDAY_SHORT_TR[d]).join(", ")})`
      }
      break
    case "custom":
      base =
        cfg.byWeekDays && cfg.byWeekDays.length > 0
          ? `Belirli günler: ${cfg.byWeekDays.map((d) => WEEKDAY_SHORT_TR[d]).join(", ")}`
          : `Her ${cfg.interval} günde bir`
      break
    case "monthly":
      base = cfg.interval > 1 ? `${every}ayda bir` : "Her ay"
      break
    case "yearly":
      base = cfg.interval > 1 ? `${every}yılda bir` : "Her yıl"
      break
  }

  if (cfg.endType === "count" && cfg.maxCount) {
    return `${base} · en fazla ${cfg.maxCount} kez`
  }
  if (cfg.endType === "until" && cfg.endDate) {
    const d = new Date(cfg.endDate)
    const label = Number.isNaN(d.getTime()) ? cfg.endDate : d.toLocaleDateString("tr-TR")
    return `${base} · ${label} tarihine kadar`
  }
  return base
}

function advanceDate(base: Date, cfg: RecurrenceConfig): Date {
  const next = new Date(base.getTime())
  const step = Math.max(1, cfg.interval || 1)

  if (cfg.frequency === "daily") {
    next.setDate(next.getDate() + step)
    return next
  }

  if (cfg.frequency === "weekly" || cfg.frequency === "custom") {
    const days = cfg.byWeekDays && cfg.byWeekDays.length > 0 ? [...cfg.byWeekDays].sort((a, b) => a - b) : null
    if (days) {
      const curDay = next.getDay()
      const laterSameWeek = days.find((d) => d > curDay)
      if (laterSameWeek !== undefined) {
        next.setDate(next.getDate() + (laterSameWeek - curDay))
        return next
      }
      const deltaToFirstNext = 7 * step - curDay + days[0]
      next.setDate(next.getDate() + deltaToFirstNext)
      return next
    }
    next.setDate(next.getDate() + 7 * step)
    return next
  }

  if (cfg.frequency === "monthly") {
    next.setMonth(next.getMonth() + step)
    return next
  }

  if (cfg.frequency === "yearly") {
    next.setFullYear(next.getFullYear() + step)
    return next
  }

  next.setDate(next.getDate() + 7)
  return next
}

export function computeNextOccurrenceDates(params: {
  startDate?: Date | string | null
  dueDate?: Date | string | null
  reminderAt?: Date | string | null
  recurrenceRule: string | null | undefined
  recurrenceEndDate?: Date | string | null
  recurrenceMaxCount?: number | null
  currentIndex: number
}): {
  startDate: Date | null
  dueDate: Date | null
  reminderAt: Date | null
  nextIndex: number
} | null {
  const cfg = parseRecurrenceRule(params.recurrenceRule)
  if (!cfg) return null

  const nextIndex = params.currentIndex + 1
  const maxCount = params.recurrenceMaxCount ?? cfg.maxCount ?? null
  if (maxCount !== null && nextIndex >= maxCount) {
    return null
  }

  const anchorRaw = params.dueDate ?? params.startDate ?? new Date()
  const anchorDate = new Date(anchorRaw)
  if (Number.isNaN(anchorDate.getTime())) return null

  const nextAnchor = advanceDate(anchorDate, cfg)
  const deltaMs = nextAnchor.getTime() - anchorDate.getTime()

  const endDateRaw = params.recurrenceEndDate ?? cfg.endDate ?? null
  if (endDateRaw) {
    const endDt = new Date(endDateRaw)
    if (!Number.isNaN(endDt.getTime()) && nextAnchor.getTime() > endDt.getTime()) {
      return null
    }
  }

  const shift = (d: Date | string | null | undefined) => {
    if (!d) return null
    const parsed = new Date(d)
    if (Number.isNaN(parsed.getTime())) return null
    return new Date(parsed.getTime() + deltaMs)
  }

  return {
    startDate: shift(params.startDate),
    dueDate: params.dueDate ? nextAnchor : null,
    reminderAt: shift(params.reminderAt),
    nextIndex,
  }
}
