import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createNoteFolder,
  deleteNoteFolder,
  listNoteFolders,
  updateNoteFolder,
} from "@/lib/notes-tasks/noteService"

export async function GET(req: Request) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const asTree = searchParams.get("tree") !== "false"
    const data = await listNoteFolders(auth.ctx, asTree)
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Klasörler listelenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const created = await createNoteFolder(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Klasör oluşturulamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireNotesContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    if (!body?.id) throw new NotesTasksDomainError("Klasör id zorunludur.", 400)
    const updated = await updateNoteFolder(auth.ctx, String(body.id), body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Klasör güncellenemedi.")
  }
}

export async function DELETE(req: Request) {
  const auth = await requireNotesContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) throw new NotesTasksDomainError("id parametresi zorunludur.", 400)
    await deleteNoteFolder(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Klasör silinemedi.")
  }
}
