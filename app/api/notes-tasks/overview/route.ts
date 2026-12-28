import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { buildNotesTasksOverviewHub } from "@/lib/notes-tasks/overviewService"

export async function GET() {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const hub = await buildNotesTasksOverviewHub(auth.ctx)
    return NextResponse.json(hub)
  } catch (error) {
    return handleNotesTasksError(error, "Genel bakış verileri alınamadı.")
  }
}
