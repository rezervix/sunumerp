import { NextResponse } from "next/server"
import { z } from "zod"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  createCalendarShare,
  deleteCalendarShare,
  loadBranchShares,
  updateCalendarShare,
} from "@/lib/calendar/server/accessControl"

const levelEnum = z.enum(["free_busy", "view_details", "edit", "delegate"])
const colorEnum = z.enum(["brand", "sky", "navy", "ok", "warn", "bad", "teal", "indigo", "rose", "slate"])

const createSchema = z.object({
  branchId: z.string().optional(),
  ownerUserId: z.string().optional(),
  targetType: z.enum(["user", "role", "department"]).default("user"),
  targetUserId: z.string().nullable().optional(),
  targetRoleName: z.string().max(80).nullable().optional(),
  targetDepartment: z.string().max(120).nullable().optional(),
  level: levelEnum.default("view_details"),
  canViewPrivate: z.boolean().optional(),
  isAssistant: z.boolean().optional(),
  displayColorKey: colorEnum.nullable().optional(),
})

const patchSchema = z.object({
  id: z.string().min(1),
  level: levelEnum.optional(),
  canViewPrivate: z.boolean().optional(),
  isAssistant: z.boolean().optional(),
  displayColorKey: colorEnum.nullable().optional(),
  isVisibleInSidebar: z.boolean().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const all = await loadBranchShares(auth.actor.branchId)
  const myOwned = all.filter((s) => s.ownerUserId === auth.actor.userId || auth.actor.isAdmin)
  const sharedWithMe = all.filter(
    (s) =>
      s.ownerUserId !== auth.actor.userId &&
      ((s.targetType === "user" && s.targetUserId === auth.actor.userId) ||
        (s.targetType === "department" &&
          Boolean(auth.actor.department) &&
          s.targetDepartment === auth.actor.department))
  )

  return NextResponse.json({ items: all, myOwned, sharedWithMe })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz paylaşım verisi", details: parsed.error.flatten() }, { status: 400 })
    }
    const auth = await requireCalendarActor("update", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`shares:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    const res = await createCalendarShare(parsed.data, auth.actor)
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    return NextResponse.json({ item: res.item }, { status: 201 })
  } catch (err) {
    console.error("POST /api/calendar/shares error:", err)
    return NextResponse.json({ error: "Paylaşım oluşturulamadı." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const parsed = patchSchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ error: "Geçersiz güncelleme verisi" }, { status: 400 })

    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const { id, ...rest } = parsed.data
    const res = await updateCalendarShare(id, rest, auth.actor)
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
    return NextResponse.json({ item: res.item })
  } catch (err) {
    console.error("PATCH /api/calendar/shares error:", err)
    return NextResponse.json({ error: "Paylaşım güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarActor("delete")
  if (auth instanceof NextResponse) return auth

  const res = await deleteCalendarShare(id, auth.actor)
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
  return NextResponse.json({ success: true })
}
