import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { createTodosFromNote } from "@/lib/notes-tasks/taskService"

export async function POST(req: Request) {
  const auth = await requireTodosContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const result = await createTodosFromNote(auth.ctx, body)
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Nottan görev oluşturulamadı.")
  }
}
