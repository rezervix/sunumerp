import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import { applyBoardSyncOperation } from "@/lib/whiteboard/persistence"
import type { Board, BoardSyncOperation } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("update")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  try {
    const check = runLocalDbBatch((db) => {
      const board = (db.board || []).find((b: Board) => b.id === id && !b.isDeleted)
      if (!board) return { result: null, dirty: false }
      return {
        result: {
          board,
          permissions: (db.boardPermission || []).filter((p: any) => p.boardId === id),
        },
        dirty: false,
      }
    })

    if (!check) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
    const eff = await resolveBoardPermissions(auth.ctx, check.board, check.permissions)
    if (!eff.canEdit) {
      return NextResponse.json({ error: "Bu panoda düzenleme yetkiniz yok." }, { status: 403 })
    }

    const op = (await req.json()) as BoardSyncOperation
    const result = await applyBoardSyncOperation(auth.ctx, id, op)
    return NextResponse.json(result)
  } catch (err: any) {
    if (err?.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
    }
    console.error("[POST /api/whiteboards/[id]/sync]", err)
    return NextResponse.json({ error: "Değişiklikler kaydedilemedi." }, { status: 500 })
  }
}
