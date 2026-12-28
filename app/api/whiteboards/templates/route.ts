import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import type { Board, BoardTemplate } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth

  const { searchParams } = new URL(req.url)
  const category = searchParams.get("category") || "all"
  const scope = searchParams.get("scope") || "all"
  const search = (searchParams.get("search") || "").trim().toLowerCase()

  const templates = runLocalDbBatch((db) => {
    const list = (db.boardTemplate || []) as BoardTemplate[]
    const filtered = list.filter((t) => {
      // Kişisel şablonlar yalnızca sahibine görünür
      if (t.scope === "personal" && t.ownerId !== auth.ctx.userId && !auth.ctx.isSuperAdmin) {
        return false
      }
      if (category !== "all" && t.category !== category) return false
      if (scope !== "all" && t.scope !== scope) return false
      if (search) {
        const hay = `${t.name} ${t.description} ${(t.tags || []).join(" ")}`.toLowerCase()
        if (!hay.includes(search)) return false
      }
      return true
    })
    return { result: filtered, dirty: false }
  })

  return NextResponse.json({ data: templates, total: templates.length })
}

export async function POST(req: NextRequest) {
  const auth = await requireWhiteboardAuth("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const name = String(body.name || "").trim()
    if (!name) {
      return NextResponse.json({ error: "Şablon adı zorunludur." }, { status: 400 })
    }

    const now = new Date().toISOString()
    const templateId = `tpl-user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`

    // Eğer mevcut bir panodan şablon kaydediliyorsa o panoya erişimi doğrula
    let blueprint = body.blueprint
    if (body.sourceBoardId) {
      const boardData = runLocalDbBatch((db) => {
        const board = (db.board || []).find((b: Board) => b.id === body.sourceBoardId && !b.isDeleted)
        if (!board) return { result: null, dirty: false }
        return {
          result: {
            board,
            permissions: (db.boardPermission || []).filter((p: any) => p.boardId === body.sourceBoardId),
            layers: (db.boardLayer || []).filter((l: any) => l.boardId === body.sourceBoardId),
            frames: (db.boardFrame || []).filter((f: any) => f.boardId === body.sourceBoardId),
            objects: (db.boardObject || []).filter((o: any) => o.boardId === body.sourceBoardId),
            connections: (db.boardConnection || []).filter((c: any) => c.boardId === body.sourceBoardId),
          },
          dirty: false,
        }
      })

      if (!boardData) {
        return NextResponse.json({ error: "Kaynak pano bulunamadı." }, { status: 404 })
      }
      const eff = await resolveBoardPermissions(auth.ctx, boardData.board, boardData.permissions)
      if (!eff.canView) {
        return NextResponse.json({ error: "Bu panodan şablon oluşturma yetkiniz yok." }, { status: 403 })
      }

      blueprint = {
        layers: boardData.layers.map(({ boardId: _b, createdById: _c, createdAt: _ca, updatedAt: _ua, ...rest }: any) => rest),
        frames: boardData.frames.map(({ boardId: _b, createdById: _c, createdAt: _ca, updatedAt: _ua, version: _v, ...rest }: any) => rest),
        objects: boardData.objects.map(({ boardId: _b, createdById: _c, updatedById: _u, createdAt: _ca, updatedAt: _ua, version: _v, ...rest }: any) => {
          const cleanContent = JSON.parse(JSON.stringify(rest.content || {}))
          delete cleanContent.erpLinkId
          delete cleanContent.erpSnapshot
          return { ...rest, content: cleanContent }
        }),
        connections: boardData.connections.map(({ boardId: _b, createdById: _c, createdAt: _ca, updatedAt: _ua, version: _v, ...rest }: any) => rest),
      }
    }

    const template: BoardTemplate = {
      id: templateId,
      name,
      description: String(body.description || "").trim() || "Kullanıcı tarafından kaydedilen özel pano şablonu.",
      category: body.category || "planning",
      scope: body.scope === "team" ? "team" : "personal",
      isSystem: false,
      icon: body.icon || "LayoutTemplate",
      previewColor: body.previewColor || "#1267E6",
      tags: Array.isArray(body.tags) ? body.tags : ["ozel-sablon"],
      ownerId: auth.ctx.userId,
      branchId: auth.ctx.branchId ?? "local-debug-branch",
      blueprint: blueprint || { layers: [], frames: [], objects: [], connections: [] },
      usageCount: 0,
      createdAt: now,
      updatedAt: now,
    }

    runLocalDbBatch((db) => {
      if (!Array.isArray(db.boardTemplate)) db.boardTemplate = []
      db.boardTemplate.push(template)
      return { result: true, dirty: true }
    })

    return NextResponse.json({ data: template }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/whiteboards/templates]", err)
    return NextResponse.json({ error: "Şablon kaydedilemedi." }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireWhiteboardAuth("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const id = String(body.id || "")
    if (!id) return NextResponse.json({ error: "Şablon ID gerekli." }, { status: 400 })

    const updated = runLocalDbBatch<BoardTemplate | "SYSTEM" | "FORBIDDEN" | null>((db) => {
      const idx = (db.boardTemplate || []).findIndex((t: BoardTemplate) => t.id === id)
      if (idx < 0) return { result: null, dirty: false }
      const existing = db.boardTemplate![idx] as BoardTemplate
      if (existing.isSystem) return { result: "SYSTEM", dirty: false }
      if (existing.ownerId !== auth.ctx.userId && !auth.ctx.isSuperAdmin) return { result: "FORBIDDEN", dirty: false }

      const next: BoardTemplate = {
        ...existing,
        name: body.name !== undefined ? String(body.name).trim() : existing.name,
        description: body.description !== undefined ? String(body.description) : existing.description,
        category: body.category ?? existing.category,
        scope: body.scope === "team" || body.scope === "personal" ? body.scope : existing.scope,
        tags: Array.isArray(body.tags) ? body.tags : existing.tags,
        updatedAt: new Date().toISOString(),
      }
      db.boardTemplate![idx] = next
      return { result: next, dirty: true }
    })

    if (!updated) return NextResponse.json({ error: "Şablon bulunamadı." }, { status: 404 })
    if (updated === "SYSTEM") return NextResponse.json({ error: "Sistem şablonları değiştirilemez." }, { status: 403 })
    if (updated === "FORBIDDEN") return NextResponse.json({ error: "Bu şablonu düzenleme yetkiniz yok." }, { status: 403 })

    return NextResponse.json({ data: updated })
  } catch (err) {
    console.error("[PATCH /api/whiteboards/templates]", err)
    return NextResponse.json({ error: "Şablon güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireWhiteboardAuth("delete")
  if (auth instanceof NextResponse) return auth

  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "Şablon ID gerekli." }, { status: 400 })

  const outcome = runLocalDbBatch((db) => {
    const idx = (db.boardTemplate || []).findIndex((t: BoardTemplate) => t.id === id)
    if (idx < 0) return { result: "NOT_FOUND", dirty: false }
    const existing = db.boardTemplate![idx] as BoardTemplate
    if (existing.isSystem) return { result: "SYSTEM", dirty: false }
    if (existing.ownerId !== auth.ctx.userId && !auth.ctx.isSuperAdmin) return { result: "FORBIDDEN", dirty: false }
    db.boardTemplate!.splice(idx, 1)
    return { result: "OK", dirty: true }
  })

  if (outcome === "NOT_FOUND") return NextResponse.json({ error: "Şablon bulunamadı." }, { status: 404 })
  if (outcome === "SYSTEM") return NextResponse.json({ error: "Sistem şablonları silinemez." }, { status: 403 })
  if (outcome === "FORBIDDEN") return NextResponse.json({ error: "Bu şablonu silme yetkiniz yok." }, { status: 403 })

  return NextResponse.json({ success: true })
}
