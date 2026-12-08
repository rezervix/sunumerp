"use client"

/**
 * Notlar & Görevler Kullanıcı Bildirim Tercihleri Bölümü
 *
 * Mevcut `components/notification-panel.tsx` (Bildirim Merkezi) içindeki Tercihler görünümüne
 * gömülür; kullanıcının 7 not/görev bildirim türünü açıp kapatmasını sağlar.
 */

import React, { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS,
  NOTES_TASKS_NOTIFICATION_META,
  type NotesTasksNotificationCategory,
  type NotesTasksNotificationPrefs,
} from "@/lib/notes-tasks/shortcutConfig"

export function NotesTasksNotificationPrefsSection() {
  const [prefs, setPrefs] = useState<NotesTasksNotificationPrefs>(
    DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS
  )
  const [loading, setLoading] = useState(true)
  const [savingKey, setSavingKey] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    fetch("/api/notes-tasks/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.notificationPrefs) {
          setPrefs({ ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS, ...json.notificationPrefs })
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const toggle = async (key: NotesTasksNotificationCategory) => {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    setSavingKey(key)
    try {
      const res = await fetch("/api/notes-tasks/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationPrefs: { [key]: next[key] } }),
      })
      if (!res.ok) {
        setPrefs(prefs)
        toast.error("Bildirim tercihi kaydedilemedi.")
      }
    } catch {
      setPrefs(prefs)
      toast.error("Bağlantı hatası.")
    } finally {
      setSavingKey(null)
    }
  }

  return (
    <div className="border-t border-[var(--line-soft)] px-3.5 py-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-[var(--text)]">Notlar & Görevler Bildirimleri</span>
        {loading && <span className="text-[10px] text-[var(--text-muted)]">Yükleniyor…</span>}
      </div>
      <div className="space-y-1.5">
        {NOTES_TASKS_NOTIFICATION_META.map((item) => (
          <label
            key={item.key}
            className="flex cursor-pointer items-start justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-1.5 text-[11px] hover:border-[var(--brand-line)]"
          >
            <div className="min-w-0">
              <div className="font-semibold text-[var(--text)]">{item.label}</div>
              <div className="text-[10px] text-[var(--text-muted)] leading-snug">{item.description}</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(prefs[item.key])}
              disabled={savingKey === item.key}
              onChange={() => toggle(item.key)}
              className="mt-1 shrink-0 accent-[var(--brand)]"
            />
          </label>
        ))}
      </div>
    </div>
  )
}
