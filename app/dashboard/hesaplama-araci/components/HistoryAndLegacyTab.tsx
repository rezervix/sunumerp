"use client"

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  applyRounding,
  getProfitMargin,
  type RoundingStrategy,
} from "@/lib/services/calculationService"
import { PRICING_MODEL_LABELS, QUOTE_STATUS_META, type PricingModelType } from "@/lib/calculator/engine"
import {
  History,
  RefreshCw,
  Trash2,
  FolderOpen,
  AlertTriangle,
  Sparkles,
  RotateCcw,
} from "lucide-react"
import { formatMoney, type CalcBootstrapData } from "./types"

interface HistoryAndLegacyTabProps {
  capabilities: CalcBootstrapData["capabilities"]
  onOpenV2Calculation: (calculationId: string) => Promise<void>
  refreshTrigger: number
}

export function HistoryAndLegacyTab({
  capabilities,
  onOpenV2Calculation,
  refreshTrigger,
}: HistoryAndLegacyTabProps) {
  const [records, setRecords] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [modelFilter, setModelFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  // Klasik v1 Hızlı Hesaplayıcı (Eski v1 kayıtlarını geri yükleme + geriye uyumlu kayıt)
  const [showLegacyV1, setShowLegacyV1] = useState(false)
  const [v1ProductCost, setV1ProductCost] = useState("")
  const [v1Shipping, setV1Shipping] = useState("0")
  const [v1Commission, setV1Commission] = useState("20")
  const [v1Vat, setV1Vat] = useState("20")
  const [v1Rounding, setV1Rounding] = useState<RoundingStrategy>("hundred")
  const [v1ManualRate, setV1ManualRate] = useState("")
  const [savingV1, setSavingV1] = useState(false)

  const loadList = useCallback(
    async (p: number) => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          page: String(p),
          pageSize: "15",
          pricingModel: modelFilter,
          status: statusFilter,
        })
        if (search.trim()) params.set("q", search.trim())
        const res = await fetch(`/api/calculator/v2/calculations?${params.toString()}`)
        if (res.ok) {
          const json = await res.json()
          setRecords(json.data || [])
          setPage(json.page || 1)
          setTotalPages(json.totalPages || 1)
          setTotalCount(json.total || 0)
        }
      } catch {
        toast.error("Kayıtlı hesaplamalar yüklenemedi.")
      } finally {
        setLoading(false)
      }
    },
    [modelFilter, statusFilter, search]
  )

  useEffect(() => {
    loadList(1)
  }, [loadList, refreshTrigger])

  const handleDelete = async (rec: any) => {
    if (!confirm("Bu hesaplama kaydını silmek istediğinize emin misiniz?")) return
    try {
      const endpoint =
        rec.schemaVersion === 1
          ? `/api/calculator/history?id=${encodeURIComponent(rec.id)}`
          : `/api/calculator/v2/calculations/${encodeURIComponent(rec.id)}`
      const res = await fetch(endpoint, { method: "DELETE" })
      if (!res.ok) throw new Error()
      toast.success("Kayıt silindi.")
      loadList(page)
    } catch {
      toast.error("Silme işlemi başarısız.")
    }
  }

  const restoreLegacyV1 = (rec: any) => {
    setV1ProductCost(String(rec.productCost || ""))
    const knownStrategies: RoundingStrategy[] = ["none", "hundred", "90", "99", "premium"]
    setV1Rounding(
      knownStrategies.includes(rec.roundingStrategy) ? rec.roundingStrategy : "hundred"
    )
    setV1ManualRate(rec.appliedProfitRate ? String(rec.appliedProfitRate) : "")
    setShowLegacyV1(true)
    toast.info("Klasik v1 kaydı hızlı simülatöre yüklendi.")
  }

  const v1CostNum = parseFloat(v1ProductCost) || 0
  const v1Base = v1CostNum + (parseFloat(v1Shipping) || 0)
  const v1TotalCost =
    v1Base +
    v1Base * ((parseFloat(v1Vat) || 0) / 100) +
    v1Base * ((parseFloat(v1Commission) || 0) / 100)
  const v1AppliedRate =
    v1ManualRate && parseFloat(v1ManualRate) > 0
      ? parseFloat(v1ManualRate)
      : getProfitMargin(v1TotalCost)
  const v1RoundedPrice =
    v1CostNum > 0
      ? applyRounding(v1TotalCost * (1 + v1AppliedRate / 100), v1Rounding)
      : 0

  const handleSaveLegacyV1 = async () => {
    if (v1CostNum <= 0) return
    setSavingV1(true)
    try {
      const res = await fetch("/api/calculator/calculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productCost: v1CostNum,
          shippingCost: parseFloat(v1Shipping) || 0,
          commissionRate: parseFloat(v1Commission) || 0,
          vatRate: parseFloat(v1Vat) || 0,
          roundingStrategy: v1Rounding,
          manualProfitRate: v1ManualRate ? parseFloat(v1ManualRate) : undefined,
          saveToHistory: true,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("Klasik v1 hesaplama geçmişe kaydedildi.")
      loadList(1)
    } catch {
      toast.error("Klasik v1 kaydı kaydedilemedi.")
    } finally {
      setSavingV1(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Üst Filtre + Klasik v1 Anahtarı */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kod, başlık, müşteri ara..."
            className="px-3.5 py-1.5 text-xs rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
          />
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-full bg-[var(--bg)] border border-[var(--line)]"
          >
            <option value="all">Tüm Modeller</option>
            <option value="fixed">Sabit Birim Fiyat</option>
            <option value="tiered">Adet / Kademeli</option>
            <option value="time_based">Zaman Bazlı</option>
            <option value="dimension_based">Alan / Hacim / Ağırlık</option>
            <option value="bundle">Paket / Bundle</option>
            <option value="subscription">Abonelik</option>
            <option value="cost_plus">Maliyet + Katsayı</option>
            <option value="mixed">Karma</option>
            <option value="legacy_v1">Klasik v1</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-full bg-[var(--bg)] border border-[var(--line)]"
          >
            <option value="all">Tüm Durumlar</option>
            <option value="draft">Taslak</option>
            <option value="pending_approval">Onay Bekliyor</option>
            <option value="sent">Gönderildi</option>
            <option value="customer_pending">Müşteride Beklemede</option>
            <option value="approved">Onaylandı</option>
            <option value="rejected">Reddedildi</option>
            <option value="expired">Süresi Doldu</option>
            <option value="converted">Siparişe Dönüştü</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowLegacyV1((s) => !s)}
            className="px-3.5 py-1.5 rounded-full text-xs border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:border-[var(--brand-line)] cursor-pointer"
          >
            {showLegacyV1 ? "Klasik v1 Panelini Gizle" : "Klasik Hızlı v1 Modu"}
          </button>
          <button
            type="button"
            onClick={() => loadList(page)}
            className="p-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            title="Yenile"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Geriye Uyumlu Klasik v1 Paneli */}
      {showLegacyV1 && capabilities.canViewCostAndMargin && (
        <div className="rounded-2xl border border-[var(--brand-line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                <Sparkles className="size-4 text-[var(--brand)]" />
                Klasik Hızlı v1 Hesaplayıcı (Eski v1 Kayıtları ile %100 Uyumlu)
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Eski `/api/calculator/calculate` sözleşmesiyle uyumlu tek kalem hızlı simülasyon.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setV1ProductCost("")
                setV1Shipping("0")
                setV1Commission("20")
                setV1Vat("20")
                setV1ManualRate("")
              }}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="size-3" /> Sıfırla
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="text-[var(--text-2)] block mb-1">Ürün Maliyeti (₺)</label>
              <input
                type="number"
                value={v1ProductCost}
                onChange={(e) => setV1ProductCost(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
            </div>
            <div>
              <label className="text-[var(--text-2)] block mb-1">Kargo (₺)</label>
              <input
                type="number"
                value={v1Shipping}
                onChange={(e) => setV1Shipping(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
            </div>
            <div>
              <label className="text-[var(--text-2)] block mb-1">Komisyon (%)</label>
              <input
                type="number"
                value={v1Commission}
                onChange={(e) => setV1Commission(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
            </div>
            <div>
              <label className="text-[var(--text-2)] block mb-1">KDV (%)</label>
              <input
                type="number"
                value={v1Vat}
                onChange={(e) => setV1Vat(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
            </div>
            <div>
              <label className="text-[var(--text-2)] block mb-1">Manuel Kâr (%)</label>
              <input
                type="number"
                value={v1ManualRate}
                onChange={(e) => setV1ManualRate(e.target.value)}
                placeholder="Oto"
                className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
            </div>
            <div>
              <label className="text-[var(--text-2)] block mb-1">Yuvarlama</label>
              <select
                value={v1Rounding}
                onChange={(e) => setV1Rounding(e.target.value as RoundingStrategy)}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
              >
                <option value="none">Yok</option>
                <option value="hundred">Yüzlük</option>
                <option value="90">Sonu 90</option>
                <option value="99">Sonu 99</option>
                <option value="premium">Premium</option>
              </select>
            </div>
          </div>
          {v1CostNum > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--page)] border border-[var(--line)] px-4 py-3 text-xs">
              <div className="flex flex-wrap gap-4 font-mono">
                <span>Toplam Maliyet: <strong>{formatMoney(v1TotalCost, "TRY")}</strong></span>
                <span>Kâr Oranı: <strong>%{v1AppliedRate}</strong></span>
                <span className="text-[var(--brand)]">
                  Satış Fiyatı: <strong>{formatMoney(v1RoundedPrice, "TRY")}</strong>
                </span>
              </div>
              <button
                type="button"
                disabled={savingV1}
                onClick={handleSaveLegacyV1}
                className="px-4 py-1.5 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold cursor-pointer"
              >
                {savingV1 ? "Kaydediliyor..." : "v1 Olarak Kaydet"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Kayıtlı Hesaplamalar Tablosu */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <History className="size-4 text-[var(--brand)]" />
            Kayıtlı Hesaplamalar ({totalCount})
          </h3>
        </div>

        {loading && records.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">Yükleniyor...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-muted)]">
            Filtreye uygun kayıtlı hesaplama bulunamadı.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
                <tr>
                  <th className="px-3 py-2.5 font-medium">Tarih / Kod</th>
                  <th className="px-3 py-2.5 font-medium">Başlık & Müşteri</th>
                  <th className="px-3 py-2.5 font-medium">Model</th>
                  <th className="px-3 py-2.5 font-medium">Durum</th>
                  <th className="px-3 py-2.5 font-medium text-right">Satış Toplamı</th>
                  {capabilities.canViewCostAndMargin && (
                    <>
                      <th className="px-3 py-2.5 font-medium text-right">Toplam Maliyet</th>
                      <th className="px-3 py-2.5 font-medium text-right">Marj</th>
                    </>
                  )}
                  <th className="px-3 py-2.5 font-medium text-right">İşlem</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {records.map((rec) => {
                  const isV1 = rec.schemaVersion === 1
                  const marginVal =
                    rec.marginPercent !== null && rec.marginPercent !== undefined
                      ? Number(rec.marginPercent)
                      : null
                  return (
                    <tr key={rec.id} className="hover:bg-[var(--muted-bg)]/40">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <p className="font-mono font-medium text-[var(--brand)]">
                          {rec.quoteNumber || rec.code || (isV1 ? "V1-KLASİK" : rec.id.slice(0, 8))}
                          {!isV1 && <span className="ml-1 text-[var(--text-muted)]">v{rec.versionNo || 1}</span>}
                        </p>
                        <p className="font-mono text-[var(--text-muted)]">
                          {new Date(rec.createdAt).toLocaleDateString("tr-TR")}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[var(--text)] flex flex-wrap items-center gap-1.5">
                          <span>{rec.title}</span>
                          {rec.isLatestApproved && (
                            <span className="px-1.5 py-0.5 rounded-full text-xs bg-[var(--ok-soft)] text-[var(--ok)]">
                              En Son Onaylı
                            </span>
                          )}
                          {rec.syncedFromOffline && (
                            <span className="px-1.5 py-0.5 rounded-full text-xs bg-[var(--brand-soft)] text-[var(--brand)]">
                              Çevrimdışı Eşitlendi
                            </span>
                          )}
                        </p>
                        {rec.customerName && (
                          <p className="text-[var(--text-muted)]">{rec.customerName}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)]">
                          {isV1
                            ? "Klasik v1"
                            : PRICING_MODEL_LABELS[rec.pricingModel as PricingModelType] || rec.pricingModel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {(() => {
                          const meta = QUOTE_STATUS_META[rec.status || "draft"] || QUOTE_STATUS_META.draft
                          return (
                            <span
                              className={`px-2 py-0.5 rounded-full whitespace-nowrap ${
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
                          )
                        })()}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-right text-[var(--text)] whitespace-nowrap">
                        {formatMoney(Number(rec.grandTotal ?? rec.finalPrice ?? 0), rec.currency || "TRY")}
                      </td>
                      {capabilities.canViewCostAndMargin && (
                        <>
                          <td className="px-3 py-2.5 font-mono text-right text-[var(--text-2)] whitespace-nowrap">
                            {formatMoney(Number(rec.totalCost || 0), rec.currency || "TRY")}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-right whitespace-nowrap">
                            {marginVal !== null ? (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full ${
                                  rec.marginWarning
                                    ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                                    : "bg-[var(--ok-soft)] text-[var(--ok)]"
                                }`}
                              >
                                {rec.marginWarning && <AlertTriangle className="size-3" />}
                                %{marginVal.toFixed(1)}
                              </span>
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                        </>
                      )}
                      <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => (isV1 ? restoreLegacyV1(rec) : onOpenV2Calculation(rec.id))}
                          className="px-2.5 py-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FolderOpen className="size-3" />
                          Aç
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(rec)}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          title="Sil"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex justify-center items-center gap-2 pt-3 border-t border-[var(--line)] text-xs">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => loadList(page - 1)}
              className="px-3 py-1 rounded-full border border-[var(--line)] disabled:opacity-40 cursor-pointer"
            >
              Önceki
            </button>
            <span className="font-mono text-[var(--text-muted)]">
              Sayfa {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => loadList(page + 1)}
              className="px-3 py-1 rounded-full border border-[var(--line)] disabled:opacity-40 cursor-pointer"
            >
              Sonraki
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
