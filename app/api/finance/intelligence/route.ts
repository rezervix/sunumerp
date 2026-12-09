import { NextResponse } from "next/server"
import {
  getAuditChainWithVerification,
  handleFinanceApiError,
  listApprovalRules,
  requireFinanceActor,
  upsertApprovalRule,
} from "@/lib/finance/server/financeAuthAndAudit"
import {
  getSmartCashFlowForecast,
  listAnomalyAlerts,
  listFinanceTeamMetrics,
  listSimulationScenarios,
  runAndSaveWhatIfScenario,
  scanFinancialAnomaliesNow,
  updateAnomalyReviewStatus,
} from "@/lib/finance/server/planningIntegrationsAndReportingService"
import type { CashFlowGranularity } from "@/lib/finance/engines/cashFlowSimulationAndIntelligenceEngine"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const granularity = (searchParams.get("granularity") || "MONTHLY").toUpperCase() as CashFlowGranularity
    const horizonCount = Number(searchParams.get("horizonCount") || 0) || undefined

    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    const activeCompanyId = companyId || auth.actor.companyId
    const [forecast, simulations, anomalies, auditChain, teamMetrics, approvalRules] = await Promise.all([
      getSmartCashFlowForecast({ companyId: activeCompanyId, granularity, horizonCount }),
      listSimulationScenarios(activeCompanyId),
      listAnomalyAlerts({ companyId: activeCompanyId }),
      getAuditChainWithVerification(100),
      listFinanceTeamMetrics(),
      listApprovalRules(),
    ])

    return NextResponse.json({
      forecast,
      simulations,
      anomalies,
      auditChain,
      teamMetrics,
      approvalRules,
    })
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
      case "RUN_WHAT_IF":
        return NextResponse.json(
          await runAndSaveWhatIfScenario({
            companyId: body.companyId || auth.actor.companyId,
            name: body.name,
            assumptions: body.assumptions || {},
            save: Boolean(body.save),
            notes: body.notes,
            actor: auth.actor,
          })
        )
      case "SCAN_ANOMALIES":
        return NextResponse.json(
          await scanFinancialAnomaliesNow(body.companyId || auth.actor.companyId, auth.actor)
        )
      case "REVIEW_ANOMALY":
        return NextResponse.json({
          alert: await updateAnomalyReviewStatus({
            id: body.id,
            reviewStatus: body.reviewStatus,
            reviewNote: body.reviewNote,
            actor: auth.actor,
          }),
        })
      case "UPSERT_APPROVAL_RULE":
        return NextResponse.json({
          rule: await upsertApprovalRule(body.data || body, auth.actor),
        })
      default:
        return NextResponse.json({ error: "Desteklenmeyen analiz/simülasyon işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
