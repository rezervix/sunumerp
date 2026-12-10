"use client"

import React, { useState, useEffect } from "react"
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line, AreaChart, Area, Legend
} from "recharts"
import { TrendingUp, Download, Eye, Package, Loader2, CheckCircle2, Clock, XCircle, Sparkles } from "lucide-react"
import { AnimatedNumber } from "@/components/ui/motion-primitives"

const STATUS_COLORS: Record<string, string> = {
  approved: "#1267E6",
  pending_approval: "#FBBF24",
  rejected: "#F43F5E",
  draft: "#71717A",
}

const CHART_COLORS = ["#1267E6", "#38BDF8", "#FBBF24", "#F43F5E", "#A78BFA", "#2DD4BF"]

interface AnalyticsData {
  topViewed: { id: string; originalName: string; viewCount: number; downloadCount: number; type: string; niche: { name: string } }[]
  nicheStats: { nicheName: string; count: number }[]
  dailyUploads: { date: string; uploads: number; approved: number }[]
  statusStats: { status: string; count: number }[]
  totals: { totalContent: number; totalViews: number; totalDownloads: number }
}

export function ContentAnalyticsPanel() {
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch("/api/content-store/analytics")
      .then(r => r.json())
      .then(d => { setData(d); setLoading(false) })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [])

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 size={28} className="animate-spin text-[var(--brand)]" />
    </div>
  )

  if (error) return (
    <div className="flex items-center justify-center py-20 text-[var(--bad)] text-xs font-mono">{error}</div>
  )

  if (!data) return null

  return (
    <div className="space-y-6 py-2">
      {/* Kutusuz Üst KPI Şeridi */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 py-3 border-b border-[var(--line)]">
        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <Package size={13} className="text-[var(--text-muted)]" />
            <span>Toplam İçerik</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={data.totals.totalContent} />
            </span>
            <span className="text-[11px] font-mono text-[var(--text-muted)] bg-[var(--muted-bg)] px-2 py-0.5 rounded-full border border-[var(--line)]">
              Varlık
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <Eye size={13} className="text-[var(--text-muted)]" />
            <span>Toplam Görüntülenme</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={data.totals.totalViews} />
            </span>
            <span className="text-[11px] font-mono text-[var(--brand)] bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/20">
              Görüntüleme
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <Download size={13} className="text-[var(--text-muted)]" />
            <span>Toplam İndirme</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={data.totals.totalDownloads} />
            </span>
            <span className="text-[11px] font-mono text-[var(--brand)] bg-[var(--brand)]/10 px-2 py-0.5 rounded-full border border-[var(--brand-line)]">
              İndirildi
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Günlük Yükleme */}
        {data.dailyUploads.length > 0 && (
          <div className="bg-white/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-6 shadow-2xl">
            <h3 className="font-medium text-[var(--text)] text-sm mb-4 flex items-center gap-2">
              <TrendingUp size={16} className="text-[var(--brand)]" />
              Son 30 Gün Yükleme & Onay Eğilimi
            </h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.dailyUploads}>
                  <defs>
                    <linearGradient id="uploadsDaily" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.25}/>
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="approvedDaily" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1267E6" stopOpacity={0.35}/>
                      <stop offset="95%" stopColor="#1267E6" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" vertical={false} />
                  <XAxis dataKey="date" stroke="#5B6B82" tick={{ fill: "#5B6B82", fontSize: 10 }} tickFormatter={v => v.slice(5)} />
                  <YAxis stroke="#5B6B82" tick={{ fill: "#5B6B82", fontSize: 10 }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E3E8F0",
                      borderRadius: "12px",
                      color: "#0B1B33",
                      boxShadow: "0 8px 24px -12px rgba(11, 27, 51, 0.14)",
                    }}
                    itemStyle={{ color: "#0B1B33" }}
                    labelStyle={{ color: "#5B6B82", fontWeight: 600 }}
                    formatter={(val: any, name: string) => [val, name === "uploads" ? "Toplam Yükleme" : "Onaylanan"]}
                    labelFormatter={v => `Tarih: ${v}`}
                  />
                  <Area type="monotone" dataKey="uploads" stroke="#38BDF8" strokeWidth={2} fill="url(#uploadsDaily)" />
                  <Area type="monotone" dataKey="approved" stroke="#1267E6" strokeWidth={2.5} fill="url(#approvedDaily)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Niş Dağılımı */}
        {data.nicheStats.length > 0 && (
          <div className="bg-white/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-6 shadow-2xl">
            <h3 className="font-medium text-[var(--text)] text-sm mb-4 flex items-center gap-2">
              <Package size={16} className="text-[var(--brand)]" />
              Niş Bazlı Dağılım
            </h3>
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.nicheStats} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="count" nameKey="nicheName">
                    {data.nicheStats.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} stroke="#FFFFFF" />)}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#FFFFFF",
                      borderColor: "#E3E8F0",
                      borderRadius: "12px",
                      color: "#0B1B33",
                      boxShadow: "0 8px 24px -12px rgba(11, 27, 51, 0.14)",
                    }}
                    itemStyle={{ color: "#0B1B33" }}
                    labelStyle={{ color: "#5B6B82", fontWeight: 600 }}
                    formatter={(val: any, name: string) => [`${val} içerik`, name]}
                  />
                  <Legend verticalAlign="bottom" height={28} iconSize={8} iconType="circle" wrapperStyle={{ fontSize: 10, color: "#5B6B82" }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
