import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  listUserReminders,
  snoozeOrDismissReminder,
  upsertEventReminders,
} from "@/lib/calendar/server/reminderAndCronService"

const upsertSchema = z.object({
  eventId: z.string().min(1),
  reminders: z
    .array(
      z.object({
        minutesBefore: z.number().int().min(0).max(43200),
        channels: z.array(z.enum(["in_app", "web_push", "email", "sms"])).min(1),
      })
    )
    .max(5),
})

const patchSchema = z.object({
  id: z.string().min(1),
  action: z.enum(["snooze", "dismiss"]),
  snoozeMinutes: z.number().int().min(5).max(1440).optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listUserReminders(auth.actor.branchId, auth.actor.userId)
  return NextResponse.json({ items })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = upsertSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "Geçersiz hatırlatıcı verisi" }, { status: 400 })

    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`reminders:${auth.actor.userId}`, 40, 60_000)
    if (rateRes) return rateRes

    const cleanEventId = parsed.data.eventId.replace(/^appointment-/, "").split("__")[0]
    const items = await upsertEventReminders(cleanEventId, parsed.data.reminders, auth.actor)
    return NextResponse.json({ items }, { status: 201 })
  } catch (err) {
    console.error("POST /api/calendar/reminders error:", err)
    return NextResponse.json({ error: "Hatırlatıcı kaydedilemedi." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const parsed = patchSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "Geçersiz erteleme verisi" }, { status: 400 })

    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const res = await snoozeOrDismissReminder(
      parsed.data.id,
      parsed.data.action,
      parsed.data.snoozeMinutes ?? 10,
      auth.actor
    )
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("PATCH /api/calendar/reminders error:", err)
    return NextResponse.json({ error: "Hatırlatıcı güncellenemedi." }, { status: 500 })
  }
}
