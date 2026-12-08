"use client"

import React, { useEffect, useMemo, useState } from "react"
import { Clock, GitCompare, History, RotateCcw, X } from "lucide-react"
import { toast } from "sonner"
import { computeLineDiff } from "@/lib/notes-tasks/diffHelper"
import { htmlToPlainText } from "@/lib/notes-tasks/htmlSanitizer"
import type { ExtendedNoteDTO, NoteVersionDTO } from "@/lib/notes-tasks/types"

interface NoteVersionHistoryModalProps {
  open: boolean
  noteId: string | null
  canEdit: boolean
  onRestored: (note: ExtendedNoteDTO) => void
  onClose: () => void
}

export function NoteVersionHistoryModal({
  open,
  noteId,
  canEdit,
  onRestored,
  onClose,
}: NoteVersionHistoryModalProps) {
  const [versions, setVersions] = useState<NoteVersionDTO[]>([])
  const [loading, setLoading] = useState(false)
  const [restoring, setRestoring] = useState(false)
  const [baseVersionNo, setBaseVersionNo] = useState<number | null>(null)
  const [targetVersionNo, setTargetVersionNo] = useState<number | null>(null)

  useEffect(() => {
    if (!open || !noteId) return
    let active = true
    setLoading(true)
    fetch(`/api/notes/${noteId}/versions`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return
        const list: NoteVersionDTO[] = Array.isArray(json?.data) ? json.data : []
        setVersions(list)
        if (list.length >= 2) {
          setTargetVersionNo(list[0].version)
          setBaseVersionNo(list[1].version)
        } else if (list.length === 1) {
          setTargetVersionNo(list[0].version)
          setBaseVersionNo(list[0].version)
        }
      })
      .catch(() => toast.error("Sürüm geçmişi yüklenemedi."))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [open, noteId])

  const baseVer = useMemo(
    () => versions.find((v) => v.version === baseVersionNo) ?? null,
    [versions, baseVersionNo]
  )
  const targetVer = useMemo(
    () => versions.find((v) => v.version === targetVersionNo) ?? null,
    [versions, targetVersionNo]
  )

  const diff = useMemo(() => {
    if (!baseVer || !targetVer) return null
    return computeLineDiff(htmlToPlainText(baseVer.content), htmlToPlainText(targetVer.content))
  }, [baseVer, targetVer])

  const handleRestore = async (versionNumber: number) => {
    if (!noteId || !canEdit) return
    setRestoring(true)
    try {
      const res = await fetch(`/api/notes/${noteId}/versions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: versionNumber }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Sürüm geri yüklenemedi.")
        return
      }
      toast.success(`Sürüm v${versionNumber} yeni sürüm olarak geri yüklendi.`)
      onRestored(json)
      onClose()
    } catch {
      toast.error("Sürüm geri yükleme sırasında hata oluştu.")
    } finally {
      setRestoring(false)
    }
  }

  if (!open || !noteId) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line-soft)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--brand)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">Sürüm Geçmişi ve Fark Görünümü</h3>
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
          {/* Sol: Sürüm Listesi */}
          <div className="border-b border-[var(--line-soft)] md:col-span-4 md:border-b-0 md:border-r overflow-y-auto p-3 space-y-2 bg-[var(--page)]">
            {loading ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">Sürümler yükleniyor…</div>
            ) : versions.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Henüz kayıtlı sürüm bulunmuyor.
              </div>
            ) : (
              versions.map((v, idx) => {
                const isTarget = v.version === targetVersionNo
                return (
                  <div
                    key={v.id}
                    onClick={() => {
                      setTargetVersionNo(v.version)
                      const older = versions[idx + 1]
                      setBaseVersionNo(older ? older.version : v.version)
                    }}
                    className={`cursor-pointer rounded-[var(--radius-control)] border p-3 transition-colors ${
                      isTarget
                        ? "border-[var(--brand-line)] bg-[var(--brand-soft)]"
                        : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--muted-bg)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text)]">
                        Sürüm v{v.version}
                        {idx === 0 && (
                          <span className="ml-1.5 rounded-full bg-[var(--ok-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--ok)]">
                            Güncel
                          </span>
                        )}
                      </span>
                      {canEdit && idx > 0 && (
                        <button
                          type="button"
                          disabled={restoring}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleRestore(v.version)
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Geri Dön
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-2)] line-clamp-1">{v.changeSummary || v.title}</p>
                    <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>{v.createdBy?.fullName || "Kullanıcı"}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-3 w-3" />
                        {new Date(v.createdAt).toLocaleString("tr-TR")}
                      </span>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          {/* Sağ: İki Sürüm Arası Fark */}
          <div className="flex flex-col md:col-span-8 overflow-hidden p-4">
            {versions.length > 0 && (
              <div className="mb-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2 text-xs">
                <GitCompare className="h-4 w-4 text-[var(--brand)]" />
                <span className="text-[var(--text-muted)]">Karşılaştır:</span>
                <select
                  value={baseVersionNo ?? ""}
                  onChange={(e) => setBaseVersionNo(Number(e.target.value))}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.version}>
                      v{v.version} ({new Date(v.createdAt).toLocaleDateString("tr-TR")})
                    </option>
                  ))}
                </select>
                <span className="text-[var(--text-muted)]">→</span>
                <select
                  value={targetVersionNo ?? ""}
                  onChange={(e) => setTargetVersionNo(Number(e.target.value))}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                >
                  {versions.map((v) => (
                    <option key={v.id} value={v.version}>
                      v{v.version} ({new Date(v.createdAt).toLocaleDateString("tr-TR")})
                    </option>
                  ))}
                </select>
                {diff && (
                  <span className="ml-auto text-[11px] font-medium text-[var(--text-muted)]">
                    <span className="text-[var(--ok)]">+{diff.addedCount}</span> /{" "}
                    <span className="text-[var(--bad)]">-{diff.removedCount}</span>
                  </span>
                )}
              </div>
            )}

            {targetVer && (
              <div className="mb-2 text-xs text-[var(--text-2)]">
                <span className="font-semibold text-[var(--text)]">Başlık (v{targetVer.version}):</span>{" "}
                {targetVer.title}
              </div>
            )}

            <div className="flex-1 overflow-y-auto rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] font-mono text-xs">
              {!diff ? (
                <div className="p-6 text-center font-sans text-[var(--text-muted)]">
                  Karşılaştırmak için sol taraftan bir sürüm seçin.
                </div>
              ) : (
                diff.lines.map((line, idx) => (
                  <div
                    key={idx}
                    className={`flex gap-3 border-b border-[var(--line-soft)] px-3 py-1 whitespace-pre-wrap break-words ${
                      line.type === "add"
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : line.type === "remove"
                          ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                          : "text-[var(--text-2)]"
                    }`}
                  >
                    <span className="w-6 shrink-0 select-none text-right text-[10px] opacity-60">
                      {line.oldLineNo ?? ""}
                    </span>
                    <span className="w-6 shrink-0 select-none text-right text-[10px] opacity-60">
                      {line.newLineNo ?? ""}
                    </span>
                    <span className="w-3 shrink-0 select-none font-bold">
                      {line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}
                    </span>
                    <span className="flex-1">{line.text || " "}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
