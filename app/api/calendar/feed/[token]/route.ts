import { NextResponse } from "next/server"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { servePublicCalendarFeed } from "@/lib/calendar/server/metaService"

/**
 * GET /api/calendar/feed/[token]
 *
 * Google Takvim / Outlook / telefon takvimi uygulamalarına salt okunur abonelik
 * (WebCal / ICS) olarak eklenebilen tahmin edilemez, iptal edilebilir besleme ucu.
 * Özel etkinlikler HER ZAMAN yalnızca "Meşgul" olarak yazılır.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const rateKey = `feed-public:${(token || "").slice(0, 12)}`
  const rateRes = enforceCalendarRateLimit(rateKey, 30, 60_000)
  if (rateRes) return rateRes

  const res = await servePublicCalendarFeed(token)
  if (res.status !== 200 || !res.ics) {
    return NextResponse.json({ error: res.error || "Besleme bulunamadı." }, { status: res.status })
  }

  return new NextResponse(res.ics, {
    status: 200,
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="sunum-erp-takvim.ics"',
      "Cache-Control": "private, max-age=300",
    },
  })
}
