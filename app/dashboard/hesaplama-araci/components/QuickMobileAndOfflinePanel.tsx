"use client"

import React, { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import {
  runCalculationEngine,
  type CalcLineInput,
  type EngineCalculationInput,
} from "@/lib/calculator/engine"
import {
  listOfflineQuoteDrafts,
  removeOfflineQuoteDraft,
  syncSingleOfflineDraft,
  upsertOfflineQuoteDraft,
  type OfflineQuoteDraft,
} from "@/lib/calculator/offline/calcOfflineSync"
import {
  Smartphone,
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Trash2,
  Printer,
  Share2,
  CloudUpload,
} from "lucide-react"
import { formatMoney, type CalcBootstrapData } from "./types"

interface QuickMobileAndOfflinePanelProps {
  bootstrap: CalcBootstrapData
  isOnline: boolean
  catalogCachedAt: string | null
  onRefreshCatalog: () => Promise<void>
  onOpenSyncedQuote: (calcId: string) => Promise<void>
}

export function QuickMobileAndOfflinePanel({
  bootstrap,
  isOnline,
  catalogCachedAt,
  onRefreshCatalog,
  onOpenSyncedQuote,
}: QuickMobileAndOfflinePanelProps) {
  // ── 4 Adımlı Saha / Mobil Hızlı Teklif Durumu
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [customerSearch, setCustomerSearch] = useState("")
  const [selectedCustomerId, setSelectedCustomerId] = useState("")
  const [itemSearch, setItemSearch] = useState("")
  const [quickTitle, setQuickTitle] = useState("Saha Hızlı Teklif")
  const [quickLines, setQuickLines] = useState<CalcLineInput[]>([])
  const [savingQuick, setSavingQuick] = useState(false)
  const [createdQuoteId, setCreatedQuoteId] = useState<string | null>(null)
  const [createdShareUrl, setCreatedShareUrl] = useState<string | null>(null)

  // ── Çevrimdışı Kuyruk Durumu
  const [drafts, setDrafts] = useState<OfflineQuoteDraft[]>([])
  const [syncingAll, setSyncingAll] = useState(false)

  useEffect(() => {
    setDrafts(listOfflineQuoteDrafts())
  }, [])

  const defaultTax = useMemo(() => {
    const t = bootstrap.taxRates.find((x) => x.isDefault && x.isActive) || bootstrap.taxRates[0]
    return t ? t.rate : 0
  }, [bootstrap.taxRates])

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLocaleLowerCase("tr-TR")
    return bootstrap.catalog.customers
      .filter((c) => !q || `${c.company || ""} ${c.name}`.toLocaleLowerCase("tr-TR").includes(q))
      .slice(0, 8)
  }, [bootstrap.catalog.customers, customerSearch])

  const filteredProducts = useMemo(() => {
    const q = itemSearch.trim().toLocaleLowerCase("tr-TR")
    const combined = [
      ...bootstrap.catalog.products.map((p) => ({
        id: p.id,
        source: "product" as const,
        name: p.name,
        price: p.salesPrice,
        cost: p.unitCost,
        unit: p.unit,
      })),
      ...bootstrap.catalog.inventoryItems.map((i) => ({
        id: i.id,
        source: "inventory" as const,
        name: `${i.name} (${i.sku})`,
        price: i.salesPrice,
        cost: i.unitCost,
        unit: i.unit,
      })),
    ]
    return combined
      .filter((x) => !q || x.name.toLocaleLowerCase("tr-TR").includes(q))
      .slice(0, 8)
  }, [bootstrap.catalog.products, bootstrap.catalog.inventoryItems, itemSearch])

  const selectedCustomer = bootstrap.catalog.customers.find((c) => c.id === selectedCustomerId) || null

  const quickEngineInput: EngineCalculationInput = useMemo(
    () => ({
      pricingModel: "fixed",
      currency: bootstrap.settings.defaultCurrency || "TRY",
      customerSegment: selectedCustomer?.segment ?? null,
      lines: quickLines,
      rules: bootstrap.rules,
      exchangeRates: bootstrap.exchangeRates,
      unitConversions: bootstrap.unitConversions,
      roundingConfig: bootstrap.settings.roundingConfig,
    }),
    [bootstrap, selectedCustomer, quickLines]
  )

  const quickResult = useMemo(
    () => (quickLines.length > 0 ? runCalculationEngine(quickEngineInput) : null),
    [quickEngineInput, quickLines.length]
  )

  const handleSaveQuick = async (forceOffline = false) => {
    if (quickLines.length === 0 || !quickResult) {
      return toast.error("Önce en az bir ürün veya hizmet ekleyin.")
    }

    if (forceOffline || !isOnline) {
      const saved = upsertOfflineQuoteDraft({
        title: quickTitle.trim() || "Saha Çevrimdışı Teklif",
        customerId: selectedCustomerId || null,
        input: quickEngineInput,
        localResult: quickResult,
        localGrandTotal: quickResult.roundedGrandTotal,
        localNetRevenue: quickResult.netRevenue,
        currency: quickResult.currency,
      })
      setDrafts(listOfflineQuoteDrafts())
      toast.success(`Çevrimdışı taslak kaydedildi (${saved.clientSyncId.slice(0, 12)}).`)
      return
    }

    setSavingQuick(true)
    try {
      const res = await fetch("/api/calculator/v2/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: quickTitle.trim() || "Saha Hızlı Teklif",
          customerId: selectedCustomerId || null,
          pricingModel: "fixed",
          currency: quickResult.currency,
          lines: quickLines,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Teklif kaydedilemedi")
      setCreatedQuoteId(json.calculation.id)
      toast.success(`Hızlı teklif kaydedildi (${json.calculation.code}).`)
    } catch (err) {
      // Ağ hatasında veri kaybı olmadan yerel kuyruğa düş
      upsertOfflineQuoteDraft({
        title: quickTitle.trim() || "Saha Çevrimdışı Teklif",
        customerId: selectedCustomerId || null,
        input: quickEngineInput,
        localResult: quickResult,
        localGrandTotal: quickResult.roundedGrandTotal,
        localNetRevenue: quickResult.netRevenue,
        currency: quickResult.currency,
      })
      setDrafts(listOfflineQuoteDrafts())
      toast.warning(
        err instanceof Error
          ? `${err.message} — Taslak yerel çevrimdışı kuyruğa yedeklendi.`
          : "Taslak çevrimdışı kuyruğa yedeklendi."
      )
    } finally {
      setSavingQuick(false)
    }
  }

  const handleQuickShare = async () => {
    if (!createdQuoteId) return
    try {
      const res = await fetch("/api/calculator/v2/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calculationId: createdQuoteId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Paylaşım oluşturulamadı")
      setCreatedShareUrl(json.publicPath)
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(`${window.location.origin}${json.publicPath}`).catch(() => null)
      }
      toast.success("Paylaşım bağlantısı kopyalandı.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Paylaşım hatası")
    }
  }

  const handleSyncDraft = async (
    draft: OfflineQuoteDraft,
    resolution?: "create_new_version" | "keep_server"
  ) => {
    const res = await syncSingleOfflineDraft(draft, resolution)
    setDrafts(listOfflineQuoteDrafts())
    if (res.syncStatus === "CONFLICT") {
      toast.warning("Sürüm çakışması tespit edildi — lütfen çözüm seçeneğini belirleyin.")
    } else if (res.syncStatus === "SERVER_DIFF") {
      toast.info(
        `Eşitlendi; sunucu güncel fiyat/kur ile yeniden hesapladı (Fark: ${formatMoney(
          res.serverRecalcDelta || 0,
          res.currency
        )}).`
      )
    } else if (res.syncStatus === "SYNCED") {
      toast.success("Çevrimdışı taslak sunucuyla eşitlendi.")
    } else if (res.errorMessage) {
      toast.error(res.errorMessage)
    }
  }

  const handleSyncAll = async () => {
    setSyncingAll(true)
    const pending = listOfflineQuoteDrafts().filter(
      (d) => d.syncStatus === "QUEUED_OFFLINE" || d.syncStatus === "ERROR"
    )
    for (const d of pending) {
      await syncSingleOfflineDraft(d)
    }
    setDrafts(listOfflineQuoteDrafts())
    setSyncingAll(false)
    toast.success(`${pending.length} çevrimdışı taslak için eşitleme tamamlandı.`)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Sol: Mobil / Saha Hızlı Teklif (3–4 Adım, Büyük Dokunma Hedefleri) */}
      <div className="lg:col-span-7 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <Smartphone className="size-4 text-[var(--brand)]" />
              Saha / Mobil Hızlı Teklif Modu
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              3 adımda büyük dokunma hedefleriyle teklif oluşturun; karmaşık ayarlar gizlidir.
            </p>
          </div>
          <div className="flex gap-1.5">
            {([1, 2, 3] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStep(s)}
                className={`size-8 rounded-full text-xs font-semibold cursor-pointer ${
                  step === s
                    ? "bg-[var(--brand)] text-white"
                    : "bg-[var(--muted-bg)] text-[var(--text-2)]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Adım 1: Müşteri Seçimi */}
        {step === 1 && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-[var(--text-2)]">1. Müşteri ve Başlık Seçin</p>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Teklif başlığı"
              className="w-full px-4 py-3 text-sm rounded-xl bg-[var(--page)] border border-[var(--line)]"
            />
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Müşteri veya firma ara..."
              className="w-full px-4 py-3 text-sm rounded-xl bg-[var(--page)] border border-[var(--line)]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredCustomers.map((c) => {
                const active = selectedCustomerId === c.id
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCustomerId(c.id)
                      setQuickTitle(`${c.company || c.name} — Hızlı Teklif`)
                      setStep(2)
                    }}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                        : "border-[var(--line)] bg-[var(--page)]"
                    }`}
                  >
                    <p className="text-xs font-semibold text-[var(--text)]">
                      {c.company || c.name}
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {c.name} {c.segment ? `• Segment ${c.segment}` : ""}
                    </p>
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => setStep(2)}
              className="w-full py-3 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white cursor-pointer"
            >
              Kalem Seçimine Geç →
            </button>
          </div>
        )}

        {/* Adım 2: Hızlı Şablon veya Kalem Ekle */}
        {step === 2 && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[var(--text-2)]">
              2. Hazır Şablon veya Ürün/Hizmet Ekleyin
            </p>
            <div className="flex flex-wrap gap-2">
              {bootstrap.templates.slice(0, 4).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setQuickLines(t.defaultLines.slice(0, 4))
                    toast.info(`‘${t.name}’ kalemleri eklendi.`)
                  }}
                  className="px-3.5 py-2 rounded-full text-xs border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium cursor-pointer"
                >
                  + Şablon: {t.name}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              placeholder="Ürün veya stok kalemi ara..."
              className="w-full px-4 py-3 text-sm rounded-xl bg-[var(--page)] border border-[var(--line)]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredProducts.map((item) => (
                <button
                  key={`${item.source}-${item.id}`}
                  type="button"
                  onClick={() =>
                    setQuickLines((prev) => [
                      ...prev,
                      {
                        id: `ql-${Date.now()}-${prev.length}`,
                        name: item.name,
                        productId: item.source === "product" ? item.id : null,
                        inventoryItemId: item.source === "inventory" ? item.id : null,
                        pricingModel: "fixed",
                        quantity: 1,
                        unitCode: item.unit || "ADET",
                        unitPrice: item.price || 1000,
                        unitCost: item.cost || 0,
                        taxRatePercent: defaultTax,
                        isSelected: true,
                      },
                    ])
                  }
                  className="p-3 rounded-xl border border-[var(--line)] bg-[var(--page)] hover:border-[var(--brand-line)] text-left flex items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[var(--text)] truncate">{item.name}</p>
                    <p className="text-xs font-mono text-[var(--brand)]">
                      {formatMoney(item.price, "TRY")} / {item.unit}
                    </p>
                  </div>
                  <Plus className="size-4 text-[var(--brand)] shrink-0" />
                </button>
              ))}
            </div>

            {quickLines.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[var(--line)]">
                {quickLines.map((l, idx) => (
                  <div
                    key={l.id || idx}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[var(--page)] border border-[var(--line)] p-3 text-xs"
                  >
                    <span className="font-medium text-[var(--text)] flex-1 truncate">{l.name}</span>
                    <input
                      type="number"
                      min={1}
                      value={l.quantity}
                      onChange={(e) =>
                        setQuickLines((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x
                          )
                        )
                      }
                      className="w-16 px-2 py-1.5 font-mono text-center rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                    />
                    <button
                      type="button"
                      onClick={() => setQuickLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 text-[var(--bad)] cursor-pointer"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setStep(3)}
              disabled={quickLines.length === 0}
              className="w-full py-3 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white cursor-pointer disabled:opacity-40"
            >
              Özet & Gönderime Geç ({quickLines.length} kalem) →
            </button>
          </div>
        )}

        {/* Adım 3: Özet, Kaydet, Anında PDF / Paylaşım veya Çevrimdışı Kuyruk */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs font-semibold text-[var(--text-2)]">3. Teklif Özeti & Paylaşım</p>
            {quickResult && (
              <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-2 text-xs font-mono">
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">Net Satış</span>
                  <span>{formatMoney(quickResult.netRevenue, quickResult.currency)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--text-2)]">KDV Toplam</span>
                  <span>{formatMoney(quickResult.taxTotal, quickResult.currency)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--line)] text-base font-semibold text-[var(--brand)]">
                  <span>Genel Toplam</span>
                  <span>{formatMoney(quickResult.roundedGrandTotal, quickResult.currency)}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={savingQuick}
                onClick={() => handleSaveQuick(false)}
                className="py-3 px-4 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white cursor-pointer"
              >
                {savingQuick
                  ? "Kaydediliyor..."
                  : isOnline
                    ? "Teklifi Kaydet"
                    : "Çevrimdışı Kaydet"}
              </button>
              <button
                type="button"
                onClick={() => handleSaveQuick(true)}
                className="py-3 px-4 rounded-full text-xs font-medium border border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] cursor-pointer"
              >
                Çevrimdışı Taslak Kuyruğuna Ekle
              </button>
            </div>

            {createdQuoteId && (
              <div className="rounded-xl border border-[var(--ok)]/30 bg-[var(--ok-soft)] p-4 space-y-3 text-xs">
                <p className="font-semibold text-[var(--ok)] flex items-center gap-1.5">
                  <CheckCircle2 className="size-4" /> Teklif hazır! Anında PDF veya Müşteri Onay Bağlantısı paylaşın:
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/dashboard/hesaplama-araci/${createdQuoteId}/print`}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-2 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--text)] font-medium flex items-center gap-1.5"
                  >
                    <Printer className="size-3.5" /> PDF Aç
                  </a>
                  <button
                    type="button"
                    onClick={handleQuickShare}
                    className="px-4 py-2 rounded-full bg-[var(--brand)] text-white font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="size-3.5" /> Onay Linki Üret & Kopyala
                  </button>
                </div>
                {createdShareUrl && (
                  <p className="font-mono text-[var(--brand)] break-all">{createdShareUrl}</p>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sağ: Çevrimdışı Eşitleme ve Katalog Önbellek Paneli */}
      <div className="lg:col-span-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              {isOnline ? (
                <Wifi className="size-4 text-[var(--ok)]" />
              ) : (
                <WifiOff className="size-4 text-[var(--warn)]" />
              )}
              Çevrimdışı Eşitleme ({drafts.length})
            </h3>
            <p className="text-[var(--text-muted)]">
              Durum: <strong>{isOnline ? "Çevrimiçi" : "Çevrimdışı (Yerel Saf Motor)"}</strong>
              {catalogCachedAt
                ? ` • Önbellek: ${new Date(catalogCachedAt).toLocaleTimeString("tr-TR")}`
                : ""}
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={onRefreshCatalog}
              title="Katalog önbelleğini güncelle"
              className="p-2 rounded-full border border-[var(--line)] text-[var(--text-2)] cursor-pointer"
            >
              <RefreshCw className="size-3.5" />
            </button>
            <button
              type="button"
              disabled={!isOnline || syncingAll || drafts.length === 0}
              onClick={handleSyncAll}
              className="px-3 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <CloudUpload className="size-3.5" />
              {syncingAll ? "Eşitleniyor..." : "Tümünü Eşitle"}
            </button>
          </div>
        </div>

        {drafts.length === 0 ? (
          <p className="text-[var(--text-muted)]">
            Yerel çevrimdışı kuyrukta bekleyen taslak yok. İnternet kesildiğinde oluşturduğunuz taslaklar
            benzersiz istemci kimliği (`clientSyncId`) ile burada güvenle saklanır.
          </p>
        ) : (
          <div className="space-y-2.5">
            {drafts.map((d) => (
              <div
                key={d.clientSyncId}
                className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[var(--text)]">{d.title}</p>
                    <p className="font-mono text-[var(--text-muted)]">
                      {d.clientSyncId.slice(0, 14)} • Yerel: {formatMoney(d.localGrandTotal, d.currency)}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full font-medium ${
                      d.syncStatus === "SYNCED"
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : d.syncStatus === "CONFLICT" || d.syncStatus === "ERROR"
                          ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                          : "bg-[var(--warn-soft)] text-[var(--warn)]"
                    }`}
                  >
                    {d.syncStatus}
                  </span>
                </div>

                {d.syncStatus === "SERVER_DIFF" && (
                  <div className="rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] px-2.5 py-1.5 flex items-center gap-1.5">
                    <AlertTriangle className="size-3.5 shrink-0" />
                    Sunucu yeniden hesapladı: {formatMoney(d.serverGrandTotal || 0, d.currency)} (Fark:{" "}
                    {formatMoney(d.serverRecalcDelta || 0, d.currency)})
                  </div>
                )}

                {d.syncStatus === "CONFLICT" && d.conflictDetail && (
                  <div className="rounded-lg bg-[var(--bad-soft)] text-[var(--bad)] p-2.5 space-y-2">
                    <p>
                      Çakışma: Sunucuda daha yeni sürüm <strong>v{d.conflictDetail.serverVersionNo}</strong> (
                      {formatMoney(d.conflictDetail.serverGrandTotal, d.currency)}) var.
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSyncDraft(d, "create_new_version")}
                        className="px-2.5 py-1 rounded-full bg-[var(--brand)] text-white cursor-pointer"
                      >
                        Yeni Sürüm Olarak Kaydet
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSyncDraft(d, "keep_server")}
                        className="px-2.5 py-1 rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--text)] cursor-pointer"
                      >
                        Sunucu Sürümünü Koru
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1">
                  <div className="flex gap-1.5">
                    {d.syncStatus !== "SYNCED" && d.syncStatus !== "SERVER_DIFF" && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => handleSyncDraft(d)}
                        className="px-2.5 py-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] cursor-pointer disabled:opacity-40"
                      >
                        Sunucuya Eşitle
                      </button>
                    )}
                    {d.serverCalculationId && (
                      <button
                        type="button"
                        onClick={() => onOpenSyncedQuote(d.serverCalculationId!)}
                        className="px-2.5 py-1 rounded-full border border-[var(--line)] text-[var(--text-2)] cursor-pointer"
                      >
                        Sunucu Kaydını Aç
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      removeOfflineQuoteDraft(d.clientSyncId)
                      setDrafts(listOfflineQuoteDrafts())
                    }}
                    className="text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                  >
                    Sil
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
