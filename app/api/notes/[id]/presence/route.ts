import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { canAccess } from "@/lib/notes-tasks/accessControl"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { toIsoString } from "@/lib/notes-tasks/constants"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  clearNotePresence,
  getNotePresence,
  touchNotePresence,
} from "@/lib/notes-tasks/presenceStore"
import { loadUserSummaryMap } from "@/lib/notes-tasks/sharedMetaService"

async function verifyNoteRead(noteId: string, ctx: any) {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  if (!note) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }
  return note
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const note = await verifyNoteRead(id, auth.ctx)
    const activeEditors = getNotePresence(id, auth.ctx.userId)
    const editorMap = note.lastEditedBy ? await loadUserSummaryMap([note.lastEditedBy]) : new Map()
    const lastEditor = note.lastEditedBy ? editorMap.get(note.lastEditedBy) : null

    return NextResponse.json({
      activeEditors,
      version: Number(note.version ?? 1),
      updatedAt: toIsoString(note.updatedAt),
      lastEditedBy: note.lastEditedBy ?? null,
      lastEditedByName: lastEditor?.fullName ?? null,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Varlık bilgisi alınamadı.")
  }
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    const note = await verifyNoteRead(id, auth.ctx)
    const body = await req.json().catch(() => ({}))
    const userRow = await prisma.user.findUnique({ where: { id: auth.ctx.userId } })

    const activeEditors = touchNotePresence(id, {
      userId: auth.ctx.userId,
      fullName: auth.ctx.fullName,
      avatarUrl: userRow?.avatarUrl ?? null,
      isEditing: body?.isEditing !== false,
    })

    const editorMap = note.lastEditedBy ? await loadUserSummaryMap([note.lastEditedBy]) : new Map()
    const lastEditor = note.lastEditedBy ? editorMap.get(note.lastEditedBy) : null

    return NextResponse.json({
      activeEditors,
      version: Number(note.version ?? 1),
      updatedAt: toIsoString(note.updatedAt),
      lastEditedBy: note.lastEditedBy ?? null,
      lastEditedByName: lastEditor?.fullName ?? null,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Varlık sinyali güncellenemedi.")
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { id } = await params
    clearNotePresence(id, auth.ctx.userId)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Varlık kaydı temizlenemedi.")
  }
}
