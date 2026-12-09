/**
 * Takvim Modülü — Saf Yerleşim Algoritmaları (İstemci + Sunucu Güvenli)
 *
 * 1. Gün / Hafta saatlik ızgarası için çakışan etkinlikleri yan yana dizen sütun algoritması.
 * 2. Ay / Hafta üst şeridi için çok günlü & tüm gün etkinlik şerit yerleşimi.
 */

import type { MultiDayBar, PositionedDayEvent } from "./types"
import { diffDaysYmd, getMinutesOfDayInTimezone, getYmdInTimezone, safeTimezone } from "./timezone"

export interface TimeGridEventLike {
  id: string
  date: string
  endDate?: string
  allDay?: boolean
  allDayStartDate?: string | null
  allDayEndDate?: string | null
}

/**
 * Aynı günde çakışan saatli etkinlikleri bağlantılı bileşenlere ayırır,
 * açgözlü (greedy) sütun ataması yapar ve boş sağ sütunlara genişletir.
 */
export function layoutDayTimeGridEvents<T extends TimeGridEventLike>(
  events: T[],
  timeZone: string,
  dayYmd?: string
): PositionedDayEvent<T>[] {
  const tz = safeTimezone(timeZone)
  const items = events
    .filter((e) => !e.allDay)
    .map((event) => {
      const startYmd = getYmdInTimezone(event.date, tz)
      const endIso = event.endDate || new Date(new Date(event.date).getTime() + 3600000).toISOString()
      const endYmd = getYmdInTimezone(endIso, tz)

      let startMinute =
        dayYmd && startYmd < dayYmd ? 0 : getMinutesOfDayInTimezone(event.date, tz)
      let endMinute =
        dayYmd && endYmd > dayYmd ? 24 * 60 : getMinutesOfDayInTimezone(endIso, tz)

      if (endMinute <= startMinute) {
        endMinute = Math.min(24 * 60, startMinute + 30)
      }
      // Görünürlük için minimum 20 dakikalık blok yüksekliği
      const visualEnd = Math.max(endMinute, Math.min(24 * 60, startMinute + 20))
      return { event, startMinute, endMinute: visualEnd }
    })
    .sort((a, b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute)

  if (items.length === 0) return []

  // 1. Çakışan gruplara (cluster) böl
  const clusters: Array<typeof items> = []
  let currentCluster: typeof items = []
  let clusterEnd = -1

  for (const item of items) {
    if (currentCluster.length === 0 || item.startMinute < clusterEnd) {
      currentCluster.push(item)
      clusterEnd = Math.max(clusterEnd, item.endMinute)
    } else {
      clusters.push(currentCluster)
      currentCluster = [item]
      clusterEnd = item.endMinute
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster)

  const positioned: PositionedDayEvent<T>[] = []

  // 2. Her cluster için sütun ata + sağa doğru boş sütunlara yay
  for (const cluster of clusters) {
    const colEndTimes: number[] = []
    const assigned: Array<{ item: (typeof items)[number]; col: number }> = []

    for (const item of cluster) {
      let col = colEndTimes.findIndex((end) => end <= item.startMinute)
      if (col === -1) {
        col = colEndTimes.length
        colEndTimes.push(item.endMinute)
      } else {
        colEndTimes[col] = item.endMinute
      }
      assigned.push({ item, col })
    }

    const totalColumns = Math.max(1, colEndTimes.length)

    for (const entry of assigned) {
      let colSpan = 1
      for (let nextCol = entry.col + 1; nextCol < totalColumns; nextCol++) {
        const collides = assigned.some(
          (other) =>
            other.col === nextCol &&
            other.item.startMinute < entry.item.endMinute &&
            entry.item.startMinute < other.item.endMinute
        )
        if (collides) break
        colSpan++
      }

      const topPct = (entry.item.startMinute / (24 * 60)) * 100
      const heightPct = ((entry.item.endMinute - entry.item.startMinute) / (24 * 60)) * 100

      positioned.push({
        event: entry.item.event,
        startMinute: entry.item.startMinute,
        endMinute: entry.item.endMinute,
        column: entry.col,
        totalColumns,
        colSpan,
        topPct,
        heightPct,
      })
    }
  }

  return positioned
}

/**
 * 7 günlük bir hafta satırı (`weekDaysYmd`: uzunluğu 7 olan YYYY-MM-DD dizisi) üzerinde
 * tüm gün ve çok günlü etkinlikleri çakışmayan şeritlere (lane) dizer.
 */
export function layoutWeekMultiDayBars<T extends TimeGridEventLike>(
  events: T[],
  weekDaysYmd: string[],
  timeZone: string
): MultiDayBar<T>[] {
  if (weekDaysYmd.length === 0) return []
  const tz = safeTimezone(timeZone)
  const weekStart = weekDaysYmd[0]
  const weekEnd = weekDaysYmd[weekDaysYmd.length - 1]
  const colCount = weekDaysYmd.length

  interface SpanEntry {
    event: T
    startCol: number
    endCol: number
    continuesLeft: boolean
    continuesRight: boolean
    spanCols: number
  }

  const spans: SpanEntry[] = []

  for (const event of events) {
    const startYmd =
      event.allDay && event.allDayStartDate
        ? event.allDayStartDate
        : getYmdInTimezone(event.date, tz)
    const endYmd =
      event.allDay && event.allDayEndDate
        ? event.allDayEndDate
        : event.endDate
          ? getYmdInTimezone(event.endDate, tz)
          : startYmd

    const normalizedEnd = endYmd >= startYmd ? endYmd : startYmd
    const isMultiDay = normalizedEnd > startYmd
    if (!event.allDay && !isMultiDay) continue
    if (normalizedEnd < weekStart || startYmd > weekEnd) continue

    const continuesLeft = startYmd < weekStart
    const continuesRight = normalizedEnd > weekEnd
    const clampedStart = continuesLeft ? weekStart : startYmd
    const clampedEnd = continuesRight ? weekEnd : normalizedEnd

    const startCol = Math.max(0, Math.min(colCount - 1, diffDaysYmd(weekStart, clampedStart)))
    const endCol = Math.max(startCol, Math.min(colCount - 1, diffDaysYmd(weekStart, clampedEnd)))

    spans.push({
      event,
      startCol,
      endCol,
      continuesLeft,
      continuesRight,
      spanCols: endCol - startCol + 1,
    })
  }

  // Uzun şeritleri ve erken başlayanları önce yerleştir (temiz görsel akış)
  spans.sort((a, b) => a.startCol - b.startCol || b.spanCols - a.spanCols)

  // Lane paketleme: her lane için son dolu sütun indeksi
  const laneOccupiedUntil: number[] = []
  const bars: MultiDayBar<T>[] = []

  for (const s of spans) {
    let lane = laneOccupiedUntil.findIndex((lastCol) => lastCol < s.startCol)
    if (lane === -1) {
      lane = laneOccupiedUntil.length
      laneOccupiedUntil.push(s.endCol)
    } else {
      laneOccupiedUntil[lane] = s.endCol
    }

    bars.push({
      event: s.event,
      lane,
      startCol: s.startCol,
      spanCols: s.spanCols,
      continuesLeft: s.continuesLeft,
      continuesRight: s.continuesRight,
    })
  }

  return bars
}
