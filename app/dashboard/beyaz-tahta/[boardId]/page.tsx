"use client"

import React from "react"
import { useParams } from "next/navigation"
import { WhiteboardEditor } from "@/components/whiteboard/WhiteboardEditor"

export default function WhiteboardCanvasPage() {
  const params = useParams<{ boardId: string }>()
  const boardId = String(params?.boardId || "")

  if (!boardId) return null

  return (
    <div className="w-full h-[calc(100vh-4rem)] overflow-hidden">
      <WhiteboardEditor boardId={boardId} />
    </div>
  )
}
