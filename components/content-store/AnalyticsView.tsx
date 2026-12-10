"use client"

import React, { useState, useEffect } from "react"
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Legend
} from "recharts"
import { Loader2, TrendingUp, BarChart2, FileText, Download, Eye, Award, Sparkles } from "lucide-react"
import { toast } from "sonner"
import { AnimatedNumber } from "@/components/ui/motion-primitives"

interface AnalyticsData {
  topViewed: any[]
  topDownloaded: any[]
  nicheDistribution: any[]
  statusRates: any[]
  trendData: any[]
}

const GLOW_COLORS = ["#1267E6", "#38BDF8", "#FBBF24", "#F43F5E", "#A78BFA", "#2DD4BF"]

export function AnalyticsView() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<AnalyticsData | null>(null)

  useEffect(() => {
    const fetchAnalytics = async () => {
      try {
        const res = await fetch("/api/content-store/analytics")
        if (!res.ok) throw new Error("Analiz verileri alınamadı")
        const stats = await res.json()
        setData(stats)
      } catch (err: any) {
        toast.error(err.message || "Analiz yüklenirken hata oluştu")
      } finally {
        setLoading(false)
      }
    }
    fetchAnalytics()
  }, [])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-32 gap-3 text-[var(--text-muted)]">
        <Loader2 className="animate-spin text-[var(--brand)] size-8" />
        <span className="text-xs font-mono">Analitik metrikleri hesaplanıyor...</span>
      </div>
    )
  }

  if (!data) return null

  const totalUploads = (data.trendData || []).reduce((acc, curr) => acc + (curr.uploads || 0), 0)
  const totalApprovals = (data.trendData || []).reduce((acc, curr) => acc + (curr.approvals || 0), 0)
  const totalViews = (data.topViewed || []).reduce((acc, curr) => acc + (curr.viewCount || 0), 0)
  const totalDownloads = (data.topDownloaded || []).reduce((acc, curr) => acc + (curr.downloadCount || 0), 0)

  return (
    <div className="space-y-6">
      {/* ── KUTUSUZ ÜST KPI ŞERİDİ ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 py-3 border-b border-[var(--line)]">
        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <TrendingUp className="size-3.5 text-[var(--text-muted)]" />
            <span>Toplam Yükleme Hacmi</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={totalUploads} />
            </span>
            <span className="text-[11px] font-mono text-[var(--brand)] bg-sky-500/10 px-2 py-0.5 rounded-full border border-sky-500/20">
              Son 30 Gün
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <Award className="size-3.5 text-[var(--text-muted)]" />
            <span>Onaylanan İçerik</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={totalApprovals} />
            </span>
            <span className="text-[11px] font-mono text-[var(--brand)] bg-[var(--brand)]/10 px-2 py-0.5 rounded-full border border-[var(--brand-line)]">
              Aktif Yayın
            </span>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-[11px] uppercase tracking-wider">
            <Eye className="size-3.5 text-[var(--text-muted)]" />
            <span>İzlenme & İndirme Hacmi</span>
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-3xl font-light text-[var(--text)]">
              <AnimatedNumber value={totalViews} />
            </span>
            <span className="text-xs text-[var(--text-muted)] font-mono">/</span>
            <span className="text-xl font-light text-[var(--brand)]">
              <AnimatedNumber value={totalDownloads} /> indirme
            </span>
          </div>
        </div>
      </div>

      {/* ── GRAFİKLER BENTO ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Spline Grafiği */}
        <div className="bg-white/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-6 shadow-2xl space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="text-[var(--brand)] size-4" />
              <h4 className="text-sm font-medium text-[var(--text)]">30 Günlük Yükleme & Onay Eğilimi</h4>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono">
              <span className="flex items-center gap-1 text-[var(--brand)]">
                <span className="size-1.5 rounded-full bg-sky-400" /> Yüklenen
              </span>
              <span className="flex items-center gap-1 text-[var(--brand)]">
                <span className="size-1.5 rounded-full bg-[var(--brand)]" /> Onaylanan
              </span>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="uploadsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.25}/>
                    <stop offset="95%" stopColor="#38BDF8" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="approvalsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1267E6" stopOpacity={0.35}/>
                    <stop offset="95%" stopColor="#1267E6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" vertical={false} />
                <XAxis dataKey="date" stroke="#5B6B82" tick={{ fill: "#5B6B82", fontSize: 10 }} />
                <YAxis stroke="#5B6B82" tick={{ fill: "#5B6B82", fontSize: 10 }} allowDecimals={false} />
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
                />
                <Area type="monotone" dataKey="uploads" stroke="#38BDF8" strokeWidth={2} fill="url(#uploadsGrad)" />
                <Area type="monotone" dataKey="approvals" stroke="#1267E6" strokeWidth={2.5} fill="url(#approvalsGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Niş Dağılım Grafiği */}
        <div className="bg-white/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-6 shadow-2xl space-y-4">
          <div className="flex items-center gap-2 border-b border-[var(--line)] pb-3">
            <BarChart2 className="text-[var(--brand)] size-4" />
            <h4 className="text-sm font-medium text-[var(--text)]">Niş ve Kategori Dağılımı</h4>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.nicheDistribution} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E8F0" vertical={false} />
                <XAxis dataKey="name" stroke="#5B6B82" tick={{ fill: "#5B6B82", fontSize: 10 }} />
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
                />
                <Bar dataKey="count" fill="#1267E6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  )
}
