import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createManualTimeEntry,
  exportTimesheetBuffer,
  getActiveTimerForUser,
  getUserTimesheet,
  listTodoTimeEntries,
  startTaskTimer,
} from "@/lib/notes-tasks/timeTrackingService"

export async function GET(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const todoId = searchParams.get("todoId")
    const activeOnly = searchParams.get("active") === "true"
    const mode = searchParams.get("mode")
    const format = searchParams.get("format")

    if (activeOnly) {
      const activeTimer = await getActiveTimerForUser(auth.ctx)
      return NextResponse.json({ activeTimer })
    }

    if (todoId) {
      const result = await listTodoTimeEntries(auth.ctx, todoId)
      const activeTimer = await getActiveTimerForUser(auth.ctx)
      return NextResponse.json({ ...result, activeTimer })
    }

    if (mode === "timesheet" || format === "xlsx" || format === "pdf") {
      const period = searchParams.get("period") === "daily" ? "daily" : "weekly"
      const anchorDate = searchParams.get("anchorDate")
      const userId = searchParams.get("userId")

      if (format === "xlsx" || format === "pdf") {
        const exported = await exportTimesheetBuffer(
          auth.ctx,
          { userId, period, anchorDate },
          format
        )
        return new NextResponse(new Uint8Array(exported.buffer), {
          status: 200,
          headers: {
            "Content-Type": exported.contentType,
            "Content-Disposition": `attachment; filename="${exported.filename}"`,
          },
        })
      }

      const timesheet = await getUserTimesheet(auth.ctx, { userId, period, anchorDate })
      return NextResponse.json(timesheet)
    }

    const activeTimer = await getActiveTimerForUser(auth.ctx)
    return NextResponse.json({ activeTimer })
  } catch (error) {
    return handleNotesTasksError(error, "Zaman kayıtları alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const action = body.action || (body.entryType === "manual" ? "manual" : "start")

    if (action === "start") {
      if (!body.todoId) throw new NotesTasksDomainError("todoId zorunludur.", 400)
      const res = await startTaskTimer(auth.ctx, {
        todoId: body.todoId,
        note: body.note,
        isBillable: body.isBillable,
        autoStopPrevious: Boolean(body.autoStopPrevious),
      })
      return NextResponse.json(res, { status: 201 })
    }

    if (action === "manual") {
      if (!body.todoId) throw new NotesTasksDomainError("todoId zorunludur.", 400)
      const entry = await createManualTimeEntry(auth.ctx, {
        todoId: body.todoId,
        durationMinutes: Number(body.durationMinutes),
        startedAt: body.startedAt,
        note: body.note,
        isBillable: body.isBillable,
      })
      return NextResponse.json({ entry }, { status: 201 })
    }

    throw new NotesTasksDomainError("Geçersiz zaman kaydı aksiyonu.", 400)
  } catch (error) {
    return handleNotesTasksError(error, "Zaman kaydı oluşturulamadı.")
  }
}
