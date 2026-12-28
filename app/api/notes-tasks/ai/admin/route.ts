import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  getAiAdminState,
  updateAiAdminConfig,
} from "@/lib/notes-tasks/ai/aiService"

export async function GET() {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const state = await getAiAdminState(auth.ctx)
    return NextResponse.json(state)
  } catch (error) {
    return handleNotesTasksError(error, "Yapay zeka yönetici ayarları alınamadı.")
  }
}

export async function PUT(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const config = await updateAiAdminConfig(auth.ctx, body)
    return NextResponse.json({ config })
  } catch (error) {
    return handleNotesTasksError(error, "Yapay zeka ayarları güncellenemedi.")
  }
}
