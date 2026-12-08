import crypto from "crypto"
import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { normalizeQuoteStatus } from "@/lib/calculator/engine"
import {
  getPart2EnginePolicy,
  logQuoteActivity,
  syncQuoteToCrmLead,
} from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const createShareSchema = z.object({
  calculationId: z.string().min(1),
  expiresInDays: z.number().int().min(1).max(90).optional(),
  allowScenarioSelect: z.boolean().default(true),
  allowSignature: z.boolean().default(true),
})

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard

  try {
    const { searchParams } = new URL(req.url)
    const calculationId = searchParams.get("calculationId")
    if (!calculationId) {
      return NextResponse.json({ error: "calculationId zorunludur." }, { status: 400 })
    }

    const [tokens, responses] = await Promise.all([
      dbAny.quoteShareToken
        .findMany({ where: { calculationId }, orderBy: { createdAt: "desc" } })
        .catch(() => []),
      dbAny.quoteCustomerResponse
        .findMany({ where: { calculationId }, orderBy: { respondedAt: "desc" } })
        .catch(() => []),
    ])

    return NextResponse.json({ tokens: tokens || [], responses: responses || [] })
  } catch (error) {
    console.error("[calculator/v2/share GET] Error:", error)
    return NextResponse.json({ error: "Paylaşım bağlantıları alınamadı." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = createShareSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz paylaşım isteği." }, { status: 400 })
    }

    const data = parsed.data
    const calc = await dbAny.calculationHistory.findUnique({ where: { id: data.calculationId } })
    if (!calc) return NextResponse.json({ error: "Teklif bulunamadı." }, { status: 404 })

    // İç onay bekleyen teklif müşteriye gönderilemez!
    const st = normalizeQuoteStatus(calc.status)
    if (st === "pending_approval") {
      return NextResponse.json(
        { error: "İç onay bekleyen teklif onaylanmadan müşteriye gönderilemez." },
        { status: 409 }
      )
    }

    const policy = await getPart2EnginePolicy(payload.branchId)
    // Eşik aşımı varsa ve onaylanmadıysa göndermeyi engelle
    const sub = Number(calc.subtotalAmount || calc.grandTotal || 0)
    const discPct = sub > 0 ? (Number(calc.discountAmount || 0) / sub) * 100 : 0
    const marginPct = Number(calc.marginPercent ?? 100)
    const needsApproval =
      calc.schemaVersion === 2 &&
      !calc.approvedAt &&
      !calc.isLatestApproved &&
      (marginPct < policy.approvalMinMarginPct || discPct > policy.approvalDiscountThresholdPct)

    if (needsApproval) {
      return NextResponse.json(
        {
          error: `Bu teklif marj (%${marginPct.toFixed(1)} < %${policy.approvalMinMarginPct}) veya iskonto (%${discPct.toFixed(1)} > %${policy.approvalDiscountThresholdPct}) eşiği nedeniyle önce yönetici onayı gerektirir.`,
        },
        { status: 409 }
      )
    }

    // 192-bit CSPRNG tahmin edilemez token (sevkiyat takip kalıbı)
    const token = crypto.randomBytes(24).toString("hex")
    const days = data.expiresInDays ?? policy.defaultValidityDays
    const now = new Date()
    const expiresAt = new Date(now.getTime() + days * 86400000)

    const share = await dbAny.quoteShareToken.create({
      data: {
        token,
        calculationId: calc.id,
        quoteGroupId: calc.quoteGroupId ?? null,
        quoteNumber: calc.quoteNumber || calc.code,
        versionNo: Number(calc.versionNo || 1),
        expiresAt,
        isRevoked: false,
        allowScenarioSelect: data.allowScenarioSelect,
        allowSignature: data.allowSignature,
        viewCount: 0,
        createdById: payload.userId,
      },
    })

    // Durumu "müşteride beklemede" (veya gönderildi) olarak güncelle
    if (st === "draft" || st === "sent") {
      await dbAny.calculationHistory.update({
        where: { id: calc.id },
        data: { status: "customer_pending", sentAt: calc.sentAt || now, updatedAt: now },
      })
      await syncQuoteToCrmLead({
        leadId: calc.leadId,
        calculationId: calc.id,
        quoteCode: calc.quoteNumber || calc.code || calc.id,
        status: "customer_pending",
        grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
      })
    }

    await logQuoteActivity({
      calculationId: calc.id,
      quoteGroupId: calc.quoteGroupId,
      versionNo: Number(calc.versionNo || 1),
      eventType: "share_link_created",
      actorId: payload.userId,
      actorName: payload.username,
      summary: `Müşteri onay bağlantısı oluşturuldu (son geçerlilik: ${expiresAt.toLocaleDateString("tr-TR")}).`,
    })

    await createAuditLog({
      userId: payload.userId,
      action: "QUOTE_SHARE_TOKEN_CREATE",
      resource: "hesaplama",
      resourceId: share.id,
      details: { calculationId: calc.id, expiresAt: expiresAt.toISOString() },
    })

    return NextResponse.json(
      {
        shareToken: share,
        publicPath: `/teklif-onay/${token}`,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[calculator/v2/share POST] Error:", error)
    return NextResponse.json({ error: "Paylaşım bağlantısı oluşturulamadı." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const guard = await requirePermission("hesaplama", "update")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Token ID zorunludur." }, { status: 400 })

    const updated = await dbAny.quoteShareToken.update({
      where: { id },
      data: { isRevoked: true, revokedAt: new Date(), revokedById: payload.userId },
    })

    await createAuditLog({
      userId: payload.userId,
      action: "QUOTE_SHARE_TOKEN_REVOKE",
      resource: "hesaplama",
      resourceId: id,
      details: { calculationId: updated.calculationId },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[calculator/v2/share DELETE] Error:", error)
    return NextResponse.json({ error: "Bağlantı iptal edilemedi." }, { status: 500 })
  }
}
