import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  deleteTaskSavedView,
  listTaskSavedViews,
  upsertTaskSavedView,
} from "@/lib/notes-tasks/taskService"

export async function GET() {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const data = await listTaskSavedViews(auth.ctx)
    const defaultView = data.find((v) => v.isDefault) ?? null
    return NextResponse.json({ data, total: data.length, defaultView })
  } catch (error) {
    return handleNotesTasksError(error, "Kayıtlı görev görünümleri alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const saved = await upsertTaskSavedView(auth.ctx, body)
    return NextResponse.json(saved, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Görünüm tercihi kaydedilemedi.")
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) throw new NotesTasksDomainError("id parametresi zorunludur.", 400)
    await deleteTaskSavedView(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Kayıtlı görünüm silinemedi.")
  }
}
