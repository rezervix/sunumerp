import { NextResponse } from "next/server"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { searchCalendarLinkableRecords } from "@/lib/calendar/server/recordLinkWrapper"

export async function GET(req: Request) {
  const auth = await requireCalendarActor("read")
  if (auth instanceof NextResponse) return auth

  const rateRes = enforceCalendarRateLimit(`picker:${auth.actor.userId}`, 90, 60_000)
  if (rateRes) return rateRes

  const { searchParams } = new URL(req.url)
  const q = searchParams.get("q") || ""
  const type = searchParams.get("type") || undefined
  const limit = parseInt(searchParams.get("limit") || "25", 10) || 25

  try {
    const data = await searchCalendarLinkableRecords({
      userId: auth.actor.userId,
      query: q,
      type,
      limit,
    })
    return NextResponse.json(data)
  } catch (error) {
    console.error("GET /api/calendar/records/picker hatası:", error)
    return NextResponse.json({ error: "İlişkili kayıtlar aranamadı." }, { status: 500 })
  }
}
