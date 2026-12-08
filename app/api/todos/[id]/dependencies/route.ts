import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  addTaskDependency,
  listTaskDependencies,
  removeTaskDependency,
} from "@/lib/notes-tasks/taskService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const data = await listTaskDependencies(auth.ctx, id)
    return NextResponse.json(data)
  } catch (error) {
    return handleNotesTasksError(error, "Görev bağımlılıkları alınamadı.")
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    const created = await addTaskDependency(auth.ctx, id, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Görev bağımlılığı eklenemedi.")
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const dependencyId = searchParams.get("dependencyId")
    if (!dependencyId) {
      throw new NotesTasksDomainError("dependencyId parametresi zorunludur.", 400)
    }
    await removeTaskDependency(auth.ctx, id, dependencyId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Görev bağımlılığı kaldırılamadı.")
  }
}
