import { NextResponse } from "next/server"
import { canAccess } from "@/lib/notes-tasks/accessControl"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { isValidLinkableRecordType } from "@/lib/notes-tasks/constants"
import { NotesTasksDomainError, handleNotesTasksError, parseIntParam } from "@/lib/notes-tasks/errors"
import { publishActivityEvent } from "@/lib/notes-tasks/eventPublisher"
import { resolveRecordSummary } from "@/lib/notes-tasks/recordLinkResolver"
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

export async function POST(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    if (body?.action !== "record_opened") {
      throw new NotesTasksDomainError("Desteklenmeyen aktivite aksiyonu.", 400)
    }
    const recordType = body?.recordType
    const recordId = String(body?.recordId || "").trim()
    if (!isValidLinkableRecordType(recordType) || !recordId) {
      throw new NotesTasksDomainError("Geçerli recordType ve recordId zorunludur.", 400)
    }
    const recAccess = await canAccess({
      ctx: auth.ctx,
      entityType: "record",
      recordType,
      recordId,
      action: "read",
    })
    if (!recAccess.allowed) {
      throw new NotesTasksDomainError("Bu kayda erişim yetkiniz yok.", 403, "FORBIDDEN")
    }

    const summary = await resolveRecordSummary(recordType, recordId)
    const entityType: ActivityEntityType = body?.sourceEntityType === "note" ? "note" : "todo"
    const entityId = String(body?.sourceEntityId || recordId)

    await publishActivityEvent({
      eventType: "RecordOpened",
      entityType,
      entityId,
      recordType,
      recordId,
      actorUserId: auth.ctx.userId,
      actorName: auth.ctx.fullName,
      branchId: auth.ctx.branchId ?? null,
      title: `İlgili kayıt açıldı: ${summary ? `${summary.typeLabel} — ${summary.title}` : recordId}`,
      metadata: { recordUrl: summary?.url ?? null },
      followerNotificationChannel: "none",
      moduleType: entityType === "note" ? "notes" : "todos",
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Aktivite kaydı oluşturulamadı.")
  }
}
