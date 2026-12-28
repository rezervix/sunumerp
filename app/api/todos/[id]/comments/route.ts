import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  addTaskComment,
  deleteTaskComment,
  listTaskComments,
} from "@/lib/notes-tasks/taskService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const data = await listTaskComments(auth.ctx, id)
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Görev yorumları alınamadı.")
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    const created = await addTaskComment(auth.ctx, id, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Yorum eklenemedi.")
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const commentId = searchParams.get("commentId")
    if (!commentId) throw new NotesTasksDomainError("commentId parametresi zorunludur.", 400)
    await deleteTaskComment(auth.ctx, id, commentId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Yorum silinemedi.")
  }
}
