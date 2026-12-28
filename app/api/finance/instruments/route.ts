import { NextResponse } from "next/server"
import {
  createCheckNote,
  createLoanWithSchedule,
  listCheckNotes,
  listExchangeRatesWithProviders,
  listLoansWithInstallments,
  payLoanInstallment,
  previewOrExecuteLoanEarlyPayoff,
  runPeriodEndFxRevaluation,
  syncTcmbDemoRates,
  transitionCheckNoteStatus,
  upsertManualFxRate,
} from "@/lib/finance/server/treasuryService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    const activeCompanyId = companyId || auth.actor.companyId
    const [checks, loans, fx, revaluation] = await Promise.all([
      listCheckNotes({ companyId: activeCompanyId }),
      listLoansWithInstallments(activeCompanyId),
      listExchangeRatesWithProviders(),
      runPeriodEndFxRevaluation({ companyId: activeCompanyId, postJournal: false, actor: auth.actor }),
    ])

    return NextResponse.json({
      checks,
      loans,
      fx,
      revaluation: revaluation.report,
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
      case "CREATE_CHECK_NOTE":
        return NextResponse.json({ checkNote: await createCheckNote(body.data || body, auth.actor) }, { status: 201 })
      case "TRANSITION_CHECK_NOTE":
        return NextResponse.json({
          checkNote: await transitionCheckNoteStatus({
            id: body.id,
            nextStatus: body.nextStatus,
            bankAccountId: body.bankAccountId,
            endorsedToCurrentAccountId: body.endorsedToCurrentAccountId,
            note: body.note,
            actor: auth.actor,
          }),
        })
      case "CREATE_LOAN":
        return NextResponse.json(await createLoanWithSchedule(body.data || body, auth.actor), { status: 201 })
      case "PAY_INSTALLMENT":
        return NextResponse.json(
          await payLoanInstallment({
            installmentId: body.installmentId,
            payAmount: body.payAmount,
            bankAccountId: body.bankAccountId,
            actor: auth.actor,
          })
        )
      case "EARLY_PAYOFF":
        return NextResponse.json(
          await previewOrExecuteLoanEarlyPayoff({
            loanId: body.loanId,
            daysSinceLastInstallment: body.daysSinceLastInstallment,
            earlyClosureFeePct: body.earlyClosureFeePct,
            execute: Boolean(body.execute),
            actor: auth.actor,
          })
        )
      case "UPSERT_FX_RATE":
        return NextResponse.json({ rate: await upsertManualFxRate(body.data || body, auth.actor) }, { status: 201 })
      case "SYNC_TCMB_DEMO":
        return NextResponse.json(await syncTcmbDemoRates(auth.actor))
      case "POST_FX_REVALUATION":
        return NextResponse.json(
          await runPeriodEndFxRevaluation({
            companyId: body.companyId || auth.actor.companyId,
            valuationDate: body.valuationDate,
            postJournal: true,
            actor: auth.actor,
          })
        )
      default:
        return NextResponse.json({ error: "Desteklenmeyen çek/kredi/kur işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
