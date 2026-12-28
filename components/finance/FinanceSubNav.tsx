"use client"

import React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Activity,
  BarChart3,
  BookOpen,
  Building2,
  CreditCard,
  FileSpreadsheet,
  Layers,
  Users,
} from "lucide-react"

const FINANCE_TABS = [
  { href: "/dashboard/finance", label: "Finans Kokpiti", icon: Activity, exact: true },
  { href: "/dashboard/finance/muhasebe", label: "Genel Muhasebe", icon: BookOpen },
  { href: "/dashboard/finance/cari-hesaplar", label: "Cari & Risk", icon: Users },
  { href: "/dashboard/finance/kasa-banka", label: "Kasa & Banka", icon: Building2 },
  { href: "/dashboard/finance/cek-senet-kredi", label: "Çek, Kredi & Döviz", icon: CreditCard },
  { href: "/dashboard/finance/faturalar", label: "Faturalar & E-Belge", icon: FileSpreadsheet },
  { href: "/dashboard/finance/butce-maliyet", label: "Bütçe, Maliyet & Varlık", icon: Layers },
  { href: "/dashboard/finance/analiz-raporlar", label: "Tahmin, AI & Raporlar", icon: BarChart3 },
]

export function FinanceSubNav({
  title,
  subtitle,
  actions,
}: {
  title?: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  const pathname = usePathname()

  return (
    <div className="space-y-4">
      {title && (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-[var(--line)]">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text)]">{title}</h1>
            {subtitle && <p className="text-xs text-[var(--text-muted)] mt-1">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}

      <nav
        aria-label="Finans Modülü Alt Menü"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin"
      >
        {FINANCE_TABS.map((tab) => {
          const Icon = tab.icon
          const active = tab.exact ? pathname === tab.href : pathname?.startsWith(tab.href)
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap transition-all border ${
                active
                  ? "bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white border-transparent shadow-xs"
                  : "bg-white/80 text-[var(--text-2)] border-[var(--line)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] hover:border-[var(--brand-line)]"
              }`}
            >
              <Icon className="size-3.5 shrink-0" />
              <span>{tab.label}</span>
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
