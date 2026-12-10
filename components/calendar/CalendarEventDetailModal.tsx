"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Paperclip,
  Repeat,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { isValidLinkableRecordType } from "@/lib/notes-tasks/constants"
import type { LinkableRecordType } from "@/lib/notes-tasks/types"
import { RecordNotesPanel } from "@/components/notes/RecordNotesPanel"
import { RecordTasksPanel } from "@/components/tasks-workspace/RecordTasksPanel"
import type {
  CalendarEventOccurrence,
  CalendarUserSummary,
  RecurrenceEditScope,
} from "@/lib/calendar/pure/types"
import type { CalendarShareDTO } from "@/lib/calendar/pure/part2Types"
import { CalendarEventPart2Sections } from "./CalendarEventPart2Sections"
import {
  CALENDAR_BUSY_META,
  CALENDAR_PRIORITY_META,
  CALENDAR_STATUS_META,
  CALENDAR_VISIBILITY_META,
} from "@/lib/calendar/pure/palette"
import {
  formatLongDateTr,
  formatSecondaryTimezoneBadge,
  formatTimeRangeInTimezone,
  getYmdInTimezone,
} from "@/lib/calendar/pure/timezone"
import { describeRRuleTr } from "@/lib/calendar/pure/recurrence"
import { CalendarCategoryIcon, getEventCardStyles } from "./CalendarIcon"

interface CalendarEventDetailModalProps {
  event: CalendarEventOccurrence | null
  userTimezone: string
  actorUserId?: string
  users?: CalendarUserSummary[]
  shares?: CalendarShareDTO[]
  onClose: () => void
  onEdit: (ev: CalendarEventOccurrence) => void
  onOpenMeetingNote: (ev: CalendarEventOccurrence) => void
  onQuickShift: (ev: CalendarEventOccurrence, deltaMinutes: number, resizeEndOnly?: boolean) => Promise<void>
  onDeleted: () => void
}

export function CalendarEventDetailModal({
  event,
  userTimezone,
  actorUserId = "user-admin",
  users = [],
  shares = [],
  onClose,
  onEdit,
  onOpenMeetingNote,
  onQuickShift,
  onDeleted,
}: CalendarEventDetailModalProps) {
  const [hydrated, setHydrated] = useState<CalendarEventOccurrence | null>(event)
  const [deleting, setDeleting] = useState(false)
  const [deleteScopeOpen, setDeleteScopeOpen] = useState(false)
  const [showRelatedContext, setShowRelatedContext] = useState(false)

  useEffect(() => {
    setHydrated(event)
    setDeleteScopeOpen(false)
    setShowRelatedContext(false)
    if (!event || event.type !== "appointment" || event.isMaskedPrivate) return
    const masterId = event.masterEventId || event.id.replace(/^appointment-/, "")
    let active = true
    fetch(`/api/calendar/events/${encodeURIComponent(masterId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((detail) => {
        if (!active || !detail) return
        setHydrated((prev) =>
          prev
            ? {
                ...prev,
                relatedRecord: detail.relatedRecord ?? prev.relatedRecord,
                attachments: detail.attachments ?? prev.attachments,
                attendees: detail.attendees ?? prev.attendees,
              }
            : detail
        )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [event])

  if (!hydrated) return null

  const ev = hydrated
  const startYmd = ev.allDay && ev.allDayStartDate
    ? ev.allDayStartDate
    : getYmdInTimezone(ev.date, userTimezone)
  const secondaryTz = formatSecondaryTimezoneBadge(ev.date, ev.timezone, userTimezone)
  const isAppointment = ev.type === "appointment"
  const canModify = Boolean(isAppointment && ev.canEdit && !ev.isMaskedPrivate)
  const supportsRecordPanels = Boolean(
    !ev.isMaskedPrivate &&
      ev.relatedType &&
      ev.relatedId &&
      isValidLinkableRecordType(ev.relatedType)
  )

  const executeDelete = async (scope: RecurrenceEditScope = "all") => {
    const masterId = ev.masterEventId || ev.id.replace(/^appointment-/, "")
    setDeleting(true)
    try {
      const qs = new URLSearchParams({ scope })
      if (ev.occurrenceDate) qs.set("occurrenceDate", ev.occurrenceDate)
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}?${qs.toString()}`, {
        method: "DELETE",
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || "Etkinlik silinemedi.")
        return
      }
      toast.success(
        scope === "single"
          ? "Seçili oluşum atlandı."
          : scope === "this_and_following"
            ? "Bu ve sonraki oluşumlar kaldırıldı."
            : "Etkinlik silindi."
      )
      onDeleted()
      onClose()
    } catch {
      toast.error("Silme işlemi sırasında hata oluştu.")
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)] sm:rounded-2xl">
        {/* Renk Şeridi & Başlık */}
        <div
          style={getEventCardStyles(ev.colorKey)}
          className="border-b border-l-4 px-5 py-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                {ev.isMaskedPrivate ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <CalendarCategoryIcon icon={ev.categoryIcon} className="h-3.5 w-3.5" />
                )}
                <span>{ev.categoryName || "Takvim Etkinliği"}</span>
                {ev.priority && !ev.isMaskedPrivate && (
                  <span className="rounded-full bg-[var(--bg)]/80 px-2 py-0.5 text-[10px]">
                    {CALENDAR_PRIORITY_META[ev.priority]?.label}
                  </span>
                )}
                {ev.status && !ev.isMaskedPrivate && (
                  <span className="rounded-full bg-[var(--bg)]/80 px-2 py-0.5 text-[10px]">
                    {CALENDAR_STATUS_META[ev.status as keyof typeof CALENDAR_STATUS_META]?.label || ev.status}
                  </span>
                )}
                {ev.approvalStatus === "pending_approval" && (
                  <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--warn)]">
                    Onay Bekliyor
                  </span>
                )}
                {ev.approvalStatus === "rejected" && (
                  <span className="rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--bad)]">
                    Reddedildi
                  </span>
                )}
                {ev.isAutoSynced && (
                  <span className="rounded-full bg-[var(--muted-bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-2)]">
                    Otomatik Modül Kaydı
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold leading-snug text-[var(--text)]">{ev.title}</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg)]/70 text-[var(--text-2)] hover:bg-[var(--bg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Detay İçeriği */}
        <div className="flex-1 space-y-3 overflow-y-auto p-5 text-xs text-[var(--text-2)]">
          {/* Tarih & Saat & Zaman Dilimi */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3">
            <Clock className="h-4 w-4 shrink-0 text-[var(--brand)]" />
            <div className="flex-1">
              <div className="font-semibold text-[var(--text)]">{formatLongDateTr(startYmd)}</div>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px]">
                <span>{formatTimeRangeInTimezone(ev.date, ev.endDate, userTimezone, ev.allDay)}</span>
                {secondaryTz && !ev.isMaskedPrivate && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 font-semibold text-[var(--brand)]">
                    <Globe className="h-3 w-3" />
                    {secondaryTz}
                  </span>
                )}
              </div>
            </div>
          </div>

          {ev.isMaskedPrivate ? (
            <div className="rounded-xl border border-[var(--line)] bg-[var(--muted-bg)] p-3 text-center text-xs text-[var(--text-muted)]">
              <Lock className="mx-auto mb-1.5 h-5 w-5" />
              Bu etkinlik <strong>Özel</strong> olarak işaretlenmiştir. Yalnızca meşgul zaman bloğu görüntülenir.
            </div>
          ) : (
            <>
              {/* Tekrar Bilgisi */}
              {ev.recurrenceRule && (
                <div className="flex items-center gap-2">
                  <Repeat className="h-4 w-4 shrink-0 text-[var(--brand)]" />
                  <span>{describeRRuleTr(ev.recurrenceRule)}</span>
                  {ev.isException && (
                    <span className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                      Tekil değişiklik
                    </span>
                  )}
                </div>
              )}

              {/* Konum */}
              {ev.location && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    <span>{ev.location}</span>
                  </div>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(ev.location)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--brand)] hover:underline"
                  >
                    Harita <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              )}

              {/* Video Bağlantısı */}
              {ev.videoUrl && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2 text-[var(--brand)]">
                    <Video className="h-4 w-4 shrink-0" />
                    <span className="truncate font-medium">{ev.videoUrl}</span>
                  </div>
                  <a
                    href={ev.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 rounded-lg bg-[var(--brand)] px-2.5 py-1 text-[11px] font-semibold text-white"
                  >
                    Katıl
                  </a>
                </div>
              )}

              {/* Sahip, Görünürlük, Meşguliyet */}
              <div className="flex flex-wrap gap-2 text-[11px]">
                {ev.ownerName && (
                  <span className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1">
                    Sahip: <strong>{ev.ownerName}</strong>
                  </span>
                )}
                {ev.createdByName && ev.ownerName && ev.createdByName !== ev.ownerName && (
                  <span className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1">
                    Oluşturan: <strong>{ev.createdByName}</strong>
                  </span>
                )}
                {ev.visibility && (
                  <span className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1">
                    {CALENDAR_VISIBILITY_META[ev.visibility]?.label}
                  </span>
                )}
                {ev.busyStatus && (
                  <span className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1">
                    {CALENDAR_BUSY_META[ev.busyStatus]?.label}
                  </span>
                )}
              </div>

              {/* Kaynaklar */}
              {ev.resources && ev.resources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-[var(--text-muted)]" />
                  {ev.resources.map((r) => (
                    <span
                      key={r.id}
                      className="rounded-full border border-[var(--line)] bg-[var(--page)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text)]"
                    >
                      {r.name}
                    </span>
                  ))}
                </div>
              )}

              {/* Katılımcılar */}
              {ev.attendees && ev.attendees.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                    <Users className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Katılımcılar ({ev.attendees.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ev.attendees.map((a, idx) => (
                      <span
                        key={a.id || a.email || idx}
                        className="rounded-full border border-[var(--line)] bg-[var(--page)] px-2.5 py-0.5 text-[11px]"
                      >
                        {a.displayName || a.email}{" "}
                        <span className="text-[10px] text-[var(--text-muted)]">
                          ({a.role === "required" ? "Zorunlu" : "İsteğe bağlı"})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* İlişkili Kayıt + Tek Tıkla Git + Notlar/Görevler Yeniden Kullanımı */}
              {ev.relatedRecord && (
                <div className="space-y-2 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-[var(--brand)]">
                        <Link2 className="h-3 w-3" />
                        {ev.relatedRecord.typeLabel}
                      </div>
                      <div className="truncate text-xs font-bold text-[var(--text)]">
                        {ev.relatedRecord.title}
                      </div>
                    </div>
                    <Link
                      href={ev.relatedRecord.url}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[var(--brand)] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Kayda Git
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  {supportsRecordPanels && (
                    <button
                      type="button"
                      onClick={() => setShowRelatedContext((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                    >
                      {showRelatedContext
                        ? "İlişkili Not ve Görevleri Gizle"
                        : "İlişkili Kaydın Notlarını ve Görevlerini Göster"}
                    </button>
                  )}
                  {showRelatedContext && supportsRecordPanels && ev.relatedType && ev.relatedId && (
                    <div className="space-y-3 border-t border-[var(--brand-line)] pt-2">
                      <RecordNotesPanel
                        recordType={ev.relatedType as LinkableRecordType}
                        recordId={ev.relatedId}
                        recordTitle={ev.relatedRecord.title}
                        compact
                      />
                      <RecordTasksPanel
                        recordType={ev.relatedType as LinkableRecordType}
                        recordId={ev.relatedId}
                        recordTitle={ev.relatedRecord.title}
                        compact
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Tutar (Finans kalemleri için) */}
              {ev.amount !== undefined && (
                <div className="text-base font-bold text-[var(--text)]">
                  ₺{ev.amount.toLocaleString("tr-TR")}
                </div>
              )}

              {/* Açıklama */}
              {ev.description && (
                <p className="whitespace-pre-line rounded-xl border border-[var(--line-soft)] bg-[var(--page)] p-3 text-xs leading-relaxed text-[var(--text)]">
                  {ev.description}
                </p>
              )}

              {/* Dosya Ekleri */}
              {ev.attachments && ev.attachments.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
                    <Paperclip className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    Ekler
                  </div>
                  {ev.attachments.map((att, idx) => (
                    <a
                      key={att.url + idx}
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-[var(--brand)] hover:underline"
                    >
                      <Paperclip className="h-3 w-3 shrink-0" />
                      <span className="truncate">{att.name}</span>
                    </a>
                  ))}
                </div>
              )}

              {/* Parça 2: RSVP, Gündem/Aksiyonlar, Tutanak, Zaman Kaydı ve İş Üretimi */}
              {isAppointment && (
                <CalendarEventPart2Sections
                  event={ev}
                  actorUserId={actorUserId}
                  users={users}
                  shares={shares}
                  onUpdated={onDeleted}
                />
              )}

              {/* Klavye / Buton İle Hızlı Taşıma ve Süre Değiştirme Alternatifi */}
              {canModify && !ev.allDay && (
                <div className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-2.5">
                  <div className="mb-1.5 text-[11px] font-semibold text-[var(--text-muted)]">
                    Hızlı Taşı / Süre Ayarla (Sürükle-bırak alternatifi)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onQuickShift(ev, -30, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    >
                      <ArrowLeft className="h-3 w-3" /> -30 dk
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickShift(ev, 30, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    >
                      +30 dk <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickShift(ev, 24 * 60, false)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    >
                      +1 Gün Ertele
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickShift(ev, 30, true)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    >
                      Süre +30 dk
                    </button>
                  </div>
                </div>
              )}

              {/* Tekrarlı Silme Kapsamı Seçici */}
              {deleteScopeOpen && (
                <div className="space-y-2 rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-3 text-[var(--bad)]">
                  <div className="font-semibold">Tekrarlı etkinliği nasıl silmek istiyorsunuz?</div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => executeDelete("single")}
                      className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 font-semibold text-[var(--text)] hover:opacity-90"
                    >
                      Yalnızca bu oluşumu atla
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => executeDelete("this_and_following")}
                      className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5 font-semibold text-[var(--text)] hover:opacity-90"
                    >
                      Bu ve sonrakileri sil
                    </button>
                    <button
                      type="button"
                      disabled={deleting}
                      onClick={() => executeDelete("all")}
                      className="rounded-lg bg-[var(--bad-fill)] px-2.5 py-1.5 font-semibold text-white"
                    >
                      Tüm seriyi sil
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Alt Aksiyonlar */}
        {isAppointment && !ev.isMaskedPrivate && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--page)] px-5 py-3">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenMeetingNote(ev)
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              <FileText className="h-3.5 w-3.5 text-[var(--brand)]" />
              Toplantı Notu
            </button>

            {canModify && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onEdit(ev)
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Düzenle
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => {
                    if (ev.isRecurring) setDeleteScopeOpen(true)
                    else executeDelete("all")
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] px-3 py-2 text-xs font-semibold text-[var(--bad)] disabled:opacity-50"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Sil
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Tekrarlı etkinliği sürükleyip bırakınca sorulan kapsam modalı
 */
export function RecurrenceScopePromptModal({
  open,
  title,
  onSelectScope,
  onCancel,
}: {
  open: boolean
  title: string
  onSelectScope: (scope: RecurrenceEditScope) => void
  onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-modal)]">
        <div className="mb-2 flex items-center gap-2 text-sm font-bold text-[var(--text)]">
          <Repeat className="h-4 w-4 text-[var(--brand)]" />
          Tekrarlı Etkinliği Güncelle
        </div>
        <p className="mb-4 text-xs text-[var(--text-2)]">
          <strong>{title}</strong> tekrarlı bir seriye ait. Bu değişikliği hangi oluşumlara uygulamak
          istiyorsunuz?
        </p>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => onSelectScope("single")}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
          >
            Yalnızca bu oluşum
            <div className="mt-0.5 text-[11px] font-normal text-[var(--text-muted)]">
              Serinin diğer günleri değişmeden kalır.
            </div>
          </button>
          <button
            type="button"
            onClick={() => onSelectScope("this_and_following")}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
          >
            Bu ve sonrakiler
            <div className="mt-0.5 text-[11px] font-normal text-[var(--text-muted)]">
              Seri bu tarihten itibaren bölünür ve sonraki tüm oluşumlar taşınır.
            </div>
          </button>
          <button
            type="button"
            onClick={() => onSelectScope("all")}
            className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3.5 py-2.5 text-left text-xs font-semibold text-[var(--text)] hover:border-[var(--brand)] hover:bg-[var(--brand-soft)]"
          >
            Tüm seri
            <div className="mt-0.5 text-[11px] font-normal text-[var(--text-muted)]">
              Serideki tüm etkinliklerin zamanı güncellenir.
            </div>
          </button>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-3 w-full rounded-xl border border-[var(--line)] py-2 text-xs font-semibold text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
        >
          İptal
        </button>
      </div>
    </div>
  )
}
