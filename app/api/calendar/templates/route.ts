import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  createMeetingTemplate,
  deleteMeetingTemplate,
  listMeetingTemplates,
} from "@/lib/calendar/server/templateService"

const createTemplateSchema = z.object({
  branchId: z.string().optional(),
  scope: z.enum(["personal", "shared"]).default("personal"),
  name: z.string().min(1).max(120),
  defaultTitle: z.string().min(1).max(200),
  durationMinutes: z.number().int().min(15).max(480).default(60),
  categoryId: z.string().nullable().optional(),
  defaultResourceIds: z.array(z.string()).default([]),
  defaultAttendees: z
    .array(
      z.object({
        userId: z.string().nullable().optional(),
        email: z.string().nullable().optional(),
        displayName: z.string().optional(),
        role: z.enum(["required", "optional"]).default("required"),
      })
    )
    .default([]),
  defaultReminders: z
    .array(
      z.object({
        minutesBefore: z.number().int().min(0).max(43200),
        channels: z.array(z.enum(["in_app", "web_push", "email", "sms"])).min(1),
      })
    )
    .default([{ minutesBefore: 15, channels: ["in_app"] }]),
  agendaItems: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        durationMinutes: z.number().int().min(1).max(240).default(10),
        isActionItem: z.boolean().optional(),
      })
    )
    .default([]),
  relatedType: z.string().nullable().optional(),
  descriptionTemplate: z.string().max(4000).nullable().optional(),
  linkedNoteTemplateId: z.string().nullable().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const data = await listMeetingTemplates(auth.actor.branchId, auth.actor.userId)
  return NextResponse.json(data)
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createTemplateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz şablon verisi", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarActor("create", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`templates:${auth.actor.userId}`, 25, 60_000)
    if (rateRes) return rateRes

    const res = await createMeetingTemplate(
      {
        scope: parsed.data.scope,
        name: parsed.data.name,
        defaultTitle: parsed.data.defaultTitle,
        durationMinutes: parsed.data.durationMinutes,
        categoryId: parsed.data.categoryId ?? null,
        defaultResourceIds: parsed.data.defaultResourceIds,
        defaultAttendees: parsed.data.defaultAttendees,
        defaultReminders: parsed.data.defaultReminders,
        agendaItems: parsed.data.agendaItems,
        relatedType: parsed.data.relatedType ?? null,
        descriptionTemplate: parsed.data.descriptionTemplate ?? null,
        linkedNoteTemplateId: parsed.data.linkedNoteTemplateId ?? null,
      },
      auth.actor
    )
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    return NextResponse.json({ item: res.item }, { status: 201 })
  } catch (err) {
    console.error("POST /api/calendar/templates error:", err)
    return NextResponse.json({ error: "Şablon oluşturulamadı." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarActor("delete")
  if (auth instanceof NextResponse) return auth

  const res = await deleteMeetingTemplate(id, auth.actor)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true })
}
