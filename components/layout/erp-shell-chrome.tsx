"use client"

import type React from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { ChevronLeft, ChevronRight, Palette } from "lucide-react"
import type { Branch } from "@/lib/auth/types"
import { useAppearance } from "@/lib/appearance/context"
import { NotificationCenter } from "@/components/notification-panel"
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { LOCALE_LABELS, type SupportedLocale } from "@/lib/i18n"
import { VendorBandrol } from "@/components/vendor-bandrol"
import { SunumLogo } from "@/components/sunum-logo"
import {
  IconLogOut,
  IconMenu,
  IconSettings,
} from "@/components/ui/app-icons"
import { safeText } from "@/lib/utils/safe-display"

export interface ShellNavItemDef {
  name: string
  shortLabel: string
  href: string
  exact?: boolean
  resource?: string
  anyResources?: string[]
  excludeSupplier?: boolean
  adminOnly?: boolean
  devOnly?: boolean
  isLogout?: boolean
}

export interface ShellNavCategoryDef {
  id: string
  title: string
  icon: React.ComponentType<{ size?: number | string; className?: string }>
  items: ShellNavItemDef[]
}

export interface ErpShellChromeProps {
  pathname: string
  children: React.ReactNode
  availableCategories: ShellNavCategoryDef[]
  activeCategory: ShellNavCategoryDef | null
  isItemActive: (item: ShellNavItemDef) => boolean
  unreadCounts: Record<string, number>
  mobileOpen: boolean
  setMobileOpen: (open: boolean) => void
  prefersReducedMotion: boolean | null
  filteredUserBranches: Branch[]
  currentBranch: Branch | null
  onBranchChange: (b: Branch) => void
  locale: SupportedLocale
  setLocale: (loc: SupportedLocale) => void
  isSuperAdmin: boolean
  session: any
  userFullName: string
  userInitials: string
  onLogout: () => void
  onTamper: () => void
  dateTimeText: string
  settingsLabel: string
  logoutLabel: string
}

export function ErpShellChrome(props: ErpShellChromeProps) {
  const {
    pathname,
    children,
    availableCategories,
    activeCategory,
    isItemActive,
    unreadCounts,
    mobileOpen,
    setMobileOpen,
    prefersReducedMotion,
    filteredUserBranches,
    currentBranch,
    onBranchChange,
    locale,
    setLocale,
    isSuperAdmin,
    session,
    userFullName,
    userInitials,
    onLogout,
    onTamper,
    dateTimeText,
    settingsLabel,
    logoutLabel,
  } = props

  const { layoutMode, sidebarCollapsed, toggleSidebarCollapsed } = useAppearance()

  const isWhiteboardEditor = pathname.startsWith("/dashboard/beyaz-tahta/")

  const getCategoryUnread = (cat: ShellNavCategoryDef) =>
    cat.items.reduce(
      (sum, it) => sum + (it.resource ? unreadCounts[it.resource] || 0 : 0),
      0
    )

  // Shared Settings/Workspace Dropdown Menu Content
  const renderSystemMenuContent = (
    side: "right" | "bottom" = "right",
    align: "start" | "end" = "end"
  ) => (
    <DropdownMenuContent side={side} align={align} className="w-60">
      <DropdownMenuLabel>Sistem &amp; Çalışma Alanı</DropdownMenuLabel>

      {filteredUserBranches.length > 0 && (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            Şube: {safeText(currentBranch?.name, "Merkez")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup
              value={currentBranch?.id || ""}
              onValueChange={(val) => {
                const found = filteredUserBranches.find((b) => b.id === val)
                if (found) onBranchChange(found)
              }}
            >
              {filteredUserBranches.map((b) => (
                <DropdownMenuRadioItem key={b.id} value={b.id}>
                  {safeText(b.name, "Şube")}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      )}

      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          Dil: {LOCALE_LABELS[locale].flag} {LOCALE_LABELS[locale].label}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup
            value={locale}
            onValueChange={(val) => setLocale(val as SupportedLocale)}
          >
            {(
              Object.entries(LOCALE_LABELS) as [
                SupportedLocale,
                { label: string; flag: string },
              ][]
            ).map(([code, { label, flag }]) => (
              <DropdownMenuRadioItem key={code} value={code}>
                {flag} {label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <DropdownMenuSeparator />

      <DropdownMenuItem asChild>
        <Link href="/dashboard/settings?tab=appearance" className="flex items-center gap-2">
          <Palette className="size-4 text-[var(--brand)]" />
          Görünüm ve Arayüz
        </Link>
      </DropdownMenuItem>

      <DropdownMenuItem asChild>
        <Link href="/dashboard/settings">{settingsLabel}</Link>
      </DropdownMenuItem>

      {process.env.NODE_ENV === "development" && isSuperAdmin && (
        <DropdownMenuItem asChild>
          <Link href="/dev/tokens">Token &amp; Bileşen Önizleme</Link>
        </DropdownMenuItem>
      )}

      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" onSelect={onLogout}>
        <IconLogOut size={15} />
        {logoutLabel}
      </DropdownMenuItem>
    </DropdownMenuContent>
  )

  // Shared User Profile Dropdown
  const renderUserMenu = (triggerClassName: string, showName = true) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={userFullName}
          className={triggerClassName}
        >
          {session?.user?.avatarUrl ? (
            <img
              src={session.user.avatarUrl}
              alt={userFullName}
              className="size-8 rounded-full object-cover border border-[var(--line)] shrink-0"
            />
          ) : (
            <span className="size-8 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] flex items-center justify-center text-xs font-semibold shrink-0">
              {userInitials}
            </span>
          )}
          {showName && (
            <span className="hidden xl:inline text-xs font-medium text-[var(--text)] max-w-[130px] truncate">
              {userFullName}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="space-y-0.5">
          <div className="text-xs font-semibold text-[var(--text)] truncate">
            {userFullName}
          </div>
          <div className="text-[11px] font-normal text-[var(--text-muted)] truncate">
            {safeText(currentBranch?.name, "Merkez Şube")}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings?tab=appearance" className="flex items-center gap-2">
            <Palette className="size-4 text-[var(--brand)]" />
            Görünüm ve Arayüz
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings">Hesap &amp; Sistem Ayarları</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={onLogout}>
          <IconLogOut size={15} />
          {logoutLabel}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  // Shared Mobile Drawer (Works identically across all 5 presets)
  const mobileDrawer = (
    <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
      <SheetContent side="left" className="w-[286px] p-0 flex flex-col">
        <div className="h-16 px-4 border-b border-[var(--line)] flex items-center">
          <SheetTitle className="sr-only">Gezinme Menüsü</SheetTitle>
          <SunumLogo className="size-8" showText={true} />
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-5">
          {availableCategories.map((cat) => (
            <div key={cat.id} className="space-y-1">
              <p className="eyebrow-label px-2.5">{cat.title}</p>
              <div className="space-y-0.5">
                {cat.items.map((item) => {
                  const active = isItemActive(item)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center justify-between px-3 py-2 rounded-[10px] text-sm transition-colors ${
                        active
                          ? "bg-[var(--brand-soft)] text-[var(--brand)] font-medium"
                          : "text-[var(--text-2)] hover:bg-[var(--muted-bg)] hover:text-[var(--text)]"
                      }`}
                    >
                      <span className="truncate">{item.shortLabel}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-3 border-t border-[var(--line)] space-y-2">
          <VendorBandrol collapsed={false} onTamper={onTamper} />
        </div>
      </SheetContent>
    </Sheet>
  )

  const renderMainContent = (extraContainerClass = "") => (
    <main className="flex-1 min-w-0">
      {isWhiteboardEditor ? (
        <div
          data-preserve-surface="true"
          className="w-full h-[calc(100vh-4rem)] overflow-hidden"
        >
          {children}
        </div>
      ) : (
        <div
          className={`max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8 ${extraContainerClass}`.trim()}
        >
          {children}
        </div>
      )}
    </main>
  )

  // ════════════════════════════════════════════════════════════════════════
  // LAYOUT 2: BENTO STÜDYO (Ref: Dashboard V15 — Yan Menüsüz Yüzen Üst Pill Bar)
  // ════════════════════════════════════════════════════════════════════════
  if (layoutMode === "top-pill") {
    return (
      <div
        className="min-h-screen w-full flex flex-col text-[var(--text)]"
        style={{
          backgroundColor: "var(--page)",
          backgroundImage: "var(--ambient-page)",
          backgroundAttachment: "fixed",
        }}
      >
        {mobileDrawer}

        {/* Yüzen Üst Stüdyo Navigasyon Alanı */}
        <header className="sticky top-0 z-30 shrink-0 px-4 sm:px-6 lg:px-8 pt-3.5 pb-2.5 bg-[var(--page)]/88 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto space-y-2.5">
            {/* Üst Satır: Sol Marka Kapsülü | Orta Yüzen Modül Pill Barı | Sağ Dairesel Araçlar */}
            <div className="flex items-center justify-between gap-3">
              {/* Sol: Mobil Menü + Marka Pill */}
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="icon-sm"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden rounded-full bg-white border border-[var(--line)] shadow-xs"
                  aria-label="Menüyü aç"
                >
                  <IconMenu size={17} />
                </Button>

                <Link
                  href="/dashboard"
                  aria-label="Ana Sayfa"
                  className="inline-flex items-center gap-2 rounded-full bg-white border border-[var(--line)] pl-1.5 pr-4 py-1.5 shadow-[var(--shadow-card)] hover:border-[var(--brand-line)] transition-colors"
                >
                  <SunumLogo className="size-7" showText={false} />
                  <span className="font-bold text-sm tracking-tight text-[var(--navy)]">
                    Sunum ERP
                  </span>
                </Link>
              </div>

              {/* Orta: Yüzen Beyaz Pill Modül Navigasyonu (V15 imzası) */}
              <nav
                aria-label="Ana modüller"
                className="hidden lg:flex items-center gap-1 rounded-full bg-white border border-[var(--line)] p-1.5 shadow-[var(--shadow-card)] overflow-x-auto no-scrollbar max-w-[66%] xl:max-w-[70%]"
              >
                {availableCategories.map((cat) => {
                  const isActive = activeCategory?.id === cat.id
                  const firstHref = cat.items[0]?.href || "/dashboard"
                  const unread = getCategoryUnread(cat)

                  return (
                    <Link
                      key={cat.id}
                      href={firstHref}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all duration-150 ${
                        isActive
                          ? "bg-[var(--navy)] text-white font-semibold shadow-sm"
                          : "text-[var(--text-2)] hover:text-[var(--navy)] hover:bg-[var(--muted-bg)] font-medium"
                      }`}
                    >
                      <span>{cat.title.split(" & ")[0]}</span>
                      {unread > 0 && (
                        <span
                          className={`size-1.5 rounded-full ${
                            isActive ? "bg-[var(--sky)]" : "bg-[var(--brand)]"
                          }`}
                        />
                      )}
                    </Link>
                  )
                })}
              </nav>

              {/* Sağ: Dairesel Bildirim, Ayarlar ve Profil Kapsülleri */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="rounded-full bg-white border border-[var(--line)] p-0.5 shadow-xs">
                  <NotificationCenter />
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Sistem, Şube ve Dil Ayarları"
                      className={`size-10 rounded-full bg-white border flex items-center justify-center transition-colors shadow-xs cursor-pointer ${
                        pathname.startsWith("/dashboard/settings")
                          ? "border-[var(--brand)] text-[var(--brand)] bg-[var(--brand-soft)]"
                          : "border-[var(--line)] text-[var(--text-2)] hover:text-[var(--navy)] hover:border-[var(--brand-line)]"
                      }`}
                    >
                      <IconSettings size={17} />
                    </button>
                  </DropdownMenuTrigger>
                  {renderSystemMenuContent("bottom", "end")}
                </DropdownMenu>

                {renderUserMenu(
                  "inline-flex items-center gap-2 rounded-full bg-white border border-[var(--line)] p-1 xl:pr-3 shadow-xs hover:border-[var(--brand-line)] transition-colors cursor-pointer",
                  true
                )}
              </div>
            </div>

            {/* Alt Satır: Aktif Modülün Alt Sayfa Pill Sekmeleri + Tarih */}
            {(activeCategory?.items?.length || 0) > 0 && (
              <div className="flex items-center justify-between gap-4">
                <nav
                  aria-label="Modül bölümleri"
                  className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 min-w-0"
                >
                  {(activeCategory?.items || []).map((tab) => {
                    const active = isItemActive(tab)
                    return (
                      <Link
                        key={tab.href}
                        href={tab.href}
                        aria-current={active ? "page" : undefined}
                        className={`inline-flex items-center px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-all duration-150 ${
                          active
                            ? "bg-white text-[var(--brand)] font-semibold border border-[var(--brand-line)] shadow-xs"
                            : "text-[var(--text-muted)] hover:text-[var(--navy)] hover:bg-white/70 font-medium border border-transparent"
                        }`}
                      >
                        {tab.shortLabel}
                      </Link>
                    )
                  })}
                </nav>

                {dateTimeText && (
                  <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)] bg-white/70 border border-[var(--line)] rounded-full px-3 py-1 shrink-0 select-none">
                    {safeText(currentBranch?.name, "Merkez")} · {dateTimeText}
                  </span>
                )}
              </div>
            )}
          </div>
        </header>

        {renderMainContent("pt-3 pb-8")}

        {/* Minimal alt bandrol şeridi (lisans bütünlüğünü korur) */}
        {!isWhiteboardEditor && (
          <footer className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-5 flex justify-end">
            <div className="w-64">
              <VendorBandrol collapsed={false} onTamper={onTamper} />
            </div>
          </footer>
        )}
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════════════════
  // LAYOUT 3: KURUMSAL ÇERÇEVE (Ref: Dashboard V28 — Kurumsal Mavi Çerçeve & Geniş Yan Menü)
  // ════════════════════════════════════════════════════════════════════════
  if (layoutMode === "brand-frame") {
    return (
      <div className="erp-shell-corporate-frame min-h-screen w-full flex lg:p-2.5 text-[var(--text)]">
        {mobileDrawer}

        {/* Sol Genişletilmiş Kurumsal Mavi Yan Menü (Daraltılabilir) */}
        <aside
          aria-label="Ana modüller"
          className={`hidden lg:flex flex-col justify-between shrink-0 sticky top-2.5 h-[calc(100vh-1.25rem)] transition-[width] duration-200 ease-out relative z-30 text-white ${
            sidebarCollapsed ? "w-[74px]" : "w-[244px]"
          }`}
        >
          {/* V28 İmzası: Yan menü kenarında yuvarlak beyaz daraltma düğmesi */}
          <button
            type="button"
            onClick={toggleSidebarCollapsed}
            aria-label={sidebarCollapsed ? "Yan menüyü genişlet" : "Yan menüyü daralt"}
            className="absolute -right-3 top-5 z-40 size-6 rounded-full bg-white text-[var(--navy)] border border-[var(--line)] shadow-md flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
          >
            {sidebarCollapsed ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
          </button>

          {/* Üst Marka Başlığı */}
          <div
            className={`px-3.5 pt-3 pb-3 flex items-center ${
              sidebarCollapsed ? "justify-center" : "gap-2.5"
            }`}
          >
            <Link
              href="/dashboard"
              aria-label="Ana Sayfa"
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="size-9 rounded-[11px] bg-white/15 border border-white/25 p-1 flex items-center justify-center shrink-0">
                <SunumLogo className="size-full bg-none shadow-none" showText={false} />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0 leading-tight">
                  <div className="font-bold text-sm text-white tracking-tight truncate">
                    Sunum ERP
                  </div>
                  <div className="text-[11px] text-white/70 truncate">
                    {safeText(currentBranch?.name, "Kurumsal Çalışma Alanı")}
                  </div>
                </div>
              )}
            </Link>
          </div>

          {/* Modül Listesi (Aktif öğe: V28 imzalı net beyaz hap) */}
          <nav className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-2 space-y-1">
            {!sidebarCollapsed && (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
                Modüller
              </p>
            )}
            {availableCategories.map((cat) => {
              const Icon = cat.icon
              const isActive = activeCategory?.id === cat.id
              const firstHref = cat.items[0]?.href || "/dashboard"
              const unread = getCategoryUnread(cat)

              if (sidebarCollapsed) {
                return (
                  <Tooltip key={cat.id}>
                    <TooltipTrigger asChild>
                      <Link
                        href={firstHref}
                        aria-label={cat.title}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex size-10 mx-auto items-center justify-center rounded-[11px] transition-all duration-150 ${
                          isActive
                            ? "bg-white text-[var(--navy)] shadow-[0_4px_12px_rgba(7,37,74,0.22)]"
                            : "text-white/80 hover:text-white hover:bg-white/12"
                        }`}
                      >
                        <Icon size={18} />
                        {unread > 0 && (
                          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[var(--warn-fill)]" />
                        )}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={10}>
                      {cat.title}
                    </TooltipContent>
                  </Tooltip>
                )
              }

              return (
                <div key={cat.id} className="space-y-0.5">
                  <Link
                    href={firstHref}
                    aria-current={isActive ? "page" : undefined}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-[11px] text-xs transition-all duration-150 ${
                      isActive
                        ? "bg-white text-[var(--navy)] font-semibold shadow-[0_6px_16px_-4px_rgba(7,37,74,0.28)]"
                        : "text-white/84 hover:text-white hover:bg-white/12 font-medium"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        size={16}
                        className={isActive ? "text-[var(--brand)] shrink-0" : "text-white/80 shrink-0"}
                      />
                      <span className="truncate">{cat.title}</span>
                    </span>
                    {unread > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          isActive
                            ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                            : "bg-white/18 text-white"
                        }`}
                      >
                        {unread}
                      </span>
                    )}
                  </Link>

                  {/* Aktif kategorinin alt öğeleri (hızlı kurumsal erişim) */}
                  {isActive && cat.items.length > 1 && (
                    <div className="pl-7 pr-1.5 py-1 space-y-0.5">
                      {cat.items.map((sub) => {
                        const subActive = isItemActive(sub)
                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] text-[11.5px] transition-colors ${
                              subActive
                                ? "bg-white/18 text-white font-semibold"
                                : "text-white/70 hover:text-white hover:bg-white/10"
                            }`}
                          >
                            <span
                              className={`size-1.5 rounded-full shrink-0 ${
                                subActive ? "bg-white" : "bg-white/35"
                              }`}
                            />
                            <span className="truncate">{sub.shortLabel}</span>
                          </Link>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </nav>

          {/* Alt Bölüm: Sistem Ayarları + Profil + Lisans Bandrolü */}
          <div className="px-2.5 pb-2 pt-2 border-t border-white/15 space-y-2 shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className={`w-full flex items-center rounded-[10px] text-xs font-medium text-white/85 hover:text-white hover:bg-white/12 transition-colors cursor-pointer ${
                    sidebarCollapsed
                      ? "justify-center size-10 mx-auto"
                      : "gap-2.5 px-3 py-2"
                  }`}
                >
                  <IconSettings size={16} />
                  {!sidebarCollapsed && <span className="truncate">Ayarlar, Şube &amp; Dil</span>}
                </button>
              </DropdownMenuTrigger>
              {renderSystemMenuContent("right", "end")}
            </DropdownMenu>

            <div className="w-full">
              <VendorBandrol collapsed={sidebarCollapsed} onTamper={onTamper} />
            </div>
          </div>
        </aside>

        {/* Sağ Yuvarlatılmış Beyaz İç Çalışma Tuvali (V28 imzası) */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen lg:min-h-[calc(100vh-1.25rem)] bg-[var(--page)] lg:rounded-[22px] lg:shadow-[0_20px_50px_-14px_rgba(7,37,74,0.45)] overflow-x-clip">
          <header className="sticky top-0 z-20 h-14 shrink-0 bg-white border-b border-[var(--line)] px-4 sm:px-6 flex items-center justify-between gap-4 lg:rounded-t-[22px]">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden shrink-0"
                aria-label="Menüyü aç"
              >
                <IconMenu size={18} />
              </Button>

              {activeCategory && (
                <span className="hidden xl:inline-flex items-center px-2.5 py-1 rounded-[8px] bg-[var(--muted-bg)] text-[11px] font-semibold text-[var(--navy)] shrink-0">
                  {activeCategory.title}
                </span>
              )}

              <nav
                aria-label="Modül bölümleri"
                className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0"
              >
                {(activeCategory?.items || []).map((tab) => {
                  const active = isItemActive(tab)
                  return (
                    <Link
                      key={tab.href}
                      href={tab.href}
                      aria-current={active ? "page" : undefined}
                      className={`px-3 py-1.5 rounded-[8px] text-xs whitespace-nowrap transition-colors ${
                        active
                          ? "bg-[var(--brand-soft)] text-[var(--brand)] font-semibold border border-[var(--brand-line)]"
                          : "text-[var(--text-2)] hover:text-[var(--navy)] hover:bg-[var(--muted-bg)] font-medium border border-transparent"
                      }`}
                    >
                      {tab.shortLabel}
                    </Link>
                  )
                })}
              </nav>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {dateTimeText && (
                <span className="hidden md:inline-block text-xs text-[var(--text-muted)] select-none">
                  {dateTimeText}
                </span>
              )}
              <NotificationCenter />
              {renderUserMenu(
                "inline-flex items-center gap-2 rounded-[10px] p-1 pr-2 hover:bg-[var(--muted-bg)] transition-colors cursor-pointer",
                true
              )}
            </div>
          </header>

          {renderMainContent("py-5 space-y-6")}
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════════════════
  // LAYOUT 4: BUZLU CAM KONSOL (Ref: Glassy Dashboard V30 — Birleşik Cam Pencere)
  // ════════════════════════════════════════════════════════════════════════
  if (layoutMode === "frosted-window") {
    return (
      <div
        className="min-h-screen w-full flex lg:p-3.5 text-[var(--text)]"
        style={{
          backgroundColor: "var(--page)",
          backgroundImage: "var(--ambient-page)",
          backgroundAttachment: "fixed",
        }}
      >
        {mobileDrawer}

        {/* Tek Parça Yüzen Buzlu Cam Konsol Penceresi (V30 imzası) */}
        <div className="erp-shell-frosted-window flex-1 flex min-w-0 min-h-screen lg:min-h-[calc(100vh-1.75rem)] lg:rounded-[26px] overflow-x-clip">
          {/* Bütünleşik Sol Buzlu İkon Rayı */}
          <aside
            aria-label="Ana modüller"
            className="hidden lg:flex flex-col items-center justify-between w-[70px] shrink-0 sticky top-0 h-[calc(100vh-1.75rem)] border-r border-white/10 bg-white/[0.03] py-4 z-30"
          >
            <Link
              href="/dashboard"
              aria-label="Ana Sayfa"
              className="flex items-center justify-center rounded-xl"
            >
              <SunumLogo className="size-9" showText={false} />
            </Link>

            <nav className="flex-1 flex flex-col items-center gap-1.5 py-4 overflow-y-auto no-scrollbar w-full px-2">
              {availableCategories.map((cat) => {
                const Icon = cat.icon
                const isActive = activeCategory?.id === cat.id
                const firstHref = cat.items[0]?.href || "/dashboard"
                const unread = getCategoryUnread(cat)

                return (
                  <Tooltip key={cat.id}>
                    <TooltipTrigger asChild>
                      <Link
                        href={firstHref}
                        aria-label={cat.title}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex size-10 items-center justify-center rounded-[13px] transition-all duration-150 ${
                          isActive
                            ? "bg-white/18 text-white border border-white/26 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]"
                            : "text-white/62 hover:text-white hover:bg-white/10 border border-transparent"
                        }`}
                      >
                        <Icon size={18} />
                        {unread > 0 && (
                          <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-[var(--brand)] ring-2 ring-[#16243A]" />
                        )}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={12}>
                      {cat.title}
                    </TooltipContent>
                  </Tooltip>
                )
              })}
            </nav>

            <div className="flex flex-col items-center gap-2 w-full px-2 shrink-0">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Sistem, Şube ve Dil Ayarları"
                        className={`flex size-10 items-center justify-center rounded-[13px] transition-colors cursor-pointer ${
                          pathname.startsWith("/dashboard/settings")
                            ? "bg-white/18 text-white border border-white/25"
                            : "text-white/65 hover:text-white hover:bg-white/10"
                        }`}
                      >
                        <IconSettings size={18} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={12}>
                    Ayarlar &amp; Şube
                  </TooltipContent>
                </Tooltip>
                {renderSystemMenuContent("right", "end")}
              </DropdownMenu>

              <div className="w-full">
                <VendorBandrol collapsed={true} onTamper={onTamper} />
              </div>
            </div>
          </aside>

          {/* Sağ Bütünleşik Cam İçerik Sütunu */}
          <div className="flex-1 flex flex-col min-w-0">
            <header className="sticky top-0 z-20 h-16 shrink-0 border-b border-white/10 bg-[#15243A]/72 backdrop-blur-xl px-4 sm:px-6 lg:px-7 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0 h-full flex-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMobileOpen(true)}
                  className="lg:hidden shrink-0 text-white"
                  aria-label="Menüyü aç"
                >
                  <IconMenu size={18} />
                </Button>

                {/* V30 İmzası: Minimal beyaz/parlak alt çizgili yatay sekmeler */}
                <nav
                  aria-label="Modül bölümleri"
                  className="flex items-center gap-2 sm:gap-4 h-full overflow-x-auto no-scrollbar min-w-0"
                >
                  {(activeCategory?.items || []).map((tab) => {
                    const active = isItemActive(tab)
                    return (
                      <Link
                        key={tab.href}
                        href={tab.href}
                        aria-current={active ? "page" : undefined}
                        className={`relative h-full inline-flex items-center px-1.5 text-sm whitespace-nowrap transition-colors duration-150 ${
                          active
                            ? "text-white font-semibold"
                            : "text-white/60 hover:text-white/90 font-medium"
                        }`}
                      >
                        <span>{tab.shortLabel}</span>
                        {active &&
                          (prefersReducedMotion ? (
                            <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.65)]" />
                          ) : (
                            <motion.span
                              layoutId="frosted-header-underline"
                              transition={{ duration: 0.2, ease: "easeOut" }}
                              className="absolute bottom-2.5 left-1/2 -translate-x-1/2 w-6 h-[2.5px] rounded-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.65)]"
                            />
                          ))}
                      </Link>
                    )
                  })}
                </nav>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {dateTimeText && (
                  <span className="hidden md:inline-block text-xs text-white/60 select-none">
                    {dateTimeText}
                  </span>
                )}
                <div className="rounded-full bg-white/[0.08] border border-white/14 p-0.5">
                  <NotificationCenter />
                </div>
                {renderUserMenu(
                  "inline-flex items-center gap-2 rounded-full bg-white/[0.08] border border-white/15 p-0.5 pr-2.5 hover:bg-white/[0.14] transition-colors cursor-pointer",
                  true
                )}
              </div>
            </header>

            {renderMainContent("py-6 space-y-7")}
          </div>
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════════════════
  // LAYOUT 5: MEKÂNSAL CAM (Ref: Glassy Dashboard V57 — Yüzen Dock & Üst Cam Kapsüller)
  // ════════════════════════════════════════════════════════════════════════
  if (layoutMode === "spatial-dock") {
    return (
      <div
        className="min-h-screen w-full flex text-[var(--text)] relative"
        style={{
          backgroundColor: "var(--page)",
          backgroundImage: "var(--ambient-page)",
          backgroundAttachment: "fixed",
        }}
      >
        {mobileDrawer}

        {/* Sol Bağımsız Yüzen Dikey Cam Kapsül Dock (V57 imzası — beyaz aktif küre!) */}
        <aside
          aria-label="Ana modüller"
          className="hidden lg:flex flex-col items-center justify-center w-[84px] shrink-0 sticky top-0 h-screen py-4 pl-3.5 pr-1 z-30"
        >
          <div className="erp-shell-spatial-dock flex flex-col items-center justify-between gap-2 rounded-full py-2.5 px-2 max-h-[calc(100vh-2.5rem)] w-[58px]">
            <Link
              href="/dashboard"
              aria-label="Ana Sayfa"
              className="flex items-center justify-center rounded-full shrink-0"
            >
              <SunumLogo className="size-9 rounded-full" showText={false} />
            </Link>

            <nav className="flex-1 flex flex-col items-center gap-1.5 py-2 overflow-y-auto no-scrollbar w-full">
              {availableCategories.map((cat) => {
                const Icon = cat.icon
                const isActive = activeCategory?.id === cat.id
                const firstHref = cat.items[0]?.href || "/dashboard"
                const unread = getCategoryUnread(cat)

                return (
                  <Tooltip key={cat.id}>
                    <TooltipTrigger asChild>
                      <Link
                        href={firstHref}
                        aria-label={cat.title}
                        aria-current={isActive ? "page" : undefined}
                        className={`relative flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-200 ${
                          isActive
                            ? "bg-white text-[#07254A] shadow-[0_0_22px_rgba(255,255,255,0.45)] scale-105"
                            : "text-white/75 hover:text-white hover:bg-white/14"
                        }`}
                      >
                        <Icon size={18} />
                        {unread > 0 && (
                          <span className="absolute top-1 right-1 size-2 rounded-full bg-[var(--brand)] ring-2 ring-[#0B172C]" />
                        )}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent side="right" sideOffset={14}>
                      {cat.title}
                    </TooltipContent>
                  </Tooltip>
                )
              })}
            </nav>

            <div className="flex flex-col items-center gap-1.5 pt-1.5 border-t border-white/14 w-full shrink-0">
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label="Sistem, Şube ve Dil Ayarları"
                        className={`flex size-10 items-center justify-center rounded-full transition-all cursor-pointer ${
                          pathname.startsWith("/dashboard/settings")
                            ? "bg-white text-[#07254A] shadow-[0_0_16px_rgba(255,255,255,0.35)]"
                            : "text-white/75 hover:text-white hover:bg-white/14"
                        }`}
                      >
                        <IconSettings size={17} />
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={14}>
                    Ayarlar &amp; Şube
                  </TooltipContent>
                </Tooltip>
                {renderSystemMenuContent("right", "end")}
              </DropdownMenu>

              <div className="w-full">
                <VendorBandrol collapsed={true} onTamper={onTamper} />
              </div>
            </div>
          </div>
        </aside>

        {/* Sağ Açık Mekânsal Alan: Bağımsız Yüzen Üst Cam Kapsüller + Yüzen İçerik */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          <header className="sticky top-0 z-20 shrink-0 px-4 sm:px-6 lg:px-8 pt-3.5 pb-2 flex items-center justify-between gap-3">
            {/* Sol: Mobil Tetikleyici + Aktif Kategori Kapsülü */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Menüyü aç"
                className="lg:hidden erp-shell-spatial-pill size-10 rounded-full flex items-center justify-center text-white cursor-pointer"
              >
                <IconMenu size={18} />
              </button>

              {activeCategory && (
                <span className="hidden md:inline-flex erp-shell-spatial-pill h-10 px-4 rounded-full items-center gap-2 text-xs font-semibold text-white/95 shrink-0">
                  <activeCategory.icon size={14} className="text-[var(--sky)]" />
                  <span>{activeCategory.title}</span>
                </span>
              )}
            </div>

            {/* Orta: V57 İmzası — Birbirinden Ayrı Yüzen Cam Sekme Kapsülleri */}
            <nav
              aria-label="Modül bölümleri"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5 min-w-0"
            >
              {(activeCategory?.items || []).map((tab) => {
                const active = isItemActive(tab)
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={`h-10 px-4 rounded-full inline-flex items-center text-xs whitespace-nowrap transition-all duration-150 ${
                      active
                        ? "erp-shell-spatial-pill erp-shell-spatial-pill-active font-semibold"
                        : "erp-shell-spatial-pill text-white/78 hover:text-white hover:border-white/32 font-medium"
                    }`}
                  >
                    {tab.shortLabel}
                  </Link>
                )
              })}
            </nav>

            {/* Sağ: Bağımsız Dairesel Cam Küreler */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="erp-shell-spatial-pill rounded-full p-0.5">
                <NotificationCenter />
              </div>

              {renderUserMenu(
                "erp-shell-spatial-pill inline-flex items-center gap-2 rounded-full p-1 xl:pr-3 hover:border-white/35 transition-colors cursor-pointer",
                true
              )}
            </div>
          </header>

          {renderMainContent("pt-4 pb-8 space-y-7")}
        </div>
      </div>
    )
  }

  // ════════════════════════════════════════════════════════════════════════
  // LAYOUT 1: BERRAK CAM (VARSAYILAN SUNUM ERP — %100 KORUNMUŞ ÖZGÜN KABUK)
  // ════════════════════════════════════════════════════════════════════════
  return (
    <div
      className="min-h-screen w-full flex text-[var(--text)]"
      style={{
        backgroundColor: "var(--page)",
        backgroundImage: "var(--ambient-page)",
        backgroundAttachment: "fixed",
      }}
    >
      {/* Dar Sol İkon Rayı */}
      <aside
        aria-label="Ana modüller"
        className="hidden lg:flex flex-col items-center justify-between w-16 shrink-0 sticky top-0 h-screen bg-[var(--muted-bg)] backdrop-blur-xl border-r border-[var(--line)] py-3 z-30"
      >
        <Link
          href="/dashboard"
          aria-label="Ana Sayfa"
          className="flex items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--brand)]"
        >
          <SunumLogo className="size-9" showText={false} />
        </Link>

        <nav className="flex-1 flex flex-col items-center gap-1.5 py-4 overflow-y-auto no-scrollbar w-full px-2">
          {availableCategories.map((cat) => {
            const Icon = cat.icon
            const isActive = activeCategory?.id === cat.id
            const firstHref = cat.items[0]?.href || "/dashboard"
            const unread = getCategoryUnread(cat)

            return (
              <Tooltip key={cat.id}>
                <TooltipTrigger asChild>
                  <Link
                    href={firstHref}
                    aria-label={cat.title}
                    aria-current={isActive ? "page" : undefined}
                    className={`relative flex size-10 items-center justify-center rounded-[12px] transition-colors duration-150 ${
                      isActive
                        ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--muted-bg)]/80"
                    }`}
                  >
                    <Icon size={19} />
                    {unread > 0 && (
                      <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-[var(--brand)]" />
                    )}
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="right" sideOffset={10}>
                  {cat.title}
                </TooltipContent>
              </Tooltip>
            )
          })}
        </nav>

        <div className="flex flex-col items-center gap-2 w-full px-2 shrink-0">
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger asChild>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label="Sistem, Şube ve Dil Ayarları"
                    className={`flex size-10 items-center justify-center rounded-[12px] transition-colors cursor-pointer ${
                      pathname.startsWith("/dashboard/settings")
                        ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--muted-bg)]/80"
                    }`}
                  >
                    <IconSettings size={18} />
                  </button>
                </DropdownMenuTrigger>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={10}>
                Ayarlar &amp; Şube
              </TooltipContent>
            </Tooltip>
            {renderSystemMenuContent("right", "end")}
          </DropdownMenu>

          <div className="w-full">
            <VendorBandrol collapsed={true} onTamper={onTamper} />
          </div>
        </div>
      </aside>

      {mobileDrawer}

      {/* Sağ Ana Sütun */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        <header className="sticky top-0 z-20 h-16 shrink-0 bg-white/80 backdrop-blur-xl border-b border-[var(--line)] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0 h-full flex-1">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="lg:hidden shrink-0"
                  aria-label="Menüyü aç"
                >
                  <IconMenu size={18} />
                </Button>
              </SheetTrigger>
            </Sheet>

            <nav
              aria-label="Modül bölümleri"
              className="flex items-center gap-1 sm:gap-2 h-full overflow-x-auto no-scrollbar min-w-0"
            >
              {(activeCategory?.items || []).map((tab) => {
                const active = isItemActive(tab)
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    aria-current={active ? "page" : undefined}
                    className={`relative h-full inline-flex items-center px-2.5 sm:px-3 text-sm whitespace-nowrap transition-colors duration-150 ${
                      active
                        ? "text-[var(--brand)] font-semibold"
                        : "text-[var(--text-2)] hover:text-[var(--text)] font-medium"
                    }`}
                  >
                    <span>{tab.shortLabel}</span>
                    {active &&
                      (prefersReducedMotion ? (
                        <span className="absolute bottom-0 inset-x-2 h-[2px] rounded-full bg-[var(--brand)]" />
                      ) : (
                        <motion.span
                          layoutId="shell-header-underline"
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="absolute bottom-0 inset-x-2 h-[2px] rounded-full bg-[var(--brand)]"
                        />
                      ))}
                  </Link>
                )
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3.5 shrink-0">
            {dateTimeText && (
              <span className="hidden md:inline-block text-xs text-[var(--text-muted)] font-normal select-none">
                {dateTimeText}
              </span>
            )}

            <NotificationCenter />

            {renderUserMenu(
              "inline-flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-[var(--muted-bg)]/80 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--brand)]",
              true
            )}
          </div>
        </header>

        {renderMainContent()}
      </div>
    </div>
  )
}
