import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { logCalendarAudit, requireCalendarAdmin } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  createWebhookSubscription,
  listWebhookSubscriptions,
  retryWebhookDeliveryLog,
} from "@/lib/calendar/server/eventBusAndWebhooks"

const eventEnum = z.enum([
  "CalendarEventCreated",
  "CalendarEventUpdated",
  "CalendarEventCancelled",
  "CalendarEventResponded",
  "CalendarReminderSent",
])

const createSchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(1).max(120),
  url: z.string().url().max(600),
  secret: z.string().max(200).optional(),
  events: z.array(eventEnum).min(1),
  maxRetries: z.number().int().min(1).max(5).optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarAdmin(searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const data = await listWebhookSubscriptions(auth.actor.branchId)
  return NextResponse.json(data)
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const auth = await requireCalendarAdmin(body?.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`webhooks:${auth.actor.userId}`, 20, 60_000)
    if (rateRes) return rateRes

    if (body?.action === "retry" && typeof body.logId === "string") {
      const log = await retryWebhookDeliveryLog(body.logId, auth.actor)
      if (!log) return NextResponse.json({ error: "Teslimat günlüğü bulunamadı." }, { status: 404 })
      return NextResponse.json({ log })
    }

    const parsed = createSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz webhook verisi", details: parsed.error.flatten() }, { status: 400 })
    }

    const res = await createWebhookSubscription(parsed.data, auth.actor)
    return NextResponse.json(res, { status: 201 })
  } catch (err) {
    console.error("POST /api/calendar/webhooks error:", err)
    return NextResponse.json({ error: "Webhook oluşturulamadı." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarAdmin()
  if (auth instanceof NextResponse) return auth

  await prisma.calendarWebhookSubscription.delete({ where: { id } }).catch(() => {})
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_WEBHOOK",
    resourceId: id,
    summary: "Takvim webhook aboneliği silindi",
  })
  return NextResponse.json({ success: true })
}
