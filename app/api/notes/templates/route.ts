import { NextResponse } from "next/server"
import { requireNotesContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createNoteTemplate,
  listNoteTemplates,
  previewOrApplyNoteTemplate,
} from "@/lib/notes-tasks/noteService"

export async function GET(req: Request) {
  const auth = await requireNotesContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const data = await listNoteTemplates({
      category: searchParams.get("category") || undefined,
      query: searchParams.get("q") || undefined,
      includeInactive: searchParams.get("includeInactive") === "true",
    })
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Not şablonları listelenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()

    if (body?.action === "preview" || body?.action === "apply") {
      if (!body?.templateId) {
        throw new NotesTasksDomainError("templateId zorunludur.", 400)
      }
      const res = await previewOrApplyNoteTemplate(auth.ctx, String(body.templateId), {
        variables: body.variables,
        createNote: body.action === "apply",
        folderId: body.folderId,
        recordType: body.recordType,
        recordId: body.recordId,
        visibility: body.visibility,
        isConfidential: body.isConfidential,
        tagIds: body.tagIds,
      })
      return NextResponse.json(res, { status: body.action === "apply" ? 201 : 200 })
    }

    const created = await createNoteTemplate(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Şablon işlemi başarısız oldu.")
  }
}
