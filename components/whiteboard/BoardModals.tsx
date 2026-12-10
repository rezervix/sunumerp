"use client"

import React, { useEffect, useState } from "react"
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Command,
  Copy,
  Download,
  FileJson,
  FileText,
  GitCompare,
  History,
  Image as ImageIcon,
  LayoutTemplate,
  Link2,
  Maximize2,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { toast } from "sonner"
import {
  BOARD_ROLE_LABELS,
  BOARD_VISIBILITY_LABELS,
  TEMPLATE_CATEGORY_LABELS,
} from "@/lib/whiteboard/constants"
import {
  exportBoardAsJson,
  exportBoardAsPdf,
  exportBoardAsPng,
  exportBoardAsSvg,
  openBoardPrintView,
} from "@/lib/whiteboard/exportManager"
import type {
  Board,
  BoardConnection,
  BoardFrame,
  BoardLayer,
  BoardMember,
  BoardObject,
  BoardPermission,
  BoardPermissionRole,
  BoardTemplate,
  BoardVersion,
  BoardVersionDiff,
  BoardVisibility,
  ViewportState,
} from "@/lib/whiteboard/types"
import type { WhiteboardMetaLookups } from "./InspectorPanel"

// ═════════════════════════════════════════════════════════════════════════════
// 1. COMMAND PALETTE (CTRL + K)
// ═════════════════════════════════════════════════════════════════════════════
export interface CommandAction {
  id: string
  label: string
  group: string
  shortcut?: string
  onRun: () => void
}

export function CommandPaletteModal({
  open,
  onClose,
  actions,
}: {
  open: boolean
  onClose: () => void
  actions: CommandAction[]
}) {
  const [query, setQuery] = useState("")
  if (!open) return null

  const q = query.trim().toLowerCase()
  const filtered = actions.filter(
    (a) => !q || a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q)
  )

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B1B33]/35 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-[var(--line)] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--line)] flex items-center gap-2.5">
          <Command className="w-4 h-4 text-[var(--brand)] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose()
              if (e.key === "Enter" && filtered[0]) {
                filtered[0].onRun()
                onClose()
              }
            }}
            placeholder="Komut ara (yeni not, zihin haritası, ERP görev, sunum, katmanlar...)"
            className="flex-1 text-sm outline-none text-[var(--text)] placeholder:text-[var(--text-muted)]"
          />
          <button type="button" onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 && (
            <div className="py-6 text-center text-xs text-[var(--text-muted)]">Eşleşen komut bulunamadı.</div>
          )}
          {filtered.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                a.onRun()
                onClose()
              }}
              className="w-full px-3 py-2 rounded-xl hover:bg-[var(--brand-soft)] flex items-center justify-between text-left transition-colors cursor-pointer"
            >
              <div>
                <div className="text-xs font-semibold text-[var(--text)]">{a.label}</div>
                <div className="text-[10px] text-[var(--text-muted)]">{a.group}</div>
              </div>
              {a.shortcut && (
                <kbd className="px-2 py-0.5 rounded-md bg-[var(--muted-bg)] border border-[var(--line)] text-[10px] font-mono text-[var(--text-2)]">
                  {a.shortcut}
                </kbd>
              )}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. TEMPLATE GALLERY MODAL (24 Hazır + Kullanıcı Şablonları)
// ═════════════════════════════════════════════════════════════════════════════
export function TemplateGalleryModal({
  open,
  onClose,
  mode,
  sourceBoardId,
  onInsertTemplate,
  onCreateBoardFromTemplate,
}: {
  open: boolean
  onClose: () => void
  mode: "insert_or_create" | "create_only"
  sourceBoardId?: string
  onInsertTemplate?: (tpl: BoardTemplate) => void
  onCreateBoardFromTemplate?: (tpl: BoardTemplate) => void
}) {
  const [templates, setTemplates] = useState<BoardTemplate[]>([])
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState<string>("all")
  const [search, setSearch] = useState("")
  const [savingCurrent, setSavingCurrent] = useState(false)
  const [tplName, setTplName] = useState("")
  const [tplScope, setTplScope] = useState<"personal" | "team">("team")

  const loadTemplates = async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (category !== "all") qs.set("category", category)
      if (search.trim()) qs.set("search", search.trim())
      const res = await fetch(`/api/whiteboards/templates?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setTemplates(json.data || [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) loadTemplates()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category, search])

  if (!open) return null

  const handleSaveBoardAsTemplate = async () => {
    if (!sourceBoardId || !tplName.trim()) {
      toast.error("Şablon adı girin.")
      return
    }
    setSavingCurrent(true)
    try {
      const res = await fetch("/api/whiteboards/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: tplName.trim(),
          scope: tplScope,
          sourceBoardId,
          category: "planning",
        }),
      })
      if (res.ok) {
        toast.success("Pano yeni şablon olarak kaydedildi")
        setTplName("")
        await loadTemplates()
      } else {
        toast.error("Şablon kaydedilemedi")
      }
    } finally {
      setSavingCurrent(false)
    }
  }

  const handleDeleteUserTemplate = async (id: string) => {
    const res = await fetch(`/api/whiteboards/templates?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Özel şablon silindi")
      await loadTemplates()
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[88vh] bg-white border border-[var(--line)] rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[var(--line)] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--navy)] flex items-center gap-2">
              <LayoutTemplate className="w-5 h-5 text-[var(--brand)]" />
              Kurumsal Şablon Kütüphanesi ({templates.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tüm şablonlar çalışma alanına gerçek düzenlenebilir nesneler, çerçeveler ve bağlantılar olarak yerleşir.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-[var(--muted-bg)] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Save current board as template bar */}
        {sourceBoardId && (
          <div className="px-6 py-2.5 bg-[var(--brand-soft)]/50 border-b border-[var(--brand-line)] flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--navy)]">Bu panoyu şablon kaydet:</span>
            <input
              value={tplName}
              onChange={(e) => setTplName(e.target.value)}
              placeholder="Özel şablon adı..."
              className="flex-1 min-w-[180px] px-3 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
            />
            <select
              value={tplScope}
              onChange={(e) => setTplScope(e.target.value as any)}
              className="px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
            >
              <option value="team">Ekip Kullanımı</option>
              <option value="personal">Kişisel Şablon</option>
            </select>
            <button
              type="button"
              disabled={savingCurrent}
              onClick={handleSaveBoardAsTemplate}
              className="btn-brand-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Şablon Kaydet
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="px-6 py-3 border-b border-[var(--line-soft)] flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Şablon ara (SWOT, Balık Kılçığı, Zihin Haritası, Satış...)"
              className="w-full pl-9 pr-3 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-full text-xs outline-none focus:border-[var(--brand)]"
            />
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setCategory("all")}
              className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                category === "all" ? "bg-[var(--brand)] text-white" : "bg-[var(--muted-bg)] text-[var(--text-2)]"
              }`}
            >
              Tümü
            </button>
            {Object.entries(TEMPLATE_CATEGORY_LABELS).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCategory(k)}
                className={`px-3 py-1 rounded-full text-xs font-medium cursor-pointer ${
                  category === k ? "bg-[var(--brand)] text-white" : "bg-[var(--muted-bg)] text-[var(--text-2)]"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-12 text-center text-sm text-[var(--text-muted)]">Şablonlar yükleniyor...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 rounded-2xl border border-[var(--line)] bg-white hover:border-[var(--brand-line)] hover:shadow-md transition-all flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                        style={{ backgroundColor: `${tpl.previewColor}18`, color: tpl.previewColor }}
                      >
                        {TEMPLATE_CATEGORY_LABELS[tpl.category] || tpl.category}
                      </span>
                      <div className="flex items-center gap-1">
                        {!tpl.isSystem && (
                          <button
                            type="button"
                            title="Özel şablonu sil"
                            onClick={() => handleDeleteUserTemplate(tpl.id)}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {tpl.blueprint?.objects?.length || 0} nesne
                        </span>
                      </div>
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--navy)]">{tpl.name}</h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">{tpl.description}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--line-soft)]">
                    {mode === "insert_or_create" && onInsertTemplate && (
                      <button
                        type="button"
                        onClick={() => {
                          onInsertTemplate(tpl)
                          onClose()
                        }}
                        className="flex-1 py-1.5 px-3 rounded-full bg-[var(--brand)] text-white text-xs font-medium hover:bg-[var(--brand-hover)] cursor-pointer"
                      >
                        Panoya Ekle
                      </button>
                    )}
                    {onCreateBoardFromTemplate && (
                      <button
                        type="button"
                        onClick={() => {
                          onCreateBoardFromTemplate(tpl)
                          onClose()
                        }}
                        className="flex-1 py-1.5 px-3 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] text-xs font-medium hover:bg-[var(--brand)] hover:text-white transition-colors cursor-pointer"
                      >
                        Yeni Pano Oluştur
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. SHARE & PERMISSIONS MODAL
// ═════════════════════════════════════════════════════════════════════════════
export function SharePermissionsModal({
  open,
  onClose,
  board,
  members,
  permissions,
  meta,
  canShare,
  onUpdated,
}: {
  open: boolean
  onClose: () => void
  board: Board
  members: BoardMember[]
  permissions: BoardPermission[]
  meta: WhiteboardMetaLookups | null
  canShare: boolean
  onUpdated: () => Promise<void>
}) {
  const [visibility, setVisibility] = useState<BoardVisibility>(board.visibility)
  const [targetType, setTargetType] = useState<"user" | "department" | "role">("user")
  const [targetId, setTargetId] = useState("")
  const [role, setRole] = useState<BoardPermissionRole>("editor")
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setVisibility(board.visibility)
  }, [board.visibility])

  if (!open) return null

  const saveVisibility = async (nextVis: BoardVisibility) => {
    setVisibility(nextVis)
    const res = await fetch(`/api/whiteboards/${board.id}/permissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visibility: nextVis }),
    })
    if (res.ok) {
      toast.success("Pano görünürlüğü güncellendi")
      await onUpdated()
    }
  }

  const addShare = async () => {
    if (!targetId) {
      toast.error("Lütfen bir hedef seçin.")
      return
    }
    setSaving(true)
    try {
      const targetLabel =
        targetType === "user"
          ? meta?.users.find((u) => u.id === targetId)?.fullName || targetId
          : targetType === "role"
          ? meta?.roles.find((r) => r.id === targetId)?.name || targetId
          : targetId

      const res = await fetch(`/api/whiteboards/${board.id}/permissions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, targetLabel, role }),
      })
      if (res.ok) {
        toast.success("Paylaşım yetkisi eklendi")
        setTargetId("")
        await onUpdated()
      } else {
        const err = await res.json().catch(() => ({}))
        toast.error(err.error || "Paylaşılamadı")
      }
    } finally {
      setSaving(false)
    }
  }

  const removeShare = async (tType: string, tId: string) => {
    const res = await fetch(
      `/api/whiteboards/${board.id}/permissions?targetType=${encodeURIComponent(tType)}&targetId=${encodeURIComponent(tId)}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      toast.success("Yetki kaldırıldı")
      await onUpdated()
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl bg-white border border-[var(--line)] rounded-[22px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[var(--brand)]" />
            Pano Paylaşımı & Yetkilendirme
          </h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div>
            <label className="eyebrow-label block mb-1.5">Pano Erişim Kapsamı</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(Object.entries(BOARD_VISIBILITY_LABELS) as [BoardVisibility, string][]).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  disabled={!canShare}
                  onClick={() => saveVisibility(k)}
                  className={`px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    visibility === k
                      ? "bg-[var(--brand-soft)] border-[var(--brand)] text-[var(--brand)] font-semibold"
                      : "bg-white border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--page)]"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {canShare && (
            <div className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2.5">
              <div className="eyebrow-label">Kullanıcı, Departman veya Rol Ekle</div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={targetType}
                  onChange={(e) => {
                    setTargetType(e.target.value as any)
                    setTargetId("")
                  }}
                  className="px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
                >
                  <option value="user">Kullanıcı</option>
                  <option value="department">Departman</option>
                  <option value="role">ERP Rolü</option>
                </select>
                <select
                  value={targetId}
                  onChange={(e) => setTargetId(e.target.value)}
                  className="px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
                >
                  <option value="">Seçin...</option>
                  {targetType === "user" &&
                    (meta?.users || []).map((u) => <option key={u.id} value={u.id}>{u.fullName}</option>)}
                  {targetType === "department" &&
                    (meta?.departments || []).map((d) => <option key={d} value={d}>{d}</option>)}
                  {targetType === "role" &&
                    (meta?.roles || []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as BoardPermissionRole)}
                  className="px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
                >
                  {Object.entries(BOARD_ROLE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>{lbl}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={saving || !targetId}
                onClick={addShare}
                className="btn-brand-primary px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Yetki Ekle / Güncelle
              </button>
            </div>
          )}

          <div className="space-y-1.5">
            <div className="eyebrow-label flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Tanımlı Paylaşımlar ({permissions.length})</div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              <div className="px-3 py-2 rounded-xl bg-[var(--brand-soft)]/40 border border-[var(--brand-line)] flex items-center justify-between">
                <span className="font-semibold text-[var(--navy)]">{board.ownerName || "Pano Sahibi"}</span>
                <span className="px-2 py-0.5 rounded-full bg-[var(--brand)] text-white text-[10px] font-semibold">Sahip (Tam Yetki)</span>
              </div>
              {permissions.map((p) => {
                const mem = members.find((m) => m.targetType === p.targetType && m.targetId === p.targetId)
                return (
                  <div key={p.id} className="px-3 py-2 rounded-xl bg-white border border-[var(--line)] flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[var(--text)]">{p.targetLabel || mem?.targetLabel || p.targetId}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {p.targetType === "user" ? "Kullanıcı" : p.targetType === "department" ? "Departman" : "Rol"} ·{" "}
                        {[
                          p.canView && "Görüntüleme",
                          p.canComment && "Yorum",
                          p.canEdit && "Düzenleme",
                          p.canShare && "Paylaşma",
                          p.canDelete && "Silme",
                          p.isAdmin && "Yönetici",
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </div>
                    {canShare && (
                      <button
                        type="button"
                        onClick={() => removeShare(p.targetType, p.targetId)}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 4. VERSION HISTORY, DIFF COMPARISON & SAFE RESTORE MODAL
// ═════════════════════════════════════════════════════════════════════════════
export function VersionHistoryModal({
  open,
  onClose,
  boardId,
  versions,
  readOnly,
  onVersionChanged,
}: {
  open: boolean
  onClose: () => void
  boardId: string
  versions: Array<Omit<BoardVersion, "snapshot">>
  readOnly: boolean
  onVersionChanged: () => Promise<void>
}) {
  const [name, setName] = useState("")
  const [desc, setDesc] = useState("")
  const [fromId, setFromId] = useState("")
  const [toId, setToId] = useState("")
  const [diff, setDiff] = useState<BoardVersionDiff | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (versions.length >= 2 && !fromId && !toId) {
      setToId(versions[0].id)
      setFromId(versions[1].id)
    }
  }, [versions, fromId, toId])

  if (!open) return null

  const handleCreate = async () => {
    if (!name.trim()) {
      toast.error("Versiyon adı girin.")
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`/api/whiteboards/${boardId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), description: desc }),
      })
      if (res.ok) {
        toast.success("Yeni versiyon kaydedildi")
        setName("")
        setDesc("")
        await onVersionChanged()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCompare = async () => {
    if (!fromId || !toId || fromId === toId) {
      toast.error("Karşılaştırmak için iki farklı versiyon seçin.")
      return
    }
    setBusy(true)
    try {
      const res = await fetch(
        `/api/whiteboards/${boardId}/versions?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`
      )
      if (res.ok) {
        const json = await res.json()
        setDiff(json.diff)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleRestore = async (versionId: string, versionName: string) => {
    if (!confirm(`"${versionName}" sürümüne dönmek istiyor musunuz? Mevcut durumunuz otomatik yedek olarak korunacaktır.`)) {
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`/api/whiteboards/${boardId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", versionId }),
      })
      if (res.ok) {
        toast.success("Önceki sürüme güvenle dönüldü (mevcut durum otomatik yedeklendi)")
        await onVersionChanged()
        onClose()
      } else {
        toast.error("Sürüm geri yüklenemedi")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl max-h-[86vh] bg-white border border-[var(--line)] rounded-[22px] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--brand)]" />
            Pano Versiyonları & Sürüm Karşılaştırma ({versions.length})
          </h2>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {!readOnly && (
            <div className="p-3.5 rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-line)] flex flex-wrap items-center gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Yeni versiyon adı (örn: v3 — Müşteri Onayı Sonrası)"
                className="flex-1 min-w-[200px] px-3 py-1.5 bg-white border border-[var(--line)] rounded-lg"
              />
              <input
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="Kısa not (opsiyonel)"
                className="flex-1 min-w-[160px] px-3 py-1.5 bg-white border border-[var(--line)] rounded-lg"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleCreate}
                className="btn-brand-primary px-4 py-1.5 text-xs font-semibold cursor-pointer"
              >
                Versiyon Kaydet
              </button>
            </div>
          )}

          {/* İki Versiyonu Karşılaştır */}
          {versions.length >= 2 && (
            <div className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2.5">
              <div className="eyebrow-label flex items-center gap-1.5"><GitCompare className="w-3.5 h-3.5 text-[var(--brand)]" /> İki Versiyonu Karşılaştır</div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={fromId} onChange={(e) => setFromId(e.target.value)} className="flex-1 px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg">
                  {versions.map((v) => <option key={v.id} value={v.id}>v{v.versionNumber} — {v.name}</option>)}
                </select>
                <span className="text-[var(--text-muted)]">→</span>
                <select value={toId} onChange={(e) => setToId(e.target.value)} className="flex-1 px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg">
                  {versions.map((v) => <option key={v.id} value={v.id}>v{v.versionNumber} — {v.name}</option>)}
                </select>
                <button type="button" onClick={handleCompare} className="px-3.5 py-1.5 rounded-full bg-[var(--navy)] text-white font-medium cursor-pointer">
                  Karşılaştır
                </button>
              </div>
              {diff && (
                <div className="p-3 rounded-xl bg-white border border-[var(--line)] space-y-2">
                  <div className="flex flex-wrap gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)] font-semibold">+{diff.addedObjects.length} Eklenen Nesne</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-semibold">~{diff.modifiedObjects.length} Değişen Nesne</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] font-semibold">-{diff.removedObjects.length} Silinen Nesne</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)]">Çerçeve: +{diff.addedFrames}/-{diff.removedFrames}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)]">Bağlantı: +{diff.addedConnections}/-{diff.removedConnections}</span>
                  </div>
                  {diff.modifiedObjects.length > 0 && (
                    <div className="text-[11px] space-y-1">
                      {diff.modifiedObjects.slice(0, 6).map((m) => (
                        <div key={m.id} className="text-[var(--text-2)]">
                          • <b>{m.title}</b> ({m.changedFields.join(", ")})
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Versiyon Listesi */}
          <div className="space-y-2">
            {versions.map((v) => (
              <div key={v.id} className="p-3 rounded-xl border border-[var(--line)] bg-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] font-bold">v{v.versionNumber}</span>
                    <span className="font-semibold text-[var(--navy)] truncate">{v.name}</span>
                    {v.isAutoSnapshot && (
                      <span className="px-1.5 py-0.5 rounded bg-[var(--muted-bg)] text-[10px] text-[var(--text-muted)]">Otomatik Yedek</span>
                    )}
                  </div>
                  {v.description && <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{v.description}</p>}
                  <div className="text-[10.5px] text-[var(--text-muted)] mt-1">
                    {v.createdByName} · {new Date(v.createdAt).toLocaleString("tr-TR")} · {v.objectCount} nesne, {v.frameCount} çerçeve
                  </div>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRestore(v.id, v.name)}
                    className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--brand-line)] text-[var(--brand)] hover:bg-[var(--brand-soft)] font-medium cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Geri Yükle
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. EXPORT, IMPORT & COPY TO ANOTHER BOARD MODAL
// ═════════════════════════════════════════════════════════════════════════════
export function ExportAndCopyModal({
  open,
  onClose,
  initialSection = "export",
  board,
  objects,
  connections,
  frames,
  layers,
  viewport,
  containerSize,
  selectedObjectIds,
  selectedFrameId,
  onImportJson,
  onBoardDuplicated,
}: {
  open: boolean
  onClose: () => void
  initialSection?: "export" | "copy"
  board: Board
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
  viewport: ViewportState
  containerSize: { width: number; height: number }
  selectedObjectIds: string[]
  selectedFrameId: string | null
  onImportJson: (parsed: any) => void
  onBoardDuplicated: (newBoardId: string) => void
}) {
  const [section, setSection] = useState<"export" | "copy">(initialSection)
  const [scope, setScope] = useState<"all" | "viewport" | "frame">("all")
  const [frameId, setFrameId] = useState<string>(selectedFrameId || frames[0]?.id || "")
  const [otherBoards, setOtherBoards] = useState<Board[]>([])
  const [targetBoardId, setTargetBoardId] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSection(initialSection)
  }, [initialSection, open])

  useEffect(() => {
    if (open) {
      fetch("/api/whiteboards")
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((j) => setOtherBoards(j.data || []))
        .catch(() => {})
    }
  }, [open])

  if (!open) return null

  const slug = board.title.toLowerCase().replace(/[^a-z0-9]+/gi, "-").slice(0, 40) || "pano"
  const exportArgs = {
    board,
    objects,
    connections,
    frames,
    layers,
    options: { scope, frameId: scope === "frame" ? frameId : null, viewport, viewportSize: containerSize },
  }

  const handleDuplicateFull = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "full_board", newTitle: `${board.title} (Kopya)` }),
      })
      const json = await res.json()
      if (res.ok && json.data?.targetBoardId) {
        toast.success("Pano tamamen çoğaltıldı")
        onBoardDuplicated(json.data.targetBoardId)
        onClose()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleCopyToOtherBoard = async (mode: "copy_frame" | "copy_objects") => {
    if (!targetBoardId) {
      toast.error("Lütfen hedef panoyu seçin.")
      return
    }
    setBusy(true)
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          targetBoardId,
          frameId: mode === "copy_frame" ? frameId : undefined,
          objectIds: mode === "copy_objects" ? selectedObjectIds : undefined,
        }),
      })
      const json = await res.json()
      if (res.ok) {
        toast.success(`${json.data.copiedObjects} nesne hedef panoya kopyalandı`)
        onClose()
      } else {
        toast.error(json.error || "Kopyalanamadı")
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg bg-white border border-[var(--line)] rounded-[22px] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSection("export")}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                section === "export" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--text-2)]"
              }`}
            >
              Dışa Aktar & Yazdır
            </button>
            <button
              type="button"
              onClick={() => setSection("copy")}
              className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                section === "copy" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--text-2)]"
              }`}
            >
              Pano / Nesne Kopyala
            </button>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {section === "export" ? (
            <>
              <div className="space-y-1.5">
                <label className="eyebrow-label block">Dışa Aktarma Kapsamı</label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { k: "all", lbl: "Tüm Pano" },
                      { k: "viewport", lbl: "Mevcut Görünüm" },
                      { k: "frame", lbl: "Belirli Çerçeve" },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.k}
                      type="button"
                      onClick={() => setScope(o.k)}
                      className={`py-2 px-2 rounded-xl border font-medium cursor-pointer ${
                        scope === o.k
                          ? "bg-[var(--brand-soft)] border-[var(--brand)] text-[var(--brand)]"
                          : "bg-white border-[var(--line)] text-[var(--text-2)]"
                      }`}
                    >
                      {o.lbl}
                    </button>
                  ))}
                </div>
                {scope === "frame" && (
                  <select
                    value={frameId}
                    onChange={(e) => setFrameId(e.target.value)}
                    className="w-full mt-2 px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                  >
                    {frames.map((f) => (
                      <option key={f.id} value={f.id}>{f.title}</option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    await exportBoardAsPng(exportArgs, `${slug}.png`)
                    toast.success("PNG dosyası indirildi")
                  }}
                  className="p-3 rounded-xl border border-[var(--line)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <ImageIcon className="w-5 h-5 text-[var(--brand)]" />
                  <div className="text-left">
                    <div className="font-semibold text-[var(--navy)]">PNG Görsel</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Yüksek çözünürlük (2x)</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportBoardAsSvg(exportArgs, `${slug}.svg`)
                    toast.success("SVG vektör indirildi")
                  }}
                  className="p-3 rounded-xl border border-[var(--line)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="w-5 h-5 text-[var(--brand)]" />
                  <div className="text-left">
                    <div className="font-semibold text-[var(--navy)]">SVG Vektör</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Kayıpsız ölçeklenebilir</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await exportBoardAsPdf(exportArgs, `${slug}.pdf`)
                    toast.success("PDF belgesi oluşturuldu")
                  }}
                  className="p-3 rounded-xl border border-[var(--line)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileText className="w-5 h-5 text-[var(--bad)]" />
                  <div className="text-left">
                    <div className="font-semibold text-[var(--navy)]">PDF Döküman</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Sunum ve arşivleme için</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportBoardAsJson({ board, objects, connections, frames, layers }, `${slug}.json`)
                    toast.success("JSON pano verisi indirildi")
                  }}
                  className="p-3 rounded-xl border border-[var(--line)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <FileJson className="w-5 h-5 text-[var(--ok)]" />
                  <div className="text-left">
                    <div className="font-semibold text-[var(--navy)]">JSON Yedek</div>
                    <div className="text-[10px] text-[var(--text-muted)]">Tam düzenlenebilir veri</div>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[var(--line-soft)]">
                <button
                  type="button"
                  onClick={() => openBoardPrintView(exportArgs)}
                  className="flex-1 py-2 rounded-full border border-[var(--line)] hover:bg-[var(--muted-bg)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Yazdırma Görünümü
                </button>
                <label className="flex-1 py-2 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4" /> JSON İçe Aktar
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0]
                      if (!f) return
                      try {
                        const parsed = JSON.parse(await f.text())
                        onImportJson(parsed)
                        onClose()
                      } catch {
                        toast.error("Geçersiz JSON dosyası")
                      }
                    }}
                  />
                </label>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-line)] flex items-center justify-between gap-3">
                <div>
                  <div className="font-semibold text-[var(--navy)]">Tüm Panoyu Çoğalt</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Bütün katman, çerçeve ve nesnelerle yeni kopya pano açar.</div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDuplicateFull}
                  className="btn-brand-primary px-3.5 py-1.5 text-xs shrink-0 cursor-pointer"
                >
                  Panoyu Çoğalt
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2.5">
                <div className="font-semibold text-[var(--navy)]">Başka Panoya Kopyala</div>
                <select
                  value={targetBoardId}
                  onChange={(e) => setTargetBoardId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                >
                  <option value="">Hedef pano seçin...</option>
                  {otherBoards.map((b) => (
                    <option key={b.id} value={b.id}>{b.title}</option>
                  ))}
                </select>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy || !targetBoardId || selectedObjectIds.length === 0}
                    onClick={() => handleCopyToOtherBoard("copy_objects")}
                    className="flex-1 py-2 rounded-full bg-[var(--brand)] text-white font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Seçili {selectedObjectIds.length} Nesneyi Kopyala
                  </button>
                  <button
                    type="button"
                    disabled={busy || !targetBoardId || frames.length === 0}
                    onClick={() => handleCopyToOtherBoard("copy_frame")}
                    className="flex-1 py-2 rounded-full bg-[var(--navy)] text-white font-medium disabled:opacity-40 cursor-pointer"
                  >
                    Çerçeveyi Kopyala
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// 6. PRESENTATION MODE CONTROLLER BAR
// ═════════════════════════════════════════════════════════════════════════════
export function PresentationControlBar({
  frames,
  activeSlideIndex,
  onSelectSlide,
  onZoomIn,
  onZoomOut,
  onSwitchBoard,
  onExit,
  allBoards,
  currentBoardId,
}: {
  frames: BoardFrame[]
  activeSlideIndex: number
  onSelectSlide: (idx: number) => void
  onZoomIn: () => void
  onZoomOut: () => void
  onSwitchBoard: (boardId: string) => void
  onExit: () => void
  allBoards: Board[]
  currentBoardId: string
}) {
  const sorted = [...frames].sort((a, b) => a.orderIndex - b.orderIndex)
  const current = sorted[activeSlideIndex]

  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 bg-[var(--navy)] text-white rounded-full px-4 py-2 shadow-2xl flex items-center gap-3 select-none border border-white/15">
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90">
        <Play className="w-3.5 h-3.5 text-[var(--sky)] fill-current" />
        Sunum Modu
      </span>
      <span className="h-4 w-px bg-white/20" />

      <button
        type="button"
        disabled={activeSlideIndex <= 0}
        onClick={() => onSelectSlide(activeSlideIndex - 1)}
        className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <div className="text-xs font-medium min-w-[160px] text-center truncate">
        {sorted.length > 0 ? `${activeSlideIndex + 1}/${sorted.length} · ${current?.title || ""}` : "Tüm Pano Görünümü"}
      </div>
      <button
        type="button"
        disabled={activeSlideIndex >= sorted.length - 1}
        onClick={() => onSelectSlide(activeSlideIndex + 1)}
        className="p-1.5 rounded-full hover:bg-white/10 disabled:opacity-30 cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      <span className="h-4 w-px bg-white/20" />
      <button type="button" onClick={onZoomOut} title="Uzaklaştır" className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"><ZoomOut className="w-3.5 h-3.5" /></button>
      <button type="button" onClick={onZoomIn} title="Yakınlaştır" className="p-1.5 rounded-full hover:bg-white/10 cursor-pointer"><ZoomIn className="w-3.5 h-3.5" /></button>

      {allBoards.length > 1 && (
        <select
          value={currentBoardId}
          onChange={(e) => onSwitchBoard(e.target.value)}
          className="bg-white/10 text-white text-xs rounded-full px-2.5 py-1 outline-none border border-white/20 max-w-[170px]"
        >
          {allBoards.map((b) => (
            <option key={b.id} value={b.id} className="text-[var(--navy)]">
              {b.title}
            </option>
          ))}
        </select>
      )}

      <button
        type="button"
        onClick={onExit}
        className="px-3 py-1 rounded-full bg-white text-[var(--navy)] text-xs font-semibold hover:bg-[var(--brand-soft)] cursor-pointer"
      >
        Çıkış (Esc)
      </button>
    </div>
  )
}
