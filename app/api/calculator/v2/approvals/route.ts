import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { createNotification } from "@/lib/services/notificationService"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import {
  createQuoteApprovalRequest,
  getPart2EnginePolicy,
  logQuoteActivity,
  syncQuoteToCrmLead,
} from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const actionSchema = z.object({
  action: z.enum(["submit", "approve", "reject"]),
  approvalId: z.string().optional(),
  calculationId: z.string().optional(),
  note: z.string().max(1000).optional(),
})

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const { searchParams } = new URL(req.url)
    const status = searchParams.get("status") || "all"

    const [requests, calcs] = await Promise.all([
      dbAny.quoteApprovalRequest.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      dbAny.calculationHistory.findMany({}).catch(() => []),
    ])
    const calcById = new Map<string, any>((calcs || []).map((c: any) => [c.id, c]))

    const filtered = (requests || [])
      .filter((r: any) => (status === "all" ? true : r.status === status))
      .map((r: any) => {
        const calc = calcById.get(r.calculationId)
        return {
          ...r,
          currentMarginPct: capabilities.canViewCostAndMargin ? Number(r.currentMarginPct || 0) : null,
          quoteTitle: calc?.title || r.quoteNumber || r.calculationId,
          grandTotal: Number(calc?.grandTotal ?? calc?.finalPrice ?? 0),
          currency: calc?.currency || "TRY",
        }
      })

    return NextResponse.json({
      canApproveQuotes: capabilities.canApproveQuotes,
      approvals: filtered,
    })
  } catch (error) {
    console.error("[calculator/v2/approvals GET] Error:", error)
    return NextResponse.json({ error: "Onay listesi yüklenemedi." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = actionSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz onay işlemi." }, { status: 400 })
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)
    const actorUser = await dbAny.user.findUnique({ where: { id: payload.userId } }).catch(() => null)
    const actorName = actorUser?.fullName || payload.username || "Kullanıcı"

    if (data.action === "submit") {
      if (!data.calculationId) {
        return NextResponse.json({ error: "calculationId zorunludur." }, { status: 400 })
      }
      const calc = await dbAny.calculationHistory.findUnique({ where: { id: data.calculationId } })
      if (!calc) return NextResponse.json({ error: "Teklif bulunamadı." }, { status: 404 })

      const policy = await getPart2EnginePolicy(payload.branchId)
      const sub = Number(calc.subtotalAmount || calc.grandTotal || 0)
      const discPct = sub > 0 ? Number(((Number(calc.discountAmount || 0) / sub) * 100).toFixed(2)) : 0
      const marginPct = Number(calc.marginPercent || 0)

      await dbAny.calculationHistory.update({
        where: { id: calc.id },
        data: { status: "pending_approval", updatedAt: new Date() },
      })

      const triggerType =
        marginPct < policy.approvalMinMarginPct && discPct > policy.approvalDiscountThresholdPct
          ? "both"
          : marginPct < policy.approvalMinMarginPct
            ? "low_margin"
            : discPct > policy.approvalDiscountThresholdPct
              ? "high_discount"
              : "manual"

      const createdReq = await createQuoteApprovalRequest({
        calculation: calc,
        requestedById: payload.userId,
        requestedByName: actorName,
        triggerType,
        currentMarginPct: marginPct,
        currentDiscountPct: discPct,
        policy,
        reason: data.note || "Yönetici onayına gönderildi.",
      })

      await logQuoteActivity({
        calculationId: calc.id,
        quoteGroupId: calc.quoteGroupId,
        versionNo: Number(calc.versionNo || 1),
        eventType: "approval_requested",
        actorId: payload.userId,
        actorName,
        summary: `İç onay talebi açıldı (${triggerType}).`,
      })

      return NextResponse.json({ approval: createdReq }, { status: 201 })
    }

    // Onayla / Reddet — yalnızca yetkili onaycılar
    if (!capabilities.canApproveQuotes) {
      return NextResponse.json(
        { error: "Teklif onaylamak/reddetmek için yetkiniz bulunmamaktadır." },
        { status: 403 }
      )
    }

    const approval = data.approvalId
      ? await dbAny.quoteApprovalRequest.findUnique({ where: { id: data.approvalId } })
      : data.calculationId
        ? (
            (await dbAny.quoteApprovalRequest.findMany({
              where: { calculationId: data.calculationId, status: "pending" },
            })) || []
          )[0]
        : null

    const targetCalcId = approval?.calculationId || data.calculationId
    if (!targetCalcId) {
      return NextResponse.json({ error: "Onay talebi veya teklif bulunamadı." }, { status: 404 })
    }

    const calc = await dbAny.calculationHistory.findUnique({ where: { id: targetCalcId } })
    if (!calc) return NextResponse.json({ error: "Teklif bulunamadı." }, { status: 404 })

    const now = new Date()
    const isApproved = data.action === "approve"

    if (approval) {
      await dbAny.quoteApprovalRequest.update({
        where: { id: approval.id },
        data: {
          status: isApproved ? "approved" : "rejected",
          decidedById: payload.userId,
          decidedByName: actorName,
          decisionNote: data.note || null,
          decidedAt: now,
          updatedAt: now,
        },
      })
    }

    if (isApproved) {
      // Aynı gruptaki önceki onaylı sürüm işaretini kaldır; bunu "en son onaylı sürüm" yap
      if (calc.quoteGroupId) {
        const siblings: any[] =
          (await dbAny.calculationHistory
            .findMany({ where: { quoteGroupId: calc.quoteGroupId } })
            .catch(() => [])) || []
        for (const s of siblings) {
          if (s.id !== calc.id && s.isLatestApproved) {
            await dbAny.calculationHistory.update({
              where: { id: s.id },
              data: { isLatestApproved: false },
            })
          }
        }
      }
      await dbAny.calculationHistory.update({
        where: { id: calc.id },
        data: {
          status: "approved",
          isLatestApproved: true,
          isLocked: true,
          approvedAt: now,
          approvedById: payload.userId,
          updatedAt: now,
        },
      })
    } else {
      await dbAny.calculationHistory.update({
        where: { id: calc.id },
        data: {
          status: "rejected",
          rejectedAt: now,
          rejectionReason: data.note || "Yönetici tarafından reddedildi.",
          updatedAt: now,
        },
      })
    }

    await createNotification({
      userId: calc.userId,
      title: isApproved
        ? `Teklif Onaylandı: ${calc.quoteNumber || calc.code} v${calc.versionNo || 1}`
        : `Teklif Reddedildi: ${calc.quoteNumber || calc.code} v${calc.versionNo || 1}`,
      message: `${actorName} teklifinizi ${isApproved ? "onayladı" : "reddetti"}${data.note ? `: ${data.note}` : "."}`,
      type: isApproved ? "success" : "error",
      moduleType: "hesaplama",
      link: `/dashboard/hesaplama-araci?calcId=${calc.id}`,
    }).catch(() => null)

    await logQuoteActivity({
      calculationId: calc.id,
      quoteGroupId: calc.quoteGroupId,
      versionNo: Number(calc.versionNo || 1),
      eventType: isApproved ? "internal_approved" : "internal_rejected",
      actorId: payload.userId,
      actorName,
      summary: isApproved
        ? `Yönetici onayı verildi${data.note ? ` (${data.note})` : ""}.`
        : `Yönetici tarafından reddedildi${data.note ? ` (${data.note})` : ""}.`,
    })

    await syncQuoteToCrmLead({
      leadId: calc.leadId,
      calculationId: calc.id,
      quoteCode: calc.quoteNumber || calc.code || calc.id,
      status: isApproved ? "approved" : "rejected",
      grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
    })

    await createAuditLog({
      userId: payload.userId,
      action: isApproved ? "QUOTE_INTERNAL_APPROVE" : "QUOTE_INTERNAL_REJECT",
      resource: "hesaplama",
      resourceId: calc.id,
      details: { approvalId: approval?.id ?? null, note: data.note ?? null },
    })

    return NextResponse.json({ success: true, status: isApproved ? "approved" : "rejected" })
  } catch (error) {
    console.error("[calculator/v2/approvals POST] Error:", error)
    return NextResponse.json({ error: "Onay işlemi tamamlanamadı." }, { status: 500 })
  }
}
