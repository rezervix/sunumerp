"use client"

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import type {
  ExtendedNoteDTO,
  ExtendedTodoDTO,
  MentionCandidateDTO,
  TaskPriority,
} from "@/lib/notes-tasks/types"
import { CheckSquare, Link2, Plus, Users, X } from "./NoteIcons"

interface NoteToTaskModalProps {
  open: boolean
  mode: "single" | "checklist_bulk"
  note: ExtendedNoteDTO | null
  initialSelectedText?: string
  initialChecklistItems?: string[]
  candidates: MentionCandidateDTO[]
  onCreated: () => void
  onClose: () => void
}

export function NoteToTaskModal({
  open,
  mode,
  note,
  initialSelectedText = "",
  initialChecklistItems = [],
  candidates,
  onCreated,
  onClose,
}: NoteToTaskModalProps) {
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [assigneeId, setAssigneeId] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [asSubtask, setAsSubtask] = useState(false)
  const [parentId, setParentId] = useState("")
  const [parentOptions, setParentOptions] = useState<ExtendedTodoDTO[]>([])
  const [selectedChecklist, setSelectedChecklist] = useState<Record<number, boolean>>({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!open || !note) return
    const cleaned = initialSelectedText.trim()
    const firstLine = cleaned.split(/\r?\n/)[0]?.slice(0, 140) || note.title
    setTitle(firstLine)
    setDescription(cleaned || `Kaynak not: ${note.title}`)
    setPriority("medium")
    setAssigneeId("")
    setDueDate("")
    setAsSubtask(false)
    setParentId("")

    const map: Record<number, boolean> = {}
    initialChecklistItems.forEach((_item, idx) => {
      map[idx] = true
    })
    setSelectedChecklist(map)

    fetch("/api/todos/workspace?take=80")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) {
          setParentOptions(json.data.filter((t: ExtendedTodoDTO) => !t.parentId && !t.isDeleted))
        }
      })
      .catch(() => {})
  }, [open, note, initialSelectedText, initialChecklistItems])

  if (!open || !note) return null

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (mode === "single" && !title.trim()) {
      toast.error("Görev başlığı zorunludur.")
      return
    }
    const chosenItems = initialChecklistItems.filter((_, idx) => selectedChecklist[idx])
    if (mode === "checklist_bulk" && chosenItems.length === 0) {
      toast.error("En az bir kontrol listesi maddesi seçin.")
      return
    }
    if (asSubtask && !parentId) {
      toast.error("Alt görev olarak eklemek için bir üst görev seçin.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/todos/from-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteId: note.id,
          mode,
          title: mode === "single" ? title.trim() : undefined,
          description: mode === "single" ? description.trim() : undefined,
          items: mode === "checklist_bulk" ? chosenItems : undefined,
          priority,
          assigneeId: assigneeId || null,
          dueDate: dueDate || null,
          parentId: asSubtask ? parentId : null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Görev oluşturulamadı.")
        return
      }
      toast.success(
        mode === "checklist_bulk"
          ? `${json.count} adet görev nottan oluşturuldu.`
          : "Nottan görev oluşturuldu ve çift yönlü bağlandı."
      )
      onCreated()
      onClose()
    } catch {
      toast.error("Görev oluşturulurken hata oluştu.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4 w-4 text-[var(--brand)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">
              {mode === "checklist_bulk"
                ? "Kontrol Listesini Toplu Göreve Çevir"
                : "Nottan Yeni Görev Oluştur"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
          {/* Nottan Devralınan Bilgiler Özeti */}
          <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 space-y-1">
            <div className="font-semibold text-[var(--brand)]">Kaynak Not: {note.title}</div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-2)]">
              {note.linkedRecord && (
                <span className="inline-flex items-center gap-1">
                  <Link2 className="h-3 w-3 text-[var(--brand)]" />
                  Bağlı kayıt devralınır: <strong>{note.linkedRecord.title}</strong>
                </span>
              )}
              <span className="inline-flex items-center gap-1">
                <Users className="h-3 w-3 text-[var(--brand)]" />
                {note.followerCount ?? 0} not takipçisi göreve aktarılır
              </span>
            </div>
          </div>

          {mode === "single" ? (
            <>
              <div className="space-y-1">
                <label className="font-medium text-[var(--text-2)]">Görev Başlığı *</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="font-medium text-[var(--text-2)]">Açıklama</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label className="font-medium text-[var(--text-2)]">
                Göreve Dönüştürülecek Maddeler ({Object.values(selectedChecklist).filter(Boolean).length}/{initialChecklistItems.length})
              </label>
              <div className="max-h-44 overflow-y-auto divide-y divide-[var(--line-soft)] rounded-lg border border-[var(--line)] bg-[var(--page)]">
                {initialChecklistItems.map((item, idx) => (
                  <label key={idx} className="flex items-center gap-2 px-3 py-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedChecklist[idx])}
                      onChange={(e) =>
                        setSelectedChecklist((prev) => ({ ...prev, [idx]: e.target.checked }))
                      }
                    />
                    <span className="text-[var(--text)]">{item}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Öncelik</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {TASK_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Sorumlu</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
              >
                <option value="">Ben / Seçilmedi</option>
                {userCandidates.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Bitiş Tarihi</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
              />
            </div>
          </div>

          <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-3 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-[var(--text)]">
              <input
                type="checkbox"
                checked={asSubtask}
                onChange={(e) => setAsSubtask(e.target.checked)}
              />
              Mevcut bir görevin alt görevi olarak ekle
            </label>
            {asSubtask && (
              <select
                value={parentId}
                onChange={(e) => setParentId(e.target.value)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs text-[var(--text)]"
              >
                <option value="">Üst görev seçin…</option>
                {parentOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--line-soft)] bg-[var(--page)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs text-[var(--text-2)]"
          >
            Vazgeç
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {submitting
              ? "Oluşturuluyor…"
              : mode === "checklist_bulk"
                ? "Seçilenleri Göreve Çevir"
                : "Görevi Oluştur"}
          </button>
        </div>
      </form>
    </div>
  )
}
