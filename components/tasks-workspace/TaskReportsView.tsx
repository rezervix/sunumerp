"use client"

/**
 * Performans ve İş Yükü (Workload) Raporları Ekranı
 *
 * - Tamamlanma oranı, zamanında tamamlama, geciken görevler, ortalama tamamlanma süresi
 * - Personel ve departman bazlı iş yükü (açık görev/saat vs haftalık kapasite)
 * - Otomatik üretilen görev oranı & not/görev kullanım istatistikleri
 * - Veritabanında saklanan ayarlanabilir KPI eşiği + eşik altı uyarı şeridi
 * - Tarih, kişi ve departman filtreleri + Excel (.xlsx) / PDF (.pdf) dışa aktarma
 */

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import type {
  MentionCandidateDTO,
  TaskPerformanceReportDTO,
} from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  BarChartIcon,
  DownloadIcon,
  SettingsIcon,
} from "./TaskIcons"

interface TaskReportsViewProps {
  candidates: MentionCandidateDTO[]
  canManageConfig: boolean
}

export function TaskReportsView({
  candidates,
  canManageConfig,
}: TaskReportsViewProps) {
  const [dateFrom, setDateFrom] = useState("2026-10-01")
  const [dateTo, setDateTo] = useState("2026-12-31")
  const [userId, setUserId] = useState("")
  const [department, setDepartment] = useState("")
  const [report, setReport] = useState<TaskPerformanceReportDTO | null>(null)
  const [loading, setLoading] = useState(true)

  // KPI Eşiği ve Kapasite Ayar Paneli (DB'den okunur ve kaydedilir)
  const [configOpen, setConfigOpen] = useState(false)
  const [cfgMinComp, setCfgMinComp] = useState("75")
  const [cfgMinOnTime, setCfgMinOnTime] = useState("70")
  const [cfgMaxOverdue, setCfgMaxOverdue] = useState("10")
  const [cfgWeeklyCap, setCfgWeeklyCap] = useState("40")
  const [cfgOverloadPct, setCfgOverloadPct] = useState("90")
  const [savingCfg, setSavingCfg] = useState(false)

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const loadReport = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams({ dateFrom, dateTo })
      if (userId) qs.set("userId", userId)
      if (department) qs.set("department", department)
      const res = await fetch(`/api/todos/reports?${qs.toString()}`)
      if (!res.ok) {
        toast.error("Performans raporu yüklenemedi.")
        return
      }
      const data: TaskPerformanceReportDTO = await res.json()
      setReport(data)
      setCfgMinComp(String(data.config.minCompletionRatePct))
      setCfgMinOnTime(String(data.config.minOnTimeRatePct))
      setCfgMaxOverdue(String(data.config.maxOverdueTasksCount))
      setCfgWeeklyCap(String(data.config.defaultWeeklyCapacityHours))
      setCfgOverloadPct(String(data.config.overloadThresholdPct))
    } finally {
      setLoading(false)
    }
  }, [dateFrom, dateTo, userId, department])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingCfg(true)
    try {
      const res = await fetch("/api/todos/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minCompletionRatePct: Number(cfgMinComp),
          minOnTimeRatePct: Number(cfgMinOnTime),
          maxOverdueTasksCount: Number(cfgMaxOverdue),
          defaultWeeklyCapacityHours: Number(cfgWeeklyCap),
          overloadThresholdPct: Number(cfgOverloadPct),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Eşik ayarları kaydedilemedi.")
        return
      }
      toast.success("KPI eşikleri ve kapasite ayarları veritabanına kaydedildi.")
      setConfigOpen(false)
      await loadReport()
    } finally {
      setSavingCfg(false)
    }
  }

  const departments = Array.from(
    new Set((report?.workloadByDepartment ?? []).map((d) => d.department))
  )

  const exportQs = new URLSearchParams({ dateFrom, dateTo })
  if (userId) exportQs.set("userId", userId)
  if (department) exportQs.set("department", department)

  return (
    <div className="space-y-4">
      {/* Filtre & Dışa Aktarma Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="Başlangıç tarihi"
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
          />
          <span className="text-[var(--text-muted)]">→</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="Bitiş tarihi"
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
          />
          <select
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
          >
            <option value="">Tüm Personel</option>
            {userCandidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--text)]"
          >
            <option value="">Tüm Departmanlar</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {canManageConfig && (
            <button
              type="button"
              onClick={() => setConfigOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 font-semibold text-[var(--text-2)] hover:border-[var(--brand)]"
            >
              <SettingsIcon className="h-3.5 w-3.5" /> KPI Eşikleri
            </button>
          )}
          <a
            href={`/api/todos/reports?${exportQs.toString()}&format=xlsx`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
          >
            <DownloadIcon className="h-3.5 w-3.5" /> Excel (.xlsx)
          </a>
          <a
            href={`/api/todos/reports?${exportQs.toString()}&format=pdf`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <DownloadIcon className="h-3.5 w-3.5" /> PDF (.pdf)
          </a>
        </div>
      </div>

      {/* Ayarlanabilir KPI Eşiği & Kapasite Formu (DB Kayıtlı) */}
      {configOpen && canManageConfig && (
        <form
          onSubmit={handleSaveConfig}
          className="grid grid-cols-2 gap-3 rounded-[var(--radius-card)] border border-[var(--brand-line)] bg-[var(--bg)] p-4 text-xs shadow-[var(--shadow-card)] sm:grid-cols-6"
        >
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-2)]">Min. Tamamlanma (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={cfgMinComp}
              onChange={(e) => setCfgMinComp(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-2)]">Min. Zamanında (%)</span>
            <input
              type="number"
              min={0}
              max={100}
              value={cfgMinOnTime}
              onChange={(e) => setCfgMinOnTime(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-2)]">Maks. Geciken</span>
            <input
              type="number"
              min={0}
              max={1000}
              value={cfgMaxOverdue}
              onChange={(e) => setCfgMaxOverdue(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-2)]">Haftalık Kapasite (sa)</span>
            <input
              type="number"
              min={5}
              max={80}
              value={cfgWeeklyCap}
              onChange={(e) => setCfgWeeklyCap(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-semibold text-[var(--text-2)]">Aşırı Yük Eşiği (%)</span>
            <input
              type="number"
              min={50}
              max={150}
              value={cfgOverloadPct}
              onChange={(e) => setCfgOverloadPct(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5"
            />
          </label>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={savingCfg}
              className="w-full rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)]"
            >
              {savingCfg ? "Kaydediliyor…" : "Eşikleri Kaydet"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-center text-xs text-[var(--text-muted)]">
          Performans ve iş yükü raporu hesaplanıyor…
        </div>
      ) : !report ? null : (
        <>
          {/* KPI Eşiği İhlali Uyarı Bandı */}
          {report.kpiBreaches.length > 0 && (
            <div className="rounded-[var(--radius-card)] border border-[var(--bad)] bg-[var(--bad-soft)] p-3.5 text-xs text-[var(--bad)] space-y-1">
              <div className="flex items-center gap-2 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Performans KPI Eşiği Altında ({report.kpiBreaches.length} uyarı)</span>
              </div>
              <ul className="space-y-0.5 pl-6 text-[11px]">
                {report.kpiBreaches.map((b) => (
                  <li key={b.metric}>• {b.message}</li>
                ))}
              </ul>
            </div>
          )}

          {/* 6 KPI Kartı */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Tamamlanma Oranı</div>
              <div
                className={`mt-1 text-xl font-bold ${
                  report.kpis.completionRatePct < report.config.minCompletionRatePct
                    ? "text-[var(--bad)]"
                    : "text-[var(--ok)]"
                }`}
              >
                %{report.kpis.completionRatePct}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {report.kpis.completedTasks}/{report.kpis.totalTasks} · Eşik %{report.config.minCompletionRatePct}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Zamanında Tamamlama</div>
              <div
                className={`mt-1 text-xl font-bold ${
                  report.kpis.onTimeRatePct < report.config.minOnTimeRatePct
                    ? "text-[var(--warn)]"
                    : "text-[var(--ok)]"
                }`}
              >
                %{report.kpis.onTimeRatePct}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Eşik %{report.config.minOnTimeRatePct}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Geciken Açık Görev</div>
              <div
                className={`mt-1 text-xl font-bold ${
                  report.kpis.overdueTasks > report.config.maxOverdueTasksCount
                    ? "text-[var(--bad)]"
                    : "text-[var(--text)]"
                }`}
              >
                {report.kpis.overdueTasks}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Üst sınır: {report.config.maxOverdueTasksCount}
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Ort. Tamamlanma</div>
              <div className="mt-1 text-xl font-bold text-[var(--text)]">
                {report.kpis.avgCompletionHours} sa
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">Başlangıç → Bitiş</div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Otomatik Görev Oranı</div>
              <div className="mt-1 text-xl font-bold text-[var(--brand)]">
                %{report.kpis.automatedTasksRatePct}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {report.kpis.automatedTasksCount} görev · {report.usageStats.activeAutomationRules} aktif kural
              </div>
            </div>

            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
              <div className="text-[11px] text-[var(--text-muted)]">Kaydedilen / Tahmini</div>
              <div className="mt-1 text-xl font-bold text-[var(--text)]">
                {report.kpis.totalLoggedHours}s
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                Tahmini: {report.kpis.totalEstimatedHours} saat
              </div>
            </div>
          </div>

          {/* Personel Bazlı İş Yükü (Workload) Tablosu */}
          <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChartIcon className="h-4 w-4 text-[var(--brand)]" />
                <h3 className="text-sm font-bold text-[var(--text)]">
                  Personel İş Yükü ve Kapasite Dengesi (Workload)
                </h3>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                Aşırı yük eşiği: ≥%{report.config.overloadThresholdPct} · Varsayılan kapasite:{" "}
                {report.config.defaultWeeklyCapacityHours} sa/hafta
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--line)] bg-[var(--page)] text-[11px] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Personel</th>
                    <th className="px-3 py-2">Departman</th>
                    <th className="px-3 py-2 text-right">Açık / Geciken</th>
                    <th className="px-3 py-2 text-right">Açık Saat / Kapasite</th>
                    <th className="px-3 py-2 text-right">Kaydedilen</th>
                    <th className="px-3 py-2 w-48">Doluluk</th>
                    <th className="px-3 py-2">Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {report.workloadByUser.map((u) => {
                    const barColor =
                      u.loadStatus === "overloaded"
                        ? "bg-[var(--bad)]"
                        : u.loadStatus === "idle"
                          ? "bg-[var(--text-muted)]"
                          : "bg-[var(--brand)]"
                    const badge =
                      u.loadStatus === "overloaded"
                        ? { label: "Aşırı Yüklü", cls: "bg-[var(--bad-soft)] text-[var(--bad)]" }
                        : u.loadStatus === "idle"
                          ? { label: "Düşük Yük / Boşta", cls: "bg-[var(--muted-bg)] text-[var(--text-muted)]" }
                          : { label: "Dengeli", cls: "bg-[var(--ok-soft)] text-[var(--ok)]" }

                    return (
                      <tr key={u.userId} className="hover:bg-[var(--page)]">
                        <td className="px-3 py-2.5 font-semibold text-[var(--text)]">{u.fullName}</td>
                        <td className="px-3 py-2.5 text-[var(--text-muted)]">{u.department}</td>
                        <td className="px-3 py-2.5 text-right">
                          <span className="font-semibold text-[var(--text)]">{u.openTaskCount}</span>
                          {u.overdueTaskCount > 0 && (
                            <span className="ml-1 text-[var(--bad)]">({u.overdueTaskCount} gecikmiş)</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[var(--text-2)]">
                          {u.estimatedOpenHours} sa / {u.weeklyCapacityHours} sa
                        </td>
                        <td className="px-3 py-2.5 text-right font-medium text-[var(--brand)]">
                          {u.loggedHoursInPeriod} sa
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--muted-bg)]">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.min(100, u.utilizationPct)}%` }}
                              />
                            </div>
                            <span className="w-10 text-right font-bold text-[var(--text)]">%{u.utilizationPct}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Alt 2 Sütun: Departman İş Yükü + Aylık Trend & Kullanım İstatistikleri */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Departman Bazlı İş Yükü */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-3">
              <h3 className="text-sm font-bold text-[var(--text)]">Departman Bazlı İş Yükü</h3>
              <div className="space-y-2.5">
                {report.workloadByDepartment.map((d) => (
                  <div key={d.department} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--text)]">
                        {d.department} ({d.memberCount} kişi)
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {d.openTaskCount} açık · {d.estimatedOpenHours}/{d.totalWeeklyCapacityHours} sa (%{d.utilizationPct})
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--muted-bg)]">
                      <div
                        className={`h-full rounded-full ${
                          d.utilizationPct >= report.config.overloadThresholdPct
                            ? "bg-[var(--bad)]"
                            : "bg-[var(--brand)]"
                        }`}
                        style={{ width: `${Math.min(100, d.utilizationPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Aylık Trend + Not/Görev Kullanım İstatistikleri */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-4">
              <h3 className="text-sm font-bold text-[var(--text)]">Aylık Süre & Görev Eğilimi</h3>
              <div className="grid grid-cols-3 gap-2">
                {report.monthlyTrend.map((m) => (
                  <div key={m.month} className="rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 text-xs">
                    <div className="font-bold text-[var(--text)]">{m.label}</div>
                    <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                      Açılan: <strong className="text-[var(--text)]">{m.created}</strong>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Tamamlanan: <strong className="text-[var(--ok)]">{m.completed}</strong>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Zaman: <strong className="text-[var(--brand)]">{m.loggedHours} sa</strong>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-[var(--line-soft)] pt-3">
                <div className="mb-2 text-xs font-bold text-[var(--text)]">Not & Görev Kullanım İstatistikleri</div>
                <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-3">
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Toplam Not</div>
                    <div className="font-bold text-[var(--text)]">{report.usageStats.totalNotes}</div>
                  </div>
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Kayda Bağlı Not</div>
                    <div className="font-bold text-[var(--text)]">{report.usageStats.notesWithRecord}</div>
                  </div>
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Nottan Üretilen</div>
                    <div className="font-bold text-[var(--brand)]">{report.usageStats.notesConvertedToTask}</div>
                  </div>
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Kayda Bağlı Görev</div>
                    <div className="font-bold text-[var(--text)]">{report.usageStats.tasksLinkedToRecord}</div>
                  </div>
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Kontrol Maddesi</div>
                    <div className="font-bold text-[var(--ok)]">
                      {report.usageStats.completedChecklistItems}/{report.usageStats.totalChecklistItems}
                    </div>
                  </div>
                  <div className="rounded border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2">
                    <div className="text-[var(--text-muted)]">Otomasyon Çalışması</div>
                    <div className="font-bold text-[var(--brand)]">{report.usageStats.automationRunsInPeriod}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
