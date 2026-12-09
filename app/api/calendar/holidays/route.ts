import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import {
  logCalendarAudit,
  requireCalendarActor,
  requireCalendarAdmin,
} from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { listCalendarHolidays } from "@/lib/calendar/server/metaService"

const createHolidaySchema = z.object({
  branchId: z.string().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  title: z.string().min(1).max(120),
  countryCode: z.string().max(8).default("TR"),
  isRecurringYearly: z.boolean().default(false),
  isWorkingDay: z.boolean().default(false),
  note: z.string().max(400).nullable().optional(),
})

const patchHolidaySchema = createHolidaySchema.partial().extend({
  id: z.string().min(1),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listCalendarHolidays(auth.actor.branchId)
  return NextResponse.json({ items })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createHolidaySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz tatil verisi", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarAdmin(parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`holidays:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const created = await prisma.calendarHoliday.create({
      data: {
        branchId: parsed.data.branchId ?? null,
        date: parsed.data.date,
        endDate: parsed.data.endDate ?? null,
        title: parsed.data.title.trim(),
        countryCode: parsed.data.countryCode,
        isRecurringYearly: parsed.data.isRecurringYearly,
        isWorkingDay: parsed.data.isWorkingDay,
        isSample: false,
        note: parsed.data.note ?? null,
        createdById: auth.actor.userId,
      },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "CREATE_CALENDAR_HOLIDAY",
      resourceId: created.id,
      summary: `Tatil günü eklendi: ${created.title} (${created.date})`,
    })

    return NextResponse.json({ item: created }, { status: 201 })
  } catch (error) {
    console.error("POST /api/calendar/holidays hatası:", error)
    return NextResponse.json({ error: "Tatil günü eklenemedi." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const parsed = patchHolidaySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz tatil güncelleme verisi" }, { status: 400 })
    }

    const auth = await requireCalendarAdmin()
    if (auth instanceof NextResponse) return auth

    const { id, ...rest } = parsed.data
    const updated = await prisma.calendarHoliday.update({
      where: { id },
      data: { ...rest, isSample: false },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "UPDATE_CALENDAR_HOLIDAY",
      resourceId: id,
      summary: `Tatil günü güncellendi: ${updated.title}`,
    })
    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("PATCH /api/calendar/holidays hatası:", error)
    return NextResponse.json({ error: "Tatil günü güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarAdmin()
  if (auth instanceof NextResponse) return auth

  await prisma.calendarHoliday.delete({ where: { id } })
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_HOLIDAY",
    resourceId: id,
    summary: "Tatil günü silindi",
  })
  return NextResponse.json({ success: true })
}
