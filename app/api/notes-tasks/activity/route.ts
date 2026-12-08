import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { isValidLinkableRecordType } from "@/lib/notes-tasks/constants"
import { handleNotesTasksError, parseIntParam } from "@/lib/notes-tasks/errors"
import { listActivityEvents } from "@/lib/notes-tasks/sharedMetaService"
import type { ActivityEntityType, ActivityEventType } from "@/lib/notes-tasks/types"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const rawRecordType = searchParams.get("recordType")
    const rawEntityType = searchParams.get("entityType") as ActivityEntityType | null

    const result = await listActivityEvents(auth.ctx, {
      recordType: rawRecordType && isValidLinkableRecordType(rawRecordType) ? rawRecordType : undefined,
      recordId: searchParams.get("recordId") || undefined,
      entityType: rawEntityType || undefined,
      entityId: searchParams.get("entityId") || undefined,
      eventType: (searchParams.get("eventType") as ActivityEventType) || undefined,
      actorUserId: searchParams.get("actorUserId") || undefined,
      take: parseIntParam(searchParams.get("take"), 50, 1, 200),
      skip: parseIntParam(searchParams.get("skip"), 0, 0, 10000),
    })

    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Aktivite akışı alınamadı.")
  }
}
