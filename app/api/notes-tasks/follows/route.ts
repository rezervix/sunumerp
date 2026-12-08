import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  followEntity,
  listFollowers,
  unfollowEntity,
} from "@/lib/notes-tasks/sharedMetaService"
import type { FollowEntityType } from "@/lib/notes-tasks/types"

const VALID_ENTITY_TYPES: readonly FollowEntityType[] = ["note", "todo", "record"]

function assertFollowEntityType(value: unknown): FollowEntityType {
  if (typeof value !== "string" || !(VALID_ENTITY_TYPES as readonly string[]).includes(value)) {
    throw new NotesTasksDomainError("entityType yalnızca note, todo veya record olabilir.", 400)
  }
  return value as FollowEntityType
}

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const entityType = assertFollowEntityType(searchParams.get("entityType"))
    const entityId = searchParams.get("entityId")
    if (!entityId) throw new NotesTasksDomainError("entityId parametresi zorunludur.", 400)

    const data = await listFollowers(auth.ctx, entityType, entityId)
    return NextResponse.json({
      data,
      total: data.length,
      isFollowing: data.some((f) => f.userId === auth.ctx.userId),
    })
  } catch (error) {
    return handleNotesTasksError(error, "Takipçiler alınamadı.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const entityType = assertFollowEntityType(body?.entityType)
    if (!body?.entityId) throw new NotesTasksDomainError("entityId zorunludur.", 400)

    const row = await followEntity(auth.ctx, {
      entityType,
      entityId: String(body.entityId),
      notifyOnUpdate: body.notifyOnUpdate,
      notifyOnComment: body.notifyOnComment,
      notifyOnStatus: body.notifyOnStatus,
    })
    return NextResponse.json(row, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Takip kaydı oluşturulamadı.")
  }
}

export async function DELETE(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const entityType = assertFollowEntityType(searchParams.get("entityType"))
    const entityId = searchParams.get("entityId")
    if (!entityId) throw new NotesTasksDomainError("entityId parametresi zorunludur.", 400)

    const removed = await unfollowEntity(auth.ctx, entityType, entityId)
    return NextResponse.json({ success: true, removed })
  } catch (error) {
    return handleNotesTasksError(error, "Takip bırakılamadı.")
  }
}
