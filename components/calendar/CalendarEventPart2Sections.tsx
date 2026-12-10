"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Check,
  CheckSquare,
  Clock,
  Copy,
  FileText,
  HelpCircle,
  ListChecks,
  Loader2,
  Plus,
  Timer,
  Trash2,
  X,
} from "lucide-react"
import { toast } from "sonner"
import type {
  CalendarAttendeeResponse,
  CalendarEventOccurrence,
  CalendarUserSummary,
} from "@/lib/calendar/pure/types"
import type { CalendarAgendaItemDTO, CalendarShareDTO } from "@/lib/calendar/pure/part2Types"

interface CalendarEventPart2SectionsProps {
  event: CalendarEventOccurrence
  actorUserId: string
  users: CalendarUserSummary[]
  shares: CalendarShareDTO[]
  onUpdated: () => void
}

const RSVP_BADGE: Record<CalendarAttendeeResponse, { label: string; cls: string }> = {
  accepted: { label: "Kabul", cls: "bg-[var(--ok-soft)] text-[var(--ok)]" },
  declined: { label: "Red", cls: "bg-[var(--bad-soft)] text-[var(--bad)]" },
  tentative: { label: "Belki", cls: "bg-[var(--warn-soft)] text-[var(--warn)]" },
  needs_action: { label: "Yanıt Yok", cls: "bg-[var(--muted-bg)] text-[var(--text-muted)]" },
}

export function CalendarEventPart2Sections({
  event,
  actorUserId,
  users,
  shares,
  onUpdated,
}: CalendarEventPart2SectionsProps) {
  const masterId = event.masterEventId || event.id.replace(/^appointment-/, "")

  const [loading, setLoading] = useState(true)
  const [agenda, setAgenda] = useState<CalendarAgendaItemDTO[]>([])
  const [prepNote, setPrepNote] = useState(event.prepNote || "")
  const [minutesNoteId, setMinutesNoteId] = useState<string | null>(event.minutesNoteId || null)
  const [actualMinutes, setActualMinutes] = useState<number | null>(event.actualMinutes ?? null)
  const [linkedNotes, setLinkedNotes] = useState<Array<{ id: string; title: string; url: string; isMinutes: boolean }>>([])
  const [linkedTasks, setLinkedTasks] = useState<Array<{ id: string; title: string; status: string; url: string }>>([])

  const [newAgendaTitle, setNewAgendaTitle] = useState("")
  const [newAgendaDur, setNewAgendaDur] = useState(10)
  const [newAgendaIsAction, setNewAgendaIsAction] = useState(false)
  const [newAgendaAssignee, setNewAgendaAssignee] = useState("")
  const [savingAgenda, setSavingAgenda] = useState(false)

  // RSVP & Yeni Zaman Öner
  const [showPropose, setShowPropose] = useState(false)
  const [proposeDate, setProposeDate] = useState(event.date.slice(0, 10))
  const [proposeStart, setProposeStart] = useState("11:00")
  const [proposeEnd, setProposeEnd] = useState("12:00")
  const [proposeNote, setProposeNote] = useState("")
  const [onBehalfUserId, setOnBehalfUserId] = useState(actorUserId)
  const [rsvpBusy, setRsvpBusy] = useState(false)

  // Zaman kaydı
  const [logMinutes, setLogMinutes] = useState(() => {
    const dur = event.endDate
      ? Math.max(15, Math.round((new Date(event.endDate).getTime() - new Date(event.date).getTime()) / 60000))
      : 60
    return Math.min(480, dur)
  })
  const [loggingTime, setLoggingTime] = useState(false)
  const [creatingMinutes, setCreatingMinutes] = useState(false)

  // Kullanıcının delege olarak yanıt verebileceği sahipler
  const delegateOwners = shares
    .filter((s) => s.targetUserId === actorUserId && s.level === "delegate")
    .map((s) => ({ id: s.ownerUserId, name: s.ownerName || s.ownerUserId }))

  const loadAgendaData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/agenda`)
      if (res.ok) {
        const j = await res.json()
        setAgenda(j.agenda || [])
        setPrepNote(j.prepNote || "")
        setMinutesNoteId(j.minutesNoteId || null)
        setActualMinutes(j.actualMinutes ?? null)
        setLinkedNotes(j.notes || [])
        setLinkedTasks(j.tasks || [])
      }
    } finally {
      setLoading(false)
    }
  }, [masterId])

  useEffect(() => {
    loadAgendaData()
  }, [loadAgendaData])

  const submitRsvp = async (status: CalendarAttendeeResponse) => {
    setRsvpBusy(true)
    try {
      const payload: Record<string, any> = {
        responseStatus: status,
        onBehalfOfUserId: onBehalfUserId !== actorUserId ? onBehalfUserId : null,
      }
      if (showPropose && proposeDate) {
        payload.proposedStartDate = new Date(`${proposeDate}T${proposeStart}:00`).toISOString()
        payload.proposedEndDate = new Date(`${proposeDate}T${proposeEnd}:00`).toISOString()
        payload.proposedNote = proposeNote.trim() || null
      }
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/rsvp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || "Yanıt kaydedilemedi.")
        return
      }
      toast.success("Davet yanıtı kaydedildi.")
      setShowPropose(false)
      onUpdated()
    } finally {
      setRsvpBusy(false)
    }
  }

  const persistAgenda = async (nextItems: CalendarAgendaItemDTO[], nextPrep = prepNote) => {
    setSavingAgenda(true)
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/agenda`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prepNote: nextPrep || null,
          items: nextItems.map((it) => ({
            title: it.title,
            durationMinutes: it.durationMinutes,
            notes: it.notes,
            isActionItem: it.isActionItem,
            assigneeUserId: it.assigneeUserId,
            dueDate: it.dueDate,
            linkedTodoId: it.linkedTodoId,
            isCompleted: it.isCompleted,
          })),
        }),
      })
      if (res.ok) {
        const j = await res.json()
        setAgenda(j.items || [])
        toast.success("Gündem güncellendi.")
      }
    } finally {
      setSavingAgenda(false)
    }
  }

  const addAgendaRow = async () => {
    if (!newAgendaTitle.trim()) return
    const next: CalendarAgendaItemDTO[] = [
      ...agenda,
      {
        id: `tmp-${Date.now()}`,
        eventId: masterId,
        sortOrder: agenda.length,
        title: newAgendaTitle.trim(),
        durationMinutes: newAgendaDur,
        notes: null,
        isActionItem: newAgendaIsAction,
        assigneeUserId: newAgendaAssignee || null,
        dueDate: null,
        linkedTodoId: null,
        isCompleted: false,
      },
    ]
    setNewAgendaTitle("")
    await persistAgenda(next)
  }

  const moveAgendaRow = async (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= agenda.length) return
    const copy = [...agenda]
    const [moved] = copy.splice(idx, 1)
    copy.splice(target, 0, moved)
    setAgenda(copy)
    await persistAgenda(copy)
  }

  const convertActionToTodo = async (agendaItemId: string) => {
    const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/agenda`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert_to_todo", agendaItemId }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || "Göreve dönüştürülemedi.")
      return
    }
    toast.success(`Görev oluşturuldu: ${json.title}`)
    loadAgendaData()
  }

  const handleCreateMinutes = async () => {
    setCreatingMinutes(true)
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/agenda`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create_minutes" }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || "Tutanak oluşturulamadı.")
        return
      }
      setMinutesNoteId(json.noteId)
      toast.success("Toplantı tutanağı Notlar modülünde oluşturuldu.")
      loadAgendaData()
    } finally {
      setCreatingMinutes(false)
    }
  }

  const handleLogTime = async () => {
    setLoggingTime(true)
    try {
      const res = await fetch(`/api/calendar/events/${encodeURIComponent(masterId)}/agenda`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "log_time", durationMinutes: logMinutes }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || "Zaman kaydı oluşturulamadı.")
        return
      }
      setActualMinutes(json.actualMinutes)
      toast.success(`Zaman kaydı oluşturuldu (${json.actualMinutes} dk).`)
      onUpdated()
    } finally {
      setLoggingTime(false)
    }
  }

  const copyExternalRsvp = async (rsvpUrl: string) => {
    const full = `${window.location.origin}${rsvpUrl}`
    try {
      await navigator.clipboard.writeText(full)
      toast.success("Dış davetli yanıt bağlantısı kopyalandı.")
    } catch {
      toast.error("Bağlantı kopyalanamadı.")
    }
  }

  return (
    <div className="space-y-3 border-t border-[var(--line-soft)] pt-3">
      {/* 1. Davet Yanıtları (RSVP) + Yeni Zaman Öner + Delege Yanıtı */}
      <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-[var(--text)]">Davet Yanıtları (RSVP)</span>
          {delegateOwners.length > 0 && (
            <select
              value={onBehalfUserId}
              onChange={(e) => setOnBehalfUserId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px]"
            >
              <option value={actorUserId}>Kendi adıma yanıtla</option>
              {delegateOwners.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} adına yanıtla
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={rsvpBusy}
            onClick={() => submitRsvp("accepted")}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ok)] hover:opacity-90"
          >
            <Check className="h-3 w-3" /> Kabul
          </button>
          <button
            type="button"
            disabled={rsvpBusy}
            onClick={() => submitRsvp("tentative")}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--warn-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--warn)] hover:opacity-90"
          >
            <HelpCircle className="h-3 w-3" /> Belki
          </button>
          <button
            type="button"
            disabled={rsvpBusy}
            onClick={() => submitRsvp("declined")}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bad-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bad)] hover:opacity-90"
          >
            <X className="h-3 w-3" /> Reddet
          </button>
          <button
            type="button"
            onClick={() => setShowPropose((v) => !v)}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--brand)]"
          >
            Yeni Zaman Öner
          </button>
        </div>

        {showPropose && (
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2">
            <input
              type="date"
              value={proposeDate}
              onChange={(e) => setProposeDate(e.target.value)}
              className="rounded border border-[var(--line)] px-1.5 py-1 text-[11px]"
            />
            <input
              type="time"
              value={proposeStart}
              onChange={(e) => setProposeStart(e.target.value)}
              className="rounded border border-[var(--line)] px-1.5 py-1 text-[11px]"
            />
            <input
              type="time"
              value={proposeEnd}
              onChange={(e) => setProposeEnd(e.target.value)}
              className="rounded border border-[var(--line)] px-1.5 py-1 text-[11px]"
            />
            <input
              type="text"
              value={proposeNote}
              onChange={(e) => setProposeNote(e.target.value)}
              placeholder="Öneri notu..."
              className="col-span-3 rounded border border-[var(--line)] px-2 py-1 text-[11px]"
            />
          </div>
        )}

        {(event.attendees || []).length > 0 && (
          <div className="space-y-1 pt-1">
            {(event.attendees || []).map((att, idx) => {
              const b = RSVP_BADGE[att.responseStatus] || RSVP_BADGE.needs_action
              return (
                <div
                  key={att.id || att.email || idx}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg)] px-2 py-1 text-[11px]"
                >
                  <div className="min-w-0 truncate">
                    <span className="font-medium text-[var(--text)]">{att.displayName || att.email}</span>
                    {att.proposedStartDate && (
                      <span className="ml-1.5 text-[10px] text-[var(--brand)]">
                        (Öneri: {att.proposedStartDate.slice(0, 16).replace("T", " ")})
                      </span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${b.cls}`}>
                      {b.label}
                    </span>
                    {att.rsvpUrl && !att.userId && (
                      <button
                        type="button"
                        onClick={() => copyExternalRsvp(att.rsvpUrl!)}
                        title="Dış katılımcı yanıt bağlantısını kopyala"
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--brand)]"
                      >
                        <Copy className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 2. Gündem Maddeleri, Hazırlık Notu, Aksiyon -> Görev & Tutanak */}
      <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
            <ListChecks className="h-3.5 w-3.5 text-[var(--brand)]" />
            Gündem, Hazırlık & Aksiyonlar ({agenda.length})
          </span>
          <button
            type="button"
            disabled={creatingMinutes}
            onClick={handleCreateMinutes}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)]"
          >
            {creatingMinutes ? <Loader2 className="h-3 w-3 animate-spin" /> : <FileText className="h-3 w-3" />}
            {minutesNoteId ? "Tutanağı Aç" : "Tutanak Oluştur"}
          </button>
        </div>

        {loading ? (
          <div className="text-[11px] text-[var(--text-muted)]">Gündem yükleniyor...</div>
        ) : (
          <>
            {event.canEdit && (
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={prepNote}
                  onChange={(e) => setPrepNote(e.target.value)}
                  onBlur={() => persistAgenda(agenda, prepNote)}
                  placeholder="Toplantı öncesi hazırlık notu..."
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px]"
                />
              </div>
            )}

            <div className="space-y-1">
              {agenda.map((it, idx) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2 py-1.5 text-[11px]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[var(--text)]">{it.title}</span>
                      <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        {it.durationMinutes} dk
                      </span>
                      {it.isActionItem && (
                        <span className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                          Aksiyon
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {it.linkedTodoId ? (
                      <Link
                        href={`/dashboard/todos?taskId=${encodeURIComponent(it.linkedTodoId)}`}
                        className="rounded bg-[var(--ok-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ok)]"
                      >
                        Görev Aç
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => convertActionToTodo(it.id)}
                        className="inline-flex items-center gap-0.5 rounded bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]"
                      >
                        <CheckSquare className="h-3 w-3" />
                        Göreve Çevir
                      </button>
                    )}
                    {event.canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveAgendaRow(idx, -1)}
                          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveAgendaRow(idx, 1)}
                          className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => persistAgenda(agenda.filter((x) => x.id !== it.id))}
                          className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {event.canEdit && (
              <div className="grid grid-cols-1 gap-1.5 pt-1 sm:grid-cols-6">
                <input
                  type="text"
                  value={newAgendaTitle}
                  onChange={(e) => setNewAgendaTitle(e.target.value)}
                  placeholder="Yeni gündem / aksiyon maddesi..."
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] sm:col-span-3"
                />
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={newAgendaDur}
                  onChange={(e) => setNewAgendaDur(parseInt(e.target.value || "10", 10))}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px]"
                />
                <select
                  value={newAgendaAssignee}
                  onChange={(e) => setNewAgendaAssignee(e.target.value)}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-1.5 py-1 text-[11px]"
                >
                  <option value="">Sorumlu</option>
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={savingAgenda || !newAgendaTitle.trim()}
                  onClick={addAgendaRow}
                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--brand)] px-2 py-1 text-[11px] font-semibold text-white disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" /> Ekle
                </button>
                <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-[var(--text-2)] sm:col-span-6">
                  <input
                    type="checkbox"
                    checked={newAgendaIsAction}
                    onChange={(e) => setNewAgendaIsAction(e.target.checked)}
                    className="h-3 w-3 accent-[var(--brand)]"
                  />
                  Aksiyon maddesi olarak işaretle
                </label>
              </div>
            )}

            {/* Bağlı Not ve Görevler */}
            {(linkedNotes.length > 0 || linkedTasks.length > 0) && (
              <div className="space-y-1 border-t border-[var(--line-soft)] pt-2 text-[11px]">
                {linkedNotes.map((n) => (
                  <Link key={n.id} href={n.url} className="block truncate text-[var(--brand)] hover:underline">
                    Not: {n.title} {n.isMinutes ? "(Tutanak)" : ""}
                  </Link>
                ))}
                {linkedTasks.map((t) => (
                  <Link key={t.id} href={t.url} className="block truncate text-[var(--ok)] hover:underline">
                    Görev: {t.title} ({t.status})
                  </Link>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* 3. Zaman Kaydı (Saat Fişi — TaskTimeEntry yeniden kullanımı) & İş Üretimi Kısayolları */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3 text-[11px]">
        <div className="flex items-center gap-1.5">
          <Timer className="h-3.5 w-3.5 text-[var(--brand)]" />
          <input
            type="number"
            min={5}
            max={600}
            value={logMinutes}
            onChange={(e) => setLogMinutes(parseInt(e.target.value || "60", 10))}
            className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs"
          />
          <span className="text-[var(--text-muted)]">dk</span>
          <button
            type="button"
            disabled={loggingTime}
            onClick={handleLogTime}
            className="rounded-lg bg-[var(--brand)] px-2.5 py-1 font-semibold text-white"
          >
            {loggingTime ? "..." : "Zaman Kaydı Oluştur"}
          </button>
          {actualMinutes !== null && (
            <span className="rounded-full bg-[var(--ok-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ok)]">
              <Clock className="mr-0.5 inline h-2.5 w-2.5" />
              Kayıtlı: {actualMinutes} dk
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/dashboard/todos?newTitle=${encodeURIComponent(event.title)}`}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
          >
            + Görev Oluştur
          </Link>
          <Link
            href={`/dashboard/notes?newTitle=${encodeURIComponent(event.title)}`}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
          >
            + Not Oluştur
          </Link>
          {event.customerId && (
            <Link
              href={`/dashboard/customers?id=${encodeURIComponent(event.customerId)}`}
              className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
            >
              Müşteriye Not Ekle
            </Link>
          )}
          <Link
            href={`/dashboard/hesaplama-araci${event.customerId ? `?customerId=${encodeURIComponent(event.customerId)}` : ""}`}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2 py-1 font-semibold text-[var(--brand)]"
          >
            <Briefcase className="h-3 w-3" />
            Teklif Hazırla
          </Link>
        </div>
      </div>
    </div>
  )
}
