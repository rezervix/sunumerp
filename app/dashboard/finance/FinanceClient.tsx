"use client"

import React, { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { motion, AnimatePresence } from "framer-motion"
import { useAuth } from "@/lib/auth/context"
import { toast } from "sonner"
import { FilePicker } from "@/components/shared/file-picker"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  TrendingUp,
  TrendingDown,
  Scale,
  CreditCard,
  Clock,
  Plus,
  Receipt,
  CheckCircle2,
  XCircle,
  Trash2,
  X,
  FileText,
  Building2,
  ShieldCheck,
  AlertTriangle,
  CalendarDays,
  RefreshCw,
  ArrowUpRight,
  Wallet,
  BarChart3,
} from "lucide-react"
import {
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from "recharts"
import { AnimatedNumber } from "@/components/ui/motion-primitives"

interface FinanceRecord {
  id: string
  branchId: string
  type: "INCOME" | "EXPENSE" | "DEBT" | "EXPECTED_PAYMENT"
  amount: number
  category: string
  description: string
  receiptUrl?: string
  date: string
  status: "pending" | "approved" | "rejected"
  approvedBy?: string | null
}

const EXPENSE_CATEGORIES = [
  "Kira", "Faturalar (Elektrik, Su, vs.)", "Personel & Maaş",
  "Ofis İhtiyaçları", "Mutfak & İkram", "Pazarlama & Reklam",
  "Vergi & Harç", "Bakım Onarım", "Lojistik & Kargo",
  "Abonelikler", "Eğlence & Etkinlik", "Sağlık", "Lüks",
  "Seyahat & Konaklama", "Araç & Yakıt", "Sigorta",
  "Danışmanlık", "Donanım & Yazılım", "Diğer"
]
const INCOME_CATEGORIES = ["Hizmet Satışı", "Proje Geliri", "Danışmanlık", "Diğer"]
const OTHER_CATEGORIES = ["Genel Borç", "Kredi", "Beklenen Tahsilat", "Beklenen Gider", "Diğer"]

const CHART_PALETTE = ["#1267E6", "#1579F9", "#2A93F3", "#07254A", "#33445E", "#5B6B82", "#16A34A", "#F5A524", "#E5484D", "#94A3B8"]

export default function FinanceClient() {
  const { currentBranch, isSuperAdmin } = useAuth()
  const [records, setRecords] = useState<FinanceRecord[]>([])
  const [dashboard, setDashboard] = useState<any>(null)
  const [companies, setCompanies] = useState<any[]>([])
  const [selectedCompanyId, setSelectedCompanyId] = useState<string>("")
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [syncingCal, setSyncingCal] = useState(false)
  const [dateFilter, setDateFilter] = useState<"THIS_MONTH" | "LAST_6_MONTHS" | "FULL_YEAR">("FULL_YEAR")
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState("ALL")

  const [formData, setFormData] = useState({
    type: "INCOME" as FinanceRecord["type"],
    amount: 0,
    category: INCOME_CATEGORIES[0],
    description: "",
    receiptUrl: "",
    date: new Date().toISOString().split("T")[0],
  })

  useEffect(() => {
    if (formData.type === "INCOME") setFormData((prev) => ({ ...prev, category: INCOME_CATEGORIES[0] }))
    else if (formData.type === "EXPENSE") setFormData((prev) => ({ ...prev, category: EXPENSE_CATEGORIES[0] }))
    else setFormData((prev) => ({ ...prev, category: OTHER_CATEGORIES[0] }))
  }, [formData.type])

  const loadAll = useCallback(async () => {
    const branchId = currentBranch?.id || "local-debug-branch"
    const today = new Date()
    let startDate = ""
    if (dateFilter === "THIS_MONTH") {
      startDate = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split("T")[0]
    } else if (dateFilter === "LAST_6_MONTHS") {
      startDate = new Date(today.getFullYear(), today.getMonth() - 6, 1).toISOString().split("T")[0]
    } else if (dateFilter === "FULL_YEAR") {
      startDate = new Date(today.getFullYear(), 0, 1).toISOString().split("T")[0]
    }

    try {
      const [recRes, dashRes] = await Promise.all([
        fetch(`/api/finance?branchId=${branchId}${startDate ? `&startDate=${startDate}` : ""}`),
        fetch(`/api/finance/dashboard${selectedCompanyId ? `?companyId=${selectedCompanyId}` : ""}`),
      ])
      if (recRes.ok) {
        const data = await recRes.json()
        setRecords(Array.isArray(data) ? data : [])
      }
      if (dashRes.ok) {
        const data = await dashRes.json()
        setDashboard(data.dashboard)
        setCompanies(data.companies || [])
        if (!selectedCompanyId && data.activeCompanyId) setSelectedCompanyId(data.activeCompanyId)
      }
    } catch {
      toast.error("Finans verileri yüklenirken hata oluştu.")
    }
  }, [currentBranch, dateFilter, selectedCompanyId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const handleCreate = async () => {
    if (!formData.description || formData.amount <= 0) {
      toast.error("Açıklama ve sıfırdan büyük tutar zorunludur.")
      return
    }
    setLoading(true)
    try {
      const res = await fetch("/api/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId: currentBranch?.id || "local-debug-branch",
          ...formData,
        }),
      })
      if (res.ok) {
        await loadAll()
        setIsDialogOpen(false)
        setFormData({
          type: "INCOME",
          amount: 0,
          category: INCOME_CATEGORIES[0],
          description: "",
          receiptUrl: "",
          date: new Date().toISOString().split("T")[0],
        })
        toast.success("Finansal kayıt veritabanına kaydedildi.")
      } else {
        const eData = await res.json()
        toast.error(eData.error || "Kayıt eklenemedi.")
      }
    } catch {
      toast.error("Ağ hatası oluştu.")
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Bu kaydı silmek istediğinize emin misiniz?")) return
    try {
      const res = await fetch(`/api/finance?id=${id}`, { method: "DELETE" })
      if (res.ok) {
        await loadAll()
        toast.success("Kayıt silindi.")
      } else {
        toast.error("Kayıt silinemedi.")
      }
    } catch {
      toast.error("Ağ hatası oluştu.")
    }
  }

  const handleStatusChange = async (id: string, status: "approved" | "rejected") => {
    setLoading(true)
    try {
      const res = await fetch("/api/finance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      })
      if (res.ok) {
        await loadAll()
        toast.success(`Kayıt ${status === "approved" ? "onaylandı" : "reddedildi"}.`)
      } else {
        const eData = await res.json()
        toast.error(eData.error || "İşlem başarısız.")
      }
    } catch {
      toast.error("Ağ hatası oluştu.")
    } finally {
      setLoading(false)
    }
  }

  const handleApprovalDecision = async (requestId: string, decision: "APPROVE" | "REJECT") => {
    try {
      const res = await fetch("/api/finance/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "DECIDE_APPROVAL",
          requestId,
          decision,
          allowSelfApproveForDemoAdmin: true,
        }),
      })
      const data = await res.json()
      if (res.ok) {
        toast.success(decision === "APPROVE" ? "Onay adımı tamamlandı." : "Onay talebi reddedildi.")
        await loadAll()
      } else {
        toast.error(data.error || "Onay işlemi başarısız.")
      }
    } catch {
      toast.error("Bağlantı hatası.")
    }
  }

  const handleSyncCalendar = async () => {
    setSyncingCal(true)
    try {
      const res = await fetch("/api/finance/dashboard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SYNC_CALENDAR_MATURITIES", companyId: selectedCompanyId }),
      })
      const data = await res.json()
      if (res.ok) {
        toast.success(`${data.syncedCount} finansal vade Takvim modülüne eşitlendi.`)
      } else {
        toast.error(data.error || "Takvim eşitleme başarısız.")
      }
    } catch {
      toast.error("Bağlantı hatası.")
    } finally {
      setSyncingCal(false)
    }
  }

  const filteredRecords = records.filter((r) => {
    if (typeFilter !== "ALL" && r.type !== typeFilter) return false
    if (
      searchTerm &&
      !r.description?.toLowerCase().includes(searchTerm.toLowerCase()) &&
      !r.category?.toLowerCase().includes(searchTerm.toLowerCase())
    ) {
      return false
    }
    return true
  })

  const expenseDataMap = records
    .filter((r) => r.type === "EXPENSE")
    .reduce((acc, curr) => {
      acc[curr.category] = (acc[curr.category] || 0) + curr.amount
      return acc
    }, {} as Record<string, number>)
  const expenseChartData = Object.entries(expenseDataMap).map(([name, value]) => ({ name, value }))

  const monthlyDataMap = records.reduce((acc, curr) => {
    const d = new Date(curr.date)
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
    const monthName = d.toLocaleString("tr-TR", { month: "short", year: "numeric" })
    if (!acc[monthKey]) acc[monthKey] = { name: monthName, Income: 0, Expense: 0, dateObj: d }
    if (curr.type === "INCOME") acc[monthKey].Income += curr.amount
    if (curr.type === "EXPENSE") acc[monthKey].Expense += curr.amount
    return acc
  }, {} as Record<string, any>)
  const monthlyChartData = Object.values(monthlyDataMap).sort(
    (a: any, b: any) => a.dateObj.getTime() - b.dateObj.getTime()
  )

  const k = dashboard?.kpis
  const forecastBuckets = dashboard?.forecast?.buckets || []

  const getTypeLabel = (type: string) =>
    type === "INCOME" ? "Gelir" : type === "EXPENSE" ? "Gider" : type === "DEBT" ? "Borç" : "Beklenen"

  const getTypeStyles = (type: string) =>
    type === "INCOME"
      ? "bg-[var(--ok-soft)] text-[var(--ok)] border border-[var(--ok)]/20"
      : type === "EXPENSE"
        ? "bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad)]/20"
        : type === "DEBT"
          ? "bg-[var(--muted-bg)] text-[var(--text-muted)] border border-[var(--line)]"
          : "bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]"

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Kurumsal Finans & CFO Kokpiti"
        subtitle={`${currentBranch ? currentBranch.name : "Tüm Şubeler"} · Bütünleşik Genel Muhasebe, Hazine, Cari Risk, Maliyet ve Akıllı Öngörü Merkezi`}
        actions={
          <>
            {companies.length > 0 && (
              <select
                value={selectedCompanyId}
                onChange={(e) => setSelectedCompanyId(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] text-[var(--text)]"
              >
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as any)}
              className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] text-[var(--text)]"
            >
              <option value="THIS_MONTH">Bu Ay</option>
              <option value="LAST_6_MONTHS">Son 6 Ay</option>
              <option value="FULL_YEAR">Tüm Yıl</option>
            </select>
            <button
              onClick={handleSyncCalendar}
              disabled={syncingCal}
              className="px-3 py-2 text-xs font-medium rounded-xl bg-white border border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <CalendarDays className="size-3.5" />
              {syncingCal ? "Eşitleniyor..." : "Vadeleri Takvime Eşitle"}
            </button>
            <button
              onClick={() => setIsDialogOpen(true)}
              className="bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Plus className="size-4" />
              Hızlı İşlem Ekle
            </button>
          </>
        }
      />

      {/* ── 16 TEMEL FİNANSAL KPI KARTLARI ── */}
      <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-4 gap-3.5">
        {[
          { label: "Toplam Gelir", value: k?.totalRevenue ?? 0, prefix: "₺", badge: "Gelir", tone: "ok", icon: TrendingUp },
          { label: "Toplam Gider", value: k?.totalExpense ?? 0, prefix: "₺", badge: "Maliyet+Gider", tone: "bad", icon: TrendingDown },
          { label: "Brüt Kâr", value: k?.grossProfit ?? 0, prefix: "₺", badge: "Brüt", tone: "brand", icon: Scale },
          { label: "Net Kâr", value: k?.netProfit ?? 0, prefix: "₺", badge: "Dönem Neti", tone: (k?.netProfit ?? 0) >= 0 ? "ok" : "bad", icon: BarChart3 },
          { label: "Kasa Bakiyesi", value: k?.cashBalance ?? 0, prefix: "₺", badge: "Anlık Kasa", tone: "brand", icon: Wallet },
          { label: "Banka & POS Bakiyesi", value: k?.bankBalance ?? 0, prefix: "₺", badge: "Likit Banka", tone: "brand", icon: Building2 },
          { label: "Toplam Alacak (AR)", value: k?.totalReceivable ?? 0, prefix: "₺", badge: `DSO ${k?.dsoDays ?? 0}g`, tone: "ok", icon: ArrowUpRight },
          { label: "Toplam Borç (AP)", value: k?.totalPayable ?? 0, prefix: "₺", badge: `DPO ${k?.dpoDays ?? 0}g`, tone: "muted", icon: CreditCard },
          { label: "Vadesi Geçmiş Alacak", value: k?.overdueReceivable ?? 0, prefix: "₺", badge: "Tahsilat Riski", tone: (k?.overdueReceivable ?? 0) > 0 ? "bad" : "ok", icon: AlertTriangle },
          { label: "Vadesi Geçmiş Borç", value: k?.overduePayable ?? 0, prefix: "₺", badge: "Acil Ödeme", tone: (k?.overduePayable ?? 0) > 0 ? "warn" : "ok", icon: Clock },
          { label: "Beklenen Tahsilat (6A)", value: k?.expectedCollection ?? 0, prefix: "₺", badge: "Projeksiyon", tone: "ok", icon: TrendingUp },
          { label: "Beklenen Ödeme (6A)", value: k?.expectedPayment ?? 0, prefix: "₺", badge: "Yükümlülük", tone: "warn", icon: TrendingDown },
          { label: "Net Nakit Pozisyonu", value: k?.netCashPosition ?? 0, prefix: "₺", badge: "Kasa+Banka-KK", tone: "brand", icon: Building2 },
          { label: "Nakit Açığı Riski", value: k?.cashDeficitAmount ?? 0, prefix: "₺", badge: k?.cashDeficitRisk || "DÜŞÜK", tone: k?.cashDeficitRisk === "YÜKSEK" ? "bad" : "ok", icon: ShieldCheck },
          { label: "Tahsilat Performansı", value: k?.collectionPerformancePct ?? 100, suffix: "%", badge: "Zamanında", tone: (k?.collectionPerformancePct ?? 100) >= 80 ? "ok" : "warn", icon: CheckCircle2 },
          { label: "Bütçe Kullanım Oranı", value: k?.budgetUtilizationPct ?? 0, suffix: "%", badge: "Bütçe Takip", tone: (k?.budgetUtilizationPct ?? 0) > 95 ? "bad" : (k?.budgetUtilizationPct ?? 0) > 80 ? "warn" : "brand", icon: Scale },
        ].map((item, idx) => {
          const Icon = item.icon
          const toneStyle =
            item.tone === "ok"
              ? "bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/20"
              : item.tone === "bad"
                ? "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/20"
                : item.tone === "warn"
                  ? "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/20"
                  : item.tone === "brand"
                    ? "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]"
                    : "bg-[var(--muted-bg)] text-[var(--text-muted)] border-[var(--line)]"
          return (
            <div
              key={idx}
              className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[18px] p-4 shadow-xs flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] uppercase tracking-wider font-medium text-[var(--text-muted)] flex items-center gap-1.5">
                  <Icon className="size-3.5 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border shrink-0 ${toneStyle}`}>
                  {item.badge}
                </span>
              </div>
              <div className="text-xl font-semibold tracking-tight text-[var(--text)] tabular-nums font-mono">
                <AnimatedNumber value={Number(item.value || 0)} prefix={item.prefix || ""} suffix={item.suffix || ""} />
              </div>
            </div>
          )
        })}
      </div>

      {/* ── MOBİL FİNANS ASİSTANI: BEKLEYEN ONAYLAR, ANOMALİ UYARILARI & YAKLAŞAN VADELER ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Onay Bekleyen İşlemler */}
        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">Onay Bekleyen Finans İşlemleri</h3>
              <p className="text-[11px] text-[var(--text-muted)]">Çok aşamalı onay ve mobil hızlı inceleme</p>
            </div>
            <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/20">
              {(dashboard?.pendingApprovals || []).length}
            </span>
          </div>
          <div className="space-y-2.5 max-h-[260px] overflow-y-auto pr-1">
            {(dashboard?.pendingApprovals || []).map((ap: any) => (
              <div key={ap.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">{ap.entityRefNo} · {ap.entityType}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{ap.reason || "Finansal onay talebi"}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                      Talep: {ap.requestedByName} · Adım {ap.currentStep}/{ap.requiredSteps}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-semibold text-[var(--navy)] whitespace-nowrap">
                    ₺{Number(ap.amount || 0).toLocaleString("tr-TR")}
                  </span>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={() => handleApprovalDecision(ap.id, "REJECT")}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-[var(--bad)]/30 bg-[var(--bad-soft)] text-[var(--bad)] hover:opacity-85 cursor-pointer"
                  >
                    Reddet
                  </button>
                  <button
                    onClick={() => handleApprovalDecision(ap.id, "APPROVE")}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)] cursor-pointer"
                  >
                    Onayla
                  </button>
                </div>
              </div>
            ))}
            {(dashboard?.pendingApprovals || []).length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Bekleyen finans onayı bulunmuyor.</p>
            )}
          </div>
        </div>

        {/* Proaktif Anomali Uyarıları & Hash Kanıt Durumu */}
        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">Proaktif Finansal Uyarılar</h3>
              <p className="text-[11px] text-[var(--text-muted)]">Kurallı & AI anomali tespiti (otomatik işlem yapmaz)</p>
            </div>
            <Link
              href="/dashboard/finance/analiz-raporlar"
              className="text-[11px] font-medium text-[var(--brand)] hover:underline"
            >
              Tümü →
            </Link>
          </div>
          <div className="space-y-2.5 max-h-[210px] overflow-y-auto pr-1">
            {(dashboard?.openAnomalies || []).map((al: any) => (
              <div key={al.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text)] truncate">{al.title}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full shrink-0 ${
                      al.severity === "CRITICAL"
                        ? "bg-[var(--bad-soft)] text-[var(--bad)]"
                        : "bg-[var(--warn-soft)] text-[var(--warn)]"
                    }`}
                  >
                    {al.severity}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-1 line-clamp-2">{al.reason}</p>
              </div>
            ))}
            {(dashboard?.openAnomalies || []).length === 0 && (
              <p className="text-xs text-[var(--text-muted)] py-6 text-center">Açık anomali uyarısı yok.</p>
            )}
          </div>
          {dashboard?.auditIntegrity && (
            <div className="mt-auto pt-2 border-t border-[var(--line)] flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-[var(--text-muted)]">
                <ShieldCheck className="size-3.5 text-[var(--ok)]" />
                SHA-256 Değişiklik Kanıt Zinciri
              </span>
              <span className="font-mono font-medium text-[var(--ok)]">
                {dashboard.auditIntegrity.valid ? `DOĞRULANDI (${dashboard.auditIntegrity.checkedCount})` : "UYARI"}
              </span>
            </div>
          )}
        </div>

        {/* Yaklaşan Vadeler (Çek / Kredi / Tahsilat) */}
        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)]">Yaklaşan Çek & Kredi Vadeleri</h3>
              <p className="text-[11px] text-[var(--text-muted)]">Takvim ile çift yönlü bağlı ödeme ve tahsilatlar</p>
            </div>
            <Link
              href="/dashboard/finance/cek-senet-kredi"
              className="text-[11px] font-medium text-[var(--brand)] hover:underline"
            >
              Yönet →
            </Link>
          </div>
          <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
            {(dashboard?.upcomingChecks || []).map((c: any) => (
              <div key={c.id} className="p-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text)] truncate">{c.instrumentNo} · {c.currentAccountTitle}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Vade: {new Date(c.dueDate).toLocaleDateString("tr-TR")} ({c.daysToDue} gün)</div>
                </div>
                <span className="text-xs font-mono font-semibold text-[var(--brand)] shrink-0">
                  ₺{Number(c.baseAmount || c.amount).toLocaleString("tr-TR")}
                </span>
              </div>
            ))}
            {(dashboard?.nextLoanPayments || []).slice(0, 4).map((lp: any) => (
              <div key={lp.id} className="p-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--text)] truncate">{lp.loanNo} #{lp.installmentNo} · {lp.lender}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Vade: {new Date(lp.dueDate).toLocaleDateString("tr-TR")}</div>
                </div>
                <span className="text-xs font-mono font-semibold text-[var(--text-2)] shrink-0">
                  ₺{Number(lp.totalAmount || 0).toLocaleString("tr-TR")}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── GRAFİKLER BENTO (6 AYLIK NAKİT PROJEKSİYONU + GELİR/GİDER TRENDİ + HARCAMA DAĞILIMI) ── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[var(--text)]">6 Aylık Akıllı Nakit Projeksiyonu</h3>
            <p className="text-xs text-[var(--text-muted)]">Açık fatura, çek, kredi ve planlı nakit dengesi</p>
          </div>
          <div className="h-[240px]">
            {forecastBuckets.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={forecastBuckets} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "#5B6B82", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#5B6B82", fontSize: 10 }} tickFormatter={(v) => `₺${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: any) => [`₺${Number(v).toLocaleString("tr-TR")}`, ""]} />
                  <Bar dataKey="totalInflow" name="Giriş" fill="#1267E6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="totalOutflow" name="Çıkış" fill="#E5484D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">Projeksiyon verisi yükleniyor...</div>
            )}
          </div>
        </div>

        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[var(--text)]">Aylık Gelir & Gider Trendi</h3>
            <p className="text-xs text-[var(--text-muted)]">Gerçekleşen şube finans hareketleri</p>
          </div>
          <div className="h-[240px]">
            {monthlyChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyChartData} margin={{ top: 5, right: 5, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: "#5B6B82", fontSize: 10 }} />
                  <YAxis tick={{ fill: "#5B6B82", fontSize: 10 }} tickFormatter={(v) => `₺${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: any) => [`₺${Number(v).toLocaleString("tr-TR")}`, ""]} />
                  <Area type="monotone" dataKey="Income" name="Gelir" stroke="#1267E6" fill="#EEF5FF" strokeWidth={2} />
                  <Area type="monotone" dataKey="Expense" name="Gider" stroke="#E5484D" fill="#FDECEC" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">Trend verisi bulunamadı.</div>
            )}
          </div>
        </div>

        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[var(--text)]">Kategori Bazlı Harcama Dağılımı</h3>
            <p className="text-xs text-[var(--text-muted)]">Maliyet ağırlık merkezleri</p>
          </div>
          <div className="h-[240px]">
            {expenseChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={expenseChartData} cx="50%" cy="50%" innerRadius={50} outerRadius={78} paddingAngle={2} dataKey="value">
                    {expenseChartData.map((_e, idx) => (
                      <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: any) => [`₺${Number(v).toLocaleString("tr-TR")}`, "Tutar"]} />
                  <Legend wrapperStyle={{ fontSize: 10 }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-[var(--text-muted)]">Harcama verisi bulunamadı.</div>
            )}
          </div>
        </div>
      </div>

      {/* ── FİNANSAL İŞLEM GEÇMİŞİ TABLOSU (MEVCUT ŞUBE FİNANS KAYITLARI) ── */}
      <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden flex flex-col">
        <div className="p-5 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="size-4 text-[var(--brand)]" />
            <h3 className="font-semibold text-[var(--text)] text-sm">Şube Finansal İşlem Defteri</h3>
            <span className="text-xs text-[var(--text-muted)] font-mono">({filteredRecords.length} kayıt)</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Açıklama veya kategori ara..."
              className="px-3 py-1.5 text-xs rounded-xl bg-white border border-[var(--line)] text-[var(--text)] w-52"
            />
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl bg-white border border-[var(--line)] text-[var(--text)]"
            >
              <option value="ALL">Tüm Türler</option>
              <option value="INCOME">Gelir</option>
              <option value="EXPENSE">Gider</option>
              <option value="DEBT">Borç</option>
              <option value="EXPECTED_PAYMENT">Beklenen</option>
            </select>
            <button
              onClick={loadAll}
              className="p-1.5 rounded-xl border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--brand)] cursor-pointer"
              title="Yenile"
            >
              <RefreshCw className="size-3.5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[var(--page)] text-[var(--text-muted)] font-medium border-b border-[var(--line)] text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3">Tarih</th>
                <th className="px-5 py-3">Açıklama</th>
                <th className="px-5 py-3">Kategori</th>
                <th className="px-5 py-3">Tür</th>
                <th className="px-5 py-3">Durum</th>
                <th className="px-5 py-3 text-right">Tutar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {filteredRecords.slice(0, 40).map((record) => (
                <tr key={record.id} className="hover:bg-[var(--muted-bg)]/50 transition-colors group">
                  <td className="px-5 py-3 font-mono text-xs text-[var(--text-muted)]">
                    {new Date(record.date).toLocaleDateString("tr-TR")}
                  </td>
                  <td className="px-5 py-3 text-xs text-[var(--text)]">
                    <div className="flex items-center gap-2">
                      <span className="truncate max-w-md">{record.description}</span>
                      {record.receiptUrl && (
                        <a href={record.receiptUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--brand)]" title="Makbuz">
                          <Receipt className="size-3.5" />
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] border border-[var(--line)] text-[11px] text-[var(--text-2)]">
                      {record.category}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-medium ${getTypeStyles(record.type)}`}>
                      {getTypeLabel(record.type)}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {record.status === "pending" && (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--warn-soft)] text-[var(--warn)]">Bekliyor</span>
                    )}
                    {record.status === "approved" && (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--ok-soft)] text-[var(--ok)]">Onaylandı</span>
                    )}
                    {record.status === "rejected" && (
                      <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bad-soft)] text-[var(--bad)]">Reddedildi</span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs">
                    <div className="flex items-center justify-end gap-2">
                      <span className={`font-semibold tabular-nums ${record.type === "INCOME" ? "text-[var(--ok)]" : record.type === "EXPENSE" ? "text-[var(--bad)]" : "text-[var(--brand)]"}`}>
                        {record.type === "INCOME" || record.type === "EXPECTED_PAYMENT" ? "+" : "-"}₺{Number(record.amount || 0).toLocaleString("tr-TR")}
                      </span>
                      {isSuperAdmin && record.status === "pending" && (
                        <div className="flex items-center gap-1">
                          <button onClick={() => handleStatusChange(record.id, "approved")} disabled={loading} className="p-1 text-[var(--ok)] hover:bg-[var(--ok-soft)] rounded-lg cursor-pointer" title="Onayla">
                            <CheckCircle2 className="size-4" />
                          </button>
                          <button onClick={() => handleStatusChange(record.id, "rejected")} disabled={loading} className="p-1 text-[var(--bad)] hover:bg-[var(--bad-soft)] rounded-lg cursor-pointer" title="Reddet">
                            <XCircle className="size-4" />
                          </button>
                        </div>
                      )}
                      <button onClick={() => handleDelete(record.id)} className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] rounded-lg cursor-pointer" title="Sil">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredRecords.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-xs text-[var(--text-muted)]">
                    Kriterlere uyan finansal işlem bulunamadı.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── YENİ HIZLI İŞLEM MODALI ── */}
      <AnimatePresence>
        {isDialogOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0B1B33]/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            >
              <div className="px-6 py-4 border-b border-[var(--line)] bg-[var(--page)] flex items-center justify-between">
                <h3 className="text-base font-medium text-[var(--navy)]">Yeni Finansal İşlem Ekle</h3>
                <button onClick={() => setIsDialogOpen(false)} className="p-1.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] rounded-lg cursor-pointer">
                  <X className="size-4" />
                </button>
              </div>
              <div className="p-6 overflow-y-auto space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--text-muted)]">Tarih *</label>
                    <input type="date" value={formData.date} onChange={(e) => setFormData({ ...formData, date: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-[var(--text-muted)]">Tür *</label>
                    <select value={formData.type} onChange={(e) => setFormData({ ...formData, type: e.target.value as any })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                      <option value="INCOME">Gelir</option>
                      <option value="EXPENSE">Gider</option>
                      <option value="DEBT">Borç</option>
                      <option value="EXPECTED_PAYMENT">Beklenen Tahsilat/Ödeme</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-muted)]">Kategori *</label>
                  <select value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                    {formData.type === "INCOME" && INCOME_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    {formData.type === "EXPENSE" && EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    {(formData.type === "DEBT" || formData.type === "EXPECTED_PAYMENT") && OTHER_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-muted)]">Açıklama *</label>
                  <input type="text" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Örn: Ofis internet faturası" className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-[var(--text-muted)]">Tutar (₺) *</label>
                  <input type="number" min="0" step="0.01" value={formData.amount || ""} onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono" />
                </div>
                <FilePicker label="Fiş / Makbuz Yükle" maxFiles={1} onFilesSelected={(urls) => setFormData((p) => ({ ...p, receiptUrl: urls[0] || "" }))} />
              </div>
              <div className="px-6 py-4 border-t border-[var(--line)] bg-[var(--page)] flex justify-end gap-2">
                <button onClick={() => setIsDialogOpen(false)} className="px-4 py-2 text-xs rounded-full border border-[var(--line)] text-[var(--text-2)] cursor-pointer">İptal</button>
                <button onClick={handleCreate} disabled={loading || !formData.description || formData.amount <= 0} className="px-5 py-2 text-xs font-medium text-white bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] rounded-full disabled:opacity-50 cursor-pointer">
                  {loading ? "Kaydediliyor..." : "Kaydet"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
