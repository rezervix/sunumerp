import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor, requireCalendarAdmin } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  listCalendarSyncConfigs,
  syncAutoModuleEvents,
  upsertCalendarSyncConfig,
} from "@/lib/calendar/server/autoSyncService"
import type { CalendarSyncModuleKey } from "@/lib/calendar/pure/part2Types"

const putSchema = z.object({
  branchId: z.string().optional(),
  sourceModule: z.enum([
    "todo",
    "order",
    "finance",
    "purchase_order",
    "shipment",
    "vehicle_doc",
    "vehicle_maintenance",
    "rma",
    "leave",
    "rent_reservation",
    "hotel_reservation",
    "tour_booking",
  ]),
  enabled: z.boolean(),
  allowWriteBack: z.boolean().default(false),
  categoryId: z.string().nullable().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listCalendarSyncConfigs(auth.actor.branchId)
  return NextResponse.json({ items })
}

export async function PUT(req: Request) {
  try {
    const body = await req.json()
    const parsed = putSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "Geçersiz senkron ayarı" }, { status: 400 })

    const auth = await requireCalendarAdmin(parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const item = await upsertCalendarSyncConfig(
      {
        sourceModule: parsed.data.sourceModule as CalendarSyncModuleKey,
        enabled: parsed.data.enabled,
        allowWriteBack: parsed.data.allowWriteBack,
        categoryId: parsed.data.categoryId ?? null,
      },
      auth.actor
    )
    return NextResponse.json({ item })
  } catch (err) {
    console.error("PUT /api/calendar/sync error:", err)
    return NextResponse.json({ error: "Senkron ayarı kaydedilemedi." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const auth = await requireCalendarAdmin(body?.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`sync:${auth.actor.userId}`, 10, 60_000)
    if (rateRes) return rateRes

    const report = await syncAutoModuleEvents(auth.actor.branchId)
    return NextResponse.json({ success: true, report })
  } catch (err) {
    console.error("POST /api/calendar/sync error:", err)
    return NextResponse.json({ error: "Modül senkronizasyonu başarısız." }, { status: 500 })
  }
}
