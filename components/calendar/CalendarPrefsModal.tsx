"use client"

import React, { useState } from "react"
import { Bell, Globe, Keyboard, Loader2, Palette, Plus, Trash2, X } from "lucide-react"
import { toast } from "sonner"
import type {
  CalendarCategoryDTO,
  CalendarColorKey,
  CalendarIconKey,
  CalendarViewMode,
  CalendarWorkingHoursDTO,
  WeeklySchedule,
} from "@/lib/calendar/pure/types"
import {
  CALENDAR_COLOR_LIST,
  CALENDAR_ICON_OPTIONS,
  COMMON_TIMEZONES,
  DEFAULT_WEEKLY_SCHEDULE,
  TURKISH_WEEKDAYS_FULL,
} from "@/lib/calendar/pure/palette"
import { CalendarCategoryIcon, getDotStyle } from "./CalendarIcon"

interface CalendarPrefsModalProps {
  open: boolean
  initialTab?: "prefs" | "categories"
  branchId: string
  workingHours: CalendarWorkingHoursDTO
  categories: CalendarCategoryDTO[]
  isAdmin: boolean
  onClose: () => void
  onSaved: () => void
}

const DAY_ORDER = ["1", "2", "3", "4", "5", "6", "0"]

export function CalendarPrefsModal({
  open,
  initialTab = "prefs",
  branchId,
  workingHours,
  categories,
  isAdmin,
  onClose,
  onSaved,
}: CalendarPrefsModalProps) {
  const [tab, setTab] = useState<"prefs" | "categories">(initialTab)
  const [timezone, setTimezone] = useState(workingHours.timezone || "Europe/Istanbul")
  const [weekStartDay, setWeekStartDay] = useState<0 | 1>(workingHours.weekStartDay ?? 1)
  const [defaultView, setDefaultView] = useState<CalendarViewMode>(workingHours.defaultView || "week")
  const [shortcutKey, setShortcutKey] = useState(workingHours.shortcutKey || "e")
  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState<number>(
    (workingHours as any).defaultReminderMinutes ?? 15
  )
  const [dailyDigestEnabled, setDailyDigestEnabled] = useState<boolean>(
    (workingHours as any).dailyDigestEnabled !== false
  )
  const [dailyDigestTime, setDailyDigestTime] = useState<string>(
    (workingHours as any).dailyDigestTime || "18:00"
  )
  const [pushStatus, setPushStatus] = useState<string>(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"
  )
  const [schedule, setSchedule] = useState<WeeklySchedule>(
    workingHours.schedule || DEFAULT_WEEKLY_SCHEDULE
  )
  const [savingPrefs, setSavingPrefs] = useState(false)

  // Yeni kategori formu
  const [catName, setCatName] = useState("")
  const [catColor, setCatColor] = useState<CalendarColorKey>("brand")
  const [catIcon, setCatIcon] = useState<CalendarIconKey>("calendar")
  const [catScope, setCatScope] = useState<"personal" | "system">("personal")
  const [savingCat, setSavingCat] = useState(false)

  if (!open) return null

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingPrefs(true)
    try {
      const res = await fetch("/api/calendar/working-hours", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          scopeType: "user",
          timezone,
          weekStartDay,
          defaultView,
          shortcutKey: shortcutKey.trim().toLowerCase().slice(0, 1) || "e",
          defaultReminderMinutes,
          dailyDigestEnabled,
          dailyDigestTime,
          schedule,
        }),
      })
      if (!res.ok) throw new Error()
      toast.success("Kişisel takvim tercihleriniz kaydedildi.")
      onSaved()
      onClose()
    } catch {
      toast.error("Tercihler kaydedilemedi.")
    } finally {
      setSavingPrefs(false)
    }
  }

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catName.trim()) return
    setSavingCat(true)
    try {
      const res = await fetch("/api/calendar/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchId,
          name: catName.trim(),
          colorKey: catColor,
          icon: catIcon,
          scope: isAdmin ? catScope : "personal",
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "Kategori eklenemedi.")
        return
      }
      setCatName("")
      toast.success("Kategori eklendi.")
      onSaved()
    } finally {
      setSavingCat(false)
    }
  }

  const handleDeleteCategory = async (id: string) => {
    const res = await fetch(`/api/calendar/categories?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    })
    if (res.ok) {
      toast.success("Kategori kaldırıldı.")
      onSaved()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j.error || "Kategori silinemedi.")
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <h2 className="text-sm font-bold text-[var(--text)]">Takvim Tercihleri ve Kategoriler</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[var(--line)] bg-[var(--page)]/50 px-5 pt-2 text-xs">
          <button
            type="button"
            onClick={() => setTab("prefs")}
            className={`mr-1 inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold ${
              tab === "prefs"
                ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                : "border-transparent text-[var(--text-2)]"
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            Zaman Dilimi & Çalışma Saatleri
          </button>
          <button
            type="button"
            onClick={() => setTab("categories")}
            className={`inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold ${
              tab === "categories"
                ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                : "border-transparent text-[var(--text-2)]"
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            Kategoriler ({categories.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {tab === "prefs" ? (
            <form onSubmit={handleSavePrefs} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">Zaman Dilimi</label>
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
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
                    Hafta Başlangıç Günü
                  </label>
                  <select
                    value={weekStartDay}
                    onChange={(e) => setWeekStartDay(Number(e.target.value) === 0 ? 0 : 1)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  >
                    <option value={1}>Pazartesi</option>
                    <option value={0}>Pazar</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-[var(--text)]">
                    Varsayılan Görünüm
                  </label>
                  <select
                    value={defaultView}
                    onChange={(e) => setDefaultView(e.target.value as CalendarViewMode)}
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  >
                    <option value="day">Gün</option>
                    <option value="week">Hafta</option>
                    <option value="month">Ay</option>
                    <option value="agenda">Gündem</option>
                    <option value="resource">Kaynak / Kişi</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 font-semibold text-[var(--text)]">
                    <Keyboard className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Hızlı Oluşturma Kısayolu
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg border border-[var(--line)] bg-[var(--muted-bg)] px-2.5 py-2 font-mono font-semibold text-[var(--text-2)]">
                      Alt +
                    </span>
                    <input
                      type="text"
                      maxLength={1}
                      value={shortcutKey}
                      onChange={(e) => setShortcutKey(e.target.value.replace(/[^a-zA-Z0-9]/g, ""))}
                      className="w-16 rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-center font-mono uppercase text-[var(--text)]"
                    />
                  </div>
                </div>
              </div>

              {/* Bildirim, Önceki Gün Özeti ve Web Push İzni */}
              <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                    <Bell className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Hatırlatıcılar, Günlük Özet ve Web Push
                  </span>
                  {pushStatus !== "unsupported" && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const perm = await Notification.requestPermission()
                          setPushStatus(perm)
                          if (perm === "granted") toast.success("Tarayıcı bildirim (Web Push) izni verildi.")
                          else toast.warning("Tarayıcı bildirim izni verilmedi.")
                        } catch {
                          toast.error("Bildirim izni alınamadı.")
                        }
                      }}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)]"
                    >
                      {pushStatus === "granted" ? "Web Push Açık" : "Web Push İzni İste"}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                      Varsayılan Hatırlatma
                    </label>
                    <select
                      value={defaultReminderMinutes}
                      onChange={(e) => setDefaultReminderMinutes(parseInt(e.target.value, 10))}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
                    >
                      <option value={5}>5 dk önce</option>
                      <option value={15}>15 dk önce</option>
                      <option value={30}>30 dk önce</option>
                      <option value={60}>1 saat önce</option>
                      <option value={1440}>1 gün önce</option>
                    </select>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 pt-4 text-[var(--text-2)]">
                    <input
                      type="checkbox"
                      checked={dailyDigestEnabled}
                      onChange={(e) => setDailyDigestEnabled(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                    />
                    Yarın programın özeti
                  </label>
                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Özet Saati</label>
                    <input
                      type="time"
                      disabled={!dailyDigestEnabled}
                      value={dailyDigestTime}
                      onChange={(e) => setDailyDigestTime(e.target.value)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs disabled:opacity-40"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="font-semibold text-[var(--text)]">Haftalık Çalışma Saatlerim</div>
                {DAY_ORDER.map((dk) => {
                  const rule = schedule[dk] || { enabled: false, start: "09:00", end: "18:00" }
                  return (
                    <div key={dk} className="flex flex-wrap items-center gap-2">
                      <label className="flex w-28 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            setSchedule((prev) => ({
                              ...prev,
                              [dk]: { ...rule, enabled: e.target.checked },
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
                        disabled={!rule.enabled}
                        value={rule.start}
                        onChange={(e) =>
                          setSchedule((prev) => ({
                            ...prev,
                            [dk]: { ...rule, start: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs disabled:opacity-40"
                      />
                      <span className="text-[var(--text-muted)]">–</span>
                      <input
                        type="time"
                        disabled={!rule.enabled}
                        value={rule.end}
                        onChange={(e) =>
                          setSchedule((prev) => ({
                            ...prev,
                            [dk]: { ...rule, end: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs disabled:opacity-40"
                      />
                    </div>
                  )
                })}
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2 font-semibold text-[var(--text-2)]"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={savingPrefs}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                >
                  {savingPrefs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Tercihleri Kaydet
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateCategory}
                className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5"
              >
                <div className="font-semibold text-[var(--text)]">Yeni Kategori Ekle</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder="Kategori adı (ör. Saha Ziyareti)"
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs text-[var(--text)]"
                  />
                  <select
                    value={catIcon}
                    onChange={(e) => setCatIcon(e.target.value as CalendarIconKey)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    {CALENDAR_ICON_OPTIONS.map((ic) => (
                      <option key={ic.key} value={ic.key}>
                        İkon: {ic.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="mb-1 text-[11px] font-medium text-[var(--text-muted)]">
                    Tema Uyumlu Renk Paleti
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CALENDAR_COLOR_LIST.map((token) => (
                      <button
                        key={token.key}
                        type="button"
                        onClick={() => setCatColor(token.key)}
                        title={token.label}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                          catColor === token.key
                            ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                            : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                        }`}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: token.accentCss }} />
                        {token.label.split(" ")[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  {isAdmin ? (
                    <select
                      value={catScope}
                      onChange={(e) => setCatScope(e.target.value as "personal" | "system")}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="personal">Kişisel Kategori</option>
                      <option value="system">Sistem Kategorisi (Tüm Ekip)</option>
                    </select>
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">Kişisel kategori olarak eklenir</span>
                  )}
                  <button
                    type="submit"
                    disabled={savingCat || !catName.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Ekle
                  </button>
                </div>
              </form>

              <div className="space-y-1.5">
                {categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={getDotStyle(cat.colorKey)} />
                      <CalendarCategoryIcon icon={cat.icon} className="h-3.5 w-3.5 text-[var(--text-2)]" />
                      <span className="font-semibold text-[var(--text)]">{cat.name}</span>
                      <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {cat.scope === "system" ? "Sistem" : "Kişisel"}
                      </span>
                    </div>
                    {(cat.scope === "personal" || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                        title="Kategoriyi kaldır"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
