"use client"

import React, { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertTriangle,
  Building2,
  Car,
  Clock,
  Globe,
  Link2,
  Lock,
  MapPin,
  Package,
  Plus,
  Repeat,
  Users,
  Video,
} from "lucide-react"
import type {
  CalendarEventOccurrence,
  CalendarHolidayDTO,
  CalendarLeaveBlockDTO,
  CalendarResourceDTO,
  CalendarUserSummary,
  CalendarViewMode,
  CalendarWorkingHoursDTO,
} from "@/lib/calendar/pure/types"
import {
  CALENDAR_PRIORITY_META,
  CALENDAR_RESOURCE_TYPE_META,
  DEFAULT_WEEKLY_SCHEDULE,
  TURKISH_WEEKDAYS_FULL,
  TURKISH_WEEKDAYS_SHORT_MON,
  TURKISH_WEEKDAYS_SHORT_SUN,
} from "@/lib/calendar/pure/palette"
import {
  addDaysToYmd,
  formatLongDateTr,
  formatSecondaryTimezoneBadge,
  formatTimeRangeInTimezone,
  formatYmd,
  getIsoWeekNumber,
  getMinutesOfDayInTimezone,
  getTimeHmInTimezone,
  getWeekdayOfYmd,
  getYmdInTimezone,
  parseHmToMinutes,
  parseYmd,
  startOfWeekYmd,
  zonedLocalToUtc,
} from "@/lib/calendar/pure/timezone"
import { detectConflicts, isHolidayOnYmd, type ExistingBusyOccurrence } from "@/lib/calendar/pure/conflicts"
import { layoutDayTimeGridEvents, layoutWeekMultiDayBars } from "@/lib/calendar/pure/layout"
import { CalendarCategoryIcon, getDotStyle, getEventCardStyles } from "./CalendarIcon"

export interface DragMovePayload {
  event: CalendarEventOccurrence
  newStartIso: string
  newEndIso: string
  newAllDay?: boolean
  newAllDayStartDate?: string
  newAllDayEndDate?: string
  newResourceId?: string
  replaceResourceId?: string
  newOwnerId?: string
}

export interface QuickCreateDraft {
  startIso: string
  endIso: string
  allDay?: boolean
  allDayStartDate?: string
  allDayEndDate?: string
  resourceId?: string
  ownerId?: string
}

interface CalendarViewsProps {
  viewMode: CalendarViewMode
  cursorYmd: string
  todayYmd: string
  userTimezone: string
  weekStartDay: 0 | 1
  events: CalendarEventOccurrence[]
  resources: CalendarResourceDTO[]
  users: CalendarUserSummary[]
  holidays: CalendarHolidayDTO[]
  leaveBlocks: CalendarLeaveBlockDTO[]
  workingHours: CalendarWorkingHoursDTO | null
  onSelectEvent: (ev: CalendarEventOccurrence) => void
  onQuickCreate: (draft: QuickCreateDraft) => void
  onMoveOrResizeEvent: (payload: DragMovePayload) => Promise<void>
  onZoomToDay: (ymd: string) => void
}

const HOURS = Array.from({ length: 24 }, (_, i) => i)
const RESOURCE_HOURS = Array.from({ length: 13 }, (_, i) => i + 8) // 08:00..20:00

function toExistingBusy(events: CalendarEventOccurrence[]): ExistingBusyOccurrence[] {
  return events
    .filter((e) => e.type === "appointment")
    .map((e) => ({
      eventId: e.masterEventId || e.id.replace(/^appointment-/, ""),
      occurrenceDate: e.occurrenceDate,
      title: e.title,
      isMaskedPrivate: e.isMaskedPrivate,
      startDate: e.date,
      endDate: e.endDate || new Date(new Date(e.date).getTime() + 3600000).toISOString(),
      allDay: e.allDay,
      status: e.status,
      busyStatus: e.busyStatus,
      ownerId: e.ownerId,
      ownerName: e.ownerName,
      attendeeUserIds: (e.attendees || []).map((a) => a.userId).filter((x): x is string => Boolean(x)),
      resourceIds: e.resourceIds || [],
    }))
}

export function CalendarViews(props: CalendarViewsProps) {
  const { viewMode } = props

  if (viewMode === "month") return <MonthGridView {...props} />
  if (viewMode === "agenda") return <AgendaListView {...props} />
  if (viewMode === "resource") return <ResourceTimelineView {...props} />
  return <TimeGridView {...props} isSingleDay={viewMode === "day"} />
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. GÜN & HAFTA SAATLİK IZGARA GÖRÜNÜMÜ (Sürükle-Taşı + Kenardan Süre Değiştir)
// ─────────────────────────────────────────────────────────────────────────────

function TimeGridView({
  cursorYmd,
  todayYmd,
  userTimezone,
  weekStartDay,
  events,
  resources,
  holidays,
  leaveBlocks,
  workingHours,
  onSelectEvent,
  onQuickCreate,
  onMoveOrResizeEvent,
  isSingleDay,
}: CalendarViewsProps & { isSingleDay: boolean }) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const [draggingEvent, setDraggingEvent] = useState<CalendarEventOccurrence | null>(null)
  const [hoverSlot, setHoverSlot] = useState<{
    ymd: string
    minute: number
    hasConflict: boolean
    warningText: string | null
  } | null>(null)

  // Kenardan sürükleyerek süre değiştirme (pointer resize)
  const [resizingState, setResizingState] = useState<{
    event: CalendarEventOccurrence
    startY: number
    origEndMs: number
    deltaMinutes: number
    colHeightPx: number
  } | null>(null)

  // Boş alanda sürükleyerek hızlı oluşturma aralığı
  const [selectDrag, setSelectDrag] = useState<{
    ymd: string
    startMinute: number
    endMinute: number
  } | null>(null)

  useEffect(() => {
    if (scrollRef.current) {
      // Başlangıçta 07:30 civarına kaydır
      const totalH = scrollRef.current.scrollHeight
      scrollRef.current.scrollTop = Math.floor((7.5 / 24) * totalH)
    }
  }, [isSingleDay])

  const daysYmd = useMemo(() => {
    if (isSingleDay) return [cursorYmd]
    const ws = startOfWeekYmd(cursorYmd, weekStartDay)
    return Array.from({ length: 7 }, (_, i) => addDaysToYmd(ws, i))
  }, [cursorYmd, isSingleDay, weekStartDay])

  const existingBusy = useMemo(() => toExistingBusy(events), [events])
  const resourcesById = useMemo(
    () => Object.fromEntries(resources.map((r) => [r.id, { id: r.id, name: r.name }])),
    [resources]
  )
  const schedule = workingHours?.schedule || DEFAULT_WEEKLY_SCHEDULE

  const multiDayBars = useMemo(
    () => layoutWeekMultiDayBars(events, daysYmd, userTimezone),
    [events, daysYmd, userTimezone]
  )
  const maxMultiDayLane = useMemo(
    () => multiDayBars.reduce((m, b) => Math.max(m, b.lane), -1),
    [multiDayBars]
  )

  const positionedByDay = useMemo(() => {
    const map = new Map<string, ReturnType<typeof layoutDayTimeGridEvents<CalendarEventOccurrence>>>()
    for (const ymd of daysYmd) {
      const dayTimed = events.filter((ev) => {
        if (ev.allDay) return false
        const sYmd = getYmdInTimezone(ev.date, userTimezone)
        const eYmd = ev.endDate ? getYmdInTimezone(ev.endDate, userTimezone) : sYmd
        if (eYmd > sYmd) return false // Çok günlüler üst şeritte gösterilir
        return sYmd === ymd
      })
      map.set(ymd, layoutDayTimeGridEvents(dayTimed, userTimezone, ymd))
    }
    return map
  }, [daysYmd, events, userTimezone])

  const nowMinutes = useMemo(() => getMinutesOfDayInTimezone(new Date(), userTimezone), [userTimezone])

  const evaluateDropPreview = (ev: CalendarEventOccurrence, targetYmd: string, targetMin: number) => {
    const p = parseYmd(targetYmd)
    if (!p) return { hasConflict: false, warningText: null, startIso: ev.date, endIso: ev.endDate || ev.date }
    const durationMs = Math.max(
      15 * 60000,
      (ev.endDate ? new Date(ev.endDate).getTime() : new Date(ev.date).getTime() + 3600000) -
        new Date(ev.date).getTime()
    )
    const startUtc = zonedLocalToUtc(
      { year: p.year, month: p.month, day: p.day, hour: Math.floor(targetMin / 60), minute: targetMin % 60 },
      userTimezone
    )
    const endUtc = new Date(startUtc.getTime() + durationMs)

    const check = detectConflicts(
      {
        eventId: ev.masterEventId || ev.id.replace(/^appointment-/, ""),
        occurrenceDate: ev.occurrenceDate,
        startDate: startUtc.toISOString(),
        endDate: endUtc.toISOString(),
        timezone: userTimezone,
        busyStatus: ev.busyStatus,
        ownerId: ev.ownerId,
        resourceIds: ev.resourceIds,
      },
      {
        existingOccurrences: existingBusy,
        resourcesById,
        workingHours,
        holidays,
        leaveBlocks,
        includeSuggestions: false,
      }
    )

    return {
      hasConflict: check.hasBlockingConflict || check.hasWarnings,
      warningText: check.conflicts[0]?.message || null,
      startIso: startUtc.toISOString(),
      endIso: endUtc.toISOString(),
    }
  }

  // Resize global pointer listeners
  useEffect(() => {
    if (!resizingState) return
    const onMove = (e: PointerEvent) => {
      const dy = e.clientY - resizingState.startY
      const minutesDelta = Math.round(((dy / Math.max(240, resizingState.colHeightPx)) * 24 * 60) / 15) * 15
      setResizingState((prev) => (prev ? { ...prev, deltaMinutes: minutesDelta } : null))
    }
    const onUp = () => {
      const st = resizingState
      setResizingState(null)
      if (!st || st.deltaMinutes === 0) return
      const startMs = new Date(st.event.date).getTime()
      const nextEndMs = Math.max(startMs + 15 * 60000, st.origEndMs + st.deltaMinutes * 60000)
      onMoveOrResizeEvent({
        event: st.event,
        newStartIso: st.event.date,
        newEndIso: new Date(nextEndMs).toISOString(),
      })
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
    return () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
  }, [resizingState, onMoveOrResizeEvent])

  const handleSlotPointerUp = () => {
    if (!selectDrag) return
    const { ymd, startMinute, endMinute } = selectDrag
    setSelectDrag(null)
    const p = parseYmd(ymd)
    if (!p) return
    const sMin = Math.min(startMinute, endMinute)
    const eMin = Math.max(sMin + 30, Math.max(startMinute, endMinute) + 30)
    const startUtc = zonedLocalToUtc(
      { year: p.year, month: p.month, day: p.day, hour: Math.floor(sMin / 60), minute: sMin % 60 },
      userTimezone
    )
    const endUtc = zonedLocalToUtc(
      {
        year: p.year,
        month: p.month,
        day: p.day,
        hour: Math.min(23, Math.floor(eMin / 60)),
        minute: eMin >= 24 * 60 ? 59 : eMin % 60,
      },
      userTimezone
    )
    onQuickCreate({ startIso: startUtc.toISOString(), endIso: endUtc.toISOString() })
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
      {/* Canlı sürükleme çakışma / çalışma saati uyarı bandı */}
      {hoverSlot?.warningText && (
        <div className="flex items-center gap-2 border-b border-[var(--bad)] bg-[var(--bad-soft)] px-4 py-2 text-xs font-medium text-[var(--bad)]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{hoverSlot.warningText}</span>
        </div>
      )}

      {/* Üst Gün Başlıkları */}
      <div
        className="grid border-b border-[var(--line)] bg-[var(--page)]"
        style={{ gridTemplateColumns: `3.75rem repeat(${daysYmd.length}, minmax(0, 1fr))` }}
      >
        <div className="flex flex-col items-center justify-center border-r border-[var(--line-soft)] px-1 py-2 text-[10px] font-semibold text-[var(--text-muted)]">
          <span>H{getIsoWeekNumber(daysYmd[0])}</span>
        </div>
        {daysYmd.map((ymd) => {
          const p = parseYmd(ymd)!
          const wd = getWeekdayOfYmd(ymd)
          const isToday = ymd === todayYmd
          const hol = isHolidayOnYmd(ymd, holidays)
          const dayLeaves = leaveBlocks.filter((l) => ymd >= l.startDate && ymd <= l.endDate)

          return (
            <div
              key={ymd}
              className={`border-r border-[var(--line-soft)] px-2 py-2 text-center last:border-r-0 ${
                isToday ? "bg-[var(--brand-soft)]/50" : ""
              }`}
            >
              <div className="text-[11px] font-medium text-[var(--text-muted)]">
                {TURKISH_WEEKDAYS_FULL[wd]}
              </div>
              <div className="mt-0.5 flex items-center justify-center gap-1">
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    isToday ? "bg-[var(--brand)] text-white" : "text-[var(--text)]"
                  }`}
                >
                  {p.day}
                </span>
              </div>
              {hol && (
                <div
                  className="mt-1 truncate rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--warn)]"
                  title={hol.note ? `${hol.title} — ${hol.note}` : hol.title}
                >
                  {hol.title}
                </div>
              )}
              {dayLeaves.slice(0, 1).map((lv) => (
                <div
                  key={lv.id}
                  className="mt-0.5 truncate rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-2)]"
                  title={`${lv.userName}: ${lv.leaveType}`}
                >
                  İzin: {lv.userName}
                </div>
              ))}
            </div>
          )
        })}
      </div>

      {/* Tüm Gün & Çok Günlü Şerit Bandı */}
      <div
        className="grid border-b border-[var(--line)] bg-[var(--bg)]"
        style={{ gridTemplateColumns: `3.75rem minmax(0, 1fr)` }}
      >
        <div className="flex items-center justify-center border-r border-[var(--line-soft)] px-1 py-1.5 text-[10px] font-medium text-[var(--text-muted)]">
          Tüm Gün
        </div>
        <div className="relative min-h-8 p-1">
          {multiDayBars.length === 0 ? (
            <div className="flex h-6 items-center px-2 text-[11px] text-[var(--text-muted)]">
              —
            </div>
          ) : (
            <div className="space-y-1">
              {Array.from({ length: maxMultiDayLane + 1 }, (_, lane) => (
                <div
                  key={lane}
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${daysYmd.length}, minmax(0, 1fr))` }}
                >
                  {multiDayBars
                    .filter((b) => b.lane === lane)
                    .map((bar) => (
                      <button
                        key={`${bar.event.id}-${bar.startCol}`}
                        type="button"
                        onClick={() => onSelectEvent(bar.event)}
                        style={{
                          gridColumn: `${bar.startCol + 1} / span ${bar.spanCols}`,
                          ...getEventCardStyles(bar.event.colorKey),
                        }}
                        className="flex items-center gap-1 truncate rounded-md border border-l-4 px-2 py-0.5 text-left text-[11px] font-medium transition-opacity hover:opacity-90"
                      >
                        {bar.event.isMaskedPrivate && <Lock className="h-3 w-3 shrink-0" />}
                        <span className="truncate">{bar.event.title}</span>
                      </button>
                    ))}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Saatlik Izgara Gövdesi */}
      <div
        ref={scrollRef}
        onPointerUp={handleSlotPointerUp}
        className="relative max-h-[70vh] overflow-y-auto select-none"
      >
        <div
          className="grid"
          style={{ gridTemplateColumns: `3.75rem repeat(${daysYmd.length}, minmax(0, 1fr))` }}
        >
          {/* Sol Saat Sütunu */}
          <div className="border-r border-[var(--line-soft)] bg-[var(--page)]/50">
            {HOURS.map((h) => (
              <div
                key={h}
                className="flex h-14 items-start justify-end border-b border-[var(--line-soft)] pr-2 pt-0.5 text-[10px] font-medium text-[var(--text-muted)]"
              >
                {String(h).padStart(2, "0")}:00
              </div>
            ))}
          </div>

          {/* Gün Sütunları */}
          {daysYmd.map((ymd) => {
            const wdKey = String(getWeekdayOfYmd(ymd))
            const dayRule = schedule[wdKey]
            const workStart = dayRule?.enabled ? parseHmToMinutes(dayRule.start) : -1
            const workEnd = dayRule?.enabled ? parseHmToMinutes(dayRule.end) : -1
            const bStart = dayRule?.breakStart ? parseHmToMinutes(dayRule.breakStart) : -1
            const bEnd = dayRule?.breakEnd ? parseHmToMinutes(dayRule.breakEnd) : -1
            const isToday = ymd === todayYmd
            const dayPositioned = positionedByDay.get(ymd) || []

            return (
              <div
                key={ymd}
                className="relative border-r border-[var(--line-soft)] last:border-r-0"
              >
                {/* 24 Saat × 2 (30dk) slot */}
                {HOURS.map((h) => (
                  <div key={h} className="h-14 border-b border-[var(--line-soft)]">
                    {[0, 30].map((half) => {
                      const slotMin = h * 60 + half
                      const isWorking =
                        dayRule?.enabled &&
                        slotMin >= workStart &&
                        slotMin < workEnd &&
                        !(bStart >= 0 && slotMin >= bStart && slotMin < bEnd)
                      const isHovered =
                        hoverSlot && hoverSlot.ymd === ymd && hoverSlot.minute === slotMin
                      const isSelectedSlot =
                        selectDrag &&
                        selectDrag.ymd === ymd &&
                        slotMin >= Math.min(selectDrag.startMinute, selectDrag.endMinute) &&
                        slotMin <= Math.max(selectDrag.startMinute, selectDrag.endMinute)

                      return (
                        <div
                          key={half}
                          onPointerDown={(e) => {
                            if (e.button !== 0) return
                            setSelectDrag({ ymd, startMinute: slotMin, endMinute: slotMin })
                          }}
                          onPointerEnter={() => {
                            if (selectDrag && selectDrag.ymd === ymd) {
                              setSelectDrag((prev) => (prev ? { ...prev, endMinute: slotMin } : null))
                            }
                          }}
                          onDragOver={(e) => {
                            if (!draggingEvent) return
                            e.preventDefault()
                            if (hoverSlot?.ymd === ymd && hoverSlot?.minute === slotMin) return
                            const preview = evaluateDropPreview(draggingEvent, ymd, slotMin)
                            setHoverSlot({
                              ymd,
                              minute: slotMin,
                              hasConflict: preview.hasConflict,
                              warningText: preview.warningText,
                            })
                          }}
                          onDrop={(e) => {
                            e.preventDefault()
                            const ev = draggingEvent
                            setDraggingEvent(null)
                            setHoverSlot(null)
                            if (!ev) return
                            const preview = evaluateDropPreview(ev, ymd, slotMin)
                            onMoveOrResizeEvent({
                              event: ev,
                              newStartIso: preview.startIso,
                              newEndIso: preview.endIso,
                              newAllDay: false,
                            })
                          }}
                          className={`h-7 cursor-crosshair border-b border-dashed border-[var(--line-soft)]/50 transition-colors last:border-b-0 ${
                            isHovered
                              ? hoverSlot.hasConflict
                                ? "bg-[var(--bad-soft)] ring-1 ring-inset ring-[var(--bad)]"
                                : "bg-[var(--brand-soft)] ring-1 ring-inset ring-[var(--brand)]"
                              : isSelectedSlot
                                ? "bg-[var(--brand-soft-2)]"
                                : isWorking
                                  ? "bg-[var(--bg)] hover:bg-[var(--brand-soft)]/30"
                                  : "bg-[var(--page)]/75 hover:bg-[var(--muted-bg)]"
                          }`}
                        />
                      )
                    })}
                  </div>
                ))}

                {/* Şu An Çizgisi */}
                {isToday && (
                  <div
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                    style={{ top: `${(nowMinutes / (24 * 60)) * 100}%` }}
                  >
                    <span className="h-2 w-2 -translate-x-1 rounded-full bg-[var(--bad-fill)]" />
                    <span className="h-0.5 flex-1 bg-[var(--bad-fill)]" />
                  </div>
                )}

                {/* Konumlandırılmış Etkinlik Kartları */}
                {dayPositioned.map((pos) => {
                  const ev = pos.event
                  const isBeingResized = resizingState?.event.id === ev.id
                  const extraPct = isBeingResized
                    ? (resizingState.deltaMinutes / (24 * 60)) * 100
                    : 0
                  const displayHeightPct = Math.max(1.2, pos.heightPct + extraPct)
                  const secondaryTz = formatSecondaryTimezoneBadge(
                    ev.date,
                    ev.timezone,
                    userTimezone
                  )
                  const draggable = Boolean(ev.canEdit && !ev.isMaskedPrivate && ev.type === "appointment")

                  return (
                    <div
                      key={ev.id}
                      draggable={draggable}
                      onDragStart={(e) => {
                        if (!draggable) return
                        setDraggingEvent(ev)
                        e.dataTransfer.setData("text/plain", ev.id)
                        e.dataTransfer.effectAllowed = "move"
                      }}
                      onDragEnd={() => {
                        setDraggingEvent(null)
                        setHoverSlot(null)
                      }}
                      onClick={(e) => {
                        e.stopPropagation()
                        onSelectEvent(ev)
                      }}
                      style={{
                        top: `${pos.topPct}%`,
                        height: `${displayHeightPct}%`,
                        left: `${(pos.column / pos.totalColumns) * 100}%`,
                        width: `${(pos.colSpan / pos.totalColumns) * 100}%`,
                        ...getEventCardStyles(ev.colorKey),
                      }}
                      className={`group absolute z-10 flex flex-col overflow-hidden rounded-lg border border-l-4 px-1.5 py-1 text-left shadow-xs transition-shadow hover:z-30 hover:shadow-md ${
                        draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                      } ${ev.status === "cancelled" ? "opacity-55 line-through" : ""}`}
                    >
                      <div className="flex items-center gap-1 text-[11px] font-semibold leading-tight">
                        {ev.isMaskedPrivate ? (
                          <Lock className="h-3 w-3 shrink-0" />
                        ) : (
                          <CalendarCategoryIcon icon={ev.categoryIcon} className="h-3 w-3 shrink-0" />
                        )}
                        <span className="truncate">{ev.title}</span>
                        {ev.isRecurring && <Repeat className="ml-auto h-2.5 w-2.5 shrink-0 opacity-75" />}
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] opacity-85">
                        <span>{formatTimeRangeInTimezone(ev.date, ev.endDate, userTimezone, ev.allDay)}</span>
                        {secondaryTz && !ev.isMaskedPrivate && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[var(--bg)]/70 px-1 text-[9px]">
                            <Globe className="h-2.5 w-2.5" />
                            {secondaryTz}
                          </span>
                        )}
                      </div>

                      {!ev.isMaskedPrivate && pos.endMinute - pos.startMinute >= 45 && (
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] opacity-80">
                          {ev.location && (
                            <span className="inline-flex items-center gap-0.5 truncate">
                              <MapPin className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{ev.location}</span>
                            </span>
                          )}
                          {ev.videoUrl && <Video className="h-2.5 w-2.5 shrink-0" />}
                          {ev.resources && ev.resources.length > 0 && (
                            <span className="truncate rounded bg-[var(--bg)]/70 px-1 text-[9px]">
                              {ev.resources[0].name}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Kenardan Çekerek Süre Değiştirme Tutamacı */}
                      {draggable && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation()
                            const parent = (e.currentTarget.parentElement?.parentElement as HTMLElement) || null
                            const colHeightPx = parent ? parent.getBoundingClientRect().height : 1344
                            setResizingState({
                              event: ev,
                              startY: e.clientY,
                              origEndMs: ev.endDate
                                ? new Date(ev.endDate).getTime()
                                : new Date(ev.date).getTime() + 3600000,
                              deltaMinutes: 0,
                              colHeightPx,
                            })
                          }}
                          title="Süreyi değiştirmek için aşağı/yukarı sürükleyin"
                          className="absolute inset-x-1 bottom-0 h-2 cursor-ns-resize rounded-b opacity-0 transition-opacity hover:bg-[var(--brand)]/40 group-hover:opacity-100"
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. AY GÖRÜNÜMÜ (Çok Günlü Şeritler + ISO Hafta No + Sürükle-Bırak)
// ─────────────────────────────────────────────────────────────────────────────

function MonthGridView({
  cursorYmd,
  todayYmd,
  userTimezone,
  weekStartDay,
  events,
  holidays,
  leaveBlocks,
  workingHours,
  onSelectEvent,
  onQuickCreate,
  onMoveOrResizeEvent,
  onZoomToDay,
}: CalendarViewsProps) {
  const [draggingEvent, setDraggingEvent] = useState<CalendarEventOccurrence | null>(null)
  const [dragOverYmd, setDragOverYmd] = useState<string | null>(null)

  const parsed = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 1 }
  const weekdays = weekStartDay === 1 ? TURKISH_WEEKDAYS_SHORT_MON : TURKISH_WEEKDAYS_SHORT_SUN

  const weeks = useMemo(() => {
    const firstOfMonth = formatYmd(parsed.year, parsed.month, 1)
    const gridStart = startOfWeekYmd(firstOfMonth, weekStartDay)
    return Array.from({ length: 6 }, (_, w) => {
      const rowDays = Array.from({ length: 7 }, (_, d) => addDaysToYmd(gridStart, w * 7 + d))
      return {
        weekNo: getIsoWeekNumber(rowDays[0]),
        days: rowDays,
        multiDayBars: layoutWeekMultiDayBars(events, rowDays, userTimezone),
      }
    })
  }, [parsed.year, parsed.month, weekStartDay, events, userTimezone])

  const singleDayTimedByYmd = useMemo(() => {
    const map = new Map<string, CalendarEventOccurrence[]>()
    for (const ev of events) {
      if (ev.allDay) continue
      const sYmd = getYmdInTimezone(ev.date, userTimezone)
      const eYmd = ev.endDate ? getYmdInTimezone(ev.endDate, userTimezone) : sYmd
      if (eYmd > sYmd) continue // Çok günlüler şerit olarak çizilir
      const list = map.get(sYmd) || []
      list.push(ev)
      map.set(sYmd, list)
    }
    return map
  }, [events, userTimezone])

  const handleDropOnDay = (targetYmd: string) => {
    const ev = draggingEvent
    setDraggingEvent(null)
    setDragOverYmd(null)
    if (!ev) return
    const p = parseYmd(targetYmd)
    if (!p) return

    if (ev.allDay) {
      const spanDays =
        ev.allDayStartDate && ev.allDayEndDate
          ? Math.max(
              0,
              Math.round(
                (new Date(ev.allDayEndDate + "T00:00:00Z").getTime() -
                  new Date(ev.allDayStartDate + "T00:00:00Z").getTime()) /
                  86400000
              )
            )
          : 0
      const nextEnd = addDaysToYmd(targetYmd, spanDays)
      onMoveOrResizeEvent({
        event: ev,
        newStartIso: `${targetYmd}T00:00:00.000Z`,
        newEndIso: `${nextEnd}T23:59:59.000Z`,
        newAllDay: true,
        newAllDayStartDate: targetYmd,
        newAllDayEndDate: nextEnd,
      })
      return
    }

    const origMin = getMinutesOfDayInTimezone(ev.date, userTimezone)
    const durationMs = Math.max(
      15 * 60000,
      (ev.endDate ? new Date(ev.endDate).getTime() : new Date(ev.date).getTime() + 3600000) -
        new Date(ev.date).getTime()
    )
    const startUtc = zonedLocalToUtc(
      { year: p.year, month: p.month, day: p.day, hour: Math.floor(origMin / 60), minute: origMin % 60 },
      userTimezone
    )
    const endUtc = new Date(startUtc.getTime() + durationMs)
    onMoveOrResizeEvent({
      event: ev,
      newStartIso: startUtc.toISOString(),
      newEndIso: endUtc.toISOString(),
      newAllDay: false,
    })
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
      {/* Gün Başlıkları */}
      <div
        className="grid border-b border-[var(--line)] bg-[var(--page)] text-center text-[11px] font-semibold text-[var(--text-muted)]"
        style={{ gridTemplateColumns: "2.25rem repeat(7, minmax(0, 1fr))" }}
      >
        <div className="border-r border-[var(--line-soft)] py-2" title="Hafta No">
          H
        </div>
        {weekdays.map((wd) => (
          <div key={wd} className="border-r border-[var(--line-soft)] py-2 last:border-r-0">
            {wd}
          </div>
        ))}
      </div>

      {/* 6 Hafta Satırı */}
      <div className="divide-y divide-[var(--line-soft)]">
        {weeks.map((week) => {
          const maxLane = Math.min(2, week.multiDayBars.reduce((m, b) => Math.max(m, b.lane), -1))
          return (
            <div
              key={week.days[0]}
              className="grid"
              style={{ gridTemplateColumns: "2.25rem minmax(0, 1fr)" }}
            >
              {/* ISO Hafta Numarası */}
              <div className="flex items-start justify-center border-r border-[var(--line-soft)] bg-[var(--page)]/50 pt-2 text-[10px] font-semibold text-[var(--text-muted)]">
                {week.weekNo}
              </div>

              <div className="relative">
                {/* Çok Günlü Şeritler Katmanı */}
                {week.multiDayBars.length > 0 && (
                  <div className="space-y-0.5 px-1 pt-7">
                    {Array.from({ length: maxLane + 1 }, (_, lane) => (
                      <div key={lane} className="grid grid-cols-7 gap-0.5">
                        {week.multiDayBars
                          .filter((b) => b.lane === lane)
                          .map((bar) => (
                            <button
                              key={`${bar.event.id}-${bar.startCol}`}
                              type="button"
                              draggable={Boolean(bar.event.canEdit && !bar.event.isMaskedPrivate && bar.event.type === "appointment")}
                              onDragStart={() => setDraggingEvent(bar.event)}
                              onDragEnd={() => {
                                setDraggingEvent(null)
                                setDragOverYmd(null)
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectEvent(bar.event)
                              }}
                              style={{
                                gridColumn: `${bar.startCol + 1} / span ${bar.spanCols}`,
                                ...getEventCardStyles(bar.event.colorKey),
                              }}
                              className="z-10 flex items-center gap-1 truncate rounded border border-l-4 px-1.5 py-0.5 text-left text-[10px] font-medium hover:opacity-90"
                            >
                              {bar.event.isMaskedPrivate && <Lock className="h-2.5 w-2.5 shrink-0" />}
                              <span className="truncate">{bar.event.title}</span>
                            </button>
                          ))}
                      </div>
                    ))}
                  </div>
                )}

                {/* 7 Gün Hücresi */}
                <div
                  className={`grid grid-cols-7 divide-x divide-[var(--line-soft)] ${
                    week.multiDayBars.length > 0 ? "-mt-6" : ""
                  }`}
                >
                  {week.days.map((ymd) => {
                    const dp = parseYmd(ymd)!
                    const inMonth = dp.month === parsed.month
                    const isToday = ymd === todayYmd
                    const hol = isHolidayOnYmd(ymd, holidays)
                    const dayLeaves = leaveBlocks.filter((l) => ymd >= l.startDate && ymd <= l.endDate)
                    const dayRule = (workingHours?.schedule || DEFAULT_WEEKLY_SCHEDULE)[
                      String(getWeekdayOfYmd(ymd))
                    ]
                    const isNonWorking = !dayRule?.enabled
                    const timedEvents = singleDayTimedByYmd.get(ymd) || []
                    const isDragOver = dragOverYmd === ymd
                    const topPadClass =
                      maxLane >= 2 ? "pt-16" : maxLane === 1 ? "pt-11" : maxLane === 0 ? "pt-6" : "pt-0"

                    return (
                      <div
                        key={ymd}
                        onDragOver={(e) => {
                          if (!draggingEvent) return
                          e.preventDefault()
                          setDragOverYmd(ymd)
                        }}
                        onDragLeave={() => setDragOverYmd((cur) => (cur === ymd ? null : cur))}
                        onDrop={(e) => {
                          e.preventDefault()
                          handleDropOnDay(ymd)
                        }}
                        onClick={() => {
                          const startUtc = zonedLocalToUtc(
                            { year: dp.year, month: dp.month, day: dp.day, hour: 10, minute: 0 },
                            userTimezone
                          )
                          const endUtc = new Date(startUtc.getTime() + 3600000)
                          onQuickCreate({
                            startIso: startUtc.toISOString(),
                            endIso: endUtc.toISOString(),
                          })
                        }}
                        className={`group relative flex min-h-28 cursor-pointer flex-col p-1.5 transition-colors ${
                          isDragOver
                            ? hol || isNonWorking
                              ? "bg-[var(--bad-soft)] ring-2 ring-inset ring-[var(--bad)]"
                              : "bg-[var(--brand-soft)] ring-2 ring-inset ring-[var(--brand)]"
                            : !inMonth
                              ? "bg-[var(--page)]/70 opacity-55"
                              : isNonWorking
                                ? "bg-[var(--page)]/50"
                                : "bg-[var(--bg)] hover:bg-[var(--brand-soft)]/20"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onZoomToDay(ymd)
                            }}
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                              isToday
                                ? "bg-[var(--brand)] text-white"
                                : "text-[var(--text)] hover:bg-[var(--muted-bg)]"
                            }`}
                          >
                            {dp.day}
                          </button>
                          <span className="inline-flex items-center gap-0.5">
                            {hol && (
                              <span
                                className="max-w-16 truncate rounded bg-[var(--warn-soft)] px-1 py-0.5 text-[9px] font-medium text-[var(--warn)]"
                                title={hol.title}
                              >
                                {hol.title}
                              </span>
                            )}
                            <Plus className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100" />
                          </span>
                        </div>

                        <div className={`mt-1 flex-1 space-y-1 ${topPadClass}`}>
                          {dayLeaves.slice(0, 1).map((lv) => (
                            <div
                              key={lv.id}
                              className="truncate rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[9px] text-[var(--text-2)]"
                            >
                              İzin: {lv.userName}
                            </div>
                          ))}

                          {timedEvents.slice(0, 3).map((ev) => {
                            const draggable = Boolean(
                              ev.canEdit && !ev.isMaskedPrivate && ev.type === "appointment"
                            )
                            return (
                              <div
                                key={ev.id}
                                draggable={draggable}
                                onDragStart={(e) => {
                                  if (!draggable) return
                                  e.stopPropagation()
                                  setDraggingEvent(ev)
                                }}
                                onDragEnd={() => {
                                  setDraggingEvent(null)
                                  setDragOverYmd(null)
                                }}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onSelectEvent(ev)
                                }}
                                style={getEventCardStyles(ev.colorKey)}
                                className={`flex items-center gap-1 truncate rounded border border-l-2 px-1.5 py-0.5 text-[10px] font-medium hover:opacity-90 ${
                                  ev.status === "cancelled" ? "opacity-55 line-through" : ""
                                }`}
                                title={`${getTimeHmInTimezone(ev.date, userTimezone)} ${ev.title}`}
                              >
                                <span className="shrink-0 opacity-75">
                                  {getTimeHmInTimezone(ev.date, userTimezone)}
                                </span>
                                {ev.isMaskedPrivate && <Lock className="h-2.5 w-2.5 shrink-0" />}
                                <span className="truncate">{ev.title}</span>
                              </div>
                            )
                          })}

                          {timedEvents.length > 3 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                onZoomToDay(ymd)
                              }}
                              className="w-full rounded py-0.5 text-center text-[10px] font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                            >
                              +{timedEvents.length - 3} daha
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. GÜNDEM / AGENDA (LİSTE) GÖRÜNÜMÜ
// ─────────────────────────────────────────────────────────────────────────────

function AgendaListView({
  events,
  holidays,
  leaveBlocks,
  userTimezone,
  todayYmd,
  onSelectEvent,
}: CalendarViewsProps) {
  const grouped = useMemo(() => {
    const map = new Map<string, CalendarEventOccurrence[]>()
    for (const ev of events) {
      const ymd = ev.allDay && ev.allDayStartDate
        ? ev.allDayStartDate
        : getYmdInTimezone(ev.date, userTimezone)
      const list = map.get(ymd) || []
      list.push(ev)
      map.set(ymd, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b))
  }, [events, userTimezone])

  if (grouped.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-center text-[var(--text-muted)]">
        <Clock className="mb-3 h-9 w-9 opacity-40" />
        <p className="text-sm font-medium text-[var(--text-2)]">Bu aralıkta etkinlik bulunamadı</p>
        <p className="mt-1 text-xs">Filtreleri temizleyebilir veya yeni etkinlik ekleyebilirsiniz.</p>
      </div>
    )
  }

  return (
    <div className="space-y-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)]">
      {grouped.map(([ymd, items]) => {
        const hol = isHolidayOnYmd(ymd, holidays)
        const dayLeaves = leaveBlocks.filter((l) => ymd >= l.startDate && ymd <= l.endDate)
        const isToday = ymd === todayYmd

        return (
          <div key={ymd} className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line-soft)] pb-1.5">
              <span
                className={`text-xs font-bold uppercase tracking-wide ${
                  isToday ? "text-[var(--brand)]" : "text-[var(--text-2)]"
                }`}
              >
                {formatLongDateTr(ymd)}
                {isToday ? " — Bugün" : ""}
              </span>
              {hol && (
                <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                  Tatil: {hol.title}
                </span>
              )}
              {dayLeaves.map((lv) => (
                <span
                  key={lv.id}
                  className="rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[10px] text-[var(--text-2)]"
                >
                  İzin: {lv.userName} ({lv.leaveType})
                </span>
              ))}
            </div>

            <div className="space-y-1.5">
              {items.map((ev) => {
                const secTz = formatSecondaryTimezoneBadge(ev.date, ev.timezone, userTimezone)
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => onSelectEvent(ev)}
                    style={getEventCardStyles(ev.colorKey)}
                    className={`flex w-full flex-col gap-1.5 rounded-xl border border-l-4 px-3.5 py-2.5 text-left transition-opacity hover:opacity-95 sm:flex-row sm:items-center ${
                      ev.status === "cancelled" ? "opacity-55 line-through" : ""
                    }`}
                  >
                    <div className="w-28 shrink-0 text-xs font-semibold">
                      <div>{formatTimeRangeInTimezone(ev.date, ev.endDate, userTimezone, ev.allDay)}</div>
                      {secTz && !ev.isMaskedPrivate && (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-[10px] opacity-80">
                          <Globe className="h-3 w-3" />
                          {secTz}
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {ev.isMaskedPrivate ? (
                          <Lock className="h-3.5 w-3.5 shrink-0" />
                        ) : (
                          <CalendarCategoryIcon icon={ev.categoryIcon} className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span className="font-semibold text-sm">{ev.title}</span>
                        {ev.isRecurring && <Repeat className="h-3 w-3 opacity-75" />}
                        {ev.priority && ev.priority !== "normal" && !ev.isMaskedPrivate && (
                          <span className="rounded-full bg-[var(--bg)]/80 px-1.5 py-0.5 text-[10px] font-semibold">
                            {CALENDAR_PRIORITY_META[ev.priority]?.label}
                          </span>
                        )}
                      </div>

                      {!ev.isMaskedPrivate && (
                        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] opacity-85">
                          {ev.categoryName && <span>{ev.categoryName}</span>}
                          {ev.ownerName && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {ev.ownerName}
                            </span>
                          )}
                          {ev.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {ev.location}
                            </span>
                          )}
                          {ev.videoUrl && (
                            <span className="inline-flex items-center gap-1">
                              <Video className="h-3 w-3" />
                              Video Bağlantısı
                            </span>
                          )}
                          {ev.resources && ev.resources.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              {ev.resources.map((r) => r.name).join(", ")}
                            </span>
                          )}
                          {ev.relatedType && (
                            <span className="inline-flex items-center gap-1">
                              <Link2 className="h-3 w-3" />
                              İlişkili Kayıt
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {ev.amount !== undefined && (
                      <div className="shrink-0 text-sm font-bold text-[var(--text)]">
                        ₺{ev.amount.toLocaleString("tr-TR")}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. KAYNAK / KİŞİ BAZLI ZAMAN ÇİZELGESİ GÖRÜNÜMÜ
// ─────────────────────────────────────────────────────────────────────────────

function ResourceTimelineView({
  cursorYmd,
  userTimezone,
  weekStartDay,
  events,
  resources,
  users,
  leaveBlocks,
  onSelectEvent,
  onQuickCreate,
  onMoveOrResizeEvent,
}: CalendarViewsProps) {
  const [groupBy, setGroupBy] = useState<"resource" | "person">("resource")
  const [scale, setScale] = useState<"day_hours" | "week_days">("day_hours")
  const [dragging, setDragging] = useState<{
    event: CalendarEventOccurrence
    fromRowId: string
  } | null>(null)
  const [hoverCell, setHoverCell] = useState<string | null>(null)

  const weekDays = useMemo(() => {
    const ws = startOfWeekYmd(cursorYmd, weekStartDay)
    return Array.from({ length: 7 }, (_, i) => addDaysToYmd(ws, i))
  }, [cursorYmd, weekStartDay])

  const rows = useMemo(() => {
    if (groupBy === "resource") {
      return resources.map((r) => ({
        id: r.id,
        title: r.name,
        subtitle: [
          CALENDAR_RESOURCE_TYPE_META[r.type]?.label || r.type,
          r.capacity ? `${r.capacity} kişi` : null,
          r.location,
        ]
          .filter(Boolean)
          .join(" · "),
        colorKey: r.colorKey,
        type: r.type,
        leaveBadge: null as string | null,
      }))
    }
    return users.slice(0, 14).map((u) => {
      const lv = leaveBlocks.find(
        (b) => b.userId === u.id && cursorYmd >= b.startDate && cursorYmd <= b.endDate
      )
      return {
        id: u.id,
        title: u.fullName,
        subtitle: u.department || u.position || u.email,
        colorKey: "brand" as const,
        type: "person" as const,
        leaveBadge: lv ? lv.leaveType : null,
      }
    })
  }, [groupBy, resources, users, leaveBlocks, cursorYmd])

  const columns = useMemo(() => {
    if (scale === "day_hours") {
      return RESOURCE_HOURS.map((h) => ({
        key: `${cursorYmd}:${h}`,
        label: `${String(h).padStart(2, "0")}:00`,
        ymd: cursorYmd,
        hour: h,
      }))
    }
    return weekDays.map((ymd) => {
      const dp = parseYmd(ymd)!
      const wd = TURKISH_WEEKDAYS_FULL[getWeekdayOfYmd(ymd)].slice(0, 3)
      return {
        key: ymd,
        label: `${wd} ${dp.day}`,
        ymd,
        hour: null as number | null,
      }
    })
  }, [scale, cursorYmd, weekDays])

  const getCellEvents = (rowId: string, ymd: string, hour: number | null) => {
    return events.filter((ev) => {
      if (ev.status === "cancelled") return false
      const matchesRow =
        groupBy === "resource"
          ? (ev.resourceIds || []).includes(rowId)
          : ev.ownerId === rowId || (ev.attendees || []).some((a) => a.userId === rowId)
      if (!matchesRow) return false

      const sYmd = ev.allDay && ev.allDayStartDate ? ev.allDayStartDate : getYmdInTimezone(ev.date, userTimezone)
      const eYmd =
        ev.allDay && ev.allDayEndDate
          ? ev.allDayEndDate
          : ev.endDate
            ? getYmdInTimezone(ev.endDate, userTimezone)
            : sYmd

      if (ymd < sYmd || ymd > eYmd) return false
      if (hour === null) return true
      if (ev.allDay) return hour === 8

      const sMin = sYmd < ymd ? 0 : getMinutesOfDayInTimezone(ev.date, userTimezone)
      const eMin =
        eYmd > ymd
          ? 24 * 60
          : getMinutesOfDayInTimezone(
              ev.endDate || new Date(new Date(ev.date).getTime() + 3600000).toISOString(),
              userTimezone
            )
      const slotStart = hour * 60
      const slotEnd = (hour + 1) * 60
      return sMin < slotEnd && slotStart < eMin
    })
  }

  const handleCellDrop = (targetRowId: string, ymd: string, hour: number | null) => {
    const drag = dragging
    setDragging(null)
    setHoverCell(null)
    if (!drag) return
    const p = parseYmd(ymd)
    if (!p) return

    const ev = drag.event
    const durationMs = Math.max(
      30 * 60000,
      (ev.endDate ? new Date(ev.endDate).getTime() : new Date(ev.date).getTime() + 3600000) -
        new Date(ev.date).getTime()
    )
    const targetHour =
      hour !== null ? hour : Math.floor(getMinutesOfDayInTimezone(ev.date, userTimezone) / 60)
    const targetMin = hour !== null ? 0 : getMinutesOfDayInTimezone(ev.date, userTimezone) % 60
    const startUtc = zonedLocalToUtc(
      { year: p.year, month: p.month, day: p.day, hour: targetHour, minute: targetMin },
      userTimezone
    )
    const endUtc = new Date(startUtc.getTime() + durationMs)

    onMoveOrResizeEvent({
      event: ev,
      newStartIso: startUtc.toISOString(),
      newEndIso: endUtc.toISOString(),
      newAllDay: false,
      ...(groupBy === "resource"
        ? { newResourceId: targetRowId, replaceResourceId: drag.fromRowId }
        : { newOwnerId: targetRowId }),
    })
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
      {/* Kaynak / Kişi & Ölçek Seçici */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--page)] px-4 py-2.5">
        <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setGroupBy("resource")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
              groupBy === "resource"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Kaynaklar ({resources.length})
          </button>
          <button
            type="button"
            onClick={() => setGroupBy("person")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-medium ${
              groupBy === "person"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Kişi / Ekip ({Math.min(14, users.length)})
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setScale("day_hours")}
            className={`rounded-md px-2.5 py-1 font-medium ${
              scale === "day_hours"
                ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            Saatlik (Gün)
          </button>
          <button
            type="button"
            onClick={() => setScale("week_days")}
            className={`rounded-md px-2.5 py-1 font-medium ${
              scale === "week_days"
                ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            Haftalık (7 Gün)
          </button>
        </div>
      </div>

      {/* Çizelge Tablosu */}
      <div className="overflow-x-auto">
        <div className="min-w-[840px]">
          <div
            className="grid border-b border-[var(--line)] bg-[var(--page)] text-[11px] font-semibold text-[var(--text-muted)]"
            style={{ gridTemplateColumns: `13rem repeat(${columns.length}, minmax(0, 1fr))` }}
          >
            <div className="border-r border-[var(--line-soft)] px-3 py-2">
              {groupBy === "resource" ? "Kaynak (Oda / Araç / Ekipman)" : "Personel / Ekip"}
            </div>
            {columns.map((col) => (
              <div
                key={col.key}
                className="border-r border-[var(--line-soft)] px-1 py-2 text-center last:border-r-0"
              >
                {col.label}
              </div>
            ))}
          </div>

          <div className="divide-y divide-[var(--line-soft)]">
            {rows.map((row) => (
              <div
                key={row.id}
                className="grid"
                style={{ gridTemplateColumns: `13rem repeat(${columns.length}, minmax(0, 1fr))` }}
              >
                {/* Satır Başlığı */}
                <div className="flex items-start gap-2 border-r border-[var(--line-soft)] bg-[var(--page)]/40 px-3 py-2.5">
                  <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={getDotStyle(row.colorKey)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1 truncate text-xs font-semibold text-[var(--text)]">
                      {row.type === "vehicle" && <Car className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />}
                      {row.type === "equipment" && <Package className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />}
                      <span className="truncate">{row.title}</span>
                    </div>
                    <div className="truncate text-[10px] text-[var(--text-muted)]">{row.subtitle}</div>
                    {row.leaveBadge && (
                      <span className="mt-0.5 inline-block rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--warn)]">
                        İzinli: {row.leaveBadge}
                      </span>
                    )}
                  </div>
                </div>

                {/* Zaman Hücreleri */}
                {columns.map((col) => {
                  const cellKey = `${row.id}__${col.key}`
                  const cellEvents = getCellEvents(row.id, col.ymd, col.hour)
                  const hasConflict = cellEvents.length > 1
                  const isHovered = hoverCell === cellKey
                  const dropWillCollide =
                    Boolean(dragging) &&
                    cellEvents.some(
                      (ce) =>
                        (ce.masterEventId || ce.id) !==
                        (dragging!.event.masterEventId || dragging!.event.id)
                    )

                  return (
                    <div
                      key={col.key}
                      onDragOver={(e) => {
                        if (!dragging) return
                        e.preventDefault()
                        setHoverCell(cellKey)
                      }}
                      onDragLeave={() => setHoverCell((cur) => (cur === cellKey ? null : cur))}
                      onDrop={(e) => {
                        e.preventDefault()
                        handleCellDrop(row.id, col.ymd, col.hour)
                      }}
                      onClick={() => {
                        const dp = parseYmd(col.ymd)!
                        const startUtc = zonedLocalToUtc(
                          { year: dp.year, month: dp.month, day: dp.day, hour: col.hour ?? 10, minute: 0 },
                          userTimezone
                        )
                        const endUtc = new Date(startUtc.getTime() + 3600000)
                        onQuickCreate({
                          startIso: startUtc.toISOString(),
                          endIso: endUtc.toISOString(),
                          ...(groupBy === "resource" ? { resourceId: row.id } : { ownerId: row.id }),
                        })
                      }}
                      className={`min-h-14 cursor-pointer border-r border-[var(--line-soft)] p-1 transition-colors last:border-r-0 ${
                        isHovered
                          ? dropWillCollide
                            ? "bg-[var(--bad-soft)] ring-2 ring-inset ring-[var(--bad)]"
                            : "bg-[var(--brand-soft)] ring-2 ring-inset ring-[var(--brand)]"
                          : hasConflict
                            ? "bg-[var(--bad-soft)]/50"
                            : "hover:bg-[var(--brand-soft)]/25"
                      }`}
                    >
                      {hasConflict && (
                        <div className="mb-0.5 flex items-center gap-0.5 text-[9px] font-bold text-[var(--bad)]">
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Çakışma ({cellEvents.length})
                        </div>
                      )}
                      <div className="space-y-1">
                        {cellEvents.slice(0, 2).map((ev) => {
                          const draggable = Boolean(
                            ev.canEdit && !ev.isMaskedPrivate && ev.type === "appointment"
                          )
                          return (
                            <div
                              key={ev.id}
                              draggable={draggable}
                              onDragStart={(e) => {
                                if (!draggable) return
                                e.stopPropagation()
                                setDragging({ event: ev, fromRowId: row.id })
                              }}
                              onDragEnd={() => {
                                setDragging(null)
                                setHoverCell(null)
                              }}
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectEvent(ev)
                              }}
                              style={getEventCardStyles(ev.colorKey)}
                              className="truncate rounded border border-l-2 px-1 py-0.5 text-[10px] font-medium hover:opacity-90"
                              title={`${ev.title} (${formatTimeRangeInTimezone(ev.date, ev.endDate, userTimezone, ev.allDay)})`}
                            >
                              {ev.isMaskedPrivate ? "Meşgul" : ev.title}
                            </div>
                          )
                        })}
                        {cellEvents.length > 2 && (
                          <div className="text-center text-[9px] font-semibold text-[var(--text-muted)]">
                            +{cellEvents.length - 2}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            ))}

            {rows.length === 0 && (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Gösterilecek {groupBy === "resource" ? "kaynak" : "personel"} bulunamadı.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
