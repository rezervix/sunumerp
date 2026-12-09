"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  BarChart3,
  Building2,
  Calendar,
  Clock,
  Download,
  FileSpreadsheet,
  Loader2,
  Users,
} from "lucide-react"
import type {
  CalendarCategoryDTO,
  CalendarUserSummary,
} from "@/lib/calendar/pure/types"
import type { CalendarAnalyticsDTO } from "@/lib/calendar/pure/part2Types"
import { getDotStyle } from "./CalendarIcon"

interface CalendarAnalyticsViewProps {
  branchId: string
  users: CalendarUserSummary[]
  categories: CalendarCategoryDTO[]
}

export function CalendarAnalyticsView({
  branchId,
  users,
  categories,
}: CalendarAnalyticsViewProps) {
  const [fromYmd, setFromYmd] = useState("2026-09-10")
  const [toYmd, setToYmd] = useState("2027-01-31")
  const [ownerId, setOwnerId] = useState("")
  const [department, setDepartment] = useState("")
  const [categoryId, setCategoryId] = useState("")
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<CalendarAnalyticsDTO | null>(null)

  const departments = Array.from(new Set(users.map((u) => u.department).filter((x): x is string => Boolean(x))))

  const buildQuery = useCallback(
    (extra?: Record<string, string>) => {
      const qs = new URLSearchParams({ branchId, from: fromYmd, to: toYmd })
      if (ownerId) qs.set("ownerId", ownerId)
      if (department) qs.set("department", department)
      if (categoryId) qs.set("categoryId", categoryId)
      if (extra) Object.entries(extra).forEach(([k, v]) => qs.set(k, v))
      return qs.toString()
    },
    [branchId, fromYmd, toYmd, ownerId, department, categoryId]
  )

  const loadAnalytics = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/calendar/analytics?${buildQuery()}`)
      if (res.ok) setData(await res.json())
    } finally {
      setLoading(false)
    }
  }, [buildQuery])

  useEffect(() => {
    loadAnalytics()
  }, [loadAnalytics])

  const maxWorkloadHours = Math.max(
    1,
    ...(data?.workloadByUser || []).map((w) => w.totalHours)
  )
  const maxDayCount = Math.max(1, ...(data?.busiestDays || []).map((d) => d.count))
  const maxHourCount = Math.max(1, ...(data?.busiestHours || []).map((h) => h.count))

  return (
    <div className="space-y-4">
      {/* Filtre ve Dışa Aktarma Çubuğu */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] text-xs">
        <div className="flex flex-wrap items-end gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Başlangıç</label>
            <input
              type="date"
              value={fromYmd}
              onChange={(e) => setFromYmd(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Bitiş</label>
            <input
              type="date"
              value={toYmd}
              onChange={(e) => setToYmd(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Kişi</label>
            <select
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Tümü</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Ekip / Departman</label>
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Tüm Ekipler</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">Kategori</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
            >
              <option value="">Tümü</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <a
            href={`/api/calendar/analytics?${buildQuery({ format: "xlsx" })}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--ok)]" />
            Excel (.xlsx)
          </a>
          <a
            href={`/api/calendar/analytics?${buildQuery({ format: "pdf" })}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3 py-2 font-semibold text-white hover:bg-[var(--brand-hover)]"
          >
            <Download className="h-3.5 w-3.5" />
            PDF Rapor
          </a>
        </div>
      </div>

      {loading || !data ? (
        <div className="flex items-center justify-center rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-xs text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--brand)]" />
          Takvim verileri analiz ediliyor...
        </div>
      ) : (
        <>
          {/* KPI Kartları */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Toplam Etkinlik", val: String(data.summary.totalEvents), sub: `${data.summary.autoSyncedCount} otomatik` },
              { label: "Toplam Süre", val: `${data.summary.totalHours} sa`, sub: "Seçili aralıkta" },
              { label: "Mesai Dışı", val: String(data.summary.outsideWorkingHoursCount), sub: "Çalışma saati dışı" },
              { label: "İptal / Erteleme", val: `${data.summary.cancelledCount} / ${data.summary.rescheduledCount}`, sub: "İptal & yeniden plan" },
              { label: "Davet Kabul", val: `%${data.summary.avgResponseAcceptPct}`, sub: `${data.rsvpStats.totalInvites} davet` },
              { label: "Onay Bekleyen", val: String(data.summary.pendingApprovalCount), sub: "Aktif onay talebi" },
            ].map((k) => (
              <div
                key={k.label}
                className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]"
              >
                <div className="text-[11px] font-medium text-[var(--text-muted)]">{k.label}</div>
                <div className="mt-1 text-xl font-bold text-[var(--text)]">{k.val}</div>
                <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Kişi / Ekip Toplantı Yükü */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] text-xs">
              <div className="mb-3 flex items-center gap-2 font-bold text-[var(--text)]">
                <Users className="h-4 w-4 text-[var(--brand)]" />
                Kişi / Ekip Bazlı Toplantı Yükü (Saat)
              </div>
              <div className="space-y-2.5">
                {data.workloadByUser.slice(0, 10).map((w) => (
                  <div key={w.userId} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--text)]">
                        {w.fullName}{" "}
                        {w.department && (
                          <span className="font-normal text-[var(--text-muted)]">({w.department})</span>
                        )}
                      </span>
                      <span className="text-[11px] text-[var(--text-2)]">
                        <strong>{w.totalHours} sa</strong> · {w.eventCount} etkinlik
                        {w.outsideHoursCount > 0 ? ` · ${w.outsideHoursCount} mesai dışı` : ""}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted-bg)]">
                      <div
                        className="h-full rounded-full bg-[var(--brand)]"
                        style={{ width: `${Math.min(100, (w.totalHours / maxWorkloadHours) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
                {data.workloadByUser.length === 0 && (
                  <p className="text-[var(--text-muted)]">Kayıt bulunamadı.</p>
                )}
              </div>
            </div>

            {/* Kaynak Doluluk Oranı */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] text-xs">
              <div className="mb-3 flex items-center gap-2 font-bold text-[var(--text)]">
                <Building2 className="h-4 w-4 text-[var(--brand)]" />
                Kaynak Doluluk Oranı (Oda / Araç / Ekipman)
              </div>
              <div className="space-y-2.5">
                {data.resourceUtilization.map((r) => (
                  <div key={r.resourceId} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--text)]">{r.resourceName}</span>
                      <span className="text-[11px] text-[var(--text-2)]">
                        <strong>%{r.utilizationPct}</strong> · {r.bookedHours} sa ({r.bookingCount} rezervasyon)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted-bg)]">
                      <div
                        className="h-full rounded-full bg-[var(--sky)]"
                        style={{ width: `${Math.min(100, r.utilizationPct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Kategori ve Modül Dağılımı */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] text-xs">
              <div className="mb-3 flex items-center gap-2 font-bold text-[var(--text)]">
                <BarChart3 className="h-4 w-4 text-[var(--brand)]" />
                Kategori ve İlişkili Modül Dağılımı
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">Kategoriler</div>
                  {data.categoryDistribution.map((c) => (
                    <div key={c.categoryId} className="flex items-center justify-between rounded-lg bg-[var(--page)] px-2.5 py-1.5">
                      <span className="flex items-center gap-1.5 truncate font-medium text-[var(--text)]">
                        <span className="h-2.5 w-2.5 rounded-full" style={getDotStyle(c.colorKey)} />
                        <span className="truncate">{c.categoryName}</span>
                      </span>
                      <span className="shrink-0 text-[11px] text-[var(--text-2)]">
                        {c.count} ({c.hours} sa)
                      </span>
                    </div>
                  ))}
                </div>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-muted)]">İlişkili Modüller</div>
                  {data.relatedModuleDistribution.map((m) => (
                    <div key={m.module} className="flex items-center justify-between rounded-lg bg-[var(--page)] px-2.5 py-1.5">
                      <span className="truncate font-medium text-[var(--text)]">{m.label}</span>
                      <span className="shrink-0 font-bold text-[var(--brand)]">{m.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RSVP Yanıtları + En Yoğun Günler & Saatler */}
            <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] text-xs space-y-4">
              <div>
                <div className="mb-2 flex items-center gap-2 font-bold text-[var(--text)]">
                  <Calendar className="h-4 w-4 text-[var(--brand)]" />
                  Davet Yanıt (RSVP) Dağılımı
                </div>
                <div className="grid grid-cols-4 gap-2 text-center">
                  <div className="rounded-xl bg-[var(--ok-soft)] p-2 text-[var(--ok)]">
                    <div className="text-base font-bold">{data.rsvpStats.accepted}</div>
                    <div className="text-[10px]">Kabul</div>
                  </div>
                  <div className="rounded-xl bg-[var(--warn-soft)] p-2 text-[var(--warn)]">
                    <div className="text-base font-bold">{data.rsvpStats.tentative}</div>
                    <div className="text-[10px]">Belki</div>
                  </div>
                  <div className="rounded-xl bg-[var(--bad-soft)] p-2 text-[var(--bad)]">
                    <div className="text-base font-bold">{data.rsvpStats.declined}</div>
                    <div className="text-[10px]">Red</div>
                  </div>
                  <div className="rounded-xl bg-[var(--muted-bg)] p-2 text-[var(--text-2)]">
                    <div className="text-base font-bold">{data.rsvpStats.needsAction}</div>
                    <div className="text-[10px]">Yanıt Yok</div>
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2 font-bold text-[var(--text)]">
                  <Clock className="h-4 w-4 text-[var(--brand)]" />
                  En Yoğun Günler ve Saatler
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {data.busiestDays.map((d) => (
                    <div key={d.weekday} className="flex flex-col items-center gap-1">
                      <div className="flex h-16 w-full items-end rounded bg-[var(--muted-bg)] p-0.5">
                        <div
                          className="w-full rounded bg-[var(--brand)]"
                          style={{ height: `${Math.max(8, (d.count / maxDayCount) * 100)}%` }}
                          title={`${d.label}: ${d.count} etkinlik (${d.hours} sa)`}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-[var(--text-2)]">
                        {d.label.slice(0, 3)}
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)]">{d.count}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-end gap-0.5">
                  {data.busiestHours.map((h) => (
                    <div key={h.hour} className="flex flex-1 flex-col items-center gap-0.5">
                      <div className="flex h-10 w-full items-end rounded-t bg-[var(--muted-bg)]">
                        <div
                          className="w-full rounded-t bg-[var(--sky)]"
                          style={{ height: `${Math.max(6, (h.count / maxHourCount) * 100)}%` }}
                          title={`${h.label}: ${h.count} etkinlik`}
                        />
                      </div>
                      <span className="text-[9px] text-[var(--text-muted)]">{h.hour}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
