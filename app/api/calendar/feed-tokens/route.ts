import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  createOrRegenerateFeedToken,
  listUserFeedTokens,
  revokeFeedToken,
} from "@/lib/calendar/server/metaService"

const createTokenSchema = z.object({
  branchId: z.string().optional(),
  label: z.string().min(1).max(120).optional(),
  expiresInDays: z.number().int().min(1).max(1095).nullable().optional(),
  revokeExistingId: z.string().nullable().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listUserFeedTokens(auth.actor.branchId, auth.actor.userId)
  return NextResponse.json({ items })
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}))
    const parsed = createTokenSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz abonelik bağlantısı verisi" }, { status: 400 })
    }

    const auth = await requireCalendarActor("create", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`feed-token:${auth.actor.userId}`, 15, 60_000)
    if (rateRes) return rateRes

    const item = await createOrRegenerateFeedToken(parsed.data, auth.actor)
    return NextResponse.json({ item }, { status: 201 })
  } catch (error) {
    console.error("POST /api/calendar/feed-tokens hatası:", error)
    return NextResponse.json({ error: "Abonelik bağlantısı oluşturulamadı." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarActor("delete")
  if (auth instanceof NextResponse) return auth

  const ok = await revokeFeedToken(id, auth.actor)
  if (!ok) {
    return NextResponse.json({ error: "Abonelik bağlantısı bulunamadı veya yetkiniz yok." }, { status: 404 })
  }
  return NextResponse.json({ success: true })
}
