"use client"

import React, { useMemo, useState } from "react"
import Link from "next/link"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import { getTokenBadgeClass } from "@/components/notes/noteThemeHelpers"
import type {
  ExtendedTodoDTO,
  MentionCandidateDTO,
  TagDTO,
  TaskGroupBy,
  TaskPriority,
  TaskStatusConfigDTO,
} from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  Archive,
  CheckCircleIcon,
  CheckSquare,
  Clock,
  FileText,
  HourglassIcon,
  Link2,
  MessageSquareIcon,
  RepeatIcon,
  Trash2,
} from "./TaskIcons"
import { formatShortDateTr, getPriorityBadgeClass, logRecordOpenedEvent } from "./taskUiHelpers"

interface TaskListViewProps {
  todos: ExtendedTodoDTO[]
  statuses: TaskStatusConfigDTO[]
  tags: TagDTO[]
  candidates: MentionCandidateDTO[]
  groupBy: TaskGroupBy
  sortBy: string
  sortDir: "asc" | "desc"
  onChangeGroupBy: (g: TaskGroupBy) => void
  onChangeSort: (field: string) => void
  onSelectTask: (todo: ExtendedTodoDTO) => void
  onQuickStatusChange: (todoId: string, nextStatus: string) => Promise<void>
  onBulkAction: (
    ids: string[],
    action: "status" | "priority" | "assign" | "archive" | "delete" | "add_tag",
    value?: string | null
  ) => Promise<void>
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 }

export function TaskListView({
  todos,
  statuses,
  tags,
  candidates,
  groupBy,
  sortBy,
  sortDir,
  onChangeGroupBy,
  onChangeSort,
  onSelectTask,
  onQuickStatusChange,
  onBulkAction,
}: TaskListViewProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)

  const statusMap = useMemo(() => new Map(statuses.map((s) => [s.key, s])), [statuses])
  const userCandidates = useMemo(() => candidates.filter((c) => c.kind === "user"), [candidates])

  const sortedTodos = useMemo(() => {
    const list = [...todos]
    const dir = sortDir === "desc" ? -1 : 1
    list.sort((a, b) => {
      if (sortBy === "dueDate") {
        const ta = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER
        const tb = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER
        return (ta - tb) * dir
      }
      if (sortBy === "priority") {
        return ((PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9)) * dir
      }
      if (sortBy === "status") {
        const oa = statusMap.get(a.status)?.sortOrder ?? 99
        const ob = statusMap.get(b.status)?.sortOrder ?? 99
        return (oa - ob) * dir
      }
      if (sortBy === "title") {
        return a.title.localeCompare(b.title, "tr") * dir
      }
      return (new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()) * dir
    })
    return list
  }, [todos, sortBy, sortDir, statusMap])

  const grouped = useMemo(() => {
    if (groupBy === "none") {
      return [{ key: "all", label: `Tüm Görevler`, items: sortedTodos }]
    }
    const map = new Map<string, { key: string; label: string; items: ExtendedTodoDTO[] }>()
    for (const t of sortedTodos) {
      let key = "diger"
      let label = "Diğer"
      if (groupBy === "status") {
        key = t.status
        label = statusMap.get(t.status)?.label || t.status
      } else if (groupBy === "assignee") {
        key = t.assigneeId || "unassigned"
        label = t.assignee?.fullName || "Atanmamış"
      } else if (groupBy === "priority") {
        key = t.priority
        label = TASK_PRIORITY_LABELS[t.priority] || t.priority
      } else if (groupBy === "record") {
        key = t.linkedRecord ? `${t.linkedRecord.recordType}:${t.linkedRecord.recordId}` : "unlinked"
        label = t.linkedRecord
          ? `${t.linkedRecord.typeLabel}: ${t.linkedRecord.title}`
          : "Bağlı Kayıt Yok"
      }
      const bucket = map.get(key) ?? { key, label, items: [] }
      bucket.items.push(t)
      map.set(key, bucket)
    }
    return Array.from(map.values())
  }, [sortedTodos, groupBy, statusMap])

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleAll = () => {
    if (selectedIds.size === todos.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(todos.map((t) => t.id)))
    }
  }

  const runBulk = async (
    action: "status" | "priority" | "assign" | "archive" | "delete" | "add_tag",
    value?: string | null
  ) => {
    if (selectedIds.size === 0) return
    if (action === "delete" && !confirm(`Seçilen ${selectedIds.size} görevi silmek istediğinize emin misiniz?`)) {
      return
    }
    setBulkBusy(true)
    try {
      await onBulkAction(Array.from(selectedIds), action, value)
      setSelectedIds(new Set())
    } finally {
      setBulkBusy(false)
    }
  }

  return (
    <div className="space-y-3">
      {/* Sıralama & Gruplama Üst Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[var(--text-2)] cursor-pointer">
            <input
              type="checkbox"
              checked={todos.length > 0 && selectedIds.size === todos.length}
              onChange={toggleAll}
            />
            <span>Tümünü Seç</span>
          </label>
          <span className="h-4 w-px bg-[var(--line)]" />
          <span className="text-[var(--text-muted)]">Grupla:</span>
          <select
            value={groupBy}
            onChange={(e) => onChangeGroupBy(e.target.value as TaskGroupBy)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs text-[var(--text)]"
          >
            <option value="none">Gruplama Yok</option>
            <option value="status">Duruma Göre</option>
            <option value="assignee">Sorumluya Göre</option>
            <option value="priority">Önceliğe Göre</option>
            <option value="record">Bağlı Kayda Göre</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[var(--text-muted)]">Sırala:</span>
          {[
            { k: "dueDate", label: "Vade" },
            { k: "priority", label: "Öncelik" },
            { k: "status", label: "Durum" },
            { k: "title", label: "Başlık" },
            { k: "updatedAt", label: "Güncelleme" },
          ].map((s) => (
            <button
              key={s.k}
              type="button"
              onClick={() => onChangeSort(s.k)}
              className={`rounded-lg px-2 py-1 text-xs transition-colors ${
                sortBy === s.k
                  ? "bg-[var(--brand-soft)] font-semibold text-[var(--brand)]"
                  : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
              }`}
            >
              {s.label} {sortBy === s.k ? (sortDir === "asc" ? "↑" : "↓") : ""}
            </button>
          ))}
        </div>
      </div>

      {/* Toplu İşlem Çubuğu */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-2 text-xs">
          <span className="font-semibold text-[var(--brand)]">{selectedIds.size} görev seçildi</span>
          <select
            disabled={bulkBusy}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) runBulk("status", e.target.value)
              e.target.value = ""
            }}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
          >
            <option value="">Durum Değiştir…</option>
            {statuses.map((st) => (
              <option key={st.key} value={st.key}>
                {st.label}
              </option>
            ))}
          </select>
          <select
            disabled={bulkBusy}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) runBulk("priority", e.target.value)
              e.target.value = ""
            }}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
          >
            <option value="">Öncelik…</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>
          <select
            disabled={bulkBusy}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) runBulk("assign", e.target.value === "__none__" ? null : e.target.value)
              e.target.value = ""
            }}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
          >
            <option value="">Sorumlu Ata…</option>
            <option value="__none__">Atamayı Kaldır</option>
            {userCandidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <select
            disabled={bulkBusy}
            defaultValue=""
            onChange={(e) => {
              if (e.target.value) runBulk("add_tag", e.target.value)
              e.target.value = ""
            }}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
          >
            <option value="">Etiket Ekle…</option>
            {tags.map((t) => (
              <option key={t.id} value={t.id}>
                #{t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => runBulk("archive")}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <Archive className="h-3.5 w-3.5" /> Arşivle
          </button>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => runBulk("delete")}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bad)] px-2.5 py-1 text-xs font-semibold text-white"
          >
            <Trash2 className="h-3.5 w-3.5" /> Sil
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            className="ml-auto text-[11px] text-[var(--text-muted)] hover:underline"
          >
            Seçimi Temizle
          </button>
        </div>
      )}

      {/* Gruplanmış Görev Satırları */}
      {grouped.map((group) => (
        <div
          key={group.key}
          className="overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]"
        >
          {groupBy !== "none" && (
            <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-2 text-xs font-semibold text-[var(--text)]">
              <span>{group.label}</span>
              <span className="rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                {group.items.length}
              </span>
            </div>
          )}

          <div className="divide-y divide-[var(--line-soft)]">
            {group.items.map((todo) => {
              const stCfg = statusMap.get(todo.status)
              const isClosed = Boolean(stCfg?.isClosed || todo.status === "completed")
              const isSelected = selectedIds.has(todo.id)

              return (
                <div
                  key={todo.id}
                  className={`flex flex-wrap items-center gap-3 px-4 py-3 text-xs transition-colors hover:bg-[var(--page)] ${
                    isSelected ? "bg-[var(--brand-soft)]" : ""
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(todo.id)}
                    onClick={(e) => e.stopPropagation()}
                  />

                  <button
                    type="button"
                    onClick={() => onQuickStatusChange(todo.id, isClosed ? "pending" : "completed")}
                    className={`shrink-0 rounded-full p-0.5 transition-colors ${
                      isClosed
                        ? "text-[var(--ok)]"
                        : "text-[var(--text-muted)] hover:text-[var(--brand)]"
                    }`}
                    title={isClosed ? "Yeniden aç" : "Tamamlandı olarak işaretle"}
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                  </button>

                  {/* Ana Başlık + Rozetler */}
                  <div
                    onClick={() => onSelectTask(todo)}
                    className="min-w-52 flex-1 cursor-pointer space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`font-semibold ${
                          isClosed
                            ? "text-[var(--text-muted)] line-through"
                            : "text-[var(--text)] hover:text-[var(--brand)]"
                        }`}
                      >
                        {todo.title}
                      </span>
                      {todo.isOverdue && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--bad)]">
                          <AlertTriangle className="h-3 w-3" /> Gecikti
                        </span>
                      )}
                      {(todo.isBlocked || todo.isWaiting) && !isClosed && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]"
                          title={
                            todo.blockingTaskTitles?.length
                              ? `Beklenen öncül: ${todo.blockingTaskTitles.join(", ")}`
                              : todo.waitingReason || "Beklemede"
                          }
                        >
                          <HourglassIcon className="h-3 w-3" />
                          {todo.isBlocked ? "Bağımlılık Bekliyor" : "Beklemede"}
                        </span>
                      )}
                      {todo.recurrenceRule && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                          title="Tekrarlayan görev"
                        >
                          <RepeatIcon className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      {todo.linkedRecord && (
                        <Link
                          href={todo.linkedRecord.url}
                          onClick={(e) => {
                            e.stopPropagation()
                            logRecordOpenedEvent(
                              todo.linkedRecord!.recordType,
                              todo.linkedRecord!.recordId,
                              todo.id,
                              "todo"
                            )
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
                        >
                          <Link2 className="h-2.5 w-2.5" />
                          {todo.linkedRecord.typeLabel}: {todo.linkedRecord.title}
                        </Link>
                      )}
                      {todo.sourceNote && (
                        <Link
                          href={`/dashboard/notes?id=${encodeURIComponent(todo.sourceNote.id)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--page)] px-2 py-0.5 text-[10px] text-[var(--text-2)] hover:text-[var(--brand)]"
                        >
                          <FileText className="h-2.5 w-2.5" />
                          Not: {todo.sourceNote.title.slice(0, 28)}
                        </Link>
                      )}
                      {(todo.subtaskCount ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px]">
                          Alt görev: {todo.completedSubtaskCount}/{todo.subtaskCount} (%{todo.subtaskProgressPct ?? 0})
                        </span>
                      )}
                      {(todo.checklistProgress?.total ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <CheckSquare className="h-3 w-3" />
                          {todo.checklistProgress!.completed}/{todo.checklistProgress!.total}
                        </span>
                      )}
                      {(todo.commentCount ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px]">
                          <MessageSquareIcon className="h-3 w-3" />
                          {todo.commentCount}
                        </span>
                      )}
                      {todo.tags?.slice(0, 2).map((t) => (
                        <span
                          key={t.id}
                          className={`rounded-full border px-1.5 py-0.5 text-[10px] ${getTokenBadgeClass(t.colorToken)}`}
                        >
                          #{t.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Sağ Meta Sütunları: Öncelik, Durum, Sorumlu, Vade */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getPriorityBadgeClass(
                        todo.priority as TaskPriority
                      )}`}
                    >
                      {TASK_PRIORITY_LABELS[todo.priority as TaskPriority] || todo.priority}
                    </span>

                    <select
                      value={todo.status}
                      onChange={(e) => onQuickStatusChange(todo.id, e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-[11px] text-[var(--text)]"
                    >
                      {statuses.map((st) => (
                        <option key={st.key} value={st.key}>
                          {st.label}
                        </option>
                      ))}
                    </select>

                    <span className="w-24 truncate text-right text-[11px] text-[var(--text-2)]">
                      {todo.assignee?.fullName || "Atanmamış"}
                    </span>

                    <span
                      className={`inline-flex w-20 items-center justify-end gap-1 text-[11px] font-medium ${
                        todo.isOverdue ? "text-[var(--bad)] font-bold" : "text-[var(--text-muted)]"
                      }`}
                    >
                      <Clock className="h-3 w-3" />
                      {formatShortDateTr(todo.dueDate)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
