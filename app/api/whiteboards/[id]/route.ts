import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import { getHydratedBoard } from "@/lib/whiteboard/persistence"
import type { Board } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  try {
    const payload = await getHydratedBoard(auth.ctx, id)
    if (!payload) {
      return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
    }
    return NextResponse.json(payload)
  } catch (err: any) {
    if (err?.message === "FORBIDDEN") {
      return NextResponse.json({ error: "Bu panoya erişim yetkiniz bulunmamaktadır." }, { status: 403 })
    }
    console.error("[GET /api/whiteboards/[id]]", err)
    return NextResponse.json({ error: "Pano yüklenemedi." }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  try {
    const body = await req.json()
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
    const isFavoriteOnly =
      Object.keys(body).length === 1 && typeof body.toggleFavorite === "boolean"

    if (isFavoriteOnly && !eff.canView) {
      return NextResponse.json({ error: "Erişim reddedildi." }, { status: 403 })
    }
    if (!isFavoriteOnly && !eff.canEdit) {
      return NextResponse.json({ error: "Bu panoyu düzenleme yetkiniz yok." }, { status: 403 })
    }

    const updated = runLocalDbBatch((db) => {
      const idx = (db.board || []).findIndex((b: Board) => b.id === id)
      if (idx < 0) return { result: null, dirty: false }
      const curr = db.board![idx] as Board
      const favs = new Set<string>(Array.isArray(curr.favoriteByUserIds) ? curr.favoriteByUserIds : [])
      if (typeof body.toggleFavorite === "boolean") {
        if (body.toggleFavorite) favs.add(auth.ctx.userId)
        else favs.delete(auth.ctx.userId)
      }

      const next: Board = {
        ...curr,
        title: body.title !== undefined ? String(body.title).trim() || curr.title : curr.title,
        description: body.description !== undefined ? String(body.description) : curr.description,
        category: body.category ?? curr.category,
        visibility: body.visibility ?? curr.visibility,
        department: body.department !== undefined ? body.department : curr.department,
        projectId: body.projectId !== undefined ? body.projectId : curr.projectId,
        customerId: body.customerId !== undefined ? body.customerId : curr.customerId,
        settings: body.settings ? { ...curr.settings, ...body.settings } : curr.settings,
        favoriteByUserIds: Array.from(favs),
        updatedAt: new Date().toISOString(),
      }
      db.board![idx] = next
      return { result: next, dirty: true }
    })

    return NextResponse.json({ data: updated })
  } catch (err) {
    console.error("[PATCH /api/whiteboards/[id]]", err)
    return NextResponse.json({ error: "Pano güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("delete")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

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
  if (!eff.canDelete) {
    return NextResponse.json({ error: "Bu panoyu silme yetkiniz bulunmamaktadır." }, { status: 403 })
  }

  runLocalDbBatch((db) => {
    const idx = (db.board || []).findIndex((b: Board) => b.id === id)
    if (idx >= 0) {
      db.board![idx] = {
        ...db.board![idx],
        isDeleted: true,
        updatedAt: new Date().toISOString(),
      }
    }
    return { result: true, dirty: true }
  })

  await createAuditLog({
    userId: auth.ctx.userId,
    action: "WHITEBOARD_DELETE",
    resource: "board",
    resourceId: id,
    details: { title: check.board.title, branchId: check.board.branchId },
  }).catch(() => {})

  return NextResponse.json({ success: true })
}
