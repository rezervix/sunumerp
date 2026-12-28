import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import {
  createCurrentAccountOffset,
  getAgingAndDsoDpoReport,
  getCurrentAccountStatement,
  listCurrentAccounts,
  upsertCurrentAccount,
} from "@/lib/finance/server/invoicingAndCurrentAccountService"
import { createProactiveCollectionTaskAndReminder } from "@/lib/finance/server/planningIntegrationsAndReportingService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

const dbAny = prisma as any

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const partyType = searchParams.get("partyType") || undefined
    const search = searchParams.get("search") || undefined
    const customerId = searchParams.get("customerId") || undefined
    const supplierId = searchParams.get("supplierId") || undefined
    const statementId = searchParams.get("statementId") || undefined

    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    if (statementId) {
      const statement = await getCurrentAccountStatement(statementId)
      return NextResponse.json({ statement })
    }

    const activeCompanyId = companyId || undefined
    const [accounts, aging] = await Promise.all([
      listCurrentAccounts({ companyId: activeCompanyId, partyType, search, customerId, supplierId }),
      getAgingAndDsoDpoReport(activeCompanyId),
    ])

    return NextResponse.json({ accounts, aging })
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
      case "UPSERT_ACCOUNT":
        return NextResponse.json({ account: await upsertCurrentAccount(body.data || body, auth.actor) }, { status: 201 })
      case "CREATE_OFFSET":
        return NextResponse.json(await createCurrentAccountOffset(body.data || body, auth.actor), { status: 201 })
      case "MARK_DOUBTFUL": {
        const updated = await dbAny.finCurrentAccount.update({
          where: { id: body.currentAccountId },
          data: {
            isDoubtful: Boolean(body.isDoubtful),
            doubtfulProvisionAmount: Number(body.doubtfulProvisionAmount || 0),
          },
        })
        return NextResponse.json({ account: updated })
      }
      case "CREATE_COLLECTION_TASK":
        return NextResponse.json(
          await createProactiveCollectionTaskAndReminder(body.data || body, auth.actor),
          { status: 201 }
        )
      default:
        return NextResponse.json({ error: "Desteklenmeyen cari hesap işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
