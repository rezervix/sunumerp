"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ExternalLink,
  FileText,
  Lock,
  Pin,
  Plus,
  Search,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import { htmlToPlainText, sanitizeNoteHtml } from "@/lib/notes-tasks/htmlSanitizer"
import type { ExtendedNoteDTO, LinkableRecordType } from "@/lib/notes-tasks/types"
import { getTokenBadgeClass } from "./noteThemeHelpers"

export interface RecordNotesPanelProps {
  recordType: LinkableRecordType
  recordId: string
  recordTitle?: string
  compact?: boolean
  onOpenFullNote?: (noteId: string) => void
}

/**
 * Kayıt Bazlı İletişim Günlüğü ve Notlar Paneli (Yeniden Kullanılabilir Bileşen)
 *
 * Herhangi bir ERP kayıt detay sayfasına (müşteri, araç, sipariş, rezervasyon,
 * tedarikçi, iş emri vb.) doğrudan yerleştirilebilir.
 * Faz 2'de hazırlanmıştır; diğer ekranlara yerleştirme Faz 5'te yapılacaktır.
 */
export function RecordNotesPanel({
  recordType,
  recordId,
  recordTitle,
  compact = false,
  onOpenFullNote,
}: RecordNotesPanelProps) {
  const { hasPermission, isSuperAdmin } = useAuth()
  const canRead = isSuperAdmin || hasPermission("notes", "read")
  const canCreate = isSuperAdmin || hasPermission("notes", "create")

  const [notes, setNotes] = useState<ExtendedNoteDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [expandedId, setExpandedId] = useState<string | null>(null)

  // Hızlı not ekleme formu
  const [showAdd, setShowAdd] = useState(false)
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [isConfidential, setIsConfidential] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const loadNotes = useCallback(async () => {
    if (!canRead || !recordType || !recordId) {
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        recordType,
        recordId,
        take: "50",
      })
      if (query.trim()) params.set("q", query.trim())
      const res = await fetch(`/api/notes/workspace?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || "Kayıt notları yüklenemedi.")
        setNotes([])
        return
      }
      setNotes(Array.isArray(json?.data) ? json.data : [])
    } catch {
      setError("Notlar alınırken bağlantı hatası oluştu.")
    } finally {
      setLoading(false)
    }
  }, [canRead, recordType, recordId, query])

  useEffect(() => {
    const timer = setTimeout(loadNotes, 150)
    return () => clearTimeout(timer)
  }, [loadNotes])

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !content.trim()) {
      toast.error("Başlık ve not içeriği zorunludur.")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/notes/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          content: `<p>${content.trim().replace(/\n/g, "<br />")}</p>`,
          contentFormat: "rich_text",
          recordType,
          recordId,
          visibility: isConfidential ? "private" : "workspace",
          isConfidential,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Not eklenemedi.")
        return
      }
      setTitle("")
      setContent("")
      setIsConfidential(false)
      setShowAdd(false)
      toast.success("Kayıt notu eklendi.")
      await loadNotes()
    } catch {
      toast.error("Not eklenirken hata oluştu.")
    } finally {
      setSubmitting(false)
    }
  }

  if (!canRead) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 text-xs text-[var(--text-muted)]">
        Bu kaydın notlarını görüntüleme yetkiniz bulunmamaktadır.
      </div>
    )
  }

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)] overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-3">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 text-[var(--brand)]" />
          <div>
            <h4 className="text-sm font-semibold text-[var(--text)]">
              Kayıt Notları & İletişim Günlüğü
            </h4>
            {recordTitle && (
              <p className="text-[11px] text-[var(--text-muted)]">{recordTitle}</p>
            )}
          </div>
          <span className="rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-2)]">
            {notes.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Notlarda ara…"
              className="w-36 sm:w-44 rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-7 pr-2 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
            />
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowAdd((s) => !s)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Hızlı Not
            </button>
          )}
        </div>
      </div>

      {showAdd && canCreate && (
        <form
          onSubmit={handleQuickCreate}
          className="border-b border-[var(--line-soft)] bg-[var(--brand-soft)] p-4 space-y-2.5"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Not başlığı…"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-medium text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
          />
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            rows={compact ? 2 : 3}
            placeholder="Görüşme özeti, operasyon notu… (@kullanıcı veya #etiket ekleyebilirsiniz)"
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none resize-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-[var(--text-2)] cursor-pointer">
              <input
                type="checkbox"
                checked={isConfidential}
                onChange={(e) => setIsConfidential(e.target.checked)}
              />
              <Lock className="h-3 w-3 text-[var(--bad)]" />
              Gizli not (sadece ben / paylaşılanlar)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text-2)]"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim() || !content.trim()}
                className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                {submitting ? "Kaydediliyor…" : "Notu Ekle"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className={compact ? "max-h-72 overflow-y-auto" : "max-h-[420px] overflow-y-auto"}>
        {loading ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">Notlar yükleniyor…</div>
        ) : error ? (
          <div className="p-5 text-center text-xs text-[var(--bad)]">{error}</div>
        ) : notes.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Bu kayda bağlı not bulunmuyor. İlk notu &ldquo;Hızlı Not&rdquo; ile ekleyebilirsiniz.
          </div>
        ) : (
          <div className="divide-y divide-[var(--line-soft)]">
            {notes.map((n) => {
              const isExpanded = expandedId === n.id
              return (
                <div key={n.id} className="p-3.5 hover:bg-[var(--page)] transition-colors">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {n.isPinned && <Pin className="h-3 w-3 shrink-0 text-[var(--brand)]" />}
                        {n.isConfidential && <Lock className="h-3 w-3 shrink-0 text-[var(--bad)]" />}
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : n.id)}
                          className="text-left text-xs font-semibold text-[var(--text)] hover:text-[var(--brand)] truncate"
                        >
                          {n.title}
                        </button>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                        <span>{n.author?.fullName || "Kullanıcı"}</span>
                        <span>·</span>
                        <span>{new Date(n.updatedAt).toLocaleString("tr-TR")}</span>
                        <span>·</span>
                        <span>v{n.version}</span>
                        {n.tags?.map((t) => (
                          <span
                            key={t.id}
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] ${getTokenBadgeClass(t.colorToken)}`}
                          >
                            #{t.name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : n.id)}
                        className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
                        title={isExpanded ? "Daralt" : "İçeriği aç"}
                      >
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                      {onOpenFullNote ? (
                        <button
                          type="button"
                          onClick={() => onOpenFullNote(n.id)}
                          className="rounded-lg p-1 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                          title="Notlar ekranında aç"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <Link
                          href={`/dashboard/notes?id=${encodeURIComponent(n.id)}`}
                          className="rounded-lg p-1 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                          title="Notlar ekranında aç"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>

                  {isExpanded ? (
                    <div
                      className="mt-2.5 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] p-3 text-xs leading-relaxed text-[var(--text)] [&_h2]:font-semibold [&_ul]:list-disc [&_ul]:pl-4 [&_ol]:list-decimal [&_ol]:pl-4"
                      dangerouslySetInnerHTML={{
                        __html: sanitizeNoteHtml(n.content, n.contentFormat),
                      }}
                    />
                  ) : (
                    <p className="mt-1.5 text-xs text-[var(--text-2)] line-clamp-2">
                      {htmlToPlainText(n.content)}
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
