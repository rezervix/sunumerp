import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createTaskStatusConfig,
  deleteTaskStatusConfig,
  listTaskStatusConfigs,
  updateTaskStatusConfig,
} from "@/lib/notes-tasks/taskService"

export async function GET(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const includeInactive = searchParams.get("includeInactive") === "true"
    const data = await listTaskStatusConfigs(includeInactive)
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Görev durum sütunları alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const created = await createTaskStatusConfig(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Durum sütunu oluşturulamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    if (!body?.id) throw new NotesTasksDomainError("Durum id zorunludur.", 400)
    const updated = await updateTaskStatusConfig(auth.ctx, String(body.id), body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Durum sütunu güncellenemedi.")
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) throw new NotesTasksDomainError("id parametresi zorunludur.", 400)
    await deleteTaskStatusConfig(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Durum sütunu silinemedi.")
  }
}
