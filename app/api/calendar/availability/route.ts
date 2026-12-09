import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  listCalendarEvents,
  loadPersonnelLeaveBlocks,
  resolveWorkingHoursForUser,
} from "@/lib/calendar/server/calendarService"
import { listCalendarHolidays } from "@/lib/calendar/server/metaService"
import { buildDayBusyRows, findCommonAvailableSlots } from "@/lib/calendar/pure/scheduling"
import type { ExistingBusyOccurrence } from "@/lib/calendar/pure/conflicts"
import type { CalendarWorkingHoursDTO } from "@/lib/calendar/pure/types"
import { addDaysToYmd } from "@/lib/calendar/pure/timezone"

const availSchema = z.object({
  branchId: z.string().optional(),
  startYmd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  daysCount: z.number().int().min(1).max(14).default(7),
  durationMinutes: z.number().int().min(15).max(480).default(60),
  viewerTimezone: z.string().default("Europe/Istanbul"),
  participantUserIds: z.array(z.string()).default([]),
  resourceIds: z.array(z.string()).default([]),
  excludeEventId: z.string().optional(),
})

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = availSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz müsaitlik sorgusu", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarActor("read", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`availability:${auth.actor.userId}`, 60, 60_000)
    if (rateRes) return rateRes

    const fromDate = new Date(`${addDaysToYmd(parsed.data.startYmd, -1)}T00:00:00.000Z`)
    const toDate = new Date(`${addDaysToYmd(parsed.data.startYmd, parsed.data.daysCount + 1)}T23:59:59.999Z`)

    const [listed, usersRaw, resourcesRaw, holidays, leaveBlocks, defaultWh] = await Promise.all([
      listCalendarEvents({
        branchId: auth.actor.branchId,
        viewerUserId: auth.actor.userId,
        viewerIsAdmin: auth.actor.isAdmin,
        from: fromDate,
        to: toDate,
        includeAllLegacy: false,
        limit: 1000,
      }),
      prisma.user.findMany().catch(() => []),
      prisma.calendarResource.findMany({ where: { branchId: auth.actor.branchId } }).catch(() => []),
      listCalendarHolidays(auth.actor.branchId),
      loadPersonnelLeaveBlocks(),
      resolveWorkingHoursForUser(auth.actor.branchId, auth.actor.userId, auth.actor.department),
    ])

    const usersById: Record<string, { id: string; fullName: string }> = {}
    for (const u of usersRaw as any[]) {
      usersById[u.id] = { id: u.id, fullName: u.fullName || u.name || u.username || "Kullanıcı" }
    }
    const resourcesById: Record<string, { id: string; name: string }> = {}
    for (const r of resourcesRaw as any[]) {
      resourcesById[r.id] = { id: r.id, name: r.name }
    }

    const workingHoursByUser: Record<string, CalendarWorkingHoursDTO> = {}
    for (const uid of parsed.data.participantUserIds) {
      const u = (usersRaw as any[]).find((x) => x.id === uid)
      workingHoursByUser[uid] = await resolveWorkingHoursForUser(
        auth.actor.branchId,
        uid,
        u?.department ?? null
      )
    }

    // Özel etkinlikler yalnızca opak "Meşgul" olarak geçirilir
    const existingOccurrences: ExistingBusyOccurrence[] = listed.items.map((o) => ({
      eventId: o.masterEventId || o.id.replace(/^appointment-/, ""),
      occurrenceDate: o.occurrenceDate,
      title: o.isMaskedPrivate ? "Meşgul" : o.title,
      isMaskedPrivate: o.isMaskedPrivate,
      startDate: o.date,
      endDate: o.endDate || new Date(new Date(o.date).getTime() + 3600000).toISOString(),
      allDay: o.allDay,
      status: o.status,
      busyStatus: o.busyStatus,
      ownerId: o.ownerId,
      ownerName: o.ownerName,
      attendeeUserIds: (o.attendees || []).map((a) => a.userId).filter((x): x is string => Boolean(x)),
      resourceIds: o.resourceIds || [],
    }))

    const slots = findCommonAvailableSlots({
      startYmd: parsed.data.startYmd,
      daysCount: parsed.data.daysCount,
      durationMinutes: parsed.data.durationMinutes,
      viewerTimezone: parsed.data.viewerTimezone,
      participantUserIds: parsed.data.participantUserIds,
      resourceIds: parsed.data.resourceIds,
      usersById,
      resourcesById,
      workingHoursByUser,
      defaultWorkingHours: defaultWh,
      existingOccurrences,
      holidays,
      leaveBlocks,
      excludeEventId: parsed.data.excludeEventId,
      limit: 8,
    })

    const busyRows = buildDayBusyRows({
      ymd: parsed.data.startYmd,
      viewerTimezone: parsed.data.viewerTimezone,
      participantUserIds: parsed.data.participantUserIds,
      resourceIds: parsed.data.resourceIds,
      usersById,
      resourcesById,
      workingHoursByUser,
      defaultWorkingHours: defaultWh,
      existingOccurrences,
      holidays,
      leaveBlocks,
      excludeEventId: parsed.data.excludeEventId,
    })

    return NextResponse.json({ slots, busyRows })
  } catch (err) {
    console.error("POST /api/calendar/availability error:", err)
    return NextResponse.json({ error: "Müsaitlik hesaplanamadı." }, { status: 500 })
  }
}
