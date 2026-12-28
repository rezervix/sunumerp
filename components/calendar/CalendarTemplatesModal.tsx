"use client"

import React, { useState } from "react"
import { Clock, FileText, Play, Plus, Sparkles, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import type { CalendarCategoryDTO, CalendarResourceDTO } from "@/lib/calendar/pure/types"
import type { CalendarMeetingTemplateDTO } from "@/lib/calendar/pure/part2Types"

interface CalendarTemplatesModalProps {
  open: boolean
  branchId: string
  isAdmin: boolean
  templates: CalendarMeetingTemplateDTO[]
  noteTemplates: Array<{ id: string; name: string }>
  categories: CalendarCategoryDTO[]
  resources: CalendarResourceDTO[]
  onClose: () => void
  onUseTemplate: (tpl: CalendarMeetingTemplateDTO) => void
  onChanged: () => void
}

export function CalendarTemplatesModal({
  open,
  branchId,
  isAdmin,
  templates,
  noteTemplates,
  categories,
  resources,
  onClose,
  onUseTemplate,
  onChanged,
}: CalendarTemplatesModalProps) {
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState("")
  const [defaultTitle, setDefaultTitle] = useState("")
  const [durationMinutes, setDurationMinutes] = useState(60)
  const [categoryId, setCategoryId] = useState("")
  const [scope, setScope] = useState<"personal" | "shared">("personal")
  const [descriptionTemplate, setDescriptionTemplate] = useState(
    "{müşteri} ile {tarih} tarihli değerlendirme toplantısı."
  )
  const [agendaLines, setAgendaLines] = useState("Açılış ve hedefler (10)\nAna gündem değerlendirmesi (30)\nAksiyonlar ve sonraki adımlar (20)")
  const [linkedNoteTemplateId, setLinkedNoteTemplateId] = useState("")
  const [defaultResourceId, setDefaultResourceId] = useState("")

  if (!open) return null

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !defaultTitle.trim()) return

    const agendaItems = agendaLines
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const m = /^(.*?)\s*\((\d+)\)$/.exec(line)
        return {
          title: m ? m[1].trim() : line,
          durationMinutes: m ? parseInt(m[2], 10) : 15,
        }
      })

    const res = await fetch("/api/calendar/templates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        scope: isAdmin ? scope : "personal",
        name: name.trim(),
        defaultTitle: defaultTitle.trim(),
        durationMinutes,
        categoryId: categoryId || null,
        defaultResourceIds: defaultResourceId ? [defaultResourceId] : [],
        defaultAttendees: [],
        defaultReminders: [{ minutesBefore: 15, channels: ["in_app"] }],
        agendaItems,
        descriptionTemplate: descriptionTemplate.trim() || null,
        linkedNoteTemplateId: linkedNoteTemplateId || null,
      }),
    })
    if (!res.ok) {
      toast.error((await res.json().catch(() => ({}))).error || "Şablon kaydedilemedi.")
      return
    }
    toast.success("Toplantı şablonu oluşturuldu.")
    setName("")
    setDefaultTitle("")
    setShowCreate(false)
    onChanged()
  }

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/calendar/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Şablon kaldırıldı.")
      onChanged()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--brand)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">Toplantı Şablonları ({templates.length})</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              {showCreate ? "Listeye Dön" : "Yeni Şablon"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {showCreate ? (
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Şablon Adı *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn: Haftalık Müşteri Değerlendirme"
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">
                    Varsayılan Başlık * ({"{müşteri}"}, {"{tarih}"})
                  </label>
                  <input
                    type="text"
                    required
                    value={defaultTitle}
                    onChange={(e) => setDefaultTitle(e.target.value)}
                    placeholder="{müşteri} — Proje Değerlendirme ({tarih})"
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Varsayılan Süre (dk)</label>
                  <input
                    type="number"
                    min={15}
                    max={480}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(parseInt(e.target.value || "60", 10))}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Kategori</label>
                  <select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  >
                    <option value="">Seçiniz</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Varsayılan Kaynak</label>
                  <select
                    value={defaultResourceId}
                    onChange={(e) => setDefaultResourceId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  >
                    <option value="">Yok</option>
                    {resources.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Bağlı Not Şablonu</label>
                  <select
                    value={linkedNoteTemplateId}
                    onChange={(e) => setLinkedNoteTemplateId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                  >
                    <option value="">Yok</option>
                    {noteTemplates.map((nt) => (
                      <option key={nt.id} value={nt.id}>
                        {nt.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text)]">
                  Açıklama Şablonu ({"{müşteri}"}, {"{tarih}"} destekler)
                </label>
                <textarea
                  rows={2}
                  value={descriptionTemplate}
                  onChange={(e) => setDescriptionTemplate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[var(--text)]">
                  Gündem Maddeleri (her satır: Madde Başlığı (dk))
                </label>
                <textarea
                  rows={3}
                  value={agendaLines}
                  onChange={(e) => setAgendaLines(e.target.value)}
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 font-mono"
                />
              </div>

              {isAdmin && (
                <select
                  value={scope}
                  onChange={(e) => setScope(e.target.value as "personal" | "shared")}
                  className="rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2"
                >
                  <option value="personal">Kişisel Şablon</option>
                  <option value="shared">Ortak Şablon (Tüm Şube)</option>
                </select>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-[var(--line)] px-4 py-2 font-semibold text-[var(--text-2)]"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white"
                >
                  Şablonu Kaydet
                </button>
              </div>
            </form>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex flex-col justify-between rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                          {tpl.scope === "shared" ? "Ortak Şablon" : "Kişisel"}
                        </span>
                        <h3 className="mt-1 text-sm font-bold text-[var(--text)]">{tpl.name}</h3>
                      </div>
                      {(tpl.scope === "personal" || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDelete(tpl.id)}
                          className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-2)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {tpl.durationMinutes} dk
                      </span>
                      {tpl.agendaItems.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3 w-3" /> {tpl.agendaItems.length} gündem maddesi
                        </span>
                      )}
                    </div>
                    {tpl.descriptionTemplate && (
                      <p className="mt-1.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                        {tpl.descriptionTemplate}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onUseTemplate(tpl)
                      onClose()
                    }}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--brand)] px-3 py-2 font-semibold text-white hover:bg-[var(--brand-hover)]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Şablondan Etkinlik Oluştur
                  </button>
                </div>
              ))}
              {templates.length === 0 && (
                <p className="col-span-2 py-8 text-center text-[var(--text-muted)]">
                  Henüz toplantı şablonu tanımlanmamış.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
