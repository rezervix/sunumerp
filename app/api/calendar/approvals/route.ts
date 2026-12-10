import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import {
  logCalendarAudit,
  requireCalendarActor,
  requireCalendarAdmin,
} from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import {
  decideCalendarApproval,
  listPendingApprovalRequests,
} from "@/lib/calendar/server/inviteApprovalService"

const createRuleSchema = z.object({
  mode: z.literal("rule"),
  branchId: z.string().optional(),
  name: z.string().min(1).max(120),
  ruleType: z.enum(["owner_non_delegate", "resource", "category"]),
  targetOwnerId: z.string().nullable().optional(),
  targetResourceId: z.string().nullable().optional(),
  targetCategoryId: z.string().nullable().optional(),
  approverUserId: z.string().nullable().optional(),
  approverRoleName: z.string().nullable().optional(),
})

const decideSchema = z.object({
  mode: z.literal("decide"),
  eventId: z.string().min(1),
  decision: z.enum(["approve", "reject"]),
  note: z.string().max(400).nullable().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const data = await listPendingApprovalRequests(auth.actor)
  return NextResponse.json(data)
}

export async function POST(req: Request) {
  try {
    const body = await req.json()

    if (body?.mode === "decide") {
      const parsed = decideSchema.safeParse(body)
      if (!parsed.success) return NextResponse.json({ error: "Geçersiz onay kararı" }, { status: 400 })

      const auth = await requireCalendarActor("update")
      if (auth instanceof NextResponse) return auth

      const rateRes = enforceCalendarRateLimit(`approval-decide:${auth.actor.userId}`, 30, 60_000)
      if (rateRes) return rateRes

      const res = await decideCalendarApproval(
        parsed.data.eventId,
        parsed.data.decision,
        parsed.data.note ?? null,
        auth.actor
      )
      if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status })
      return NextResponse.json({ success: true, approvalStatus: res.approvalStatus })
    }

    const parsed = createRuleSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz onay kuralı", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarAdmin(parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const created = await prisma.calendarApprovalRule.create({
      data: {
        branchId: auth.actor.branchId,
        name: parsed.data.name.trim(),
        ruleType: parsed.data.ruleType,
        targetOwnerId: parsed.data.targetOwnerId ?? null,
        targetResourceId: parsed.data.targetResourceId ?? null,
        targetCategoryId: parsed.data.targetCategoryId ?? null,
        approverUserId: parsed.data.approverUserId ?? auth.actor.userId,
        approverRoleName: parsed.data.approverRoleName ?? null,
        isActive: true,
        createdById: auth.actor.userId,
      },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "CREATE_CALENDAR_APPROVAL_RULE",
      resourceId: created.id,
      summary: `Takvim onay kuralı oluşturuldu: ${created.name}`,
    })

    return NextResponse.json({ item: created }, { status: 201 })
  } catch (err) {
    console.error("POST /api/calendar/approvals error:", err)
    return NextResponse.json({ error: "Onay işlemi başarısız." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarAdmin()
  if (auth instanceof NextResponse) return auth

  await prisma.calendarApprovalRule.delete({ where: { id } }).catch(() => {})
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_APPROVAL_RULE",
    resourceId: id,
    summary: "Takvim onay kuralı silindi",
  })
  return NextResponse.json({ success: true })
}
