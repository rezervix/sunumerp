"use client"

/**
 * Toplantı Notu Oluşturma ve AI Özet/Aksiyon Penceresi (`MeetingNoteModal`)
 *
 * - Takvimdeki toplantı/randevu kayıtlarından tek tıkla açılır.
 * - Hazır toplantı notu şablonunu yükler, kullanıcının not veya transkript yapıştırmasını sağlar.
 * - AI mevcutsa özet, alınan kararlar ve düzenlenebilir aksiyon maddeleri önerir.
 * - Ses yükleme / konuşma-metin düğmesi yalnızca `speechToTextAvailable === true` iken görünür
 *   (sağlayıcı/anahtar yoksa gizlenir).
 */

import React, { useState } from "react"
import { toast } from "sonner"
import type { AiMeetingAssistOutput, AiSuggestedActionTask } from "@/lib/notes-tasks/types"
import { AiConsentModal } from "./AiConsentModal"
import { useAiAvailability } from "./useAiAvailability"
import { CheckCircleIcon, Plus, X, ZapIcon } from "@/components/tasks-workspace/TaskIcons"

interface MeetingNoteModalProps {
  open: boolean
  meetingId: string
  meetingTitle: string
  meetingDate: string
  meetingDescription?: string
  onClose: () => void
}

export function MeetingNoteModal({
  open,
  meetingId,
  meetingTitle,
  meetingDate,
  meetingDescription,
  onClose,
}: MeetingNoteModalProps) {
  const { status, showAiButtons, isDemoEnv, speechToTextAvailable, acceptConsent } =
    useAiAvailability()
  const [title, setTitle] = useState(`Toplantı Notu — ${meetingTitle} (${meetingDate.slice(0, 10)})`)
  const [notesText, setNotesText] = useState(
    meetingDescription
      ? `Gündem: ${meetingDescription}\n\nGörüşme Notları / Transkript:\n`
      : "Katılımcılar:\n\nGündem ve Görüşme Notları / Transkript:\n"
  )
  const [aiResult, setAiResult] = useState<AiMeetingAssistOutput | null>(null)
  const [draftActions, setDraftActions] = useState<AiSuggestedActionTask[]>([])
  const [busyAi, setBusyAi] = useState(false)
  const [saving, setSaving] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)

  if (!open) return null

  const handleAiAnalyze = async () => {
    setBusyAi(true)
    try {
      const res = await fetch("/api/notes-tasks/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "meeting_note_assist",
          meetingId,
          meetingTitle,
          transcriptOrNotes: notesText,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 428 && json?.code === "CONSENT_REQUIRED") {
        setConsentOpen(true)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Toplantı özeti çıkarılamadı.")
        return
      }
      const out = json as AiMeetingAssistOutput
      setAiResult(out)
      setDraftActions(out.actionItems || [])
    } finally {
      setBusyAi(false)
    }
  }

  const handleSaveNoteAndTasks = async (includeSelectedTasks: boolean) => {
    if (!title.trim()) {
      toast.error("Toplantı notu başlığı zorunludur.")
      return
    }
    setSaving(true)
    try {
      const summarySection = aiResult
        ? `<hr/><h3>Toplantı Özeti</h3><p>${aiResult.summary}</p>${
            aiResult.decisions.length > 0
              ? `<h4>Alınan Kararlar</h4><ul>${aiResult.decisions.map((d) => `<li>${d}</li>`).join("")}</ul>`
              : ""
          }`
        : ""
      const htmlContent = `<h2>${meetingTitle}</h2><p><strong>Tarih:</strong> ${meetingDate.slice(
        0,
        10
      )}</p><p>${notesText.replace(/\n/g, "<br/>")}</p>${summarySection}`

      const noteRes = await fetch("/api/notes/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content: htmlContent,
          folderId: "ntf1-fld-04",
          visibility: "workspace",
        }),
      })
      const createdNote = await noteRes.json().catch(() => ({}))
      if (!noteRes.ok) {
        toast.error(createdNote?.error || "Toplantı notu kaydedilemedi.")
        return
      }

      let createdCount = 0
      if (includeSelectedTasks && draftActions.length > 0 && createdNote?.id) {
        for (const act of draftActions) {
          if (!act.title.trim()) continue
          const tr = await fetch("/api/todos/from-note", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              noteId: createdNote.id,
              mode: "single",
              title: act.title.trim(),
              assigneeId: act.assigneeId || null,
              dueDate: act.dueDate ? `${act.dueDate}T17:00:00.000Z` : null,
              priority: act.priority,
            }),
          })
          if (tr.ok) createdCount++
        }
      }

      toast.success(
        createdCount > 0
          ? `Toplantı notu kaydedildi ve ${createdCount} bağlı görev oluşturuldu.`
          : "Toplantı notu Notlar çalışma alanına kaydedildi."
      )
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/45 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Toplantı Notu Oluştur</h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {meetingTitle} · {meetingDate.slice(0, 10)}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[var(--text-muted)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <label className="block space-y-1">
            <span className="font-semibold text-[var(--text)]">Not Başlığı</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-[var(--text)]"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-semibold text-[var(--text)]">Toplantı Notları veya Transkript Metni</span>
            <textarea
              rows={6}
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              placeholder="Görüşme notlarınızı veya toplantı transkriptini buraya yapıştırın…"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] p-3 text-[var(--text)]"
            />
          </label>

          {/* Ses kaydından transkripsiyon düğmesi: yalnızca STT sağlayıcı/anahtar yapılandırıldıysa gösterilir */}
          {speechToTextAvailable && (
            <div className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-[11px] text-[var(--text-2)]">
              Konuşma-metin adaptörü etkin — ses kaydı yüklenebilir.
            </div>
          )}

          {showAiButtons && (
            <div className="flex items-center justify-between rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-2">
              <span className="font-semibold text-[var(--brand)]">
                Not/transkriptten özet ve aksiyon maddesi önerisi al
              </span>
              <button
                type="button"
                disabled={busyAi}
                onClick={handleAiAnalyze}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                <ZapIcon className="h-3.5 w-3.5" /> {busyAi ? "Analiz ediliyor…" : "Özet & Aksiyon Öner"}
              </button>
            </div>
          )}

          {aiResult && (
            <div className="space-y-3 rounded-lg border border-[var(--brand-line)] bg-[var(--page)] p-3.5">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[var(--text)]">AI Toplantı Önerisi</span>
                {aiResult.isDemoSample && isDemoEnv && (
                  <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                    Örnek çıktı
                  </span>
                )}
              </div>
              <p className="text-[var(--text-2)]">{aiResult.summary}</p>
              {aiResult.decisions.length > 0 && (
                <div>
                  <div className="font-semibold text-[var(--text)]">Kararlar:</div>
                  <ul className="list-disc pl-4 text-[11px] text-[var(--text-2)]">
                    {aiResult.decisions.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {draftActions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-semibold text-[var(--text)]">
                    Önerilen Aksiyonlar ({draftActions.length})
                  </div>
                  {draftActions.map((act, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={act.title}
                        onChange={(e) =>
                          setDraftActions((prev) =>
                            prev.map((a, i) => (i === idx ? { ...a, title: e.target.value } : a))
                          )
                        }
                        className="flex-1 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setDraftActions((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-[var(--bad)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--page)] px-5 py-3 text-xs">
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
            onClick={() => handleSaveNoteAndTasks(false)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 font-semibold text-[var(--brand)]"
          >
            <CheckCircleIcon className="h-3.5 w-3.5" /> Sadece Notu Kaydet
          </button>
          {draftActions.length > 0 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSaveNoteAndTasks(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              <Plus className="h-3.5 w-3.5" /> Notu Kaydet & {draftActions.length} Görev Oluştur
            </button>
          )}
        </div>
      </div>

      <AiConsentModal
        open={consentOpen}
        consentText={status?.consentTextTemplate || ""}
        consentVersion={status?.consentVersion || "v1"}
        onAccept={async () => {
          const ok = await acceptConsent()
          setConsentOpen(false)
          if (ok) handleAiAnalyze()
        }}
        onClose={() => setConsentOpen(false)}
      />
    </div>
  )
}
