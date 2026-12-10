"use client"

import React, { useMemo, useState } from "react"
import type { ExtendedTodoDTO, TaskPriority } from "@/lib/notes-tasks/types"
import { AlertTriangle, ChevronLeft, ChevronRight, Plus } from "./TaskIcons"
import { getPriorityBadgeClass } from "./taskUiHelpers"

interface TaskCalendarViewProps {
  todos: ExtendedTodoDTO[]
  onSelectTask: (todo: ExtendedTodoDTO) => void
  onRescheduleTask: (todoId: string, newDueIso: string) => Promise<void>
  onQuickAddOnDate: (dateIso: string, title: string) => Promise<void>
}

const WEEK_DAYS_TR = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"]

function toDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function getStartOfWeekMonday(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = copy.getDay()
  const diff = day === 0 ? -6 : 1 - day
  copy.setDate(copy.getDate() + diff)
  return copy
}

export function TaskCalendarView({
  todos,
  onSelectTask,
  onRescheduleTask,
  onQuickAddOnDate,
}: TaskCalendarViewProps) {
  const [mode, setMode] = useState<"month" | "week">("month")
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date(2026, 11, 8)) // Aralık 2026 demo odağı
  const [dragOverDay, setDragOverDay] = useState<string | null>(null)
  const [quickAddDay, setQuickAddDay] = useState<string | null>(null)
  const [quickTitle, setQuickTitle] = useState("")

  const days = useMemo(() => {
    if (mode === "week") {
      const start = getStartOfWeekMonday(cursorDate)
      return Array.from({ length: 7 }, (_, i) => {
        const dt = new Date(start)
        dt.setDate(start.getDate() + i)
        return { date: dt, key: toDayKey(dt), inMonth: true }
      })
    }
    const firstOfMonth = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1)
    const gridStart = getStartOfWeekMonday(firstOfMonth)
    return Array.from({ length: 42 }, (_, i) => {
      const dt = new Date(gridStart)
      dt.setDate(gridStart.getDate() + i)
      return {
        date: dt,
        key: toDayKey(dt),
        inMonth: dt.getMonth() === cursorDate.getMonth(),
      }
    })
  }, [cursorDate, mode])

  const tasksByDay = useMemo(() => {
    const map = new Map<string, ExtendedTodoDTO[]>()
    for (const t of todos) {
      const targetIso = t.dueDate || t.startDate
      if (!targetIso) continue
      const dt = new Date(targetIso)
      if (Number.isNaN(dt.getTime())) continue
      const key = toDayKey(dt)
      const list = map.get(key) ?? []
      list.push(t)
      map.set(key, list)
    }
    return map
  }, [todos])

  const shiftPeriod = (dir: -1 | 1) => {
    setCursorDate((prev) => {
      const next = new Date(prev)
      if (mode === "month") next.setMonth(next.getMonth() + dir)
      else next.setDate(next.getDate() + dir * 7)
      return next
    })
  }

  const handleDropOnDay = async (e: React.DragEvent, dayKey: string) => {
    e.preventDefault()
    setDragOverDay(null)
    const todoId = e.dataTransfer.getData("application/x-sunum-todo-id")
    if (!todoId) return
    await onRescheduleTask(todoId, `${dayKey}T17:00:00.000Z`)
  }

  const handleQuickAdd = async (e: React.FormEvent, dayKey: string) => {
    e.preventDefault()
    if (!quickTitle.trim()) return
    await onQuickAddOnDate(`${dayKey}T17:00:00.000Z`, quickTitle.trim())
    setQuickTitle("")
    setQuickAddDay(null)
  }

  const headerLabel =
    mode === "month"
      ? cursorDate.toLocaleDateString("tr-TR", { month: "long", year: "numeric" })
      : `${days[0].date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" })} – ${days[6].date.toLocaleDateString("tr-TR", { day: "2-digit", month: "short", year: "numeric" })}`

  const todayKey = toDayKey(new Date())

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)] overflow-hidden">
      {/* Üst Takvim Araç Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftPeriod(-1)}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-1.5 text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-44 text-center text-sm font-bold capitalize text-[var(--text)]">
            {headerLabel}
          </span>
          <button
            type="button"
            onClick={() => shiftPeriod(1)}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-1.5 text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            Bugün
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode("month")}
            className={`rounded-md px-3 py-1 font-medium ${
              mode === "month"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            Ay
          </button>
          <button
            type="button"
            onClick={() => setMode("week")}
            className={`rounded-md px-3 py-1 font-medium ${
              mode === "week"
                ? "bg-[var(--brand)] text-white"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            Hafta
          </button>
        </div>
      </div>

      {/* Gün İsimleri */}
      <div className="grid grid-cols-7 border-b border-[var(--line-soft)] bg-[var(--page)] text-center text-[11px] font-semibold text-[var(--text-muted)]">
        {WEEK_DAYS_TR.map((d) => (
          <div key={d} className="py-2">
            {d}
          </div>
        ))}
      </div>

      {/* Takvim Hücreleri */}
      <div className="grid grid-cols-7 divide-x divide-y divide-[var(--line-soft)]">
        {days.map((day) => {
          const dayTasks = tasksByDay.get(day.key) ?? []
          const isToday = day.key === todayKey
          const isDragOver = dragOverDay === day.key

          return (
            <div
              key={day.key}
              onDragOver={(e) => {
                e.preventDefault()
                setDragOverDay(day.key)
              }}
              onDragLeave={() => setDragOverDay((c) => (c === day.key ? null : c))}
              onDrop={(e) => handleDropOnDay(e, day.key)}
              className={`group flex flex-col p-1.5 transition-colors ${
                mode === "week" ? "min-h-64" : "min-h-28"
              } ${
                isDragOver
                  ? "bg-[var(--brand-soft)]"
                  : !day.inMonth
                    ? "bg-[var(--page)] opacity-60"
                    : "bg-[var(--bg)]"
              }`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                    isToday
                      ? "bg-[var(--brand)] text-white"
                      : "text-[var(--text-2)]"
                  }`}
                >
                  {day.date.getDate()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddDay(day.key)
                    setQuickTitle("")
                  }}
                  className="rounded p-0.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--muted-bg)] hover:text-[var(--brand)] transition-opacity"
                  title="Bu güne hızlı görev ekle"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              {quickAddDay === day.key && (
                <form onSubmit={(e) => handleQuickAdd(e, day.key)} className="mb-1">
                  <input
                    type="text"
                    autoFocus
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    onBlur={() => {
                      if (!quickTitle.trim()) setQuickAddDay(null)
                    }}
                    placeholder="Görev ekle + Enter"
                    className="w-full rounded border border-[var(--brand)] bg-[var(--bg)] px-1.5 py-0.5 text-[11px] text-[var(--text)] focus:outline-none"
                  />
                </form>
              )}

              <div className="flex-1 space-y-1 overflow-y-auto">
                {dayTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable={Boolean(t.canEdit)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/x-sunum-todo-id", t.id)
                      e.dataTransfer.effectAllowed = "move"
                    }}
                    onClick={() => onSelectTask(t)}
                    className={`cursor-pointer truncate rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-90 ${
                      t.isOverdue
                        ? "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]"
                        : getPriorityBadgeClass(t.priority as TaskPriority)
                    }`}
                    title={`${t.title}${t.assignee ? ` (${t.assignee.fullName})` : ""}`}
                  >
                    {t.isOverdue && <AlertTriangle className="mr-0.5 inline h-2.5 w-2.5" />}
                    {t.title}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
