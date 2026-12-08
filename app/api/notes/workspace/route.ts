import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { isValidLinkableRecordType, isValidNoteVisibility } from "@/lib/notes-tasks/constants"
import { handleNotesTasksError, parseBoolParam, parseIntParam } from "@/lib/notes-tasks/errors"
import { createNote, listNotes } from "@/lib/notes-tasks/noteService"

export async function GET(req: Request) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const rawRecordType = searchParams.get("recordType")
    const rawVisibility = searchParams.get("visibility")
    const rawFolderId = searchParams.get("folderId")

    const result = await listNotes(auth.ctx, {
      query: searchParams.get("q") || searchParams.get("search") || undefined,
      folderId:
        rawFolderId === null
          ? undefined
          : rawFolderId === "none" || rawFolderId === ""
            ? null
            : rawFolderId,
      recordType: rawRecordType && isValidLinkableRecordType(rawRecordType) ? rawRecordType : undefined,
      recordId: searchParams.get("recordId") || undefined,
      tagId: searchParams.get("tagId") || undefined,
      tagSlug: searchParams.get("tagSlug") || undefined,
      visibility: rawVisibility && isValidNoteVisibility(rawVisibility) ? rawVisibility : undefined,
      isPinned: parseBoolParam(searchParams.get("isPinned")),
      isConfidential: parseBoolParam(searchParams.get("isConfidential")),
      isArchived: parseBoolParam(searchParams.get("isArchived")),
      includeDeleted: parseBoolParam(searchParams.get("includeDeleted")),
      onlyDeleted: parseBoolParam(searchParams.get("onlyDeleted")),
      onlyFollowing: parseBoolParam(searchParams.get("onlyFollowing")),
      onlySharedWithMe: parseBoolParam(searchParams.get("onlySharedWithMe")),
      authorId: searchParams.get("authorId") || undefined,
      dateFrom: searchParams.get("dateFrom") || undefined,
      dateTo: searchParams.get("dateTo") || undefined,
      take: parseIntParam(searchParams.get("take"), 50, 1, 200),
      skip: parseIntParam(searchParams.get("skip"), 0, 0, 10000),
    })

    return NextResponse.json(result)
  } catch (error) {
    return handleNotesTasksError(error, "Notlar listelenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const created = await createNote(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Not oluşturulamadı.")
  }
}
