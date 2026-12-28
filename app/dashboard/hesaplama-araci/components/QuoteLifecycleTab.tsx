"use client"

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  formatQuotePdfCode,
  QUOTE_STATUS_META,
  type QuoteVersionDiffResult,
} from "@/lib/calculator/engine"
import {
  GitBranch,
  GitCompare,
  Layers,
  FileText,
  Link2,
  Send,
  CheckCircle2,
  ArrowRightCircle,
  Copy,
  Trash2,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Printer,
  Mail,
  Lock,
  Plus,
  AlertTriangle,
} from "lucide-react"
import { formatMoney, type CalcBootstrapData } from "./types"

interface QuoteLifecycleTabProps {
  calculationId: string | null
  bootstrap: CalcBootstrapData
  onStartRevisionFromVersion: (versionId: string) => Promise<void>
  onOpenVersion: (versionId: string) => Promise<void>
  onStatusChanged: () => void
}

export function QuoteLifecycleTab({
  calculationId,
  bootstrap,
  onStartRevisionFromVersion,
  onOpenVersion,
  onStatusChanged,
}: QuoteLifecycleTabProps) {
  const canCost = bootstrap.capabilities.canViewCostAndMargin
  const [versions, setVersions] = useState<any[]>([])
  const [activities, setActivities] = useState<any[]>([])
  const [scenarios, setScenarios] = useState<any[]>([])
  const [shareTokens, setShareTokens] = useState<any[]>([])
  const [customerResponses, setCustomerResponses] = useState<any[]>([])
  const [pdfArchives, setPdfArchives] = useState<any[]>([])
  const [convertPreview, setConvertPreview] = useState<any | null>(null)
  const [loading, setLoading] = useState(false)

  // Fark ekranı
  const [diffFromId, setDiffFromId] = useState("")
  const [diffToId, setDiffToId] = useState("")
  const [diffFilter, setDiffFilter] = useState<"all" | "added" | "removed" | "changed">("all")
  const [diffResult, setDiffResult] = useState<QuoteVersionDiffResult | null>(null)

  // Yeni senaryo formu
  const [scenName, setScenName] = useState("Gold Paket")
  const [scenDesc, setScenDesc] = useState("Genişletilmiş destek ve hızlı teslimat")
  const [scenMult, setScenMult] = useState("1.15")
  const [scenDeliveryDays, setScenDeliveryDays] = useState("7")

  // E-posta & Şartlar
  const [selectedTermsId, setSelectedTermsId] = useState(
    bootstrap.termsTemplates?.find((t) => t.isDefault)?.id || ""
  )
  const [recipientEmail, setRecipientEmail] = useState("")
  const [shareDays, setShareDays] = useState(
    String(bootstrap.part2Policy?.defaultValidityDays ?? 15)
  )

  // Dönüşüm hedefleri
  const [selectedTargets, setSelectedTargets] = useState<string[]>(["order"])
  const [converting, setConverting] = useState(false)

  const loadAll = useCallback(async () => {
    if (!calculationId) return
    setLoading(true)
    try {
      const [vRes, sRes, shRes, pdfRes, convRes] = await Promise.all([
        fetch(`/api/calculator/v2/versions?calculationId=${encodeURIComponent(calculationId)}`),
        fetch(`/api/calculator/v2/scenarios?calculationId=${encodeURIComponent(calculationId)}`),
        fetch(`/api/calculator/v2/share?calculationId=${encodeURIComponent(calculationId)}`),
        fetch(`/api/calculator/v2/pdf-archive?calculationId=${encodeURIComponent(calculationId)}`),
        fetch(`/api/calculator/v2/convert?calculationId=${encodeURIComponent(calculationId)}`),
      ])
      if (vRes.ok) {
        const vj = await vRes.json()
        const vList = vj.versions || []
        setVersions(vList)
        setActivities(vj.activities || [])
        if (vList.length >= 2) {
          setDiffFromId((prev) => prev || vList[1].id)
          setDiffToId((prev) => prev || vList[0].id)
        }
      }
      if (sRes.ok) {
        const sj = await sRes.json()
        setScenarios(sj.scenarios || [])
      }
      if (shRes.ok) {
        const shj = await shRes.json()
        setShareTokens(shj.tokens || [])
        setCustomerResponses(shj.responses || [])
      }
      if (pdfRes.ok) {
        const pj = await pdfRes.json()
        setPdfArchives(pj.archives || [])
        if (pj.document?.customer?.email && !recipientEmail) {
          setRecipientEmail(pj.document.customer.email)
        }
      }
      if (convRes.ok) {
        const cj = await convRes.json()
        setConvertPreview(cj)
        if (cj.autoCreateInvoiceOnConvert) {
          setSelectedTargets(["order", "invoice_draft"])
        }
      }
    } catch {
      toast.error("Teklif yaşam döngüsü verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [calculationId, recipientEmail])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // Sürüm farkı otomatik yükle
  useEffect(() => {
    if (!diffFromId || !diffToId || diffFromId === diffToId) {
      setDiffResult(null)
      return
    }
    fetch(
      `/api/calculator/v2/versions?fromId=${encodeURIComponent(diffFromId)}&toId=${encodeURIComponent(diffToId)}`
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.diff) setDiffResult(j.diff)
      })
      .catch(() => null)
  }, [diffFromId, diffToId])

  if (!calculationId) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-10 text-center space-y-2">
        <GitBranch className="size-8 text-[var(--brand)] mx-auto" />
        <h3 className="text-sm font-semibold text-[var(--text)]">
          Henüz Seçili / Kayıtlı Teklif Sürümü Yok
        </h3>
        <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
          Sürüm geçmişi, fark ekranı, A/B/C senaryoları, PDF/paylaşım ve siparişe dönüşüm için önce
          Hesaplayıcı sekmesinden bir hesap kaydedin veya Kayıtlı Hesaplar sekmesinden mevcut bir teklifi açın.
        </p>
      </div>
    )
  }

  const currentVersion = versions.find((v) => v.id === calculationId) || versions[0]
  const cur = currentVersion?.currency || "TRY"

  const handleAddScenario = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const res = await fetch("/api/calculator/v2/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          calculationId,
          name: scenName.trim() || "Alternatif Senaryo",
          description: scenDesc.trim() || null,
          priceMultiplier: Number(scenMult) || 1,
          deliveryDays: scenDeliveryDays ? Number(scenDeliveryDays) : null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Senaryo oluşturulamadı")
      toast.success("Alternatif senaryo eklendi.")
      loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Senaryo hatası")
    }
  }

  const handleCloneScenario = async (srcId: string) => {
    try {
      const res = await fetch("/api/calculator/v2/scenarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "clone", calculationId, sourceScenarioId: srcId }),
      })
      if (!res.ok) throw new Error()
      toast.success("Senaryo kopyalandı.")
      loadAll()
    } catch {
      toast.error("Senaryo kopyalanamadı.")
    }
  }

  const handleMarkCustomerScenario = async (id: string) => {
    try {
      const res = await fetch("/api/calculator/v2/scenarios", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, isCustomerSelected: true }),
      })
      if (!res.ok) throw new Error()
      toast.success("Müşteri seçimi kaydedildi.")
      loadAll()
    } catch {
      toast.error("Seçim kaydedilemedi.")
    }
  }

  const handleDeleteScenario = async (id: string) => {
    try {
      const res = await fetch(`/api/calculator/v2/scenarios?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error()
      toast.success("Senaryo silindi.")
      loadAll()
    } catch {
      toast.error("Silinemedi.")
    }
  }

  const handleSubmitApproval = async () => {
    try {
      const res = await fetch("/api/calculator/v2/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "submit", calculationId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Onaya gönderilemedi")
      toast.success("Teklif yönetici onayına gönderildi.")
      loadAll()
      onStatusChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata")
    }
  }

  const handleCreateShareLink = async () => {
    try {
      const res = await fetch("/api/calculator/v2/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          calculationId,
          expiresInDays: Number(shareDays) || 15,
          allowScenarioSelect: true,
          allowSignature: true,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Paylaşım bağlantısı oluşturulamadı")
      const fullUrl =
        typeof window !== "undefined" ? `${window.location.origin}${json.publicPath}` : json.publicPath
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(fullUrl).catch(() => null)
      }
      toast.success("Müşteri onay bağlantısı oluşturuldu ve panoya kopyalandı.")
      loadAll()
      onStatusChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bağlantı oluşturulamadı")
    }
  }

  const handleRevokeShare = async (tokenId: string) => {
    try {
      const res = await fetch(`/api/calculator/v2/share?id=${encodeURIComponent(tokenId)}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error()
      toast.success("Bağlantı iptal edildi.")
      loadAll()
    } catch {
      toast.error("İptal edilemedi.")
    }
  }

  const handleArchiveOrEmail = async (action: "archive" | "send_email") => {
    const termsObj = bootstrap.termsTemplates?.find((t) => t.id === selectedTermsId)
    try {
      const res = await fetch("/api/calculator/v2/pdf-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          calculationId,
          termsTemplateId: termsObj?.id ?? null,
          termsText: termsObj?.bodyText ?? null,
          recipientEmail: action === "send_email" ? recipientEmail.trim() : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "İşlem başarısız")
      toast.success(
        action === "send_email"
          ? `E-posta kaydı oluşturuldu (${json.fileName} • ${json.emailStatus}).`
          : `${json.fileName} sürüm arşivine eklendi.`
      )
      loadAll()
      onStatusChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  const handleConvert = async () => {
    if (selectedTargets.length === 0) return toast.error("En az bir hedef seçin.")
    setConverting(true)
    try {
      const res = await fetch("/api/calculator/v2/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId, targets: selectedTargets }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Dönüşüm başarısız")
      toast.success("Teklif seçilen satış akışı hedeflerine dönüştürüldü.")
      loadAll()
      onStatusChanged()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Dönüşüm hatası")
    } finally {
      setConverting(false)
    }
  }

  const filteredDiffLines = (diffResult?.lines || []).filter((l) =>
    diffFilter === "all" ? true : l.changeType === diffFilter
  )

  return (
    <div className="space-y-6">
      {/* Üst Özet Şeridi */}
      <div className="rounded-2xl border border-[var(--brand-line)] bg-[var(--bg)] p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-semibold bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
              {formatQuotePdfCode(currentVersion?.quoteNumber || currentVersion?.code, currentVersion?.versionNo || 1)}
            </span>
            {currentVersion?.isLatestApproved && (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--ok-soft)] text-[var(--ok)] flex items-center gap-1">
                <CheckCircle2 className="size-3.5" /> En Son Onaylı Sürüm
              </span>
            )}
            {currentVersion?.isLocked && (
              <span className="px-2.5 py-0.5 rounded-full text-xs bg-[var(--muted-bg)] text-[var(--text-muted)] flex items-center gap-1">
                <Lock className="size-3" /> Salt Okunur / Değiştirilemez
              </span>
            )}
          </div>
          <h2 className="text-base font-semibold text-[var(--text)] mt-1">
            {currentVersion?.title || "Teklif Sürümü"}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <a
            href={`/dashboard/hesaplama-araci/${calculationId}/print`}
            target="_blank"
            rel="noreferrer"
            className="px-3.5 py-2 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium flex items-center gap-1.5"
          >
            <Printer className="size-3.5" />
            PDF / Yazdır
          </a>
          <button
            type="button"
            onClick={handleSubmitApproval}
            className="px-3.5 py-2 rounded-full border border-[var(--warn)]/35 bg-[var(--warn-soft)] text-[var(--warn)] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="size-3.5" />
            Yönetici Onayına Gönder
          </button>
          <button
            type="button"
            onClick={loadAll}
            className="p-2 rounded-full border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 1. VERSİYON GEÇMİŞİ (A) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <GitBranch className="size-4 text-[var(--brand)]" />
            Değiştirilemez Sürüm Geçmişi ({versions.length} Sürüm)
          </h3>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--page)] text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
              <tr>
                <th className="px-3 py-2.5">Sürüm</th>
                <th className="px-3 py-2.5">Kim / Ne Zaman</th>
                <th className="px-3 py-2.5">Revizyon Nedeni</th>
                <th className="px-3 py-2.5">Durum</th>
                <th className="px-3 py-2.5 text-right">Genel Toplam</th>
                {canCost && <th className="px-3 py-2.5 text-right">Marj</th>}
                <th className="px-3 py-2.5 text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {versions.map((v) => {
                const meta = QUOTE_STATUS_META[v.status || "draft"] || QUOTE_STATUS_META.draft
                return (
                  <tr
                    key={v.id}
                    className={v.id === calculationId ? "bg-[var(--brand-soft)]/50" : "hover:bg-[var(--muted-bg)]/40"}
                  >
                    <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                      <span className="font-semibold text-[var(--brand)]">v{v.versionNo || 1}</span>
                      {v.isLatestApproved && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)]">
                          En Son Onaylı
                        </span>
                      )}
                      {v.isLatestVersion === false && (
                        <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-muted)]">
                          Pasif
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-2)] whitespace-nowrap">
                      <p className="font-medium text-[var(--text)]">{v.createdByName || "Kullanıcı"}</p>
                      <p className="font-mono text-[var(--text-muted)]">
                        {new Date(v.createdAt).toLocaleString("tr-TR")}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-2)]">{v.revisionReason || "—"}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          meta.tone === "ok"
                            ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                            : meta.tone === "warn"
                              ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                              : meta.tone === "bad"
                                ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                                : meta.tone === "brand"
                                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                                  : "bg-[var(--muted-bg)] text-[var(--text-2)]"
                        }`}
                      >
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-right whitespace-nowrap">
                      {formatMoney(Number(v.grandTotal ?? v.finalPrice ?? 0), v.currency || "TRY")}
                    </td>
                    {canCost && (
                      <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                        {v.marginPercent !== null && v.marginPercent !== undefined
                          ? `%${Number(v.marginPercent).toFixed(1)}`
                          : "—"}
                      </td>
                    )}
                    <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenVersion(v.id)}
                        className="px-2.5 py-1 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--brand)] cursor-pointer"
                      >
                        İncele
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartRevisionFromVersion(v.id)}
                        className="px-2.5 py-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium cursor-pointer"
                      >
                        Bundan Revizyon Başlat
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 2. FARK EKRANI (B) */}
      {versions.length >= 2 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <GitCompare className="size-4 text-[var(--brand)]" />
              Sürüm Karşılaştırma (Fark Ekranı)
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={diffFromId}
                onChange={(e) => setDiffFromId(e.target.value)}
                className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)] font-mono"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Önceki: v{v.versionNo}
                  </option>
                ))}
              </select>
              <span className="text-[var(--text-muted)]">→</span>
              <select
                value={diffToId}
                onChange={(e) => setDiffToId(e.target.value)}
                className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)] font-mono"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    Yeni: v{v.versionNo}
                  </option>
                ))}
              </select>

              <div className="flex gap-1 bg-[var(--muted-bg)] p-0.5 rounded-full">
                {(["all", "added", "removed", "changed"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDiffFilter(f)}
                    className={`px-2.5 py-1 rounded-full cursor-pointer ${
                      diffFilter === f
                        ? "bg-[var(--bg)] text-[var(--brand)] font-medium"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {f === "all" ? "Tümü" : f === "added" ? "Eklenen" : f === "removed" ? "Çıkarılan" : "Değişen"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {diffResult && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                  <p className="text-[var(--text-muted)]">Genel Toplam Farkı</p>
                  <p className="text-base font-semibold text-[var(--brand)] mt-0.5">
                    {diffResult.summary.grandTotal.delta >= 0 ? "+" : ""}
                    {formatMoney(diffResult.summary.grandTotal.delta, diffResult.currency)}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    (%{diffResult.summary.grandTotal.deltaPercent})
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                  <p className="text-[var(--text-muted)]">İskonto Farkı</p>
                  <p className="text-base font-semibold text-[var(--text)] mt-0.5">
                    {diffResult.summary.discount.delta >= 0 ? "+" : ""}
                    {formatMoney(diffResult.summary.discount.delta, diffResult.currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                  <p className="text-[var(--text-muted)]">KDV Farkı</p>
                  <p className="text-base font-semibold text-[var(--text)] mt-0.5">
                    {diffResult.summary.tax.delta >= 0 ? "+" : ""}
                    {formatMoney(diffResult.summary.tax.delta, diffResult.currency)}
                  </p>
                </div>
                {canCost && diffResult.summary.marginPercent && (
                  <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                    <p className="text-[var(--text-muted)]">Marj Değişimi</p>
                    <p
                      className={`text-base font-semibold mt-0.5 ${
                        diffResult.summary.marginPercent.delta < 0
                          ? "text-[var(--bad)]"
                          : "text-[var(--ok)]"
                      }`}
                    >
                      {diffResult.summary.marginPercent.delta >= 0 ? "+" : ""}
                      {diffResult.summary.marginPercent.delta} puan
                    </p>
                    <p className="text-[var(--text-muted)]">
                      %{diffResult.summary.marginPercent.from} → %{diffResult.summary.marginPercent.to}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2 text-xs">
                {filteredDiffLines.map((item) => (
                  <div
                    key={item.key}
                    className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 ${
                      item.changeType === "added"
                        ? "bg-[var(--ok-soft)] border-[var(--ok)]/25 text-[var(--ok)]"
                        : item.changeType === "removed"
                          ? "bg-[var(--bad-soft)] border-[var(--bad)]/25 text-[var(--bad)]"
                          : item.changeType === "changed"
                            ? "bg-[var(--warn-soft)] border-[var(--warn)]/25 text-[var(--warn)]"
                            : "bg-[var(--page)] border-[var(--line)] text-[var(--text-2)]"
                    }`}
                  >
                    <div>
                      <span className="font-mono font-semibold mr-2 uppercase">
                        {item.changeType === "added"
                          ? "+ EKLENDİ"
                          : item.changeType === "removed"
                            ? "− ÇIKARILDI"
                            : item.changeType === "changed"
                              ? "~ DEĞİŞTİ"
                              : "= AYNI"}
                      </span>
                      <span className="font-medium text-[var(--text)]">{item.name}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 font-mono">
                      {item.changeType === "added" && item.toLine && (
                        <span>
                          {item.toLine.quantity} × {formatMoney(item.toLine.unitPrice, diffResult.currency)}
                        </span>
                      )}
                      {item.changeType === "removed" && item.fromLine && (
                        <span>
                          {item.fromLine.quantity} × {formatMoney(item.fromLine.unitPrice, diffResult.currency)}
                        </span>
                      )}
                      {item.fieldChanges.map((fc) => (
                        <span
                          key={fc.field}
                          className="px-2 py-0.5 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                        >
                          {fc.label}: {fc.from} → <strong>{fc.to}</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* 3. ALTERNATİF SENARYOLAR A/B/C (C) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="border-b border-[var(--line)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Layers className="size-4 text-[var(--brand)]" />
            Alternatif Senaryolar (A / B / C — Standart / Gold / Platinum)
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Teklif altında seçenekli senaryolar oluşturun, yan yana karşılaştırın ve müşterinin tercihini kaydedin.
          </p>
        </div>

        <form onSubmit={handleAddScenario} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
          <input
            placeholder="Senaryo Adı (ör: Platinum)"
            value={scenName}
            onChange={(e) => setScenName(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
          />
          <input
            placeholder="Kapsam / Teslim Açıklaması"
            value={scenDesc}
            onChange={(e) => setScenDesc(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
          />
          <input
            type="number"
            step="0.05"
            placeholder="Fiyat Çarpanı (1.15)"
            value={scenMult}
            onChange={(e) => setScenMult(e.target.value)}
            title="Mevcut kalem fiyatlarına çarpan"
            className="px-3 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
          />
          <input
            type="number"
            placeholder="Teslim Süresi (Gün)"
            value={scenDeliveryDays}
            onChange={(e) => setScenDeliveryDays(e.target.value)}
            className="px-3 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
          />
          <button
            type="submit"
            className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="size-3.5" /> Senaryo Ekle
          </button>
        </form>

        {scenarios.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">
            Bu teklif için henüz alternatif senaryo eklenmemiş.
          </p>
        ) : (
          <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
                <tr>
                  <th className="px-3 py-2.5">Senaryo</th>
                  <th className="px-3 py-2.5">Teslim / Süre</th>
                  <th className="px-3 py-2.5 text-right">Net Fiyat</th>
                  <th className="px-3 py-2.5 text-right">KDV</th>
                  <th className="px-3 py-2.5 text-right">Genel Toplam</th>
                  {canCost && (
                    <>
                      <th className="px-3 py-2.5 text-right">Maliyet</th>
                      <th className="px-3 py-2.5 text-right">Net Kâr / Marj</th>
                    </>
                  )}
                  <th className="px-3 py-2.5 text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {scenarios.map((s) => (
                  <tr key={s.id} className={s.isCustomerSelected ? "bg-[var(--ok-soft)]/50" : ""}>
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-[var(--text)]">
                        {s.scenarioKey} — {s.name}
                        {s.isCustomerSelected && (
                          <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)]">
                            Müşteri Seçti
                          </span>
                        )}
                      </p>
                      {s.description && <p className="text-[var(--text-muted)]">{s.description}</p>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-2)]">
                      {s.deliveryDays ? `${s.deliveryDays} iş günü` : s.deliveryNote || "—"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-right">{formatMoney(s.netRevenue, s.currency)}</td>
                    <td className="px-3 py-2.5 font-mono text-right">{formatMoney(s.taxTotal, s.currency)}</td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-right text-[var(--brand)]">
                      {formatMoney(s.grandTotal, s.currency)}
                    </td>
                    {canCost && (
                      <>
                        <td className="px-3 py-2.5 font-mono text-right">{formatMoney(s.totalCost, s.currency)}</td>
                        <td className="px-3 py-2.5 font-mono text-right">
                          {formatMoney(s.netProfit, s.currency)} (%{Number(s.marginPercent).toFixed(1)})
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleMarkCustomerScenario(s.id)}
                        className="px-2 py-1 rounded-full border border-[var(--ok)]/30 bg-[var(--ok-soft)] text-[var(--ok)] cursor-pointer"
                      >
                        Seçildi İşaretle
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCloneScenario(s.id)}
                        title="Kopyala"
                        className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-2)] cursor-pointer"
                      >
                        <Copy className="size-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteScenario(s.id)}
                        title="Sil"
                        className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. PDF ARŞİV + E-POSTA (D) & MÜŞTERİ ONAY BAĞLANTISI (F) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PDF & E-Posta */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4 text-xs">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2.5">
            <FileText className="size-4 text-[var(--brand)]" />
            PDF Belgesi, Şart Şablonu ve E-Posta Gönderimi
          </h3>

          <div className="space-y-2">
            <label className="font-medium text-[var(--text-2)] block">Şart ve Koşul Metni Şablonu</label>
            <select
              value={selectedTermsId}
              onChange={(e) => setSelectedTermsId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)]"
            >
              <option value="">Şablon seçin...</option>
              {(bootstrap.termsTemplates || []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} {t.isSample ? "(Örnek Şablon)" : ""}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleArchiveOrEmail("archive")}
                className="px-3.5 py-2 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium cursor-pointer"
              >
                PDF Sürümünü Arşivle
              </button>
              <a
                href={`/dashboard/hesaplama-araci/${calculationId}/print`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-2 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center gap-1"
              >
                <ExternalLink className="size-3.5" /> Baskı / PDF Önizleme
              </a>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--line-soft)] space-y-2">
            <label className="font-medium text-[var(--text-2)] block">E-Posta ile Gönder</label>
            <div className="flex gap-2">
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="musteri@firma.com"
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)]"
              />
              <button
                type="button"
                onClick={() => handleArchiveOrEmail("send_email")}
                className="px-4 py-2 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Mail className="size-3.5" /> Gönder
              </button>
            </div>
          </div>

          {pdfArchives.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-[var(--line-soft)]">
              <p className="font-semibold text-[var(--text-muted)]">Arşivlenen Belge Geçmişi</p>
              {pdfArchives.slice(0, 5).map((ar) => (
                <div
                  key={ar.id}
                  className="flex items-center justify-between bg-[var(--page)] rounded-lg px-3 py-1.5 border border-[var(--line)]"
                >
                  <span className="font-mono text-[var(--text)]">{ar.fileName}</span>
                  <span className="text-[var(--text-muted)]">
                    {ar.sentToEmail ? `${ar.sentToEmail} (${ar.emailStatus})` : "Arşivlendi"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Müşteri Onay Bağlantısı (F) */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4 text-xs">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2.5">
            <Link2 className="size-4 text-[var(--brand)]" />
            Müşteri Onayı Bağlantısı (Süreli & İptal Edilebilir)
          </h3>

          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={90}
              value={shareDays}
              onChange={(e) => setShareDays(e.target.value)}
              className="w-24 px-3 py-2 font-mono rounded-xl bg-[var(--page)] border border-[var(--line)]"
            />
            <span className="text-[var(--text-muted)]">gün geçerli</span>
            <button
              type="button"
              onClick={handleCreateShareLink}
              className="ml-auto px-4 py-2 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="size-3.5" /> Bağlantı Oluştur
            </button>
          </div>

          <div className="space-y-2">
            {shareTokens.map((tk) => {
              const expired = new Date(tk.expiresAt).getTime() < Date.now()
              const url = `/teklif-onay/${tk.token}`
              return (
                <div
                  key={tk.id}
                  className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-mono text-[var(--brand)] truncate max-w-xs">{url}</p>
                    <p className="text-[var(--text-muted)] mt-0.5">
                      Görüntüleme: {tk.viewCount || 0} • Bitiş:{" "}
                      {new Date(tk.expiresAt).toLocaleDateString("tr-TR")}
                      {tk.isRevoked ? " • İptal Edildi" : expired ? " • Süresi Doldu" : " • Aktif"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {!tk.isRevoked && !expired && (
                      <>
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                        >
                          Aç
                        </a>
                        <button
                          type="button"
                          onClick={() => handleRevokeShare(tk.id)}
                          className="px-2.5 py-1 rounded-full border border-[var(--bad)]/30 bg-[var(--bad-soft)] text-[var(--bad)] cursor-pointer"
                        >
                          İptal Et
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )
            })}
          </div>

          {customerResponses.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
              <p className="font-semibold text-[var(--text-2)]">Müşteri Onayı Kayıtları</p>
              {customerResponses.map((cr) => (
                <div
                  key={cr.id}
                  className="rounded-xl border border-[var(--ok)]/25 bg-[var(--ok-soft)]/50 p-3 space-y-1"
                >
                  <div className="flex justify-between font-medium text-[var(--text)]">
                    <span>
                      {cr.customerName} — {cr.action}
                    </span>
                    <span className="font-mono text-[var(--text-muted)]">
                      {new Date(cr.respondedAt).toLocaleString("tr-TR")}
                    </span>
                  </div>
                  {cr.selectedScenarioName && (
                    <p className="text-[var(--brand)]">Seçilen Senaryo: {cr.selectedScenarioName}</p>
                  )}
                  {cr.customerNote && <p className="text-[var(--text-2)]">Not: {cr.customerNote}</p>}
                  {cr.signatureDataUrl && (
                    <img
                      src={cr.signatureDataUrl}
                      alt="Müşteri Onay İmzası"
                      className="h-12 rounded border border-[var(--line)] bg-[var(--bg)] mt-1"
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 5. SATIŞ AKIŞINA DÖNÜŞÜM (G) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <ArrowRightCircle className="size-4 text-[var(--brand)]" />
              Onaylı Teklifi Satış Akışına Dönüştür (Tek Tık, İdempotent)
            </h3>
            <p className="text-[var(--text-muted)]">
              Yalnızca onaylı sürüm dönüştürülebilir; çift dönüşüm sunucu tarafında engellenir.
            </p>
          </div>
          {convertPreview && !convertPreview.canConvertStatus && (
            <span className="px-3 py-1 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] flex items-center gap-1">
              <AlertTriangle className="size-3.5" /> Önce teklif onaylanmalıdır
            </span>
          )}
        </div>

        {convertPreview && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              {(
                [
                  { id: "order", label: "Satış Siparişi (Order)", enabled: convertPreview.availableTargets.order },
                  { id: "invoice_draft", label: "Fatura / E-Belge Taslağı + Finans", enabled: convertPreview.availableTargets.invoice_draft },
                  { id: "project", label: "Proje Kaydı (Project)", enabled: convertPreview.availableTargets.project },
                  { id: "work_order", label: "Üretim İş Emri (BOM)", enabled: convertPreview.availableTargets.work_order },
                  { id: "subscription_schedule", label: "Abonelik Tekrarlayan Fatura Planı", enabled: convertPreview.availableTargets.subscription_schedule },
                ] as const
              )
                .filter((t) => t.enabled)
                .map((target) => {
                  const already = (convertPreview.existingConversions || []).find(
                    (c: any) => c.targetType === target.id
                  )
                  const checked = selectedTargets.includes(target.id)
                  return (
                    <label
                      key={target.id}
                      className={`px-3.5 py-2 rounded-xl border flex items-center gap-2 cursor-pointer ${
                        already
                          ? "bg-[var(--ok-soft)] border-[var(--ok)]/30 text-[var(--ok)]"
                          : checked
                            ? "bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)] font-medium"
                            : "bg-[var(--page)] border-[var(--line)] text-[var(--text-2)]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={Boolean(already)}
                        checked={Boolean(already) || checked}
                        onChange={(e) =>
                          setSelectedTargets((prev) =>
                            e.target.checked
                              ? [...prev, target.id]
                              : prev.filter((x) => x !== target.id)
                          )
                        }
                      />
                      <span>{target.label}</span>
                      {already && (
                        <span className="font-mono text-xs">({already.targetReferenceNo})</span>
                      )}
                    </label>
                  )
                })}
            </div>

            {/* Kalem Eşleme Önizleme */}
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2">Eşlenecek Kalem</th>
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2 text-right">Miktar</th>
                    <th className="px-3 py-2 text-right">Net Tutar</th>
                    <th className="px-3 py-2 text-right">Brüt Tutar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(convertPreview.mappedLines || []).map((ml: any) => (
                    <tr key={ml.id}>
                      <td className="px-3 py-2 font-medium text-[var(--text)]">{ml.name}</td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">{ml.pricingModel}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {ml.quantity} {ml.unitCode}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(ml.lineNetAmount, cur)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {formatMoney(ml.lineGrossAmount, cur)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={
                  converting ||
                  !convertPreview.canConvertStatus ||
                  !convertPreview.canConvertToOrder
                }
                onClick={handleConvert}
                className="px-5 py-2.5 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ArrowRightCircle className="size-4" />
                {converting ? "Dönüştürülüyor..." : "Seçili Hedeflere Dönüştür"}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Aktivite Günlüğü */}
      {activities.length > 0 && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-2 text-xs">
          <h3 className="text-sm font-semibold text-[var(--text)] border-b border-[var(--line)] pb-2">
            Teklif Zaman Damgalı Aktivite Günlüğü
          </h3>
          {activities.slice(0, 12).map((act) => (
            <div
              key={act.id}
              className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-[var(--line-soft)] last:border-0"
            >
              <span className="text-[var(--text)]">
                <strong className="text-[var(--brand)] mr-1.5">[v{act.versionNo}]</strong>
                {act.summary}
              </span>
              <span className="font-mono text-[var(--text-muted)]">
                {act.actorName || act.actorType} • {new Date(act.createdAt).toLocaleString("tr-TR")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
