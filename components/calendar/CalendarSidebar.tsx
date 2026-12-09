"use client"

import React, { useState } from "react"
import {
  Bell,
  Bookmark,
  ExternalLink,
  Filter,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from "lucide-react"
import type {
  CalendarCategoryDTO,
  CalendarEventOccurrence,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarResourceDTO,
  CalendarSavedFilterDTO,
  CalendarSavedFilterPayload,
  CalendarUserSummary,
} from "@/lib/calendar/pure/types"
import type { CalendarReminderDTO, CalendarShareDTO } from "@/lib/calendar/pure/part2Types"
import { formatTimeRangeInTimezone } from "@/lib/calendar/pure/timezone"
import {
  CALENDAR_PRIORITY_META,
  CALENDAR_RESOURCE_TYPE_META,
  CALENDAR_STATUS_META,
} from "@/lib/calendar/pure/palette"
import { CalendarMiniMonth } from "./CalendarMiniMonth"
import { getDotStyle } from "./CalendarIcon"

export interface CalendarFilterState {
  search: string
  categoryIds: string[]
  ownerIds: string[]
  resourceIds: string[]
  priorities: CalendarEventPriority[]
  statuses: CalendarEventStatus[]
  relatedType: string
  includeLegacy: boolean
}

export const EMPTY_CALENDAR_FILTERS: CalendarFilterState = {
  search: "",
  categoryIds: [],
  ownerIds: [],
  resourceIds: [],
  priorities: [],
  statuses: [],
  relatedType: "",
  includeLegacy: true,
}

interface CalendarSidebarProps {
  selectedYmd: string
  todayYmd: string
  weekStartDay: 0 | 1
  eventDaySet: Set<string>
  holidayDaySet: Set<string>
  onSelectYmd: (ymd: string) => void
  filters: CalendarFilterState
  onChangeFilters: (next: CalendarFilterState) => void
  categories: CalendarCategoryDTO[]
  resources: CalendarResourceDTO[]
  users: CalendarUserSummary[]
  savedFilters: CalendarSavedFilterDTO[]
  onSaveFilter: (name: string) => Promise<void>
  onDeleteSavedFilter: (id: string) => Promise<void>
  onApplySavedFilter: (payload: CalendarSavedFilterPayload) => void
  onOpenManageCategories: () => void
  onCloseMobile?: () => void
  // Parça 2 eklemeleri
  shares?: CalendarShareDTO[]
  actorUserId?: string
  onOpenSharingModal?: () => void
  reminders?: CalendarReminderDTO[]
  onSnoozeReminder?: (id: string, action: "snooze" | "dismiss", mins?: number) => Promise<void>
  todayFieldEvents?: CalendarEventOccurrence[]
  userTimezone?: string
  onSelectEvent?: (ev: CalendarEventOccurrence) => void
}

const RELATED_MODULE_OPTIONS = [
  { value: "", label: "Tüm Modüller" },
  { value: "customer", label: "Müşteri / CRM" },
  { value: "calculation", label: "Teklif / Hesaplama" },
  { value: "order", label: "Sipariş" },
  { value: "finance", label: "Finans / Fatura" },
  { value: "todo", label: "Görev / Yapılacak" },
  { value: "shipment", label: "Sevkiyat" },
  { value: "vehicle", label: "Filo / Araç" },
  { value: "work_order", label: "Üretim İş Emri" },
  { value: "supplier", label: "Tedarikçi" },
]

export function CalendarSidebar({
  selectedYmd,
  todayYmd,
  weekStartDay,
  eventDaySet,
  holidayDaySet,
  onSelectYmd,
  filters,
  onChangeFilters,
  categories,
  resources,
  users,
  savedFilters,
  onSaveFilter,
  onDeleteSavedFilter,
  onApplySavedFilter,
  onOpenManageCategories,
  onCloseMobile,
  shares = [],
  actorUserId,
  onOpenSharingModal,
  reminders = [],
  onSnoozeReminder,
  todayFieldEvents = [],
  userTimezone = "Europe/Istanbul",
  onSelectEvent,
}: CalendarSidebarProps) {
  const [newFilterName, setNewFilterName] = useState("")
  const [savingFilter, setSavingFilter] = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)

  const toggleArr = <T extends string>(arr: T[], val: T): T[] =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]

  const activeFilterCount =
    filters.categoryIds.length +
    filters.ownerIds.length +
    filters.resourceIds.length +
    filters.priorities.length +
    filters.statuses.length +
    (filters.relatedType ? 1 : 0) +
    (filters.search.trim() ? 1 : 0)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFilterName.trim()) return
    setSavingFilter(true)
    try {
      await onSaveFilter(newFilterName.trim())
      setNewFilterName("")
    } finally {
      setSavingFilter(false)
    }
  }

  return (
    <aside className="flex flex-col gap-3">
      {onCloseMobile && (
        <div className="flex items-center justify-between lg:hidden">
          <span className="text-sm font-semibold text-[var(--text)]">Filtreler ve Gezgin</span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] text-[var(--text-2)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Mini Ay Gezgini */}
      <CalendarMiniMonth
        selectedYmd={selectedYmd}
        todayYmd={todayYmd}
        weekStartDay={weekStartDay}
        eventDaySet={eventDaySet}
        holidayDaySet={holidayDaySet}
        onSelectYmd={(ymd) => {
          onSelectYmd(ymd)
          onCloseMobile?.()
        }}
      />

      {/* Arama */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
        <input
          type="text"
          value={filters.search}
          onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
          placeholder="Başlık, konum veya müşteri ara..."
          className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] py-2 pl-9 pr-8 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
        />
        {filters.search && (
          <button
            type="button"
            onClick={() => onChangeFilters({ ...filters, search: "" })}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Bugünkü Program — Saha Kartı (Harita Bağlantılı) */}
      {todayFieldEvents.length > 0 && (
        <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/40 p-3">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-[var(--brand)]">
            <span>Bugünkü Programım ({todayFieldEvents.length})</span>
          </div>
          <div className="space-y-1.5">
            {todayFieldEvents.slice(0, 4).map((ev) => (
              <div
                key={ev.id}
                className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => onSelectEvent?.(ev)}
                  className="block w-full truncate text-left font-semibold text-[var(--text)] hover:text-[var(--brand)]"
                >
                  {ev.title}
                </button>
                <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                  <span>{formatTimeRangeInTimezone(ev.date, ev.endDate, userTimezone, ev.allDay)}</span>
                  {ev.location && !ev.isMaskedPrivate && (
                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(ev.location)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 font-semibold text-[var(--brand)] hover:underline"
                    >
                      <MapPin className="h-2.5 w-2.5" />
                      Harita
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Paylaşılan & Ekip Takvimleri */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
            <Users className="h-3.5 w-3.5 text-[var(--brand)]" />
            Paylaşılan & Ekip Takvimleri
          </span>
          {onOpenSharingModal && (
            <button
              type="button"
              onClick={onOpenSharingModal}
              className="text-[11px] font-medium text-[var(--brand)] hover:underline"
            >
              Yönet
            </button>
          )}
        </div>
        <div className="space-y-1">
          {shares
            .filter((s) => !actorUserId || s.ownerUserId !== actorUserId)
            .slice(0, 6)
            .map((s) => {
              const checked = filters.ownerIds.includes(s.ownerUserId)
              return (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-[var(--muted-bg)]"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      onChangeFilters({
                        ...filters,
                        ownerIds: toggleArr(filters.ownerIds, s.ownerUserId),
                      })
                    }
                    className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                  />
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={getDotStyle(s.displayColorKey)} />
                  <span className="flex-1 truncate text-[var(--text-2)]">{s.ownerName}</span>
                  {(s.level === "delegate" || s.level === "edit") && (
                    <span className="rounded bg-[var(--brand-soft)] px-1 py-0.5 text-[9px] font-semibold text-[var(--brand)]">
                      {s.isAssistant ? "Asistan" : s.level === "delegate" ? "Delege" : "Editör"}
                    </span>
                  )}
                </label>
              )
            })}
          {shares.filter((s) => !actorUserId || s.ownerUserId !== actorUserId).length === 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Ekip veya yönetici takvimi paylaşımı ekleyebilirsiniz.
            </p>
          )}
        </div>
      </div>

      {/* Yaklaşan Hatırlatıcılar (Snooze / Kapat) */}
      {reminders.length > 0 && onSnoozeReminder && (
        <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
            <Bell className="h-3.5 w-3.5 text-[var(--warn)]" />
            Hatırlatıcılar ({reminders.length})
          </div>
          <div className="space-y-1.5">
            {reminders.slice(0, 4).map((r) => (
              <div key={r.id} className="rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2 text-[11px]">
                <div className="truncate font-semibold text-[var(--text)]">{r.eventTitle}</div>
                <div className="mt-0.5 flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                  <span>{r.minutesBefore} dk önce</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onSnoozeReminder(r.id, "snooze", 15)}
                      className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 font-semibold text-[var(--brand)]"
                    >
                      +15dk Ertele
                    </button>
                    <button
                      type="button"
                      onClick={() => onSnoozeReminder(r.id, "dismiss")}
                      className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[var(--text-2)]"
                    >
                      Kapat
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Kayıtlı Filtre Görünümleri */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
            <Bookmark className="h-3.5 w-3.5 text-[var(--brand)]" />
            Kayıtlı Filtreler
          </span>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={() => onChangeFilters(EMPTY_CALENDAR_FILTERS)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--brand)] hover:underline"
            >
              <RotateCcw className="h-3 w-3" />
              Sıfırla ({activeFilterCount})
            </button>
          )}
        </div>

        {savedFilters.length > 0 ? (
          <div className="mb-2 space-y-1">
            {savedFilters.map((sf) => (
              <div
                key={sf.id}
                className="flex items-center justify-between gap-1 rounded-lg px-2 py-1 text-xs hover:bg-[var(--muted-bg)]"
              >
                <button
                  type="button"
                  onClick={() => onApplySavedFilter(sf.filter)}
                  className="flex-1 truncate text-left font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
                >
                  {sf.name}
                  {sf.isShared && (
                    <span className="ml-1 text-[10px] text-[var(--text-muted)]">(Ortak)</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteSavedFilter(sf.id)}
                  title="Filtreyi sil"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mb-2 text-[11px] text-[var(--text-muted)]">
            Sık kullandığınız filtre bileşimlerini kaydedin.
          </p>
        )}

        <form onSubmit={handleSave} className="flex gap-1.5">
          <input
            type="text"
            value={newFilterName}
            onChange={(e) => setNewFilterName(e.target.value)}
            placeholder="Mevcut filtreyi adlandır..."
            className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-[11px] text-[var(--text)] outline-none focus:border-[var(--brand)]"
          />
          <button
            type="submit"
            disabled={savingFilter || !newFilterName.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-2.5 py-1 text-[11px] font-medium text-white disabled:opacity-50"
          >
            <Plus className="h-3 w-3" />
            Kaydet
          </button>
        </form>
      </div>

      {/* Kategoriler */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
            <Filter className="h-3.5 w-3.5 text-[var(--brand)]" />
            Kategoriler
          </span>
          <button
            type="button"
            onClick={onOpenManageCategories}
            className="text-[11px] font-medium text-[var(--brand)] hover:underline"
          >
            Yönet
          </button>
        </div>
        <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
          {categories.map((cat) => {
            const checked = filters.categoryIds.includes(cat.id)
            return (
              <label
                key={cat.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--muted-bg)]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChangeFilters({
                      ...filters,
                      categoryIds: toggleArr(filters.categoryIds, cat.id),
                    })
                  }
                  className="h-3.5 w-3.5 rounded border-[var(--line)] accent-[var(--brand)]"
                />
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={getDotStyle(cat.colorKey)} />
                <span className="flex-1 truncate text-[var(--text-2)]">{cat.name}</span>
                {cat.scope === "personal" && (
                  <span className="text-[10px] text-[var(--text-muted)]">Kişisel</span>
                )}
              </label>
            )
          })}
          {categories.length === 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">Henüz kategori tanımlı değil.</p>
          )}
        </div>

        <label className="mt-2 flex cursor-pointer items-center gap-2 border-t border-[var(--line-soft)] pt-2 text-[11px] text-[var(--text-2)]">
          <input
            type="checkbox"
            checked={filters.includeLegacy}
            onChange={(e) => onChangeFilters({ ...filters, includeLegacy: e.target.checked })}
            className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
          />
          Finans, Hatırlatıcı ve Görevleri göster
        </label>
      </div>

      {/* Gelişmiş Filtreler (Kişi, Kaynak, Öncelik, Modül, Durum) */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3">
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-semibold text-[var(--text)]"
        >
          <span className="flex items-center gap-1.5">
            <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--brand)]" />
            Kişi, Kaynak ve Detay Filtreleri
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{showAdvanced ? "Gizle" : "Aç"}</span>
        </button>

        {showAdvanced && (
          <div className="mt-3 space-y-3 border-t border-[var(--line-soft)] pt-3">
            {/* Kişi / Ekip */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Kişi / Sorumlu
              </label>
              <select
                value={filters.ownerIds[0] || ""}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    ownerIds: e.target.value ? [e.target.value] : [],
                  })
                }
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
              >
                <option value="">Tüm Personel</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} {u.department ? `(${u.department})` : ""}
                  </option>
                ))}
              </select>
            </div>

            {/* Kaynak */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Kaynak (Oda / Araç / Ekipman)
              </label>
              <select
                value={filters.resourceIds[0] || ""}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    resourceIds: e.target.value ? [e.target.value] : [],
                  })
                }
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
              >
                <option value="">Tüm Kaynaklar</option>
                {resources.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({CALENDAR_RESOURCE_TYPE_META[r.type]?.label || r.type})
                  </option>
                ))}
              </select>
            </div>

            {/* İlişkili Modül */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                İlişkili ERP Modülü
              </label>
              <select
                value={filters.relatedType}
                onChange={(e) => onChangeFilters({ ...filters, relatedType: e.target.value })}
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
              >
                {RELATED_MODULE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Öncelik */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Öncelik
              </label>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(CALENDAR_PRIORITY_META) as CalendarEventPriority[]).map((p) => {
                  const active = filters.priorities.includes(p)
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          priorities: toggleArr(filters.priorities, p),
                        })
                      }
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                          : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                      }`}
                    >
                      {CALENDAR_PRIORITY_META[p].label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Durum */}
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                Durum
              </label>
              <div className="flex flex-wrap gap-1">
                {(Object.keys(CALENDAR_STATUS_META) as CalendarEventStatus[]).map((st) => {
                  const active = filters.statuses.includes(st)
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          statuses: toggleArr(filters.statuses, st),
                        })
                      }
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        active
                          ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                          : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                      }`}
                    >
                      {CALENDAR_STATUS_META[st].label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
