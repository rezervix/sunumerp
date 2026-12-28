/**
 * Takvim Modülü — Toplantı Şablonları Servisi (E)
 *
 * Kişisel ve ortak (yönetici) şablonlar; {müşteri}, {tarih} değişken desteği;
 * mevcut Notlar modülü (`NoteTemplate`) şablonlarına doğrudan bağlanabilir.
 */

import { prisma } from "@/lib/db"
import type { CalendarMeetingTemplateDTO } from "../pure/part2Types"
import { logCalendarAudit, type CalendarActor } from "./authHelper"

function safeParse<T>(raw: unknown, fallback: T): T {
  if (!raw) return fallback
  if (typeof raw === "object") return raw as T
  if (typeof raw !== "string") return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function toDto(r: any): CalendarMeetingTemplateDTO {
  return {
    id: r.id,
    branchId: r.branchId ?? null,
    ownerId: r.ownerId ?? null,
    scope: r.scope === "shared" ? "shared" : "personal",
    name: r.name,
    defaultTitle: r.defaultTitle,
    durationMinutes: r.durationMinutes ?? 60,
    categoryId: r.categoryId ?? null,
    defaultResourceIds: safeParse(r.defaultResourceIdsJson, []),
    defaultAttendees: safeParse(r.defaultAttendeesJson, []),
    defaultReminders: safeParse(r.defaultRemindersJson, [{ minutesBefore: 15, channels: ["in_app"] }]),
    agendaItems: safeParse(r.agendaItemsJson, []),
    relatedType: r.relatedType ?? null,
    descriptionTemplate: r.descriptionTemplate ?? null,
    linkedNoteTemplateId: r.linkedNoteTemplateId ?? null,
    isActive: r.isActive !== false,
  }
}

export async function listMeetingTemplates(
  branchId: string,
  userId: string
): Promise<{
  items: CalendarMeetingTemplateDTO[]
  noteTemplates: Array<{ id: string; name: string }>
}> {
  const [rows, noteTpls] = await Promise.all([
    prisma.calendarMeetingTemplate.findMany().catch(() => []),
    prisma.noteTemplate.findMany().catch(() => []),
  ])

  const items = (rows as any[])
    .filter(
      (t) =>
        t.isActive !== false &&
        (t.scope === "shared"
          ? !t.branchId || t.branchId === branchId
          : t.ownerId === userId)
    )
    .map(toDto)

  const noteTemplates = (noteTpls as any[])
    .filter((n) => n.isActive !== false)
    .map((n) => ({ id: n.id, name: n.name || n.title || "Not Şablonu" }))

  return { items, noteTemplates }
}

export async function createMeetingTemplate(
  input: Omit<CalendarMeetingTemplateDTO, "id" | "branchId" | "ownerId" | "isActive">,
  actor: CalendarActor
): Promise<{ ok: true; item: CalendarMeetingTemplateDTO } | { ok: false; status: number; error: string }> {
  if (input.scope === "shared" && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Ortak toplantı şablonu yayınlamak için yönetici yetkisi gerekir." }
  }

  const created = await prisma.calendarMeetingTemplate.create({
    data: {
      branchId: input.scope === "shared" ? actor.branchId : null,
      ownerId: input.scope === "personal" ? actor.userId : null,
      scope: input.scope,
      name: input.name.trim(),
      defaultTitle: input.defaultTitle.trim(),
      durationMinutes: Math.max(15, Math.min(480, input.durationMinutes || 60)),
      categoryId: input.categoryId ?? null,
      defaultResourceIdsJson: JSON.stringify(input.defaultResourceIds || []),
      defaultAttendeesJson: JSON.stringify(input.defaultAttendees || []),
      defaultRemindersJson: JSON.stringify(input.defaultReminders || []),
      agendaItemsJson: JSON.stringify(input.agendaItems || []),
      relatedType: input.relatedType ?? null,
      descriptionTemplate: input.descriptionTemplate ?? null,
      linkedNoteTemplateId: input.linkedNoteTemplateId ?? null,
      isActive: true,
      createdById: actor.userId,
    },
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_CALENDAR_TEMPLATE",
    resourceId: created.id,
    summary: `Toplantı şablonu oluşturuldu: ${created.name} (${created.scope})`,
  })

  return { ok: true, item: toDto(created) }
}

export async function deleteMeetingTemplate(
  id: string,
  actor: CalendarActor
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const existing = (await prisma.calendarMeetingTemplate
    .findUnique({ where: { id } })
    .catch(() => null)) as any
  if (!existing) return { ok: false, status: 404, error: "Şablon bulunamadı." }
  if (existing.scope === "shared" && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Ortak şablonları yalnızca yöneticiler silebilir." }
  }
  if (existing.scope === "personal" && existing.ownerId !== actor.userId && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Bu şablonu silme yetkiniz yok." }
  }

  await prisma.calendarMeetingTemplate.update({ where: { id }, data: { isActive: false } })
  await logCalendarAudit({
    actor,
    action: "DELETE_CALENDAR_TEMPLATE",
    resourceId: id,
    summary: `Toplantı şablonu kaldırıldı: ${existing.name}`,
  })
  return { ok: true }
}
