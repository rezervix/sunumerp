"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Building2,
  Calendar,
  Clock,
  Globe,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Webhook,
} from "lucide-react"
import type { CalendarExternalCapabilities } from "@/lib/calendar/providers/adapters"
import {
  CalendarAutoSyncAdminTab,
  CalendarExternalProvidersAdminTab,
  CalendarWebhooksAdminTab,
} from "./CalendarPart2AdminTabs"
import { toast } from "sonner"
import type {
  CalendarCategoryDTO,
  CalendarColorKey,
  CalendarHolidayDTO,
  CalendarIconKey,
  CalendarResourceDTO,
  CalendarResourceType,
  WeeklySchedule,
} from "@/lib/calendar/pure/types"
import {
  CALENDAR_COLOR_LIST,
  CALENDAR_ICON_OPTIONS,
  CALENDAR_RESOURCE_TYPE_META,
  COMMON_TIMEZONES,
  DEFAULT_WEEKLY_SCHEDULE,
  TURKISH_WEEKDAYS_FULL,
} from "@/lib/calendar/pure/palette"
import { CalendarCategoryIcon, getDotStyle } from "./CalendarIcon"

const DAY_ORDER = ["1", "2", "3", "4", "5", "6", "0"]

export function CalendarAdminSettingsSection({ branchId = "local-debug-branch" }: { branchId?: string }) {
  const [subTab, setSubTab] = useState<
    "categories" | "resources" | "holidays" | "defaults" | "autosync" | "webhooks" | "providers"
  >("categories")
  const [loading, setLoading] = useState(true)
  const [extCapabilities, setExtCapabilities] = useState<CalendarExternalCapabilities>({
    calendarSync: [],
    videoProviders: [],
    sms: { id: "sms_gateway", displayName: "SMS", configured: false },
  })
  const [emailConfigured, setEmailConfigured] = useState(false)

  const [categories, setCategories] = useState<CalendarCategoryDTO[]>([])
  const [resources, setResources] = useState<CalendarResourceDTO[]>([])
  const [erpCandidates, setErpCandidates] = useState<
    Array<{ sourceModel: string; sourceRecordId: string; name: string; type: CalendarResourceType; location?: string }>
  >([])
  const [holidays, setHolidays] = useState<CalendarHolidayDTO[]>([])

  // Kategori formu
  const [catName, setCatName] = useState("")
  const [catColor, setCatColor] = useState<CalendarColorKey>("brand")
  const [catIcon, setCatIcon] = useState<CalendarIconKey>("calendar")

  // Kaynak formu
  const [resName, setResName] = useState("")
  const [resType, setResType] = useState<CalendarResourceType>("room")
  const [resCapacity, setResCapacity] = useState("")
  const [resLocation, setResLocation] = useState("")
  const [resColor, setResColor] = useState<CalendarColorKey>("sky")

  // Tatil formu
  const [holDate, setHolDate] = useState("2027-01-01")
  const [holEndDate, setHolEndDate] = useState("")
  const [holTitle, setHolTitle] = useState("")
  const [holRecurring, setHolRecurring] = useState(false)
  const [holNote, setHolNote] = useState("")

  // Varsayılan çalışma saatleri & zaman dilimi
  const [defTimezone, setDefTimezone] = useState("Europe/Istanbul")
  const [defWeekStart, setDefWeekStart] = useState<0 | 1>(1)
  const [defSchedule, setDefSchedule] = useState<WeeklySchedule>(DEFAULT_WEEKLY_SCHEDULE)
  const [savingDefaults, setSavingDefaults] = useState(false)

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [cRes, rRes, hRes, wRes, bRes] = await Promise.all([
        fetch(`/api/calendar/categories?branchId=${encodeURIComponent(branchId)}`),
        fetch(`/api/calendar/resources?branchId=${encodeURIComponent(branchId)}&includeCandidates=1`),
        fetch(`/api/calendar/holidays?branchId=${encodeURIComponent(branchId)}`),
        fetch(`/api/calendar/working-hours?branchId=${encodeURIComponent(branchId)}`),
        fetch(`/api/calendar/bootstrap?branchId=${encodeURIComponent(branchId)}`),
      ])
      if (bRes.ok) {
        const bj = await bRes.json()
        if (bj.externalCapabilities) setExtCapabilities(bj.externalCapabilities)
        setEmailConfigured(Boolean(bj.emailConfigured))
      }
      if (cRes.ok) setCategories((await cRes.json()).items || [])
      if (rRes.ok) {
        const rj = await rRes.json()
        setResources(rj.items || [])
        setErpCandidates(rj.candidates || [])
      }
      if (hRes.ok) setHolidays((await hRes.json()).items || [])
      if (wRes.ok) {
        const wj = await wRes.json()
        const defRow = (wj.items || []).find((x: any) => x.scopeType === "default") || wj.resolved
        if (defRow) {
          setDefTimezone(defRow.timezone || "Europe/Istanbul")
          setDefWeekStart(defRow.weekStartDay === 0 ? 0 : 1)
          setDefSchedule(defRow.schedule || DEFAULT_WEEKLY_SCHEDULE)
        }
      }
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const addSystemCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catName.trim()) return
    const res = await fetch("/api/calendar/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        name: catName.trim(),
        colorKey: catColor,
        icon: catIcon,
        scope: "system",
      }),
    })
    if (res.ok) {
      setCatName("")
      toast.success("Sistem kategorisi eklendi.")
      loadAll()
    } else {
      toast.error((await res.json().catch(() => ({}))).error || "Kategori eklenemedi.")
    }
  }

  const removeCategory = async (id: string) => {
    const res = await fetch(`/api/calendar/categories?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Kategori kaldırıldı.")
      loadAll()
    }
  }

  const addResource = async (
    e?: React.FormEvent,
    override?: { name: string; type: CalendarResourceType; location?: string; sourceModel?: string; sourceRecordId?: string }
  ) => {
    e?.preventDefault()
    const payload = override || {
      name: resName.trim(),
      type: resType,
      capacity: resCapacity ? parseInt(resCapacity, 10) : null,
      location: resLocation.trim() || null,
      colorKey: resColor,
    }
    if (!payload.name) return
    const res = await fetch("/api/calendar/resources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, colorKey: resColor, ...payload }),
    })
    if (res.ok) {
      if (!override) {
        setResName("")
        setResCapacity("")
        setResLocation("")
      }
      toast.success("Kaynak eklendi.")
      loadAll()
    } else {
      toast.error((await res.json().catch(() => ({}))).error || "Kaynak eklenemedi.")
    }
  }

  const removeResource = async (id: string) => {
    const res = await fetch(`/api/calendar/resources?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Kaynak pasifleştirildi.")
      loadAll()
    }
  }

  const addHoliday = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!holTitle.trim() || !holDate) return
    const res = await fetch("/api/calendar/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId: null,
        date: holDate,
        endDate: holEndDate || null,
        title: holTitle.trim(),
        isRecurringYearly: holRecurring,
        note: holNote.trim() || null,
      }),
    })
    if (res.ok) {
      setHolTitle("")
      setHolEndDate("")
      setHolNote("")
      toast.success("Tatil günü eklendi.")
      loadAll()
    } else {
      toast.error((await res.json().catch(() => ({}))).error || "Tatil günü eklenemedi.")
    }
  }

  const removeHoliday = async (id: string) => {
    const res = await fetch(`/api/calendar/holidays?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Tatil günü silindi.")
      loadAll()
    }
  }

  const saveDefaults = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingDefaults(true)
    try {
      const res = await fetch("/api/calendar/working-hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          scopeType: "default",
          timezone: defTimezone,
          weekStartDay: defWeekStart,
          schedule: defSchedule,
        }),
      })
      if (res.ok) toast.success("Kurumsal varsayılan takvim ayarları kaydedildi.")
      else toast.error("Ayarlar kaydedilemedi.")
    } finally {
      setSavingDefaults(false)
    }
  }

  return (
    <div className="space-y-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-card)]">
      <div>
        <h2 className="text-base font-bold text-[var(--text)]">Takvim Yönetici Ayarları</h2>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Sistem kategorileri, paylaşılabilir kaynaklar (oda/araç/ekipman), tatil günleri ve
          varsayılan çalışma saatleri / zaman dilimi yönetimi.
        </p>
      </div>

      {/* Alt Sekmeler */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--line-soft)] pb-3 text-xs">
        {[
          { id: "categories" as const, label: `Kategoriler (${categories.length})`, Icon: Palette },
          { id: "resources" as const, label: `Kaynaklar (${resources.length})`, Icon: Building2 },
          { id: "holidays" as const, label: `Tatil Günleri (${holidays.length})`, Icon: Calendar },
          { id: "defaults" as const, label: "Varsayılan Çalışma Saatleri & Dilim", Icon: Clock },
          { id: "autosync" as const, label: "Otomatik Modül Senkronu", Icon: RefreshCw },
          { id: "webhooks" as const, label: "Webhook & Olaylar", Icon: Webhook },
          { id: "providers" as const, label: "Harici Takvim & Video", Icon: Globe },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-semibold transition-colors ${
              subTab === t.id
                ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            }`}
          >
            <t.Icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10 text-xs text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Takvim ayarları yükleniyor...
        </div>
      ) : (
        <div className="text-xs">
          {subTab === "categories" && (
            <div className="space-y-4">
              <form
                onSubmit={addSystemCategory}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Yeni sistem kategorisi..."
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 sm:col-span-2"
                />
                <select
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value as CalendarColorKey)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                >
                  {CALENDAR_COLOR_LIST.map((c) => (
                    <option key={c.key} value={c.key}>
                      Renk: {c.label}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value as CalendarIconKey)}
                    className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                  >
                    {CALENDAR_ICON_OPTIONS.map((ic) => (
                      <option key={ic.key} value={ic.key}>
                        {ic.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ekle
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={getDotStyle(cat.colorKey)} />
                      <CalendarCategoryIcon icon={cat.icon} className="h-3.5 w-3.5 text-[var(--text-2)]" />
                      <span className="font-semibold text-[var(--text)]">{cat.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeCategory(cat.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === "resources" && (
            <div className="space-y-4">
              <form
                onSubmit={addResource}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 sm:grid-cols-5"
              >
                <input
                  type="text"
                  required
                  value={resName}
                  onChange={(e) => setResName(e.target.value)}
                  placeholder="Kaynak adı (ör. Toplantı Odası B)"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 sm:col-span-2"
                />
                <select
                  value={resType}
                  onChange={(e) => setResType(e.target.value as CalendarResourceType)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                >
                  <option value="room">Toplantı Odası</option>
                  <option value="vehicle">Araç</option>
                  <option value="equipment">Ekipman</option>
                </select>
                <input
                  type="text"
                  value={resLocation}
                  onChange={(e) => setResLocation(e.target.value)}
                  placeholder="Konum / Kat"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                />
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={resCapacity}
                    onChange={(e) => setResCapacity(e.target.value)}
                    placeholder="Kapasite"
                    className="w-20 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                  />
                  <button
                    type="submit"
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ekle
                  </button>
                </div>
              </form>

              {/* Mevcut ERP Araç/Oda Kayıtlarından Hızlı Bağla */}
              {erpCandidates.length > 0 && (
                <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/50 p-3">
                  <div className="mb-2 flex items-center gap-1.5 font-semibold text-[var(--brand)]">
                    <Sparkles className="h-3.5 w-3.5" />
                    Mevcut ERP Filo Araç / Oda Kayıtlarından Takvim Kaynağı Ekle
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {erpCandidates
                      .filter(
                        (cand) => !resources.some((r) => r.sourceRecordId === cand.sourceRecordId)
                      )
                      .slice(0, 8)
                      .map((cand) => (
                        <button
                          key={cand.sourceRecordId}
                          type="button"
                          onClick={() => addResource(undefined, cand)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--brand-soft)]"
                        >
                          <Plus className="h-3 w-3 text-[var(--brand)]" />
                          {cand.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                {resources.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                  >
                    <div>
                      <div className="font-semibold text-[var(--text)]">
                        {r.name}{" "}
                        <span className="ml-1 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] font-normal text-[var(--text-2)]">
                          {CALENDAR_RESOURCE_TYPE_META[r.type]?.label || r.type}
                        </span>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {[
                          r.capacity ? `Kapasite: ${r.capacity}` : null,
                          r.location,
                          r.sourceModel ? `ERP Bağlantısı: ${r.sourceModel}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ") || "Genel kaynak"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeResource(r.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === "holidays" && (
            <div className="space-y-4">
              <form
                onSubmit={addHoliday}
                className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 sm:grid-cols-4"
              >
                <input
                  type="text"
                  required
                  value={holTitle}
                  onChange={(e) => setHolTitle(e.target.value)}
                  placeholder="Tatil adı (ör. Cumhuriyet Bayramı)"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 sm:col-span-2"
                />
                <input
                  type="date"
                  required
                  value={holDate}
                  onChange={(e) => setHolDate(e.target.value)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                />
                <input
                  type="date"
                  value={holEndDate}
                  min={holDate}
                  onChange={(e) => setHolEndDate(e.target.value)}
                  placeholder="Bitiş (opsiyonel)"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                />
                <input
                  type="text"
                  value={holNote}
                  onChange={(e) => setHolNote(e.target.value)}
                  placeholder="Not (opsiyonel)"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 sm:col-span-2"
                />
                <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-2)]">
                  <input
                    type="checkbox"
                    checked={holRecurring}
                    onChange={(e) => setHolRecurring(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                  />
                  Her yıl tekrarla
                </label>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tatil Ekle
                </button>
              </form>

              <div className="space-y-1.5">
                {holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text)]">
                        <span>{h.title}</span>
                        <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] font-normal">
                          {h.date}
                          {h.endDate && h.endDate !== h.date ? ` – ${h.endDate}` : ""}
                        </span>
                        {h.isSample && (
                          <span className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                            Örnek — yönetici doğrulamalı
                          </span>
                        )}
                      </div>
                      {h.note && <div className="text-[11px] text-[var(--text-muted)]">{h.note}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeHoliday(h.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {subTab === "defaults" && (
            <form onSubmit={saveDefaults} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">
                    Varsayılan Kurum Zaman Dilimi
                  </label>
                  <select
                    value={defTimezone}
                    onChange={(e) => setDefTimezone(e.target.value)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  >
                    {COMMON_TIMEZONES.map((z) => (
                      <option key={z.value} value={z.value}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">
                    Varsayılan Hafta Başlangıç Günü
                  </label>
                  <select
                    value={defWeekStart}
                    onChange={(e) => setDefWeekStart(Number(e.target.value) === 0 ? 0 : 1)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  >
                    <option value={1}>Pazartesi</option>
                    <option value={0}>Pazar</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3.5">
                <div className="font-semibold text-[var(--text)]">Varsayılan Haftalık Mesai Saatleri</div>
                {DAY_ORDER.map((dk) => {
                  const r = defSchedule[dk] || { enabled: false, start: "09:00", end: "18:00" }
                  return (
                    <div key={dk} className="flex flex-wrap items-center gap-2">
                      <label className="flex w-28 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={r.enabled}
                          onChange={(e) =>
                            setDefSchedule((prev) => ({
                              ...prev,
                              [dk]: { ...r, enabled: e.target.checked },
                            }))
                          }
                          className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                        />
                        <span className="font-medium text-[var(--text)]">
                          {TURKISH_WEEKDAYS_FULL[Number(dk)]}
                        </span>
                      </label>
                      <input
                        type="time"
                        disabled={!r.enabled}
                        value={r.start}
                        onChange={(e) =>
                          setDefSchedule((prev) => ({
                            ...prev,
                            [dk]: { ...r, start: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 disabled:opacity-40"
                      />
                      <span>–</span>
                      <input
                        type="time"
                        disabled={!r.enabled}
                        value={r.end}
                        onChange={(e) =>
                          setDefSchedule((prev) => ({
                            ...prev,
                            [dk]: { ...r, end: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 disabled:opacity-40"
                      />
                    </div>
                  )
                })}
              </div>

              <button
                type="submit"
                disabled={savingDefaults}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
              >
                {savingDefaults && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Varsayılanları Kaydet
              </button>
            </form>
          )}

          {subTab === "autosync" && (
            <CalendarAutoSyncAdminTab branchId={branchId} categories={categories} />
          )}

          {subTab === "webhooks" && <CalendarWebhooksAdminTab branchId={branchId} />}

          {subTab === "providers" && (
            <CalendarExternalProvidersAdminTab
              capabilities={extCapabilities}
              emailConfigured={emailConfigured}
            />
          )}
        </div>
      )}
    </div>
  )
}
