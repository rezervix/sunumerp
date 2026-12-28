import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  getAiRuntimeStatus,
  setUserAiConsent,
} from "@/lib/notes-tasks/ai/aiService"

export async function GET() {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const status = await getAiRuntimeStatus(auth.ctx)
    return NextResponse.json(status)
  } catch (error) {
    return handleNotesTasksError(error, "Yapay zeka durumu alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const accepted = body.accepted !== false
    const result = await setUserAiConsent(auth.ctx, accepted)
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Rıza tercihi kaydedilemedi.")
  }
}
