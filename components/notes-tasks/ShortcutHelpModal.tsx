"use client"

/**
 * Klavye Kısayolları Yardım ve Özelleştirme Penceresi (`?`)
 *
 * - Varsayılan Alt tabanlı kısayolları gösterir (Alt+N, Alt+G, Alt+K, Alt+/, ?).
 * - Kullanıcının istediği aksiyon için yeni tuş kombinasyonu kaydedip sıfırlamasına izin verir.
 */

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  DEFAULT_NOTES_TASKS_SHORTCUTS,
  SHORTCUT_META,
  formatKeyboardEventToShortcut,
  type NotesTasksShortcutAction,
  type NotesTasksShortcutMap,
} from "@/lib/notes-tasks/shortcutConfig"
import { X } from "@/components/tasks-workspace/TaskIcons"

interface ShortcutHelpModalProps {
  open: boolean
  shortcuts: NotesTasksShortcutMap
  onSave: (next: NotesTasksShortcutMap) => Promise<void>
  onClose: () => void
}

export function ShortcutHelpModal({
  open,
  shortcuts,
  onSave,
  onClose,
}: ShortcutHelpModalProps) {
  const [draft, setDraft] = useState<NotesTasksShortcutMap>(shortcuts)
  const [capturing, setCapturing] = useState<NotesTasksShortcutAction | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDraft(shortcuts)
    setCapturing(null)
  }, [shortcuts, open])

  useEffect(() => {
    if (!capturing || !open) return
    const handleKey = (ev: KeyboardEvent) => {
      ev.preventDefault()
      ev.stopPropagation()
      if (ev.key === "Escape") {
        setCapturing(null)
        return
      }
      const formatted = formatKeyboardEventToShortcut(ev)
      if (!formatted) {
        toast.info("Alt veya Ctrl ile bir harf/tuş kombinasyonu kullanın (ör. Alt+N).")
        return
      }
      setDraft((prev) => ({ ...prev, [capturing]: formatted }))
      setCapturing(null)
    }
    window.addEventListener("keydown", handleKey, true)
    return () => window.removeEventListener("keydown", handleKey, true)
  }, [capturing, open])

  if (!open) return null

  const handleSave = async () => {
    setSaving(true)
    try {
      await onSave(draft)
      toast.success("Klavye kısayolları kaydedildi.")
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Klavye Kısayolları & Ayarları</h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              Tarayıcı kısayollarıyla çakışmaması için Alt tabanlı varsayılanlar kullanılır; değiştirmek için tuşa tıklayın.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-2.5 text-xs">
          {SHORTCUT_META.map((item) => {
            const isRecording = capturing === item.action
            return (
              <div
                key={item.action}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text)]">{item.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{item.description}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setCapturing(isRecording ? null : item.action)}
                  className={`shrink-0 rounded-lg border px-3 py-1 font-mono text-xs font-bold transition-colors ${
                    isRecording
                      ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--brand)]"
                  }`}
                >
                  {isRecording ? "Tuşa basın…" : draft[item.action]}
                </button>
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--page)] px-5 py-3 text-xs">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_NOTES_TASKS_SHORTCUTS })}
            className="font-semibold text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            Varsayılana Sıfırla
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 font-semibold text-[var(--text-2)]"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="rounded-lg bg-[var(--brand)] px-4 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              {saving ? "Kaydediliyor…" : "Kaydet"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
