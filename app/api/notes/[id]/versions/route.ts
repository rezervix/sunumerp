import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { listNoteVersions, restoreNoteVersion } from "@/lib/notes-tasks/noteService"

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const versions = await listNoteVersions(auth.ctx, id)
    return NextResponse.json({ data: versions, total: versions.length })
  } catch (error) {
    return handleNotesTasksError(error, "Not sürüm geçmişi alınamadı.")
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
    const version = Number(body?.version)
    if (!Number.isInteger(version) || version < 1) {
      throw new NotesTasksDomainError("Geçerli bir sürüm numarası belirtin.", 400)
    }
    const restored = await restoreNoteVersion(auth.ctx, id, version)
    return NextResponse.json(restored)
  } catch (error) {
    return handleNotesTasksError(error, "Not sürümü geri yüklenemedi.")
  }
}
