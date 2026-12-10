import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import {
  approveAndPayPersonnelExpense,
  approveBudget,
  convertPurchaseOrderToInvoice,
  convertSalesOrderToInvoice,
  createCostAllocation,
  createOrUpdateReconciliation,
  createPersonnelExpense,
  disposeFixedAsset,
  getCrossModuleIntegrationHub,
  listBudgetsWithActuals,
  listCostCentersWithPerformance,
  listFixedAssets,
  listPersonnelExpenses,
  listReconciliations,
  runFixedAssetDepreciation,
  upsertBudget,
  upsertCostCenter,
  upsertFixedAsset,
} from "@/lib/finance/server/planningIntegrationsAndReportingService"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"
import type { InventoryCostMethod } from "@/lib/finance/types"

const dbAny = prisma as any

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const companyId = searchParams.get("companyId") || undefined
    const inventoryMethod = (searchParams.get("inventoryMethod") || "FIFO").toUpperCase() as InventoryCostMethod

    const auth = await requireFinanceActor("read", undefined, companyId)
    if (auth instanceof NextResponse) return auth

    const [budgets, costCenters, costAllocations, fixedAssets, reconciliations, personnelExpenses, crossModuleHub, employees] =
      await Promise.all([
        listBudgetsWithActuals(companyId),
        listCostCentersWithPerformance(companyId),
        dbAny.finCostAllocation.findMany().catch(() => []),
        listFixedAssets(companyId),
        listReconciliations(companyId),
        listPersonnelExpenses(companyId),
        getCrossModuleIntegrationHub({ companyId, inventoryMethod }),
        prisma.user.findMany({ take: 50 }).catch(() => []),
      ])

    return NextResponse.json({
      budgets,
      costCenters,
      costAllocations,
      fixedAssets,
      reconciliations,
      personnelExpenses,
      crossModuleHub,
      employees: (employees as any[]).map((u) => ({
        id: u.id,
        fullName: u.fullName || u.username,
        department: u.department || "Genel",
      })),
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
      ["APPROVE_BUDGET", "APPROVE_PERSONNEL_EXPENSE"].includes(action) ? "approve" : "create",
      body.branchId,
      body.companyId
    )
    if (auth instanceof NextResponse) return auth

    switch (action) {
      case "UPSERT_BUDGET":
        return NextResponse.json({ budget: await upsertBudget(body.data || body, auth.actor) }, { status: 201 })
      case "APPROVE_BUDGET":
        return NextResponse.json({ budget: await approveBudget(body.budgetId, auth.actor) })
      case "UPSERT_COST_CENTER":
        return NextResponse.json({ costCenter: await upsertCostCenter(body.data || body, auth.actor) }, { status: 201 })
      case "CREATE_ALLOCATION":
        return NextResponse.json(await createCostAllocation(body.data || body, auth.actor), { status: 201 })
      case "UPSERT_FIXED_ASSET":
        return NextResponse.json({ asset: await upsertFixedAsset(body.data || body, auth.actor) }, { status: 201 })
      case "RUN_DEPRECIATION":
        return NextResponse.json(
          await runFixedAssetDepreciation({ assetId: body.assetId, periodLabel: body.periodLabel, actor: auth.actor })
        )
      case "DISPOSE_ASSET":
        return NextResponse.json(
          await disposeFixedAsset({
            assetId: body.assetId,
            actionType: body.actionType || "SOLD",
            disposalProceeds: body.disposalProceeds,
            actor: auth.actor,
          })
        )
      case "UPSERT_RECONCILIATION":
        return NextResponse.json({ reconciliation: await createOrUpdateReconciliation(body.data || body, auth.actor) }, { status: 201 })
      case "CREATE_PERSONNEL_EXPENSE":
        return NextResponse.json({ expense: await createPersonnelExpense(body.data || body, auth.actor) }, { status: 201 })
      case "APPROVE_PERSONNEL_EXPENSE":
        return NextResponse.json(
          await approveAndPayPersonnelExpense({
            id: body.id,
            cashBankAccountId: body.cashBankAccountId,
            actor: auth.actor,
          })
        )
      case "CONVERT_ORDER_TO_INVOICE":
        return NextResponse.json(await convertSalesOrderToInvoice(body.orderId, auth.actor), { status: 201 })
      case "CONVERT_PO_TO_INVOICE":
        return NextResponse.json(await convertPurchaseOrderToInvoice(body.poId, auth.actor), { status: 201 })
      default:
        return NextResponse.json({ error: "Desteklenmeyen planlama/maliyet işlemi" }, { status: 400 })
    }
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
