import { NextRequest, NextResponse } from "next/server"
import { prisma, runLocalDbBatch } from "@/lib/db"
import { extractMentionUsernames } from "@/lib/notes-tasks/constants"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import { broadcastBoardEvent } from "@/lib/whiteboard/collaboration"
import type { Board, BoardComment } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

async function getBoardAccess(ctx: any, boardId: string) {
  const data = runLocalDbBatch((db) => {
    const board = (db.board || []).find((b: Board) => b.id === boardId && !b.isDeleted)
    if (!board) return { result: null, dirty: false }
    return {
      result: {
        board,
        permissions: (db.boardPermission || []).filter((p: any) => p.boardId === boardId),
      },
      dirty: false,
    }
  })
  if (!data) return null
  const eff = await resolveBoardPermissions(ctx, data.board, data.permissions)
  return { board: data.board, eff }
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const access = await getBoardAccess(auth.ctx, id)
  if (!access) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  if (!access.eff.canView) return NextResponse.json({ error: "Erişim reddedildi." }, { status: 403 })

  const comments = runLocalDbBatch((db) => ({
    result: (db.boardComment || []).filter((c: any) => c.boardId === id),
    dirty: false,
  }))
  return NextResponse.json({ data: comments })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const access = await getBoardAccess(auth.ctx, id)
  if (!access) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  if (!access.eff.canComment) {
    return NextResponse.json({ error: "Bu panoda yorum yapma yetkiniz yok." }, { status: 403 })
  }

  try {
    const body = await req.json()
    const content = String(body.content || "").trim()
    if (!content) {
      return NextResponse.json({ error: "Yorum içeriği boş olamaz." }, { status: 400 })
    }

    const usernames = extractMentionUsernames(content)
    const users = await prisma.user.findMany({ take: 200 }).catch(() => [])
    const authorUser = (users as any[]).find((u) => u.id === auth.ctx.userId)
    const mentionedUserIds = new Set<string>(Array.isArray(body.mentions) ? body.mentions : [])
    for (const uname of usernames) {
      const matched = (users as any[]).find(
        (u) => String(u.username || "").toLowerCase() === uname
      )
      if (matched) mentionedUserIds.add(matched.id)
    }

    const now = new Date().toISOString()
    const comment: BoardComment = {
      id: `wb-cmt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      boardId: id,
      objectId: body.objectId ?? null,
      frameId: body.frameId ?? null,
      parentCommentId: body.parentCommentId ?? null,
      authorId: auth.ctx.userId,
      authorName: auth.ctx.fullName,
      authorAvatar: authorUser?.avatarUrl ?? null,
      content,
      mentions: Array.from(mentionedUserIds),
      resolved: false,
      resolvedById: null,
      resolvedAt: null,
      x: typeof body.x === "number" ? body.x : null,
      y: typeof body.y === "number" ? body.y : null,
      createdAt: now,
      updatedAt: now,
    }

    runLocalDbBatch((db) => {
      if (!Array.isArray(db.boardComment)) db.boardComment = []
      db.boardComment.push(comment)
      if (!Array.isArray(db.boardHistory)) db.boardHistory = []
      db.boardHistory.push({
        id: `wb-h-${Date.now().toString(36)}`,
        boardId: id,
        actionType: "comment.created",
        summary: `${auth.ctx.fullName} yorum ekledi`,
        entityType: "comment",
        entityId: comment.id,
        actorId: auth.ctx.userId,
        actorName: auth.ctx.fullName,
        createdAt: now,
      })
      return { result: true, dirty: true }
    })

    // @mention bildirimleri oluştur
    for (const targetUid of mentionedUserIds) {
      if (targetUid === auth.ctx.userId) continue
      await prisma.notification
        .create({
          data: {
            userId: targetUid,
            title: `Beyaz Tahta'da etiketlendiniz`,
            message: `${auth.ctx.fullName}, "${access.board.title}" panosunda sizden bahsetti: "${content.slice(0, 90)}"`,
            type: "info",
            moduleType: "whiteboard",
            link: `/dashboard/beyaz-tahta/${id}`,
          } as any,
        })
        .catch(() => {})
    }

    broadcastBoardEvent({
      boardId: id,
      event: "comment_updated",
      payload: { action: "created", comment },
    })

    return NextResponse.json({ data: comment }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/whiteboards/[id]/comments]", err)
    return NextResponse.json({ error: "Yorum kaydedilemedi." }, { status: 500 })
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const access = await getBoardAccess(auth.ctx, id)
  if (!access) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  if (!access.eff.canComment) return NextResponse.json({ error: "Yetkiniz yok." }, { status: 403 })

  try {
    const body = await req.json()
    const commentId = String(body.commentId || "")
    if (!commentId) return NextResponse.json({ error: "Yorum ID gerekli." }, { status: 400 })

    const updated = runLocalDbBatch<BoardComment | "FORBIDDEN" | null>((db) => {
      const idx = (db.boardComment || []).findIndex(
        (c: BoardComment) => c.id === commentId && c.boardId === id
      )
      if (idx < 0) return { result: null, dirty: false }
      const existing = db.boardComment![idx] as BoardComment

      if (
        body.content !== undefined &&
        existing.authorId !== auth.ctx.userId &&
        !access.eff.isAdmin
      ) {
        return { result: "FORBIDDEN", dirty: false }
      }

      const now = new Date().toISOString()
      const next: BoardComment = {
        ...existing,
        content: body.content !== undefined ? String(body.content).trim() : existing.content,
        resolved: typeof body.resolved === "boolean" ? body.resolved : existing.resolved,
        resolvedById:
          typeof body.resolved === "boolean"
            ? body.resolved
              ? auth.ctx.userId
              : null
            : existing.resolvedById,
        resolvedAt:
          typeof body.resolved === "boolean"
            ? body.resolved
              ? now
              : null
            : existing.resolvedAt,
        updatedAt: now,
      }
      db.boardComment![idx] = next
      return { result: next, dirty: true }
    })

    if (!updated) return NextResponse.json({ error: "Yorum bulunamadı." }, { status: 404 })
    if (updated === "FORBIDDEN") {
      return NextResponse.json({ error: "Yalnızca kendi yorumunuzu düzenleyebilirsiniz." }, { status: 403 })
    }

    broadcastBoardEvent({
      boardId: id,
      event: "comment_updated",
      payload: { action: "updated", comment: updated },
    })

    return NextResponse.json({ data: updated })
  } catch (err) {
    console.error("[PATCH /api/whiteboards/[id]/comments]", err)
    return NextResponse.json({ error: "Yorum güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const access = await getBoardAccess(auth.ctx, id)
  if (!access) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })

  const { searchParams } = new URL(req.url)
  const commentId = searchParams.get("commentId")
  if (!commentId) return NextResponse.json({ error: "Yorum ID gerekli." }, { status: 400 })

  const outcome = runLocalDbBatch((db) => {
    const existing = (db.boardComment || []).find(
      (c: BoardComment) => c.id === commentId && c.boardId === id
    )
    if (!existing) return { result: "NOT_FOUND", dirty: false }
    if (existing.authorId !== auth.ctx.userId && !access.eff.isAdmin) {
      return { result: "FORBIDDEN", dirty: false }
    }
    db.boardComment = (db.boardComment || []).filter(
      (c: BoardComment) =>
        !(c.boardId === id && (c.id === commentId || c.parentCommentId === commentId))
    )
    return { result: "OK", dirty: true }
  })

  if (outcome === "NOT_FOUND") return NextResponse.json({ error: "Yorum bulunamadı." }, { status: 404 })
  if (outcome === "FORBIDDEN") return NextResponse.json({ error: "Yorumu silme yetkiniz yok." }, { status: 403 })

  broadcastBoardEvent({
    boardId: id,
    event: "comment_updated",
    payload: { action: "deleted", commentId },
  })

  return NextResponse.json({ success: true })
}
