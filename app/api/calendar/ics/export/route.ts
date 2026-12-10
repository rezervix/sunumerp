import { NextResponse } from "next/server"
import { logCalendarAudit, requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { exportCalendarToIcs } from "@/lib/calendar/server/calendarService"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const rateRes = enforceCalendarRateLimit(`ics-export:${auth.actor.userId}`, 20, 60_000)
  if (rateRes) return rateRes

  const fromStr = searchParams.get("from")
  const toStr = searchParams.get("to")
  const now = new Date()
  const from = fromStr ? new Date(fromStr) : new Date(now.getFullYear(), now.getMonth(), 1)
  const to = toStr ? new Date(toStr) : new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59)

  const ownerIds = searchParams.get("ownerIds")?.split(",").filter(Boolean)
  const categoryIds = searchParams.get("categoryIds")?.split(",").filter(Boolean)

  try {
    const ics = await exportCalendarToIcs({
      branchId: auth.actor.branchId,
      viewerUserId: auth.actor.userId,
      from,
      to,
      calendarName: "Sunum ERP Takvim",
      maskAllPrivate: false, // Yetkili olduğu kendi özel etkinliklerini görür; başkalarınınki daima "Meşgul"
      ownerIds,
      categoryIds,
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "EXPORT_CALENDAR_ICS",
      summary: `Takvim ICS olarak dışa aktarıldı (${from.toISOString().slice(0, 10)} – ${to.toISOString().slice(0, 10)})`,
    })

    const fileName = `sunum-takvim-${from.toISOString().slice(0, 10)}.ics`
    return new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    })
  } catch (error) {
    console.error("GET /api/calendar/ics/export hatası:", error)
    return NextResponse.json({ error: "ICS dışa aktarma başarısız." }, { status: 500 })
  }
}
