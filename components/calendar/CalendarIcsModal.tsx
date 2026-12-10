"use client"

import React, { useState } from "react"
import {
  Check,
  Copy,
  Download,
  FileUp,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  Rss,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { toast } from "sonner"
import type {
  CalendarCategoryDTO,
  CalendarFeedTokenDTO,
  ParsedIcsEvent,
} from "@/lib/calendar/pure/types"
import type { CalendarExternalCapabilities } from "@/lib/calendar/providers/adapters"

interface CalendarIcsModalProps {
  open: boolean
  branchId: string
  userTimezone: string
  defaultFromYmd: string
  defaultToYmd: string
  feedTokens: CalendarFeedTokenDTO[]
  categories: CalendarCategoryDTO[]
  externalCapabilities: CalendarExternalCapabilities
  onClose: () => void
  onRefreshBootstrap: () => void
  onImported: () => void
}

export function CalendarIcsModal({
  open,
  branchId,
  userTimezone,
  defaultFromYmd,
  defaultToYmd,
  feedTokens,
  categories,
  externalCapabilities,
  onClose,
  onRefreshBootstrap,
  onImported,
}: CalendarIcsModalProps) {
  const [tab, setTab] = useState<"export" | "subscribe" | "import">("export")
  const [fromYmd, setFromYmd] = useState(defaultFromYmd)
  const [toYmd, setToYmd] = useState(defaultToYmd)

  // Abonelik bağlantısı
  const [tokenLabel, setTokenLabel] = useState("Kişisel Takvim Aboneliği")
  const [creatingToken, setCreatingToken] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // İçe aktarma sihirbazı
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importCategoryId, setImportCategoryId] = useState("")
  const [previewLoading, setPreviewLoading] = useState(false)
  const [commitLoading, setCommitLoading] = useState(false)
  const [previewData, setPreviewData] = useState<{
    events: Array<ParsedIcsEvent & { isDuplicate: boolean }>
    newCount: number
    duplicateCount: number
    warnings: string[]
  } | null>(null)

  if (!open) return null

  const configuredExternal = externalCapabilities.calendarSync.filter((c) => c.configured)

  const handleDownloadIcs = () => {
    const url = `/api/calendar/ics/export?branchId=${encodeURIComponent(branchId)}&from=${encodeURIComponent(
      fromYmd
    )}&to=${encodeURIComponent(toYmd)}`
    window.open(url, "_blank", "noopener,noreferrer")
    toast.success(".ics dosyası indiriliyor...")
  }

  const handleCreateToken = async (revokeExistingId?: string) => {
    setCreatingToken(true)
    try {
      const res = await fetch("/api/calendar/feed-tokens", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          label: tokenLabel.trim() || "Kişisel Takvim Aboneliği",
          revokeExistingId: revokeExistingId || null,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(
        revokeExistingId ? "Abonelik bağlantısı yenilendi (eski bağlantı iptal edildi)." : "Abonelik bağlantısı oluşturuldu."
      )
      onRefreshBootstrap()
    } catch {
      toast.error("Abonelik bağlantısı oluşturulamadı.")
    } finally {
      setCreatingToken(false)
    }
  }

  const handleRevokeToken = async (id: string) => {
    const res = await fetch(`/api/calendar/feed-tokens?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    })
    if (res.ok) {
      toast.success("Abonelik bağlantısı iptal edildi.")
      onRefreshBootstrap()
    } else {
      toast.error("Bağlantı iptal edilemedi.")
    }
  }

  const buildFullFeedUrl = (feedPath: string) => {
    if (typeof window === "undefined") return feedPath
    return `${window.location.origin}${feedPath}`
  }

  const handleCopy = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(id)
      toast.success("Abonelik bağlantısı kopyalandı.")
      setTimeout(() => setCopiedId(null), 2000)
    } catch {
      toast.error("Panoya kopyalanamadı.")
    }
  }

  const handlePreviewImport = async (file: File) => {
    setImportFile(file)
    setPreviewLoading(true)
    setPreviewData(null)
    try {
      const fd = new FormData()
      fd.append("file", file)
      fd.append("mode", "preview")
      fd.append("branchId", branchId)
      fd.append("timezone", userTimezone)
      const res = await fetch("/api/calendar/ics/import", { method: "POST", body: fd })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "ICS dosyası okunamadı.")
        return
      }
      setPreviewData(json)
    } catch {
      toast.error("Önizleme oluşturulamadı.")
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleCommitImport = async () => {
    if (!importFile) return
    setCommitLoading(true)
    try {
      const fd = new FormData()
      fd.append("file", importFile)
      fd.append("mode", "commit")
      fd.append("branchId", branchId)
      fd.append("timezone", userTimezone)
      if (importCategoryId) fd.append("categoryId", importCategoryId)
      const res = await fetch("/api/calendar/ics/import", { method: "POST", body: fd })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "İçe aktarma başarısız.")
        return
      }
      toast.success(
        `${json.importedCount} etkinlik içe aktarıldı (${json.skippedDuplicates} mükerrer atlandı).`
      )
      setPreviewData(null)
      setImportFile(null)
      onImported()
      onClose()
    } catch {
      toast.error("İçe aktarma sırasında hata oluştu.")
    } finally {
      setCommitLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Rss className="h-4 w-4 text-[var(--brand)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">ICS Dışa / İçe Aktarma ve Paylaşım</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sekmeler */}
        <div className="flex border-b border-[var(--line)] bg-[var(--page)]/50 px-5 pt-2 text-xs">
          {[
            { id: "export" as const, label: "ICS İndir", Icon: Download },
            { id: "subscribe" as const, label: "Abonelik Bağlantısı", Icon: Link2 },
            { id: "import" as const, label: "ICS İçe Aktar", Icon: FileUp },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`mr-1 inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold transition-colors ${
                tab === t.id
                  ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                  : "border-transparent text-[var(--text-2)] hover:text-[var(--text)]"
              }`}
            >
              <t.Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {tab === "export" && (
            <div className="space-y-4">
              <p className="text-[var(--text-2)]">
                Seçili tarih aralığındaki etkinlikleri standart iCalendar (.ics) biçiminde indirin.
                Yetkisiz olduğunuz özel etkinlikler yalnızca &ldquo;Meşgul&rdquo; bloğu olarak dışa aktarılır.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Başlangıç</label>
                  <input
                    type="date"
                    value={fromYmd}
                    onChange={(e) => setFromYmd(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Bitiş</label>
                  <input
                    type="date"
                    value={toYmd}
                    min={fromYmd}
                    onChange={(e) => setToYmd(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadIcs}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:bg-[var(--brand-hover)]"
              >
                <Download className="h-4 w-4" />
                .ics Dosyasını İndir
              </button>
            </div>
          )}

          {tab === "subscribe" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 text-[var(--brand)]">
                <div className="flex items-start gap-2">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <strong>Salt Okunur ICS Aboneliği:</strong> Bu bağlantıyı Google Takvim, Outlook veya
                    telefonunuzun takvim uygulamasına &ldquo;URL ile Abone Ol&rdquo; seçeneğinden
                    ekleyebilirsiniz. Güvenlik gereği tüm özel etkinlikler bu beslemede yalnızca
                    &ldquo;Meşgul&rdquo; olarak yayınlanır.
                  </div>
                </div>
              </div>

              {feedTokens.length > 0 ? (
                <div className="space-y-2.5">
                  {feedTokens.map((ft) => {
                    const fullUrl = buildFullFeedUrl(ft.feedUrl || `/api/calendar/feed/${ft.token}`)
                    return (
                      <div
                        key={ft.id}
                        className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--text)]">{ft.label}</span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {ft.lastAccessedAt
                              ? `Son erişim: ${new Date(ft.lastAccessedAt).toLocaleDateString("tr-TR")}`
                              : "Henüz çekilmedi"}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            readOnly
                            value={fullUrl}
                            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-2)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleCopy(ft.id, fullUrl)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                          >
                            {copiedId === ft.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                            Kopyala
                          </button>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={creatingToken}
                            onClick={() => handleCreateToken(ft.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                          >
                            <RefreshCw className="h-3 w-3" />
                            Bağlantıyı Yenile
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeToken(ft.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--bad)] bg-[var(--bad-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--bad)]"
                          >
                            <Trash2 className="h-3 w-3" />
                            İptal Et
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-[var(--text-muted)]">Aktif abonelik bağlantınız bulunmuyor.</p>
              )}

              <div className="flex gap-2 border-t border-[var(--line-soft)] pt-3">
                <input
                  type="text"
                  value={tokenLabel}
                  onChange={(e) => setTokenLabel(e.target.value)}
                  placeholder="Bağlantı etiketi (ör. Telefon Takvimim)"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                />
                <button
                  type="button"
                  disabled={creatingToken}
                  onClick={() => handleCreateToken()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                >
                  {creatingToken && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Yeni Bağlantı Oluştur
                </button>
              </div>

              {/* Yalnızca ortam anahtarıyla gerçekten yapılandırılmış dış senkron sağlayıcıları */}
              {configuredExternal.length > 0 && (
                <div className="space-y-2 border-t border-[var(--line-soft)] pt-3">
                  <div className="font-semibold text-[var(--text)]">Yapılandırılmış Harici Takvimler</div>
                  <div className="flex flex-wrap gap-2">
                    {configuredExternal.map((ext) => (
                      <span
                        key={ext.id}
                        className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 font-medium text-[var(--text-2)]"
                      >
                        {ext.displayName} (Etkin)
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "import" && (
            <div className="space-y-4">
              <p className="text-[var(--text-2)]">
                Herhangi bir takvim uygulamasından dışa aktardığınız <code>.ics</code> dosyasını yükleyin.
                Önce önizleme yapılır, aynı <code>UID</code> değerine sahip mükerrer kayıtlar otomatik olarak
                engellenir.
              </p>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[var(--line)] bg-[var(--page)] p-6 text-center transition-colors hover:border-[var(--brand)]">
                {previewLoading ? (
                  <Loader2 className="mb-2 h-6 w-6 animate-spin text-[var(--brand)]" />
                ) : (
                  <Upload className="mb-2 h-6 w-6 text-[var(--brand)]" />
                )}
                <span className="font-semibold text-[var(--text)]">
                  {importFile ? importFile.name : ".ics dosyasını seçin veya tıklayın"}
                </span>
                <span className="mt-1 text-[11px] text-[var(--text-muted)]">En fazla 5 MB</span>
                <input
                  type="file"
                  accept=".ics,text/calendar"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) handlePreviewImport(f)
                  }}
                />
              </label>

              {previewData && (
                <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full bg-[var(--ok-soft)] px-2.5 py-1 font-semibold text-[var(--ok)]">
                      {previewData.newCount} yeni etkinlik
                    </span>
                    <span className="rounded-full bg-[var(--warn-soft)] px-2.5 py-1 font-semibold text-[var(--warn)]">
                      {previewData.duplicateCount} mükerrer (atlanacak)
                    </span>
                  </div>

                  {previewData.warnings.length > 0 && (
                    <div className="rounded-lg bg-[var(--warn-soft)] p-2 text-[11px] text-[var(--warn)]">
                      {previewData.warnings.join(" · ")}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block font-semibold text-[var(--text)]">
                      İçe Aktarılanlar İçin Kategori (Opsiyonel)
                    </label>
                    <select
                      value={importCategoryId}
                      onChange={(e) => setImportCategoryId(e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="">Kategorisiz</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="max-h-44 space-y-1 overflow-y-auto">
                    {previewData.events.slice(0, 20).map((ev, i) => (
                      <div
                        key={ev.uid + i}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--text)]">{ev.title}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {ev.allDay ? ev.allDayStartDate : ev.startDate.slice(0, 16).replace("T", " ")}
                            {ev.recurrenceRule ? " · Tekrarlı" : ""}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            ev.isDuplicate
                              ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                              : "bg-[var(--ok-soft)] text-[var(--ok)]"
                          }`}
                        >
                          {ev.isDuplicate ? "Mevcut" : "Yeni"}
                        </span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={commitLoading || previewData.newCount === 0}
                    onClick={handleCommitImport}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    {commitLoading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {previewData.newCount} Etkinliği İçe Aktar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
