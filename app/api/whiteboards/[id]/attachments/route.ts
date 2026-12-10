import { NextRequest, NextResponse } from "next/server"
import { mkdir, writeFile } from "fs/promises"
import path from "path"
import { v4 as uuidv4 } from "uuid"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import type { Board, BoardAttachment } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

const MAX_BYTES = 20 * 1024 * 1024
const ALLOWED_EXT = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg",
  "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
  "txt", "csv", "json", "zip",
])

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
    return NextResponse.json({ error: "Bu panoya dosya yükleme yetkiniz yok." }, { status: 403 })
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file") as File | null
    const objectId = formData.get("objectId") ? String(formData.get("objectId")) : null
    const description = formData.get("description") ? String(formData.get("description")) : ""

    if (!file) {
      return NextResponse.json({ error: "Yüklenecek dosya seçilmedi." }, { status: 400 })
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Maksimum dosya boyutu 20MB'dır." }, { status: 400 })
    }

    const ext = (file.name.split(".").pop() || "").toLowerCase()
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json(
        { error: `Desteklenmeyen dosya uzantısı (.${ext}).` },
        { status: 400 }
      )
    }

    const safeFileName = `wb-${uuidv4()}.${ext}`
    const uploadDir = path.join(process.cwd(), "public", "uploads", "whiteboard")
    await mkdir(uploadDir, { recursive: true })
    const buffer = Buffer.from(await file.arrayBuffer())
    await writeFile(path.join(uploadDir, safeFileName), buffer)

    const storageUrl = `/api/whiteboards/files/${safeFileName}`
    const now = new Date().toISOString()

    const attachment: BoardAttachment = {
      id: `wb-att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      boardId: id,
      objectId,
      fileName: safeFileName,
      originalName: file.name,
      mimeType: file.type || "application/octet-stream",
      sizeBytes: file.size,
      storageUrl,
      libraryFileId: null,
      description,
      uploadedById: auth.ctx.userId,
      createdAt: now,
    }

    runLocalDbBatch((db) => {
      if (!Array.isArray(db.boardAttachment)) db.boardAttachment = []
      db.boardAttachment.push(attachment)
      return { result: true, dirty: true }
    })

    return NextResponse.json({ data: attachment }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/whiteboards/[id]/attachments]", err)
    return NextResponse.json({ error: "Dosya yüklenemedi." }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("update")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const { searchParams } = new URL(req.url)
  const attachmentId = searchParams.get("attachmentId")
  if (!attachmentId) return NextResponse.json({ error: "attachmentId gerekli." }, { status: 400 })

  runLocalDbBatch((db) => {
    db.boardAttachment = (db.boardAttachment || []).filter(
      (a: any) => !(a.boardId === id && a.id === attachmentId)
    )
    return { result: true, dirty: true }
  })

  return NextResponse.json({ success: true })
}
