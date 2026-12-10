"use client"

/**
 * İlk Kullanım Açık Rıza / Bilgilendirme Penceresi (`AiConsentModal`)
 *
 * Metin veritabanındaki `NotesTasksAiConfig.consentTextTemplate` alanından gelir.
 */

import React, { useState } from "react"
import { Shield, X } from "@/components/tasks-workspace/TaskIcons"

interface AiConsentModalProps {
  open: boolean
  consentText: string
  consentVersion: string
  onAccept: () => Promise<void | boolean>
  onClose: () => void
}

export function AiConsentModal({
  open,
  consentText,
  consentVersion,
  onAccept,
  onClose,
}: AiConsentModalProps) {
  const [checked, setChecked] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const handleConfirm = async () => {
    if (!checked) return
    setSubmitting(true)
    try {
      await onAccept()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
      <div className="w-full max-w-lg rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--brand)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">
              Yapay Zeka Yardımcısı — Kullanım Bilgilendirmesi ({consentVersion})
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-[var(--text-2)]">
          <div className="rounded-lg border border-[var(--line)] bg-[var(--page)] p-3.5 leading-relaxed whitespace-pre-wrap">
            {consentText}
          </div>

          <ul className="space-y-1 text-[11px] text-[var(--text-muted)]">
            <li>• Kişisel veriler (TC kimlik, telefon, e-posta, IBAN) gönderim öncesinde maskelenir.</li>
            <li>• Gizli veya özel işaretli notlar siz ayrıca onaylamadıkça işlenmez.</li>
            <li>• Üretilen her sonuç yalnızca öneridir; onayınız olmadan nota veya göreve yazılmaz.</li>
          </ul>

          <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 text-xs font-medium text-[var(--text)]">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 accent-[var(--brand)]"
            />
            <span>Yukarıdaki bilgilendirme metnini okudum ve yapay zeka öneri yardımcısını kullanmayı onaylıyorum.</span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--page)] px-5 py-3 text-xs">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 font-semibold text-[var(--text-2)]"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={!checked || submitting}
            onClick={handleConfirm}
            className="rounded-lg bg-[var(--brand)] px-4 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-40"
          >
            {submitting ? "Kaydediliyor…" : "Onayla ve Devam Et"}
          </button>
        </div>
      </div>
    </div>
  )
}
