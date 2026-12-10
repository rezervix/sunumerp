"use client"

/**
 * Doğal Dilde Görev Oluşturma Çubuğu (`AiNaturalTaskBar`)
 *
 * - Serbest Türkçe cümleden ("Ahmet'e yarın teklif hazırlat, acil") başlık, sorumlu,
 *   vade, öncelik ve etiket önerir; kullanıcı düzenleyip onaylayınca görevi oluşturur.
 * - Sorumlu eşleştirme yalnızca gerçek sistem kullanıcıları arasından yapılır;
 *   belirsizse kullanıcıya sorar (uydurma kişi oluşturmaz).
 */

import React, { useState } from "react"
import { toast } from "sonner"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import type {
  AiNaturalTaskOutput,
  MentionCandidateDTO,
  TaskPriority,
} from "@/lib/notes-tasks/types"
import { AiConsentModal } from "@/components/notes-tasks/AiConsentModal"
import { useAiAvailability } from "@/components/notes-tasks/useAiAvailability"
import { AlertTriangle, Plus, X, ZapIcon } from "./TaskIcons"

interface AiNaturalTaskBarProps {
  candidates: MentionCandidateDTO[]
  onTaskCreated: () => void
}

export function AiNaturalTaskBar({ candidates, onTaskCreated }: AiNaturalTaskBarProps) {
  const { status, showAiButtons, isDemoEnv, acceptConsent, refresh } = useAiAvailability()
  const [sentence, setSentence] = useState("")
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [suggestion, setSuggestion] = useState<AiNaturalTaskOutput | null>(null)

  // Onay öncesi düzenlenebilir alanlar
  const [title, setTitle] = useState("")
  const [assigneeId, setAssigneeId] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [priority, setPriority] = useState<TaskPriority>("medium")

  if (!showAiButtons) return null

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const handleAnalyze = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!sentence.trim()) return
    setLoading(true)
    try {
      const res = await fetch("/api/notes-tasks/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "nl_create_task", sentence: sentence.trim() }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 428 && json?.code === "CONSENT_REQUIRED") {
        setConsentOpen(true)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Görev önerisi ayrıştırılamadı.")
        return
      }
      const out = json as AiNaturalTaskOutput
      setSuggestion(out)
      setTitle(out.title)
      setAssigneeId(out.assigneeId || "")
      setDueDate(out.dueDate || "")
      setPriority(out.priority)
      refresh()
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmCreate = async () => {
    if (!title.trim()) {
      toast.error("Görev başlığı zorunludur.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/todos/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: suggestion?.description ? `<p>${suggestion.description}</p>` : null,
          assigneeId: assigneeId || null,
          dueDate: dueDate ? `${dueDate}T17:00:00.000Z` : null,
          priority,
          tagIds: suggestion?.tagIds || [],
          recordType: suggestion?.recordType || null,
          recordId: suggestion?.recordId || null,
          visibility: "workspace",
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Görev kaydedilemedi.")
        return
      }
      toast.success("Önerilen görev onaylandı ve oluşturuldu.")
      setSentence("")
      setSuggestion(null)
      onTaskCreated()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2">
      <form
        onSubmit={handleAnalyze}
        className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-2 text-xs"
      >
        <ZapIcon className="h-4 w-4 shrink-0 text-[var(--brand)]" />
        <input
          type="text"
          value={sentence}
          onChange={(e) => setSentence(e.target.value)}
          placeholder="Doğal dille görev önerisi al: ör. &quot;Burak'a yarın müşteri teklifi hazırlat, acil&quot;"
          className="min-w-60 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !sentence.trim()}
          className="rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
        >
          {loading ? "Ayrıştırılıyor…" : "Görev Öner"}
        </button>
      </form>

      {suggestion && (
        <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)] space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[var(--text)]">Önerilen Görev (Onayınızı Bekliyor)</span>
              {suggestion.isDemoSample && isDemoEnv && (
                <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                  Örnek çıktı
                </span>
              )}
            </div>
            <button type="button" onClick={() => setSuggestion(null)} className="text-[var(--text-muted)]">
              <X className="h-4 w-4" />
            </button>
          </div>

          {suggestion.assigneeAmbiguous && !assigneeId && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-3 py-2 text-[11px] text-[var(--warn)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Cümledeki sorumlu kişi sistemdeki tek bir kullanıcıyla kesin eşleşmedi — lütfen aşağıdan mevcut bir kullanıcı seçin.
              </span>
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Görev başlığı"
              className="sm:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 font-medium text-[var(--text)]"
            />
            <select
              value={assigneeId}
              onChange={(e) => setAssigneeId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-[var(--text)]"
            >
              <option value="">Sorumlu seçin…</option>
              {userCandidates.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label}
                </option>
              ))}
            </select>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-[var(--text)]"
              />
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-[var(--text)]"
              >
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {TASK_PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuggestion(null)}
              className="rounded-lg border border-[var(--line)] px-3 py-1.5 font-semibold text-[var(--text-2)]"
            >
              Reddet
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmCreate}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" /> {saving ? "Kaydediliyor…" : "Onayla ve Oluştur"}
            </button>
          </div>
        </div>
      )}

      <AiConsentModal
        open={consentOpen}
        consentText={status?.consentTextTemplate || ""}
        consentVersion={status?.consentVersion || "v1"}
        onAccept={async () => {
          const ok = await acceptConsent()
          setConsentOpen(false)
          if (ok) handleAnalyze()
        }}
        onClose={() => setConsentOpen(false)}
      />
    </div>
  )
}
