import { NextResponse } from "next/server"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { getCalendarBootstrapData } from "@/lib/calendar/server/metaService"

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const branchId = searchParams.get("branchId")

  const auth = await requireCalendarActor("read", branchId)
  if (auth instanceof NextResponse) return auth

  try {
    const data = await getCalendarBootstrapData(auth.actor)
    return NextResponse.json(data)
  } catch (error) {
    console.error("GET /api/calendar/bootstrap hatası:", error)
    return NextResponse.json({ error: "Takvim başlangıç verileri yüklenemedi." }, { status: 500 })
  }
}
