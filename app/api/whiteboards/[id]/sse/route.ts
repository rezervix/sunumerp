import { NextRequest } from "next/server"
import { v4 as uuidv4 } from "uuid"
import { runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions } from "@/lib/whiteboard/permissions"
import {
  getBoardPresenceList,
  registerBoardSseSubscriber,
  removeBoardPresence,
  unregisterBoardSseSubscriber,
} from "@/lib/whiteboard/collaboration"
import type { Board } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof Response) return auth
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

  if (!check) return new Response("Not Found", { status: 404 })
  const eff = await resolveBoardPermissions(auth.ctx, check.board, check.permissions)
  if (!eff.canView) return new Response("Forbidden", { status: 403 })

  const connectionId = uuidv4()

  const stream = new ReadableStream({
    start(controller) {
      registerBoardSseSubscriber({
        connectionId,
        userId: auth.ctx.userId,
        boardId: id,
        controller,
      })

      const initPayload = JSON.stringify({
        connectionId,
        boardId: id,
        userId: auth.ctx.userId,
        presence: getBoardPresenceList(id),
      })
      controller.enqueue(
        new TextEncoder().encode(`event: connected\ndata: ${initPayload}\n\n`)
      )

      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(new TextEncoder().encode(`: heartbeat\n\n`))
        } catch {
          clearInterval(heartbeat)
          unregisterBoardSseSubscriber(connectionId)
        }
      }, 20_000)

      req.signal.addEventListener("abort", () => {
        clearInterval(heartbeat)
        unregisterBoardSseSubscriber(connectionId)
        removeBoardPresence(id, auth.ctx.userId)
      })
    },
  })

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  })
}
