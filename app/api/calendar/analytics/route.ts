import { NextResponse } from "next/server"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  computeCalendarAnalytics,
  exportCalendarAnalyticsBuffer,
} from "@/lib/calendar/server/analyticsService"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const rateRes = enforceCalendarRateLimit(`analytics:${auth.actor.userId}`, 30, 60_000)
  if (rateRes) return rateRes

  const now = new Date()
  const defaultFrom = new Date(now.getTime() - 90 * 86400000)
  const defaultTo = new Date(now.getTime() + 30 * 86400000)
  const from = searchParams.get("from") ? new Date(searchParams.get("from")!) : defaultFrom
  const to = searchParams.get("to") ? new Date(searchParams.get("to")! + "T23:59:59.999Z") : defaultTo

  try {
    const analytics = await computeCalendarAnalytics({
      branchId: auth.actor.branchId,
      viewerUserId: auth.actor.userId,
      viewerIsAdmin: auth.actor.isAdmin,
      from,
      to,
      ownerId: searchParams.get("ownerId"),
      department: searchParams.get("department"),
      categoryId: searchParams.get("categoryId"),
    })

    const format = searchParams.get("format")
    if (format === "xlsx" || format === "pdf") {
      const buf = exportCalendarAnalyticsBuffer(analytics, format)
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type":
            format === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="takvim-analiz-${analytics.range.from}.${format}"`,
        },
      })
    }

    return NextResponse.json(analytics)
  } catch (err) {
    console.error("GET /api/calendar/analytics error:", err)
    return NextResponse.json({ error: "Takvim analizi hesaplanamadı." }, { status: 500 })
  }
}
