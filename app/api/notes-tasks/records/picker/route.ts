import { NextResponse } from "next/server"
import { requireNotesOrTodosContext } from "@/lib/notes-tasks/authHelper"
import { isValidLinkableRecordType } from "@/lib/notes-tasks/constants"
import { NotesTasksDomainError, handleNotesTasksError, parseIntParam } from "@/lib/notes-tasks/errors"
import {
  canUserAccessRecord,
  getAccessibleRecordTypesForUser,
  resolveRecordSummary,
  searchLinkableRecords,
} from "@/lib/notes-tasks/recordLinkResolver"
import type { LinkableRecordType } from "@/lib/notes-tasks/types"

export async function GET(req: Request) {
  const auth = await requireNotesOrTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)

    // Tekil kayıt çözümleme modu: ?resolveType=customer&resolveId=...
    const resolveType = searchParams.get("resolveType")
    const resolveId = searchParams.get("resolveId")
    if (resolveType && resolveId) {
      if (!isValidLinkableRecordType(resolveType)) {
        throw new NotesTasksDomainError("Geçersiz kayıt türü.", 400)
      }
      const allowed = await canUserAccessRecord(
        auth.ctx.userId,
        auth.ctx.branchId,
        resolveType,
        resolveId
      )
      if (!allowed) {
        return NextResponse.json(
          { error: "Bu kayda erişim yetkiniz bulunmamaktadır." },
          { status: 403 }
        )
      }
      const record = await resolveRecordSummary(resolveType, resolveId)
      return NextResponse.json({ record })
    }

    const q = searchParams.get("q") || ""
    const rawTypes = searchParams.get("types") || searchParams.get("type") || ""
    const types: LinkableRecordType[] | undefined = rawTypes
      ? rawTypes
          .split(",")
          .map((t) => t.trim())
          .filter((t): t is LinkableRecordType => isValidLinkableRecordType(t))
      : undefined

    const limit = parseIntParam(searchParams.get("limit"), 25, 1, 100)

    const [accessibleTypes, items] = await Promise.all([
      getAccessibleRecordTypesForUser(auth.ctx.userId, auth.ctx.branchId),
      searchLinkableRecords({
        userId: auth.ctx.userId,
        branchId: auth.ctx.branchId,
        query: q,
        types,
        limit,
      }),
    ])

    return NextResponse.json({
      types: accessibleTypes,
      items,
      total: items.length,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Kayıt seçici sorgusu başarısız oldu.")
  }
}
