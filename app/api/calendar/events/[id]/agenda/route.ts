import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  convertAgendaItemToTodo,
  createMeetingMinutesNote,
  getEventLinkedNotesAndTasks,
  logCalendarEventTime,
  saveEventAgendaAndPrep,
} from "@/lib/calendar/server/agendaMinutesService"

const putAgendaSchema = z.object({
  prepNote: z.string().max(4000).nullable().optional(),
  minutesText: z.string().max(8000).nullable().optional(),
  items: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string().min(1).max(200),
        durationMinutes: z.number().int().min(1).max(240).default(10),
        notes: z.string().max(1000).nullable().optional(),
        isActionItem: z.boolean().optional(),
        assigneeUserId: z.string().nullable().optional(),
        dueDate: z.string().nullable().optional(),
        linkedTodoId: z.string().nullable().optional(),
        isCompleted: z.boolean().optional(),
      })
    )
    .max(40),
})

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireCalendarActor("read")
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const cleanId = id.replace(/^appointment-/, "").split("__")[0]
  const data = await getEventLinkedNotesAndTasks(cleanId)
  return NextResponse.json(data)
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const body = await req.json()
    const parsed = putAgendaSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "Geçersiz gündem verisi" }, { status: 400 })

    const { id } = await params
    const cleanId = id.replace(/^appointment-/, "").split("__")[0]
    const items = await saveEventAgendaAndPrep(cleanId, parsed.data, auth.actor)
    return NextResponse.json({ items })
  } catch (err) {
    console.error("PUT /api/calendar/events/[id]/agenda error:", err)
    return NextResponse.json({ error: "Gündem kaydedilemedi." }, { status: 500 })
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`agenda-action:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const { id } = await params
    const cleanId = id.replace(/^appointment-/, "").split("__")[0]
    const body = await req.json()

    if (body?.action === "convert_to_todo" && typeof body.agendaItemId === "string") {
      const res = await convertAgendaItemToTodo(cleanId, body.agendaItemId, auth.actor)
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
      return NextResponse.json(res, { status: 201 })
    }

    if (body?.action === "create_minutes") {
      const res = await createMeetingMinutesNote(cleanId, auth.actor)
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
      return NextResponse.json(res, { status: 201 })
    }

    if (body?.action === "log_time") {
      const durationMinutes = Number(body.durationMinutes || 60)
      const res = await logCalendarEventTime(
        cleanId,
        { durationMinutes, note: body.note ?? null, todoId: body.todoId ?? null },
        auth.actor
      )
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
      return NextResponse.json(res, { status: 201 })
    }

    return NextResponse.json({ error: "Bilinmeyen gündem aksiyonu." }, { status: 400 })
  } catch (err) {
    console.error("POST /api/calendar/events/[id]/agenda error:", err)
    return NextResponse.json({ error: "İşlem başarısız." }, { status: 500 })
  }
}
