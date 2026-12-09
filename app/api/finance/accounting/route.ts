import { NextResponse } from "next/server"
import {
  createFiscalPeriod,
  createJournalEntry,
  executeRecurringSchedule,
  getAccountLedgerReport,
  getFinancialStatements,
  listChartOfAccounts,
  listCompanies,
  listFiscalPeriods,
  listJournalEntries,
  listRecurringSchedules,
  postJournalEntry,
  reverseJournalEntry,
  transitionFiscalPeriod,
  upsertAccount,
  upsertCompany,
} from "@/lib/finance/server/accountingService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const branchId = searchParams.get("branchId") || undefined
    const accountId = searchParams.get("accountId") || undefined
    const startDate = searchParams.get("startDate") || undefined
    const endDate = searchParams.get("endDate") || undefined
    const consolidate = searchParams.get("consolidate") === "1"

    const auth = await requireFinanceActor("read", branchId, companyId)
    if (auth instanceof NextResponse) return auth

    if (accountId) {
      const ledger = await getAccountLedgerReport({ accountId, startDate, endDate })
      return NextResponse.json({ ledger })
    }

    const activeCompanyId = companyId || auth.actor.companyId
    const [companies, accounts, periods, entries, statements, recurring] = await Promise.all([
      listCompanies(),
      listChartOfAccounts({ companyId: activeCompanyId, includeInactive: true }),
      listFiscalPeriods(activeCompanyId),
      listJournalEntries({
        companyId: consolidate ? undefined : activeCompanyId,
        branchId: branchId && branchId !== "ALL" ? branchId : undefined,
        startDate,
        endDate,
      }),
      getFinancialStatements({
        companyId: activeCompanyId,
        branchId: branchId && branchId !== "ALL" ? branchId : undefined,
        startDate,
        endDate,
        consolidateAllCompanies: consolidate,
      }),
      listRecurringSchedules(activeCompanyId),
    ])

    return NextResponse.json({
      activeCompanyId,
      companies,
      accounts,
      periods,
      entries,
      statements,
      recurring,
    })
  } catch (err) {
    return handleFinanceApiError(err)
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const action = String(body.action || "")
    const auth = await requireFinanceActor(
      ["POST_JOURNAL", "REVERSE_JOURNAL", "TRANSITION_PERIOD"].includes(action) ? "approve" : "create",
      body.branchId,
      body.companyId
    )
    if (auth instanceof NextResponse) return auth

    switch (action) {
      case "UPSERT_COMPANY":
        return NextResponse.json({ company: await upsertCompany(body.data || body, auth.actor) }, { status: 201 })
      case "UPSERT_ACCOUNT":
        return NextResponse.json({ account: await upsertAccount(body.data || body, auth.actor) }, { status: 201 })
      case "CREATE_PERIOD":
        return NextResponse.json({ period: await createFiscalPeriod(body.data || body, auth.actor) }, { status: 201 })
      case "TRANSITION_PERIOD":
        return NextResponse.json({
          period: await transitionFiscalPeriod({
            periodId: body.periodId,
            nextStatus: body.nextStatus,
            generateClosingEntry: Boolean(body.generateClosingEntry),
            carryForwardOpening: Boolean(body.carryForwardOpening),
            actor: auth.actor,
          }),
        })
      case "CREATE_JOURNAL":
        return NextResponse.json(
          { entry: await createJournalEntry(body.data || body, auth.actor) },
          { status: 201 }
        )
      case "POST_JOURNAL":
        return NextResponse.json({ entry: await postJournalEntry(body.entryId, auth.actor) })
      case "REVERSE_JOURNAL":
        return NextResponse.json(
          await reverseJournalEntry({
            entryId: body.entryId,
            reversalDate: body.reversalDate,
            reason: body.reason,
            actor: auth.actor,
          })
        )
      case "RUN_RECURRING":
        return NextResponse.json(await executeRecurringSchedule(body.scheduleId, auth.actor))
      default:
        return NextResponse.json({ error: "Desteklenmeyen muhasebe işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
