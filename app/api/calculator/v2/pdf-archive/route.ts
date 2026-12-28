import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { BRAND_CONFIG } from "@/lib/config/brand"
import { formatQuotePdfCode, normalizeQuoteStatus } from "@/lib/calculator/engine"
import {
  getPart2EnginePolicy,
  logQuoteActivity,
  syncQuoteToCrmLead,
} from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const archiveOrSendSchema = z.object({
  action: z.enum(["archive", "send_email"]).default("archive"),
  calculationId: z.string().min(1),
  termsTemplateId: z.string().nullable().optional(),
  termsText: z.string().max(10000).nullable().optional(),
  recipientEmail: z.string().email("Geçerli bir e-posta adresi girin.").optional(),
  emailSubject: z.string().max(240).optional(),
  emailMessage: z.string().max(2000).optional(),
})

/**
 * Teklif PDF verisi (maliyet/marj ASLA dahil edilmez!), arşiv geçmişi ve şart şablonlarını döndürür.
 */
export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard

  try {
    const { searchParams } = new URL(req.url)
    const calculationId = searchParams.get("calculationId")
    if (!calculationId) {
      return NextResponse.json({ error: "calculationId zorunludur." }, { status: 400 })
    }

    const calc = await dbAny.calculationHistory.findUnique({ where: { id: calculationId } })
    if (!calc) return NextResponse.json({ error: "Teklif kaydı bulunamadı." }, { status: 404 })

    const [lines, scenarios, customer, archives, termsTemplates] = await Promise.all([
      dbAny.calcLine
        .findMany({ where: { calculationId }, orderBy: { sortOrder: "asc" } })
        .catch(() => []),
      dbAny.quoteScenario
        .findMany({ where: { calculationId }, orderBy: { sortOrder: "asc" } })
        .catch(() => []),
      calc.customerId
        ? dbAny.customer.findUnique({ where: { id: calc.customerId } }).catch(() => null)
        : null,
      dbAny.quotePdfArchive
        .findMany({ where: { calculationId }, orderBy: { createdAt: "desc" } })
        .catch(() => []),
      dbAny.quoteTermsTemplate.findMany({ where: { isActive: true } }).catch(() => []),
    ])

    const pdfLabel = formatQuotePdfCode(calc.quoteNumber || calc.code, Number(calc.versionNo || 1))
    const defaultTerms =
      calc.termsTextSnapshot ||
      (termsTemplates || []).find((t: any) => t.id === calc.termsTemplateId)?.bodyText ||
      (termsTemplates || []).find((t: any) => t.isDefault)?.bodyText ||
      null

    // PDF verisi kesinlikle maliyet/marj/kâr içermez!
    return NextResponse.json({
      brand: BRAND_CONFIG,
      pdfLabel,
      fileName: `${pdfLabel}.pdf`,
      document: {
        id: calc.id,
        quoteNumber: calc.quoteNumber || calc.code,
        versionNo: Number(calc.versionNo || 1),
        title: calc.title || "Fiyat Teklifi",
        status: calc.status,
        currency: calc.currency || "TRY",
        createdAt: calc.createdAt,
        validUntil: calc.validUntil || null,
        subtotalAmount: Number(calc.subtotalAmount ?? calc.finalPrice ?? 0),
        discountAmount: Number(calc.discountAmount ?? 0),
        taxAmount: Number(calc.taxAmount ?? 0),
        withholdingAmount: Number(calc.withholdingAmount ?? 0),
        grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
        termsText: defaultTerms,
        customer: customer
          ? {
              name: customer.name || null,
              company: customer.company || null,
              email: customer.email || null,
              phone: customer.phone || null,
              address: customer.address || null,
            }
          : null,
        lines: (lines || [])
          .filter((l: any) => l.isSelected !== false)
          .map((l: any) => ({
            name: l.name,
            description: l.description || null,
            quantity: Number(l.quantity || 1),
            unitCode: l.unitCode || "ADET",
            unitPrice: Number(l.unitPrice || 0),
            discountPercent: Number(l.discountPercent || 0),
            taxRatePercent: Number(l.taxRatePercent || 0),
            lineNetAmount: Number(l.lineNetAmount || 0),
            lineTaxAmount: Number(l.lineTaxAmount || 0),
            lineGrossAmount: Number(l.lineGrossAmount || 0),
          })),
        scenarios: (scenarios || []).map((s: any) => ({
          scenarioKey: s.scenarioKey,
          name: s.name,
          description: s.description || null,
          deliveryDays: s.deliveryDays ?? null,
          deliveryNote: s.deliveryNote || null,
          isRecommended: Boolean(s.isRecommended),
          isCustomerSelected: Boolean(s.isCustomerSelected),
          netRevenue: Number(s.netRevenue || 0),
          taxTotal: Number(s.taxTotal || 0),
          grandTotal: Number(s.grandTotal || 0),
          currency: s.currency || calc.currency || "TRY",
        })),
      },
      archives: archives || [],
      termsTemplates: termsTemplates || [],
      emailConfigured: Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY),
    })
  } catch (error) {
    console.error("[calculator/v2/pdf-archive GET] Error:", error)
    return NextResponse.json({ error: "PDF belgesi hazırlanamadı." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = archiveOrSendSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz belge/gönderim isteği.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const calc = await dbAny.calculationHistory.findUnique({ where: { id: data.calculationId } })
    if (!calc) return NextResponse.json({ error: "Teklif kaydı bulunamadı." }, { status: 404 })

    if (data.action === "send_email") {
      if (!data.recipientEmail) {
        return NextResponse.json({ error: "Alıcı e-posta adresi zorunludur." }, { status: 400 })
      }
      const st = normalizeQuoteStatus(calc.status)
      if (st === "pending_approval") {
        return NextResponse.json(
          { error: "Yönetici onayı bekleyen teklif onaylanmadan gönderilemez." },
          { status: 409 }
        )
      }
      const policy = await getPart2EnginePolicy(payload.branchId)
      const sub = Number(calc.subtotalAmount || calc.grandTotal || 0)
      const discPct = sub > 0 ? (Number(calc.discountAmount || 0) / sub) * 100 : 0
      const marginPct = Number(calc.marginPercent ?? 100)
      if (
        calc.schemaVersion === 2 &&
        !calc.approvedAt &&
        !calc.isLatestApproved &&
        (marginPct < policy.approvalMinMarginPct || discPct > policy.approvalDiscountThresholdPct)
      ) {
        return NextResponse.json(
          { error: "Eşik dışı teklif yönetici onayı olmadan gönderilemez." },
          { status: 409 }
        )
      }
    }

    const pdfLabel = formatQuotePdfCode(calc.quoteNumber || calc.code, Number(calc.versionNo || 1))
    const fileName = `${pdfLabel}.pdf`
    const now = new Date()

    // Mevcut File tablosuna belge arşivi kaydı (yeniden kullanım)
    let fileId: string | null = null
    try {
      const fileRec = await dbAny.file.create({
        data: {
          branchId: payload.branchId || calc.branchId || "local-debug-branch",
          name: fileName,
          originalName: fileName,
          mimeType: "application/pdf",
          size: 0,
          url: `/dashboard/hesaplama-araci/${calc.id}/print`,
          uploadedBy: payload.userId,
          category: "teklif_pdf",
        },
      })
      fileId = fileRec?.id ?? null
    } catch {
      fileId = null
    }

    const emailConfigured = Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY)
    const emailStatus =
      data.action === "send_email" ? (emailConfigured ? "sent" : "demo_logged") : "archived"

    const archive = await dbAny.quotePdfArchive.create({
      data: {
        calculationId: calc.id,
        quoteGroupId: calc.quoteGroupId ?? null,
        versionNo: Number(calc.versionNo || 1),
        fileName,
        fileId,
        generatedById: payload.userId,
        sentToEmail: data.recipientEmail ?? null,
        sentAt: data.action === "send_email" ? now : null,
        emailStatus,
        termsSnapshot: data.termsText ?? calc.termsTextSnapshot ?? null,
      },
    })

    if (data.termsText !== undefined || data.termsTemplateId !== undefined) {
      await dbAny.calculationHistory
        .update({
          where: { id: calc.id },
          data: {
            termsTemplateId: data.termsTemplateId ?? calc.termsTemplateId,
            termsTextSnapshot: data.termsText ?? calc.termsTextSnapshot,
            updatedAt: now,
          },
        })
        .catch(() => null)
    }

    if (data.action === "send_email") {
      const curSt = normalizeQuoteStatus(calc.status)
      if (curSt === "draft") {
        await dbAny.calculationHistory.update({
          where: { id: calc.id },
          data: { status: "sent", sentAt: now, updatedAt: now },
        })
        await syncQuoteToCrmLead({
          leadId: calc.leadId,
          calculationId: calc.id,
          quoteCode: calc.quoteNumber || calc.code || calc.id,
          status: "sent",
          grandTotal: Number(calc.grandTotal ?? calc.finalPrice ?? 0),
        })
      }
    }

    await logQuoteActivity({
      calculationId: calc.id,
      quoteGroupId: calc.quoteGroupId,
      versionNo: Number(calc.versionNo || 1),
      eventType: data.action === "send_email" ? "pdf_emailed" : "pdf_archived",
      actorId: payload.userId,
      actorName: payload.username,
      summary:
        data.action === "send_email"
          ? `${fileName} e-posta gönderim kaydı oluşturuldu (${data.recipientEmail} • ${emailStatus}).`
          : `${fileName} sürüm PDF arşivi kaydedildi.`,
    })

    await createAuditLog({
      userId: payload.userId,
      action: data.action === "send_email" ? "QUOTE_PDF_EMAIL" : "QUOTE_PDF_ARCHIVE",
      resource: "hesaplama",
      resourceId: archive.id,
      details: { calculationId: calc.id, fileName, emailStatus },
    })

    return NextResponse.json(
      {
        archive,
        fileName,
        emailStatus,
        printUrl: `/dashboard/hesaplama-araci/${calc.id}/print`,
      },
      { status: 201 }
    )
  } catch (error) {
    console.error("[calculator/v2/pdf-archive POST] Error:", error)
    return NextResponse.json({ error: "PDF arşivleme/gönderme başarısız oldu." }, { status: 500 })
  }
}
