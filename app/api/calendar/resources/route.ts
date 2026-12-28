import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import {
  logCalendarAudit,
  requireCalendarActor,
  requireCalendarAdmin,
} from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  listCalendarResources,
  listErpResourceCandidates,
} from "@/lib/calendar/server/metaService"
import { intervalsOverlap } from "@/lib/calendar/pure/conflicts"

const colorEnum = z.enum(["brand", "sky", "navy", "ok", "warn", "bad", "teal", "indigo", "rose", "slate"])

const createResourceSchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(1).max(120),
  type: z.enum(["room", "vehicle", "equipment"]),
  capacity: z.number().int().min(1).max(1000).nullable().optional(),
  location: z.string().max(240).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  colorKey: colorEnum.default("sky"),
  sourceModel: z.string().max(80).nullable().optional(),
  sourceRecordId: z.string().max(120).nullable().optional(),
})

const patchResourceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  type: z.enum(["room", "vehicle", "equipment"]).optional(),
  capacity: z.number().int().min(1).max(1000).nullable().optional(),
  location: z.string().max(240).nullable().optional(),
  description: z.string().max(1000).nullable().optional(),
  colorKey: colorEnum.optional(),
  isActive: z.boolean().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const includeInactive = searchParams.get("includeInactive") === "1"
  const includeCandidates = searchParams.get("includeCandidates") === "1"
  const fromStr = searchParams.get("from")
  const toStr = searchParams.get("to")
  const excludeEventId = searchParams.get("excludeEventId")

  const items = await listCalendarResources(auth.actor.branchId, includeInactive)

  // İstenen zaman aralığında müsaitlik bilgisi hesapla
  let availabilityById: Record<string, { available: boolean; busyCount: number }> | undefined
  if (fromStr && toStr) {
    const fMs = new Date(fromStr).getTime()
    const tMs = new Date(toStr).getTime()
    if (!Number.isNaN(fMs) && !Number.isNaN(tMs) && tMs > fMs) {
      const bookings = await prisma.calendarResourceBooking
        .findMany({ where: { branchId: auth.actor.branchId } })
        .catch(() => [])
      availabilityById = {}
      for (const r of items) {
        const overlapping = (bookings as any[]).filter((b) => {
          if (b.status === "cancelled" || b.resourceId !== r.id) return false
          if (excludeEventId && b.eventId === excludeEventId) return false
          return intervalsOverlap(
            fMs,
            tMs,
            new Date(b.startDate).getTime(),
            new Date(b.endDate).getTime()
          )
        })
        availabilityById[r.id] = {
          available: overlapping.length === 0,
          busyCount: overlapping.length,
        }
      }
    }
  }

  const candidates = includeCandidates ? await listErpResourceCandidates() : undefined
  return NextResponse.json({ items, availabilityById, candidates })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createResourceSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz kaynak verisi", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarAdmin(parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`resources:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const created = await prisma.calendarResource.create({
      data: {
        branchId: auth.actor.branchId,
        name: parsed.data.name.trim(),
        type: parsed.data.type,
        capacity: parsed.data.capacity ?? null,
        location: parsed.data.location ?? null,
        description: parsed.data.description ?? null,
        colorKey: parsed.data.colorKey,
        sourceModel: parsed.data.sourceModel ?? null,
        sourceRecordId: parsed.data.sourceRecordId ?? null,
        createdById: auth.actor.userId,
      },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "CREATE_CALENDAR_RESOURCE",
      resourceId: created.id,
      summary: `Takvim kaynağı oluşturuldu: ${created.name} (${created.type})`,
    })

    return NextResponse.json({ item: created }, { status: 201 })
  } catch (error) {
    console.error("POST /api/calendar/resources hatası:", error)
    return NextResponse.json({ error: "Kaynak oluşturulamadı." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const parsed = patchResourceSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz kaynak güncelleme verisi" }, { status: 400 })
    }

    const auth = await requireCalendarAdmin()
    if (auth instanceof NextResponse) return auth

    const { id, ...rest } = parsed.data
    const updated = await prisma.calendarResource.update({ where: { id }, data: rest })
    await logCalendarAudit({
      actor: auth.actor,
      action: "UPDATE_CALENDAR_RESOURCE",
      resourceId: id,
      summary: `Takvim kaynağı güncellendi: ${updated.name}`,
    })
    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("PATCH /api/calendar/resources hatası:", error)
    return NextResponse.json({ error: "Kaynak güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarAdmin()
  if (auth instanceof NextResponse) return auth

  await prisma.calendarResource.update({ where: { id }, data: { isActive: false } })
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_RESOURCE",
    resourceId: id,
    summary: "Takvim kaynağı pasifleştirildi",
  })
  return NextResponse.json({ success: true })
}
