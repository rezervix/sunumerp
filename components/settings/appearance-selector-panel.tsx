"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import {
  Check,
  CheckCircle2,
  CloudCheck,
  LayoutTemplate,
  Loader2,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
} from "lucide-react"
import { useAppearance } from "@/lib/appearance/context"
import {
  DEFAULT_INTERFACE_PRESET,
  type InterfacePresetDefinition,
  type InterfacePresetId,
} from "@/lib/appearance/presets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/**
 * Her preset'in GERÇEK yerleşim mimarisini, yüzey dilini, kenarlıklarını,
 * gölgelendirmesini, kart/grafik/tablo görünümünü yansıtan canlı minyatür önizleme.
 * `data-preserve-surface="true"` sayesinde aktif global tema koyu veya açık olsa da
 * her kart kendi özgün görünümünü eksiksiz gösterir.
 */
function InterfaceMiniPreview({ preset }: { preset: InterfacePresetDefinition }) {
  const p = preset.preview
  const isDark = preset.mode === "dark"
  const layout = preset.layoutMode

  // Ortak iç ERP dashboard + tablo önizleme blokları (her preset'in kendi token'larıyla)
  const renderCanvasWidgets = () => (
    <div className="flex-1 min-w-0 flex flex-col gap-1.5 p-2">
      {/* KPI Kart Şeridi */}
      <div className="grid grid-cols-3 gap-1.5">
        <div
          style={{
            background: layout === "top-pill" ? p.accentCardBg : p.cardBg,
            border: `1px solid ${layout === "top-pill" ? "transparent" : p.cardBorder}`,
            borderRadius: p.cardRadius,
            boxShadow: p.cardShadow,
          }}
          className="p-1.5 flex flex-col justify-between h-11"
        >
          <span
            style={{
              color: layout === "top-pill" ? "rgba(255,255,255,0.82)" : p.textMuted,
            }}
            className="text-[7px] font-medium truncate"
          >
            Aylık Ciro
          </span>
          <span
            style={{
              color: layout === "top-pill" ? p.accentCardText : p.textPrimary,
            }}
            className="text-[10px] font-semibold tracking-tight tabular-nums"
          >
            ₺1.42M
          </span>
        </div>

        <div
          style={{
            background: p.cardBg,
            border: `1px solid ${p.cardBorder}`,
            borderRadius: p.cardRadius,
            boxShadow: p.cardShadow,
          }}
          className="p-1.5 flex flex-col justify-between h-11"
        >
          <span style={{ color: p.textMuted }} className="text-[7px] font-medium truncate">
            Aktif Müşteri
          </span>
          <div className="flex items-center justify-between gap-1">
            <span
              style={{ color: p.textPrimary }}
              className="text-[10px] font-semibold tabular-nums"
            >
              548
            </span>
            <span
              style={{
                background: isDark ? "rgba(42,147,243,0.22)" : "#EEF5FF",
                color: p.brand,
                borderRadius: "9999px",
              }}
              className="text-[6px] font-semibold px-1 py-0.2"
            >
              +14%
            </span>
          </div>
        </div>

        <div
          style={{
            background: p.cardBg,
            border: `1px solid ${p.cardBorder}`,
            borderRadius: p.cardRadius,
            boxShadow: p.cardShadow,
          }}
          className="p-1.5 flex flex-col justify-between h-11"
        >
          <span style={{ color: p.textMuted }} className="text-[7px] font-medium truncate">
            Siparişler
          </span>
          <span
            style={{ color: p.textPrimary }}
            className="text-[10px] font-semibold tabular-nums"
          >
            126
          </span>
        </div>
      </div>

      {/* Grafik + Mini Liste / Tablo Alanı */}
      <div className="grid grid-cols-12 gap-1.5 flex-1 min-h-0">
        {/* Grafik Kartı */}
        <div
          style={{
            background: p.cardBg,
            border: `1px solid ${p.cardBorder}`,
            borderRadius: p.cardRadius,
            boxShadow: p.cardShadow,
          }}
          className="col-span-7 p-2 flex flex-col justify-between"
        >
          <div className="flex items-center justify-between">
            <span style={{ color: p.textPrimary }} className="text-[7px] font-semibold">
              Nakit Akışı
            </span>
            <span
              style={{
                background: p.buttonBg,
                color: p.buttonText,
                borderRadius: p.buttonRadius,
              }}
              className="text-[6px] font-semibold px-1.5 py-0.5"
            >
              + Yeni
            </span>
          </div>
          {/* Mini çubuk grafik */}
          <div className="flex items-end gap-1 h-11 pt-1">
            {[42, 65, 52, 92, 74, 58, 80].map((h, idx) => (
              <div
                key={idx}
                className="flex-1 rounded-t-sm"
                style={{
                  height: `${h}%`,
                  background:
                    idx === 3
                      ? p.brand
                      : idx === 6
                        ? p.brandSky
                        : isDark
                          ? "rgba(255,255,255,0.16)"
                          : "#DCE6F4",
                }}
              />
            ))}
          </div>
        </div>

        {/* Mini Tablo Kartı */}
        <div
          style={{
            background: p.cardBg,
            border: `1px solid ${p.cardBorder}`,
            borderRadius: p.cardRadius,
            boxShadow: p.cardShadow,
          }}
          className="col-span-5 p-2 flex flex-col justify-between overflow-hidden"
        >
          <span style={{ color: p.textPrimary }} className="text-[7px] font-semibold mb-1">
            Son İşlemler
          </span>
          <div className="space-y-1">
            {[
              { name: "Fatura #412", val: "₺48B", ok: true },
              { name: "Sevkiyat #89", val: "₺22B", ok: true },
              { name: "Teklif #305", val: "₺14B", ok: false },
            ].map((row) => (
              <div
                key={row.name}
                style={{ borderBottom: `1px solid ${p.tableRowBorder}` }}
                className="flex items-center justify-between pb-0.5 last:border-b-0"
              >
                <span
                  style={{ color: p.textMuted }}
                  className="text-[6.5px] truncate max-w-[54px]"
                >
                  {row.name}
                </span>
                <span
                  style={{ color: row.ok ? p.brand : p.textPrimary }}
                  className="text-[6.5px] font-semibold tabular-nums"
                >
                  {row.val}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div
      data-preserve-surface="true"
      className="relative w-full h-[184px] rounded-[14px] overflow-hidden select-none border"
      style={{
        background: p.backdrop,
        borderColor: isDark ? "rgba(255,255,255,0.16)" : p.cardBorder,
      }}
    >
      {/* 1. BENTO STÜDYO (Ref: V15 — Yan menüsüz yüzen üst pill bar) */}
      {layout === "top-pill" && (
        <div className="w-full h-full flex flex-col p-2 gap-1.5">
          {/* Üst Yüzen Pill Çubuğu */}
          <div className="flex items-center justify-between gap-1.5">
            <div
              className="flex items-center gap-1 px-2 py-1 rounded-full border"
              style={{ background: "#FFFFFF", borderColor: p.headerBorder }}
            >
              <span
                className="size-2.5 rounded-full"
                style={{ background: p.brand }}
              />
              <span
                className="text-[7px] font-bold"
                style={{ color: p.navy }}
              >
                Sunum
              </span>
            </div>

            <div
              className="flex items-center gap-0.5 px-1 py-0.5 rounded-full border"
              style={{ background: "#FFFFFF", borderColor: p.headerBorder }}
            >
              <span
                className="px-2 py-0.5 rounded-full text-[6.5px] font-semibold"
                style={{ background: p.navy, color: "#FFFFFF" }}
              >
                Genel
              </span>
              <span className="px-1.5 py-0.5 text-[6.5px]" style={{ color: p.textMuted }}>
                CRM
              </span>
              <span className="px-1.5 py-0.5 text-[6.5px]" style={{ color: p.textMuted }}>
                Finans
              </span>
              <span className="px-1.5 py-0.5 text-[6.5px]" style={{ color: p.textMuted }}>
                Stok
              </span>
            </div>

            <div className="flex items-center gap-1">
              <span
                className="size-4 rounded-full border"
                style={{ background: "#FFFFFF", borderColor: p.headerBorder }}
              />
              <span
                className="size-4 rounded-full"
                style={{ background: p.brand }}
              />
            </div>
          </div>

          <div className="flex-1 flex min-h-0">{renderCanvasWidgets()}</div>
        </div>
      )}

      {/* 2. KURUMSAL ÇERÇEVE (Ref: V28 — Kurumsal Mavi dış çerçeve & geniş yan menü) */}
      {layout === "brand-frame" && (
        <div className="w-full h-full flex p-1.5 gap-1">
          {/* Sol Geniş Kurumsal Mavi Yan Menü */}
          <div className="w-[74px] shrink-0 flex flex-col justify-between py-1.5 px-1.5 text-white">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1 px-1">
                <span className="size-3 rounded bg-white/25 border border-white/40" />
                <span className="text-[7.5px] font-bold text-white truncate">Sunum ERP</span>
              </div>
              <div className="space-y-1 pt-1">
                <div
                  className="px-1.5 py-1 rounded-[5px] text-[6.5px] font-bold shadow-xs"
                  style={{ background: "#FFFFFF", color: p.navy }}
                >
                  Özet Panel
                </div>
                <div className="px-1.5 py-0.5 text-[6.5px] text-white/80">Lojistik</div>
                <div className="px-1.5 py-0.5 text-[6.5px] text-white/80">Ticari &amp; CRM</div>
                <div className="px-1.5 py-0.5 text-[6.5px] text-white/80">Finans</div>
                <div className="px-1.5 py-0.5 text-[6.5px] text-white/75">Raporlar</div>
              </div>
            </div>
            <div className="h-3 rounded bg-white/15 border border-white/20" />
          </div>

          {/* Sağ Yuvarlatılmış Beyaz İç Çalışma Tuvali */}
          <div
            className="flex-1 min-w-0 flex flex-col rounded-[11px] overflow-hidden shadow-md"
            style={{ background: p.canvasBg }}
          >
            <div
              className="h-6 px-2 flex items-center justify-between border-b"
              style={{ background: p.headerBg, borderColor: p.headerBorder }}
            >
              <div className="flex items-center gap-1">
                <span
                  className="px-1.5 py-0.5 rounded text-[6.5px] font-semibold"
                  style={{ background: "#EAF2FF", color: p.brand }}
                >
                  Özet
                </span>
                <span className="text-[6.5px]" style={{ color: p.textMuted }}>
                  Takvim
                </span>
                <span className="text-[6.5px]" style={{ color: p.textMuted }}>
                  Görevler
                </span>
              </div>
              <span
                className="size-3 rounded-full"
                style={{ background: "#EAF2FF", border: `1px solid ${p.brand}` }}
              />
            </div>
            {renderCanvasWidgets()}
          </div>
        </div>
      )}

      {/* 3. BUZLU CAM KONSOL (Ref: V30 — Tek parça yüzen koyu buzlu cam pencere) */}
      {layout === "frosted-window" && (
        <div className="w-full h-full p-2 flex">
          <div
            className="flex-1 flex rounded-[12px] overflow-hidden border"
            style={{
              background: p.shellFrameBg,
              borderColor: "rgba(255,255,255,0.18)",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,0.20)",
            }}
          >
            {/* Bütünleşik Sol Cam İkon Rayı */}
            <div
              className="w-7 shrink-0 flex flex-col items-center justify-between py-2 border-r"
              style={{ background: p.sidebarBg, borderColor: "rgba(255,255,255,0.10)" }}
            >
              <span className="size-3.5 rounded-md" style={{ background: p.brand }} />
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className="size-4 rounded-md border"
                  style={{
                    background: p.sidebarActiveBg,
                    borderColor: "rgba(255,255,255,0.28)",
                  }}
                />
                <span className="size-2.5 rounded-full bg-white/25" />
                <span className="size-2.5 rounded-full bg-white/25" />
                <span className="size-2.5 rounded-full bg-white/25" />
              </div>
              <span className="size-2.5 rounded-full bg-white/25" />
            </div>

            {/* Bütünleşik Üst Bar + İçerik */}
            <div className="flex-1 min-w-0 flex flex-col">
              <div
                className="h-6 px-2.5 flex items-center justify-between border-b"
                style={{ background: p.headerBg, borderColor: p.headerBorder }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-[7px] font-semibold text-white border-b-2 border-white pb-0.5">
                    Özet
                  </span>
                  <span className="text-[7px] text-white/55">CRM</span>
                  <span className="text-[7px] text-white/55">Finans</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="size-3 rounded-full bg-white/15" />
                  <span className="size-3.5 rounded-full bg-white/25" />
                </div>
              </div>
              {renderCanvasWidgets()}
            </div>
          </div>
        </div>
      )}

      {/* 4. MEKÂNSAL CAM (Ref: V57 — Açık tuval + yüzen dikey dock + yüzen üst cam kapsüller) */}
      {layout === "spatial-dock" && (
        <div className="w-full h-full flex p-2 gap-2">
          {/* Sol Bağımsız Yüzen Dikey Dock (Beyaz Aktif Küre!) */}
          <div className="flex items-center shrink-0">
            <div
              className="w-7 rounded-full py-2 px-1 flex flex-col items-center gap-1.5 border"
              style={{
                background: p.sidebarBg,
                borderColor: "rgba(255,255,255,0.22)",
                boxShadow: "0 8px 20px rgba(2,8,22,0.6)",
              }}
            >
              <span
                className="size-4 rounded-full shadow-md"
                style={{ background: "#FFFFFF" }}
              />
              <span className="size-2.5 rounded-full bg-white/25" />
              <span className="size-2.5 rounded-full bg-white/25" />
              <span className="size-2.5 rounded-full bg-white/25" />
              <span className="size-2.5 rounded-full bg-white/20" />
            </div>
          </div>

          {/* Sağ Açık Tuval: Bağımsız Yüzen Üst Cam Kapsüller + Yüzen Kartlar */}
          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1 px-1">
              <div className="flex items-center gap-1">
                <span
                  className="px-2 py-0.5 rounded-full text-[6.5px] font-semibold border text-white"
                  style={{
                    background: "rgba(42,147,243,0.32)",
                    borderColor: "rgba(124,198,255,0.55)",
                  }}
                >
                  Özet
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[6.5px] border text-white/75"
                  style={{
                    background: p.headerBg,
                    borderColor: p.headerBorder,
                  }}
                >
                  Projeler
                </span>
                <span
                  className="px-2 py-0.5 rounded-full text-[6.5px] border text-white/75"
                  style={{
                    background: p.headerBg,
                    borderColor: p.headerBorder,
                  }}
                >
                  Finans
                </span>
              </div>
              <span
                className="size-4 rounded-full border"
                style={{ background: p.brand, borderColor: "rgba(255,255,255,0.4)" }}
              />
            </div>

            {renderCanvasWidgets()}
          </div>
        </div>
      )}

      {/* 5. BERRAK CAM VARSAYILAN (Mevcut Sunum ERP: Dar İkon Rayı + Yapışkan Üst Bar) */}
      {layout === "rail" && (
        <div className="w-full h-full flex">
          <div
            className="w-7 shrink-0 flex flex-col items-center justify-between py-2 border-r"
            style={{ background: p.sidebarBg, borderColor: p.headerBorder }}
          >
            <span className="size-3.5 rounded-md" style={{ background: p.brand }} />
            <div className="flex flex-col items-center gap-1.5">
              <span
                className="size-4 rounded-md"
                style={{ background: p.sidebarActiveBg, border: `1px solid #BBD7FD` }}
              />
              <span className="size-2.5 rounded bg-slate-300/70" />
              <span className="size-2.5 rounded bg-slate-300/70" />
              <span className="size-2.5 rounded bg-slate-300/70" />
            </div>
            <span className="size-2.5 rounded bg-slate-300/70" />
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            <div
              className="h-6 px-2.5 flex items-center justify-between border-b"
              style={{ background: p.headerBg, borderColor: p.headerBorder }}
            >
              <div className="flex items-center gap-2.5 h-full">
                <span
                  className="text-[7px] font-semibold h-full flex items-center border-b-2"
                  style={{ color: p.brand, borderColor: p.brand }}
                >
                  Özet
                </span>
                <span className="text-[7px]" style={{ color: p.textMuted }}>
                  Takvim
                </span>
                <span className="text-[7px]" style={{ color: p.textMuted }}>
                  Görevler
                </span>
              </div>
              <span
                className="size-3.5 rounded-full"
                style={{ background: "#EEF5FF", border: "1px solid #BBD7FD" }}
              />
            </div>
            {renderCanvasWidgets()}
          </div>
        </div>
      )}
    </div>
  )
}

export function AppearanceSelectorPanel() {
  const {
    presetId,
    preset: activePreset,
    presets,
    isSaving,
    lastSavedAt,
    setPreset,
    resetToDefault,
  } = useAppearance()

  const [sampleTab, setSampleTab] = useState("genel")
  const [sampleSearch, setSampleSearch] = useState("")

  const handleSelectPreset = async (targetId: InterfacePresetId) => {
    if (targetId === presetId) return
    const target = presets.find((p) => p.id === targetId)
    const ok = await setPreset(targetId)
    if (ok) {
      toast.success(`"${target?.name || targetId}" arayüzü uygulandı ve hesabınıza kaydedildi.`)
    } else {
      toast.info(`"${target?.name || targetId}" arayüzü yerel olarak uygulandı.`)
    }
  }

  const handleReset = async () => {
    if (presetId === DEFAULT_INTERFACE_PRESET) return
    const ok = await resetToDefault()
    if (ok) {
      toast.success("Varsayılan Sunum ERP görünümüne dönüldü.")
    }
  }

  return (
    <div className="space-y-6">
      {/* Üst Başlık ve Hızlı Geri Dönüş Kartı */}
      <div className="bg-[var(--surface-card)] backdrop-blur-[var(--blur-glass)] rounded-[var(--radius-card)] border border-[var(--line)] p-6 shadow-[var(--shadow-card)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <LayoutTemplate className="w-5 h-5 text-[var(--brand)] shrink-0" />
              <h3 className="text-base font-bold text-[var(--text)]">
                Görünüm ve Arayüz
              </h3>
              <Badge variant="brand" size="sm">
                Kullanıcıya Özel
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-muted)] max-w-2xl leading-relaxed">
              Sunum ERP deneyiminizi çalışma alışkanlığınıza göre özelleştirin. Seçtiğiniz arayüz
              sayfa yenilenmeden tüm modüllere anında uygulanır ve yalnızca kendi kullanıcı
              hesabınız için saklanır. Marka kimliği tüm tasarımlarda korunur.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={presetId === DEFAULT_INTERFACE_PRESET || isSaving}
              onClick={handleReset}
              className="gap-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Varsayılana Dön
            </Button>
          </div>
        </div>

        {/* Aktif Arayüz Özet Şeridi */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-[var(--radius-control)] bg-[var(--muted-bg)] border border-[var(--line-soft)] text-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="size-8 rounded-[10px] bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-[var(--text)]">
                  Aktif Arayüz: {activePreset.name}
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  · {activePreset.layoutLabel}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] truncate">
                {activePreset.tokens.surfaceStyle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] shrink-0">
            {isSaving ? (
              <span className="inline-flex items-center gap-1.5 text-[var(--brand)] font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Kaydediliyor...
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[var(--ok)] font-medium">
                <CloudCheck className="w-3.5 h-3.5" />
                {lastSavedAt ? "Hesabınıza senkronize" : "Anında uygulandı"}
              </span>
            )}
          </div>
        </div>

        {/* Arayüz Seçim Kartları Izgarası */}
        <div
          role="radiogroup"
          aria-label="ERP Arayüz Tasarımı Seçimi"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 pt-1"
        >
          {presets.map((item) => {
            const isSelected = presetId === item.id
            const isDarkPreset = item.mode === "dark"

            return (
              <div
                key={item.id}
                role="radio"
                aria-checked={isSelected}
                tabIndex={0}
                onClick={() => void handleSelectPreset(item.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    void handleSelectPreset(item.id)
                  }
                }}
                className={`group relative flex flex-col rounded-[var(--radius-card)] border p-3.5 transition-all duration-200 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)] ${
                  isSelected
                    ? "border-[var(--brand)] bg-[var(--brand-soft)]/45 ring-2 ring-[var(--brand)]/25 shadow-[var(--shadow-brand)]"
                    : "border-[var(--line)] bg-[var(--surface-card)] hover:border-[var(--brand-line)] hover:-translate-y-0.5 shadow-[var(--shadow-card)]"
                }`}
              >
                {/* Canlı Gerçek-Token Minyatür ERP Önizlemesi */}
                <div className="relative">
                  <InterfaceMiniPreview preset={item} />

                  {/* Aktif Seçili Rozeti */}
                  {isSelected && (
                    <span
                      data-preserve-surface="true"
                      className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-[#1267E6] text-white shadow-md"
                    >
                      <Check className="w-3 h-3" />
                      Aktif Arayüz
                    </span>
                  )}

                  {/* Açık / Koyu Yüzey İşareti */}
                  <span
                    data-preserve-surface="true"
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium backdrop-blur-md"
                    style={{
                      background: isDarkPreset
                        ? "rgba(7, 22, 46, 0.78)"
                        : "rgba(255, 255, 255, 0.90)",
                      color: isDarkPreset ? "#F8FAFC" : "#07254A",
                      border: isDarkPreset
                        ? "1px solid rgba(255,255,255,0.22)"
                        : "1px solid #E3E8F0",
                    }}
                  >
                    {isDarkPreset ? (
                      <Moon className="w-2.5 h-2.5" />
                    ) : (
                      <Sun className="w-2.5 h-2.5" />
                    )}
                    {isDarkPreset ? "Koyu Cam" : "Açık Yüzey"}
                  </span>
                </div>

                {/* Kart Bilgileri */}
                <div className="flex-1 flex flex-col justify-between pt-3.5 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-[var(--text)] truncate">
                        {item.name}
                      </h4>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)] border border-[var(--line)] shrink-0">
                        {item.badge}
                      </span>
                    </div>

                    <p className="text-[11.5px] text-[var(--text-muted)] leading-relaxed">
                      {item.description}
                    </p>
                  </div>

                  {/* Tasarım Karakteristikleri */}
                  <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
                    <ul className="space-y-1">
                      {item.characteristics.slice(0, 3).map((trait) => (
                        <li
                          key={trait}
                          className="flex items-center gap-1.5 text-[11px] text-[var(--text-2)]"
                        >
                          <span className="size-1.5 rounded-full bg-[var(--brand)] shrink-0" />
                          <span className="truncate">{trait}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <span className="text-[10px] font-medium text-[var(--text-muted)]">
                        {item.referenceCode} · {item.densityLabel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-3 py-1 rounded-full transition-colors ${
                          isSelected
                            ? "bg-[var(--brand)] text-white"
                            : "bg-[var(--brand-soft)] text-[var(--brand)] group-hover:bg-[var(--brand)] group-hover:text-white"
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            Seçili
                          </>
                        ) : (
                          "Uygula"
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Canlı Bileşen Önizleme Laboratuvarı (Aktif Sistem Token'larından Doğrudan Beslenir) */}
      <div className="bg-[var(--surface-card)] backdrop-blur-[var(--blur-glass)] rounded-[var(--radius-card)] border border-[var(--line)] p-6 shadow-[var(--shadow-card)] space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[var(--text)]">
              Canlı Bileşen Uyum Önizlemesi — {activePreset.name}
            </h4>
            <p className="text-xs text-[var(--text-muted)]">
              Yukarıdan farklı bir arayüz seçtiğinizde buton, giriş alanı, sekme, rozet ve veri
              tablosu stillerinin tüm ERP genelinde nasıl değiştiğini anında gözlemleyin.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <span>Kart: {activePreset.tokens.radiusCard}</span>
            <span>·</span>
            <span>Buton: {activePreset.tokens.radiusButton}</span>
          </div>
        </div>

        {/* Butonlar, Input & Sekmeler */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--muted-bg)]/50 space-y-3">
            <p className="eyebrow-label">Butonlar &amp; Durum Rozetleri</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm">
                Yeni Sipariş Oluştur
              </Button>
              <Button type="button" variant="secondary" size="sm">
                Dışa Aktar
              </Button>
              <Button type="button" variant="ghost" size="sm">
                Filtrele
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Badge variant="brand">Kurumsal Mavi</Badge>
              <Badge variant="ok">Onaylandı</Badge>
              <Badge variant="warn">Beklemede</Badge>
              <Badge variant="bad">Kritik Stok</Badge>
            </div>
          </div>

          <div className="p-4 rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--muted-bg)]/50 space-y-3">
            <p className="eyebrow-label">Arama Alanı &amp; Sekme Kontrolü</p>
            <Input
              value={sampleSearch}
              onChange={(e) => setSampleSearch(e.target.value)}
              placeholder="Müşteri, fatura veya stok kodu ara..."
              className="text-xs"
            />
            <Tabs value={sampleTab} onValueChange={setSampleTab}>
              <TabsList>
                <TabsTrigger value="genel" className="text-xs">
                  Özet
                </TabsTrigger>
                <TabsTrigger value="faturalar" className="text-xs">
                  Faturalar
                </TabsTrigger>
                <TabsTrigger value="rapor" className="text-xs">
                  Analiz
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        {/* Mini ERP Veri Tablosu Önizlemesi */}
        <div className="rounded-[var(--radius-control)] border border-[var(--line)] overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-xs">Kayıt Kodu</TableHead>
                <TableHead className="text-xs">Cari / Modül</TableHead>
                <TableHead className="text-xs">Durum</TableHead>
                <TableHead className="text-xs text-right">Tutar</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {[
                { code: "SIP-2026-0412", name: "Anadolu Lojistik A.Ş.", status: "Onaylandı", variant: "ok" as const, amount: "₺148.500" },
                { code: "FAT-2026-0891", name: "Marmara Teknoloji Ltd.", status: "İşlemde", variant: "brand" as const, amount: "₺64.200" },
                { code: "STK-2026-0118", name: "Merkez Depo Sevkiyatı", status: "İncelemede", variant: "warn" as const, amount: "₺29.850" },
              ].map((row) => (
                <TableRow key={row.code}>
                  <TableCell className="text-xs font-mono font-medium text-[var(--text)]">
                    {row.code}
                  </TableCell>
                  <TableCell className="text-xs text-[var(--text-2)]">{row.name}</TableCell>
                  <TableCell>
                    <Badge variant={row.variant} size="sm">
                      {row.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs font-semibold text-right tabular-nums text-[var(--text)]">
                    {row.amount}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  )
}

