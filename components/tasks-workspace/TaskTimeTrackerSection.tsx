"use client"

/**
 * Görev Kartı İçi Zaman Takibi Bileşeni
 *
 * - Başlat / Duraklat / Devam Et / Durdur (kullanıcı başına aynı anda tek aktif zamanlayıcı)
 * - 409 ACTIVE_TIMER_EXISTS çakışmasında tek tıkla "Öncekini Durdurup Başlat" seçeneği
 * - Elle süre girişi + faturalanabilir işareti
 * - Tahmini süre vs Gerçek süre ilerleme ve sapma karşılaştırması
 * - Kayıt geçmişi listesi (yetkiye göre düzenleme ve silme)
 */

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import type { TaskTimeEntryDTO } from "@/lib/notes-tasks/types"
import { PauseIcon, PlayIcon, Plus, StopIcon, TimerIcon, Trash2 } from "./TaskIcons"

interface TaskTimeTrackerSectionProps {
  todoId: string
  estimatedMinutes: number | null
  readOnly?: boolean
  onTimerChanged?: () => void
}

function formatHms(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`
}

function formatMinutesLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes))
  const h = Math.floor(m / 60)
  const rem = m % 60
  if (h === 0) return `${rem} dk`
  if (rem === 0) return `${h} sa`
  return `${h} sa ${rem} dk`
}

export function TaskTimeTrackerSection({
  todoId,
  estimatedMinutes,
  readOnly = false,
  onTimerChanged,
}: TaskTimeTrackerSectionProps) {
  const [entries, setEntries] = useState<TaskTimeEntryDTO[]>([])
  const [totalMinutes, setTotalMinutes] = useState(0)
  const [activeTimer, setActiveTimer] = useState<TaskTimeEntryDTO | null>(null)
  const [tickSec, setTickSec] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  // Çakışan başka görev zamanlayıcısı uyarısı
  const [conflictActive, setConflictActive] = useState<{
    activeTodoTitle: string
  } | null>(null)

  // Elle giriş formu
  const [manualOpen, setManualOpen] = useState(false)
  const [manualHours, setManualHours] = useState("1")
  const [manualMins, setManualMins] = useState("0")
  const [manualDate, setManualDate] = useState("2026-12-08")
  const [manualNote, setManualNote] = useState("")
  const [manualBillable, setManualBillable] = useState(true)

  // Düzenleme satırı
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editMinutes, setEditMinutes] = useState("")
  const [editNote, setEditNote] = useState("")

  const loadEntries = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/todos/time-entries?todoId=${encodeURIComponent(todoId)}`)
      if (res.ok) {
        const json = await res.json()
        setEntries(Array.isArray(json?.entries) ? json.entries : [])
        setTotalMinutes(Number(json?.totalMinutes ?? 0))
        setActiveTimer(json?.activeTimer ?? null)
        setTickSec(Number(json?.activeTimer?.liveSeconds ?? 0))
      }
    } finally {
      setLoading(false)
    }
  }, [todoId])

  useEffect(() => {
    loadEntries()
  }, [loadEntries])

  // Çalışan zamanlayıcı saniye sayacı
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== "running") return
    const timer = setInterval(() => {
      setTickSec((s) => s + 1)
    }, 1000)
    return () => clearInterval(timer)
  }, [activeTimer])

  const isActiveOnThisTodo = activeTimer && activeTimer.todoId === todoId

  const handleStart = async (autoStopPrevious = false) => {
    setBusy(true)
    setConflictActive(null)
    try {
      const res = await fetch("/api/todos/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start", todoId, autoStopPrevious }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 409 && json?.code === "ACTIVE_TIMER_EXISTS") {
        setConflictActive({
          activeTodoTitle: json?.details?.activeTodoTitle || "diğer görev",
        })
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Zamanlayıcı başlatılamadı.")
        return
      }
      toast.success(autoStopPrevious ? "Önceki zamanlayıcı durduruldu, yenisi başlatıldı." : "Zamanlayıcı başlatıldı.")
      await loadEntries()
      onTimerChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const handleTimerControl = async (action: "pause" | "resume" | "stop") => {
    if (!activeTimer) return
    setBusy(true)
    try {
      const res = await fetch(`/api/todos/time-entries/${encodeURIComponent(activeTimer.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "İşlem başarısız.")
        return
      }
      toast.success(
        action === "pause"
          ? "Zamanlayıcı duraklatıldı."
          : action === "resume"
            ? "Zamanlayıcı devam ediyor."
            : "Süre kaydedildi ve zamanlayıcı durduruldu."
      )
      await loadEntries()
      onTimerChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const mins = Math.max(0, Number(manualHours || 0)) * 60 + Math.max(0, Number(manualMins || 0))
    if (mins < 1) {
      toast.error("En az 1 dakika süre giriniz.")
      return
    }
    setBusy(true)
    try {
      const res = await fetch("/api/todos/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual",
          todoId,
          durationMinutes: mins,
          startedAt: `${manualDate}T09:00:00.000Z`,
          note: manualNote.trim() || null,
          isBillable: manualBillable,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Süre kaydı eklenemedi.")
        return
      }
      toast.success(`${formatMinutesLabel(mins)} manuel süre eklendi.`)
      setManualNote("")
      setManualOpen(false)
      await loadEntries()
      onTimerChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const handleSaveEdit = async (id: string) => {
    setBusy(true)
    try {
      const res = await fetch(`/api/todos/time-entries/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "edit",
          durationMinutes: Number(editMinutes),
          note: editNote,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Güncellenemedi.")
        return
      }
      toast.success("Zaman kaydı güncellendi.")
      setEditingId(null)
      await loadEntries()
      onTimerChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async (id: string) => {
    setBusy(true)
    try {
      const res = await fetch(`/api/todos/time-entries/${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        toast.error(json?.error || "Silinemedi.")
        return
      }
      toast.success("Zaman kaydı silindi.")
      await loadEntries()
      onTimerChanged?.()
    } finally {
      setBusy(false)
    }
  }

  const est = estimatedMinutes ?? 0
  const pct = est > 0 ? Math.min(150, Math.round((totalMinutes / est) * 100)) : 0
  const variance = est > 0 ? totalMinutes - est : null

  return (
    <div className="space-y-4">
      {/* Zamanlayıcı Kontrol Kartı */}
      <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TimerIcon className="h-4 w-4 text-[var(--brand)]" />
            <span className="text-xs font-bold text-[var(--text)]">Canlı Zamanlayıcı</span>
            {isActiveOnThisTodo && (
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-xs font-bold ${
                  activeTimer.status === "running"
                    ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                    : "bg-[var(--warn-soft)] text-[var(--warn)]"
                }`}
              >
                {formatHms(tickSec)}
              </span>
            )}
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-1.5">
              {!isActiveOnThisTodo ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleStart(false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                >
                  <PlayIcon className="h-3.5 w-3.5" /> Başlat
                </button>
              ) : (
                <>
                  {activeTimer.status === "running" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTimerControl("pause")}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--warn)]"
                    >
                      <PauseIcon className="h-3.5 w-3.5" /> Duraklat
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleTimerControl("resume")}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-2.5 py-1.5 text-xs font-semibold text-white"
                    >
                      <PlayIcon className="h-3.5 w-3.5" /> Devam Et
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleTimerControl("stop")}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--bad)]"
                  >
                    <StopIcon className="h-3.5 w-3.5" /> Durdur & Kaydet
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setManualOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-2)] hover:text-[var(--brand)]"
              >
                <Plus className="h-3.5 w-3.5" /> Elle Süre Gir
              </button>
            </div>
          )}
        </div>

        {/* Tek aktif zamanlayıcı çakışma uyarısı */}
        {conflictActive && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-3 py-2 text-xs text-[var(--warn)]">
            <span>
              Şu an <strong>&ldquo;{conflictActive.activeTodoTitle}&rdquo;</strong> görevinde aktif zamanlayıcınız çalışıyor.
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleStart(true)}
              className="rounded-md bg-[var(--warn)] px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Öncekini Durdurup Başlat
            </button>
          </div>
        )}

        {/* Tahmini vs Gerçek Süre Karşılaştırması */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[var(--text-muted)]">
              Gerçekleşen: <strong className="text-[var(--text)]">{formatMinutesLabel(totalMinutes)}</strong>
            </span>
            <span className="text-[var(--text-muted)]">
              Tahmini: <strong className="text-[var(--text)]">{est > 0 ? formatMinutesLabel(est) : "Belirtilmedi"}</strong>
              {variance !== null && (
                <span className={`ml-1.5 font-semibold ${variance > 0 ? "text-[var(--bad)]" : "text-[var(--ok)]"}`}>
                  ({variance > 0 ? `+${formatMinutesLabel(variance)} aşım` : `${formatMinutesLabel(Math.abs(variance))} kalan`})
                </span>
              )}
            </span>
          </div>
          {est > 0 && (
            <div className="h-2 overflow-hidden rounded-full bg-[var(--muted-bg)]">
              <div
                className={`h-full rounded-full transition-all ${
                  pct > 100 ? "bg-[var(--bad)]" : pct >= 80 ? "bg-[var(--warn)]" : "bg-[var(--ok)]"
                }`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
          )}
        </div>

        {/* Elle Süre Giriş Formu */}
        {manualOpen && !readOnly && (
          <form onSubmit={handleManualSubmit} className="grid grid-cols-2 gap-2 border-t border-[var(--line-soft)] pt-3 text-xs sm:grid-cols-4">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Saat</span>
              <input
                type="number"
                min={0}
                max={24}
                value={manualHours}
                onChange={(e) => setManualHours(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-[var(--text)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--text-muted)]">Dakika</span>
              <input
                type="number"
                min={0}
                max={59}
                value={manualMins}
                onChange={(e) => setManualMins(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-[var(--text)]"
              />
            </label>
            <label className="space-y-1 col-span-2">
              <span className="text-[11px] text-[var(--text-muted)]">Tarih</span>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-[var(--text)]"
              />
            </label>
            <label className="space-y-1 col-span-2 sm:col-span-3">
              <span className="text-[11px] text-[var(--text-muted)]">Açıklama</span>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Yapılan çalışma özeti…"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[var(--text)]"
              />
            </label>
            <div className="flex flex-col justify-end gap-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-2)]">
                <input
                  type="checkbox"
                  checked={manualBillable}
                  onChange={(e) => setManualBillable(e.target.checked)}
                />
                Faturalanabilir
              </label>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
              >
                Kaydet
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Zaman Kayıtları Geçmişi */}
      <div className="space-y-2">
        <div className="text-xs font-semibold text-[var(--text)]">
          Zaman Kayıtları ({entries.length})
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-[var(--text-muted)]">Yükleniyor…</div>
        ) : entries.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--line)] py-6 text-center text-xs text-[var(--text-muted)]">
            Bu görev için henüz zaman kaydı bulunmuyor.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line-soft)] rounded-lg border border-[var(--line)] bg-[var(--bg)]">
            {entries.map((entry) => (
              <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                {editingId === entry.id ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={1440}
                      value={editMinutes}
                      onChange={(e) => setEditMinutes(e.target.value)}
                      className="w-20 rounded border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs"
                    />
                    <span className="text-[11px] text-[var(--text-muted)]">dk</span>
                    <input
                      type="text"
                      value={editNote}
                      onChange={(e) => setEditNote(e.target.value)}
                      className="min-w-40 flex-1 rounded border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(entry.id)}
                      className="rounded bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-white"
                    >
                      Kaydet
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="text-[11px] text-[var(--text-muted)]"
                    >
                      İptal
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text)]">
                          {entry.status === "stopped"
                            ? formatMinutesLabel(entry.durationMinutes)
                            : `${formatHms(entry.liveSeconds)} (${entry.status === "running" ? "Çalışıyor" : "Duraklatıldı"})`}
                        </span>
                        <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                          {entry.entryType === "manual" ? "Manuel" : "Zamanlayıcı"}
                        </span>
                        {entry.isBillable && (
                          <span className="rounded bg-[var(--ok-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ok)]">
                            Faturalanabilir
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {entry.user?.fullName || "Kullanıcı"} · {entry.startedAt.slice(0, 10)}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {entry.canEdit && entry.status === "stopped" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(entry.id)
                            setEditMinutes(String(entry.durationMinutes))
                            setEditNote(entry.note || "")
                          }}
                          className="rounded border border-[var(--line)] px-2 py-1 text-[11px] text-[var(--text-2)] hover:text-[var(--brand)]"
                        >
                          Düzenle
                        </button>
                      )}
                      {entry.canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(entry.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--bad)]"
                          title="Kaydı Sil"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
