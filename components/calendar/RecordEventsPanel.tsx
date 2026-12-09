"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Calendar, Clock, ExternalLink, Loader2, MapPin, Plus, X } from "lucide-react"
import { toast } from "sonner"
import type { CalendarEventOccurrence } from "@/lib/calendar/pure/types"
import { formatTimeRangeInTimezone, getYmdInTimezone } from "@/lib/calendar/pure/timezone"
import { getDotStyle } from "./CalendarIcon"

export interface RecordEventsPanelProps {
  recordType: string
  recordId?: string | null
  recordTitle?: string
  compact?: boolean
}

/**
 * Kayıt Bazlı Takvim Etkinlikleri Paneli (Yeniden Kullanılabilir Bileşen — Parça 2 F)
 * Müşteri, Teklif/Hesaplama, Sipariş, Fatura/Finans, Görev, Sevkiyat, Tedarikçi,
 * Araç sayfalarına tek satırla eklenir.
 */
export function RecordEventsPanel({
  recordType,
  recordId,
  recordTitle,
  compact = false,
}: RecordEventsPanelProps) {
  const [events, setEvents] = useState<CalendarEventOccurrence[]>([])
  const [loading, setLoading] = useState(true)
  const [quickOpen, setQuickOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [dateYmd, setDateYmd] = useState(() => new Date().toISOString().slice(0, 10))
  const [startHm, setStartHm] = useState("10:00")
  const [endHm, setEndHm] = useState("11:00")
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        branchId: "local-debug-branch",
        from: "2026-09-01",
        to: "2027-06-30",
        relatedType: recordType,
        includeLegacy: "0",
        limit: "12",
      })
      if (recordId) qs.set("relatedId", recordId)
      const res = await fetch(`/api/calendar/events?${qs.toString()}`)
      if (res.ok) {
        const list = await res.json()
        setEvents(Array.isArray(list) ? list : [])
      }
    } finally {
      setLoading(false)
    }
  }, [recordType, recordId])

  useEffect(() => {
    load()
  }, [load])

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    setSaving(true)
    try {
      const startIso = new Date(`${dateYmd}T${startHm}:00`).toISOString()
      const endIso = new Date(`${dateYmd}T${endHm}:00`).toISOString()
      const res = await fetch("/api/calendar/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          startDate: startIso,
          endDate: endIso,
          relatedType: recordType,
          relatedId: recordId || null,
          customerName: recordType === "customer" ? recordTitle || null : null,
        }),
      })
      if (!res.ok) {
        toast.error((await res.json().catch(() => ({}))).error || "Etkinlik eklenemedi.")
        return
      }
      toast.success("Kayıtla ilişkili takvim etkinliği oluşturuldu.")
      setTitle("")
      setQuickOpen(false)
      load()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className={`rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)] ${
        compact ? "p-3" : "p-4"
      }`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Calendar className="h-4 w-4 text-[var(--brand)]" />
          <h3 className="text-xs font-bold text-[var(--text)]">
            Bağlı Takvim Etkinlikleri ({events.length})
          </h3>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTitle(recordTitle ? `${recordTitle} — Görüşme` : "")
              setQuickOpen((v) => !v)
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)] hover:opacity-90"
          >
            {quickOpen ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
            {quickOpen ? "Kapat" : "Etkinlik Planla"}
          </button>
          <Link
            href="/dashboard/takvim"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
          >
            Takvim <ExternalLink className="h-3 w-3" />
          </Link>
        </div>
      </div>

      {quickOpen && (
        <form
          onSubmit={handleQuickCreate}
          className="mb-3 grid grid-cols-1 gap-2 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/40 p-2.5 text-xs sm:grid-cols-4"
        >
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Etkinlik başlığı..."
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 sm:col-span-2"
          />
          <input
            type="date"
            value={dateYmd}
            onChange={(e) => setDateYmd(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
          />
          <div className="flex gap-1">
            <input
              type="time"
              value={startHm}
              onChange={(e) => setStartHm(e.target.value)}
              className="w-1/2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-1.5 py-1.5"
            />
            <input
              type="time"
              value={endHm}
              onChange={(e) => setEndHm(e.target.value)}
              className="w-1/2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-1.5 py-1.5"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white sm:col-span-4"
          >
            {saving && <Loader2 className="h-3 w-3 animate-spin" />}
            Takvime Kaydet
          </button>
        </form>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          Yükleniyor...
        </div>
      ) : events.length === 0 ? (
        <p className="py-2 text-xs text-[var(--text-muted)]">
          Bu kayıt türü için henüz planlanmış takvim etkinliği yok.
        </p>
      ) : (
        <div className="space-y-1.5">
          {events.slice(0, compact ? 4 : 6).map((ev) => (
            <Link
              key={ev.id}
              href={`/dashboard/takvim?eventId=${encodeURIComponent(ev.masterEventId || ev.id)}`}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2 text-xs transition-colors hover:border-[var(--brand-line)] hover:bg-[var(--brand-soft)]/30"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={getDotStyle(ev.colorKey)} />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[var(--text)]">{ev.title}</div>
                  <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-0.5">
                      <Clock className="h-2.5 w-2.5" />
                      {ev.allDayStartDate || getYmdInTimezone(ev.date, "Europe/Istanbul")} ·{" "}
                      {formatTimeRangeInTimezone(ev.date, ev.endDate, "Europe/Istanbul", ev.allDay)}
                    </span>
                    {ev.location && (
                      <span className="inline-flex items-center gap-0.5 truncate">
                        <MapPin className="h-2.5 w-2.5" />
                        {ev.location}
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {ev.isAutoSynced && (
                <span className="shrink-0 rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[10px] text-[var(--text-2)]">
                  Otomatik
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
