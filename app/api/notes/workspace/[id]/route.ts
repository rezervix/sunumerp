import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  getNoteById,
  permanentDeleteNote,
  restoreNote,
  softDeleteNote,
  updateNote,
} from "@/lib/notes-tasks/noteService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const note = await getNoteById(auth.ctx, id)
    return NextResponse.json(note)
  } catch (error) {
    return handleNotesTasksError(error, "Not detayı alınamadı.")
  }
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    if (body?.restore === true) {
      const restored = await restoreNote(auth.ctx, id)
      return NextResponse.json(restored)
    }
    const updated = await updateNote(auth.ctx, id, body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Not güncellenemedi.")
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    if (searchParams.get("restore") === "true") {
      const restored = await restoreNote(auth.ctx, id)
      return NextResponse.json(restored)
    }
    if (searchParams.get("permanent") === "true") {
      await permanentDeleteNote(auth.ctx, id)
      return NextResponse.json({ success: true, permanent: true })
    }
    const deleted = await softDeleteNote(auth.ctx, id)
    return NextResponse.json(deleted)
  } catch (error) {
    return handleNotesTasksError(error, "Not silinemedi.")
  }
}
