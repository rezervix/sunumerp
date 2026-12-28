import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import { duplicateBoardOrCopySelection } from "@/lib/whiteboard/persistence"
import type { Board } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("create")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  try {
    const body = await req.json()
    const mode = body.mode || "full_board"

    const check = runLocalDbBatch((db) => {
      const src = (db.board || []).find((b: Board) => b.id === id && !b.isDeleted)
      const tgt = body.targetBoardId
        ? (db.board || []).find((b: Board) => b.id === body.targetBoardId && !b.isDeleted)
        : null
      return {
        result: {
          src,
          srcPerms: (db.boardPermission || []).filter((p: any) => p.boardId === id),
          tgt,
          tgtPerms: body.targetBoardId
            ? (db.boardPermission || []).filter((p: any) => p.boardId === body.targetBoardId)
            : [],
        },
        dirty: false,
      }
    })

    if (!check.src) return NextResponse.json({ error: "Kaynak pano bulunamadı." }, { status: 404 })
    const srcEff = await resolveBoardPermissions(auth.ctx, check.src, check.srcPerms)
    if (!srcEff.canView) {
      return NextResponse.json({ error: "Kaynak panoyu kopyalama yetkiniz yok." }, { status: 403 })
    }

    if (mode !== "full_board") {
      if (!check.tgt) {
        return NextResponse.json({ error: "Hedef pano bulunamadı." }, { status: 404 })
      }
      const tgtEff = await resolveBoardPermissions(auth.ctx, check.tgt, check.tgtPerms)
      if (!tgtEff.canEdit) {
        return NextResponse.json({ error: "Hedef panoya kopyalama yetkiniz yok." }, { status: 403 })
      }
    }

    const result = await duplicateBoardOrCopySelection(auth.ctx, {
      sourceBoardId: id,
      mode,
      targetBoardId: body.targetBoardId,
      frameId: body.frameId,
      objectIds: body.objectIds,
      newTitle: body.newTitle,
    })

    return NextResponse.json({ data: result }, { status: 201 })
  } catch (err: any) {
    console.error("[POST /api/whiteboards/[id]/duplicate]", err)
    return NextResponse.json({ error: err?.message || "Kopyalama başarısız." }, { status: 500 })
  }
}
