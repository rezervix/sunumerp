import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  buildTaskPerformanceReport,
  exportTaskReportBuffer,
  updateTaskAnalyticsConfig,
} from "@/lib/notes-tasks/analyticsReportService"

export async function GET(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const filters = {
      dateFrom: searchParams.get("dateFrom"),
      dateTo: searchParams.get("dateTo"),
      userId: searchParams.get("userId"),
      department: searchParams.get("department"),
    }
    const format = searchParams.get("format")

    if (format === "xlsx" || format === "pdf") {
      const exported = await exportTaskReportBuffer(auth.ctx, filters, format)
      return new NextResponse(new Uint8Array(exported.buffer), {
        status: 200,
        headers: {
          "Content-Type": exported.contentType,
          "Content-Disposition": `attachment; filename="${exported.filename}"`,
        },
      })
    }

    const report = await buildTaskPerformanceReport(auth.ctx, filters)
    return NextResponse.json(report)
  } catch (error) {
    return handleNotesTasksError(error, "Performans ve iş yükü raporu oluşturulamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const updated = await updateTaskAnalyticsConfig(auth.ctx, body)
    return NextResponse.json({ config: updated })
  } catch (error) {
    return handleNotesTasksError(error, "KPI eşiği ve kapasite ayarları güncellenemedi.")
  }
}
