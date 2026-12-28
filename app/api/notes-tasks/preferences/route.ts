import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  getUserNotesTasksPrefs,
  updateUserNotesTasksPrefs,
} from "@/lib/notes-tasks/preferencesService"

export async function GET() {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const prefs = await getUserNotesTasksPrefs(auth.ctx.userId)
    return NextResponse.json(prefs)
  } catch (error) {
    return handleNotesTasksError(error, "Kullanıcı tercihleri alınamadı.")
  }
}

export async function PUT(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const updated = await updateUserNotesTasksPrefs(auth.ctx.userId, {
      notificationPrefs: body.notificationPrefs,
      shortcuts: body.shortcuts,
    })
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Kullanıcı tercihleri güncellenemedi.")
  }
}
