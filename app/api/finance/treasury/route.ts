import { NextResponse } from "next/server"
import {
  confirmBankStatementMatch,
  createPaymentOrder,
  executeAccountTransfer,
  executePaymentOrder,
  getCashPositionSummary,
  importBankStatementAndSuggestMatches,
  listBankMatchingRules,
  listBankStatementLines,
  listCashBankTransactions,
  listCashCounts,
  listPaymentOrders,
  recordCashBankTransaction,
  recordCashCount,
  upsertBankMatchingRule,
  upsertCashBankAccount,
} from "@/lib/finance/server/treasuryService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const cashBankAccountId = searchParams.get("cashBankAccountId") || undefined

    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    const [cashPosition, transactions, statementLines, matchingRules, cashCounts, paymentOrders] =
      await Promise.all([
        getCashPositionSummary(companyId),
        listCashBankTransactions({ companyId, cashBankAccountId }),
        listBankStatementLines(cashBankAccountId),
        listBankMatchingRules(),
        listCashCounts(cashBankAccountId),
        listPaymentOrders(companyId),
      ])

    return NextResponse.json({
      cashPosition,
      transactions,
      statementLines,
      matchingRules,
      cashCounts,
      paymentOrders,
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
      action === "EXECUTE_PAYMENT_ORDER" ? "approve" : "create",
      body.branchId,
      body.companyId
    )
    if (auth instanceof NextResponse) return auth

    switch (action) {
      case "UPSERT_ACCOUNT":
        return NextResponse.json({ account: await upsertCashBankAccount(body.data || body, auth.actor) }, { status: 201 })
      case "RECORD_TX":
        return NextResponse.json(await recordCashBankTransaction(body.data || body, auth.actor), { status: 201 })
      case "TRANSFER":
        return NextResponse.json(await executeAccountTransfer(body.data || body, auth.actor), { status: 201 })
      case "RECORD_CASH_COUNT":
        return NextResponse.json({ cashCount: await recordCashCount(body.data || body, auth.actor) }, { status: 201 })
      case "IMPORT_STATEMENT":
        return NextResponse.json(await importBankStatementAndSuggestMatches(body.data || body, auth.actor), { status: 201 })
      case "CONFIRM_MATCH":
        return NextResponse.json(await confirmBankStatementMatch(body.data || body, auth.actor))
      case "UPSERT_RULE":
        return NextResponse.json({ rule: await upsertBankMatchingRule(body.data || body, auth.actor) }, { status: 201 })
      case "CREATE_PAYMENT_ORDER":
        return NextResponse.json({ paymentOrder: await createPaymentOrder(body.data || body, auth.actor) }, { status: 201 })
      case "EXECUTE_PAYMENT_ORDER":
        return NextResponse.json({ paymentOrder: await executePaymentOrder(body.orderId, auth.actor) })
      default:
        return NextResponse.json({ error: "Desteklenmeyen hazine/banka işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
