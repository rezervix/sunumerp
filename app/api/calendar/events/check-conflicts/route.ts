import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { checkServerEventConflicts } from "@/lib/calendar/server/calendarService"

const checkSchema = z.object({
  branchId: z.string().optional(),
  excludeEventId: z.string().optional(),
  occurrenceDate: z.string().optional(),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  allDay: z.boolean().optional(),
  allDayStartDate: z.string().nullable().optional(),
  allDayEndDate: z.string().nullable().optional(),
  timezone: z.string().optional(),
  busyStatus: z.enum(["busy", "free", "tentative", "out_of_office"]).optional(),
  ownerId: z.string().nullable().optional(),
  attendeeUserIds: z.array(z.string()).optional(),
  resourceIds: z.array(z.string()).optional(),
})

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = checkSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz çakışma kontrol verisi", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const auth = await requireCalendarActor("read", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`conflicts:${auth.actor.userId}`, 120, 60_000)
    if (rateRes) return rateRes

    const result = await checkServerEventConflicts({
      ...parsed.data,
      branchId: auth.actor.branchId,
      viewerUserId: auth.actor.userId,
    })

    return NextResponse.json(result)
  } catch (error) {
    console.error("POST /api/calendar/events/check-conflicts hatası:", error)
    return NextResponse.json({ error: "Çakışma kontrolü yapılamadı." }, { status: 500 })
  }
}
