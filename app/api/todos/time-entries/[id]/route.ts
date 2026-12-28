import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  deleteTimeEntry,
  pauseTaskTimer,
  resumeTaskTimer,
  stopTaskTimer,
  updateTimeEntry,
} from "@/lib/notes-tasks/timeTrackingService"

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await context.params
    const body = await req.json()
    const action = body.action || "edit"

    if (action === "pause") {
      const entry = await pauseTaskTimer(auth.ctx, id)
      return NextResponse.json({ entry })
    }
    if (action === "resume") {
      const entry = await resumeTaskTimer(auth.ctx, id)
      return NextResponse.json({ entry })
    }
    if (action === "stop") {
      const entry = await stopTaskTimer(auth.ctx, id, body.note)
      return NextResponse.json({ entry })
    }

    const entry = await updateTimeEntry(auth.ctx, id, {
      durationMinutes: body.durationMinutes,
      startedAt: body.startedAt,
      note: body.note,
      isBillable: body.isBillable,
    })
    return NextResponse.json({ entry })
  } catch (error) {
    return handleNotesTasksError(error, "Zaman kaydı güncellenemedi.")
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await context.params
    await deleteTimeEntry(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Zaman kaydı silinemedi.")
  }
}
