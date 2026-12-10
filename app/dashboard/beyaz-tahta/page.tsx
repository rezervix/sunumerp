"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  Clock,
  Copy,
  FolderKanban,
  GitBranch,
  Layers,
  LayoutTemplate,
  Link2,
  Plus,
  Search,
  Share2,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react"
import { toast } from "sonner"
import {
  BOARD_CATEGORY_LABELS,
  BOARD_VISIBILITY_LABELS,
} from "@/lib/whiteboard/constants"
import { TemplateGalleryModal } from "@/components/whiteboard/BoardModals"
import type { WhiteboardMetaLookups } from "@/components/whiteboard/InspectorPanel"
import type {
  Board,
  BoardCategory,
  BoardTemplate,
  BoardVisibility,
} from "@/lib/whiteboard/types"

type HubTab = "all" | "recent" | "favorites" | "personal" | "shared" | "department" | "project"

export default function WhiteboardHubPage() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [boards, setBoards] = useState<Board[]>([])
  const [meta, setMeta] = useState<WhiteboardMetaLookups | null>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<HubTab>("all")
  const [category, setCategory] = useState<BoardCategory | "all">("all")
  const [search, setSearch] = useState("")

  // Modals
  const [createOpen, setCreateOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // New Board form
  const [newTitle, setNewTitle] = useState("")
  const [newDesc, setNewDesc] = useState("")
  const [newCategory, setNewCategory] = useState<BoardCategory>("project")
  const [newVisibility, setNewVisibility] = useState<BoardVisibility>("team")
  const [newProjectId, setNewProjectId] = useState("")
  const [newCustomerId, setNewCustomerId] = useState("")
  const [newTemplateId, setNewTemplateId] = useState("")
  const [templates, setTemplates] = useState<BoardTemplate[]>([])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ tab, category })
      if (search.trim()) qs.set("search", search.trim())
      const [bRes, mRes, tRes] = await Promise.all([
        fetch(`/api/whiteboards?${qs.toString()}`),
        fetch("/api/whiteboards/meta"),
        fetch("/api/whiteboards/templates"),
      ])
      if (bRes.ok) {
        const bj = await bRes.json()
        setBoards(bj.data || [])
      }
      if (mRes.ok) setMeta(await mRes.json())
      if (tRes.ok) {
        const tj = await tRes.json()
        setTemplates(tj.data || [])
      }
    } catch {
      toast.error("Beyaz tahta listesi yüklenemedi")
    } finally {
      setLoading(false)
    }
  }, [tab, category, search])

  useEffect(() => {
    const t = setTimeout(loadData, 140)
    return () => clearTimeout(t)
  }, [loadData])

  useEffect(() => {
    if (searchParams.get("new") === "1") {
      setCreateOpen(true)
    }
  }, [searchParams])

  const kpis = useMemo(() => {
    const total = boards.length
    const favs = boards.filter((b) => b.isFavorite).length
    const totalObjects = boards.reduce((acc, b) => acc + (b.objectCount || 0), 0)
    const totalErpLinks = boards.reduce((acc, b) => acc + (b.erpLinkCount || 0), 0)
    return { total, favs, totalObjects, totalErpLinks }
  }, [boards])

  const handleCreateBoard = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) {
      toast.error("Pano adı zorunludur.")
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/whiteboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle.trim(),
          description: newDesc.trim(),
          category: newCategory,
          visibility: newVisibility,
          projectId: newProjectId || null,
          customerId: newCustomerId || null,
          templateId: newTemplateId || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "Pano oluşturulamadı.")
        return
      }
      toast.success("Yeni beyaz tahta oluşturuldu")
      setCreateOpen(false)
      router.push(`/dashboard/beyaz-tahta/${json.data.id}`)
    } finally {
      setSubmitting(false)
    }
  }

  const handleCreateFromTemplate = async (tpl: BoardTemplate) => {
    const res = await fetch("/api/whiteboards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${tpl.name}`,
        description: tpl.description,
        category: tpl.category === "mindmap" ? "mindmap" : tpl.category === "sales" ? "sales" : "planning",
        visibility: "team",
        templateId: tpl.id,
      }),
    })
    if (res.ok) {
      const json = await res.json()
      toast.success(`"${tpl.name}" şablonundan pano oluşturuldu`)
      router.push(`/dashboard/beyaz-tahta/${json.data.id}`)
    }
  }

  const handleToggleFavorite = async (e: React.MouseEvent, b: Board) => {
    e.preventDefault()
    e.stopPropagation()
    const res = await fetch(`/api/whiteboards/${b.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toggleFavorite: !b.isFavorite }),
    })
    if (res.ok) {
      setBoards((prev) =>
        prev.map((x) => (x.id === b.id ? { ...x, isFavorite: !b.isFavorite } : x))
      )
    }
  }

  const handleDuplicate = async (e: React.MouseEvent, b: Board) => {
    e.preventDefault()
    e.stopPropagation()
    const res = await fetch(`/api/whiteboards/${b.id}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "full_board", newTitle: `${b.title} (Kopya)` }),
    })
    if (res.ok) {
      toast.success("Pano çoğaltıldı")
      loadData()
    }
  }

  const handleDelete = async (e: React.MouseEvent, b: Board) => {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm(`"${b.title}" panosunu silmek istediğinize emin misiniz?`)) return
    const res = await fetch(`/api/whiteboards/${b.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Pano silindi")
      setBoards((prev) => prev.filter((x) => x.id !== b.id))
    } else {
      const err = await res.json().catch(() => ({}))
      toast.error(err.error || "Pano silinemedi")
    }
  }

  return (
    <div className="space-y-8">
      {/* ÜST BAŞLIK & AKSİYONLAR */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="eyebrow-label">Görsel İş Birliği & Süreç Tasarımı</span>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--navy)] mt-0.5">
            Akıllı Beyaz Tahta & Zihin Haritası
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
            Sonsuz çalışma alanında fikirleri planlara, planları doğrudan Sunum ERP görev, teklif ve süreçlerine dönüştürün.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setTemplatesOpen(true)}
            className="btn-brand-secondary px-4 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <LayoutTemplate className="w-4 h-4 text-[var(--brand)]" />
            Şablonlardan Oluştur ({templates.length || 24})
          </button>
          <button
            type="button"
            onClick={() => {
              setNewTitle("")
              setNewDesc("")
              setNewTemplateId("")
              setCreateOpen(true)
            }}
            className="btn-brand-primary px-5 py-2.5 text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Yeni Pano Oluştur
          </button>
        </div>
      </div>

      {/* KUTUSUZ KURUMSAL KPI ŞERİDİ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-4 border-y border-[var(--line)]">
        <div>
          <div className="eyebrow-label flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--brand)]" /> Aktif Panolar
          </div>
          <div className="text-3xl font-light text-[var(--navy)] mt-1 tabular-nums">{kpis.total}</div>
        </div>
        <div>
          <div className="eyebrow-label flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-[var(--warn-fill)]" /> Favori Panolar
          </div>
          <div className="text-3xl font-light text-[var(--navy)] mt-1 tabular-nums">{kpis.favs}</div>
        </div>
        <div>
          <div className="eyebrow-label flex items-center gap-1.5">
            <GitBranch className="w-3.5 h-3.5 text-[var(--brand)]" /> Görsel Nesne
          </div>
          <div className="text-3xl font-light text-[var(--navy)] mt-1 tabular-nums">{kpis.totalObjects}</div>
        </div>
        <div>
          <div className="eyebrow-label flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5 text-[var(--ok)]" /> Canlı ERP Bağlantısı
          </div>
          <div className="text-3xl font-light text-[var(--brand)] mt-1 tabular-nums">{kpis.totalErpLinks}</div>
        </div>
      </div>

      {/* SEKMELER, ARAMA VE KATEGORİ FİLTRELERİ */}
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 flex-wrap bg-white/80 backdrop-blur-xl p-1 rounded-full border border-[var(--line)]">
            {(
              [
                { id: "all", label: "Tümü" },
                { id: "recent", label: "Son Kullanılanlar" },
                { id: "favorites", label: "Favoriler" },
                { id: "personal", label: "Kişisel" },
                { id: "shared", label: "Paylaşılanlar" },
                { id: "department", label: "Departman" },
                { id: "project", label: "Projeler" },
              ] as Array<{ id: HubTab; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  tab === t.id
                    ? "bg-[var(--brand)] text-white shadow-xs"
                    : "text-[var(--text-2)] hover:text-[var(--text)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pano veya departman ara..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-[var(--line)] rounded-full text-xs outline-none focus:border-[var(--brand)]"
            />
          </div>
        </div>

        {/* Kategori Filtreleri */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setCategory("all")}
            className={`px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
              category === "all"
                ? "bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)] font-semibold"
                : "bg-white border-[var(--line)] text-[var(--text-2)]"
            }`}
          >
            Tüm Kategoriler
          </button>
          {(Object.entries(BOARD_CATEGORY_LABELS) as [BoardCategory, string][]).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setCategory(k)}
              className={`px-3 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                category === k
                  ? "bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)] font-semibold"
                  : "bg-white border-[var(--line)] text-[var(--text-2)] hover:border-[var(--brand-line)]"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      {/* PANO KARTLARI IZGARASI */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-56 rounded-[20px] bg-white/60 border border-[var(--line)] animate-pulse" />
          ))}
        </div>
      ) : boards.length === 0 ? (
        <div className="surface-glass p-12 text-center space-y-4">
          <div className="size-14 rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center mx-auto">
            <Layers className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[var(--navy)]">Bu filtrede pano bulunamadı</h3>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Yeni bir boş beyaz tahta oluşturabilir veya 24 kurumsal şablondan biriyle hemen başlayabilirsiniz.
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button type="button" onClick={() => setTemplatesOpen(true)} className="btn-brand-secondary px-4 py-2 text-xs cursor-pointer">
              Şablon Galerisi
            </button>
            <button type="button" onClick={() => setCreateOpen(true)} className="btn-brand-primary px-4 py-2 text-xs cursor-pointer">
              + Yeni Pano
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {boards.map((b) => (
            <Link
              key={b.id}
              href={`/dashboard/beyaz-tahta/${b.id}`}
              className="group surface-opaque hover:border-[var(--brand-line)] hover:shadow-lg transition-all flex flex-col justify-between overflow-hidden"
            >
              {/* Kurumsal Önizleme Başlığı */}
              <div className="h-28 px-5 pt-4 pb-3 bg-gradient-to-br from-[var(--brand-soft)] via-white to-[var(--page)] border-b border-[var(--line-soft)] relative overflow-hidden">
                <div
                  className="absolute inset-0 opacity-45"
                  style={{
                    backgroundImage: "radial-gradient(circle, rgba(18,103,230,0.22) 1px, transparent 1px)",
                    backgroundSize: "16px 16px",
                  }}
                />
                <div className="relative flex items-start justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/90 border border-[var(--brand-line)] text-[10.5px] font-semibold text-[var(--brand)]">
                    {BOARD_CATEGORY_LABELS[b.category] || b.category}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(e, b)}
                      title="Favori"
                      className="p-1.5 rounded-full bg-white/90 border border-[var(--line)] hover:border-[var(--brand-line)] cursor-pointer"
                    >
                      <Star
                        className={`w-3.5 h-3.5 ${
                          b.isFavorite ? "text-[var(--warn-fill)] fill-current" : "text-[var(--text-muted)]"
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDuplicate(e, b)}
                      title="Panoyu Çoğalt"
                      className="p-1.5 rounded-full bg-white/90 border border-[var(--line)] hover:border-[var(--brand-line)] text-[var(--text-2)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    {b.effectivePermissions?.canDelete && (
                      <button
                        type="button"
                        onClick={(e) => handleDelete(e, b)}
                        title="Panoyu Sil"
                        className="p-1.5 rounded-full bg-white/90 border border-[var(--line)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)] text-[var(--text-muted)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="relative mt-4 flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-md bg-white/90 border border-[var(--line)] text-[10px] font-medium text-[var(--navy)]">
                    {BOARD_VISIBILITY_LABELS[b.visibility]}
                  </span>
                  {(b.erpLinkCount || 0) > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-[var(--brand)] text-white text-[10px] font-semibold inline-flex items-center gap-1">
                      <Link2 className="w-3 h-3" /> {b.erpLinkCount} ERP Kaydı
                    </span>
                  )}
                </div>
              </div>

              {/* Kart Gövdesi */}
              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--navy)] group-hover:text-[var(--brand)] transition-colors line-clamp-1">
                    {b.title}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] line-clamp-2 mt-1 leading-relaxed">
                    {b.description || "Sonsuz beyaz tahta ve görsel süreç çalışma alanı."}
                  </p>
                </div>

                <div className="pt-3 border-t border-[var(--line-soft)] flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <FolderKanban className="w-3.5 h-3.5" /> {b.objectCount || 0} nesne
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" /> {b.memberCount || 1}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3 h-3" />
                    {new Date(b.updatedAt).toLocaleDateString("tr-TR")}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* YENİ PANO OLUŞTUR MODALI */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white border border-[var(--line)] rounded-[22px] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--line)] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--navy)]">Yeni Beyaz Tahta Oluştur</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateBoard} className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Pano Adı *</label>
                <input
                  required
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Örn: Q1 Kurumsal Satış Strateji Haritası"
                  className="w-full px-3 py-2 bg-[var(--page)] border border-[var(--line)] rounded-xl outline-none focus:border-[var(--brand)]"
                />
              </div>
              <div>
                <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Açıklama</label>
                <textarea
                  rows={2}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Panonun amacı ve kapsamı..."
                  className="w-full px-3 py-2 bg-[var(--page)] border border-[var(--line)] rounded-xl outline-none focus:border-[var(--brand)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Kategori</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as BoardCategory)}
                    className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                  >
                    {(Object.entries(BOARD_CATEGORY_LABELS) as [BoardCategory, string][]).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Görünürlük</label>
                  <select
                    value={newVisibility}
                    onChange={(e) => setNewVisibility(e.target.value as BoardVisibility)}
                    className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                  >
                    {(Object.entries(BOARD_VISIBILITY_LABELS) as [BoardVisibility, string][]).map(([k, lbl]) => (
                      <option key={k} value={k}>{lbl}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Bağlı Proje (Opsiyonel)</label>
                  <select
                    value={newProjectId}
                    onChange={(e) => setNewProjectId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                  >
                    <option value="">Seçilmedi</option>
                    {(meta?.projects || []).map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Bağlı Müşteri (Opsiyonel)</label>
                  <select
                    value={newCustomerId}
                    onChange={(e) => setNewCustomerId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                  >
                    <option value="">Seçilmedi</option>
                    {(meta?.customers || []).map((c) => (
                      <option key={c.id} value={c.id}>{c.company}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-[11px] font-medium text-[var(--text-2)] block mb-1">Başlangıç Şablonu (Opsiyonel)</label>
                <select
                  value={newTemplateId}
                  onChange={(e) => setNewTemplateId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-[var(--line)] rounded-xl"
                >
                  <option value="">Boş Sonsuz Çalışma Alanı</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--line-soft)]">
                <button type="button" onClick={() => setCreateOpen(false)} className="btn-brand-secondary px-4 py-2 text-xs cursor-pointer">
                  İptal
                </button>
                <button type="submit" disabled={submitting} className="btn-brand-primary px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50">
                  {submitting ? "Oluşturuluyor..." : "Panoyu Oluştur ve Aç"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ŞABLON GALERİSİ MODALI */}
      <TemplateGalleryModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        mode="create_only"
        onCreateBoardFromTemplate={handleCreateFromTemplate}
      />
    </div>
  )
}
