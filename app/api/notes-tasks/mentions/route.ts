import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError, parseIntParam } from "@/lib/notes-tasks/errors"
import { listMyMentions, markMentionRead } from "@/lib/notes-tasks/sharedMetaService"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const onlyUnread = searchParams.get("onlyUnread") === "true"
    const take = parseIntParam(searchParams.get("take"), 50, 1, 200)
    const data = await listMyMentions(auth.ctx, onlyUnread, take)
    return NextResponse.json({
      data,
      total: data.length,
      unreadCount: data.filter((m) => !m.isRead).length,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Bahsetmeler alınamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    if (!body?.id) throw new NotesTasksDomainError("Bahsetme id zorunludur.", 400)
    const updated = await markMentionRead(auth.ctx, String(body.id))
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Bahsetme okundu olarak işaretlenemedi.")
  }
}
