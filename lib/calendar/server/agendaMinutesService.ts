/**
 * Takvim Modülü — Gündem Maddeleri, Toplantı Tutanağı, Aksiyon Görevleri ve Zaman Kaydı Servisi (F & G)
 *
 * - Sıralı, süreli gündem maddeleri (sürükle-sırala destekli)
 * - Aksiyon maddesini tek tıkla mevcut `Todo` tablosuna göreve çevirme
 * - "Tutanak oluştur" -> mevcut Notlar (`Note` + `NoteTemplate`) modülüne bağlı not üretimi
 * - "Zaman kaydı oluştur" -> mevcut `TaskTimeEntry` tablosunu yeniden kullanır (paralel sistem yok)
 */

import { prisma } from "@/lib/db"
import type { CalendarAgendaItemDTO } from "../pure/part2Types"
import { formatLongDateTr, formatTimeRangeInTimezone, getYmdInTimezone } from "../pure/timezone"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import { normalizeAppointmentRow } from "./calendarService"

export async function listEventAgendaItems(eventId: string): Promise<CalendarAgendaItemDTO[]> {
  const [rows, users] = await Promise.all([
    prisma.calendarAgendaItem.findMany({ where: { eventId } }).catch(() => []),
    prisma.user.findMany().catch(() => []),
  ])
  const uMap = new Map<string, string>()
  for (const u of users as any[]) uMap.set(u.id, u.fullName || u.name || u.username || "Kullanıcı")

  return (rows as any[])
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((r) => ({
      id: r.id,
      eventId: r.eventId,
      sortOrder: r.sortOrder ?? 0,
      title: r.title,
      durationMinutes: r.durationMinutes ?? 10,
      notes: r.notes ?? null,
      isActionItem: Boolean(r.isActionItem),
      assigneeUserId: r.assigneeUserId ?? null,
      assigneeName: r.assigneeUserId ? uMap.get(r.assigneeUserId) || null : null,
      dueDate: r.dueDate ? new Date(r.dueDate).toISOString() : null,
      linkedTodoId: r.linkedTodoId ?? null,
      isCompleted: Boolean(r.isCompleted),
    }))
}

export async function saveEventAgendaAndPrep(
  eventId: string,
  input: {
    prepNote?: string | null
    minutesText?: string | null
    items: Array<{
      id?: string
      title: string
      durationMinutes?: number
      notes?: string | null
      isActionItem?: boolean
      assigneeUserId?: string | null
      dueDate?: string | null
      linkedTodoId?: string | null
      isCompleted?: boolean
    }>
  },
  actor: CalendarActor
) {
  if (input.prepNote !== undefined || input.minutesText !== undefined) {
    await prisma.appointment
      .update({
        where: { id: eventId },
        data: {
          ...(input.prepNote !== undefined ? { prepNote: input.prepNote } : {}),
          ...(input.minutesText !== undefined ? { minutesText: input.minutesText } : {}),
        } as any,
      })
      .catch(() => {})
  }

  await prisma.calendarAgendaItem.deleteMany({ where: { eventId } }).catch(() => {})

  for (let i = 0; i < input.items.length; i++) {
    const it = input.items[i]
    if (!it.title.trim()) continue
    await prisma.calendarAgendaItem.create({
      data: {
        eventId,
        sortOrder: i,
        title: it.title.trim(),
        durationMinutes: Math.max(1, Math.min(240, it.durationMinutes ?? 10)),
        notes: it.notes ?? null,
        isActionItem: Boolean(it.isActionItem),
        assigneeUserId: it.assigneeUserId ?? null,
        dueDate: it.dueDate ? new Date(it.dueDate) : null,
        linkedTodoId: it.linkedTodoId ?? null,
        isCompleted: Boolean(it.isCompleted),
      },
    })
  }

  await logCalendarAudit({
    actor,
    action: "UPDATE_CALENDAR_AGENDA",
    resourceId: eventId,
    summary: `Toplantı gündemi güncellendi (${input.items.length} madde)`,
  })

  return await listEventAgendaItems(eventId)
}

/** Aksiyon maddesini tek tıkla Yapılacaklar (Todo) modülünde göreve dönüştürür */
export async function convertAgendaItemToTodo(
  eventId: string,
  agendaItemId: string,
  actor: CalendarActor
): Promise<{ ok: true; todoId: string; title: string } | { ok: false; status: number; error: string }> {
  const [evRow, itemRow] = await Promise.all([
    prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null),
    prisma.calendarAgendaItem.findUnique({ where: { id: agendaItemId } }).catch(() => null),
  ])
  if (!evRow || !itemRow) {
    return { ok: false, status: 404, error: "Etkinlik veya gündem maddesi bulunamadı." }
  }
  const ev = normalizeAppointmentRow(evRow)
  const item = itemRow as any

  if (item.linkedTodoId) {
    return { ok: true, todoId: item.linkedTodoId, title: item.title }
  }

  const todo = await prisma.todo.create({
    data: {
      userId: item.assigneeUserId || actor.userId,
      title: item.title,
      description: [
        `Toplantı aksiyonu: ${ev.title}`,
        item.notes ? `Not: ${item.notes}` : null,
      ]
        .filter(Boolean)
        .join("\n"),
      priority: ev.priority === "urgent" ? "urgent" : "high",
      status: "pending",
      dueDate: item.dueDate ? new Date(item.dueDate) : new Date(Date.now() + 3 * 86400000),
      ...(ev.relatedType ? { recordType: ev.relatedType, recordId: ev.relatedId } : {}),
      branchId: ev.branchId,
      assigneeId: item.assigneeUserId || actor.userId,
      createdById: actor.userId,
    } as any,
  })

  await prisma.calendarAgendaItem.update({
    where: { id: agendaItemId },
    data: { linkedTodoId: todo.id, isActionItem: true },
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_TODO_FROM_CALENDAR_ACTION",
    resourceId: eventId,
    summary: `Toplantı aksiyonu göreve çevrildi: ${item.title}`,
    details: { todoId: todo.id, agendaItemId },
  })

  return { ok: true, todoId: todo.id, title: item.title }
}

/** Toplantı sonrası tutanağı Notlar modülünde toplantı şablonlu, etkinliğe bağlı not olarak oluşturur */
export async function createMeetingMinutesNote(
  eventId: string,
  actor: CalendarActor
): Promise<{ ok: true; noteId: string; url: string } | { ok: false; status: number; error: string }> {
  const evRow = (await prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null)) as any
  if (!evRow) return { ok: false, status: 404, error: "Etkinlik bulunamadı." }

  if (evRow.minutesNoteId) {
    return {
      ok: true,
      noteId: evRow.minutesNoteId,
      url: `/dashboard/notes?noteId=${encodeURIComponent(evRow.minutesNoteId)}`,
    }
  }

  const ev = normalizeAppointmentRow(evRow)
  const [agenda, attendees] = await Promise.all([
    listEventAgendaItems(eventId),
    prisma.calendarAttendee.findMany({ where: { eventId } }).catch(() => []),
  ])

  const ymd = getYmdInTimezone(ev.startDate, ev.timezone)
  const attendeeNames = (attendees as any[]).map((a) => a.displayName || a.email).filter(Boolean)

  const lines: string[] = [
    `<h2>Toplantı Tutanağı — ${ev.title}</h2>`,
    `<p><strong>Tarih:</strong> ${formatLongDateTr(ymd)} (${formatTimeRangeInTimezone(ev.startDate, ev.endDate, ev.timezone, ev.allDay)})</p>`,
    ev.location ? `<p><strong>Konum:</strong> ${ev.location}</p>` : "",
    attendeeNames.length > 0 ? `<p><strong>Katılımcılar:</strong> ${attendeeNames.join(", ")}</p>` : "",
    evRow.prepNote ? `<h3>Hazırlık Notu</h3><p>${evRow.prepNote}</p>` : "",
    agenda.length > 0
      ? `<h3>Gündem ve Kararlar</h3><ul>${agenda
          .map(
            (a) =>
              `<li><strong>${a.title}</strong> (${a.durationMinutes} dk)${
                a.notes ? ` — ${a.notes}` : ""
              }${a.isActionItem ? ` [Aksiyon${a.assigneeName ? `: ${a.assigneeName}` : ""}]` : ""}</li>`
          )
          .join("")}</ul>`
      : "",
    evRow.minutesText ? `<h3>Özet & Kararlar</h3><p>${evRow.minutesText}</p>` : "",
  ].filter(Boolean)

  const note = await prisma.note.create({
    data: {
      userId: actor.userId,
      title: `Toplantı Tutanağı: ${ev.title} (${ymd})`,
      content: lines.join("\n"),
      isDeleted: false,
      branchId: ev.branchId,
      visibility: ev.visibility === "private" ? "private" : "team",
      recordType: ev.relatedType || "calendar_event",
      recordId: ev.relatedId || ev.id,
      metadataJson: JSON.stringify({ calendarEventId: ev.id }),
    } as any,
  })

  await prisma.appointment.update({
    where: { id: eventId },
    data: { minutesNoteId: note.id } as any,
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_MINUTES_NOTE_FROM_CALENDAR",
    resourceId: eventId,
    summary: `Toplantı tutanağı Notlar modülünde oluşturuldu: ${note.title}`,
    details: { noteId: note.id },
  })

  return {
    ok: true,
    noteId: note.id,
    url: `/dashboard/notes?noteId=${encodeURIComponent(note.id)}`,
  }
}

/**
 * Etkinlik tamamlandığında mevcut `TaskTimeEntry` tablosunu yeniden kullanarak zaman kaydı oluşturur.
 * Bağlı görev yoksa etkinliğin `actualMinutes` alanına yazar ve paralel sistem kurmaz.
 */
export async function logCalendarEventTime(
  eventId: string,
  input: { durationMinutes: number; note?: string | null; todoId?: string | null },
  actor: CalendarActor
): Promise<{
  ok: true
  actualMinutes: number
  timeEntryId: string | null
  linkedTodoId: string | null
} | { ok: false; status: number; error: string }> {
  const evRow = (await prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null)) as any
  if (!evRow) return { ok: false, status: 404, error: "Etkinlik bulunamadı." }

  const mins = Math.max(1, Math.min(1440, Math.round(input.durationMinutes)))
  const ev = normalizeAppointmentRow(evRow)
  let targetTodoId = input.todoId || (ev.relatedType === "todo" ? ev.relatedId : null)

  // Gündemde bağlı görev varsa ona bağla
  if (!targetTodoId) {
    const agenda = await prisma.calendarAgendaItem.findMany({ where: { eventId } }).catch(() => [])
    targetTodoId = (agenda as any[]).find((a) => a.linkedTodoId)?.linkedTodoId || null
  }

  let timeEntryId: string | null = null
  if (targetTodoId) {
    const endDt = new Date()
    const startDt = new Date(endDt.getTime() - mins * 60000)
    const entry = await prisma.taskTimeEntry
      .create({
        data: {
          todoId: targetTodoId,
          userId: actor.userId,
          branchId: ev.branchId,
          entryType: "manual",
          status: "stopped",
          startedAt: startDt,
          endedAt: endDt,
          accumulatedSeconds: mins * 60,
          durationMinutes: mins,
          note: input.note?.trim() || `Takvim etkinliği: ${ev.title}`,
          isDeleted: false,
        } as any,
      })
      .catch(() => null)
    timeEntryId = entry?.id ?? null
  }

  await prisma.appointment.update({
    where: { id: eventId },
    data: {
      actualMinutes: mins,
      ...(timeEntryId ? { loggedTimeEntryId: timeEntryId } : {}),
      status: "completed",
    } as any,
  })

  await logCalendarAudit({
    actor,
    action: "LOG_CALENDAR_EVENT_TIME",
    resourceId: eventId,
    ownerId: ev.ownerId,
    summary: `Toplantı süresi kaydedildi (${mins} dk${timeEntryId ? ", TaskTimeEntry bağlı" : ""})`,
    details: { durationMinutes: mins, timeEntryId, linkedTodoId: targetTodoId },
  })

  return { ok: true, actualMinutes: mins, timeEntryId, linkedTodoId: targetTodoId }
}

export async function getEventLinkedNotesAndTasks(eventId: string) {
  const [evRow, agenda, allNotes, allTodos] = await Promise.all([
    prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null),
    listEventAgendaItems(eventId),
    prisma.note.findMany().catch(() => []),
    prisma.todo.findMany().catch(() => []),
  ])

  const ev = evRow as any
  const notes = (allNotes as any[])
    .filter((n) => {
      if (n.isDeleted) return false
      if (ev?.minutesNoteId && n.id === ev.minutesNoteId) return true
      if (n.recordType === "calendar_event" && n.recordId === eventId) return true
      if (ev?.relatedType && ev?.relatedId && n.recordType === ev.relatedType && n.recordId === ev.relatedId) {
        return true
      }
      return false
    })
    .slice(0, 10)
    .map((n) => ({
      id: n.id,
      title: n.title,
      url: `/dashboard/notes?noteId=${encodeURIComponent(n.id)}`,
      isMinutes: Boolean(ev?.minutesNoteId && n.id === ev.minutesNoteId),
      createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : null,
    }))

  const agendaTodoIds = new Set(agenda.map((a) => a.linkedTodoId).filter(Boolean))
  const tasks = (allTodos as any[])
    .filter((t) => {
      if (t.isDeleted) return false
      if (agendaTodoIds.has(t.id)) return true
      if (ev?.relatedType === "todo" && ev?.relatedId === t.id) return true
      if (ev?.relatedType && ev?.relatedId && t.recordType === ev.relatedType && t.recordId === ev.relatedId) {
        return true
      }
      return false
    })
    .slice(0, 12)
    .map((t) => ({
      id: t.id,
      title: t.title,
      status: t.status || "pending",
      priority: t.priority || "normal",
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString() : null,
      url: `/dashboard/todos?taskId=${encodeURIComponent(t.id)}`,
    }))

  return {
    agenda,
    prepNote: ev?.prepNote ?? null,
    minutesNoteId: ev?.minutesNoteId ?? null,
    minutesText: ev?.minutesText ?? null,
    actualMinutes: ev?.actualMinutes ?? null,
    loggedTimeEntryId: ev?.loggedTimeEntryId ?? null,
    notes,
    tasks,
  }
}
