import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { handleNotesTasksError } from "@/lib/notes-tasks/errors"
import { dryRunAutomationRule } from "@/lib/notes-tasks/automationEngine"

export async function POST(req: Request) {
  const auth = await requireTodosContext("manage_automation")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const result = await dryRunAutomationRule(auth.ctx, body)
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Otomasyon kuru testi çalıştırılamadı.")
  }
}
