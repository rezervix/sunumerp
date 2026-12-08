"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import {
  SlidersHorizontal,
  Percent,
  Coins,
  Ruler,
  Save,
  Plus,
  Trash2,
  AlertCircle,
  Package,
  Clock,
  Repeat,
} from "lucide-react"
import { formatMoney, type CalcBootstrapData } from "./types"

interface SettingsTabProps {
  data: CalcBootstrapData
  onRefresh: () => Promise<void>
}

export function SettingsTab({ data, onRefresh }: SettingsTabProps) {
  const canEdit = data.capabilities.canManageSettings

  // ── Motor & Yuvarlama Ayarları
  const [defaultCurrency, setDefaultCurrency] = useState(data.settings.defaultCurrency || "TRY")
  const [roundingMode, setRoundingMode] = useState(data.settings.roundingConfig.roundingMode)
  const [roundingPoint, setRoundingPoint] = useState(data.settings.roundingConfig.roundingPoint)
  const [priceRounding, setPriceRounding] = useState(
    data.settings.roundingConfig.priceRoundingStrategy
  )
  const [discountOrder, setDiscountOrder] = useState(data.settings.roundingConfig.discountOrder)
  const [marginWarningPct, setMarginWarningPct] = useState(
    String(data.settings.roundingConfig.marginWarningPercent)
  )
  const [criticalMarginPct, setCriticalMarginPct] = useState(
    String(data.settings.roundingConfig.criticalMarginPercent)
  )
  const [fxPointsText, setFxPointsText] = useState(
    (data.settings.roundingConfig.fxSensitivityPoints || [-10, -5, 0, 5, 10, 20]).join(", ")
  )
  const [defaultTaxIncluded, setDefaultTaxIncluded] = useState(data.settings.defaultTaxIncluded)
  const [approvalMinMarginPct, setApprovalMinMarginPct] = useState(
    String(data.part2Policy?.approvalMinMarginPct ?? 18)
  )
  const [approvalDiscountThresholdPct, setApprovalDiscountThresholdPct] = useState(
    String(data.part2Policy?.approvalDiscountThresholdPct ?? 15)
  )
  const [approverRolesText, setApproverRolesText] = useState(
    (data.part2Policy?.approverRoleNames || ["Super Admin", "Şube Müdürü", "Muhasebe & Finans"]).join(", ")
  )
  const [defaultValidityDays, setDefaultValidityDays] = useState(
    String(data.part2Policy?.defaultValidityDays ?? 15)
  )
  const [expiryWarningDays, setExpiryWarningDays] = useState(
    String(data.part2Policy?.expiryWarningDaysBefore ?? 3)
  )
  const [followUpDays, setFollowUpDays] = useState(
    String(data.part2Policy?.followUpReminderDays ?? 4)
  )
  const [autoInvoiceOnConvert, setAutoInvoiceOnConvert] = useState(
    Boolean(data.part2Policy?.autoCreateInvoiceOnConvert)
  )
  const [savingEngine, setSavingEngine] = useState(false)

  // ── Yeni Şart & Koşul Metni Şablonu
  const [termsCode, setTermsCode] = useState("")
  const [termsName, setTermsName] = useState("")
  const [termsBody, setTermsBody] = useState("")

  // ── Yeni KDV Oranı
  const [taxCode, setTaxCode] = useState("")
  const [taxName, setTaxName] = useState("")
  const [taxRateVal, setTaxRateVal] = useState("20")
  const [taxEffFrom, setTaxEffFrom] = useState("2026-12-01")

  // ── Yeni Tevkifat Oranı
  const [wCode, setWCode] = useState("")
  const [wName, setWName] = useState("")
  const [wNum, setWNum] = useState("5")
  const [wDen, setWDen] = useState("10")

  // ── Yeni Tarihli Kur
  const [fxBase, setFxBase] = useState("USD")
  const [fxQuote, setFxQuote] = useState("TRY")
  const [fxRate, setFxRate] = useState("")
  const [fxDate, setFxDate] = useState("2026-12-08")

  // ── Yeni Ölçü Birimi
  const [uCode, setUCode] = useState("")
  const [uName, setUName] = useState("")
  const [uSymbol, setUSymbol] = useState("")
  const [uDim, setUDim] = useState("area")
  const [uFactor, setUFactor] = useState("1")

  const postSetting = async (resource: string, payload: Record<string, any>, id?: string) => {
    const res = await fetch("/api/calculator/v2/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource, id, data: payload }),
    })
    const json = await res.json()
    if (!res.ok) throw new Error(json.error || "Kayıt başarısız")
    return json
  }

  const deleteSetting = async (resource: string, id: string) => {
    if (!confirm("Bu ayarı silmek istediğinize emin misiniz?")) return
    try {
      const res = await fetch(
        `/api/calculator/v2/settings?resource=${resource}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error || "Silinemedi")
      }
      toast.success("Kayıt silindi.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Silme hatası")
    }
  }

  const handleSaveEngineSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingEngine(true)
    try {
      const fxPoints = fxPointsText
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n))
      await postSetting(
        "engine_setting",
        {
          branchId: data.settings.branchId,
          defaultCurrency,
          roundingMode,
          roundingPoint,
          defaultPriceRounding: priceRounding,
          discountOrder,
          defaultMarginWarningPercent: Number(marginWarningPct) || 15,
          criticalMarginPercent: Number(criticalMarginPct) || 5,
          defaultTaxIncluded,
          fxSensitivityPoints: fxPoints.length > 0 ? fxPoints : [-10, -5, 0, 5, 10, 20],
          exchangeRateProvider: data.settings.exchangeRateProvider || "manual_table",
          approvalMinMarginPct: Number(approvalMinMarginPct) || 18,
          approvalDiscountThresholdPct: Number(approvalDiscountThresholdPct) || 15,
          approverRoleNames: approverRolesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          defaultValidityDays: Math.max(1, Number(defaultValidityDays) || 15),
          expiryWarningDaysBefore: Math.max(1, Number(expiryWarningDays) || 3),
          followUpReminderDays: Math.max(1, Number(followUpDays) || 4),
          autoCreateInvoiceOnConvert: autoInvoiceOnConvert,
        },
        data.settings.id || undefined
      )
      toast.success("Hesaplama motoru ayarları güncellendi.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Ayarlar kaydedilemedi")
    } finally {
      setSavingEngine(false)
    }
  }

  const handleAddTaxRate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!taxCode.trim() || !taxName.trim()) return toast.error("Kod ve ad zorunludur.")
    try {
      await postSetting("tax_rate", {
        code: taxCode.trim().toUpperCase(),
        name: taxName.trim(),
        rate: Number(taxRateVal) || 0,
        taxType: "KDV",
        effectiveFrom: taxEffFrom,
        isSample: false,
        isActive: true,
      })
      toast.success("KDV oranı eklendi.")
      setTaxCode("")
      setTaxName("")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Eklenemedi")
    }
  }

  const handleAddWithholding = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!wCode.trim() || !wName.trim()) return toast.error("Kod ve ad zorunludur.")
    try {
      await postSetting("withholding_rate", {
        code: wCode.trim().toUpperCase(),
        name: wName.trim(),
        numerator: Number(wNum) || 5,
        denominator: Number(wDen) || 10,
        effectiveFrom: "2026-12-01",
        isSample: false,
        isActive: true,
      })
      toast.success("Tevkifat oranı eklendi.")
      setWCode("")
      setWName("")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Eklenemedi")
    }
  }

  const handleAddExchangeRate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!fxRate || Number(fxRate) <= 0) return toast.error("Geçerli bir kur girin.")
    try {
      await postSetting("exchange_rate", {
        baseCurrency: fxBase,
        quoteCurrency: fxQuote,
        rate: Number(fxRate),
        effectiveDate: fxDate,
        providerName: "manual_table",
        isActive: true,
      })
      toast.success("Tarihli kur eklendi.")
      setFxRate("")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Eklenemedi")
    }
  }

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!uCode.trim() || !uName.trim()) return toast.error("Birim kodu ve adı zorunludur.")
    try {
      await postSetting("unit", {
        code: uCode.trim().toUpperCase(),
        name: uName.trim(),
        symbol: uSymbol.trim() || uCode.trim(),
        dimension: uDim,
        factorToBase: Number(uFactor) || 1,
        isBaseUnit: Number(uFactor) === 1,
        isActive: true,
      })
      toast.success("Ölçü birimi eklendi.")
      setUCode("")
      setUName("")
      setUSymbol("")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Eklenemedi")
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Motor, Yuvarlama & Marj Eşiği Ayarları */}
      <form
        onSubmit={handleSaveEngineSettings}
        className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <SlidersHorizontal className="size-4 text-[var(--brand)]" />
              Hesaplama Motoru, Yuvarlama ve Marj Eşiği Ayarları
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Yuvarlama noktası ve kuralları tek merkezden yönetilir; sunucu ve istemci aynı kuralları uygular.
            </p>
          </div>
          {canEdit && (
            <button
              type="submit"
              disabled={savingEngine}
              className="px-4 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="size-3.5" />
              {savingEngine ? "Kaydediliyor..." : "Ayarları Kaydet"}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Varsayılan Para Birimi</label>
            <select
              disabled={!canEdit}
              value={defaultCurrency}
              onChange={(e) => setDefaultCurrency(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            >
              <option value="TRY">TRY (₺)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Kuruş Yuvarlama Kuralı</label>
            <select
              disabled={!canEdit}
              value={roundingMode}
              onChange={(e) => setRoundingMode(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            >
              <option value="half_up">Ticari (Yarım Yukarı — Fatura Uyumlu)</option>
              <option value="bankers">Bankacı Yuvarlaması (Çifte Yuvarla)</option>
              <option value="ceil">Yukarı Yuvarla (Tavan)</option>
              <option value="floor">Aşağı Yuvarla (Taban)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">KDV / Kuruş Yuvarlama Noktası</label>
            <select
              disabled={!canEdit}
              value={roundingPoint}
              onChange={(e) => setRoundingPoint(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            >
              <option value="line">Satır Bazında (E-Fatura Uyumlu)</option>
              <option value="total">Genel Toplamda</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">İndirim Sırası</label>
            <select
              disabled={!canEdit}
              value={discountOrder}
              onChange={(e) => setDiscountOrder(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            >
              <option value="line_then_global">Önce Satır, Sonra Genel İskonto</option>
              <option value="global_then_line">Genel İskonto Brüt Ara Toplamdan</option>
              <option value="compound">Bileşik</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Varsayılan Fiyat Yuvarlama</label>
            <select
              disabled={!canEdit}
              value={priceRounding}
              onChange={(e) => setPriceRounding(e.target.value as any)}
              className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            >
              <option value="none">Yuvarlama Yapma</option>
              <option value="hundred">En Yakın Yüzlük</option>
              <option value="90">Sonu 90</option>
              <option value="99">Sonu 99</option>
              <option value="premium">Onluk (Premium)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Marj Uyarı Eşiği (%)</label>
            <input
              type="number"
              step="0.5"
              disabled={!canEdit}
              value={marginWarningPct}
              onChange={(e) => setMarginWarningPct(e.target.value)}
              className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Kritik Marj Eşiği (%)</label>
            <input
              type="number"
              step="0.5"
              disabled={!canEdit}
              value={criticalMarginPct}
              onChange={(e) => setCriticalMarginPct(e.target.value)}
              className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-medium text-[var(--text-2)]">Kur Duyarlılığı Senaryoları (%)</label>
            <input
              type="text"
              disabled={!canEdit}
              value={fxPointsText}
              onChange={(e) => setFxPointsText(e.target.value)}
              placeholder="-10, -5, 0, 5, 10, 20"
              className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-2)]">
          <input
            type="checkbox"
            disabled={!canEdit}
            checked={defaultTaxIncluded}
            onChange={(e) => setDefaultTaxIncluded(e.target.checked)}
          />
          Varsayılan olarak fiyatları KDV dahil giriş kabul et
        </label>

        {/* Parça 2: Onay Eşikleri, Onaycı Rolleri, Geçerlilik ve Hatırlatıcı Ayarları */}
        <div className="pt-4 border-t border-[var(--line)] space-y-3">
          <p className="text-xs font-semibold text-[var(--text)]">
            İç Onay Eşikleri, Onaycılar, Geçerlilik ve Dönüşüm Ayarları
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Onay Gerektiren Alt Marj (%)</label>
              <input
                type="number"
                step="0.5"
                disabled={!canEdit}
                value={approvalMinMarginPct}
                onChange={(e) => setApprovalMinMarginPct(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Onay Gerektiren Üst İskonto (%)</label>
              <input
                type="number"
                step="0.5"
                disabled={!canEdit}
                value={approvalDiscountThresholdPct}
                onChange={(e) => setApprovalDiscountThresholdPct(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="font-medium text-[var(--text-2)]">Yetkili Onaycı Rolleri (virgülle ayırın)</label>
              <input
                type="text"
                disabled={!canEdit}
                value={approverRolesText}
                onChange={(e) => setApproverRolesText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Varsayılan Teklif Geçerliliği (Gün)</label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={defaultValidityDays}
                onChange={(e) => setDefaultValidityDays(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Süre Dolumu Ön Uyarısı (Gün Önce)</label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={expiryWarningDays}
                onChange={(e) => setExpiryWarningDays(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-medium text-[var(--text-2)]">Müşteri Yanıt Takip Hatırlatıcısı (Gün)</label>
              <input
                type="number"
                min={1}
                disabled={!canEdit}
                value={followUpDays}
                onChange={(e) => setFollowUpDays(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-2)] pt-5">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={autoInvoiceOnConvert}
                onChange={(e) => setAutoInvoiceOnConvert(e.target.checked)}
              />
              Dönüşümde fatura taslağını varsayılan seç
            </label>
          </div>
        </div>
      </form>

      {/* Şart ve Koşul Metni Şablonları (Hukuki Gözden Geçirme Notu ile) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)]">
              Teklif Şart ve Koşul Metni Şablonları ({data.termsTemplates?.length || 0})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              PDF teklif belgesinin ve müşteri onay ekranının altında yer alacak şart metinleri.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[var(--warn)]/30 bg-[var(--warn-soft)] px-3.5 py-2 text-xs font-medium text-[var(--warn)]">
            <AlertCircle className="size-4 shrink-0" />
            Bu metinler başlangıç şablonudur; hukuki geçerlilik için hukuk danışmanınızla gözden geçirin.
          </div>
        </div>

        {canEdit && (
          <div className="space-y-2 text-xs rounded-xl bg-[var(--page)] border border-[var(--line)] p-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                placeholder="Kod (ör: SRT-HIZMET)"
                value={termsCode}
                onChange={(e) => setTermsCode(e.target.value)}
                className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                placeholder="Şablon Başlığı"
                value={termsName}
                onChange={(e) => setTermsName(e.target.value)}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>
            <textarea
              rows={3}
              placeholder="Teklif şart ve koşul metni..."
              value={termsBody}
              onChange={(e) => setTermsBody(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={async () => {
                  if (!termsCode.trim() || !termsName.trim() || !termsBody.trim()) {
                    return toast.error("Kod, başlık ve metin zorunludur.")
                  }
                  try {
                    await postSetting("terms_template", {
                      code: termsCode.trim().toUpperCase(),
                      name: termsName.trim(),
                      category: "Genel",
                      bodyText: termsBody.trim(),
                      isSample: false,
                      isActive: true,
                    })
                    toast.success("Şart şablonu eklendi.")
                    setTermsCode("")
                    setTermsName("")
                    setTermsBody("")
                    await onRefresh()
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Eklenemedi")
                  }
                }}
                className="px-3.5 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium cursor-pointer"
              >
                + Şart Şablonu Ekle
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2 text-xs">
          {(data.termsTemplates || []).map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 flex items-start justify-between gap-3"
            >
              <div className="space-y-1">
                <p className="font-semibold text-[var(--text)]">
                  <span className="font-mono text-[var(--brand)] mr-1.5">{t.code}</span>
                  {t.name}
                  {t.isSample && (
                    <span className="ml-1.5 px-2 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)]">
                      Şablon
                    </span>
                  )}
                </p>
                <p className="text-[var(--text-2)] whitespace-pre-line">{t.bodyText}</p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => deleteSetting("terms_template", t.id)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer shrink-0"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 2. KDV ve Tevkifat Oran Tabloları (Zorunlu Mali Müşavir Notu) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Percent className="size-4 text-[var(--brand)]" />
              KDV ve Tevkifat Oran Tabloları (Geçerlilik Tarihli)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Oranlar koda gömülü değildir; firmanıza ve işlem türüne göre bu tablodan yönetilir.
            </p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-[var(--warn)]/30 bg-[var(--warn-soft)] px-3.5 py-2 text-xs font-medium text-[var(--warn)]">
            <AlertCircle className="size-4 shrink-0" />
            Oranları mali müşavirinizle doğrulayın.
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* KDV Oranları */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-[var(--text-2)] uppercase">KDV Oranları</h4>
            {canEdit && (
              <form onSubmit={handleAddTaxRate} className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <input
                  placeholder="Kod (KDV20)"
                  value={taxCode}
                  onChange={(e) => setTaxCode(e.target.value)}
                  className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                />
                <input
                  placeholder="Açıklama"
                  value={taxName}
                  onChange={(e) => setTaxName(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Oran %"
                  value={taxRateVal}
                  onChange={(e) => setTaxRateVal(e.target.value)}
                  className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="size-3.5" /> Ekle
                </button>
              </form>
            )}
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2">Kod / Ad</th>
                    <th className="px-3 py-2">Oran</th>
                    <th className="px-3 py-2">Geçerlilik</th>
                    <th className="px-3 py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {data.taxRates.map((tr) => (
                    <tr key={tr.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-medium text-[var(--text)]">{tr.code}</span>
                        <span className="text-[var(--text-2)] ml-1.5">{tr.name}</span>
                        {tr.isSample && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-xs">
                            Örnek
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-[var(--brand)]">%{tr.rate}</td>
                      <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                        {new Date(tr.effectiveFrom).toLocaleDateString("tr-TR")}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => deleteSetting("tax_rate", tr.id)}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tevkifat Oranları */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-[var(--text-2)] uppercase">KDV Tevkifat Oranları</h4>
            {canEdit && (
              <form onSubmit={handleAddWithholding} className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                <input
                  placeholder="Kod (TEV5)"
                  value={wCode}
                  onChange={(e) => setWCode(e.target.value)}
                  className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                />
                <input
                  placeholder="Açıklama"
                  value={wName}
                  onChange={(e) => setWName(e.target.value)}
                  className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    value={wNum}
                    onChange={(e) => setWNum(e.target.value)}
                    className="w-full px-2 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                  />
                  <span>/</span>
                  <input
                    type="number"
                    min={1}
                    value={wDen}
                    onChange={(e) => setWDen(e.target.value)}
                    className="w-full px-2 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="size-3.5" /> Ekle
                </button>
              </form>
            )}
            <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2">Kod / Ad</th>
                    <th className="px-3 py-2">Oran</th>
                    <th className="px-3 py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {data.withholdingRates.map((wr) => (
                    <tr key={wr.id}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-medium text-[var(--text)]">{wr.code}</span>
                        <span className="text-[var(--text-2)] ml-1.5">{wr.name}</span>
                        {wr.isSample && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] text-xs">
                            Örnek
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono font-semibold text-[var(--brand)]">
                        {wr.numerator}/{wr.denominator} (%{wr.ratePercent})
                      </td>
                      <td className="px-3 py-2 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => deleteSetting("withholding_rate", wr.id)}
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Tarihli Döviz Kuru Tablosu & Adaptör */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Coins className="size-4 text-[var(--brand)]" />
              Döviz Kuru Tablosu ve Sağlayıcı Adaptörü
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Aktif Sağlayıcı:{" "}
              <strong className="text-[var(--text-2)]">
                {data.exchangeRateProviders[0]?.displayName || "Tarihli Kur Tablosu (Yerel / Elle Giriş)"}
              </strong>{" "}
              (Harici API anahtarı gerektirmez; tarihli manuel kayıtlarla çalışır).
            </p>
          </div>
        </div>

        {canEdit && (
          <form onSubmit={handleAddExchangeRate} className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <select
              value={fxBase}
              onChange={(e) => setFxBase(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
            >
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
            <select
              value={fxQuote}
              onChange={(e) => setFxQuote(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
            >
              <option value="TRY">TRY</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
            <input
              type="number"
              step="0.0001"
              placeholder="Kur (ör: 35.42)"
              value={fxRate}
              onChange={(e) => setFxRate(e.target.value)}
              className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
            />
            <input
              type="date"
              value={fxDate}
              onChange={(e) => setFxDate(e.target.value)}
              className="px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="size-3.5" /> Kur Ekle
            </button>
          </form>
        )}

        <div className="max-h-60 overflow-y-auto border border-[var(--line)] rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] sticky top-0">
              <tr>
                <th className="px-3 py-2">Tarih</th>
                <th className="px-3 py-2">Parite</th>
                <th className="px-3 py-2">Kur</th>
                <th className="px-3 py-2">Kaynak</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {data.exchangeRates.slice(0, 30).map((r, i) => (
                <tr key={r.id || `${r.baseCurrency}-${r.effectiveDate}-${i}`}>
                  <td className="px-3 py-2 font-mono text-[var(--text-muted)]">
                    {new Date(r.effectiveDate).toLocaleDateString("tr-TR")}
                  </td>
                  <td className="px-3 py-2 font-mono font-semibold text-[var(--text)]">
                    {r.baseCurrency} / {r.quoteCurrency}
                  </td>
                  <td className="px-3 py-2 font-mono text-[var(--brand)] font-semibold">
                    {Number(r.rate).toFixed(4)}
                  </td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">{r.providerName || "manual_table"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Ölçü Birimleri & Katalog Tabloları Özeti */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Ruler className="size-4 text-[var(--brand)]" />
            Ölçü Birimleri ({data.units.length}) ve Dönüşümler ({data.unitConversions.length})
          </h3>
          {canEdit && (
            <form onSubmit={handleAddUnit} className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <input
                placeholder="Kod (M2)"
                value={uCode}
                onChange={(e) => setUCode(e.target.value)}
                className="px-2 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
              <input
                placeholder="Birim Adı"
                value={uName}
                onChange={(e) => setUName(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
              <select
                value={uDim}
                onChange={(e) => setUDim(e.target.value)}
                className="px-2 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line)]"
              >
                <option value="count">Adet</option>
                <option value="length">Uzunluk</option>
                <option value="area">Alan</option>
                <option value="volume">Hacim</option>
                <option value="weight">Ağırlık</option>
                <option value="time">Zaman</option>
              </select>
              <input
                type="number"
                step="any"
                placeholder="Baz Çarpan"
                value={uFactor}
                onChange={(e) => setUFactor(e.target.value)}
                className="px-2 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
              />
              <button
                type="submit"
                className="px-2.5 py-1.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium cursor-pointer"
              >
                Ekle
              </button>
            </form>
          )}
          <div className="flex flex-wrap gap-1.5">
            {data.units.map((u) => (
              <span
                key={u.id}
                className="px-2.5 py-1 rounded-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text-2)] font-mono"
              >
                {u.code} ({u.name})
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Package className="size-4 text-[var(--brand)]" />
            Tanımlı Tarife, Paket ve Abonelik Planları
          </h3>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
              <p className="text-[var(--text-muted)] flex items-center gap-1">
                <Clock className="size-3.5 text-[var(--brand)]" /> Tarifeler
              </p>
              <p className="text-xl font-light text-[var(--text)] mt-1">{data.rateCards.length}</p>
            </div>
            <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
              <p className="text-[var(--text-muted)] flex items-center gap-1">
                <Package className="size-3.5 text-[var(--brand)]" /> Paketler
              </p>
              <p className="text-xl font-light text-[var(--text)] mt-1">{data.bundles.length}</p>
            </div>
            <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
              <p className="text-[var(--text-muted)] flex items-center gap-1">
                <Repeat className="size-3.5 text-[var(--brand)]" /> Planlar
              </p>
              <p className="text-xl font-light text-[var(--text)] mt-1">{data.subscriptionPlans.length}</p>
            </div>
          </div>
          <div className="space-y-1.5 text-xs">
            {data.subscriptionPlans.map((sp) => (
              <div
                key={sp.id}
                className="flex items-center justify-between rounded-lg bg-[var(--page)] border border-[var(--line)] px-3 py-1.5"
              >
                <span className="font-medium text-[var(--text)]">{sp.name}</span>
                <span className="font-mono text-[var(--brand)]">
                  {formatMoney(sp.recurringPrice, sp.currency)} / {sp.billingPeriod}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
