import { NextRequest, NextResponse } from "next/server"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import {
  compareBoardVersions,
  createBoardVersionSnapshot,
  restoreBoardVersionSafely,
} from "@/lib/whiteboard/persistence"
import type { Board } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(
  req: NextRequest,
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
        permissions: (db.boardPermission || []).filter((p: any) => p.boardId === id),
        versions: (db.boardVersion || [])
          .filter((v: any) => v.boardId === id)
          .sort((a: any, b: any) => b.versionNumber - a.versionNumber),
      },
      dirty: false,
    }
  })

  if (!data) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  const eff = await resolveBoardPermissions(auth.ctx, data.board, data.permissions)
  if (!eff.canView) return NextResponse.json({ error: "Erişim reddedildi." }, { status: 403 })

  const { searchParams } = new URL(req.url)
  const fromId = searchParams.get("from")
  const toId = searchParams.get("to")
  const versionId = searchParams.get("versionId")

  if (fromId && toId) {
    try {
      const diff = compareBoardVersions(id, fromId, toId)
      return NextResponse.json({ diff })
    } catch (err: any) {
      return NextResponse.json({ error: err?.message || "Karşılaştırma hatası." }, { status: 400 })
    }
  }

  if (versionId) {
    const found = data.versions.find((v: any) => v.id === versionId)
    if (!found) return NextResponse.json({ error: "Versiyon bulunamadı." }, { status: 404 })
    return NextResponse.json({ data: found })
  }

  return NextResponse.json({
    data: data.versions.map(({ snapshot: _s, ...meta }: any) => meta),
  })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("update")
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
  if (!eff.canEdit) {
    return NextResponse.json({ error: "Versiyon işlemi için düzenleme yetkisi gereklidir." }, { status: 403 })
  }

  try {
    const body = await req.json()
    if (body.action === "restore") {
      if (!body.versionId) {
        return NextResponse.json({ error: "Geri yüklenecek versionId gereklidir." }, { status: 400 })
      }
      const res = restoreBoardVersionSafely(auth.ctx, id, String(body.versionId))
      return NextResponse.json({
        success: true,
        backupVersion: { id: res.backupVersion.id, name: res.backupVersion.name, versionNumber: res.backupVersion.versionNumber },
        restoredVersion: { id: res.restoredVersion.id, name: res.restoredVersion.name, versionNumber: res.restoredVersion.versionNumber },
        revision: res.revision,
      })
    }

    const version = createBoardVersionSnapshot(auth.ctx, id, {
      name: String(body.name || "").trim() || "Adlandırılmış Sürüm",
      description: body.description,
      isAutoSnapshot: Boolean(body.isAutoSnapshot),
    })

    const { snapshot: _s, ...meta } = version
    return NextResponse.json({ data: meta }, { status: 201 })
  } catch (err: any) {
    console.error("[POST /api/whiteboards/[id]/versions]", err)
    return NextResponse.json({ error: err?.message || "Versiyon kaydedilemedi." }, { status: 500 })
  }
}
