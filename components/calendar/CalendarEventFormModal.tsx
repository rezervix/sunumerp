"use client"

import React, { useEffect, useState } from "react"
import {
  AlertTriangle,
  Bell,
  Building2,
  Calendar,
  Check,
  Clock,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
  X,
} from "lucide-react"
import { toast } from "sonner"
import type {
  CalendarAttachmentDTO,
  CalendarBusyStatus,
  CalendarCategoryDTO,
  CalendarEventOccurrence,
  CalendarEventPriority,
  CalendarEventStatus,
  CalendarEventVisibility,
  CalendarRelatedSummary,
  CalendarResourceDTO,
  CalendarUserSummary,
  ConflictCheckResult,
  RecurrenceEditScope,
  RecurrenceFreq,
  WeekdayCode,
} from "@/lib/calendar/pure/types"
import {
  REMINDER_PRESET_MINUTES,
  renderMeetingTemplateVariables,
  type CalendarMeetingTemplateDTO,
  type CalendarReminderChannel,
} from "@/lib/calendar/pure/part2Types"
import { enqueueCalendarOfflineMutation } from "@/lib/calendar/pure/offlineSync"
import { CalendarAvailabilityPanel } from "./CalendarAvailabilityPanel"
import {
  CALENDAR_BUSY_META,
  CALENDAR_PRIORITY_META,
  CALENDAR_RESOURCE_TYPE_META,
  CALENDAR_STATUS_META,
  CALENDAR_VISIBILITY_META,
  COMMON_TIMEZONES,
} from "@/lib/calendar/pure/palette"
import {
  getTimeHmInTimezone,
  getYmdInTimezone,
  parseYmd,
  zonedLocalToUtc,
} from "@/lib/calendar/pure/timezone"
import { describeRRuleTr, parseRRule, serializeRRule } from "@/lib/calendar/pure/recurrence"
import { getDotStyle } from "./CalendarIcon"

interface CalendarEventFormModalProps {
  open: boolean
  mode: "quick" | "full"
  branchId: string
  userTimezone: string
  actorUserId: string
  editingEvent?: CalendarEventOccurrence | null
  initialDraft?: {
    startIso: string
    endIso: string
    allDay?: boolean
    allDayStartDate?: string
    allDayEndDate?: string
    resourceId?: string
    ownerId?: string
  } | null
  categories: CalendarCategoryDTO[]
  resources: CalendarResourceDTO[]
  users: CalendarUserSummary[]
  templates?: CalendarMeetingTemplateDTO[]
  initialTemplate?: CalendarMeetingTemplateDTO | null
  emailConfigured?: boolean
  smsConfigured?: boolean
  onClose: () => void
  onSaved: () => void
  onSwitchToFull?: () => void
}

const WEEKDAY_CHIPS: Array<{ code: WeekdayCode; label: string }> = [
  { code: "MO", label: "Pzt" },
  { code: "TU", label: "Sal" },
  { code: "WE", label: "Çar" },
  { code: "TH", label: "Per" },
  { code: "FR", label: "Cum" },
  { code: "SA", label: "Cmt" },
  { code: "SU", label: "Paz" },
]

export function CalendarEventFormModal({
  open,
  mode,
  branchId,
  userTimezone,
  actorUserId,
  editingEvent,
  initialDraft,
  categories,
  resources,
  users,
  templates = [],
  initialTemplate = null,
  emailConfigured = false,
  smsConfigured = false,
  onClose,
  onSaved,
  onSwitchToFull,
}: CalendarEventFormModalProps) {
  const isEdit = Boolean(editingEvent)
  const initialTz = editingEvent?.timezone || userTimezone
  const initialStart = editingEvent?.date || initialDraft?.startIso || new Date().toISOString()
  const initialEnd =
    editingEvent?.endDate ||
    initialDraft?.endIso ||
    new Date(new Date(initialStart).getTime() + 3600000).toISOString()

  const [title, setTitle] = useState(editingEvent?.title || "")
  const [allDay, setAllDay] = useState(Boolean(editingEvent?.allDay ?? initialDraft?.allDay))
  const [timezone, setTimezone] = useState(initialTz)
  const [startDateYmd, setStartDateYmd] = useState(
    editingEvent?.allDayStartDate || initialDraft?.allDayStartDate || getYmdInTimezone(initialStart, initialTz)
  )
  const [endDateYmd, setEndDateYmd] = useState(
    editingEvent?.allDayEndDate || initialDraft?.allDayEndDate || getYmdInTimezone(initialEnd, initialTz)
  )
  const [startHm, setStartHm] = useState(getTimeHmInTimezone(initialStart, initialTz))
  const [endHm, setEndHm] = useState(getTimeHmInTimezone(initialEnd, initialTz))

  const [categoryId, setCategoryId] = useState<string>(
    editingEvent?.categoryId || categories.find((c) => c.isDefault)?.id || categories[0]?.id || ""
  )
  const [priority, setPriority] = useState<CalendarEventPriority>(editingEvent?.priority || "normal")
  const [status, setStatus] = useState<CalendarEventStatus>(
    (editingEvent?.status as CalendarEventStatus) || "scheduled"
  )
  const [visibility, setVisibility] = useState<CalendarEventVisibility>(
    editingEvent?.visibility || "team"
  )
  const [busyStatus, setBusyStatus] = useState<CalendarBusyStatus>(
    editingEvent?.busyStatus || "busy"
  )
  const [ownerId, setOwnerId] = useState<string>(
    editingEvent?.ownerId || initialDraft?.ownerId || actorUserId
  )
  const [location, setLocation] = useState(editingEvent?.location || "")
  const [videoUrl, setVideoUrl] = useState(editingEvent?.videoUrl || "")
  const [description, setDescription] = useState(editingEvent?.description || "")

  // Tekrar kuralı durumu
  const parsedExistingRule = parseRRule(editingEvent?.recurrenceRule)
  const [recMode, setRecMode] = useState<"none" | RecurrenceFreq>(
    parsedExistingRule?.freq || "none"
  )
  const [recInterval, setRecInterval] = useState(parsedExistingRule?.interval || 1)
  const [recByDay, setRecByDay] = useState<WeekdayCode[]>(
    (parsedExistingRule?.byDay?.filter((d) => d.length === 2) as WeekdayCode[]) || ["MO", "WE"]
  )
  const [recMonthlyKind, setRecMonthlyKind] = useState<"day" | "nth_weekday" | "last_day">(
    parsedExistingRule?.byMonthDay === -1
      ? "last_day"
      : parsedExistingRule?.byDay?.length
        ? "nth_weekday"
        : "day"
  )
  const [recMonthlyOrdinal, setRecMonthlyOrdinal] = useState<number>(2)
  const [recMonthlyWeekday, setRecMonthlyWeekday] = useState<WeekdayCode>("TU")
  const [recEndMode, setRecEndMode] = useState<"never" | "count" | "until">(
    parsedExistingRule?.count ? "count" : parsedExistingRule?.until ? "until" : "never"
  )
  const [recCount, setRecCount] = useState(parsedExistingRule?.count || 8)
  const [recUntil, setRecUntil] = useState(parsedExistingRule?.until || "2027-03-31")
  const [editScope, setEditScope] = useState<RecurrenceEditScope>("all")

  // Kaynaklar & Müsaitlik
  const [selectedResourceIds, setSelectedResourceIds] = useState<string[]>(
    editingEvent?.resourceIds || (initialDraft?.resourceId ? [initialDraft.resourceId] : [])
  )
  const [resourceAvail, setResourceAvail] = useState<
    Record<string, { available: boolean; busyCount: number }>
  >({})

  // Katılımcılar
  const [attendees, setAttendees] = useState<
    Array<{ userId: string | null; email: string | null; displayName: string; role: "required" | "optional" }>
  >(
    (editingEvent?.attendees || []).map((a) => ({
      userId: a.userId,
      email: a.email,
      displayName: a.displayName || a.email || "Katılımcı",
      role: a.role,
    }))
  )
  const [externalEmail, setExternalEmail] = useState("")

  // İlişkili kayıt
  const [relatedRecord, setRelatedRecord] = useState<CalendarRelatedSummary | null>(
    editingEvent?.relatedRecord || null
  )
  const [recordPickerOpen, setRecordPickerOpen] = useState(false)
  const [recordQuery, setRecordQuery] = useState("")
  const [recordTypeFilter, setRecordTypeFilter] = useState("")
  const [recordTypes, setRecordTypes] = useState<Array<{ type: string; label: string }>>([])
  const [recordItems, setRecordItems] = useState<CalendarRelatedSummary[]>([])

  // Ekler (mevcut /api/upload)
  const [attachments, setAttachments] = useState<CalendarAttachmentDTO[]>(
    editingEvent?.attachments || []
  )
  const [uploading, setUploading] = useState(false)

  // Çakışma kontrolü & kaydetme
  const [conflictResult, setConflictResult] = useState<ConflictCheckResult | null>(null)
  const [checkingConflicts, setCheckingConflicts] = useState(false)
  const [saving, setSaving] = useState(false)

  // Parça 2: Şablon, Müsaitlik Asistanı, Çoklu Hatırlatıcı, Hazırlık Notu
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(initialTemplate?.id || "")
  const [showAvailability, setShowAvailability] = useState(false)
  const [prepNote, setPrepNote] = useState(editingEvent?.prepNote || "")
  const [reminders, setReminders] = useState<Array<{ minutesBefore: number; channels: CalendarReminderChannel[] }>>([
    { minutesBefore: 15, channels: ["in_app"] },
  ])
  const [templateAgendaItems, setTemplateAgendaItems] = useState<Array<{ title: string; durationMinutes: number }>>([])

  const applyTemplate = (tpl: CalendarMeetingTemplateDTO) => {
    const vars = {
      "müşteri": relatedRecord?.title || "Müşteri",
      tarih: startDateYmd,
    }
    setSelectedTemplateId(tpl.id)
    setTitle(renderMeetingTemplateVariables(tpl.defaultTitle, vars))
    if (tpl.categoryId) setCategoryId(tpl.categoryId)
    if (tpl.defaultResourceIds.length > 0) setSelectedResourceIds(tpl.defaultResourceIds)
    if (tpl.descriptionTemplate) {
      setDescription(renderMeetingTemplateVariables(tpl.descriptionTemplate, vars))
    }
    if (tpl.defaultReminders.length > 0) setReminders(tpl.defaultReminders)
    if (tpl.agendaItems.length > 0) setTemplateAgendaItems(tpl.agendaItems)
    // Bitiş saatini şablon süresine göre ayarla
    const r = computeIsoRange()
    const nextEnd = new Date(new Date(r.startDate).getTime() + tpl.durationMinutes * 60000)
    setEndHm(getTimeHmInTimezone(nextEnd, timezone))
    setEndDateYmd(getYmdInTimezone(nextEnd, timezone))
    toast.success(`"${tpl.name}" şablonu uygulandı.`)
  }

  useEffect(() => {
    if (initialTemplate && !isEdit) {
      applyTemplate(initialTemplate)
    }
  }, [initialTemplate?.id])

  const computeIsoRange = () => {
    if (allDay) {
      return {
        startDate: `${startDateYmd}T00:00:00.000Z`,
        endDate: `${endDateYmd >= startDateYmd ? endDateYmd : startDateYmd}T23:59:59.000Z`,
      }
    }
    const sp = parseYmd(startDateYmd)
    const ep = parseYmd(endDateYmd) || sp
    if (!sp || !ep) {
      return { startDate: initialStart, endDate: initialEnd }
    }
    const [sh, sm] = startHm.split(":").map((n) => parseInt(n || "0", 10))
    const [eh, em] = endHm.split(":").map((n) => parseInt(n || "0", 10))
    const sUtc = zonedLocalToUtc(
      { year: sp.year, month: sp.month, day: sp.day, hour: sh, minute: sm },
      timezone
    )
    let eUtc = zonedLocalToUtc(
      { year: ep.year, month: ep.month, day: ep.day, hour: eh, minute: em },
      timezone
    )
    if (eUtc.getTime() <= sUtc.getTime()) {
      eUtc = new Date(sUtc.getTime() + 3600000)
    }
    return { startDate: sUtc.toISOString(), endDate: eUtc.toISOString() }
  }

  const buildRecurrenceRuleString = (): string | null => {
    if (recMode === "none") return null
    const rule: Parameters<typeof serializeRRule>[0] = {
      freq: recMode,
      interval: Math.max(1, recInterval),
    }
    if (recMode === "WEEKLY" && recByDay.length > 0) {
      rule.byDay = recByDay
    }
    if (recMode === "MONTHLY") {
      if (recMonthlyKind === "last_day") rule.byMonthDay = -1
      else if (recMonthlyKind === "nth_weekday") rule.byDay = [`${recMonthlyOrdinal}${recMonthlyWeekday}`]
      else {
        const sp = parseYmd(startDateYmd)
        if (sp) rule.byMonthDay = sp.day
      }
    }
    if (recEndMode === "count") rule.count = Math.max(1, recCount)
    else if (recEndMode === "until" && recUntil) rule.until = recUntil
    return serializeRRule(rule)
  }

  // Canlı kaynak müsaitliği + sunucu çakışma kontrolü (debounced)
  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      const range = computeIsoRange()
      setCheckingConflicts(true)
      try {
        const masterId = editingEvent?.masterEventId || editingEvent?.id?.replace(/^appointment-/, "")
        const [confRes, resAvailRes] = await Promise.all([
          fetch("/api/calendar/events/check-conflicts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              branchId,
              excludeEventId: masterId,
              occurrenceDate: editingEvent?.occurrenceDate,
              startDate: range.startDate,
              endDate: range.endDate,
              allDay,
              allDayStartDate: allDay ? startDateYmd : null,
              allDayEndDate: allDay ? endDateYmd : null,
              timezone,
              busyStatus,
              ownerId,
              attendeeUserIds: attendees.map((a) => a.userId).filter(Boolean),
              resourceIds: selectedResourceIds,
            }),
          }),
          fetch(
            `/api/calendar/resources?branchId=${encodeURIComponent(branchId)}&from=${encodeURIComponent(
              range.startDate
            )}&to=${encodeURIComponent(range.endDate)}${masterId ? `&excludeEventId=${encodeURIComponent(masterId)}` : ""}`
          ),
        ])
        if (!active) return
        if (confRes.ok) {
          setConflictResult(await confRes.json())
        }
        if (resAvailRes.ok) {
          const json = await resAvailRes.json()
          if (json.availabilityById) setResourceAvail(json.availabilityById)
        }
      } finally {
        if (active) setCheckingConflicts(false)
      }
    }, 250)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [
    open,
    startDateYmd,
    endDateYmd,
    startHm,
    endHm,
    allDay,
    timezone,
    busyStatus,
    ownerId,
    selectedResourceIds.join(","),
    attendees.map((a) => a.userId || a.email).join(","),
  ])

  // İlişkili kayıt araması
  useEffect(() => {
    if (!recordPickerOpen) return
    let active = true
    const timer = setTimeout(async () => {
      const qs = new URLSearchParams()
      if (recordQuery.trim()) qs.set("q", recordQuery.trim())
      if (recordTypeFilter) qs.set("type", recordTypeFilter)
      const res = await fetch(`/api/calendar/records/picker?${qs.toString()}`)
      if (!res.ok || !active) return
      const json = await res.json()
      if (Array.isArray(json.types)) setRecordTypes(json.types)
      if (Array.isArray(json.items)) setRecordItems(json.items)
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [recordPickerOpen, recordQuery, recordTypeFilter])

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const fd = new FormData()
      Array.from(files).forEach((f) => fd.append("files", f))
      const res = await fetch("/api/upload", { method: "POST", body: fd })
      if (!res.ok) throw new Error("Yükleme başarısız")
      const json = await res.json()
      const urls: string[] = Array.isArray(json.urls) ? json.urls : []
      const newItems: CalendarAttachmentDTO[] = urls.map((url, idx) => ({
        name: files[idx]?.name || url.split("/").pop() || "dosya",
        url,
        size: files[idx]?.size,
        mimeType: files[idx]?.type,
      }))
      setAttachments((prev) => [...prev, ...newItems])
      toast.success(`${newItems.length} dosya eklendi.`)
    } catch {
      toast.error("Dosya yüklenemedi.")
    } finally {
      setUploading(false)
    }
  }

  const applySuggestedSlot = (startIso: string, endIso: string) => {
    setAllDay(false)
    setStartDateYmd(getYmdInTimezone(startIso, timezone))
    setEndDateYmd(getYmdInTimezone(endIso, timezone))
    setStartHm(getTimeHmInTimezone(startIso, timezone))
    setEndHm(getTimeHmInTimezone(endIso, timezone))
    toast.success("Önerilen müsait saat uygulandı.")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.error("Etkinlik başlığı zorunludur.")
      return
    }
    setSaving(true)
    try {
      const range = computeIsoRange()
      const rrule = buildRecurrenceRuleString()
      const payload = {
        branchId,
        title: title.trim(),
        description: description.trim() || null,
        startDate: range.startDate,
        endDate: range.endDate,
        allDay,
        allDayStartDate: allDay ? startDateYmd : null,
        allDayEndDate: allDay ? (endDateYmd >= startDateYmd ? endDateYmd : startDateYmd) : null,
        timezone,
        location: location.trim() || null,
        videoUrl: videoUrl.trim() || null,
        categoryId: categoryId || null,
        priority,
        status,
        visibility,
        busyStatus,
        ownerId: ownerId || actorUserId,
        relatedType: relatedRecord?.recordType || null,
        relatedId: relatedRecord?.recordId || null,
        customerId: relatedRecord?.recordType === "customer" ? relatedRecord.recordId : null,
        customerName: relatedRecord?.recordType === "customer" ? relatedRecord.title : null,
        recurrenceRule: rrule,
        attachments,
        attendees: attendees.map((a) => ({
          userId: a.userId,
          email: a.email,
          displayName: a.displayName,
          role: a.role,
        })),
        resourceIds: selectedResourceIds,
        prepNote: prepNote.trim() || null,
        templateId: selectedTemplateId || null,
        reminders,
        ...(templateAgendaItems.length > 0 && !isEdit ? { agendaItems: templateAgendaItems } : {}),
        ...(isEdit && editingEvent?.isRecurring
          ? { scope: editScope, occurrenceDate: editingEvent.occurrenceDate }
          : {}),
      }

      const masterId = editingEvent?.masterEventId || editingEvent?.id?.replace(/^appointment-/, "")

      // Çevrimdışıysa yerel taslak kuyruğuna al (clientSyncId ile çift kayıt engelli)
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        enqueueCalendarOfflineMutation({
          action: isEdit ? "update" : "create",
          targetEventId: isEdit ? masterId : null,
          baseVersion: editingEvent?.version ?? null,
          payload,
        })
        toast.info("Çevrimdışı mod: değişiklik yerel kuyruğa kaydedildi, bağlantı gelince eşitlenecek.")
        onSaved()
        onClose()
        return
      }

      const url = isEdit ? `/api/calendar/events/${encodeURIComponent(masterId!)}` : "/api/calendar/events"
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        if (json.conflictResult) setConflictResult(json.conflictResult)
        toast.error(json.error || "Etkinlik kaydedilemedi.")
        return
      }
      toast.success(
        json.event?.approvalStatus === "pending_approval"
          ? "Etkinlik oluşturuldu ve yönetici/kaynak onayına gönderildi."
          : isEdit
            ? "Etkinlik güncellendi."
            : "Etkinlik oluşturuldu."
      )
      onSaved()
      onClose()
    } catch {
      const masterId = editingEvent?.masterEventId || editingEvent?.id?.replace(/^appointment-/, "")
      enqueueCalendarOfflineMutation({
        action: isEdit ? "update" : "create",
        targetEventId: isEdit ? masterId : null,
        baseVersion: editingEvent?.version ?? null,
        payload: {
          branchId,
          title: title.trim(),
          startDate: computeIsoRange().startDate,
          endDate: computeIsoRange().endDate,
          allDay,
          timezone,
          categoryId: categoryId || null,
          location: location.trim() || null,
          description: description.trim() || null,
          resourceIds: selectedResourceIds,
        },
      })
      toast.warning("Sunucuya ulaşılamadı — taslak çevrimdışı kuyruğa alındı.")
      onSaved()
      onClose()
    } finally {
      setSaving(false)
    }
  }

  if (!open) return null

  const rulePreview = describeRRuleTr(buildRecurrenceRuleString())

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />

      <form
        onSubmit={handleSubmit}
        className={`relative z-10 flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)] sm:rounded-2xl ${
          mode === "quick" ? "sm:max-w-lg" : "sm:max-w-2xl"
        }`}
      >
        {/* Başlık */}
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-[var(--brand)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">
              {isEdit
                ? "Etkinliği Düzenle"
                : mode === "quick"
                  ? "Hızlı Etkinlik Oluştur"
                  : "Yeni Takvim Etkinliği"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {mode === "quick" && onSwitchToFull && (
              <button
                type="button"
                onClick={onSwitchToFull}
                className="rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--brand)] hover:opacity-90"
              >
                Ayrıntılı formda aç
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Gövde */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {/* Toplantı Şablonundan Tek Tıkla Doldur */}
          {!isEdit && templates.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-[var(--text-2)]">
                <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
                Şablon Uygula:
              </span>
              <select
                value={selectedTemplateId}
                onChange={(e) => {
                  const found = templates.find((t) => t.id === e.target.value)
                  if (found) applyTemplate(found)
                }}
                className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs"
              >
                <option value="">Şablon seçin (opsiyonel)...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.durationMinutes} dk)
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Başlık Alanı */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--text)]">Başlık *</label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn: Ziraat Bankası Q1 Bütçe Sunumu"
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--brand)] focus:ring-2 focus:ring-[var(--brand-soft)]"
            />
          </div>

          {/* Tekrarlı Düzenleme Kapsamı */}
          {isEdit && editingEvent?.isRecurring && (
            <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3">
              <div className="mb-1.5 text-xs font-semibold text-[var(--brand)]">
                Bu tekrarlı bir etkinliktir — hangi oluşumlar güncellensin?
              </div>
              <div className="flex flex-wrap gap-2">
                {[
                  { v: "single" as const, label: "Yalnızca bu oluşum" },
                  { v: "this_and_following" as const, label: "Bu ve sonrakiler" },
                  { v: "all" as const, label: "Tüm seri" },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setEditScope(opt.v)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                      editScope === opt.v
                        ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                        : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Tarih, Saat, Tüm Gün, Zaman Dilimi */}
          <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text)]">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--brand)]"
                />
                Tüm gün etkinliği
              </label>

              {mode === "full" && (
                <div className="flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <select
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                  >
                    {COMMON_TIMEZONES.map((z) => (
                      <option key={z.value} value={z.value}>
                        {z.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {!allDay && (
                <button
                  type="button"
                  onClick={() => setShowAvailability((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)]"
                >
                  <Sparkles className="h-3 w-3" />
                  {showAvailability ? "Müsaitlik Asistanını Gizle" : "Müsait Zaman Bul"}
                </button>
              )}
            </div>

            {showAvailability && !allDay && (
              <CalendarAvailabilityPanel
                branchId={branchId}
                startYmd={startDateYmd}
                durationMinutes={Math.max(
                  15,
                  Math.round(
                    (new Date(computeIsoRange().endDate).getTime() -
                      new Date(computeIsoRange().startDate).getTime()) /
                      60000
                  )
                )}
                viewerTimezone={timezone}
                participantUserIds={Array.from(
                  new Set([ownerId, ...attendees.map((a) => a.userId)].filter((x): x is string => Boolean(x)))
                )}
                resourceIds={selectedResourceIds}
                excludeEventId={editingEvent?.masterEventId}
                onApplySlot={applySuggestedSlot}
              />
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Başlangıç Tarihi
                </label>
                <input
                  type="date"
                  value={startDateYmd}
                  onChange={(e) => {
                    setStartDateYmd(e.target.value)
                    if (e.target.value > endDateYmd) setEndDateYmd(e.target.value)
                  }}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                />
              </div>

              {!allDay && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Başlangıç Saati
                  </label>
                  <input
                    type="time"
                    value={startHm}
                    onChange={(e) => setStartHm(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                  Bitiş Tarihi
                </label>
                <input
                  type="date"
                  value={endDateYmd}
                  min={startDateYmd}
                  onChange={(e) => setEndDateYmd(e.target.value)}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                />
              </div>

              {!allDay && (
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Bitiş Saati
                  </label>
                  <input
                    type="time"
                    value={endHm}
                    onChange={(e) => setEndHm(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Canlı Çakışma ve Alternatif Öneri Kutusu */}
          {conflictResult && (conflictResult.hasBlockingConflict || conflictResult.hasWarnings) && (
            <div
              className={`rounded-xl border p-3 text-xs ${
                conflictResult.hasBlockingConflict
                  ? "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]"
                  : "border-[var(--warn-fill)] bg-[var(--warn-soft)] text-[var(--warn)]"
              }`}
            >
              <div className="mb-1 flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {conflictResult.hasBlockingConflict
                  ? "Kaynak çakışması — kayıt için farklı saat veya kaynak seçin"
                  : "Planlama uyarıları"}
                {checkingConflicts && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin" />}
              </div>
              <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                {conflictResult.conflicts.map((c, idx) => (
                  <li key={idx}>{c.message}</li>
                ))}
              </ul>
              {conflictResult.suggestions.length > 0 && (
                <div className="mt-2 border-t border-current/20 pt-2">
                  <div className="mb-1 text-[11px] font-semibold">Önerilen müsait saatler:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {conflictResult.suggestions.map((sug, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => applySuggestedSlot(sug.startDate, sug.endDate)}
                        className="rounded-lg border border-current/30 bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text)] hover:bg-[var(--brand-soft)]"
                      >
                        <Clock className="mr-1 inline h-3 w-3" />
                        {sug.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Kategori ve Kaynak (Hızlı + Ayrıntılı) */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">Kategori</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
              >
                <option value="">Kategorisiz</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.scope === "personal" ? "(Kişisel)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--text)]">
                Sorumlu / Takvim Sahibi
              </label>
              <select
                value={ownerId}
                onChange={(e) => setOwnerId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName} {u.id === actorUserId ? "(Ben)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Kaynak Seçimi (Müsaitlik Göstererek) */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
              <Building2 className="h-3.5 w-3.5 text-[var(--brand)]" />
              Kaynak Rezervasyonu (Oda / Araç / Ekipman)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {resources.map((res) => {
                const selected = selectedResourceIds.includes(res.id)
                const avail = resourceAvail[res.id]
                const busy = avail && !avail.available
                return (
                  <button
                    key={res.id}
                    type="button"
                    onClick={() =>
                      setSelectedResourceIds((prev) =>
                        prev.includes(res.id) ? prev.filter((x) => x !== res.id) : [...prev, res.id]
                      )
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                      selected
                        ? busy
                          ? "border-[var(--bad)] bg-[var(--bad-soft)] font-semibold text-[var(--bad)]"
                          : "border-[var(--brand)] bg-[var(--brand-soft)] font-semibold text-[var(--brand)]"
                        : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={getDotStyle(res.colorKey)} />
                    <span>{res.name}</span>
                    {avail && (
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                          avail.available
                            ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                            : "bg-[var(--bad-soft)] text-[var(--bad)]"
                        }`}
                      >
                        {avail.available ? "Müsait" : "Dolu"}
                      </span>
                    )}
                    {selected && <Check className="h-3 w-3" />}
                  </button>
                )
              })}
              {resources.length === 0 && (
                <span className="text-xs text-[var(--text-muted)]">Tanımlı kaynak yok.</span>
              )}
            </div>
          </div>

          {/* Ayrıntılı Form Alanları */}
          {mode === "full" && (
            <>
              {/* Tekrar Kuralları */}
              <div className="space-y-2.5 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Repeat className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Tekrar Kuralı
                  </span>
                  <span className="text-[11px] font-medium text-[var(--brand)]">{rulePreview}</span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <select
                    value={recMode}
                    onChange={(e) => setRecMode(e.target.value as "none" | RecurrenceFreq)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    <option value="none">Tekrarlanmaz</option>
                    <option value="DAILY">Günlük</option>
                    <option value="WEEKLY">Haftalık</option>
                    <option value="MONTHLY">Aylık</option>
                    <option value="YEARLY">Yıllık</option>
                  </select>

                  {recMode !== "none" && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-[var(--text-muted)]">Her</span>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        value={recInterval}
                        onChange={(e) => setRecInterval(Math.max(1, parseInt(e.target.value || "1", 10)))}
                        className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                      />
                    </div>
                  )}

                  {recMode !== "none" && (
                    <select
                      value={recEndMode}
                      onChange={(e) => setRecEndMode(e.target.value as "never" | "count" | "until")}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="never">Süresiz</option>
                      <option value="count">Tekrar sayısı ile</option>
                      <option value="until">Bitiş tarihine kadar</option>
                    </select>
                  )}
                </div>

                {recMode === "WEEKLY" && (
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_CHIPS.map((w) => {
                      const active = recByDay.includes(w.code)
                      return (
                        <button
                          key={w.code}
                          type="button"
                          onClick={() =>
                            setRecByDay((prev) =>
                              prev.includes(w.code)
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== w.code)
                                  : prev
                                : [...prev, w.code]
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
                            active
                              ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                              : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                          }`}
                        >
                          {w.label}
                        </button>
                      )
                    })}
                  </div>
                )}

                {recMode === "MONTHLY" && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={recMonthlyKind}
                      onChange={(e) => setRecMonthlyKind(e.target.value as any)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      <option value="day">Ayın aynı günü</option>
                      <option value="nth_weekday">Ayın N. haftanın günü</option>
                      <option value="last_day">Ayın son günü</option>
                    </select>
                    {recMonthlyKind === "nth_weekday" && (
                      <>
                        <select
                          value={recMonthlyOrdinal}
                          onChange={(e) => setRecMonthlyOrdinal(parseInt(e.target.value, 10))}
                          className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                        >
                          <option value={1}>1.</option>
                          <option value={2}>2.</option>
                          <option value={3}>3.</option>
                          <option value={4}>4.</option>
                          <option value={-1}>Son</option>
                        </select>
                        <select
                          value={recMonthlyWeekday}
                          onChange={(e) => setRecMonthlyWeekday(e.target.value as WeekdayCode)}
                          className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                        >
                          {WEEKDAY_CHIPS.map((w) => (
                            <option key={w.code} value={w.code}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </>
                    )}
                  </div>
                )}

                {recMode !== "none" && recEndMode === "count" && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">Toplam oluşum adedi:</span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={recCount}
                      onChange={(e) => setRecCount(Math.max(1, parseInt(e.target.value || "1", 10)))}
                      className="w-20 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                    />
                  </div>
                )}

                {recMode !== "none" && recEndMode === "until" && (
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-[var(--text-muted)]">Son tekrar tarihi:</span>
                    <input
                      type="date"
                      value={recUntil}
                      min={startDateYmd}
                      onChange={(e) => setRecUntil(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                    />
                  </div>
                )}
              </div>

              {/* Konum ve Video Bağlantısı */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--text)]">
                    <MapPin className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Konum / Adres
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Örn: Levent Merkez Ofis Kat 4"
                      className="min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                    />
                    {location.trim() && (
                      <a
                        href={`https://maps.google.com/?q=${encodeURIComponent(location.trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Haritada aç"
                        className="inline-flex items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--bg)] px-2.5 text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-[var(--text)]">
                    <Video className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Video Toplantı Bağlantısı
                  </label>
                  <input
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://meet.google.com/... veya toplantı linki"
                    className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                  />
                </div>
              </div>

              {/* Öncelik, Durum, Görünürlük, Meşguliyet */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Öncelik
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as CalendarEventPriority)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-xs text-[var(--text)]"
                  >
                    {(Object.keys(CALENDAR_PRIORITY_META) as CalendarEventPriority[]).map((p) => (
                      <option key={p} value={p}>
                        {CALENDAR_PRIORITY_META[p].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Durum
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as CalendarEventStatus)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-xs text-[var(--text)]"
                  >
                    {(Object.keys(CALENDAR_STATUS_META) as CalendarEventStatus[]).map((s) => (
                      <option key={s} value={s}>
                        {CALENDAR_STATUS_META[s].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Görünürlük
                  </label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as CalendarEventVisibility)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-xs text-[var(--text)]"
                  >
                    {(Object.keys(CALENDAR_VISIBILITY_META) as CalendarEventVisibility[]).map((v) => (
                      <option key={v} value={v}>
                        {CALENDAR_VISIBILITY_META[v].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                    Meşguliyet
                  </label>
                  <select
                    value={busyStatus}
                    onChange={(e) => setBusyStatus(e.target.value as CalendarBusyStatus)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-xs text-[var(--text)]"
                  >
                    {(Object.keys(CALENDAR_BUSY_META) as CalendarBusyStatus[]).map((b) => (
                      <option key={b} value={b}>
                        {CALENDAR_BUSY_META[b].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Katılımcılar (İç Kullanıcı + Dış E-posta) */}
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                  <Users className="h-3.5 w-3.5 text-[var(--brand)]" />
                  Katılımcılar ({attendees.length})
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const uid = e.target.value
                      if (!uid) return
                      const u = users.find((x) => x.id === uid)
                      if (u && !attendees.some((a) => a.userId === u.id)) {
                        setAttendees((prev) => [
                          ...prev,
                          { userId: u.id, email: u.email, displayName: u.fullName, role: "required" },
                        ])
                      }
                      e.target.value = ""
                    }}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    <option value="">+ Ekip üyesi ekle...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} {u.department ? `(${u.department})` : ""}
                      </option>
                    ))}
                  </select>

                  <div className="flex gap-1.5">
                    <input
                      type="email"
                      value={externalEmail}
                      onChange={(e) => setExternalEmail(e.target.value)}
                      placeholder="Dış katılımcı e-posta..."
                      className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const mail = externalEmail.trim()
                        if (!mail || !mail.includes("@")) return
                        if (!attendees.some((a) => a.email === mail)) {
                          setAttendees((prev) => [
                            ...prev,
                            { userId: null, email: mail, displayName: mail, role: "optional" },
                          ])
                        }
                        setExternalEmail("")
                      }}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {attendees.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {attendees.map((att, idx) => (
                      <div
                        key={att.userId || att.email || idx}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px]"
                      >
                        <span className="font-medium text-[var(--text)]">{att.displayName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setAttendees((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, role: x.role === "required" ? "optional" : "required" }
                                  : x
                              )
                            )
                          }
                          className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-2)]"
                        >
                          {att.role === "required" ? "Zorunlu" : "İsteğe bağlı"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAttendees((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* İlişkili ERP Kaydı Seçici */}
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Link2 className="h-3.5 w-3.5 text-[var(--brand)]" />
                    İlişkili ERP Kaydı
                  </span>
                  <button
                    type="button"
                    onClick={() => setRecordPickerOpen((v) => !v)}
                    className="text-xs font-medium text-[var(--brand)] hover:underline"
                  >
                    {relatedRecord ? "Değiştir" : "Kayıt Seç"}
                  </button>
                </div>

                {relatedRecord && (
                  <div className="flex items-center justify-between rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 text-xs text-[var(--brand)]">
                    <div className="truncate">
                      <span className="font-semibold">{relatedRecord.typeLabel}:</span>{" "}
                      {relatedRecord.title}
                    </div>
                    <button
                      type="button"
                      onClick={() => setRelatedRecord(null)}
                      className="ml-2 rounded p-0.5 hover:bg-[var(--brand-soft-2)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {recordPickerOpen && (
                  <div className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
                    <div className="flex gap-1.5">
                      <select
                        value={recordTypeFilter}
                        onChange={(e) => setRecordTypeFilter(e.target.value)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs text-[var(--text)]"
                      >
                        <option value="">Tüm Türler</option>
                        {recordTypes.map((rt) => (
                          <option key={rt.type} value={rt.type}>
                            {rt.label}
                          </option>
                        ))}
                      </select>
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                        <input
                          type="text"
                          value={recordQuery}
                          onChange={(e) => setRecordQuery(e.target.value)}
                          placeholder="Müşteri, sipariş, teklif, fatura, araç, görev ara..."
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] py-1 pl-7 pr-2 text-xs text-[var(--text)]"
                        />
                      </div>
                    </div>
                    <div className="max-h-36 space-y-1 overflow-y-auto">
                      {recordItems.map((it) => (
                        <button
                          key={`${it.recordType}-${it.recordId}`}
                          type="button"
                          onClick={() => {
                            setRelatedRecord({ ...it, exists: true })
                            setRecordPickerOpen(false)
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-xs hover:bg-[var(--muted-bg)]"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[var(--brand)]">{it.typeLabel}</span>{" "}
                            <span className="text-[var(--text)]">{it.title}</span>
                          </div>
                          {it.subtitle && (
                            <span className="ml-2 shrink-0 text-[10px] text-[var(--text-muted)]">
                              {it.subtitle}
                            </span>
                          )}
                        </button>
                      ))}
                      {recordItems.length === 0 && (
                        <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
                          Eşleşen kayıt bulunamadı.
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Çoklu Hatırlatıcılar & Hazırlık Notu */}
              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)]/50 p-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Bell className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Hatırlatıcılar ({reminders.length})
                  </span>
                  {reminders.length < 5 && (
                    <button
                      type="button"
                      onClick={() =>
                        setReminders((prev) => [...prev, { minutesBefore: 30, channels: ["in_app"] }])
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)] hover:underline"
                    >
                      <Plus className="h-3 w-3" /> Hatırlatıcı Ekle
                    </button>
                  )}
                </div>
                <div className="space-y-1.5">
                  {reminders.map((rem, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg bg-[var(--bg)] p-2 text-xs">
                      <select
                        value={rem.minutesBefore}
                        onChange={(e) =>
                          setReminders((prev) =>
                            prev.map((r, i) =>
                              i === idx ? { ...r, minutesBefore: parseInt(e.target.value, 10) } : r
                            )
                          )
                        }
                        className="rounded border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs"
                      >
                        {REMINDER_PRESET_MINUTES.map((pm) => (
                          <option key={pm.minutes} value={pm.minutes}>
                            {pm.label}
                          </option>
                        ))}
                      </select>
                      {(
                        [
                          { id: "in_app" as const, label: "Uygulama İçi", show: true },
                          { id: "web_push" as const, label: "Web Push", show: true },
                          { id: "email" as const, label: "E-posta", show: emailConfigured },
                          { id: "sms" as const, label: "SMS", show: smsConfigured },
                        ].filter((c) => c.show)
                      ).map((ch) => {
                        const active = rem.channels.includes(ch.id)
                        return (
                          <button
                            key={ch.id}
                            type="button"
                            onClick={() =>
                              setReminders((prev) =>
                                prev.map((r, i) => {
                                  if (i !== idx) return r
                                  const nextCh = active
                                    ? r.channels.length > 1
                                      ? r.channels.filter((x) => x !== ch.id)
                                      : r.channels
                                    : [...r.channels, ch.id]
                                  return { ...r, channels: nextCh }
                                })
                              )
                            }
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                              active
                                ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                                : "border-[var(--line)] text-[var(--text-muted)]"
                            }`}
                          >
                            {ch.label}
                          </button>
                        )
                      })}
                      <button
                        type="button"
                        onClick={() => setReminders((prev) => prev.filter((_, i) => i !== idx))}
                        className="ml-auto text-[var(--text-muted)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <input
                  type="text"
                  value={prepNote}
                  onChange={(e) => setPrepNote(e.target.value)}
                  placeholder="Toplantı öncesi hazırlık notu (opsiyonel)..."
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                />
              </div>

              {/* Açıklama */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-[var(--text)]">Açıklama</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Gündem, notlar veya hazırlık bilgileri..."
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                />
              </div>

              {/* Ekler (Mevcut /api/upload altyapısı) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Paperclip className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Dosya Ekleri ({attachments.length})
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]">
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    Dosya Ekle
                    <input
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFileUpload(e.target.files)}
                    />
                  </label>
                </div>
                {attachments.length > 0 && (
                  <div className="space-y-1">
                    {attachments.map((att, idx) => (
                      <div
                        key={att.url + idx}
                        className="flex items-center justify-between rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs"
                      >
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-[var(--brand)] hover:underline"
                        >
                          {att.name}
                        </a>
                        <button
                          type="button"
                          onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                          className="ml-2 text-[var(--text-muted)] hover:text-[var(--bad)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Alt Çubuk */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--line)] bg-[var(--page)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          >
            İptal
          </button>
          <button
            type="submit"
            disabled={saving || Boolean(conflictResult?.hasBlockingConflict)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {isEdit ? "Değişiklikleri Kaydet" : "Etkinliği Oluştur"}
          </button>
        </div>
      </form>
    </div>
  )
}
