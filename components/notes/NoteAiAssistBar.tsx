"use client"

/**
 * Not Editörü Yapay Zeka Öneri Çubuğu (`NoteAiAssistBar`)
 *
 * - "Özetle" ve "Aksiyon Maddelerini Çıkar" düğmeleri (API anahtarı/demo yoksa tamamen GİZLİ).
 * - Hiçbir çıktıyı otomatik uygulamaz: özet kullanıcı onayıyla notun altına eklenir,
 *   aksiyon maddeleri düzenlenebilir "Önerilen Görevler" listesinde tekil/toplu onaylanır.
 * - Gizli/özel notlar için açık gönderim onayı ister.
 */

import React, { useState } from "react"
import { toast } from "sonner"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import type {
  AiExtractActionsOutput,
  AiNoteSummaryOutput,
  AiSuggestedActionTask,
  MentionCandidateDTO,
  TaskPriority,
} from "@/lib/notes-tasks/types"
import { AiConsentModal } from "@/components/notes-tasks/AiConsentModal"
import { useAiAvailability } from "@/components/notes-tasks/useAiAvailability"
import { CheckCircleIcon, Plus, X, ZapIcon } from "@/components/tasks-workspace/TaskIcons"

interface NoteAiAssistBarProps {
  noteId: string
  isConfidentialOrPrivate: boolean
  candidates: MentionCandidateDTO[]
  onAppendSummaryToNote: (summaryHtml: string) => void
  onTasksCreated: () => void
}

export function NoteAiAssistBar({
  noteId,
  isConfidentialOrPrivate,
  candidates,
  onAppendSummaryToNote,
  onTasksCreated,
}: NoteAiAssistBarProps) {
  const { status, showAiButtons, isDemoEnv, acceptConsent, refresh } = useAiAvailability()
  const [busy, setBusy] = useState<"summarize" | "actions" | null>(null)
  const [consentOpen, setConsentOpen] = useState(false)
  const [pendingAction, setPendingAction] = useState<"summarize" | "actions" | null>(null)
  const [allowConfidential, setAllowConfidential] = useState(false)
  const [needsConfConfirm, setNeedsConfConfirm] = useState(false)

  // Özet önerisi durumu
  const [summaryOut, setSummaryOut] = useState<AiNoteSummaryOutput | null>(null)
  const [editableSummary, setEditableSummary] = useState("")

  // Önerilen görevler listesi
  const [actionsOut, setActionsOut] = useState<AiExtractActionsOutput | null>(null)
  const [draftActions, setDraftActions] = useState<AiSuggestedActionTask[]>([])
  const [creatingIdx, setCreatingIdx] = useState<number | "all" | null>(null)

  if (!showAiButtons) return null

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const runAssist = async (kind: "summarize" | "actions", forceConfidential = false) => {
    if (isConfidentialOrPrivate && !allowConfidential && !forceConfidential) {
      setPendingAction(kind)
      setNeedsConfConfirm(true)
      return
    }
    setBusy(kind)
    setNeedsConfConfirm(false)
    try {
      const res = await fetch("/api/notes-tasks/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: kind === "summarize" ? "note_summarize" : "note_extract_actions",
          noteId,
          allowConfidentialSend: allowConfidential || forceConfidential,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 428 && json?.code === "CONSENT_REQUIRED") {
        setPendingAction(kind)
        setConsentOpen(true)
        return
      }
      if (res.status === 403 && json?.code === "CONFIDENTIAL_AI_CONFIRM_REQUIRED") {
        setPendingAction(kind)
        setNeedsConfConfirm(true)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Yapay zeka önerisi alınamadı.")
        return
      }
      if (kind === "summarize") {
        const out = json as AiNoteSummaryOutput
        setSummaryOut(out)
        const bullets = out.keyPoints.length > 0 ? `\n• ${out.keyPoints.join("\n• ")}` : ""
        setEditableSummary(`${out.summary}${bullets}`)
      } else {
        const out = json as AiExtractActionsOutput
        setActionsOut(out)
        setDraftActions(out.items || [])
      }
      refresh()
    } finally {
      setBusy(null)
    }
  }

  const handleApplySummary = () => {
    if (!editableSummary.trim()) return
    const lines = editableSummary
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
    const html = `<hr/><h3>Yapay Zeka Özet Önerisi</h3>${lines
      .map((l) => (l.startsWith("•") ? `<p>${l}</p>` : `<p>${l}</p>`))
      .join("")}`
    onAppendSummaryToNote(html)
    setSummaryOut(null)
    toast.success("Özet notun altına eklendi (Kaydet ile kalıcı hâle getirin).")
  }

  const handleCreateSingleTask = async (idx: number) => {
    const item = draftActions[idx]
    if (!item || !item.title.trim()) return
    setCreatingIdx(idx)
    try {
      const res = await fetch("/api/todos/from-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          noteId,
          mode: "single",
          title: item.title.trim(),
          description: item.description || undefined,
          assigneeId: item.assigneeId || null,
          dueDate: item.dueDate ? `${item.dueDate}T17:00:00.000Z` : null,
          priority: item.priority,
        }),
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        toast.error(j?.error || "Görev oluşturulamadı.")
        return
      }
      toast.success(`"${item.title}" nota bağlı görev olarak oluşturuldu.`)
      setDraftActions((prev) => prev.filter((_, i) => i !== idx))
      onTasksCreated()
    } finally {
      setCreatingIdx(null)
    }
  }

  const handleApproveAll = async () => {
    if (draftActions.length === 0) return
    setCreatingIdx("all")
    let ok = 0
    try {
      for (const item of draftActions) {
        if (!item.title.trim()) continue
        const res = await fetch("/api/todos/from-note", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            noteId,
            mode: "single",
            title: item.title.trim(),
            description: item.description || undefined,
            assigneeId: item.assigneeId || null,
            dueDate: item.dueDate ? `${item.dueDate}T17:00:00.000Z` : null,
            priority: item.priority,
          }),
        })
        if (res.ok) ok++
      }
      toast.success(`${ok} önerilen görev nota bağlı olarak oluşturuldu.`)
      setDraftActions([])
      setActionsOut(null)
      onTasksCreated()
    } finally {
      setCreatingIdx(null)
    }
  }

  return (
    <div className="space-y-2.5">
      {/* AI Düğme Şeridi */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 font-bold text-[var(--brand)]">
            <ZapIcon className="h-3.5 w-3.5" /> AI Yardımcısı
          </span>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => runAssist("summarize")}
            className="rounded-md border border-[var(--brand-line)] bg-[var(--bg)] px-2.5 py-1 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)] disabled:opacity-50"
          >
            {busy === "summarize" ? "Özetleniyor…" : "Özetle"}
          </button>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => runAssist("actions")}
            className="rounded-md border border-[var(--brand-line)] bg-[var(--bg)] px-2.5 py-1 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)] disabled:opacity-50"
          >
            {busy === "actions" ? "Çıkarılıyor…" : "Aksiyon Maddelerini Çıkar"}
          </button>
        </div>
        <span className="text-[10px] text-[var(--text-muted)]">
          Günlük kalan kota: {status?.quotaRemainingToday ?? 0}/{status?.dailyQuotaPerUser ?? 0}
        </span>
      </div>

      {/* Gizli / Özel Not Açık Gönderim Onayı */}
      {needsConfConfirm && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-3 py-2 text-xs text-[var(--warn)]">
          <span>
            Bu not <strong>gizli/özel</strong> işaretli. Kişisel veriler maskelenerek yapay zekaya gönderilsin mi?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNeedsConfConfirm(false)}
              className="rounded border border-[var(--warn)] px-2 py-1 text-[11px] font-semibold"
            >
              İptal
            </button>
            <button
              type="button"
              onClick={() => {
                setAllowConfidential(true)
                if (pendingAction) runAssist(pendingAction, true)
              }}
              className="rounded bg-[var(--warn)] px-2.5 py-1 text-[11px] font-semibold text-white"
            >
              Onayla ve Gönder
            </button>
          </div>
        </div>
      )}

      {/* Özet Önerisi Kartı (Kullanıcı Onaylamadan Nota Yazılmaz) */}
      {summaryOut && (
        <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[var(--text)]">Özet Önerisi</span>
              {summaryOut.isDemoSample && isDemoEnv && (
                <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                  Örnek çıktı
                </span>
              )}
              {summaryOut.maskedPiiCount > 0 && (
                <span className="text-[10px] text-[var(--text-muted)]">
                  ({summaryOut.maskedPiiCount} kişisel veri maskelendi)
                </span>
              )}
            </div>
            <button type="button" onClick={() => setSummaryOut(null)} className="p-0.5 text-[var(--text-muted)]">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            rows={4}
            value={editableSummary}
            onChange={(e) => setEditableSummary(e.target.value)}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] p-2.5 text-xs text-[var(--text)]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSummaryOut(null)}
              className="rounded-lg border border-[var(--line)] px-3 py-1 font-semibold text-[var(--text-2)]"
            >
              Reddet
            </button>
            <button
              type="button"
              onClick={handleApplySummary}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1 font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              <CheckCircleIcon className="h-3.5 w-3.5" /> Notun Altına Ekle
            </button>
          </div>
        </div>
      )}

      {/* Önerilen Görevler Listesi (Düzenlenebilir + Tekil / Toplu Onay / Ret) */}
      {actionsOut && draftActions.length > 0 && (
        <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)] space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[var(--text)]">
                Önerilen Görevler ({draftActions.length})
              </span>
              {actionsOut.isDemoSample && isDemoEnv && (
                <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                  Örnek çıktı
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActionsOut(null)
                  setDraftActions([])
                }}
                className="rounded-lg border border-[var(--line)] px-2.5 py-1 font-semibold text-[var(--text-2)]"
              >
                Tümünü Reddet
              </button>
              <button
                type="button"
                disabled={creatingIdx !== null}
                onClick={handleApproveAll}
                className="rounded-lg bg-[var(--brand)] px-3 py-1 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                {creatingIdx === "all" ? "Oluşturuluyor…" : "Toplu Onayla"}
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {draftActions.map((item, idx) => (
              <div
                key={idx}
                className="grid gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 sm:grid-cols-12"
              >
                <input
                  type="text"
                  value={item.title}
                  onChange={(e) =>
                    setDraftActions((prev) =>
                      prev.map((a, i) => (i === idx ? { ...a, title: e.target.value } : a))
                    )
                  }
                  className="sm:col-span-5 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs font-medium"
                />
                <select
                  value={item.assigneeId || ""}
                  onChange={(e) =>
                    setDraftActions((prev) =>
                      prev.map((a, i) =>
                        i === idx ? { ...a, assigneeId: e.target.value || null } : a
                      )
                    )
                  }
                  className="sm:col-span-2 rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-1 text-xs"
                >
                  <option value="">Sorumlu…</option>
                  {userCandidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={item.dueDate || ""}
                  onChange={(e) =>
                    setDraftActions((prev) =>
                      prev.map((a, i) => (i === idx ? { ...a, dueDate: e.target.value || null } : a))
                    )
                  }
                  className="sm:col-span-2 rounded border border-[var(--line)] bg-[var(--bg)] px-1.5 py-1 text-xs"
                />
                <select
                  value={item.priority}
                  onChange={(e) =>
                    setDraftActions((prev) =>
                      prev.map((a, i) =>
                        i === idx ? { ...a, priority: e.target.value as TaskPriority } : a
                      )
                    )
                  }
                  className="sm:col-span-1 rounded border border-[var(--line)] bg-[var(--bg)] px-1 py-1 text-xs"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {TASK_PRIORITY_LABELS[p]}
                    </option>
                  ))}
                </select>
                <div className="sm:col-span-2 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    disabled={creatingIdx !== null}
                    onClick={() => handleCreateSingleTask(idx)}
                    className="inline-flex items-center gap-0.5 rounded bg-[var(--brand)] px-2 py-1 text-[11px] font-semibold text-white"
                  >
                    <Plus className="h-3 w-3" /> Oluştur
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraftActions((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--bad)]"
                    title="Reddet"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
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
          if (ok && pendingAction) runAssist(pendingAction)
        }}
        onClose={() => setConsentOpen(false)}
      />
    </div>
  )
}
