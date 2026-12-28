import { NextResponse } from "next/server"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { isValidLinkableRecordType, isValidTaskPriority } from "@/lib/notes-tasks/constants"
import { handleNotesTasksError, parseBoolParam, parseIntParam } from "@/lib/notes-tasks/errors"
import { createTodo, listTodos, reorderTodos } from "@/lib/notes-tasks/taskService"

export async function GET(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const rawRecordType = searchParams.get("recordType")
    const rawPriority = searchParams.get("priority")
    const rawParentId = searchParams.get("parentId")

    const result = await listTodos(auth.ctx, {
      query: searchParams.get("q") || undefined,
      status: searchParams.get("status") || undefined,
      priority: rawPriority && isValidTaskPriority(rawPriority) ? rawPriority : undefined,
      assigneeId: searchParams.get("assigneeId") || undefined,
      creatorId: searchParams.get("creatorId") || undefined,
      recordType: rawRecordType && isValidLinkableRecordType(rawRecordType) ? rawRecordType : undefined,
      recordId: searchParams.get("recordId") || undefined,
      parentId:
        rawParentId === null
          ? undefined
          : rawParentId === "none" || rawParentId === ""
            ? null
            : rawParentId,
      sourceNoteId: searchParams.get("sourceNoteId") || undefined,
      tagId: searchParams.get("tagId") || undefined,
      tagSlug: searchParams.get("tagSlug") || undefined,
      isWaiting: parseBoolParam(searchParams.get("isWaiting")),
      isOverdue: parseBoolParam(searchParams.get("isOverdue")),
      isArchived: parseBoolParam(searchParams.get("isArchived")),
      includeDeleted: parseBoolParam(searchParams.get("includeDeleted")),
      onlyFollowing: parseBoolParam(searchParams.get("onlyFollowing")),
      dueBefore: searchParams.get("dueBefore") || undefined,
      dueAfter: searchParams.get("dueAfter") || undefined,
      take: parseIntParam(searchParams.get("take"), 100, 1, 300),
      skip: parseIntParam(searchParams.get("skip"), 0, 0, 10000),
    })

    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Görevler listelenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireTodosContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const created = await createTodo(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Görev oluşturulamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const result = await reorderTodos(auth.ctx, body?.items ?? [])
    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Görev sıralaması güncellenemedi.")
  }
}
