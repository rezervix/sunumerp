import { NextResponse } from "next/server"
import { z } from "zod"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  getPublicRsvpInvite,
  submitPublicRsvpResponse,
} from "@/lib/calendar/server/inviteApprovalService"

const publicRsvpSchema = z.object({
  responseStatus: z.enum(["accepted", "declined", "tentative"]),
  comment: z.string().max(600).nullable().optional(),
  proposedStartDate: z.string().nullable().optional(),
  proposedEndDate: z.string().nullable().optional(),
  proposedNote: z.string().max(400).nullable().optional(),
})

/**
 * Dış katılımcı için giriş gerektirmeyen süreli tahmin edilemez token RSVP ucu.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params
  const rateRes = enforceCalendarRateLimit(`public-rsvp:${(token || "").slice(0, 10)}`, 30, 60_000)
  if (rateRes) return rateRes

  const res = await getPublicRsvpInvite(token)
  if (res.status !== 200) {
    return NextResponse.json({ error: res.error }, { status: res.status })
  }

  const { searchParams } = new URL(req.url)
  if (searchParams.get("download") === "ics") {
    return new NextResponse(res.invite.icsContent, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'attachment; filename="davet.ics"',
      },
    })
  }

  return NextResponse.json({ invite: res.invite })
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params
    const rateRes = enforceCalendarRateLimit(`public-rsvp-post:${(token || "").slice(0, 10)}`, 15, 60_000)
    if (rateRes) return rateRes

    const body = await req.json()
    const parsed = publicRsvpSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz yanıt bilgisi" }, { status: 400 })
    }

    const res = await submitPublicRsvpResponse(token, parsed.data)
    if (res.status !== 200) {
      return NextResponse.json({ error: res.error }, { status: res.status })
    }
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("POST /api/calendar/rsvp/[token] error:", err)
    return NextResponse.json({ error: "Davet yanıtı işlenemedi." }, { status: 500 })
  }
}
