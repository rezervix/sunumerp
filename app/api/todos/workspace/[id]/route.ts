import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { getTodoDetailById, softDeleteTodo, updateTodo } from "@/lib/notes-tasks/taskService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const detail = await getTodoDetailById(auth.ctx, id)
    return NextResponse.json(detail)
  } catch (error) {
    return handleNotesTasksError(error, "Görev detayı alınamadı.")
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    const updated = await updateTodo(auth.ctx, id, body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Görev güncellenemedi.")
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    await softDeleteTodo(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Görev silinemedi.")
  }
}
