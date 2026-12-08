import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { unifiedNotesTasksSearch } from "@/lib/notes-tasks/overviewService"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const q = searchParams.get("q") || ""
    const limit = Math.min(25, Math.max(1, Number(searchParams.get("limit") || 10)))
    const result = await unifiedNotesTasksSearch(auth.ctx, q, limit)
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Birleşik arama gerçekleştirilemedi.")
  }
}
