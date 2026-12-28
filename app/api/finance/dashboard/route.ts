import { NextResponse } from "next/server"
import {
  decideFinanceApprovalRequest,
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"
import {
  getExecutiveFinanceDashboard,
  syncAllFinanceMaturitiesToCalendar,
} from "@/lib/finance/server/planningIntegrationsAndReportingService"
import { listCompanies } from "@/lib/finance/server/accountingService"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const branchId = searchParams.get("branchId") || undefined

    const auth = await requireFinanceActor("read", branchId, companyId)
    if (auth instanceof NextResponse) return auth

    const [dashboard, companies] = await Promise.all([
      getExecutiveFinanceDashboard(companyId || auth.actor.companyId),
      listCompanies(),
    ])

    return NextResponse.json({ dashboard, companies, activeCompanyId: companyId || auth.actor.companyId })
  } catch (err) {
    return handleFinanceApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const action = String(body.action || "")
    const auth = await requireFinanceActor(
      action === "DECIDE_APPROVAL" ? "approve" : "update",
      body.branchId,
      body.companyId
    )
    if (auth instanceof NextResponse) return auth

    if (action === "DECIDE_APPROVAL") {
      const updated = await decideFinanceApprovalRequest({
        requestId: body.requestId,
        decision: body.decision,
        note: body.note,
        actor: auth.actor,
        allowSelfApproveForDemoAdmin: Boolean(body.allowSelfApproveForDemoAdmin),
      })
      return NextResponse.json({ approval: updated })
    }

    if (action === "SYNC_CALENDAR_MATURITIES") {
      const res = await syncAllFinanceMaturitiesToCalendar(body.companyId || auth.actor.companyId)
      return NextResponse.json(res)
    }

    return NextResponse.json({ error: "Geçersiz işlem türü" }, { status: 400 })
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
