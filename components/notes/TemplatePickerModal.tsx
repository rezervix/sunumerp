"use client"

import React, { useEffect, useMemo, useState } from "react"
import { BookTemplate, Globe, Lock, Plus, Search, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import { renderNoteTemplate } from "@/lib/notes-tasks/constants"
import { htmlToPlainText } from "@/lib/notes-tasks/htmlSanitizer"
import type {
  ExtendedNoteDTO,
  NoteTemplateDTO,
  ResolvedRecordSummary,
} from "@/lib/notes-tasks/types"
import { RecordPickerControl } from "./RecordPickerControl"

interface TemplatePickerModalProps {
  open: boolean
  currentUserFullName: string
  defaultFolderId?: string | null
  initialRecord?: ResolvedRecordSummary | null
  onNoteCreated: (note: ExtendedNoteDTO) => void
  onClose: () => void
}

export function TemplatePickerModal({
  open,
  currentUserFullName,
  defaultFolderId = null,
  initialRecord = null,
  onNoteCreated,
  onClose,
}: TemplatePickerModalProps) {
  const [templates, setTemplates] = useState<NoteTemplateDTO[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<NoteTemplateDTO | null>(null)
  const [variables, setVariables] = useState<Record<string, string>>({})
  const [linkedRecord, setLinkedRecord] = useState<ResolvedRecordSummary | null>(initialRecord)
  const [applying, setApplying] = useState(false)

  useEffect(() => {
    if (!open) return
    setLinkedRecord(initialRecord)
    let active = true
    setLoading(true)
    fetch("/api/notes/templates")
      .then((r) => r.json())
      .then((json) => {
        if (!active) return
        const list: NoteTemplateDTO[] = Array.isArray(json?.data) ? json.data : []
        setTemplates(list)
        if (list.length > 0 && !selected) {
          selectTemplate(list[0], initialRecord)
        }
      })
      .catch(() => toast.error("Şablonlar yüklenemedi."))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const selectTemplate = (tpl: NoteTemplateDTO, rec: ResolvedRecordSummary | null = linkedRecord) => {
    setSelected(tpl)
    const defaults: Record<string, string> = {
      tarih: new Date().toLocaleDateString("tr-TR"),
      hazirlayan: currentUserFullName || "",
      kayit_no: rec?.code || (rec ? rec.recordId.slice(0, 8) : ""),
      musteri_adi: rec?.recordType === "customer" ? rec.title : "",
      plaka: rec?.recordType === "vehicle" ? rec.code || rec.title : "",
    }
    const next: Record<string, string> = {}
    for (const v of tpl.variables) {
      next[v.key] = defaults[v.key] || v.defaultValue || ""
    }
    setVariables(next)
  }

  const handleRecordChange = (rec: ResolvedRecordSummary | null) => {
    setLinkedRecord(rec)
    if (!rec) return
    setVariables((prev) => ({
      ...prev,
      kayit_no: rec.code || rec.recordId.slice(0, 8),
      ...(rec.recordType === "customer" ? { musteri_adi: rec.title } : {}),
      ...(rec.recordType === "vehicle" ? { plaka: rec.code || rec.title } : {}),
    }))
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return templates
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        (t.description || "").toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    )
  }, [templates, query])

  const preview = useMemo(() => {
    if (!selected) return null
    return renderNoteTemplate(selected, variables)
  }, [selected, variables])

  const handleApply = async () => {
    if (!selected) return
    setApplying(true)
    try {
      const res = await fetch("/api/notes/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "apply",
          templateId: selected.id,
          variables,
          folderId: defaultFolderId ?? selected.defaultFolderId,
          recordType: linkedRecord?.recordType ?? null,
          recordId: linkedRecord?.recordId ?? null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Şablondan not oluşturulamadı.")
        return
      }
      if (json?.note) {
        toast.success("Şablondan yeni not oluşturuldu.")
        onNoteCreated(json.note)
        onClose()
      }
    } catch {
      toast.error("Şablon uygulanırken hata oluştu.")
    } finally {
      setApplying(false)
    }
  }

  const handleDeleteTemplate = async (tpl: NoteTemplateDTO) => {
    if (tpl.isSystem) return
    try {
      const res = await fetch(`/api/notes/templates?id=${encodeURIComponent(tpl.id)}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        toast.error(j?.error || "Şablon silinemedi.")
        return
      }
      const next = templates.filter((t) => t.id !== tpl.id)
      setTemplates(next)
      if (selected?.id === tpl.id) setSelected(next[0] ?? null)
      toast.success("Şablon silindi.")
    } catch {
      toast.error("Şablon silinirken hata oluştu.")
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <BookTemplate className="h-4 w-4 text-[var(--brand)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">Şablondan Yeni Not Oluştur</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 overflow-hidden md:grid-cols-12">
          {/* Sol: Şablon Listesi */}
          <div className="flex flex-col border-b border-[var(--line-soft)] bg-[var(--page)] p-3 md:col-span-5 md:border-b-0 md:border-r overflow-hidden">
            <div className="relative mb-2.5">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Şablon ara…"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-8 pr-2.5 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5">
              {loading ? (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">Yükleniyor…</div>
              ) : filtered.length === 0 ? (
                <div className="py-6 text-center text-xs text-[var(--text-muted)]">Şablon bulunamadı.</div>
              ) : (
                filtered.map((tpl) => {
                  const isSel = selected?.id === tpl.id
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => selectTemplate(tpl)}
                      className={`cursor-pointer rounded-[var(--radius-control)] border p-2.5 transition-colors ${
                        isSel
                          ? "border-[var(--brand-line)] bg-[var(--brand-soft)]"
                          : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--muted-bg)]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text)]">{tpl.name}</span>
                        <div className="flex items-center gap-1">
                          <span className="inline-flex items-center gap-0.5 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                            {tpl.defaultVisibility === "private" ? (
                              <>
                                <Lock className="h-2.5 w-2.5" /> Kişisel
                              </>
                            ) : (
                              <>
                                <Globe className="h-2.5 w-2.5" /> Ortak
                              </>
                            )}
                          </span>
                          {!tpl.isSystem && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteTemplate(tpl)
                              }}
                              className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                              title="Şablonu sil"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      {tpl.description && (
                        <p className="mt-1 text-[11px] text-[var(--text-muted)] line-clamp-2">
                          {tpl.description}
                        </p>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Sağ: Parametreler ve Önizleme */}
          <div className="flex flex-col md:col-span-7 overflow-y-auto p-4 space-y-4">
            {!selected ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Devam etmek için bir şablon seçin.
              </div>
            ) : (
              <>
                <div>
                  <div className="mb-1 text-xs font-semibold text-[var(--text)]">
                    Bağlı Kayıt (Parametreleri Otomatik Doldurur)
                  </div>
                  <RecordPickerControl value={linkedRecord} onChange={handleRecordChange} />
                </div>

                {selected.variables.length > 0 && (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {selected.variables.map((v) => (
                      <div key={v.key} className="space-y-1">
                        <label className="text-[11px] font-medium text-[var(--text-2)]">
                          {v.label} {v.required ? "*" : ""}
                        </label>
                        <input
                          type="text"
                          value={variables[v.key] ?? ""}
                          onChange={(e) =>
                            setVariables((prev) => ({ ...prev, [v.key]: e.target.value }))
                          }
                          placeholder={v.placeholder || `{{${v.key}}}`}
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {preview && (
                  <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--text-muted)]">
                      Canlı Önizleme
                    </div>
                    <div className="text-xs font-bold text-[var(--text)]">{preview.title}</div>
                    <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs text-[var(--text-2)]">
                      {htmlToPlainText(preview.content)}
                    </pre>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs font-medium text-[var(--text-2)]"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    disabled={applying}
                    onClick={handleApply}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {applying ? "Oluşturuluyor…" : "Şablonla Not Oluştur"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

interface SaveAsTemplateModalProps {
  open: boolean
  initialTitle: string
  initialContent: string
  canPublishShared: boolean
  defaultFolderId?: string | null
  onSaved: () => void
  onClose: () => void
}

export function SaveAsTemplateModal({
  open,
  initialTitle,
  initialContent,
  canPublishShared,
  defaultFolderId = null,
  onSaved,
  onClose,
}: SaveAsTemplateModalProps) {
  const [name, setName] = useState("")
  const [category, setCategory] = useState("genel")
  const [description, setDescription] = useState("")
  const [isShared, setIsShared] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setName(initialTitle ? `${initialTitle} Şablonu` : "")
      setDescription("")
      setIsShared(false)
    }
  }, [open, initialTitle])

  if (!open) return null

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Şablon adı zorunludur.")
      return
    }
    setSaving(true)
    try {
      const res = await fetch("/api/notes/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          category,
          description: description.trim() || null,
          titleTemplate: initialTitle || name.trim(),
          contentTemplate: initialContent || "<p></p>",
          defaultFolderId,
          isShared: canPublishShared ? isShared : false,
          defaultVisibility: canPublishShared && isShared ? "workspace" : "private",
          variables: [
            { key: "tarih", label: "Tarih", required: false, source: "date" },
            { key: "hazirlayan", label: "Hazırlayan", required: false, source: "user" },
            { key: "kayit_no", label: "Kayıt No", required: false, source: "record_code" },
            { key: "musteri_adi", label: "Müşteri Adı", required: false, source: "customer_name" },
          ],
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Şablon kaydedilemedi.")
        return
      }
      toast.success(
        canPublishShared && isShared
          ? "Ortak şablon yayınlandı."
          : "Kişisel şablonunuz kaydedildi."
      )
      onSaved()
      onClose()
    } catch {
      toast.error("Şablon kaydı sırasında hata oluştu.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-modal)] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--text)]">Notu Şablon Olarak Kaydet</h3>
          <button type="button" onClick={onClose} className="rounded p-1 text-[var(--text-muted)]">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-2)]">Şablon Adı *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-2)]">Kategori</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
            >
              <option value="genel">Genel</option>
              <option value="toplanti">Toplantı</option>
              <option value="operasyon">Operasyon</option>
              <option value="musteri">Müşteri</option>
              <option value="filo">Filo & Araç</option>
              <option value="turizm">Turizm</option>
              <option value="destek">Arıza / Destek</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-[var(--text-2)]">Açıklama</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Kısa şablon açıklaması…"
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
            />
          </div>

          {canPublishShared && (
            <label className="flex items-center gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 text-xs text-[var(--text)] cursor-pointer">
              <input
                type="checkbox"
                checked={isShared}
                onChange={(e) => setIsShared(e.target.checked)}
              />
              <span>Tüm ekip için ortak şablon olarak yayınla</span>
            </label>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] px-3.5 py-2 text-xs text-[var(--text-2)]"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={saving || !name.trim()}
            onClick={handleSave}
            className="rounded-lg bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            {saving ? "Kaydediliyor…" : "Şablonu Kaydet"}
          </button>
        </div>
      </div>
    </div>
  )
}
