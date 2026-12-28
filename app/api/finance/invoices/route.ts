import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import {
  convertSmartDocumentToExpenseOrInvoice,
  createInvoice,
  listInvoices,
  listSmartDocuments,
  listTaxAndWithholdingConfig,
  processSmartDocumentOcr,
  recordInvoicePayment,
  submitInvoiceEDocument,
} from "@/lib/finance/server/invoicingAndCurrentAccountService"
import { reverseJournalEntry } from "@/lib/finance/server/accountingService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

const dbAny = prisma as any

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const invoiceType = searchParams.get("invoiceType") || undefined
    const status = searchParams.get("status") || undefined
    const search = searchParams.get("search") || undefined

    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    const [invoices, taxConfig, smartDocuments] = await Promise.all([
      listInvoices({ companyId, invoiceType, status, search }),
      listTaxAndWithholdingConfig(),
      listSmartDocuments(companyId),
    ])

    return NextResponse.json({ invoices, taxConfig, smartDocuments })
  } catch (err) {
    return handleFinanceApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const action = String(body.action || "")
    const auth = await requireFinanceActor("create", body.branchId, body.companyId)
    if (auth instanceof NextResponse) return auth

    switch (action) {
      case "CREATE_INVOICE":
        return NextResponse.json(await createInvoice(body.data || body, auth.actor), { status: 201 })
      case "RECORD_PAYMENT":
        return NextResponse.json(await recordInvoicePayment(body.data || body, auth.actor))
      case "SUBMIT_EDOC":
        return NextResponse.json(await submitInvoiceEDocument(body.invoiceId, auth.actor))
      case "CANCEL_INVOICE": {
        const inv = await dbAny.finInvoice.findUnique({ where: { id: body.invoiceId } })
        if (!inv) return NextResponse.json({ error: "Fatura bulunamadı" }, { status: 404 })
        if (inv.journalEntryId) {
          await reverseJournalEntry({
            entryId: inv.journalEntryId,
            reason: body.reason || "Fatura iptali",
            actor: auth.actor,
          }).catch(() => null)
        }
        const updated = await dbAny.finInvoice.update({
          where: { id: inv.id },
          data: { status: "CANCELLED", remainingAmount: 0, gibStatusCode: "IPTAL", gibStatusText: "Fatura İptal Edildi" },
        })
        return NextResponse.json({ invoice: updated })
      }
      case "OCR_UPLOAD":
        return NextResponse.json(await processSmartDocumentOcr(body.data || body, auth.actor), { status: 201 })
      case "OCR_CONVERT":
        return NextResponse.json(await convertSmartDocumentToExpenseOrInvoice(body.data || body, auth.actor))
      default:
        return NextResponse.json({ error: "Desteklenmeyen fatura/OCR işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
