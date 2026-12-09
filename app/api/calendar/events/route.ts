import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { jwtVerify } from "jose"
import { z } from "zod"
import { isDemoModeActive, getMockData } from "@/lib/data-controller"
import { isSuperAdminUser } from "@/lib/auth/server-permission"
import type {
  CalendarEventOccurrence,
  CalendarEventPriority,
  CalendarEventStatus,
  LegacyCalendarEventType,
} from "@/lib/calendar/pure/types"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { createCalendarEvent, listCalendarEvents } from "@/lib/calendar/server/calendarService"

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-change-this"

async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get("auth-token")?.value
  if (!token) return null
  try {
    const secret = new TextEncoder().encode(JWT_SECRET)
    const { payload } = await jwtVerify(token, secret)
    return payload as { userId: string }
  } catch {
    return null
  }
}

/**
 * Geriye uyumluluk için dışa aktarılan eski arayüz (tüm yeni alanlar opsiyoneldir).
 */
export interface CalendarEvent extends CalendarEventOccurrence {}

function parseCsvParam(val: string | null): string[] | undefined {
  if (!val) return undefined
  const list = val
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  return list.length > 0 ? list : undefined
}

const createEventSchema = z.object({
  branchId: z.string().min(1).optional(),
  title: z.string().min(1, "Başlık zorunludur").max(200),
  description: z.string().max(5000).nullable().optional(),
  startDate: z.string().min(1, "Başlangıç tarihi zorunludur"),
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
  prepNote: z.string().max(4000).nullable().optional(),
  templateId: z.string().nullable().optional(),
  clientSyncId: z.string().max(120).nullable().optional(),
  reminders: z
    .array(
      z.object({
        minutesBefore: z.number().int().min(0).max(43200),
        channels: z.array(z.enum(["in_app", "web_push", "email", "sms"])).min(1),
      })
    )
    .max(5)
    .optional(),
  agendaItems: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        durationMinutes: z.number().int().min(1).max(240).optional(),
        notes: z.string().max(1000).nullable().optional(),
        isActionItem: z.boolean().optional(),
        assigneeUserId: z.string().nullable().optional(),
        dueDate: z.string().nullable().optional(),
      })
    )
    .max(30)
    .optional(),
})

/**
 * GET /api/calendar/events
 *
 * Eski sözleşme korunur (varsayılan JSON dizisi döner; `envelope=1` ile sayfalı zarf).
 * Eski API yetki davranışı değiştirilmez.
 * Yeni opsiyonel parametreler: from, to, categoryId(s), ownerId(s)/userId, resourceId(s),
 * relatedType, relatedId, priority/priorities, status/statuses, q/search, includeLegacy,
 * resolveRelated, page, limit, envelope.
 */
export async function GET(req: Request) {
  const demoMode = isDemoModeActive()
  const session = await getSession()

  if (!demoMode && !session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const branchId = searchParams.get("branchId") || (demoMode ? "local-debug-branch" : null)
  if (!branchId) return NextResponse.json({ error: "branchId gerekli" }, { status: 400 })

  const fromStr = searchParams.get("from")
  const toStr = searchParams.get("to")
  const now = new Date()
  const from = fromStr ? new Date(fromStr) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = toStr ? new Date(toStr) : new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59)

  // Tarih yalnızca YYYY-MM-DD verildiyse gün sonunu dahil et
  if (toStr && /^\d{4}-\d{2}-\d{2}$/.test(toStr)) {
    to.setUTCHours(23, 59, 59, 999)
  }

  const viewerUserId = session?.userId || (demoMode ? "user-admin" : null)
  const viewerIsAdmin = viewerUserId
    ? await isSuperAdminUser(viewerUserId).catch(() => demoMode)
    : false

  const categoryIds = parseCsvParam(searchParams.get("categoryIds") || searchParams.get("categoryId"))
  const ownerIds = parseCsvParam(
    searchParams.get("ownerIds") || searchParams.get("ownerId") || searchParams.get("userId")
  )
  const resourceIds = parseCsvParam(searchParams.get("resourceIds") || searchParams.get("resourceId"))
  const priorities = parseCsvParam(
    searchParams.get("priorities") || searchParams.get("priority")
  ) as CalendarEventPriority[] | undefined
  const statuses = parseCsvParam(
    searchParams.get("statuses") || searchParams.get("status")
  ) as CalendarEventStatus[] | undefined
  const includeLegacyTypes = parseCsvParam(searchParams.get("types")) as
    | LegacyCalendarEventType[]
    | undefined
  const includeAllLegacy = searchParams.get("includeLegacy") !== "0"
  const resolveRelated = searchParams.get("resolveRelated") === "1"
  const search = searchParams.get("q") || searchParams.get("search")
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1)
  const limit = Math.min(1000, Math.max(1, parseInt(searchParams.get("limit") || "500", 10) || 500))
  const wantsEnvelope = searchParams.get("envelope") === "1"

  try {
    const result = await listCalendarEvents({
      branchId,
      viewerUserId,
      viewerIsAdmin,
      from,
      to,
      categoryIds,
      ownerIds,
      resourceIds,
      relatedType: searchParams.get("relatedType"),
      relatedId: searchParams.get("relatedId"),
      priorities,
      statuses,
      search,
      includeLegacyTypes,
      includeAllLegacy,
      resolveRelated,
      page,
      limit,
    })

    if (wantsEnvelope) {
      return NextResponse.json(result)
    }

    // DB boşsa ve demo modundaysa eski geriye uyumlu mock fallback
    if (
      demoMode &&
      result.items.length === 0 &&
      !search &&
      !categoryIds &&
      !ownerIds &&
      !resourceIds &&
      !searchParams.get("relatedType")
    ) {
      return NextResponse.json(getMockData("calendar_events") || [])
    }

    return NextResponse.json(result.items, {
      headers: {
        "X-Total-Count": String(result.total),
        "X-Page": String(result.page),
        "X-Has-More": String(result.hasMore),
      },
    })
  } catch (error) {
    console.error("Calendar events hatası:", error)
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 })
  }
}

/**
 * POST /api/calendar/events — Yeni takvim etkinliği oluşturur (sunucu yetki, doğrulama,
 * atomik kaynak çakışma kontrolü, alternatif önerisi ve audit log).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createEventSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz etkinlik verisi", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const auth = await requireCalendarActor("create", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`events:create:${auth.actor.userId}`, 45, 60_000)
    if (rateRes) return rateRes

    const outcome = await createCalendarEvent(parsed.data, auth.actor)
    if (!outcome.ok) {
      return NextResponse.json(
        {
          error: outcome.error,
          conflictResult: outcome.conflictResult,
        },
        { status: outcome.status }
      )
    }

    return NextResponse.json(
      { event: outcome.event, conflictResult: outcome.conflictResult },
      { status: 201 }
    )
  } catch (error) {
    console.error("POST /api/calendar/events hatası:", error)
    return NextResponse.json({ error: "Etkinlik oluşturulamadı." }, { status: 500 })
  }
}
