import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { listNoteShares, removeNoteShare, upsertNoteShare } from "@/lib/notes-tasks/noteService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const shares = await listNoteShares(auth.ctx, id)
    return NextResponse.json({ data: shares, total: shares.length })
  } catch (error) {
    return handleNotesTasksError(error, "Paylaşımlar alınamadı.")
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("share")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const body = await req.json()
    const share = await upsertNoteShare(auth.ctx, id, body)
    return NextResponse.json(share, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Not paylaşımı kaydedilemedi.")
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("share")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const { searchParams } = new URL(req.url)
    const shareId = searchParams.get("shareId")
    if (!shareId) throw new NotesTasksDomainError("shareId parametresi zorunludur.", 400)
    await removeNoteShare(auth.ctx, id, shareId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Paylaşım kaldırılamadı.")
  }
}
