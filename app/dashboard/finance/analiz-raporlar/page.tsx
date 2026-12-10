"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  AlertTriangle,
  Award,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  TrendingUp,
} from "lucide-react"
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"

type SubTab = "TAHMIN" | "WHAT_IF" | "ANOMALI" | "DENETIM_EKIP" | "RAPORLAR"

export default function FinanceIntelligenceAndReportsPage() {
  const [tab, setTab] = useState<SubTab>("RAPORLAR")
  const [granularity, setGranularity] = useState<"DAILY" | "WEEKLY" | "MONTHLY" | "ANNUAL">("MONTHLY")
  const [intel, setIntel] = useState<any>(null)
  const [catalog, setCatalog] = useState<any[]>([])
  const [selectedReportKey, setSelectedReportKey] = useState("TRIAL_BALANCE")
  const [reportData, setReportData] = useState<any>(null)
  const [reportSearch, setReportSearch] = useState("")
  const [consolidateRep, setConsolidateRep] = useState(false)
  const [loading, setLoading] = useState(true)

  // What-If Simülasyon Parametreleri (gerçek veritabanına dokunmadan hesaplar)
  const [whatIfName, setWhatIfName] = useState("Yeni Büyüme & Stres Senaryosu")
  const [assumptions, setAssumptions] = useState({
    horizonMonths: 6,
    revenueChangePct: 10,
    expenseChangePct: 15,
    supplierPriceIncreasePct: 8,
    newHireCount: 1,
    avgMonthlyCostPerHire: 45000,
    newBranchSetupCapex: 0,
    newBranchMonthlyOpex: 0,
    customerPaymentDelayDays: 15,
    newLoanPrincipal: 0,
    newLoanAnnualRatePct: 36,
    newLoanTermMonths: 24,
    capexAssetCost: 0,
  })
  const [simResult, setSimResult] = useState<any>(null)

  const loadIntel = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/finance/intelligence?granularity=${granularity}`)
      if (res.ok) setIntel(await res.json())
    } catch {
      toast.error("Finansal analiz verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [granularity])

  const loadReport = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ reportKey: selectedReportKey })
      if (consolidateRep) qs.set("consolidate", "1")
      const res = await fetch(`/api/finance/reports?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setCatalog(json.catalog || [])
        setReportData(json.report || null)
      }
    } catch {
      toast.error("Rapor yüklenemedi.")
    }
  }, [selectedReportKey, consolidateRep])

  useEffect(() => {
    loadIntel()
  }, [loadIntel])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const runSimulation = async (save = false) => {
    const res = await fetch("/api/finance/intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RUN_WHAT_IF", name: whatIfName, assumptions, save }),
    })
    const json = await res.json()
    if (res.ok) {
      setSimResult(json.simulation)
      toast.success(save ? "Senaryo kaydedildi (gerçek finans kayıtları etkilenmedi)." : "What-If simülasyonu hesaplandı.")
      if (save) await loadIntel()
    } else {
      toast.error(json.error || "Simülasyon hatası.")
    }
  }

  const scanAnomalies = async () => {
    const res = await fetch("/api/finance/intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "SCAN_ANOMALIES" }),
    })
    const json = await res.json()
    if (res.ok) {
      toast.success(`Anomali taraması tamamlandı (${json.newlyDetectedCount} yeni uyarı).`)
      await loadIntel()
    }
  }

  const reviewAnomaly = async (id: string, reviewStatus: string) => {
    const res = await fetch("/api/finance/intelligence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REVIEW_ANOMALY", id, reviewStatus }),
    })
    if (res.ok) {
      toast.success("Anomali inceleme durumu güncellendi.")
      await loadIntel()
    }
  }

  const filteredReportRows = (reportData?.rows || []).filter((r: any) =>
    !reportSearch
      ? true
      : Object.values(r).some((v) => String(v ?? "").toLowerCase().includes(reportSearch.toLowerCase()))
  )

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Akıllı Nakit Öngörüsü, What-If Simülasyon, Anomali & 29 Rapor Merkezi"
        subtitle="Günlük/Haftalık/Aylık/Yıllık Projeksiyon · Senaryo Motoru · AI/Kurallı Anomali Tespiti · SHA-256 Kanıt Zinciri · CSV / Excel / PDF / Yazdırma"
        actions={
          <button onClick={() => { loadIntel(); loadReport() }} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "RAPORLAR", label: `29 Finans Raporu & Dışa Aktarım` },
          { key: "TAHMIN", label: "Akıllı Nakit Akışı Öngörüsü" },
          { key: "WHAT_IF", label: "What-If Simülasyon Motoru" },
          { key: "ANOMALI", label: `Finansal Anomali Tespiti (${(intel?.anomalies || []).length})` },
          { key: "DENETIM_EKIP", label: "SHA-256 Denetim Zinciri & Ekip Performansı" },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as SubTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              tab === t.key ? "bg-[var(--brand)] text-white" : "bg-[var(--muted-bg)] text-[var(--text-2)] hover:bg-[var(--brand-soft)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. 29 RAPOR MERKEZİ */}
      {tab === "RAPORLAR" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedReportKey}
                  onChange={(e) => setSelectedReportKey(e.target.value)}
                  className="px-3.5 py-2 text-xs font-medium rounded-xl bg-white border border-[var(--brand-line)] text-[var(--navy)] min-w-[280px]"
                >
                  {catalog.map((c: any) => (
                    <option key={c.key} value={c.key}>[{c.group}] {c.label}</option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--page)] cursor-pointer">
                  <input type="checkbox" checked={consolidateRep} onChange={(e) => setConsolidateRep(e.target.checked)} />
                  Konsolide
                </label>
                <input
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Tabloda filtrele..."
                  className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] w-48"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a href={`/api/finance/reports?reportKey=${selectedReportKey}&format=csv${consolidateRep ? "&consolidate=1" : ""}`} className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs text-[var(--text-2)] hover:bg-[var(--muted-bg)] inline-flex items-center gap-1.5">
                  <Download className="size-3.5" /> CSV
                </a>
                <a href={`/api/finance/reports?reportKey=${selectedReportKey}&format=xlsx${consolidateRep ? "&consolidate=1" : ""}`} className="px-3 py-2 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] text-xs font-medium text-[var(--brand)] inline-flex items-center gap-1.5">
                  <FileSpreadsheet className="size-3.5" /> Excel (.xlsx)
                </a>
                <a href={`/api/finance/reports?reportKey=${selectedReportKey}&format=pdf${consolidateRep ? "&consolidate=1" : ""}`} className="px-3 py-2 rounded-xl border border-[var(--line)] bg-white text-xs text-[var(--text-2)] hover:bg-[var(--muted-bg)] inline-flex items-center gap-1.5">
                  <FileText className="size-3.5" /> PDF (.pdf)
                </a>
                <button onClick={() => window.print()} className="px-3 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                  <FileText className="size-3.5" /> Yazdır
                </button>
              </div>
            </div>

            {reportData && (
              <>
                <div className="pt-2 border-t border-[var(--line-soft)]">
                  <h3 className="text-base font-semibold text-[var(--navy)] flex items-center gap-2"><BarChart3 className="size-4 text-[var(--brand)]" /> {reportData.title}</h3>
                  <p className="text-xs text-[var(--text-muted)]">{reportData.subtitle} · {filteredReportRows.length} satır</p>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {(reportData.summaryCards || []).map((c: any, idx: number) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)]">
                      <div className="text-[11px] text-[var(--text-muted)]">{c.label}</div>
                      <div className="text-lg font-semibold font-mono text-[var(--navy)] mt-0.5">{c.value}</div>
                      {c.hint && <div className="text-[10px] text-[var(--text-muted)]">{c.hint}</div>}
                    </div>
                  ))}
                </div>

                <div className="overflow-x-auto border border-[var(--line)] rounded-2xl">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                      <tr>
                        {(reportData.columns || []).map((col: any) => (
                          <th key={col.key} className="px-4 py-2.5">{col.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-soft)]">
                      {filteredReportRows.map((row: any, rIdx: number) => (
                        <tr key={rIdx} className="hover:bg-[var(--muted-bg)]/40">
                          {(reportData.columns || []).map((col: any) => {
                            const val = row[col.key]
                            const formatted =
                              val === null || val === undefined
                                ? "-"
                                : col.format === "currency"
                                  ? `₺${Number(val).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                                  : col.format === "percent"
                                    ? `%${Number(val).toFixed(1)}`
                                    : col.format === "date"
                                      ? new Date(val).toLocaleDateString("tr-TR")
                                      : String(val)
                            return (
                              <td key={col.key} className={`px-4 py-2.5 ${col.format === "currency" || col.format === "number" || col.format === "percent" ? "font-mono" : ""}`}>
                                {formatted}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                      {filteredReportRows.length === 0 && (
                        <tr><td colSpan={Math.max(1, (reportData.columns || []).length)} className="px-4 py-8 text-center text-[var(--text-muted)]">Bu rapor filtresi için kayıt bulunamadı.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2. AKILLI NAKİT AKIŞI ÖNGÖRÜSÜ */}
      {tab === "TAHMIN" && intel?.forecast && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {(["DAILY", "WEEKLY", "MONTHLY", "ANNUAL"] as const).map((g) => (
                <button key={g} onClick={() => setGranularity(g)} className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer ${granularity === g ? "bg-[var(--brand)] text-white" : "bg-white border border-[var(--line)] text-[var(--text-2)]"}`}>
                  {g === "DAILY" ? "Günlük (14G)" : g === "WEEKLY" ? "Haftalık (12H)" : g === "MONTHLY" ? "Aylık (6A)" : "Yıllık (3Y)"}
                </button>
              ))}
            </div>
            <span className="text-xs text-[var(--text-muted)]">Açılış Likit Nakit: <strong className="font-mono text-[var(--navy)]">₺{intel.forecast.openingCashAndBankBalance.toLocaleString("tr-TR")}</strong></span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4"><div className="text-[11px] text-[var(--text-muted)]">Beklenen Girişler</div><div className="text-xl font-semibold font-mono text-[var(--ok)]">+₺{intel.forecast.totalExpectedInflows.toLocaleString("tr-TR")}</div></div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4"><div className="text-[11px] text-[var(--text-muted)]">Beklenen Çıkışlar</div><div className="text-xl font-semibold font-mono text-[var(--bad)]">-₺{intel.forecast.totalExpectedOutflows.toLocaleString("tr-TR")}</div></div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4"><div className="text-[11px] text-[var(--text-muted)]">Dönem Sonu Tahmini Nakit</div><div className="text-xl font-semibold font-mono text-[var(--brand)]">₺{intel.forecast.endingProjectedBalance.toLocaleString("tr-TR")}</div></div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4"><div className="text-[11px] text-[var(--text-muted)]">Finansman İhtiyacı / Zirve</div><div className="text-xl font-semibold font-mono text-[var(--navy)]">₺{intel.forecast.maxFinancingNeed.toLocaleString("tr-TR")}</div></div>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><TrendingUp className="size-4 text-[var(--brand)]" /> Nakit Bakiye & Belirsizlik Bandı Projeksiyonu</h3>
            <div className="h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={intel.forecast.buckets}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#5B6B82" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#5B6B82" }} tickFormatter={(v) => `₺${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: any) => [`₺${Number(v).toLocaleString("tr-TR")}`, ""]} />
                  <Legend />
                  <Area type="monotone" dataKey="optimisticBalance" name="İyimser Bant" stroke="#16A34A" fill="#E7F6EC" strokeDasharray="4 4" />
                  <Area type="monotone" dataKey="projectedEndingBalance" name="Baz Tahmin Bakiye" stroke="#1267E6" fill="#EEF5FF" strokeWidth={2.5} />
                  <Area type="monotone" dataKey="pessimisticBalance" name="Kötümser Bant" stroke="#E5484D" fill="#FDECEC" strokeDasharray="4 4" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-1 text-[11px] text-[var(--text-muted)]">
              <div className="font-semibold text-[var(--navy)]">Veri Kaynakları ve Belirsizlik Açıklaması:</div>
              {(intel.forecast.uncertaintyNotes || []).map((n: string, i: number) => <div key={i}>• {n}</div>)}
            </div>
          </div>
        </div>
      )}

      {/* 3. WHAT-IF FİNANSAL SİMÜLASYON MOTORU */}
      {tab === "WHAT_IF" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><Sliders className="size-4 text-[var(--brand)]" /> What-If Finansal Simülasyon Motoru</h3>
                <p className="text-xs text-[var(--text-muted)]">Gerçek finans kayıtlarına dokunmadan alternatif büyüme, maliyet, gecikme, işe alım, şube ve kredi senaryolarını test edin.</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => runSimulation(false)} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">Simülasyonu Hesapla</button>
                <button onClick={() => runSimulation(true)} className="px-4 py-2 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] text-xs font-medium cursor-pointer">Senaryoyu Kaydet</button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Senaryo Adı</span><input value={whatIfName} onChange={(e) => setWhatIfName(e.target.value)} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)]" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Satış Değişimi (%)</span><input type="number" value={assumptions.revenueChangePct} onChange={(e) => setAssumptions({ ...assumptions, revenueChangePct: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Gider Değişimi (%)</span><input type="number" value={assumptions.expenseChangePct} onChange={(e) => setAssumptions({ ...assumptions, expenseChangePct: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Tedarikçi Maliyet Artışı (%)</span><input type="number" value={assumptions.supplierPriceIncreasePct} onChange={(e) => setAssumptions({ ...assumptions, supplierPriceIncreasePct: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Yeni Personel Sayısı</span><input type="number" value={assumptions.newHireCount} onChange={(e) => setAssumptions({ ...assumptions, newHireCount: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Müşteri Ödeme Gecikmesi (Gün)</span><input type="number" value={assumptions.customerPaymentDelayDays} onChange={(e) => setAssumptions({ ...assumptions, customerPaymentDelayDays: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Yeni Kredi Anapara (₺)</span><input type="number" value={assumptions.newLoanPrincipal} onChange={(e) => setAssumptions({ ...assumptions, newLoanPrincipal: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
              <label className="space-y-1"><span className="text-[var(--text-muted)]">Yeni Şube / Araç CapEx (₺)</span><input type="number" value={assumptions.capexAssetCost} onChange={(e) => setAssumptions({ ...assumptions, capexAssetCost: Number(e.target.value) })} className="w-full px-3 py-1.5 rounded-xl border border-[var(--line)] font-mono" /></label>
            </div>

            {simResult && (
              <div className="space-y-4 pt-4 border-t border-[var(--line)]">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]"><div className="text-[var(--text-muted)]">Gelir Farkı</div><div className="text-base font-mono font-semibold text-[var(--brand)]">₺{simResult.delta.revenueDelta.toLocaleString("tr-TR")}</div></div>
                  <div className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]"><div className="text-[var(--text-muted)]">Net Kâr Farkı</div><div className={`text-base font-mono font-semibold ${simResult.delta.netProfitDelta >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>₺{simResult.delta.netProfitDelta.toLocaleString("tr-TR")}</div></div>
                  <div className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]"><div className="text-[var(--text-muted)]">Dönem Sonu Nakit</div><div className="text-base font-mono font-semibold text-[var(--navy)]">₺{simResult.projected.endingCash.toLocaleString("tr-TR")}</div></div>
                  <div className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]"><div className="text-[var(--text-muted)]">Bütçe Kullanım Etkisi</div><div className="text-base font-mono font-semibold">%{simResult.projected.budgetUtilizationPct} ({simResult.delta.budgetImpactDelta >= 0 ? "+" : ""}{simResult.delta.budgetImpactDelta}%)</div></div>
                </div>
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={simResult.monthlySeries}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={(v) => `₺${Math.round(v / 1000)}k`} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: any) => [`₺${Number(v).toLocaleString("tr-TR")}`, ""]} />
                      <Legend />
                      <Bar dataKey="baselineCash" name="Baz Senaryo Nakit" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="projectedCash" name="Simülasyon Nakit" fill="#1267E6" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-1.5">
                  {simResult.risks.map((r: any, idx: number) => (
                    <div key={idx} className={`p-2.5 rounded-xl text-xs border ${r.severity === "CRITICAL" || r.severity === "HIGH" ? "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/20" : "bg-[var(--brand-soft)] text-[var(--navy)] border-[var(--brand-line)]"}`}>
                      <strong>[{r.severity}] {r.title}:</strong> {r.detail}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-2.5">
            <h4 className="text-sm font-semibold text-[var(--text)]">Kayıtlı Simülasyon Senaryoları</h4>
            {(intel?.simulations || []).map((s: any) => (
              <div key={s.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[var(--navy)]">{s.name}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{s.horizonMonths} ay ufuk · Oluşturan: {s.createdBy}</div>
                </div>
                <button
                  onClick={() => {
                    try {
                      setAssumptions(JSON.parse(s.assumptionsJson))
                      setSimResult(JSON.parse(s.projectedResultJson))
                      setWhatIfName(s.name)
                    } catch {}
                  }}
                  className="px-3 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] cursor-pointer"
                >
                  Yükle & İncele
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. ANOMALİ TESPİTİ */}
      {tab === "ANOMALI" && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><Sparkles className="size-4 text-[var(--brand)]" /> Yapay Zeka & Deterministik Kurallı Finansal Anomali Tespiti</h3>
              <p className="text-xs text-[var(--text-muted)]">Yalnızca uyarı üretir; kendi başına onaysız muhasebe kaydı veya ödeme gerçekleştirmez.</p>
            </div>
            <button onClick={scanAnomalies} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">
              Canlı Anomali Taraması Başlat
            </button>
          </div>
          <div className="space-y-3">
            {(intel?.anomalies || []).map((a: any) => (
              <div key={a.id} className="p-4 rounded-2xl bg-[var(--page)] border border-[var(--line)] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <AlertTriangle className="size-4 text-[var(--bad)]" />
                    <span className="text-sm font-semibold text-[var(--text)]">{a.title}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--bad-soft)] text-[var(--bad)]">{a.severity} · {a.anomalyType}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white border border-[var(--line)]">{a.providerMode}</span>
                  </div>
                  <div className="text-xs text-[var(--text-2)]">{a.reason}</div>
                  <div className="text-[11px] text-[var(--navy)]"><strong>Önerilen Aksiyon:</strong> {a.recommendedAction}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">Kayıt: {a.sourceRefNo} · Tutar: ₺{Number(a.amount || 0).toLocaleString("tr-TR")} · İnceleme: <strong>{a.reviewStatus}</strong></div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {["INVESTIGATING", "RESOLVED", "FALSE_POSITIVE"].map((st) => (
                    <button key={st} onClick={() => reviewAnomaly(a.id, st)} className={`px-2.5 py-1 rounded-lg text-[10px] font-medium cursor-pointer ${a.reviewStatus === st ? "bg-[var(--brand)] text-white" : "bg-white border border-[var(--line)] text-[var(--text-2)]"}`}>
                      {st === "INVESTIGATING" ? "İnceleniyor" : st === "RESOLVED" ? "Çözüldü" : "Yanlış Pozitif"}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. SHA-256 DENETİM ZİNCİRİ & FİNANS EKİBİ GAMIFICATION */}
      {tab === "DENETIM_EKIP" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><ShieldCheck className="size-4 text-[var(--ok)]" /> SHA-256 Değişiklik Kanıt Zinciri (Denetim İzi)</h3>
                <p className="text-xs text-[var(--text-muted)]">Her finansal değişiklik önceki kaydın kriptografik SHA-256 özetiyle zincirlenir (yerel hash zinciri — harici blockchain ağı değildir).</p>
              </div>
              {intel?.auditChain?.verification && (
                <span className={`px-3 py-1 rounded-full text-xs font-mono font-semibold ${intel.auditChain.verification.valid ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--bad-soft)] text-[var(--bad)]"}`}>
                  {intel.auditChain.verification.valid ? `ZİNCİR BÜTÜNLÜĞÜ %100 (${intel.auditChain.verification.checkedCount} Kayıt)` : "ZİNCİR HATASI"}
                </span>
              )}
            </div>
            <div className="space-y-2 max-h-[380px] overflow-y-auto">
              {(intel?.auditChain?.entries || []).map((e: any) => (
                <div key={e.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[var(--navy)]">#{e.seqNo} · {e.entityType} · {e.action}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">{new Date(e.createdAt).toLocaleString("tr-TR")} · {e.actorName}</span>
                  </div>
                  <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">Hash: {e.currHash} ← Prev: {e.prevHash.slice(0, 16)}...</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><Award className="size-4 text-[var(--brand)]" /> Finans Ekibi Performansı (Opsiyonel)</h3>
              <p className="text-xs text-[var(--text-muted)]">Finansal veriler üzerinde etkisi olmayan, isteğe bağlı görev ve kapanış performans görünümü.</p>
            </div>
            <div className="space-y-3">
              {(intel?.teamMetrics || []).map((tm: any, idx: number) => (
                <div key={tm.id} className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--text)]">#{idx + 1} {tm.userName}</span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-mono text-xs font-semibold">{tm.points} Puan</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Zamanında Görev: {tm.onTimeTasks} · Mutabakat: {tm.reconciliationsDone} · Kapanış Serisi: {tm.periodCloseStreak} ay · Tahsilat: {tm.collectionsCompleted}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(tm.badges || []).map((b: string) => (
                      <span key={b} className="px-2 py-0.5 rounded-full bg-white border border-[var(--line)] text-[10px] text-[var(--navy)]">{b}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
