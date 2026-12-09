import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  deleteCalendarEvent,
  getCalendarEventById,
  updateCalendarEvent,
} from "@/lib/calendar/server/calendarService"

const patchEventSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).nullable().optional(),
  startDate: z.string().optional(),
  endDate: z.string().nullable().optional(),
  allDay: z.boolean().optional(),
  allDayStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  allDayEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  timezone: z.string().max(80).optional(),
  location: z.string().max(500).nullable().optional(),
  videoUrl: z.string().max(1000).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
  visibility: z.enum(["public", "team", "private"]).optional(),
  busyStatus: z.enum(["busy", "free", "tentative", "out_of_office"]).optional(),
  customerId: z.string().nullable().optional(),
  customerName: z.string().max(200).nullable().optional(),
  relatedType: z.string().max(60).nullable().optional(),
  relatedId: z.string().max(120).nullable().optional(),
  recurrenceRule: z.string().max(400).nullable().optional(),
  ownerId: z.string().nullable().optional(),
  attachments: z
    .array(
      z.object({
        name: z.string().min(1).max(260),
        url: z.string().min(1).max(1000),
        size: z.number().optional(),
        mimeType: z.string().optional(),
      })
    )
    .max(20)
    .optional(),
  attendees: z
    .array(
      z.object({
        userId: z.string().nullable().optional(),
        email: z.string().email().nullable().optional(),
        displayName: z.string().max(150).nullable().optional(),
        role: z.enum(["required", "optional"]).optional(),
      })
    )
    .max(50)
    .optional(),
  resourceIds: z.array(z.string().min(1)).max(15).optional(),
  scope: z.enum(["single", "this_and_following", "all"]).optional(),
  occurrenceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  expectedVersion: z.number().int().min(1).optional(),
  confirmedWriteBack: z.boolean().optional(),
  prepNote: z.string().max(4000).nullable().optional(),
  cancelReason: z.string().max(500).nullable().optional(),
  reminders: z
    .array(
      z.object({
        minutesBefore: z.number().int().min(0).max(43200),
        channels: z.array(z.enum(["in_app", "web_push", "email", "sms"])).min(1),
      })
    )
    .max(5)
    .optional(),
})

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireCalendarActor("read")
  if (auth instanceof NextResponse) return auth

  const { id } = await params
  const event = await getCalendarEventById(id, auth.actor)
  if (!event) {
    return NextResponse.json({ error: "Etkinlik bulunamadı." }, { status: 404 })
  }
  return NextResponse.json(event)
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`events:update:${auth.actor.userId}`, 60, 60_000)
    if (rateRes) return rateRes

    const body = await req.json()
    const parsed = patchEventSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz güncelleme verisi", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const { id } = await params
    const outcome = await updateCalendarEvent(id, parsed.data, auth.actor)
    if (!outcome.ok) {
      return NextResponse.json(
        {
          error: outcome.error,
          conflictResult: outcome.conflictResult,
          versionConflict: outcome.versionConflict,
          serverVersion: outcome.serverVersion,
          requiresConfirmation: outcome.requiresConfirmation,
          confirmMessage: outcome.confirmMessage,
        },
        { status: outcome.status }
      )
    }

    return NextResponse.json({
      event: outcome.event,
      conflictResult: outcome.conflictResult,
    })
  } catch (error) {
    console.error("PATCH /api/calendar/events/[id] hatası:", error)
    return NextResponse.json({ error: "Etkinlik güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireCalendarActor("delete")
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`events:delete:${auth.actor.userId}`, 45, 60_000)
    if (rateRes) return rateRes

    const { searchParams } = new URL(req.url)
    const scopeRaw = searchParams.get("scope")
    const scope =
      scopeRaw === "single" || scopeRaw === "this_and_following" || scopeRaw === "all"
        ? scopeRaw
        : "all"
    const occurrenceDate = searchParams.get("occurrenceDate") || undefined

    const { id } = await params
    const outcome = await deleteCalendarEvent(id, { scope, occurrenceDate }, auth.actor)
    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status })
    }
    return NextResponse.json({ success: true, deletedScope: outcome.deletedScope })
  } catch (error) {
    console.error("DELETE /api/calendar/events/[id] hatası:", error)
    return NextResponse.json({ error: "Etkinlik silinemedi." }, { status: 500 })
  }
}
