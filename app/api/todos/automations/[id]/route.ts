import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  deleteAutomationRule,
  updateAutomationRule,
} from "@/lib/notes-tasks/automationEngine"

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await context.params
    const body = await req.json()
    const updated = await updateAutomationRule(auth.ctx, id, body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Otomasyon kuralı güncellenemedi.")
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await context.params
    await deleteAutomationRule(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Otomasyon kuralı silinemedi.")
  }
}
