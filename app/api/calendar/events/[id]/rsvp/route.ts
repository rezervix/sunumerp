import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { loadBranchShares } from "@/lib/calendar/server/accessControl"
import { submitInternalRsvpResponse } from "@/lib/calendar/server/inviteApprovalService"

const rsvpSchema = z.object({
  responseStatus: z.enum(["accepted", "declined", "tentative", "needs_action"]),
  comment: z.string().max(600).nullable().optional(),
  proposedStartDate: z.string().nullable().optional(),
  proposedEndDate: z.string().nullable().optional(),
  proposedNote: z.string().max(400).nullable().optional(),
  onBehalfOfUserId: z.string().nullable().optional(),
})

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireCalendarActor("read")
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`rsvp:${auth.actor.userId}`, 40, 60_000)
    if (rateRes) return rateRes

    const body = await req.json()
    const parsed = rsvpSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz davet yanıtı", details: parsed.error.flatten() }, { status: 400 })
    }

    const { id } = await params
    const cleanId = id.replace(/^appointment-/, "").split("__")[0]
    const shares = await loadBranchShares(auth.actor.branchId)
    const res = await submitInternalRsvpResponse(cleanId, parsed.data, auth.actor, shares)
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    return NextResponse.json({ success: true })
  } catch (err) {
    console.error("POST /api/calendar/events/[id]/rsvp error:", err)
    return NextResponse.json({ error: "Yanıt kaydedilemedi." }, { status: 500 })
  }
}
