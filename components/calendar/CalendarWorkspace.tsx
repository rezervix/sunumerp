"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  Globe,
  Loader2,
  Plus,
  Settings,
  Sliders,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import { MeetingNoteModal } from "@/components/notes-tasks/MeetingNoteModal"
import type {
  CalendarCategoryDTO,
  CalendarEventOccurrence,
  CalendarFeedTokenDTO,
  CalendarHolidayDTO,
  CalendarLeaveBlockDTO,
  CalendarResourceDTO,
  CalendarSavedFilterDTO,
  CalendarSavedFilterPayload,
  CalendarUserSummary,
  CalendarViewMode,
  CalendarWorkingHoursDTO,
  RecurrenceEditScope,
} from "@/lib/calendar/pure/types"
import type { CalendarExternalCapabilities } from "@/lib/calendar/providers/adapters"
import {
  CALENDAR_SHORTCUT_DEFAULT,
  DEFAULT_WEEKLY_SCHEDULE,
  TURKISH_MONTHS,
} from "@/lib/calendar/pure/palette"
import {
  addDaysToYmd,
  formatLongDateTr,
  formatYmd,
  getCityLabelForTimezone,
  getIsoWeekNumber,
  getYmdInTimezone,
  parseYmd,
  startOfWeekYmd,
  zonedLocalToUtc,
} from "@/lib/calendar/pure/timezone"
import {
  CalendarSidebar,
  EMPTY_CALENDAR_FILTERS,
  type CalendarFilterState,
} from "./CalendarSidebar"
import {
  CalendarViews,
  type DragMovePayload,
  type QuickCreateDraft,
} from "./CalendarViews"
import { CalendarEventFormModal } from "./CalendarEventFormModal"
import {
  CalendarEventDetailModal,
  RecurrenceScopePromptModal,
} from "./CalendarEventDetailModal"
import { CalendarIcsModal } from "./CalendarIcsModal"
import { CalendarPrefsModal } from "./CalendarPrefsModal"
import { CalendarAdminSettingsSection } from "./CalendarAdminSettingsSection"

const VIEW_STORAGE_KEY = "sunum_calendar_view_pref_v1"

const VIEW_TABS: Array<{ id: CalendarViewMode; label: string }> = [
  { id: "day", label: "Gün" },
  { id: "week", label: "Hafta" },
  { id: "month", label: "Ay" },
  { id: "agenda", label: "Gündem" },
  { id: "resource", label: "Kaynak / Kişi" },
]

export function CalendarWorkspace() {
  const { currentBranch, isSuperAdmin, session } = useAuth()
  const branchId = currentBranch?.id || "local-debug-branch"

  const [viewMode, setViewMode] = useState<CalendarViewMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY) as CalendarViewMode | null
      if (saved && VIEW_TABS.some((v) => v.id === saved)) return saved
      if (window.innerWidth < 768) return "day"
    }
    return "week"
  })

  const [workingHours, setWorkingHours] = useState<CalendarWorkingHoursDTO>({
    id: "init",
    branchId,
    scopeType: "default",
    userId: null,
    department: null,
    timezone: "Europe/Istanbul",
    weekStartDay: 1,
    schedule: DEFAULT_WEEKLY_SCHEDULE,
    defaultView: "week",
    shortcutKey: CALENDAR_SHORTCUT_DEFAULT,
  })
  const userTimezone = workingHours.timezone || "Europe/Istanbul"
  const weekStartDay: 0 | 1 = workingHours.weekStartDay === 0 ? 0 : 1
  const shortcutKey = (workingHours.shortcutKey || CALENDAR_SHORTCUT_DEFAULT).toLowerCase()

  const todayYmd = useMemo(() => getYmdInTimezone(new Date(), userTimezone), [userTimezone])
  const [cursorYmd, setCursorYmd] = useState<string>(() => getYmdInTimezone(new Date(), "Europe/Istanbul"))

  // Bootstrap verileri
  const [actorId, setActorId] = useState<string>(session?.user?.id || "user-admin")
  const [actorIsAdmin, setActorIsAdmin] = useState<boolean>(Boolean(isSuperAdmin))
  const [categories, setCategories] = useState<CalendarCategoryDTO[]>([])
  const [resources, setResources] = useState<CalendarResourceDTO[]>([])
  const [holidays, setHolidays] = useState<CalendarHolidayDTO[]>([])
  const [leaveBlocks, setLeaveBlocks] = useState<CalendarLeaveBlockDTO[]>([])
  const [savedFilters, setSavedFilters] = useState<CalendarSavedFilterDTO[]>([])
  const [feedTokens, setFeedTokens] = useState<CalendarFeedTokenDTO[]>([])
  const [users, setUsers] = useState<CalendarUserSummary[]>([])
  const [externalCapabilities, setExternalCapabilities] = useState<CalendarExternalCapabilities>({
    calendarSync: [],
    videoProviders: [],
    sms: { id: "sms_gateway", displayName: "SMS", configured: false },
  })

  // Etkinlikler ve filtreler
  const [events, setEvents] = useState<CalendarEventOccurrence[]>([])
  const [loadingEvents, setLoadingEvents] = useState(false)
  const [filters, setFilters] = useState<CalendarFilterState>(EMPTY_CALENDAR_FILTERS)
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false)

  // Modallar
  const [formState, setFormState] = useState<{
    open: boolean
    mode: "quick" | "full"
    editingEvent?: CalendarEventOccurrence | null
    draft?: QuickCreateDraft | null
  }>({ open: false, mode: "full" })
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventOccurrence | null>(null)
  const [meetingNoteEvent, setMeetingNoteEvent] = useState<CalendarEventOccurrence | null>(null)
  const [icsModalOpen, setIcsModalOpen] = useState(false)
  const [prefsModal, setPrefsModal] = useState<{ open: boolean; tab: "prefs" | "categories" }>({
    open: false,
    tab: "prefs",
  })
  const [adminDrawerOpen, setAdminDrawerOpen] = useState(false)
  const [pendingRecurringMove, setPendingRecurringMove] = useState<DragMovePayload | null>(null)

  // Mobil kaydırarak (swipe) gün/periyot değiştirme
  const touchStartX = useRef<number | null>(null)

  const handleViewChange = (next: CalendarViewMode) => {
    setViewMode(next)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    }
  }

  // Görünen tarih penceresini hesapla
  const visibleRange = useMemo(() => {
    const p = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 9 }
    if (viewMode === "day") {
      return { fromYmd: addDaysToYmd(cursorYmd, -1), toYmd: addDaysToYmd(cursorYmd, 1) }
    }
    if (viewMode === "week" || viewMode === "resource") {
      const ws = startOfWeekYmd(cursorYmd, weekStartDay)
      return { fromYmd: addDaysToYmd(ws, -1), toYmd: addDaysToYmd(ws, 8) }
    }
    if (viewMode === "agenda") {
      return { fromYmd: cursorYmd, toYmd: addDaysToYmd(cursorYmd, 30) }
    }
    // Month: 6 haftalık tüm ızgara
    const first = formatYmd(p.year, p.month, 1)
    const gridStart = startOfWeekYmd(first, weekStartDay)
    return { fromYmd: gridStart, toYmd: addDaysToYmd(gridStart, 42) }
  }, [cursorYmd, viewMode, weekStartDay])

  // Bootstrap yükle
  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch(`/api/calendar/bootstrap?branchId=${encodeURIComponent(branchId)}`)
      if (!res.ok) return
      const data = await res.json()
      if (data.actor) {
        setActorId(data.actor.userId)
        setActorIsAdmin(Boolean(data.actor.isAdmin))
      }
      if (Array.isArray(data.categories)) setCategories(data.categories)
      if (Array.isArray(data.resources)) setResources(data.resources)
      if (Array.isArray(data.holidays)) setHolidays(data.holidays)
      if (Array.isArray(data.leaveBlocks)) setLeaveBlocks(data.leaveBlocks)
      if (Array.isArray(data.savedFilters)) setSavedFilters(data.savedFilters)
      if (Array.isArray(data.feedTokens)) setFeedTokens(data.feedTokens)
      if (Array.isArray(data.users)) setUsers(data.users)
      if (data.externalCapabilities) setExternalCapabilities(data.externalCapabilities)
      if (data.workingHours) setWorkingHours(data.workingHours)
    } catch {
      // Sessiz düşüş
    }
  }, [branchId])

  useEffect(() => {
    loadBootstrap()
  }, [loadBootstrap])

  // Etkinlikleri sunucudan yükle
  const loadEvents = useCallback(async () => {
    setLoadingEvents(true)
    try {
      const qs = new URLSearchParams({
        branchId,
        from: visibleRange.fromYmd,
        to: visibleRange.toYmd,
        includeLegacy: filters.includeLegacy ? "1" : "0",
        limit: "600",
      })
      if (filters.categoryIds.length > 0) qs.set("categoryIds", filters.categoryIds.join(","))
      if (filters.ownerIds.length > 0) qs.set("ownerIds", filters.ownerIds.join(","))
      if (filters.resourceIds.length > 0) qs.set("resourceIds", filters.resourceIds.join(","))
      if (filters.priorities.length > 0) qs.set("priorities", filters.priorities.join(","))
      if (filters.statuses.length > 0) qs.set("statuses", filters.statuses.join(","))
      if (filters.relatedType) qs.set("relatedType", filters.relatedType)
      if (filters.search.trim()) qs.set("q", filters.search.trim())

      const res = await fetch(`/api/calendar/events?${qs.toString()}`)
      if (res.ok) {
        const list = await res.json()
        setEvents(Array.isArray(list) ? list : [])
      }
    } catch {
      toast.error("Takvim etkinlikleri yüklenemedi.")
    } finally {
      setLoadingEvents(false)
    }
  }, [branchId, visibleRange, filters])

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEvents()
    }, filters.search ? 200 : 0)
    return () => clearTimeout(timer)
  }, [loadEvents, filters.search])

  // Alt+<key> Klavye Kısayolu (Hızlı Oluşturma)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === shortcutKey) {
        e.preventDefault()
        const dp = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 9 }
        const sUtc = zonedLocalToUtc(
          { year: dp.year, month: dp.month, day: dp.day, hour: 10, minute: 0 },
          userTimezone
        )
        const eUtc = new Date(sUtc.getTime() + 3600000)
        setFormState({
          open: true,
          mode: "quick",
          draft: { startIso: sUtc.toISOString(), endIso: eUtc.toISOString() },
        })
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [shortcutKey, cursorYmd, userTimezone])

  // Navigasyon yardımcıları
  const shiftCursor = (dir: -1 | 1) => {
    const p = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 9 }
    if (viewMode === "day") {
      setCursorYmd(addDaysToYmd(cursorYmd, dir))
    } else if (viewMode === "week" || viewMode === "resource") {
      setCursorYmd(addDaysToYmd(cursorYmd, dir * 7))
    } else if (viewMode === "agenda") {
      setCursorYmd(addDaysToYmd(cursorYmd, dir * 14))
    } else {
      const total = p.year * 12 + (p.month - 1) + dir
      setCursorYmd(formatYmd(Math.floor(total / 12), (total % 12) + 1, 1))
    }
  }

  // Sürükle-bırak & yeniden boyutlandırma sunucu kaydı
  const commitMoveOrResize = useCallback(
    async (payload: DragMovePayload, scope: RecurrenceEditScope = "all") => {
      const ev = payload.event
      const masterId = ev.masterEventId || ev.id.replace(/^appointment-/, "")

      // Kaynak satırı değiştirildiyse mevcut kaynak listesini güncelle
      let nextResourceIds: string[] | undefined = undefined
      if (payload.newResourceId) {
        const prevIds = ev.resourceIds || []
        const withoutOld = payload.replaceResourceId
          ? prevIds.filter((x) => x !== payload.replaceResourceId)
          : prevIds
        nextResourceIds = Array.from(new Set([...withoutOld, payload.newResourceId]))
      }

      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startDate: payload.newStartIso,
          endDate: payload.newEndIso,
          allDay: payload.newAllDay ?? ev.allDay,
          allDayStartDate: payload.newAllDayStartDate ?? undefined,
          allDayEndDate: payload.newAllDayEndDate ?? undefined,
          ...(nextResourceIds !== undefined ? { resourceIds: nextResourceIds } : {}),
          ...(payload.newOwnerId ? { ownerId: payload.newOwnerId } : {}),
          ...(ev.isRecurring ? { scope, occurrenceDate: ev.occurrenceDate } : {}),
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        const sugLabel = json.conflictResult?.suggestions?.[0]?.label
        toast.error(
          sugLabel
            ? `${json.error || "Taşıma reddedildi."} Öneri: ${sugLabel}`
            : json.error || "Etkinlik taşınamadı."
        )
        return
      }
      if (json.conflictResult?.hasWarnings) {
        toast.warning(json.conflictResult.conflicts?.[0]?.message || "Uyarı ile taşındı.")
      } else {
        toast.success("Etkinlik zamanı güncellendi.")
      }
      loadEvents()
    },
    [loadEvents]
  )

  const handleMoveOrResize = useCallback(
    async (payload: DragMovePayload) => {
      if (payload.event.isRecurring) {
        setPendingRecurringMove(payload)
        return
      }
      await commitMoveOrResize(payload, "all")
    },
    [commitMoveOrResize]
  )

  // Klavye/buton ile hızlı kaydırma
  const handleQuickShiftFromDetail = async (
    ev: CalendarEventOccurrence,
    deltaMinutes: number,
    resizeEndOnly = false
  ) => {
    const sMs = new Date(ev.date).getTime()
    const eMs = ev.endDate ? new Date(ev.endDate).getTime() : sMs + 3600000
    const nextStart = resizeEndOnly ? ev.date : new Date(sMs + deltaMinutes * 60000).toISOString()
    const nextEnd = new Date(Math.max(sMs + 15 * 60000, eMs + deltaMinutes * 60000)).toISOString()
    setSelectedEvent(null)
    await handleMoveOrResize({
      event: ev,
      newStartIso: nextStart,
      newEndIso: nextEnd,
    })
  }

  // Kayıtlı filtre CRUD
  const handleSaveFilter = async (name: string) => {
    const payload: CalendarSavedFilterPayload = {
      categoryIds: filters.categoryIds,
      ownerIds: filters.ownerIds,
      resourceIds: filters.resourceIds,
      priorities: filters.priorities,
      statuses: filters.statuses,
      relatedTypes: filters.relatedType ? [filters.relatedType] : [],
      search: filters.search,
      viewMode,
    }
    const res = await fetch("/api/calendar/filters", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, name, filter: payload }),
    })
    if (res.ok) {
      toast.success(`"${name}" filtresi kaydedildi.`)
      loadBootstrap()
    } else {
      toast.error("Filtre kaydedilemedi.")
    }
  }

  const handleDeleteSavedFilter = async (id: string) => {
    const res = await fetch(`/api/calendar/filters?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Kayıtlı filtre silindi.")
      loadBootstrap()
    }
  }

  const handleApplySavedFilter = (p: CalendarSavedFilterPayload) => {
    setFilters({
      search: p.search || "",
      categoryIds: p.categoryIds || [],
      ownerIds: p.ownerIds || [],
      resourceIds: p.resourceIds || [],
      priorities: p.priorities || [],
      statuses: p.statuses || [],
      relatedType: p.relatedTypes?.[0] || "",
      includeLegacy: true,
    })
    if (p.viewMode) handleViewChange(p.viewMode)
    toast.success("Kayıtlı filtre uygulandı.")
  }

  // Mini ay noktaları
  const eventDaySet = useMemo(() => {
    const set = new Set<string>()
    for (const ev of events) {
      const ymd = ev.allDay && ev.allDayStartDate
        ? ev.allDayStartDate
        : getYmdInTimezone(ev.date, userTimezone)
      set.add(ymd)
    }
    return set
  }, [events, userTimezone])

  const holidayDaySet = useMemo(() => {
    const set = new Set<string>()
    for (const h of holidays) {
      if (!h.isWorkingDay) set.add(h.date.slice(0, 10))
    }
    return set
  }, [holidays])

  // Üst dönem başlığı
  const headerPeriodLabel = useMemo(() => {
    const p = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 9 }
    if (viewMode === "day") return formatLongDateTr(cursorYmd)
    if (viewMode === "week" || viewMode === "resource") {
      const ws = startOfWeekYmd(cursorYmd, weekStartDay)
      const we = addDaysToYmd(ws, 6)
      const wp = parseYmd(ws)!
      const wep = parseYmd(we)!
      return `${wp.day} ${TURKISH_MONTHS[wp.month - 1]} – ${wep.day} ${TURKISH_MONTHS[wep.month - 1]} ${wep.year} · Hafta ${getIsoWeekNumber(ws)}`
    }
    if (viewMode === "agenda") return `${TURKISH_MONTHS[p.month - 1]} ${p.year} — Gündem`
    return `${TURKISH_MONTHS[p.month - 1]} ${p.year}`
  }, [cursorYmd, viewMode, weekStartDay])

  return (
    <div className="flex flex-col gap-4">
      {/* Üst Başlık ve Araç Çubuğu */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-[var(--brand)]" />
              <h1 className="text-xl font-bold tracking-tight text-[var(--text)]">Takvim</h1>
              <span className="hidden items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--page)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-2)] sm:inline-flex">
                <Globe className="h-3 w-3 text-[var(--brand)]" />
                {getCityLabelForTimezone(userTimezone)}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Ekip planlama, kaynak rezervasyonu, tekrarlı seriler, çakışma koruması ve ICS paylaşımı.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 text-xs font-semibold text-[var(--text-2)] lg:hidden"
            >
              <Filter className="h-3.5 w-3.5" />
              Filtre
            </button>

            <button
              type="button"
              onClick={() => setIcsModalOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              <Download className="h-3.5 w-3.5 text-[var(--brand)]" />
              <span className="hidden sm:inline">ICS / Paylaş</span>
            </button>

            <button
              type="button"
              onClick={() => setPrefsModal({ open: true, tab: "prefs" })}
              title="Zaman dilimi, çalışma saatleri, hafta başı ve kategoriler"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Tercihler</span>
            </button>

            {actorIsAdmin && (
              <button
                type="button"
                onClick={() => setAdminDrawerOpen((v) => !v)}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  adminDrawerOpen
                    ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                }`}
              >
                <Settings className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Yönetici</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const dp = parseYmd(cursorYmd) ?? { year: 2026, month: 12, day: 9 }
                const sUtc = zonedLocalToUtc(
                  { year: dp.year, month: dp.month, day: dp.day, hour: 10, minute: 0 },
                  userTimezone
                )
                setFormState({
                  open: true,
                  mode: "full",
                  draft: {
                    startIso: sUtc.toISOString(),
                    endIso: new Date(sUtc.getTime() + 3600000).toISOString(),
                  },
                })
              }}
              title={`Yeni etkinlik oluştur (Alt+${shortcutKey.toUpperCase()})`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[var(--shadow-brand)] hover:bg-[var(--brand-hover)]"
            >
              <Plus className="h-4 w-4" />
              Etkinlik
              <kbd className="ml-1 hidden rounded bg-white/20 px-1 text-[10px] font-mono sm:inline">
                Alt+{shortcutKey.toUpperCase()}
              </kbd>
            </button>
          </div>
        </div>

        {/* İkinci Satır: Tarih Gezintisi + 5 Görünüm Seçici */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCursorYmd(todayYmd)}
              className="min-h-8 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              Bugün
            </button>
            <button
              type="button"
              onClick={() => shiftCursor(-1)}
              aria-label="Önceki dönem"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => shiftCursor(1)}
              aria-label="Sonraki dönem"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <h2 className="ml-1 text-sm font-bold text-[var(--text)]">{headerPeriodLabel}</h2>
            {loadingEvents && <Loader2 className="ml-1 h-3.5 w-3.5 animate-spin text-[var(--brand)]" />}
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--page)] p-1 text-xs">
            {VIEW_TABS.map((vt) => (
              <button
                key={vt.id}
                type="button"
                onClick={() => handleViewChange(vt.id)}
                className={`min-h-7 rounded-lg px-3 py-1 font-semibold transition-colors ${
                  viewMode === vt.id
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                }`}
              >
                {vt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Yönetici Ayarları Açılır Paneli (Yalnızca Admin) */}
      {actorIsAdmin && adminDrawerOpen && (
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setAdminDrawerOpen(false)
              loadBootstrap()
            }}
            className="absolute right-4 top-4 z-10 inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1 text-xs font-semibold text-[var(--text-2)]"
          >
            <X className="h-3.5 w-3.5" />
            Kapat
          </button>
          <CalendarAdminSettingsSection branchId={branchId} />
        </div>
      )}

      {/* Ana Yerleşim: Sol Kenar Çubuğu + Sağ Takvim Görünümü */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[17.5rem_minmax(0,1fr)]">
        {/* Masaüstü Sol Panel */}
        <div className="hidden lg:block">
          <CalendarSidebar
            selectedYmd={cursorYmd}
            todayYmd={todayYmd}
            weekStartDay={weekStartDay}
            eventDaySet={eventDaySet}
            holidayDaySet={holidayDaySet}
            onSelectYmd={(ymd) => setCursorYmd(ymd)}
            filters={filters}
            onChangeFilters={setFilters}
            categories={categories}
            resources={resources}
            users={users}
            savedFilters={savedFilters}
            onSaveFilter={handleSaveFilter}
            onDeleteSavedFilter={handleDeleteSavedFilter}
            onApplySavedFilter={handleApplySavedFilter}
            onOpenManageCategories={() => setPrefsModal({ open: true, tab: "categories" })}
          />
        </div>

        {/* Mobil Filtre Çekmecesi */}
        {mobileFiltersOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="absolute inset-0 bg-[var(--navy)]/40"
              onClick={() => setMobileFiltersOpen(false)}
            />
            <div className="relative z-10 h-full w-80 max-w-[90vw] overflow-y-auto bg-[var(--page)] p-4 shadow-[var(--shadow-modal)]">
              <CalendarSidebar
                selectedYmd={cursorYmd}
                todayYmd={todayYmd}
                weekStartDay={weekStartDay}
                eventDaySet={eventDaySet}
                holidayDaySet={holidayDaySet}
                onSelectYmd={(ymd) => setCursorYmd(ymd)}
                filters={filters}
                onChangeFilters={setFilters}
                categories={categories}
                resources={resources}
                users={users}
                savedFilters={savedFilters}
                onSaveFilter={handleSaveFilter}
                onDeleteSavedFilter={handleDeleteSavedFilter}
                onApplySavedFilter={handleApplySavedFilter}
                onOpenManageCategories={() => {
                  setMobileFiltersOpen(false)
                  setPrefsModal({ open: true, tab: "categories" })
                }}
                onCloseMobile={() => setMobileFiltersOpen(false)}
              />
            </div>
          </div>
        )}

        {/* Ana Takvim Alanı (Mobilde yatay kaydırma ile gün/dönem değiştirme destekli) */}
        <div
          onTouchStart={(e) => {
            touchStartX.current = e.touches[0]?.clientX ?? null
          }}
          onTouchEnd={(e) => {
            if (touchStartX.current === null) return
            const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
            const dx = endX - touchStartX.current
            touchStartX.current = null
            if (Math.abs(dx) > 70) {
              shiftCursor(dx < 0 ? 1 : -1)
            }
          }}
          className="min-w-0"
        >
          <CalendarViews
            viewMode={viewMode}
            cursorYmd={cursorYmd}
            todayYmd={todayYmd}
            userTimezone={userTimezone}
            weekStartDay={weekStartDay}
            events={events}
            resources={resources}
            users={users}
            holidays={holidays}
            leaveBlocks={leaveBlocks}
            workingHours={workingHours}
            onSelectEvent={(ev) => setSelectedEvent(ev)}
            onQuickCreate={(draft) =>
              setFormState({ open: true, mode: "quick", editingEvent: null, draft })
            }
            onMoveOrResizeEvent={handleMoveOrResize}
            onZoomToDay={(ymd) => {
              setCursorYmd(ymd)
              handleViewChange("day")
            }}
          />
        </div>
      </div>

      {/* Etkinlik Oluştur / Düzenle Modalı (Hızlı & Ayrıntılı) */}
      {formState.open && (
        <CalendarEventFormModal
          open={formState.open}
          mode={formState.mode}
          branchId={branchId}
          userTimezone={userTimezone}
          actorUserId={actorId}
          editingEvent={formState.editingEvent}
          initialDraft={formState.draft}
          categories={categories}
          resources={resources}
          users={users}
          onClose={() => setFormState({ open: false, mode: "full" })}
          onSaved={loadEvents}
          onSwitchToFull={() => setFormState((prev) => ({ ...prev, mode: "full" }))}
        />
      )}

      {/* Etkinlik Detay Modalı */}
      <CalendarEventDetailModal
        event={selectedEvent}
        userTimezone={userTimezone}
        onClose={() => setSelectedEvent(null)}
        onEdit={(ev) => setFormState({ open: true, mode: "full", editingEvent: ev, draft: null })}
        onOpenMeetingNote={(ev) => setMeetingNoteEvent(ev)}
        onQuickShift={handleQuickShiftFromDetail}
        onDeleted={loadEvents}
      />

      {/* Tekrarlı Etkinlik Taşıma Kapsam Seçici */}
      <RecurrenceScopePromptModal
        open={Boolean(pendingRecurringMove)}
        title={pendingRecurringMove?.event.title || ""}
        onSelectScope={async (scope) => {
          const payload = pendingRecurringMove
          setPendingRecurringMove(null)
          if (payload) await commitMoveOrResize(payload, scope)
        }}
        onCancel={() => setPendingRecurringMove(null)}
      />

      {/* ICS Dışa/İçe Aktarma & Abonelik Bağlantısı */}
      <CalendarIcsModal
        open={icsModalOpen}
        branchId={branchId}
        userTimezone={userTimezone}
        defaultFromYmd={visibleRange.fromYmd}
        defaultToYmd={visibleRange.toYmd}
        feedTokens={feedTokens}
        categories={categories}
        externalCapabilities={externalCapabilities}
        onClose={() => setIcsModalOpen(false)}
        onRefreshBootstrap={loadBootstrap}
        onImported={loadEvents}
      />

      {/* Kişisel Tercihler ve Kategoriler */}
      {prefsModal.open && (
        <CalendarPrefsModal
          open={prefsModal.open}
          initialTab={prefsModal.tab}
          branchId={branchId}
          workingHours={workingHours}
          categories={categories}
          isAdmin={actorIsAdmin}
          onClose={() => setPrefsModal({ open: false, tab: "prefs" })}
          onSaved={() => {
            loadBootstrap()
            loadEvents()
          }}
        />
      )}

      {/* Mevcut Toplantı Notu Modalı (Notlar/Görevler Yeniden Kullanımı) */}
      {meetingNoteEvent && (
        <MeetingNoteModal
          open={Boolean(meetingNoteEvent)}
          meetingId={
            meetingNoteEvent.masterEventId ||
            meetingNoteEvent.id.replace(/^appointment-/, "")
          }
          meetingTitle={meetingNoteEvent.title}
          meetingDate={meetingNoteEvent.date}
          meetingDescription={meetingNoteEvent.description}
          onClose={() => setMeetingNoteEvent(null)}
        />
      )}
    </div>
  )
}
