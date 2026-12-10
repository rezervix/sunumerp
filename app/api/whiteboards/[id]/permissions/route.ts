import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import {
  requireWhiteboardAuth,
  resolveBoardPermissions,
  roleToPermissionFlags,
} from "@/lib/whiteboard/permissions"
import type { Board, BoardMember, BoardPermission, BoardPermissionRole } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const data = runLocalDbBatch((db) => {
    const board = (db.board || []).find((b: Board) => b.id === id && !b.isDeleted)
    if (!board) return { result: null, dirty: false }
    return {
      result: {
        board,
        members: (db.boardMember || []).filter((m: any) => m.boardId === id),
        permissions: (db.boardPermission || []).filter((p: any) => p.boardId === id),
      },
      dirty: false,
    }
  })

  if (!data) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  const eff = await resolveBoardPermissions(auth.ctx, data.board, data.permissions)
  if (!eff.canView) return NextResponse.json({ error: "Erişim reddedildi." }, { status: 403 })

  return NextResponse.json({
    visibility: data.board.visibility,
    department: data.board.department,
    members: data.members,
    permissions: data.permissions,
    effectivePermissions: eff,
  })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("share")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const data = runLocalDbBatch((db) => {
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

  if (!data) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  const eff = await resolveBoardPermissions(auth.ctx, data.board, data.permissions)
  if (!eff.canShare) {
    return NextResponse.json({ error: "Paylaşım yetkisi bulunmamaktadır." }, { status: 403 })
  }

  try {
    const body = await req.json()
    const now = new Date().toISOString()

    const result = runLocalDbBatch((db) => {
      const boardIdx = (db.board || []).findIndex((b: Board) => b.id === id)
      if (boardIdx < 0) return { result: null, dirty: false }

      if (body.visibility) {
        db.board![boardIdx] = {
          ...db.board![boardIdx],
          visibility: body.visibility,
          department: body.department !== undefined ? body.department : db.board![boardIdx].department,
          updatedAt: now,
        }
      }

      if (body.targetType && body.targetId) {
        if (!Array.isArray(db.boardMember)) db.boardMember = []
        if (!Array.isArray(db.boardPermission)) db.boardPermission = []

        const role = (body.role || "editor") as BoardPermissionRole
        const defaultFlags = roleToPermissionFlags(role)
        const flags = {
          canView: body.canView ?? defaultFlags.canView,
          canEdit: body.canEdit ?? defaultFlags.canEdit,
          canComment: body.canComment ?? defaultFlags.canComment,
          canShare: body.canShare ?? defaultFlags.canShare,
          canDelete: body.canDelete ?? defaultFlags.canDelete,
          isAdmin: body.isAdmin ?? defaultFlags.isAdmin,
        }

        const existingMemIdx = db.boardMember.findIndex(
          (m: BoardMember) =>
            m.boardId === id &&
            m.targetType === body.targetType &&
            m.targetId === body.targetId
        )
        const memRecord: BoardMember = {
          id: existingMemIdx >= 0 ? db.boardMember[existingMemIdx].id : `wb-mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          boardId: id,
          targetType: body.targetType,
          targetId: body.targetId,
          targetLabel: body.targetLabel || body.targetId,
          role,
          addedById: auth.ctx.userId,
          createdAt: existingMemIdx >= 0 ? db.boardMember[existingMemIdx].createdAt : now,
          updatedAt: now,
        }
        if (existingMemIdx >= 0) db.boardMember[existingMemIdx] = memRecord
        else db.boardMember.push(memRecord)

        const existingPermIdx = db.boardPermission.findIndex(
          (p: BoardPermission) =>
            p.boardId === id &&
            p.targetType === body.targetType &&
            p.targetId === body.targetId
        )
        const permRecord: BoardPermission = {
          id: existingPermIdx >= 0 ? db.boardPermission[existingPermIdx].id : `wb-perm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          boardId: id,
          targetType: body.targetType,
          targetId: body.targetId,
          targetLabel: body.targetLabel || body.targetId,
          ...flags,
          expiresAt: body.expiresAt ?? null,
          createdAt: existingPermIdx >= 0 ? db.boardPermission[existingPermIdx].createdAt : now,
          updatedAt: now,
        }
        if (existingPermIdx >= 0) db.boardPermission[existingPermIdx] = permRecord
        else db.boardPermission.push(permRecord)
      }

      return {
        result: {
          visibility: db.board![boardIdx].visibility,
          department: db.board![boardIdx].department,
          members: (db.boardMember || []).filter((m: any) => m.boardId === id),
          permissions: (db.boardPermission || []).filter((p: any) => p.boardId === id),
        },
        dirty: true,
      }
    })

    return NextResponse.json(result)
  } catch (err) {
    console.error("[POST /api/whiteboards/[id]/permissions]", err)
    return NextResponse.json({ error: "Paylaşım ayarları kaydedilemedi." }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("share")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const { searchParams } = new URL(req.url)
  const targetType = searchParams.get("targetType")
  const targetId = searchParams.get("targetId")
  if (!targetType || !targetId) {
    return NextResponse.json({ error: "targetType ve targetId gereklidir." }, { status: 400 })
  }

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
  if (!eff.canShare) {
    return NextResponse.json({ error: "Paylaşım kaldırma yetkiniz yok." }, { status: 403 })
  }

  runLocalDbBatch((db) => {
    db.boardMember = (db.boardMember || []).filter(
      (m: any) => !(m.boardId === id && m.targetType === targetType && m.targetId === targetId)
    )
    db.boardPermission = (db.boardPermission || []).filter(
      (p: any) => !(p.boardId === id && p.targetType === targetType && p.targetId === targetId)
    )
    return { result: true, dirty: true }
  })

  return NextResponse.json({ success: true })
}
