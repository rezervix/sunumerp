"use client"

import React, { useMemo } from "react"
import { AlertTriangle, GitMerge, RefreshCw, Save, X } from "lucide-react"
import { computeLineDiff } from "@/lib/notes-tasks/diffHelper"
import { htmlToPlainText } from "@/lib/notes-tasks/htmlSanitizer"
import type { NoteVersionConflictPayload } from "@/lib/notes-tasks/types"

interface NoteConflictModalProps {
  open: boolean
  localTitle: string
  localContent: string
  localVersion: number
  serverNote: NoteVersionConflictPayload["serverNote"] | null
  onUseServer: () => void
  onMergeBoth: () => void
  onOverwriteServer: () => void
  onClose: () => void
}

export function NoteConflictModal({
  open,
  localTitle,
  localContent,
  localVersion,
  serverNote,
  onUseServer,
  onMergeBoth,
  onOverwriteServer,
  onClose,
}: NoteConflictModalProps) {
  const diff = useMemo(() => {
    if (!serverNote) return null
    return computeLineDiff(htmlToPlainText(serverNote.content), htmlToPlainText(localContent))
  }, [serverNote, localContent])

  if (!open || !serverNote) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] bg-[var(--warn-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2.5 text-[var(--warn)]">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">
                Sürüm Çakışması Algılandı (v{localVersion} → v{serverNote.version})
              </h3>
              <p className="text-xs text-[var(--text-2)]">
                {serverNote.lastEditedByName || "Başka bir kullanıcı"} bu notu{" "}
                {new Date(serverNote.updatedAt).toLocaleString("tr-TR")} tarihinde güncelledi.
                Veri kaybı olmaması için aşağıdan nasıl devam edeceğinizi seçin.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          <div className="flex flex-col rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3">
            <div className="mb-2 flex items-center justify-between border-b border-[var(--line-soft)] pb-1.5">
              <span className="text-xs font-semibold text-[var(--brand)]">
                Sunucudaki Güncel Sürüm (v{serverNote.version})
              </span>
            </div>
            <div className="mb-1 text-xs font-semibold text-[var(--text)]">{serverNote.title}</div>
            <pre className="flex-1 whitespace-pre-wrap break-words text-xs text-[var(--text-2)] font-sans">
              {htmlToPlainText(serverNote.content)}
            </pre>
          </div>

          <div className="flex flex-col rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--bg)] p-3">
            <div className="mb-2 flex items-center justify-between border-b border-[var(--line-soft)] pb-1.5">
              <span className="text-xs font-semibold text-[var(--text)]">
                Senin Yerel Taslağın (v{localVersion} tabanlı)
              </span>
            </div>
            <div className="mb-1 text-xs font-semibold text-[var(--text)]">{localTitle}</div>
            <pre className="flex-1 whitespace-pre-wrap break-words text-xs text-[var(--text-2)] font-sans">
              {htmlToPlainText(localContent)}
            </pre>
          </div>

          {diff && (
            <div className="md:col-span-2 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text)]">Satır Bazlı Fark Özeti</span>
                <span className="text-[var(--text-muted)]">
                  +{diff.addedCount} eklenen · -{diff.removedCount} kaldırılan
                </span>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] font-mono text-xs">
                {diff.lines.map((line, idx) => (
                  <div
                    key={idx}
                    className={`px-2.5 py-0.5 whitespace-pre-wrap break-words ${
                      line.type === "add"
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : line.type === "remove"
                          ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                          : "text-[var(--text-muted)]"
                    }`}
                  >
                    <span className="mr-2 inline-block w-3 select-none">
                      {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                    </span>
                    {line.text || " "}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--line-soft)] bg-[var(--page)] px-5 py-3">
          <button
            type="button"
            onClick={onUseServer}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--muted-bg)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Sunucu Sürümünü Yükle
          </button>
          <button
            type="button"
            onClick={onMergeBoth}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
          >
            <GitMerge className="h-3.5 w-3.5" />
            İkisini Birleştir
          </button>
          <button
            type="button"
            onClick={onOverwriteServer}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
          >
            <Save className="h-3.5 w-3.5" />
            Kendi Sürümümle Kaydet
          </button>
        </div>
      </div>
    </div>
  )
}
