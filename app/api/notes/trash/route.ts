import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError, parseIntParam } from "@/lib/notes-tasks/errors"
import {
  getTrashConfig,
  listNotes,
  permanentDeleteNote,
  purgeExpiredTrashedNotes,
  restoreNote,
  updateTrashConfig,
} from "@/lib/notes-tasks/noteService"

export async function GET(req: Request) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const [notesRes, config] = await Promise.all([
      listNotes(auth.ctx, {
        onlyDeleted: true,
        query: searchParams.get("q") || undefined,
        take: parseIntParam(searchParams.get("take"), 50, 1, 200),
        skip: parseIntParam(searchParams.get("skip"), 0, 0, 10000),
      }),
      getTrashConfig(auth.ctx),
    ])

    return NextResponse.json({
      ...notesRes,
      config,
      canManageConfig: auth.ctx.isSuperAdmin || auth.ctx.isBranchAdmin,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Çöp kutusu listelenemedi.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireNotesContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const config = await updateTrashConfig(auth.ctx, Number(body?.trashRetentionDays))
    return NextResponse.json({ config })
  } catch (error) {
    return handleNotesTasksError(error, "Çöp kutusu saklama süresi güncellenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const action = body?.action

    if (action === "purge_expired") {
      const res = await purgeExpiredTrashedNotes(auth.ctx)
      return NextResponse.json(res)
    }
    if (action === "permanent_delete") {
      if (!body?.noteId) throw new NotesTasksDomainError("noteId zorunludur.", 400)
      await permanentDeleteNote(auth.ctx, String(body.noteId))
      return NextResponse.json({ success: true })
    }
    if (action === "restore") {
      if (!body?.noteId) throw new NotesTasksDomainError("noteId zorunludur.", 400)
      const note = await restoreNote(auth.ctx, String(body.noteId))
      return NextResponse.json({ note })
    }

    throw new NotesTasksDomainError("Geçersiz çöp kutusu işlemi (purge_expired, permanent_delete, restore).", 400)
  } catch (error) {
    return handleNotesTasksError(error, "Çöp kutusu işlemi başarısız oldu.")
  }
}
