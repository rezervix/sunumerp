import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createAutomationRule,
  listAutomationRulesAndLogs,
} from "@/lib/notes-tasks/automationEngine"

export async function GET() {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const result = await listAutomationRulesAndLogs(auth.ctx)
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Otomasyon kuralları alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const created = await createAutomationRule(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Otomasyon kuralı oluşturulamadı.")
  }
}
