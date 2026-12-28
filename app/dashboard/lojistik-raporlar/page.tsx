"use client"

import React, { Suspense, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts"
import {
  ArrowRight,
  BarChart3,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldAlert,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import {
  formatReportCellValue,
  formatReportDateTr,
  type LogisticsReportFilters,
  type LogisticsReportModuleDefinition,
  type LogisticsReportModuleKey,
  type LogisticsReportPayload,
} from "@/lib/logistics/reports/constantsAndHelpers"
import {
  downloadLogisticsReportExcel,
  downloadLogisticsReportPdf,
} from "@/lib/logistics/reports/exportReports"

function LojistikRaporlarContent() {
  const { currentBranch } = useAuth()
  const searchParams = useSearchParams()
  const initialModule = searchParams.get("module") as LogisticsReportModuleKey | null

  const [availableModules, setAvailableModules] = useState<LogisticsReportModuleDefinition[]>([])
  const [selectedModule, setSelectedModule] = useState<LogisticsReportModuleKey | null>(
    initialModule
  )
  const [report, setReport] = useState<LogisticsReportPayload | null>(null)
  const [filters, setFilters] = useState<LogisticsReportFilters>({})
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const fetchReport = useCallback(
    async (
      modOverride?: LogisticsReportModuleKey | null,
      filtersOverride?: LogisticsReportFilters
    ) => {
      setLoading(true)
      setErrorMessage(null)
      try {
        const params = new URLSearchParams()
        if (currentBranch?.id) params.set("branchId", currentBranch.id)
        const targetMod = modOverride !== undefined ? modOverride : selectedModule
        if (targetMod) params.set("module", targetMod)

        const activeFilters = filtersOverride ?? filters
        if (activeFilters.dateFrom) params.set("dateFrom", activeFilters.dateFrom)
        if (activeFilters.dateTo) params.set("dateTo", activeFilters.dateTo)
        if (activeFilters.warehouseId) params.set("warehouseId", activeFilters.warehouseId)
        if (activeFilters.vehicleId) params.set("vehicleId", activeFilters.vehicleId)
        if (activeFilters.supplierId) params.set("supplierId", activeFilters.supplierId)
        if (activeFilters.channelCode) params.set("channelCode", activeFilters.channelCode)

        const res = await fetch(`/api/logistics/reports?${params.toString()}`)
        const json = await res.json().catch(() => ({}))

        if (Array.isArray(json.availableModules)) {
          setAvailableModules(json.availableModules)
        }

        if (!res.ok) {
          setReport(null)
          setErrorMessage(
            json.error || "Rapor verilerine erişim yetkiniz bulunmuyor."
          )
          return
        }

        if (json.activeReport) {
          setReport(json.activeReport)
          setSelectedModule(json.activeReport.moduleKey)
        }
      } catch {
        setErrorMessage("Lojistik raporu yüklenirken bağlantı hatası oluştu.")
      } finally {
        setLoading(false)
      }
    },
    [currentBranch?.id, selectedModule, filters]
  )

  useEffect(() => {
    fetchReport(initialModule, {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBranch?.id])

  const handleModuleSwitch = (modKey: LogisticsReportModuleKey) => {
    const cleanFilters: LogisticsReportFilters = {
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    }
    setFilters(cleanFilters)
    setSelectedModule(modKey)
    fetchReport(modKey, cleanFilters)
  }

  const handleFilterChange = (patch: Partial<LogisticsReportFilters>) => {
    const next = { ...filters, ...patch }
    setFilters(next)
    fetchReport(selectedModule, next)
  }

  const handleResetFilters = () => {
    setFilters({})
    fetchReport(selectedModule, {})
  }

  const activeDef = availableModules.find((m) => m.key === selectedModule)

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Üst Başlık & Dışa Aktarma Aksiyonları */}
      <div className="bg-white border border-[var(--line)] rounded-[20px] p-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)] font-medium">
            Lojistik &amp; Tedarik Zinciri Analitiği
          </p>
          <h1 className="text-2xl font-light text-[var(--text)] tracking-tight mt-1 flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[var(--brand)]" />
            Lojistik Raporları
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Yalnızca erişim yetkiniz bulunan ve sistem bayrağı etkin modüllerin canlı veritabanı raporlarını görüntüleyin, Excel veya PDF olarak indirin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchReport()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[var(--muted-bg)] hover:bg-[var(--muted-bg)] border border-[var(--line)] text-xs text-[var(--text-2)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Yenile
          </button>

          <button
            type="button"
            disabled={!report || loading}
            onClick={() => {
              if (!report) return
              downloadLogisticsReportExcel(report)
              toast.success("Excel (.xlsx) raporu indirildi.")
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[var(--brand-soft)] hover:bg-[var(--brand-soft)] border border-[var(--brand-line)] text-xs font-medium text-[var(--brand)] transition-colors cursor-pointer disabled:opacity-40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Excel (.xlsx)
          </button>

          <button
            type="button"
            disabled={!report || loading}
            onClick={() => {
              if (!report) return
              downloadLogisticsReportPdf(report)
              toast.success("PDF raporu indirildi.")
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-medium text-[var(--brand)] transition-colors cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            PDF İndir
          </button>
        </div>
      </div>

      {/* Modül Seçici Sekmeler */}
      {availableModules.length > 0 && (
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Lojistik Rapor Modülleri"
        >
          {availableModules.map((mod) => {
            const isSelected = mod.key === (report?.moduleKey || selectedModule)
            return (
              <button
                key={mod.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleModuleSwitch(mod.key)}
                className={`px-4 py-2 rounded-full text-xs font-medium border transition-colors cursor-pointer ${isSelected ? "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]" : "bg-white text-[var(--text-muted)] hover:text-[var(--text)] border-[var(--line)]" }`}
              >
                {mod.shortTitle}
              </button>
            )
          })}

          {activeDef && (
            <Link
              href={activeDef.primaryHref}
              className="ml-auto inline-flex items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--brand)] transition-colors"
            >
              Modüle Git
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* Erişim Yetkisi Bilgilendirmesi */}
      {errorMessage && (
        <div className="bg-white border border-[var(--warn-line)] rounded-[20px] p-8 flex flex-col items-center text-center gap-3">
          <ShieldAlert className="w-8 h-8 text-[var(--warn)]" />
          <p className="text-sm font-medium text-[var(--text)]">{errorMessage}</p>
          <p className="text-xs text-[var(--text-muted)] max-w-md">
            Bu raporları görüntülemek için hesabınızda en az bir lojistik okuma yetkisi bulunduğundan emin olun.
          </p>
        </div>
      )}

      {/* Rapor İçeriği */}
      {report && (
        <div className="space-y-6">
          {/* Filtre Çubuğu */}
          <div className="bg-white border border-[var(--line)] rounded-[20px] p-4 flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--text-muted)]">Başlangıç Tarihi</label>
              <input
                type="date"
                value={filters.dateFrom || ""}
                onChange={(e) => handleFilterChange({ dateFrom: e.target.value || undefined })}
                className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] text-[var(--text-muted)]">Bitiş Tarihi</label>
              <input
                type="date"
                value={filters.dateTo || ""}
                onChange={(e) => handleFilterChange({ dateTo: e.target.value || undefined })}
                className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)]"
              />
            </div>

            {report.filterOptions.warehouses && report.filterOptions.warehouses.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Depo</label>
                <select
                  value={filters.warehouseId || ""}
                  onChange={(e) => handleFilterChange({ warehouseId: e.target.value || undefined })}
                  className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)] min-w-[180px]"
                >
                  <option value="">Tüm Depolar</option>
                  {report.filterOptions.warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {report.filterOptions.vehicles && report.filterOptions.vehicles.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Araç</label>
                <select
                  value={filters.vehicleId || ""}
                  onChange={(e) => handleFilterChange({ vehicleId: e.target.value || undefined })}
                  className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)] min-w-[180px]"
                >
                  <option value="">Tüm Araçlar</option>
                  {report.filterOptions.vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {report.filterOptions.suppliers && report.filterOptions.suppliers.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Tedarikçi</label>
                <select
                  value={filters.supplierId || ""}
                  onChange={(e) => handleFilterChange({ supplierId: e.target.value || undefined })}
                  className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)] min-w-[180px]"
                >
                  <option value="">Tüm Tedarikçiler</option>
                  {report.filterOptions.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {report.filterOptions.channels && report.filterOptions.channels.length > 0 && (
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Satış Kanalı</label>
                <select
                  value={filters.channelCode || ""}
                  onChange={(e) => handleFilterChange({ channelCode: e.target.value || undefined })}
                  className="bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 text-xs text-[var(--text)] min-w-[160px]"
                >
                  <option value="">Tüm Kanallar</option>
                  {report.filterOptions.channels.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={handleResetFilters}
              className="ml-auto h-8 px-3 rounded-xl bg-[var(--muted-bg)] hover:bg-[var(--muted-bg)] border border-[var(--line)] text-xs text-[var(--text-2)] cursor-pointer"
            >
              Filtreleri Sıfırla
            </button>
          </div>

          {/* Yönetici Özeti KPI Kartları */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {report.summaryCards.map((card, i) => (
              <div
                key={i}
                className="bg-white border border-[var(--line)] rounded-[20px] p-4 space-y-1"
              >
                <p className="text-[11px] text-[var(--text-muted)]">{card.label}</p>
                <p className="text-xl font-light text-[var(--text)] tabular-nums">{card.value}</p>
                {card.hint && <p className="text-[11px] text-[var(--text-muted)]">{card.hint}</p>}
              </div>
            ))}
          </div>

          {/* Grafik Önizlemesi (Recharts) */}
          {report.chartData.length > 0 && (
            <div className="bg-white border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-[var(--text)]">{report.chartTitle}</h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Oluşturulma: {formatReportDateTr(report.generatedAt)}
                </span>
              </div>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={report.chartData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: "#5B6B82", fontSize: 11 }}
                      axisLine={{ stroke: "#E3E8F0" }}
                    />
                    <YAxis
                      tick={{ fill: "#5B6B82", fontSize: 11 }}
                      axisLine={{ stroke: "#E3E8F0" }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E3E8F0",
                        borderRadius: "12px",
                        color: "#0B1B33",
                        fontSize: "12px",
                        boxShadow: "0 8px 24px -12px rgba(11, 27, 51, 0.14)",
                      }}
                      itemStyle={{ color: "#0B1B33" }}
                      labelStyle={{ color: "#5B6B82", fontWeight: 600 }}
                    />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="primaryValue"
                      name={report.chartData[0]?.primaryLabel || "Değer"}
                      fill="#1267E6"
                      radius={[6, 6, 0, 0]}
                    />
                    {report.chartData.some((d) => d.secondaryValue !== undefined) && (
                      <Bar
                        dataKey="secondaryValue"
                        name={report.chartData[0]?.secondaryLabel || "Karşılaştırma"}
                        fill="#38BDF8"
                        radius={[6, 6, 0, 0]}
                      />
                    )}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Veri Önizleme Tablosu */}
          <div className="bg-white border border-[var(--line)] rounded-[20px] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--line)] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-medium text-[var(--text)]">
                <FileText className="w-4 h-4 text-[var(--brand)]" />
                <span>
                  {report.title} ({report.rows.length} kayıt)
                </span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">{report.subtitle}</span>
            </div>

            {report.rows.length === 0 ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Seçili filtre kriterleriyle eşleşen kayıt bulunamadı.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[var(--muted-bg)] border-b border-[var(--line)] text-[11px] text-[var(--text-muted)]">
                      {report.columns.map((col) => (
                        <th key={col.key} className="py-3 px-4 font-medium whitespace-nowrap">
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-soft)]">
                    {report.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-[var(--muted-bg)] transition-colors">
                        {report.columns.map((col) => (
                          <td
                            key={col.key}
                            className={`py-2.5 px-4 whitespace-nowrap ${col.format && col.format !== "text" ? "font-mono tabular-nums text-[var(--text-2)]" : "text-[var(--text-2)]" }`}
                          >
                            {formatReportCellValue(row[col.key], col.format)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default function LojistikRaporlarPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 max-w-7xl mx-auto text-xs text-[var(--text-muted)]">
          Lojistik raporları yükleniyor...
        </div>
      }
    >
      <LojistikRaporlarContent />
    </Suspense>
  )
}
