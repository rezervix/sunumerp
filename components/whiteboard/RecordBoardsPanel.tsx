"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ExternalLink, Layers, Link2, Plus, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { BOARD_CATEGORY_LABELS } from "@/lib/whiteboard/constants"
import type { Board } from "@/lib/whiteboard/types"

interface RecordBoardsPanelProps {
  recordType: "customer" | "project"
  recordId: string
  recordTitle: string
}

/**
 * Müşteri ve Proje detay ekranlarına gömülen Beyaz Tahta entegrasyon bileşeni (Bölüm 5.4).
 * Kayda bağlı mevcut panoları listeler ve tek tıkla kayda bağlı yeni pano açar.
 */
export function RecordBoardsPanel({
  recordType,
  recordId,
  recordTitle,
}: RecordBoardsPanelProps) {
  const router = useRouter()
  const [boards, setBoards] = useState<Board[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)

  const loadBoards = async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (recordType === "customer") qs.set("customerId", recordId)
      else qs.set("projectId", recordId)
      const res = await fetch(`/api/whiteboards?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setBoards(json.data || [])
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (recordId) loadBoards()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId, recordType])

  const handleCreateLinkedBoard = async () => {
    setCreating(true)
    try {
      const res = await fetch("/api/whiteboards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: `${recordTitle} — Çalışma Panosu`,
          description: `${recordType === "project" ? "Proje" : "Müşteri"} kaydına bağlı görsel planlama ve süreç panosu`,
          category: recordType === "project" ? "project" : "sales",
          visibility: recordType === "project" ? "project" : "team",
          projectId: recordType === "project" ? recordId : null,
          customerId: recordType === "customer" ? recordId : null,
          templateId: recordType === "project" ? "tpl-project-plan" : "tpl-customer-journey",
        }),
      })
      if (res.ok) {
        const json = await res.json()
        toast.success("Bağlı beyaz tahta oluşturuldu")
        router.push(`/dashboard/beyaz-tahta/${json.data.id}`)
      } else {
        toast.error("Pano oluşturulamadı")
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="bg-white/85 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-4 space-y-3 shadow-xs">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="size-8 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center">
            <Layers className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[var(--navy)]">
              İlişkili Beyaz Tahta & Zihin Haritası Panoları
            </h3>
            <p className="text-[11px] text-[var(--text-muted)]">
              {recordTitle} için görsel süreç, görev ve beyin fırtınası çalışma alanları
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={creating}
          onClick={handleCreateLinkedBoard}
          className="btn-brand-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-3.5 h-3.5" />
          {creating ? "Oluşturuluyor..." : "Yeni Bağlı Pano Aç"}
        </button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-xs text-[var(--text-muted)]">Panolar yükleniyor...</div>
      ) : boards.length === 0 ? (
        <div className="p-4 rounded-xl bg-[var(--page)] border border-dashed border-[var(--line)] text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[var(--brand)]" />
          <span>Bu kayıtla ilişkili beyaz tahta henüz yok. Tek tıkla hazır şablonlu yeni bir pano oluşturabilirsiniz.</span>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {boards.map((b) => (
            <Link
              key={b.id}
              href={`/dashboard/beyaz-tahta/${b.id}`}
              className="p-3 rounded-xl border border-[var(--line)] bg-[var(--page)]/60 hover:bg-[var(--brand-soft)]/40 hover:border-[var(--brand-line)] transition-all flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--navy)] truncate">{b.title}</div>
                <div className="text-[10.5px] text-[var(--text-muted)] flex items-center gap-2 mt-0.5">
                  <span>{BOARD_CATEGORY_LABELS[b.category] || b.category}</span>
                  <span>•</span>
                  <span>{b.objectCount || 0} nesne</span>
                  {(b.erpLinkCount || 0) > 0 && (
                    <>
                      <span>•</span>
                      <span className="text-[var(--brand)] inline-flex items-center gap-0.5">
                        <Link2 className="w-3 h-3" /> {b.erpLinkCount} ERP
                      </span>
                    </>
                  )}
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[var(--brand)] shrink-0" />
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
