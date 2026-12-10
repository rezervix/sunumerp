"use client"

import React, { useMemo } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"
import {
  TURKISH_MONTHS,
  TURKISH_WEEKDAYS_SHORT_MON,
  TURKISH_WEEKDAYS_SHORT_SUN,
} from "@/lib/calendar/pure/palette"
import {
  addDaysToYmd,
  formatYmd,
  getIsoWeekNumber,
  parseYmd,
  startOfWeekYmd,
} from "@/lib/calendar/pure/timezone"

interface CalendarMiniMonthProps {
  selectedYmd: string
  todayYmd: string
  weekStartDay: 0 | 1
  eventDaySet: Set<string>
  holidayDaySet: Set<string>
  onSelectYmd: (ymd: string) => void
}

export function CalendarMiniMonth({
  selectedYmd,
  todayYmd,
  weekStartDay,
  eventDaySet,
  holidayDaySet,
  onSelectYmd,
}: CalendarMiniMonthProps) {
  const parsed = parseYmd(selectedYmd) ?? { year: 2026, month: 12, day: 9 }
  const weekdays = weekStartDay === 1 ? TURKISH_WEEKDAYS_SHORT_MON : TURKISH_WEEKDAYS_SHORT_SUN

  const weeks = useMemo(() => {
    const firstYmd = formatYmd(parsed.year, parsed.month, 1)
    const gridStart = startOfWeekYmd(firstYmd, weekStartDay)
    const rows: Array<{ weekNo: number; days: Array<{ ymd: string; day: number; inMonth: boolean }> }> = []
    for (let w = 0; w < 6; w++) {
      const rowDays: Array<{ ymd: string; day: number; inMonth: boolean }> = []
      const rowStart = addDaysToYmd(gridStart, w * 7)
      for (let d = 0; d < 7; d++) {
        const ymd = addDaysToYmd(rowStart, d)
        const p = parseYmd(ymd)!
        rowDays.push({ ymd, day: p.day, inMonth: p.month === parsed.month })
      }
      rows.push({ weekNo: getIsoWeekNumber(rowDays[0].ymd), days: rowDays })
    }
    return rows
  }, [parsed.year, parsed.month, weekStartDay])

  const shiftMonth = (delta: number) => {
    const total = parsed.year * 12 + (parsed.month - 1) + delta
    const ny = Math.floor(total / 12)
    const nm = (total % 12) + 1
    onSelectYmd(formatYmd(ny, nm, 1))
  }

  return (
    <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Önceki ay"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-semibold text-[var(--text)]">
          {TURKISH_MONTHS[parsed.month - 1]} {parsed.year}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Sonraki ay"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-8 gap-0.5 text-center text-[10px] font-medium text-[var(--text-muted)]">
        <div className="py-1" title="Hafta No">H</div>
        {weekdays.map((wd) => (
          <div key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      <div className="space-y-0.5">
        {weeks.map((row) => (
          <div key={row.days[0].ymd} className="grid grid-cols-8 items-center gap-0.5 text-center">
            <span className="text-[10px] text-[var(--text-muted)]">{row.weekNo}</span>
            {row.days.map((cell) => {
              const isSelected = cell.ymd === selectedYmd
              const isToday = cell.ymd === todayYmd
              const hasEvents = eventDaySet.has(cell.ymd)
              const isHoliday = holidayDaySet.has(cell.ymd)

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  onClick={() => onSelectYmd(cell.ymd)}
                  className={`relative flex h-7 flex-col items-center justify-center rounded-lg text-[11px] transition-colors ${
                    isSelected
                      ? "bg-[var(--brand)] font-semibold text-white"
                      : isToday
                        ? "bg-[var(--brand-soft)] font-semibold text-[var(--brand)] ring-1 ring-[var(--brand-line)]"
                        : isHoliday
                          ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                          : cell.inMonth
                            ? "text-[var(--text)] hover:bg-[var(--muted-bg)]"
                            : "text-[var(--text-muted)] opacity-50 hover:bg-[var(--muted-bg)]"
                  }`}
                >
                  <span>{cell.day}</span>
                  {hasEvents && (
                    <span
                      className={`h-1 w-1 rounded-full ${
                        isSelected ? "bg-white" : "bg-[var(--brand)]"
                      }`}
                    />
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
