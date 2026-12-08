"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import type { ExtendedTodoDTO, LinkableRecordType, TaskPriority } from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  CheckCircleIcon,
  CheckSquare,
  Clock,
  ExternalLink,
  HourglassIcon,
  Plus,
} from "./TaskIcons"
import { formatShortDateTr, getPriorityBadgeClass } from "./taskUiHelpers"

export interface RecordTasksPanelProps {
  recordType: LinkableRecordType
  recordId: string
  recordTitle?: string
  compact?: boolean
  onOpenFullTask?: (taskId: string) => void
}

/**
 * Kayıt Bazlı Görevler Paneli (Yeniden Kullanılabilir Bileşen)
 *
 * Herhangi bir ERP kayıt detay sayfasına (müşteri, araç, sipariş, rezervasyon,
 * fatura, tedarikçi, iş emri vb.) doğrudan yerleştirilebilir.
 * Faz 3'te hazırlanmıştır; diğer sayfalara yerleştirme Faz 5'te yapılacaktır.
 */
export function RecordTasksPanel({
  recordType,
  recordId,
  recordTitle,
  compact = false,
  onOpenFullTask,
}: RecordTasksPanelProps) {
  const { hasPermission, isSuperAdmin } = useAuth()
  const canRead = isSuperAdmin || hasPermission("todos", "read")
  const canCreate = isSuperAdmin || hasPermission("todos", "create")

  const [todos, setTodos] = useState<ExtendedTodoDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [title, setTitle] = useState("")
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [dueDate, setDueDate] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const loadTasks = useCallback(async () => {
    if (!canRead || !recordType || !recordId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ recordType, recordId, take: "50" })
      const res = await fetch(`/api/todos/workspace?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || "Kayıt görevleri alınamadı.")
        setTodos([])
        return
      }
      setTodos(Array.isArray(json?.data) ? json.data : [])
    } catch {
      setError("Görevler yüklenirken bağlantı hatası oluştu.")
    } finally {
      setLoading(false)
    }
  }, [canRead, recordType, recordId])

  useEffect(() => {
    loadTasks()
  }, [loadTasks])

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("Görev başlığı zorunludur.")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/todos/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          priority,
          status: "pending",
          dueDate: dueDate ? `${dueDate}T17:00:00.000Z` : null,
          recordType,
          recordId,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Görev oluşturulamadı.")
        return
      }
      setTitle("")
      setDueDate("")
      setPriority("medium")
      setShowAdd(false)
      toast.success("Kayıt görevi eklendi.")
      await loadTasks()
    } finally {
      setSubmitting(false)
    }
  }

  const handleToggleDone = async (todo: ExtendedTodoDTO) => {
    const isClosed = Boolean(todo.statusConfig?.isClosed || todo.status === "completed")
    const res = await fetch(`/api/todos/workspace/${todo.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: isClosed ? "pending" : "completed" }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json?.error || "Durum güncellenemedi.")
      return
    }
    await loadTasks()
  }

  if (!canRead) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 text-xs text-[var(--text-muted)]">
        Bu kaydın görevlerini görüntüleme yetkiniz bulunmamaktadır.
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-3">
        <div className="flex items-center gap-2">
          <CheckSquare className="h-4 w-4 text-[var(--brand)]" />
          <div>
            <h4 className="text-sm font-semibold text-[var(--text)]">Kayıt Görevleri</h4>
            {recordTitle && <p className="text-[11px] text-[var(--text-muted)]">{recordTitle}</p>}
          </div>
          <span className="rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-2)]">
            {todos.length}
          </span>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => setShowAdd((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Hızlı Görev
          </button>
        )}
      </div>

      {showAdd && canCreate && (
        <form
          onSubmit={handleQuickAdd}
          className="border-b border-[var(--line-soft)] bg-[var(--brand-soft)] p-3.5 space-y-2.5 text-xs"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Görev başlığı…"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TaskPriority)}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            >
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {TASK_PRIORITY_LABELS[p]}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text)]"
            />
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text-2)]"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submitting ? "Ekleniyor…" : "Ekle"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className={compact ? "max-h-72 overflow-y-auto" : "max-h-96 overflow-y-auto"}>
        {loading ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">Görevler yükleniyor…</div>
        ) : error ? (
          <div className="p-5 text-center text-xs text-[var(--bad)]">{error}</div>
        ) : todos.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Bu kayda bağlı görev bulunmuyor.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line-soft)]">
            {todos.map((t) => {
              const isClosed = Boolean(t.statusConfig?.isClosed || t.status === "completed")
              return (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-[var(--page)]"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(t)}
                      className={isClosed ? "text-[var(--ok)]" : "text-[var(--text-muted)] hover:text-[var(--brand)]"}
                    >
                      <CheckCircleIcon className="h-4 w-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`truncate font-medium ${
                            isClosed ? "line-through text-[var(--text-muted)]" : "text-[var(--text)]"
                          }`}
                        >
                          {t.title}
                        </span>
                        {t.isOverdue && (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[var(--bad)]" />
                        )}
                        {t.isBlocked && (
                          <HourglassIcon className="h-3.5 w-3.5 shrink-0 text-[var(--warn)]" />
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                        <span
                          className={`rounded-full border px-1.5 py-0.5 ${getPriorityBadgeClass(
                            t.priority as TaskPriority
                          )}`}
                        >
                          {TASK_PRIORITY_LABELS[t.priority as TaskPriority] || t.priority}
                        </span>
                        <span>{t.assignee?.fullName || "Atanmamış"}</span>
                        {t.dueDate && (
                          <span className={`inline-flex items-center gap-0.5 ${t.isOverdue ? "text-[var(--bad)] font-semibold" : ""}`}>
                            <Clock className="h-2.5 w-2.5" />
                            {formatShortDateTr(t.dueDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {onOpenFullTask ? (
                    <button
                      type="button"
                      onClick={() => onOpenFullTask(t.id)}
                      className="rounded-lg p-1 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      title="Görev detayını aç"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <Link
                      href={`/dashboard/todos?id=${encodeURIComponent(t.id)}`}
                      className="rounded-lg p-1 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      title="Yapılacaklar ekranında aç"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
