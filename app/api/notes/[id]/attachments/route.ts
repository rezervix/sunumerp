import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  addNoteAttachment,
  listNoteAttachments,
  removeNoteAttachment,
} from "@/lib/notes-tasks/noteService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const data = await listNoteAttachments(auth.ctx, id)
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Dosya ekleri alınamadı.")
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    const created = await addNoteAttachment(auth.ctx, id, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Dosya eki eklenemedi.")
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const attachmentId = searchParams.get("attachmentId")
    if (!attachmentId) throw new NotesTasksDomainError("attachmentId parametresi zorunludur.", 400)
    await removeNoteAttachment(auth.ctx, id, attachmentId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Dosya eki kaldırılamadı.")
  }
}
