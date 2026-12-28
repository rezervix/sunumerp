import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  addChecklistItem,
  createTaskChecklist,
  deleteChecklistOrItem,
  listTaskChecklists,
  updateChecklistItem,
} from "@/lib/notes-tasks/taskService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const data = await listTaskChecklists(auth.ctx, id)
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Kontrol listeleri alınamadı.")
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
    if (body?.checklistId) {
      const item = await addChecklistItem(auth.ctx, id, String(body.checklistId), body)
      return NextResponse.json(item, { status: 201 })
    }
    const checklist = await createTaskChecklist(auth.ctx, id, body)
    return NextResponse.json(checklist, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Kontrol listesi oluşturulamadı.")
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
    if (!body?.itemId) {
      throw new NotesTasksDomainError("itemId zorunludur.", 400)
    }
    const updated = await updateChecklistItem(auth.ctx, id, String(body.itemId), body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Kontrol listesi maddesi güncellenemedi.")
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
    const checklistId = searchParams.get("checklistId") || undefined
    const itemId = searchParams.get("itemId") || undefined
    if (!checklistId && !itemId) {
      throw new NotesTasksDomainError("checklistId veya itemId parametresi zorunludur.", 400)
    }
    await deleteChecklistOrItem(auth.ctx, id, { checklistId, itemId })
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Kontrol listesi silinemedi.")
  }
}
