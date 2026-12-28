"use client"

/**
 * Günlük / Haftalık Zaman Çizelgesi (Timesheet) Ekranı
 *
 * - Günlük veya Haftalık görünüm + tarih gezinme
 * - Yönetici/atama yetkisi olanlar için ekip üyesi seçimi
 * - Görev bazlı Tahmini vs Gerçekleşen süre sapma tablosu
 * - Mevcut Excel (.xlsx) ve PDF (.pdf) dışa aktarma uçlarına tek tık indirme
 */

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import type {
  ExtendedTodoDTO,
  MentionCandidateDTO,
  TimesheetSummaryDTO,
} from "@/lib/notes-tasks/types"
import {
  ChevronLeft,
  ChevronRight,
  DownloadIcon,
  Plus,
  TimerIcon,
} from "./TaskIcons"

interface TaskTimesheetViewProps {
  todos: ExtendedTodoDTO[]
  candidates: MentionCandidateDTO[]
  canViewOthers: boolean
  onOpenTask: (todoId: string) => void
  onChanged?: () => void
}

function formatHours(minutes: number): string {
  return `${(minutes / 60).toFixed(1)} sa`
}

function shiftDate(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00.000Z`)
  d.setUTCDate(d.getUTCDate() + deltaDays)
  return d.toISOString().slice(0, 10)
}

export function TaskTimesheetView({
  todos,
  candidates,
  canViewOthers,
  onOpenTask,
  onChanged,
}: TaskTimesheetViewProps) {
  const [period, setPeriod] = useState<"daily" | "weekly">("weekly")
  const [anchorDate, setAnchorDate] = useState("2026-12-08")
  const [selectedUserId, setSelectedUserId] = useState("")
  const [sheet, setSheet] = useState<TimesheetSummaryDTO | null>(null)
  const [loading, setLoading] = useState(true)

  // Hızlı manuel kayıt
  const [quickTodoId, setQuickTodoId] = useState("")
  const [quickMinutes, setQuickMinutes] = useState("60")
  const [quickDate, setQuickDate] = useState("2026-12-08")
  const [quickNote, setQuickNote] = useState("")
  const [savingQuick, setSavingQuick] = useState(false)

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const loadTimesheet = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({
        mode: "timesheet",
        period,
        anchorDate,
      })
      if (selectedUserId) qs.set("userId", selectedUserId)
      const res = await fetch(`/api/todos/time-entries?${qs.toString()}`)
      if (res.ok) {
        setSheet(await res.json())
      } else {
        toast.error("Zaman çizelgesi yüklenemedi.")
      }
    } finally {
      setLoading(false)
    }
  }, [period, anchorDate, selectedUserId])

  useEffect(() => {
    loadTimesheet()
  }, [loadTimesheet])

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTodoId) {
      toast.error("Lütfen bir görev seçin.")
      return
    }
    setSavingQuick(true)
    try {
      const res = await fetch("/api/todos/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "manual",
          todoId: quickTodoId,
          durationMinutes: Number(quickMinutes),
          startedAt: `${quickDate}T09:00:00.000Z`,
          note: quickNote.trim() || null,
          isBillable: true,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Süre kaydı eklenemedi.")
        return
      }
      toast.success("Süre kaydı eklendi.")
      setQuickNote("")
      await loadTimesheet()
      onChanged?.()
    } finally {
      setSavingQuick(false)
    }
  }

  const exportBaseUrl = `/api/todos/time-entries?mode=timesheet&period=${period}&anchorDate=${encodeURIComponent(
    anchorDate
  )}${selectedUserId ? `&userId=${encodeURIComponent(selectedUserId)}` : ""}`

  return (
    <div className="space-y-4">
      {/* Üst Filtre & Dışa Aktarma Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--page)] p-0.5">
            {(
              [
                { k: "daily", label: "Günlük" },
                { k: "weekly", label: "Haftalık" },
              ] as const
            ).map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => setPeriod(p.k)}
                className={`rounded-md px-3 py-1 font-semibold ${
                  period === p.k ? "bg-[var(--brand)] text-white" : "text-[var(--text-2)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftDate(d, period === "weekly" ? -7 : -1))}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] p-1.5 hover:bg-[var(--muted-bg)]"
              aria-label="Önceki dönem"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <input
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            />
            <button
              type="button"
              onClick={() => setAnchorDate((d) => shiftDate(d, period === "weekly" ? 7 : 1))}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] p-1.5 hover:bg-[var(--muted-bg)]"
              aria-label="Sonraki dönem"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {canViewOthers && (
            <select
              value={selectedUserId}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">Kendi Çizelgem</option>
              {userCandidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <a
            href={`${exportBaseUrl}&format=xlsx`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
          >
            <DownloadIcon className="h-3.5 w-3.5" /> Excel (.xlsx)
          </a>
          <a
            href={`${exportBaseUrl}&format=pdf`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <DownloadIcon className="h-3.5 w-3.5" /> PDF (.pdf)
          </a>
        </div>
      </div>

      {/* Özet Kartlar */}
      {sheet && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Dönem ({sheet.userName})</div>
            <div className="text-sm font-bold text-[var(--text)]">
              {sheet.dateFrom} → {sheet.dateTo}
            </div>
          </div>
          <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Toplam Süre</div>
            <div className="text-lg font-bold text-[var(--brand)]">{formatHours(sheet.totalMinutes)}</div>
          </div>
          <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Faturalanabilir</div>
            <div className="text-lg font-bold text-[var(--ok)]">{formatHours(sheet.billableMinutes)}</div>
          </div>
          <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">Zaman Kaydı</div>
            <div className="text-lg font-bold text-[var(--text)]">{sheet.entryCount} kayıt</div>
          </div>
        </div>
      )}

      {/* Hızlı Süre Giriş Çubuğu */}
      <form
        onSubmit={handleQuickAdd}
        className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3 text-xs"
      >
        <TimerIcon className="h-4 w-4 text-[var(--brand)]" />
        <select
          value={quickTodoId}
          onChange={(e) => setQuickTodoId(e.target.value)}
          className="min-w-56 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
        >
          <option value="">Hızlı süre eklemek için görev seçin…</option>
          {todos.slice(0, 80).map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <input
          type="date"
          value={quickDate}
          onChange={(e) => setQuickDate(e.target.value)}
          className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-[var(--text)]"
        />
        <input
          type="number"
          min={1}
          max={1440}
          value={quickMinutes}
          onChange={(e) => setQuickMinutes(e.target.value)}
          className="w-20 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-[var(--text)]"
          placeholder="dk"
        />
        <input
          type="text"
          value={quickNote}
          onChange={(e) => setQuickNote(e.target.value)}
          placeholder="Çalışma notu (opsiyonel)"
          className="min-w-44 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
        />
        <button
          type="submit"
          disabled={savingQuick}
          className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)]"
        >
          <Plus className="h-3.5 w-3.5" /> Ekle
        </button>
      </form>

      {loading ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-12 text-center text-xs text-[var(--text-muted)]">
          Zaman çizelgesi yükleniyor…
        </div>
      ) : !sheet ? null : (
        <div className="grid gap-4 lg:grid-cols-5">
          {/* Gün Bazlı Çizelge */}
          <div className="lg:col-span-3 space-y-2.5">
            {sheet.days.map((day) => (
              <div
                key={day.date}
                className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-2 text-xs">
                  <span className="font-bold text-[var(--text)]">{day.dayLabel}</span>
                  <span className="font-semibold text-[var(--brand)]">
                    {formatHours(day.totalMinutes)} ({day.totalMinutes} dk)
                  </span>
                </div>
                {day.entries.length === 0 ? (
                  <div className="px-4 py-3 text-[11px] text-[var(--text-muted)]">Kayıt yok.</div>
                ) : (
                  <div className="divide-y divide-[var(--line-soft)]">
                    {day.entries.map((entry) => (
                      <div key={entry.id} className="flex items-center justify-between gap-2 px-4 py-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onOpenTask(entry.todoId)}
                            className="truncate font-medium text-[var(--text)] hover:text-[var(--brand)] hover:underline"
                          >
                            {entry.todoTitle || entry.todoId}
                          </button>
                          {entry.note && (
                            <div className="truncate text-[11px] text-[var(--text-muted)]">{entry.note}</div>
                          )}
                        </div>
                        <span className="shrink-0 font-semibold text-[var(--text-2)]">
                          {entry.durationMinutes} dk
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Görev Bazlı Tahmini vs Gerçekleşen Karşılaştırma */}
          <div className="lg:col-span-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-3 h-fit">
            <h3 className="text-xs font-bold text-[var(--text)]">Görev Bazlı Tahmini / Gerçek Süre</h3>
            {sheet.byTask.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Bu dönemde kayıtlı çalışma bulunamadı.</p>
            ) : (
              <div className="space-y-2.5">
                {sheet.byTask.map((row) => (
                  <div key={row.todoId} className="rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 text-xs space-y-1">
                    <button
                      type="button"
                      onClick={() => onOpenTask(row.todoId)}
                      className="block w-full truncate text-left font-semibold text-[var(--text)] hover:text-[var(--brand)]"
                    >
                      {row.todoTitle}
                    </button>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>Gerçek: {formatHours(row.loggedMinutes)}</span>
                      <span>
                        Tahmini: {row.estimatedMinutes ? formatHours(row.estimatedMinutes) : "—"}
                      </span>
                    </div>
                    {row.varianceMinutes !== null && (
                      <div
                        className={`text-[11px] font-semibold ${
                          row.varianceMinutes > 0 ? "text-[var(--bad)]" : "text-[var(--ok)]"
                        }`}
                      >
                        {row.varianceMinutes > 0
                          ? `+${row.varianceMinutes} dk tahmini aştı`
                          : `${Math.abs(row.varianceMinutes)} dk bütçe içinde`}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
