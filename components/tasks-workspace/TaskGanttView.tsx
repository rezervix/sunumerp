"use client"

/**
 * Gantt / Zaman Çizelgesi Görünümü (Kütüphanesiz Saf SVG/CSS + Pointer & Klavye Erişimi)
 *
 * Özellikler:
 * - Yatay görev çubukları + ilerleme yüzdesi dolgusu
 * - SVG bağımlılık okları (FS/SS/FF/SF) + kritik yol vurgusu
 * - Bugün çizgisi (Aralık 2026 / canlı gün)
 * - Gün / Hafta / Ay yakınlaştırma
 * - Gruplama: Yok / Sorumlu / Etiket / Bağlı Kayıt
 * - Sürükleyerek tarih kaydırma & sağ/sol kenardan çekerek süre değiştirme
 * - Bağımlılık kısıt kontrolü (ihlalde uyarı / yönetici zorunlu onay)
 * - Tam klavye erişimi: Ok tuşları ±1 gün kaydırır, Shift+Ok süre değiştirir, Enter detayı açar
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import {
  MS_PER_DAY,
  addDaysMs,
  computeGanttModel,
  formatIsoDateDay,
  startOfDayUtc,
  validateGanttDateChange,
  type GanttBarModel,
  type GanttConstraintViolation,
  type GanttGroupBy,
  type GanttZoomLevel,
} from "@/lib/notes-tasks/ganttHelper"
import type { ExtendedTodoDTO, TaskDependencyType } from "@/lib/notes-tasks/types"
import { AlertTriangle, ChevronLeft, ChevronRight, GitBranchIcon, X } from "./TaskIcons"
import { getPriorityBadgeClass } from "./taskUiHelpers"

interface GanttDepRow {
  id: string
  predecessorTaskId: string
  successorTaskId: string
  dependencyType: TaskDependencyType
  lagMinutes: number
}

interface TaskGanttViewProps {
  todos: ExtendedTodoDTO[]
  isManager: boolean
  onSelectTask: (todo: ExtendedTodoDTO) => void
  onDatesUpdated: () => void
}

const ROW_HEIGHT = 40
const GROUP_HEADER_HEIGHT = 30
const LEFT_COL_WIDTH = 280
const DAY_PX_BY_ZOOM: Record<GanttZoomLevel, number> = {
  day: 36,
  week: 20,
  month: 10,
}

const MONTH_NAMES_TR = [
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
]

type DragMode = "move" | "resize-start" | "resize-end"

interface ActiveDrag {
  todoId: string
  mode: DragMode
  originClientX: number
  initialStartMs: number
  initialEndMs: number
  deltaDays: number
}

interface PendingOverride {
  todoId: string
  todoTitle: string
  startDate: string
  dueDate: string
  violations: GanttConstraintViolation[]
}

export function TaskGanttView({
  todos,
  isManager,
  onSelectTask,
  onDatesUpdated,
}: TaskGanttViewProps) {
  const [zoom, setZoom] = useState<GanttZoomLevel>("day")
  const [groupBy, setGroupBy] = useState<GanttGroupBy>("none")
  const [highlightCritical, setHighlightCritical] = useState(true)
  const [onlyWithDeps, setOnlyWithDeps] = useState(false)
  const [dependencies, setDependencies] = useState<GanttDepRow[]>([])
  const [loadingDeps, setLoadingDeps] = useState(true)
  const [drag, setDrag] = useState<ActiveDrag | null>(null)
  const [pendingOverride, setPendingOverride] = useState<PendingOverride | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)

  const fetchGanttDeps = useCallback(async () => {
    setLoadingDeps(true)
    try {
      const res = await fetch("/api/todos/gantt")
      if (res.ok) {
        const json = await res.json()
        setDependencies(Array.isArray(json?.dependencies) ? json.dependencies : [])
      }
    } catch {
      // ignore
    } finally {
      setLoadingDeps(false)
    }
  }, [])

  useEffect(() => {
    fetchGanttDeps()
  }, [fetchGanttDeps, todos.length])

  const depTaskIds = useMemo(() => {
    const s = new Set<string>()
    for (const d of dependencies) {
      s.add(d.predecessorTaskId)
      s.add(d.successorTaskId)
    }
    return s
  }, [dependencies])

  const visibleTodos = useMemo(() => {
    const base = onlyWithDeps ? todos.filter((t) => depTaskIds.has(t.id)) : todos
    return [...base].sort((a, b) => {
      const sa = new Date(a.startDate || a.dueDate || a.createdAt).getTime()
      const sb = new Date(b.startDate || b.dueDate || b.createdAt).getTime()
      return sa - sb
    })
  }, [todos, onlyWithDeps, depTaskIds])

  const todayMs = useMemo(() => startOfDayUtc("2026-12-08"), [])

  const cpm = useMemo(
    () => computeGanttModel(visibleTodos, dependencies, "2026-12-08"),
    [visibleTodos, dependencies]
  )

  const dayPx = DAY_PX_BY_ZOOM[zoom]
  const totalDays = Math.max(14, Math.ceil((cpm.rangeEndMs - cpm.rangeStartMs) / MS_PER_DAY) + 1)
  const timelineWidth = totalDays * dayPx

  const todosById = useMemo(
    () => new Map(visibleTodos.map((t) => [t.id, t])),
    [visibleTodos]
  )

  // Gruplama satır listesi oluştur
  type GanttRow =
    | { kind: "group"; key: string; label: string; count: number; y: number }
    | { kind: "task"; bar: GanttBarModel; y: number }

  const rows: GanttRow[] = useMemo(() => {
    if (groupBy === "none") {
      return cpm.bars.map((bar, idx) => ({
        kind: "task",
        bar,
        y: idx * ROW_HEIGHT,
      }))
    }

    const groups = new Map<string, { label: string; bars: GanttBarModel[] }>()
    for (const bar of cpm.bars) {
      let key = "unassigned"
      let label = "Atanmamış / Genel"
      if (groupBy === "assignee") {
        key = bar.todo.assigneeId || "unassigned"
        label = bar.todo.assignee?.fullName || "Sorumlu Atanmamış"
      } else if (groupBy === "tag") {
        const firstTag = bar.todo.tags?.[0]
        key = firstTag?.id || "no-tag"
        label = firstTag ? `#${firstTag.name}` : "Etiketsiz"
      } else if (groupBy === "record") {
        key = bar.todo.linkedRecord ? `${bar.todo.recordType}:${bar.todo.recordId}` : "no-record"
        label = bar.todo.linkedRecord
          ? `${bar.todo.linkedRecord.code || ""} ${bar.todo.linkedRecord.title}`.trim()
          : "Bağlı Kayıt Yok"
      }
      const bucket = groups.get(key) ?? { label, bars: [] }
      bucket.bars.push(bar)
      groups.set(key, bucket)
    }

    const out: GanttRow[] = []
    let cursorY = 0
    for (const [key, g] of groups.entries()) {
      out.push({ kind: "group", key, label: g.label, count: g.bars.length, y: cursorY })
      cursorY += GROUP_HEADER_HEIGHT
      for (const bar of g.bars) {
        out.push({ kind: "task", bar, y: cursorY })
        cursorY += ROW_HEIGHT
      }
    }
    return out
  }, [cpm.bars, groupBy])

  const totalHeight = useMemo(() => {
    if (rows.length === 0) return ROW_HEIGHT * 4
    const last = rows[rows.length - 1]
    return last.y + (last.kind === "group" ? GROUP_HEADER_HEIGHT : ROW_HEIGHT) + 16
  }, [rows])

  const barCoordsById = useMemo(() => {
    const map = new Map<string, { x1: number; x2: number; centerY: number; bar: GanttBarModel }>()
    for (const row of rows) {
      if (row.kind !== "task") continue
      const { bar, y } = row
      let sMs = bar.startMs
      let eMs = bar.endMs
      if (drag && drag.todoId === bar.todo.id) {
        if (drag.mode === "move") {
          sMs = addDaysMs(drag.initialStartMs, drag.deltaDays)
          eMs = addDaysMs(drag.initialEndMs, drag.deltaDays)
        } else if (drag.mode === "resize-start") {
          sMs = Math.min(drag.initialEndMs, addDaysMs(drag.initialStartMs, drag.deltaDays))
        } else if (drag.mode === "resize-end") {
          eMs = Math.max(drag.initialStartMs, addDaysMs(drag.initialEndMs, drag.deltaDays))
        }
      }
      const x1 = ((sMs - cpm.rangeStartMs) / MS_PER_DAY) * dayPx
      const width = Math.max(dayPx, ((eMs - sMs) / MS_PER_DAY + 1) * dayPx)
      map.set(bar.todo.id, { x1, x2: x1 + width, centerY: y + ROW_HEIGHT / 2, bar })
    }
    return map
  }, [rows, drag, cpm.rangeStartMs, dayPx])

  const commitDateChange = useCallback(
    async (todoId: string, newStartMs: number, newEndMs: number, forceOverride = false) => {
      const todo = todosById.get(todoId)
      if (!todo) return

      const localViolations = validateGanttDateChange({
        todoId,
        newStartMs,
        newEndMs,
        todosById,
        dependencies,
      })

      const blocking = localViolations.filter((v) => v.severity === "block")
      if (blocking.length > 0 && !forceOverride) {
        setPendingOverride({
          todoId,
          todoTitle: todo.title,
          startDate: formatIsoDateDay(newStartMs),
          dueDate: formatIsoDateDay(newEndMs),
          violations: localViolations,
        })
        return
      }

      setSavingId(todoId)
      try {
        const res = await fetch("/api/todos/gantt", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            todoId,
            startDate: formatIsoDateDay(newStartMs),
            dueDate: formatIsoDateDay(newEndMs),
            forceOverride,
          }),
        })
        const json = await res.json().catch(() => ({}))
        if (res.status === 409 && json?.details?.violations) {
          setPendingOverride({
            todoId,
            todoTitle: todo.title,
            startDate: formatIsoDateDay(newStartMs),
            dueDate: formatIsoDateDay(newEndMs),
            violations: json.details.violations,
          })
          return
        }
        if (!res.ok) {
          toast.error(json?.error || "Tarih güncellenemedi.")
          return
        }
        if (Array.isArray(json?.warnings) && json.warnings.length > 0) {
          toast.warning(json.warnings[0].message)
        } else {
          toast.success(`"${todo.title}" tarihleri güncellendi.`)
        }
        onDatesUpdated()
      } catch {
        toast.error("Sunucu bağlantı hatası.")
      } finally {
        setSavingId(null)
      }
    },
    [todosById, dependencies, onDatesUpdated]
  )

  // Global pointer listeners during drag
  useEffect(() => {
    if (!drag) return
    const handleMove = (ev: PointerEvent) => {
      const dx = ev.clientX - drag.originClientX
      const deltaDays = Math.round(dx / dayPx)
      setDrag((prev) => (prev ? { ...prev, deltaDays } : null))
    }
    const handleUp = () => {
      if (drag.deltaDays !== 0) {
        let sMs = drag.initialStartMs
        let eMs = drag.initialEndMs
        if (drag.mode === "move") {
          sMs = addDaysMs(sMs, drag.deltaDays)
          eMs = addDaysMs(eMs, drag.deltaDays)
        } else if (drag.mode === "resize-start") {
          sMs = Math.min(eMs, addDaysMs(sMs, drag.deltaDays))
        } else {
          eMs = Math.max(sMs, addDaysMs(eMs, drag.deltaDays))
        }
        commitDateChange(drag.todoId, sMs, eMs)
      }
      setDrag(null)
    }
    window.addEventListener("pointermove", handleMove)
    window.addEventListener("pointerup", handleUp)
    return () => {
      window.removeEventListener("pointermove", handleMove)
      window.removeEventListener("pointerup", handleUp)
    }
  }, [drag, dayPx, commitDateChange])

  // Klavye ile tarih kaydırma / süre değiştirme
  const handleBarKeyDown = (e: React.KeyboardEvent, bar: GanttBarModel) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      onSelectTask(bar.todo)
      return
    }
    if (!bar.todo.canEdit) return
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault()
      const step = e.key === "ArrowRight" ? 1 : -1
      if (e.shiftKey) {
        const nextEnd = Math.max(bar.startMs, addDaysMs(bar.endMs, step))
        if (nextEnd !== bar.endMs) commitDateChange(bar.todo.id, bar.startMs, nextEnd)
      } else {
        commitDateChange(bar.todo.id, addDaysMs(bar.startMs, step), addDaysMs(bar.endMs, step))
      }
    }
  }

  // Zaman cetveli başlıkları
  const headerCells = useMemo(() => {
    const days: Array<{ ms: number; label: string; isWeekend: boolean; isMonthStart: boolean; monthLabel: string }> = []
    for (let i = 0; i < totalDays; i++) {
      const ms = addDaysMs(cpm.rangeStartMs, i)
      const d = new Date(ms)
      const dow = d.getUTCDay()
      days.push({
        ms,
        label: String(d.getUTCDate()),
        isWeekend: dow === 0 || dow === 6,
        isMonthStart: i === 0 || d.getUTCDate() === 1,
        monthLabel: `${MONTH_NAMES_TR[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
      })
    }
    return days
  }, [cpm.rangeStartMs, totalDays])

  const todayX = ((todayMs - cpm.rangeStartMs) / MS_PER_DAY) * dayPx + dayPx / 2

  const scrollToToday = () => {
    if (!scrollRef.current) return
    scrollRef.current.scrollTo({ left: Math.max(0, todayX - 240), behavior: "smooth" })
  }

  useEffect(() => {
    scrollToToday()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])

  return (
    <div className="space-y-3">
      {/* Gantt Üst Kontrol Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Yakınlaştırma */}
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--page)] p-0.5">
            {(
              [
                { k: "day", label: "Gün" },
                { k: "week", label: "Hafta" },
                { k: "month", label: "Ay" },
              ] as const
            ).map((z) => (
              <button
                key={z.k}
                type="button"
                onClick={() => setZoom(z.k)}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  zoom === z.k
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                }`}
              >
                {z.label}
              </button>
            ))}
          </div>

          {/* Gruplama */}
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as GanttGroupBy)}
            aria-label="Gantt gruplama"
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
          >
            <option value="none">Gruplama: Yok</option>
            <option value="assignee">Grupla: Sorumlu</option>
            <option value="tag">Grupla: Etiket</option>
            <option value="record">Grupla: Bağlı Kayıt</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 font-medium text-[var(--text-2)]">
            <input
              type="checkbox"
              checked={highlightCritical}
              onChange={(e) => setHighlightCritical(e.target.checked)}
              className="accent-[var(--bad)]"
            />
            Kritik Yol ({cpm.criticalTaskIds.size})
          </label>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 font-medium text-[var(--text-2)]">
            <input
              type="checkbox"
              checked={onlyWithDeps}
              onChange={(e) => setOnlyWithDeps(e.target.checked)}
              className="accent-[var(--brand)]"
            />
            Yalnızca Bağımlı Zincirler
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <button
            type="button"
            onClick={scrollToToday}
            className="rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
          >
            Bugüne Odaklan (08 Ara)
          </button>
          <span className="hidden sm:inline">
            İpucu: Çubuğu sürükleyin, kenardan uzatın veya odaklayıp ←/→ (Shift+←/→) kullanın.
          </span>
        </div>
      </div>

      {/* Gantt Gövdesi */}
      {visibleTodos.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-14 text-center text-xs text-[var(--text-muted)]">
          Zaman çizelgesinde görüntülenecek görev bulunamadı.
        </div>
      ) : (
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
          <div className="flex">
            {/* Sol Sabit Görev Listesi Sütunu */}
            <div
              className="shrink-0 border-r border-[var(--line)] bg-[var(--bg)]"
              style={{ width: LEFT_COL_WIDTH }}
            >
              <div className="flex h-12 items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-3 text-[11px] font-semibold text-[var(--text-muted)]">
                <span>Görev ({visibleTodos.length})</span>
                <span>İlerleme</span>
              </div>
              <div className="relative" style={{ height: totalHeight }}>
                {rows.map((row) =>
                  row.kind === "group" ? (
                    <div
                      key={`gl-${row.key}`}
                      className="absolute inset-x-0 flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--muted-bg)] px-3 text-[11px] font-bold text-[var(--text)]"
                      style={{ top: row.y, height: GROUP_HEADER_HEIGHT }}
                    >
                      <span className="truncate">{row.label}</span>
                      <span className="text-[10px] font-normal text-[var(--text-muted)]">{row.count}</span>
                    </div>
                  ) : (
                    <div
                      key={`tl-${row.bar.todo.id}`}
                      className="absolute inset-x-0 flex items-center justify-between gap-2 border-b border-[var(--line-soft)] px-3 hover:bg-[var(--page)]"
                      style={{ top: row.y, height: ROW_HEIGHT }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectTask(row.bar.todo)}
                        className="min-w-0 flex-1 text-left"
                        title={row.bar.todo.title}
                      >
                        <div className="flex items-center gap-1.5">
                          {highlightCritical && row.bar.isCritical && (
                            <span
                              className="h-2 w-2 shrink-0 rounded-full bg-[var(--bad)]"
                              title="Kritik Yol Üzerinde (Bolluk: 0 gün)"
                            />
                          )}
                          <span className="truncate text-xs font-medium text-[var(--text)]">
                            {row.bar.todo.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                          <span>{row.bar.todo.assignee?.fullName || "Atanmamış"}</span>
                          <span>·</span>
                          <span>
                            {formatIsoDateDay(row.bar.startMs).slice(5)} → {formatIsoDateDay(row.bar.endMs).slice(5)}
                          </span>
                        </div>
                      </button>
                      <span className="shrink-0 rounded-full border border-[var(--line)] bg-[var(--page)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-2)]">
                        %{row.bar.progressPct}
                      </span>
                    </div>
                  )
                )}
              </div>
            </div>

            {/* Sağ Yatay Kaydırılabilir Zaman Çizelgesi */}
            <div ref={scrollRef} className="flex-1 overflow-x-auto">
              <div style={{ width: timelineWidth }}>
                {/* Tarih Cetveli */}
                <div className="relative h-12 border-b border-[var(--line)] bg-[var(--page)]">
                  {headerCells.map((cell, idx) => (
                    <div
                      key={cell.ms}
                      className={`absolute top-0 bottom-0 border-r border-[var(--line-soft)] ${
                        cell.isWeekend ? "bg-[var(--muted-bg)]" : ""
                      }`}
                      style={{ left: idx * dayPx, width: dayPx }}
                    >
                      {cell.isMonthStart && (
                        <div className="absolute left-1 top-0.5 whitespace-nowrap text-[10px] font-bold text-[var(--brand)]">
                          {cell.monthLabel}
                        </div>
                      )}
                      {(zoom === "day" || (zoom === "week" && idx % 2 === 0) || (zoom === "month" && idx % 5 === 0)) && (
                        <div className="absolute bottom-1 inset-x-0 text-center text-[10px] font-medium text-[var(--text-muted)]">
                          {cell.label}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Satırlar + SVG Bağımlılık Okları + Görev Çubukları */}
                <div className="relative" style={{ height: totalHeight }}>
                  {/* Hafta sonu dikey şeritleri */}
                  {headerCells.map((cell, idx) =>
                    cell.isWeekend ? (
                      <div
                        key={`bg-${cell.ms}`}
                        className="pointer-events-none absolute top-0 bottom-0 bg-[var(--muted-bg)] opacity-50"
                        style={{ left: idx * dayPx, width: dayPx }}
                      />
                    ) : null
                  )}

                  {/* Satır ayırıcıları ve grup şeritleri */}
                  {rows.map((row) =>
                    row.kind === "group" ? (
                      <div
                        key={`gr-${row.key}`}
                        className="absolute inset-x-0 border-b border-[var(--line-soft)] bg-[var(--muted-bg)] opacity-60"
                        style={{ top: row.y, height: GROUP_HEADER_HEIGHT }}
                      />
                    ) : (
                      <div
                        key={`tr-${row.bar.todo.id}`}
                        className="absolute inset-x-0 border-b border-[var(--line-soft)]"
                        style={{ top: row.y, height: ROW_HEIGHT }}
                      />
                    )
                  )}

                  {/* Bugün Çizgisi */}
                  {todayX >= 0 && todayX <= timelineWidth && (
                    <div
                      className="pointer-events-none absolute top-0 bottom-0 z-20 border-l-2 border-dashed border-[var(--bad)]"
                      style={{ left: todayX }}
                      title="Bugün (08.12.2026)"
                    >
                      <span className="absolute -top-0 left-1 rounded bg-[var(--bad)] px-1 py-0.5 text-[9px] font-bold text-white">
                        Bugün
                      </span>
                    </div>
                  )}

                  {/* SVG Bağımlılık Okları Katmanı */}
                  {!loadingDeps && cpm.edges.length > 0 && (
                    <svg
                      className="pointer-events-none absolute inset-0 z-10 overflow-visible"
                      width={timelineWidth}
                      height={totalHeight}
                      aria-hidden="true"
                    >
                      <defs>
                        <marker
                          id="gantt-arrow-normal"
                          markerWidth="7"
                          markerHeight="7"
                          refX="6"
                          refY="3.5"
                          orient="auto"
                        >
                          <polygon points="0 0, 7 3.5, 0 7" fill="var(--text-muted)" />
                        </marker>
                        <marker
                          id="gantt-arrow-critical"
                          markerWidth="8"
                          markerHeight="8"
                          refX="7"
                          refY="4"
                          orient="auto"
                        >
                          <polygon points="0 0, 8 4, 0 8" fill="var(--bad)" />
                        </marker>
                      </defs>

                      {cpm.edges.map((edge) => {
                        const from = barCoordsById.get(edge.predecessorId)
                        const to = barCoordsById.get(edge.successorId)
                        if (!from || !to) return null

                        const isCrit = highlightCritical && edge.isCritical
                        const startX =
                          edge.dependencyType === "start_to_start" || edge.dependencyType === "start_to_finish"
                            ? from.x1
                            : from.x2
                        const endX =
                          edge.dependencyType === "finish_to_finish" || edge.dependencyType === "start_to_finish"
                            ? to.x2
                            : to.x1
                        const y1 = from.centerY
                        const y2 = to.centerY
                        const midX = startX + 12

                        const d =
                          endX > startX + 14
                            ? `M ${startX} ${y1} L ${midX} ${y1} L ${midX} ${y2} L ${endX} ${y2}`
                            : `M ${startX} ${y1} L ${startX + 10} ${y1} L ${startX + 10} ${(y1 + y2) / 2} L ${endX - 10} ${(y1 + y2) / 2} L ${endX - 10} ${y2} L ${endX} ${y2}`

                        return (
                          <path
                            key={edge.id}
                            d={d}
                            fill="none"
                            stroke={isCrit ? "var(--bad)" : "var(--text-muted)"}
                            strokeWidth={isCrit ? 2.2 : 1.35}
                            strokeDasharray={edge.dependencyType === "finish_to_start" ? undefined : "4 2"}
                            markerEnd={isCrit ? "url(#gantt-arrow-critical)" : "url(#gantt-arrow-normal)"}
                            opacity={isCrit ? 0.95 : 0.65}
                          />
                        )
                      })}
                    </svg>
                  )}

                  {/* Etkileşimli Yatay Görev Çubukları */}
                  {rows.map((row) => {
                    if (row.kind !== "task") return null
                    const coord = barCoordsById.get(row.bar.todo.id)
                    if (!coord) return null

                    const { bar } = row
                    const isCrit = highlightCritical && bar.isCritical
                    const isSaving = savingId === bar.todo.id
                    const isDraggingThis = drag?.todoId === bar.todo.id
                    const barW = Math.max(24, coord.x2 - coord.x1)
                    const isDone = bar.progressPct === 100

                    const barTone = isCrit
                      ? "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]"
                      : isDone
                        ? "border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]"
                        : bar.todo.isOverdue
                          ? "border-[var(--warn)] bg-[var(--warn-soft)] text-[var(--warn)]"
                          : "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"

                    const fillTone = isCrit
                      ? "bg-[var(--bad)]"
                      : isDone
                        ? "bg-[var(--ok)]"
                        : bar.todo.isOverdue
                          ? "bg-[var(--warn)]"
                          : "bg-[var(--brand)]"

                    return (
                      <div
                        key={`bar-${bar.todo.id}`}
                        role="button"
                        tabIndex={0}
                        aria-label={`${bar.todo.title}, başlangıç ${formatIsoDateDay(bar.startMs)}, bitiş ${formatIsoDateDay(bar.endMs)}, ilerleme yüzde ${bar.progressPct}${isCrit ? ", kritik yol" : ""}`}
                        onKeyDown={(e) => handleBarKeyDown(e, bar)}
                        onDoubleClick={() => onSelectTask(bar.todo)}
                        onPointerDown={(e) => {
                          if (!bar.todo.canEdit) return
                          e.stopPropagation()
                          setDrag({
                            todoId: bar.todo.id,
                            mode: "move",
                            originClientX: e.clientX,
                            initialStartMs: bar.startMs,
                            initialEndMs: bar.endMs,
                            deltaDays: 0,
                          })
                        }}
                        className={`group absolute z-20 flex h-7 select-none items-center overflow-hidden rounded-md border text-[11px] font-semibold transition-shadow focus:outline-none focus:ring-2 focus:ring-[var(--brand)] ${barTone} ${
                          bar.todo.canEdit ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                        } ${isDraggingThis ? "z-30 opacity-90 shadow-[var(--shadow-modal)]" : ""} ${
                          isSaving ? "opacity-50" : ""
                        }`}
                        style={{
                          left: coord.x1,
                          top: row.y + 6,
                          width: barW,
                        }}
                        title={`${bar.todo.title} (%${bar.progressPct}) — ${formatIsoDateDay(bar.startMs)} → ${formatIsoDateDay(bar.endMs)}${isCrit ? " · KRİTİK YOL" : ""}`}
                      >
                        {/* İlerleme Dolgusu */}
                        <div
                          className={`pointer-events-none absolute inset-y-0 left-0 opacity-25 ${fillTone}`}
                          style={{ width: `${bar.progressPct}%` }}
                        />

                        {/* Sol Kenar Süre Tutamacı */}
                        {bar.todo.canEdit && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              setDrag({
                                todoId: bar.todo.id,
                                mode: "resize-start",
                                originClientX: e.clientX,
                                initialStartMs: bar.startMs,
                                initialEndMs: bar.endMs,
                                deltaDays: 0,
                              })
                            }}
                            className="absolute inset-y-0 left-0 z-10 w-2 cursor-ew-resize hover:bg-[var(--brand)] hover:opacity-40"
                            title="Başlangıç tarihini sürükleyerek değiştir"
                          />
                        )}

                        <span className="relative z-0 truncate px-2">
                          {bar.todo.title}
                        </span>

                        {/* Sağ Kenar Süre Tutamacı */}
                        {bar.todo.canEdit && (
                          <div
                            onPointerDown={(e) => {
                              e.stopPropagation()
                              setDrag({
                                todoId: bar.todo.id,
                                mode: "resize-end",
                                originClientX: e.clientX,
                                initialStartMs: bar.startMs,
                                initialEndMs: bar.endMs,
                                deltaDays: 0,
                              })
                            }}
                            className="absolute inset-y-0 right-0 z-10 w-2 cursor-ew-resize hover:bg-[var(--brand)] hover:opacity-40"
                            title="Bitiş tarihini sürükleyerek uzat/kısalt"
                          />
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Alt Açıklama Şeridi */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] bg-[var(--page)] px-4 py-2 text-[11px] text-[var(--text-muted)]">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--bad)]" /> Kritik Yol ({cpm.criticalTaskIds.size})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--brand)]" /> Normal Görev
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--ok)]" /> Tamamlanan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <GitBranchIcon className="h-3 w-3" /> {cpm.edges.length} bağımlılık oku
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollRef.current?.scrollBy({ left: -240, behavior: "smooth" })}
                className="rounded border border-[var(--line)] bg-[var(--bg)] p-1 hover:bg-[var(--muted-bg)]"
                aria-label="Zaman çizelgesini sola kaydır"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => scrollRef.current?.scrollBy({ left: 240, behavior: "smooth" })}
                className="rounded border border-[var(--line)] bg-[var(--bg)] p-1 hover:bg-[var(--muted-bg)]"
                aria-label="Zaman çizelgesini sağa kaydır"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bağımlılık Kısıt İhlali Uyarı / Yönetici Onay Modalı */}
      {pendingOverride && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-modal)] space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-[var(--bad)]">
                <AlertTriangle className="h-5 w-5 shrink-0" />
                <h3 className="text-sm font-bold">Bağımlılık Kısıtı İhlali</h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[var(--text-2)]">
              <strong>{pendingOverride.todoTitle}</strong> görevinin tarihleri ({pendingOverride.startDate} →{" "}
              {pendingOverride.dueDate}) aşağıdaki bağımlılık kısıtlarıyla çakışıyor:
            </p>

            <ul className="space-y-1.5 rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-xs text-[var(--bad)]">
              {pendingOverride.violations.map((v) => (
                <li key={`${v.dependencyId}-${v.direction}`}>• {v.message}</li>
              ))}
            </ul>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingOverride(null)}
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-2)]"
              >
                İptal Et
              </button>
              {isManager && (
                <button
                  type="button"
                  onClick={() => {
                    const p = pendingOverride
                    setPendingOverride(null)
                    commitDateChange(p.todoId, startOfDayUtc(p.startDate), startOfDayUtc(p.dueDate), true)
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${getPriorityBadgeClass("urgent")}`}
                >
                  Yönetici Olarak Yine de Kaydet
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
