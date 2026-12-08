"use client"

import React, { useEffect, useState } from "react"
import { Lock, Plus, Share2, ShieldAlert, Trash2, Users, X } from "lucide-react"
import { toast } from "sonner"
import {
  NOTE_SHARE_PERMISSIONS,
  NOTE_SHARE_PERMISSION_LABELS,
  NOTE_VISIBILITIES,
  NOTE_VISIBILITY_LABELS,
} from "@/lib/notes-tasks/constants"
import type {
  ExtendedNoteDTO,
  MentionCandidateDTO,
  NoteShareDTO,
  NoteSharePermission,
  NoteShareTargetType,
  NoteVisibility,
} from "@/lib/notes-tasks/types"

interface NoteShareModalProps {
  open: boolean
  note: ExtendedNoteDTO | null
  candidates: MentionCandidateDTO[]
  onUpdated: (updated: ExtendedNoteDTO) => void
  onClose: () => void
}

export function NoteShareModal({
  open,
  note,
  candidates,
  onUpdated,
  onClose,
}: NoteShareModalProps) {
  const [visibility, setVisibility] = useState<NoteVisibility>("private")
  const [visibilityRole, setVisibilityRole] = useState("")
  const [visibilityDept, setVisibilityDept] = useState("")
  const [isConfidential, setIsConfidential] = useState(false)
  const [shares, setShares] = useState<NoteShareDTO[]>([])
  const [savingMeta, setSavingMeta] = useState(false)

  // Yeni paylaşım formu
  const [targetType, setTargetType] = useState<NoteShareTargetType>("user")
  const [targetId, setTargetId] = useState("")
  const [permission, setPermission] = useState<NoteSharePermission>("view")
  const [expiresAt, setExpiresAt] = useState("")
  const [addingShare, setAddingShare] = useState(false)

  useEffect(() => {
    if (!open || !note) return
    setVisibility(note.visibility || "private")
    setVisibilityRole(note.visibilityRole || "")
    setVisibilityDept(note.visibilityDept || "")
    setIsConfidential(Boolean(note.isConfidential))
    setShares(note.shares || [])

    fetch(`/api/notes/${note.id}/shares`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (Array.isArray(json?.data)) setShares(json.data)
      })
      .catch(() => {})
  }, [open, note])

  if (!open || !note) return null

  const filteredTargets = candidates.filter((c) => {
    if (targetType === "user") return c.kind === "user"
    if (targetType === "department") return c.kind === "team"
    return c.kind === "role"
  })

  const roleOptions = candidates.filter((c) => c.kind === "role")
  const deptOptions = candidates.filter((c) => c.kind === "team")

  const handleSaveVisibility = async () => {
    setSavingMeta(true)
    try {
      const res = await fetch(`/api/notes/workspace/${note.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          visibility,
          visibilityRole: visibility === "role" ? visibilityRole || null : null,
          visibilityDept: visibility === "department" ? visibilityDept || null : null,
          isConfidential,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Görünürlük ayarları kaydedilemedi.")
        return
      }
      onUpdated(json)
      toast.success("Görünürlük ve gizlilik ayarları güncellendi.")
    } catch {
      toast.error("Görünürlük güncellenirken hata oluştu.")
    } finally {
      setSavingMeta(false)
    }
  }

  const handleAddShare = async () => {
    if (!targetId.trim()) {
      toast.error("Paylaşılacak kişi, rol veya departmanı seçin.")
      return
    }
    setAddingShare(true)
    try {
      const res = await fetch(`/api/notes/${note.id}/shares`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId: targetId.trim(),
          permission,
          expiresAt: expiresAt || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Paylaşım eklenemedi.")
        return
      }
      const listRes = await fetch(`/api/notes/${note.id}/shares`)
      const listJson = listRes.ok ? await listRes.json() : null
      if (Array.isArray(listJson?.data)) {
        setShares(listJson.data)
        onUpdated({ ...note, shares: listJson.data })
      }
      setTargetId("")
      setExpiresAt("")
      toast.success("Paylaşım eklendi ve bildirim gönderildi.")
    } catch {
      toast.error("Paylaşım sırasında hata oluştu.")
    } finally {
      setAddingShare(false)
    }
  }

  const handleRemoveShare = async (shareId: string) => {
    try {
      const res = await fetch(`/api/notes/${note.id}/shares?shareId=${encodeURIComponent(shareId)}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        toast.error(json?.error || "Paylaşım kaldırılamadı.")
        return
      }
      const next = shares.filter((s) => s.id !== shareId)
      setShares(next)
      onUpdated({ ...note, shares: next })
      toast.success("Paylaşım kaldırıldı.")
    } catch {
      toast.error("Paylaşım kaldırılırken hata oluştu.")
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-[var(--brand)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">Paylaşım ve Gizlilik</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Görünürlük ve Gizli Not */}
          <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-4 space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text)]">Görünürlük Kapsamı</label>
              <select
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as NoteVisibility)}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
              >
                {NOTE_VISIBILITIES.map((v) => (
                  <option key={v} value={v}>
                    {NOTE_VISIBILITY_LABELS[v]}
                  </option>
                ))}
              </select>
            </div>

            {visibility === "role" && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-2)]">Hedef Rol</label>
                <select
                  value={visibilityRole}
                  onChange={(e) => setVisibilityRole(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  <option value="">Rol seçin…</option>
                  {roleOptions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {visibility === "department" && (
              <div className="space-y-1">
                <label className="text-xs font-medium text-[var(--text-2)]">Hedef Departman</label>
                <select
                  value={visibilityDept}
                  onChange={(e) => setVisibilityDept(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs text-[var(--text)]"
                >
                  <option value="">Departman seçin…</option>
                  {deptOptions.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.id}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <label className="flex items-start gap-2.5 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={isConfidential}
                onChange={(e) => setIsConfidential(e.target.checked)}
                className="mt-0.5"
              />
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--bad)]">
                  <Lock className="h-3.5 w-3.5" />
                  Gizli Not
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">
                  İşaretlendiğinde bağlı kayıt veya klasör izni olsa dahi yalnızca not sahibi ve aşağıda açıkça paylaşılanlar erişebilir (diğerleri 403 alır).
                </p>
              </div>
            </label>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingMeta}
                onClick={handleSaveVisibility}
                className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                {savingMeta ? "Kaydediliyor…" : "Görünürlüğü Kaydet"}
              </button>
            </div>
          </div>

          {/* Kişi / Rol / Departman Paylaşımı Ekle */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
              <Users className="h-3.5 w-3.5 text-[var(--brand)]" />
              Özel Paylaşım Ekle
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <select
                value={targetType}
                onChange={(e) => {
                  setTargetType(e.target.value as NoteShareTargetType)
                  setTargetId("")
                }}
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
              >
                <option value="user">Kişi</option>
                <option value="department">Departman</option>
                <option value="role">Rol</option>
              </select>

              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)] sm:col-span-2"
              >
                <option value="">Hedef seçin…</option>
                {filteredTargets.map((c) => (
                  <option key={`${c.kind}:${c.id}`} value={c.id}>
                    {c.label} {c.subtitle ? `(${c.subtitle})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={permission}
                onChange={(e) => setPermission(e.target.value as NoteSharePermission)}
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
              >
                {NOTE_SHARE_PERMISSIONS.map((p) => (
                  <option key={p} value={p}>
                    {NOTE_SHARE_PERMISSION_LABELS[p]}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                title="İsteğe bağlı son geçerlilik tarihi"
                className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
              />

              <button
                type="button"
                disabled={addingShare || !targetId}
                onClick={handleAddShare}
                className="ml-auto inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Paylaş
              </button>
            </div>
          </div>

          {/* Mevcut Paylaşımlar */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text)]">
              Aktif Paylaşımlar ({shares.length})
            </div>
            {shares.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--line)] p-3 text-xs text-[var(--text-muted)]">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Henüz eklenmiş özel paylaşım yok.
              </div>
            ) : (
              <div className="divide-y divide-[var(--line-soft)] rounded-[var(--radius-control)] border border-[var(--line)]">
                {shares.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                    <div>
                      <div className="font-medium text-[var(--text)]">
                        {s.targetLabel || s.targetId}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {s.targetType === "user"
                          ? "Kişi"
                          : s.targetType === "department"
                            ? "Departman"
                            : "Rol"}{" "}
                        · {NOTE_SHARE_PERMISSION_LABELS[s.permission] || s.permission}
                        {s.expiresAt ? ` · Bitiş: ${new Date(s.expiresAt).toLocaleDateString("tr-TR")}` : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveShare(s.id)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                      title="Paylaşımı kaldır"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
