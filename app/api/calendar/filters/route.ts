import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { logCalendarAudit, requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { listSavedFilters } from "@/lib/calendar/server/metaService"

const createFilterSchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(1).max(80),
  isShared: z.boolean().default(false),
  isDefault: z.boolean().default(false),
  filter: z.object({
    categoryIds: z.array(z.string()).optional(),
    ownerIds: z.array(z.string()).optional(),
    resourceIds: z.array(z.string()).optional(),
    priorities: z.array(z.enum(["low", "normal", "high", "urgent"])).optional(),
    relatedTypes: z.array(z.string()).optional(),
    statuses: z.array(z.enum(["scheduled", "completed", "cancelled"])).optional(),
    search: z.string().optional(),
    viewMode: z.enum(["day", "week", "month", "agenda", "resource"]).optional(),
  }),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listSavedFilters(auth.actor.branchId, auth.actor.userId)
  return NextResponse.json({ items })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createFilterSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz kayıtlı filtre verisi" }, { status: 400 })
    }

    const auth = await requireCalendarActor("create", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`filters:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const created = await prisma.calendarSavedFilter.create({
      data: {
        branchId: auth.actor.branchId,
        userId: auth.actor.userId,
        name: parsed.data.name.trim(),
        isShared: parsed.data.isShared && auth.actor.isAdmin,
        isDefault: parsed.data.isDefault,
        filterJson: JSON.stringify(parsed.data.filter),
      },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "CREATE_CALENDAR_SAVED_FILTER",
      resourceId: created.id,
      summary: `Kayıtlı takvim filtresi eklendi: ${created.name}`,
    })

    return NextResponse.json(
      {
        item: {
          id: created.id,
          branchId: created.branchId,
          userId: created.userId,
          name: created.name,
          isShared: created.isShared,
          isDefault: created.isDefault,
          filter: parsed.data.filter,
        },
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("POST /api/calendar/filters hatası:", error)
    return NextResponse.json({ error: "Filtre kaydedilemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarActor("delete")
  if (auth instanceof NextResponse) return auth

  const existing = await prisma.calendarSavedFilter.findUnique({ where: { id } }).catch(() => null)
  if (!existing) return NextResponse.json({ error: "Filtre bulunamadı." }, { status: 404 })
  if (existing.userId !== auth.actor.userId && !auth.actor.isAdmin) {
    return NextResponse.json({ error: "Bu filtreyi silme yetkiniz yok." }, { status: 403 })
  }

  await prisma.calendarSavedFilter.delete({ where: { id } })
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_SAVED_FILTER",
    resourceId: id,
    summary: `Kayıtlı takvim filtresi silindi: ${existing.name}`,
  })
  return NextResponse.json({ success: true })
}
