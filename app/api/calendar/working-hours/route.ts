import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  listCalendarWorkingHours,
  upsertCalendarWorkingHours,
} from "@/lib/calendar/server/metaService"
import { resolveWorkingHoursForUser } from "@/lib/calendar/server/calendarService"

const dayRuleSchema = z.object({
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
  breakStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  breakEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
})

const upsertSchema = z.object({
  branchId: z.string().optional(),
  scopeType: z.enum(["default", "team", "user"]).default("user"),
  userId: z.string().nullable().optional(),
  department: z.string().max(120).nullable().optional(),
  timezone: z.string().min(2).max(80).default("Europe/Istanbul"),
  weekStartDay: z.union([z.literal(0), z.literal(1)]).default(1),
  schedule: z.record(z.string(), dayRuleSchema),
  defaultView: z.enum(["day", "week", "month", "agenda", "resource"]).nullable().optional(),
  shortcutKey: z.string().max(4).nullable().optional(),
  defaultReminderMinutes: z.number().int().min(0).max(43200).optional(),
  dailyDigestEnabled: z.boolean().optional(),
  dailyDigestTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const [resolved, all] = await Promise.all([
    resolveWorkingHoursForUser(auth.actor.branchId, auth.actor.userId, auth.actor.department),
    listCalendarWorkingHours(auth.actor.branchId),
  ])
  return NextResponse.json({ resolved, items: all })
}

export async function PUT(req: Request) {
  try {
    const body = await req.json()
    const parsed = upsertSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz çalışma saatleri verisi", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const auth = await requireCalendarActor("update", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`wh:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const isOrgScope = parsed.data.scopeType === "default" || parsed.data.scopeType === "team"
    const isOtherUser =
      parsed.data.scopeType === "user" &&
      parsed.data.userId &&
      parsed.data.userId !== auth.actor.userId

    if ((isOrgScope || isOtherUser) && !auth.actor.isAdmin) {
      return NextResponse.json(
        { error: "Kurum/ekip veya başka kullanıcı çalışma saatleri için yönetici yetkisi gerekir." },
        { status: 403 }
      )
    }

    const saved = await upsertCalendarWorkingHours(parsed.data, auth.actor)
    return NextResponse.json({ item: saved })
  } catch (error) {
    console.error("PUT /api/calendar/working-hours hatası:", error)
    return NextResponse.json({ error: "Çalışma saatleri kaydedilemedi." }, { status: 500 })
  }
}
