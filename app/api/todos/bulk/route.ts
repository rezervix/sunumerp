import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { bulkUpdateTodos } from "@/lib/notes-tasks/taskService"

export async function POST(req: Request) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const result = await bulkUpdateTodos(auth.ctx, body)
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Toplu görev işlemi başarısız oldu.")
  }
}
