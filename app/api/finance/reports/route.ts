import { NextResponse } from "next/server"
import {
  FINANCE_REPORT_CATALOG,
  generateFinanceReport,
} from "@/lib/finance/server/planningIntegrationsAndReportingService"
import {
  exportFinanceReportToCsvBuffer,
  exportFinanceReportToExcelBuffer,
  exportFinanceReportToPdfBuffer,
} from "@/lib/finance/server/reportExporter"
import {
  handleFinanceApiError,
  requireFinanceActor,
} from "@/lib/finance/server/financeAuthAndAudit"

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url)
    const reportKey = searchParams.get("reportKey") || "TRIAL_BALANCE"
    const format = (searchParams.get("format") || "json").toLowerCase()
    const companyId = searchParams.get("companyId") || undefined
    const branchId = searchParams.get("branchId") || undefined
    const startDate = searchParams.get("startDate") || undefined
    const endDate = searchParams.get("endDate") || undefined
    const consolidate = searchParams.get("consolidate") === "1"

    const auth = await requireFinanceActor("read", branchId, companyId)
    if (auth instanceof NextResponse) return auth

    const report = await generateFinanceReport({
      reportKey,
      companyId: companyId || auth.actor.companyId,
      branchId: branchId && branchId !== "ALL" ? branchId : undefined,
      startDate,
      endDate,
      consolidate,
      actor: auth.actor,
    })

    const dateTag = new Date().toISOString().slice(0, 10)
    if (format === "csv") {
      const buf = exportFinanceReportToCsvBuffer(report)
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="SunumERP_Finans_${report.reportKey}_${dateTag}.csv"`,
        },
      })
    }

    if (format === "xlsx") {
      const buf = exportFinanceReportToExcelBuffer(report)
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="SunumERP_Finans_${report.reportKey}_${dateTag}.xlsx"`,
        },
      })
    }

    if (format === "pdf") {
      const buf = exportFinanceReportToPdfBuffer(report)
      return new NextResponse(new Uint8Array(buf), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="SunumERP_Finans_${report.reportKey}_${dateTag}.pdf"`,
        },
      })
    }

    return NextResponse.json({ catalog: FINANCE_REPORT_CATALOG, report })
  } catch (err) {
    return handleFinanceApiError(err)
  }
}
