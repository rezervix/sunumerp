"use client"

import React, { useCallback, useEffect, useState } from "react"
import * as XLSX from "xlsx"
import { jsPDF } from "jspdf"
import { toast } from "sonner"
import {
  QUOTE_STATUS_META,
  type QuoteAnalyticsReport,
} from "@/lib/calculator/engine"
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  RefreshCw,
  Bell,
} from "lucide-react"
import { formatMoney, type CalcBootstrapData } from "./types"

interface ReportsAndApprovalsTabProps {
  bootstrap: CalcBootstrapData
  onOpenCalculation: (calcId: string) => Promise<void>
}

export function ReportsAndApprovalsTab({
  bootstrap,
  onOpenCalculation,
}: ReportsAndApprovalsTabProps) {
  const canCost = bootstrap.capabilities.canViewCostAndMargin
  const [report, setReport] = useState<QuoteAnalyticsReport | null>(null)
  const [approvals, setApprovals] = useState<any[]>([])
  const [canApprove, setCanApprove] = useState(false)
  const [filterUsers, setFilterUsers] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)

  // Rapor filtreleri
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [customerId, setCustomerId] = useState("")
  const [pricingModel, setPricingModel] = useState("all")
  const [userId, setUserId] = useState("")
  const [runningCron, setRunningCron] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (fromDate) qs.set("from", fromDate)
      if (toDate) qs.set("to", toDate)
      if (customerId) qs.set("customerId", customerId)
      if (pricingModel !== "all") qs.set("pricingModel", pricingModel)
      if (userId) qs.set("userId", userId)

      const [rRes, aRes] = await Promise.all([
        fetch(`/api/calculator/v2/reports?${qs.toString()}`),
        fetch("/api/calculator/v2/approvals?status=all"),
      ])
      if (rRes.ok) {
        const rj = await rRes.json()
        setReport(rj.report)
        setFilterUsers(rj.filterOptions?.users || [])
      }
      if (aRes.ok) {
        const aj = await aRes.json()
        setApprovals(aj.approvals || [])
        setCanApprove(Boolean(aj.canApproveQuotes))
      }
    } catch {
      toast.error("Rapor ve onay verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [fromDate, toDate, customerId, pricingModel, userId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleDecision = async (approvalId: string, action: "approve" | "reject") => {
    const note = prompt(
      action === "approve" ? "Onay notu (opsiyonel):" : "Ret gerekçesi:",
      ""
    )
    if (note === null) return
    try {
      const res = await fetch("/api/calculator/v2/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, approvalId, note }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Karar kaydedilemedi")
      toast.success(action === "approve" ? "Teklif onaylandı." : "Teklif reddedildi.")
      loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Onay hatası")
    }
  }

  const handleRunScheduledCheck = async () => {
    setRunningCron(true)
    try {
      const res = await fetch("/api/cron/hesaplama-teklif", { method: "POST" })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Çalıştırılamadı")
      const rep = json.report
      toast.success(
        `Kontrol tamamlandı: ${rep.checkedCount} açık teklif, ${rep.expiredMarked} süresi doldu, ${rep.expiryWarningsSent} ön uyarı, ${rep.followUpRemindersSent} hatırlatıcı.`
      )
      loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cron kontrol hatası")
    } finally {
      setRunningCron(false)
    }
  }

  const handleExportExcel = () => {
    if (!report) return
    const wb = XLSX.utils.book_new()

    const modelSheet = XLSX.utils.json_to_sheet(
      report.byModel.map((m) => ({
        Model: m.label,
        "Teklif Adedi": m.count,
        Kazanılan: m.wonCount,
        "Toplam Ciro": m.totalRevenue,
        ...(canCost
          ? {
              "Toplam Maliyet": m.totalCost ?? 0,
              "Net Kâr": m.netProfit ?? 0,
              "Ort. Marj (%)": m.avgMarginPercent ?? 0,
            }
          : {}),
      }))
    )
    XLSX.utils.book_append_sheet(wb, modelSheet, "Model Karlilik")

    const discSheet = XLSX.utils.json_to_sheet(
      report.discountDistribution.map((d) => ({
        "İskonto Dilimi": d.bucket,
        "Teklif Adedi": d.count,
        "Toplam İskonto": d.totalDiscountAmount,
      }))
    )
    XLSX.utils.book_append_sheet(wb, discSheet, "Iskonto Dagilimi")

    const expSheet = XLSX.utils.json_to_sheet(
      report.expiringSoon.map((e) => ({
        Kod: e.code,
        Başlık: e.title,
        Müşteri: e.customerName || "-",
        Toplam: e.grandTotal,
        "Para Birimi": e.currency,
        "Kalan Gün": e.daysRemaining,
      }))
    )
    XLSX.utils.book_append_sheet(wb, expSheet, "Suresi Yaklasanlar")

    XLSX.writeFile(wb, `Hesaplama_Teklif_Raporu_${new Date().toISOString().slice(0, 10)}.xlsx`)
    toast.success("Excel raporu indirildi.")
  }

  const handleExportPdf = () => {
    if (!report) return
    const pdf = new jsPDF({ unit: "mm", format: "a4" })
    pdf.setFontSize(14)
    pdf.text("Hesaplama ve Teklif Motoru — Yonetim Raporu", 14, 18)
    pdf.setFontSize(9)
    pdf.text(`Olusturma: ${new Date(report.generatedAt).toLocaleString("tr-TR")}`, 14, 24)

    let y = 34
    pdf.text(`Toplam Teklif: ${report.kpis.totalQuotes}`, 14, y)
    pdf.text(`Kazanma Orani: %${report.kpis.winRatePercent}`, 70, y)
    pdf.text(`Siparis Donusum: %${report.kpis.conversionRatePercent}`, 130, y)
    y += 7
    pdf.text(`Pipeline Toplam: ${report.kpis.totalPipelineAmount.toFixed(2)}`, 14, y)
    if (canCost && report.kpis.avgMarginPercent !== null) {
      pdf.text(`Ortalama Marj: %${report.kpis.avgMarginPercent}`, 100, y)
    }
    y += 10
    pdf.setFontSize(11)
    pdf.text("Model Bazli Dagilim", 14, y)
    y += 6
    pdf.setFontSize(9)
    for (const m of report.byModel) {
      pdf.text(
        `${m.label}: ${m.count} teklif | Ciro: ${m.totalRevenue.toFixed(2)}${
          canCost && m.avgMarginPercent !== null ? ` | Ort. Marj: %${m.avgMarginPercent}` : ""
        }`,
        14,
        y
      )
      y += 6
    }

    y += 6
    pdf.text(
      `Abonelik Ozeti — MRR: ${report.subscriptionSummary.totalMrr.toFixed(2)} | ARR: ${report.subscriptionSummary.totalArr.toFixed(2)}`,
      14,
      y
    )
    pdf.save(`Hesaplama_Teklif_Raporu_${new Date().toISOString().slice(0, 10)}.pdf`)
    toast.success("PDF raporu indirildi.")
  }

  const pendingApprovals = approvals.filter((a) => a.status === "pending")

  return (
    <div className="space-y-6">
      {/* Üst Filtre & Dışa Aktarma Çubuğu */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4 shadow-sm flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-1.5 font-mono rounded-full bg-[var(--page)] border border-[var(--line)]"
          />
          <span className="text-[var(--text-muted)]">–</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-1.5 font-mono rounded-full bg-[var(--page)] border border-[var(--line)]"
          />
          <select
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)]"
          >
            <option value="">Tüm Müşteriler</option>
            {bootstrap.catalog.customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company || c.name}
              </option>
            ))}
          </select>
          <select
            value={pricingModel}
            onChange={(e) => setPricingModel(e.target.value)}
            className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)]"
          >
            <option value="all">Tüm Modeller</option>
            <option value="fixed">Sabit Birim</option>
            <option value="tiered">Kademeli</option>
            <option value="time_based">Zaman Bazlı</option>
            <option value="dimension_based">Alan/Hacim/Kg</option>
            <option value="bundle">Paket/Bundle</option>
            <option value="subscription">Abonelik</option>
            <option value="cost_plus">Maliyet+Katsayı</option>
            <option value="mixed">Karma</option>
          </select>
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)]"
          >
            <option value="">Tüm Kullanıcılar</option>
            {filterUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={runningCron}
            onClick={handleRunScheduledCheck}
            className="px-3 py-1.5 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:border-[var(--brand-line)] flex items-center gap-1 cursor-pointer"
          >
            <Bell className="size-3.5" />
            {runningCron ? "Kontrol Ediliyor..." : "Hatırlatıcı / Süre Kontrolü"}
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="px-3 py-1.5 rounded-full border border-[var(--ok)]/30 bg-[var(--ok-soft)] text-[var(--ok)] font-medium flex items-center gap-1 cursor-pointer"
          >
            <FileSpreadsheet className="size-3.5" /> Excel
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="px-3 py-1.5 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium flex items-center gap-1 cursor-pointer"
          >
            <Download className="size-3.5" /> PDF
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-muted)] cursor-pointer"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* KPI Şeridi */}
      {report && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Toplam Teklif</p>
            <p className="text-2xl font-light font-mono text-[var(--text)] mt-1">
              {report.kpis.totalQuotes}
            </p>
            <p className="text-xs font-mono text-[var(--text-muted)]">
              {formatMoney(report.kpis.totalPipelineAmount, "TRY")}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Kazanma / Dönüşüm</p>
            <p className="text-2xl font-light font-mono text-[var(--ok)] mt-1">
              %{report.kpis.winRatePercent}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Siparişe Dönüşüm: %{report.kpis.conversionRatePercent}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Abonelik MRR / ARR</p>
            <p className="text-xl font-light font-mono text-[var(--brand)] mt-1">
              {formatMoney(report.subscriptionSummary.totalMrr, "TRY")}
            </p>
            <p className="text-xs font-mono text-[var(--text-muted)]">
              ARR: {formatMoney(report.subscriptionSummary.totalArr, "TRY")}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
            <p className="text-xs text-[var(--text-muted)]">Onay Bekleyen</p>
            <p className="text-2xl font-light font-mono text-[var(--warn)] mt-1">
              {pendingApprovals.length}
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Süresi Yaklaşan: {report.kpis.expiringSoonCount}
            </p>
          </div>
          {canCost && (
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-4">
              <p className="text-xs text-[var(--text-muted)]">Ortalama Net Marj</p>
              <p className="text-2xl font-light font-mono text-[var(--text)] mt-1">
                {report.kpis.avgMarginPercent !== null ? `%${report.kpis.avgMarginPercent}` : "—"}
              </p>
              <p className="text-xs font-mono text-[var(--text-muted)]">
                Kur +10% Etkisi: {formatMoney(report.fxSensitivitySummary.estimatedProfitImpactAtPlus10Pct ?? 0, "TRY")}
              </p>
            </div>
          )}
        </div>
      )}

      {/* 1. ONAY KUYRUĞU (E) */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
        <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2.5">
          <ShieldCheck className="size-4 text-[var(--warn)]" />
          Yönetici Onayı Bekleyen Teklifler ({pendingApprovals.length})
        </h3>

        {pendingApprovals.length === 0 ? (
          <p className="text-[var(--text-muted)]">Onay bekleyen teklif bulunmuyor.</p>
        ) : (
          <div className="space-y-2">
            {pendingApprovals.map((ap) => (
              <div
                key={ap.id}
                className="rounded-xl border border-[var(--warn)]/30 bg-[var(--warn-soft)]/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-[var(--text)]">
                    <span className="font-mono text-[var(--brand)] mr-1.5">
                      {ap.quoteNumber} v{ap.versionNo}
                    </span>
                    {ap.quoteTitle}
                  </p>
                  <p className="text-[var(--text-2)] mt-0.5">
                    Talep: {ap.requestedByName || "Kullanıcı"} • Tetikleyici:{" "}
                    <strong>{ap.triggerType}</strong> • İskonto: %{ap.currentDiscountPct}
                    {canCost && ap.currentMarginPct !== null ? ` • Marj: %${ap.currentMarginPct}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-[var(--text)]">
                    {formatMoney(ap.grandTotal, ap.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenCalculation(ap.calculationId)}
                    className="px-2.5 py-1 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] cursor-pointer"
                  >
                    Aç
                  </button>
                  {canApprove && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDecision(ap.id, "approve")}
                        className="px-3 py-1 rounded-full bg-[var(--ok)] text-white font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="size-3.5" /> Onayla
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDecision(ap.id, "reject")}
                        className="px-3 py-1 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad)]/30 font-medium flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="size-3.5" /> Reddet
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 2. MODEL BAZLI KÂRLILIK & İSKONTO / SENARYO DAĞILIMI (I) */}
      {report && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 text-xs">
          <div className="lg:col-span-7 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2">
              <BarChart3 className="size-4 text-[var(--brand)]" />
              Fiyat Modeli Bazlı Kârlılık ve Hacim
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2">Model</th>
                    <th className="px-3 py-2 text-right">Adet</th>
                    <th className="px-3 py-2 text-right">Kazanılan</th>
                    <th className="px-3 py-2 text-right">Toplam Ciro</th>
                    {canCost && <th className="px-3 py-2 text-right">Ort. Marj</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {report.byModel.map((m) => (
                    <tr key={m.pricingModel}>
                      <td className="px-3 py-2 font-medium text-[var(--text)]">{m.label}</td>
                      <td className="px-3 py-2 text-right font-mono">{m.count}</td>
                      <td className="px-3 py-2 text-right font-mono text-[var(--ok)]">{m.wonCount}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">
                        {formatMoney(m.totalRevenue, "TRY")}
                      </td>
                      {canCost && (
                        <td className="px-3 py-2 text-right font-mono">
                          {m.avgMarginPercent !== null ? `%${m.avgMarginPercent}` : "—"}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] border-b border-[var(--line)] pb-2">
                İskonto Dağılımı
              </h3>
              <div className="space-y-2">
                {report.discountDistribution.map((d) => {
                  const pct =
                    report.kpis.totalQuotes > 0 ? (d.count / report.kpis.totalQuotes) * 100 : 0
                  return (
                    <div key={d.bucket} className="space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-2)]">{d.bucket}</span>
                        <span className="font-mono text-[var(--text)]">
                          {d.count} teklif ({formatMoney(d.totalDiscountAmount, "TRY")})
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--muted-bg)] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--brand)]"
                          style={{ width: `${Math.min(100, pct)}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {report.scenarioPreferences.length > 0 && (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-2.5">
                <h3 className="text-sm font-semibold text-[var(--text)] border-b border-[var(--line)] pb-2">
                  Alternatif Senaryo Tercihleri
                </h3>
                {report.scenarioPreferences.map((sp) => (
                  <div key={sp.scenarioKey} className="flex items-center justify-between">
                    <span className="text-[var(--text-2)]">
                      <strong>{sp.scenarioKey}</strong> — {sp.name}
                    </span>
                    <span className="font-mono text-[var(--brand)]">
                      {sp.customerSelectedCount}/{sp.totalOffered} seçildi (%{sp.selectionRatePercent})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. SÜRESİ DOLMAK ÜZERE OLANLAR & TAKİP LİSTESİ (E) */}
      {report && (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2">
            <Clock className="size-4 text-[var(--brand)]" />
            Süresi Dolmak Üzere Olan ve Geciken Teklifler ({report.expiringSoon.length})
          </h3>
          {report.expiringSoon.length === 0 ? (
            <p className="text-[var(--text-muted)]">Yaklaşan veya gecikmiş açık teklif bulunmuyor.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)]">
                  <tr>
                    <th className="px-3 py-2">Kod / Başlık</th>
                    <th className="px-3 py-2">Müşteri</th>
                    <th className="px-3 py-2">Durum</th>
                    <th className="px-3 py-2 text-right">Kalan Gün</th>
                    <th className="px-3 py-2 text-right">Toplam</th>
                    <th className="px-3 py-2 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {report.expiringSoon.map((item) => {
                    const stMeta = QUOTE_STATUS_META[item.status] || QUOTE_STATUS_META.sent
                    return (
                      <tr key={item.id}>
                        <td className="px-3 py-2">
                          <span className="font-mono text-[var(--brand)] mr-1.5">{item.code}</span>
                          <span className="font-medium text-[var(--text)]">{item.title}</span>
                        </td>
                        <td className="px-3 py-2 text-[var(--text-2)]">{item.customerName || "—"}</td>
                        <td className="px-3 py-2">{stMeta.label}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          <span
                            className={`px-2 py-0.5 rounded-full ${
                              item.daysRemaining <= 0
                                ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                                : "bg-[var(--warn-soft)] text-[var(--warn)]"
                            }`}
                          >
                            {item.daysRemaining <= 0
                              ? `${Math.abs(item.daysRemaining)} gün gecikti`
                              : `${item.daysRemaining} gün kaldı`}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-semibold">
                          {formatMoney(item.grandTotal, item.currency)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => onOpenCalculation(item.id)}
                            className="px-2.5 py-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] cursor-pointer"
                          >
                            Aç
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
