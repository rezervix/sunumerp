import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { canAccess } from "@/lib/notes-tasks/accessControl"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  createTag,
  deleteTag,
  listTags,
  syncEntityTags,
  updateTag,
} from "@/lib/notes-tasks/sharedMetaService"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const data = await listTags({
      query: searchParams.get("q") || undefined,
      category: searchParams.get("category") || undefined,
      includeInactive: searchParams.get("includeInactive") === "true",
    })
    return NextResponse.json({ data, total: data.length })
  } catch (error) {
    return handleNotesTasksError(error, "Etiketler listelenemedi.")
  }
}

export async function POST(req: Request) {
  const auth = await requireNotesOrTodosContext("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()

    // Varlığa etiket senkronizasyonu modu: { entityType: "note"|"todo", entityId, tagIds }
    if (body?.entityType && body?.entityId && Array.isArray(body?.tagIds)) {
      if (body.entityType !== "note" && body.entityType !== "todo") {
        throw new NotesTasksDomainError("entityType yalnızca 'note' veya 'todo' olabilir.", 400)
      }
      const entity =
        body.entityType === "note"
          ? await prisma.note.findUnique({ where: { id: String(body.entityId) } })
          : await prisma.todo.findUnique({ where: { id: String(body.entityId) } })

      const acc = await canAccess({
        ctx: auth.ctx,
        entityType: body.entityType,
        entity,
        action: "update",
      })
      if (!acc.allowed) {
        throw new NotesTasksDomainError(
          acc.reason || "Bu kaydın etiketlerini değiştirme yetkiniz yok.",
          403,
          "FORBIDDEN"
        )
      }

      const tags = await syncEntityTags(auth.ctx, body.entityType, String(body.entityId), body.tagIds)
      return NextResponse.json({ data: tags, total: tags.length })
    }

    const created = await createTag(auth.ctx, body)
    return NextResponse.json(created, { status: 201 })
  } catch (error) {
    return handleNotesTasksError(error, "Etiket işlemi başarısız oldu.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireNotesOrTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    if (!body?.id) throw new NotesTasksDomainError("Etiket id zorunludur.", 400)
    const updated = await updateTag(auth.ctx, String(body.id), body)
    return NextResponse.json(updated)
  } catch (error) {
    return handleNotesTasksError(error, "Etiket güncellenemedi.")
  }
}

export async function DELETE(req: Request) {
  const auth = await requireNotesOrTodosContext("delete")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) throw new NotesTasksDomainError("id parametresi zorunludur.", 400)
    await deleteTag(auth.ctx, id)
    return NextResponse.json({ success: true })
  } catch (error) {
    return handleNotesTasksError(error, "Etiket silinemedi.")
  }
}
