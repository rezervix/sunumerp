import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requireWhiteboardAuth } from "@/lib/whiteboard/permissions"
import {
  getBoardPresenceList,
  removeBoardPresence,
  upsertBoardPresence,
} from "@/lib/whiteboard/collaboration"

export const dynamic = "force-dynamic"

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  return NextResponse.json({ data: getBoardPresenceList(id) })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  try {
    const body = await req.json()
    const user = await prisma.user.findUnique({ where: { id: auth.ctx.userId } }).catch(() => null)
    const list = upsertBoardPresence({
      boardId: id,
      userId: auth.ctx.userId,
      fullName: auth.ctx.fullName,
      avatarUrl: (user as any)?.avatarUrl ?? null,
      cursorX: Number(body.cursorX ?? 0),
      cursorY: Number(body.cursorY ?? 0),
      selectedObjectIds: Array.isArray(body.selectedObjectIds) ? body.selectedObjectIds : [],
      activeTool: body.activeTool ?? "select",
    })
    return NextResponse.json({ data: list })
  } catch {
    return NextResponse.json({ data: getBoardPresenceList(id) })
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params
  removeBoardPresence(id, auth.ctx.userId)
  return NextResponse.json({ success: true })
}
