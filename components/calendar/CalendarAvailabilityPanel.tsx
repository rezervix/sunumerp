"use client"

import React, { useEffect, useState } from "react"
import { CalendarCheck, Clock, Loader2, Sparkles } from "lucide-react"
import type {
  AvailabilitySlotDTO,
  ParticipantBusyRowDTO,
} from "@/lib/calendar/pure/part2Types"

interface CalendarAvailabilityPanelProps {
  branchId: string
  startYmd: string
  durationMinutes: number
  viewerTimezone: string
  participantUserIds: string[]
  resourceIds: string[]
  excludeEventId?: string
  onApplySlot: (startIso: string, endIso: string) => void
}

const BAR_START_MIN = 8 * 60 // 08:00
const BAR_END_MIN = 20 * 60 // 20:00
const BAR_SPAN = BAR_END_MIN - BAR_START_MIN

export function CalendarAvailabilityPanel({
  branchId,
  startYmd,
  durationMinutes,
  viewerTimezone,
  participantUserIds,
  resourceIds,
  excludeEventId,
  onApplySlot,
}: CalendarAvailabilityPanelProps) {
  const [loading, setLoading] = useState(false)
  const [slots, setSlots] = useState<AvailabilitySlotDTO[]>([])
  const [busyRows, setBusyRows] = useState<ParticipantBusyRowDTO[]>([])

  useEffect(() => {
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await fetch("/api/calendar/availability", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            branchId,
            startYmd,
            daysCount: 7,
            durationMinutes: Math.max(15, durationMinutes || 60),
            viewerTimezone,
            participantUserIds,
            resourceIds,
            excludeEventId,
          }),
        })
        if (!res.ok || !active) return
        const json = await res.json()
        setSlots(json.slots || [])
        setBusyRows(json.busyRows || [])
      } finally {
        if (active) setLoading(false)
      }
    }, 220)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    branchId,
    startYmd,
    durationMinutes,
    viewerTimezone,
    participantUserIds.join(","),
    resourceIds.join(","),
    excludeEventId,
  ])

  return (
    <div className="space-y-3 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/40 p-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-bold text-[var(--brand)]">
          <Sparkles className="h-3.5 w-3.5" />
          Müsaitlik (Zamanlama) Asistanı — {startYmd}
        </span>
        {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--brand)]" />}
      </div>

      {/* Gün İçi Doluluk Çubukları (08:00 - 20:00) */}
      {busyRows.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
          <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
            <span>08:00</span>
            <span>11:00</span>
            <span>14:00</span>
            <span>17:00</span>
            <span>20:00</span>
          </div>
          {busyRows.map((row) => (
            <div key={`${row.kind}-${row.id}`} className="space-y-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate font-semibold text-[var(--text)]">
                  {row.name}
                  <span className="ml-1 text-[10px] font-normal text-[var(--text-muted)]">
                    ({row.kind === "resource" ? "Kaynak" : row.timezone})
                  </span>
                </span>
              </div>
              <div className="relative h-3.5 w-full overflow-hidden rounded bg-[var(--ok-soft)]">
                {row.segments.map((seg, i) => {
                  const s = Math.max(BAR_START_MIN, Math.min(BAR_END_MIN, seg.startMinute))
                  const e = Math.max(BAR_START_MIN, Math.min(BAR_END_MIN, seg.endMinute))
                  if (e <= s) return null
                  const leftPct = ((s - BAR_START_MIN) / BAR_SPAN) * 100
                  const widthPct = ((e - s) / BAR_SPAN) * 100
                  const bgClass =
                    seg.kind === "busy"
                      ? "bg-[var(--bad-fill)]"
                      : seg.kind === "holiday" || seg.kind === "leave"
                        ? "bg-[var(--warn-fill)]"
                        : "bg-[var(--line)]"
                  return (
                    <div
                      key={i}
                      title={seg.label}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={`absolute inset-y-0 ${bgClass}`}
                    />
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* En Uygun Ortak Boş Saat Önerileri */}
      <div className="space-y-1.5">
        <div className="font-semibold text-[var(--text)]">Önerilen Ortak Müsait Zamanlar</div>
        {slots.length > 0 ? (
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {slots.slice(0, 6).map((slot, idx) => (
              <button
                key={slot.startDate + idx}
                type="button"
                onClick={() => onApplySlot(slot.startDate, slot.endDate)}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-left transition-colors hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1 font-semibold text-[var(--text)]">
                    <Clock className="h-3 w-3 text-[var(--brand)]" />
                    {slot.ymd} · {slot.startHm}–{slot.endHm}
                  </div>
                  <div className="truncate text-[10px] text-[var(--text-muted)]">{slot.rankLabel}</div>
                </div>
                <CalendarCheck className="h-4 w-4 shrink-0 text-[var(--ok)]" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-[var(--text-muted)]">
            {loading ? "Uygun saatler taranıyor..." : "Seçili aralıkta ortak boş zaman bulunamadı."}
          </p>
        )}
      </div>
    </div>
  )
}
