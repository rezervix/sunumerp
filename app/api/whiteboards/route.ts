import { NextRequest, NextResponse } from "next/server"
import { requireWhiteboardAuth } from "@/lib/whiteboard/permissions"
import { createBoard, listAccessibleBoards } from "@/lib/whiteboard/persistence"
import type { BoardCategory, BoardVisibility } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(req: NextRequest) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth

  const { searchParams } = new URL(req.url)
  const tab = (searchParams.get("tab") || "all") as any
  const category = (searchParams.get("category") || "all") as BoardCategory | "all"
  const search = searchParams.get("search") || ""
  const projectId = searchParams.get("projectId") || undefined
  const customerId = searchParams.get("customerId") || undefined

  try {
    const boards = await listAccessibleBoards(auth.ctx, {
      tab,
      category,
      search,
      projectId,
      customerId,
    })
    return NextResponse.json({ data: boards, total: boards.length })
  } catch (err) {
    console.error("[GET /api/whiteboards]", err)
    return NextResponse.json({ error: "Panolar yüklenemedi." }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireWhiteboardAuth("create")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const title = String(body.title || "").trim()
    if (!title) {
      return NextResponse.json({ error: "Pano adı zorunludur." }, { status: 400 })
    }

    const board = await createBoard(auth.ctx, {
      title,
      description: body.description,
      category: body.category as BoardCategory | undefined,
      visibility: body.visibility as BoardVisibility | undefined,
      department: body.department,
      branchId: body.branchId,
      projectId: body.projectId,
      customerId: body.customerId,
      templateId: body.templateId,
    })

    return NextResponse.json({ data: board }, { status: 201 })
  } catch (err) {
    console.error("[POST /api/whiteboards]", err)
    return NextResponse.json({ error: "Pano oluşturulamadı." }, { status: 500 })
  }
}
