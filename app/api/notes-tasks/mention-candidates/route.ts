import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { listMentionAndShareCandidates } from "@/lib/notes-tasks/noteService"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const q = searchParams.get("q") || undefined
    const all = await listMentionAndShareCandidates(auth.ctx, q)
    return NextResponse.json({
      all,
      users: all.filter((c) => c.kind === "user"),
      teams: all.filter((c) => c.kind === "team"),
      roles: all.filter((c) => c.kind === "role"),
    })
  } catch (error) {
    return handleNotesTasksError(error, "Kullanıcı ve ekip adayları alınamadı.")
  }
}
