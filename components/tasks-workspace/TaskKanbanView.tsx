"use client"

import React, { useState } from "react"
import Link from "next/link"
import { TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import { getTokenBadgeClass, getTokenDotClass } from "@/components/notes/noteThemeHelpers"
import type {
  ExtendedTodoDTO,
  TaskPriority,
  TaskStatusConfigDTO,
} from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  HourglassIcon,
  Link2,
  MessageSquareIcon,
  Plus,
  RepeatIcon,
} from "./TaskIcons"
import { formatShortDateTr, getPriorityBadgeClass, logRecordOpenedEvent } from "./taskUiHelpers"

interface TaskKanbanViewProps {
  todos: ExtendedTodoDTO[]
  statuses: TaskStatusConfigDTO[]
  canManageColumns: boolean
  onSelectTask: (todo: ExtendedTodoDTO) => void
  onMoveTaskToStatus: (todoId: string, nextStatus: string) => Promise<void>
  onQuickCreateInStatus: (statusKey: string, title: string) => Promise<void>
  onCreateColumn: (label: string) => Promise<void>
}

export function TaskKanbanView({
  todos,
  statuses,
  canManageColumns,
  onSelectTask,
  onMoveTaskToStatus,
  onQuickCreateInStatus,
  onCreateColumn,
}: TaskKanbanViewProps) {
  const [dragOverCol, setDragOverCol] = useState<string | null>(null)
  const [addingInCol, setAddingInCol] = useState<string | null>(null)
  const [quickTitle, setQuickTitle] = useState("")
  const [addingColumn, setAddingColumn] = useState(false)
  const [newColLabel, setNewColLabel] = useState("")

  const handleDrop = async (e: React.DragEvent, targetStatusKey: string) => {
    e.preventDefault()
    setDragOverCol(null)
    const draggedId = e.dataTransfer.getData("application/x-sunum-todo-id")
    if (!draggedId) return
    await onMoveTaskToStatus(draggedId, targetStatusKey)
  }

  const handleQuickAdd = async (e: React.FormEvent, statusKey: string) => {
    e.preventDefault()
    if (!quickTitle.trim()) return
    await onQuickCreateInStatus(statusKey, quickTitle.trim())
    setQuickTitle("")
    setAddingInCol(null)
  }

  const handleAddColumn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newColLabel.trim()) return
    await onCreateColumn(newColLabel.trim())
    setNewColLabel("")
    setAddingColumn(false)
  }

  return (
    <div className="flex gap-3 overflow-x-auto pb-3 items-start">
      {statuses.map((col, colIdx) => {
        const colTasks = todos
          .filter((t) => t.status === col.key)
          .sort((a, b) => a.sortOrder - b.sortOrder)
        const overWip = Boolean(col.wipLimit && colTasks.length > col.wipLimit)
        const isDragOver = dragOverCol === col.key
        const prevCol = colIdx > 0 ? statuses[colIdx - 1] : null
        const nextCol = colIdx < statuses.length - 1 ? statuses[colIdx + 1] : null

        return (
          <div
            key={col.id}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOverCol(col.key)
            }}
            onDragLeave={() => setDragOverCol((cur) => (cur === col.key ? null : cur))}
            onDrop={(e) => handleDrop(e, col.key)}
            className={`flex w-72 shrink-0 flex-col rounded-[var(--radius-card)] border bg-[var(--page)] p-2.5 transition-colors ${
              isDragOver
                ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                : "border-[var(--line)]"
            }`}
          >
            {/* Sütun Başlığı */}
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${getTokenDotClass(col.colorToken)}`} />
                <h3 className="truncate text-xs font-bold text-[var(--text)]">{col.label}</h3>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    overWip
                      ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                      : "bg-[var(--muted-bg)] text-[var(--text-muted)]"
                  }`}
                >
                  {colTasks.length}
                  {col.wipLimit ? `/${col.wipLimit}` : ""}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAddingInCol(col.key)
                    setQuickTitle("")
                  }}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg)] hover:text-[var(--brand)]"
                  title="Bu sütuna hızlı görev ekle"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {addingInCol === col.key && (
              <form onSubmit={(e) => handleQuickAdd(e, col.key)} className="mb-2 space-y-1.5">
                <input
                  type="text"
                  autoFocus
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Görev başlığı…"
                  className="w-full rounded-lg border border-[var(--brand)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:outline-none"
                />
                <div className="flex justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => setAddingInCol(null)}
                    className="rounded px-2 py-1 text-[11px] text-[var(--text-muted)]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="rounded bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Ekle
                  </button>
                </div>
              </form>
            )}

            {/* Görev Kartları */}
            <div className="max-h-[65vh] overflow-y-auto space-y-2 pr-0.5">
              {colTasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[var(--line)] p-4 text-center text-[11px] text-[var(--text-muted)]">
                  Görev sürükleyin veya + ile ekleyin
                </div>
              ) : (
                colTasks.map((todo) => (
                  <div
                    key={todo.id}
                    draggable={Boolean(todo.canEdit)}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/x-sunum-todo-id", todo.id)
                      e.dataTransfer.effectAllowed = "move"
                    }}
                    onClick={() => onSelectTask(todo)}
                    className={`cursor-pointer rounded-[var(--radius-control)] border bg-[var(--bg)] p-3 shadow-xs transition-all hover:border-[var(--brand-line)] ${
                      todo.isOverdue
                        ? "border-[var(--bad)]"
                        : todo.isBlocked
                          ? "border-[var(--warn)]"
                          : "border-[var(--line)]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span
                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${getPriorityBadgeClass(
                          todo.priority as TaskPriority
                        )}`}
                      >
                        {TASK_PRIORITY_LABELS[todo.priority as TaskPriority] || todo.priority}
                      </span>
                      <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                        {prevCol && todo.canEdit && (
                          <button
                            type="button"
                            onClick={() => onMoveTaskToStatus(todo.id, prevCol.key)}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--text)]"
                            title={`Önceki sütuna taşı: ${prevCol.label}`}
                          >
                            <ChevronLeft className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {nextCol && todo.canEdit && (
                          <button
                            type="button"
                            onClick={() => onMoveTaskToStatus(todo.id, nextCol.key)}
                            className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--text)]"
                            title={`Sonraki sütuna taşı: ${nextCol.label}`}
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <h4 className="mt-1.5 text-xs font-semibold text-[var(--text)] leading-snug">
                      {todo.title}
                    </h4>

                    {(todo.isBlocked || todo.isWaiting || todo.isOverdue) && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {todo.isOverdue && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[var(--bad-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--bad)]">
                            <AlertTriangle className="h-2.5 w-2.5" /> Gecikti
                          </span>
                        )}
                        {(todo.isBlocked || todo.isWaiting) && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                            <HourglassIcon className="h-2.5 w-2.5" />
                            {todo.isBlocked ? "Bekliyor" : "Beklemede"}
                          </span>
                        )}
                      </div>
                    )}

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
                        className="mt-2 inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--brand)]"
                      >
                        <Link2 className="h-2.5 w-2.5 shrink-0" />
                        <span className="truncate">{todo.linkedRecord.title}</span>
                      </Link>
                    )}

                    {(todo.subtaskCount ?? 0) > 0 && (
                      <div className="mt-2 space-y-0.5">
                        <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                          <span>Alt görevler</span>
                          <span>%{todo.subtaskProgressPct ?? 0}</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--muted-bg)]">
                          <div
                            className="h-full rounded-full bg-[var(--brand)]"
                            style={{ width: `${todo.subtaskProgressPct ?? 0}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {todo.tags && todo.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {todo.tags.slice(0, 2).map((t) => (
                          <span
                            key={t.id}
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] ${getTokenBadgeClass(t.colorToken)}`}
                          >
                            #{t.name}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between border-t border-[var(--line-soft)] pt-2 text-[10px] text-[var(--text-muted)]">
                      <span className="truncate max-w-28">{todo.assignee?.fullName || "Atanmamış"}</span>
                      <div className="flex items-center gap-1.5">
                        {todo.recurrenceRule && <RepeatIcon className="h-3 w-3" />}
                        {(todo.checklistProgress?.total ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <CheckSquare className="h-3 w-3" />
                            {todo.checklistProgress!.completed}/{todo.checklistProgress!.total}
                          </span>
                        )}
                        {(todo.commentCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-0.5">
                            <MessageSquareIcon className="h-3 w-3" />
                            {todo.commentCount}
                          </span>
                        )}
                        {todo.dueDate && (
                          <span
                            className={`inline-flex items-center gap-0.5 ${
                              todo.isOverdue ? "font-bold text-[var(--bad)]" : ""
                            }`}
                          >
                            <Clock className="h-3 w-3" />
                            {formatShortDateTr(todo.dueDate)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )
      })}

      {/* Yeni Durum Sütunu Ekle (Yöneticiler için) */}
      {canManageColumns && (
        <div className="w-60 shrink-0 rounded-[var(--radius-card)] border border-dashed border-[var(--line)] bg-[var(--page)] p-3">
          {addingColumn ? (
            <form onSubmit={handleAddColumn} className="space-y-2">
              <input
                type="text"
                autoFocus
                value={newColLabel}
                onChange={(e) => setNewColLabel(e.target.value)}
                placeholder="Yeni sütun adı…"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
              />
              <div className="flex justify-end gap-1">
                <button
                  type="button"
                  onClick={() => setAddingColumn(false)}
                  className="rounded px-2 py-1 text-xs text-[var(--text-muted)]"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  className="rounded bg-[var(--brand)] px-3 py-1 text-xs font-semibold text-white"
                >
                  Sütun Ekle
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setAddingColumn(true)}
              className="flex w-full items-center justify-center gap-1.5 py-2 text-xs font-semibold text-[var(--text-2)] hover:text-[var(--brand)]"
            >
              <Plus className="h-4 w-4" /> Yeni Durum Sütunu
            </button>
          )}
        </div>
      )}
    </div>
  )
}
