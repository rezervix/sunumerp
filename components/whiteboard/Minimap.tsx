"use client"

import React, { useMemo, useRef } from "react"
import { Map as MapIcon, X, CornerDownLeft, CornerDownRight, CornerUpRight } from "lucide-react"
import { computeContentBounds } from "@/lib/whiteboard/viewport"
import type { BoardFrame, BoardObject, ViewportState } from "@/lib/whiteboard/types"

interface MinimapProps {
  objects: BoardObject[]
  frames: BoardFrame[]
  viewport: ViewportState
  containerSize: { width: number; height: number }
  corner: "bottom-right" | "bottom-left" | "top-right"
  onChangeCorner: (corner: "bottom-right" | "bottom-left" | "top-right") => void
  onNavigate: (nextViewport: ViewportState) => void
  onClose: () => void
}

const MAP_W = 212
const MAP_H = 136

export function Minimap({
  objects,
  frames,
  viewport,
  containerSize,
  corner,
  onChangeCorner,
  onNavigate,
  onClose,
}: MinimapProps) {
  const draggingRef = useRef(false)
  const svgRef = useRef<SVGSVGElement>(null)

  const worldBounds = useMemo(() => {
    const content = computeContentBounds(objects, frames)
    const viewMinX = -viewport.x / viewport.zoom
    const viewMinY = -viewport.y / viewport.zoom
    const viewMaxX = (containerSize.width - viewport.x) / viewport.zoom
    const viewMaxY = (containerSize.height - viewport.y) / viewport.zoom

    const minX = Math.min(content ? content.minX - 180 : -200, viewMinX - 100)
    const minY = Math.min(content ? content.minY - 180 : -200, viewMinY - 100)
    const maxX = Math.max(content ? content.maxX + 180 : 1400, viewMaxX + 100)
    const maxY = Math.max(content ? content.maxY + 180 : 900, viewMaxY + 100)
    return {
      minX,
      minY,
      width: Math.max(400, maxX - minX),
      height: Math.max(300, maxY - minY),
      viewMinX,
      viewMinY,
      viewW: viewMaxX - viewMinX,
      viewH: viewMaxY - viewMinY,
    }
  }, [objects, frames, viewport, containerSize])

  const scale = Math.min(MAP_W / worldBounds.width, MAP_H / worldBounds.height)

  const jumpToClientPoint = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect) return
    const mx = clientX - rect.left
    const my = clientY - rect.top
    const targetWorldX = worldBounds.minX + mx / scale
    const targetWorldY = worldBounds.minY + my / scale
    onNavigate({
      zoom: viewport.zoom,
      x: containerSize.width / 2 - targetWorldX * viewport.zoom,
      y: containerSize.height / 2 - targetWorldY * viewport.zoom,
    })
  }

  const cornerClass =
    corner === "bottom-left"
      ? "left-16 bottom-14"
      : corner === "top-right"
      ? "right-4 top-16"
      : "right-4 bottom-14"

  return (
    <div
      className={`absolute ${cornerClass} z-30 w-[228px] bg-white/95 backdrop-blur-xl border border-[var(--line)] rounded-2xl shadow-lg overflow-hidden select-none`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="px-2.5 py-1.5 bg-[var(--muted-bg)] border-b border-[var(--line)] flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--navy)]">
          <MapIcon className="w-3.5 h-3.5 text-[var(--brand)]" />
          Mini Harita
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            title="Sol Alta Taşı"
            onClick={() => onChangeCorner("bottom-left")}
            className={`p-1 rounded hover:bg-white cursor-pointer ${
              corner === "bottom-left" ? "text-[var(--brand)]" : "text-[var(--text-muted)]"
            }`}
          >
            <CornerDownLeft className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Sağ Alta Taşı"
            onClick={() => onChangeCorner("bottom-right")}
            className={`p-1 rounded hover:bg-white cursor-pointer ${
              corner === "bottom-right" ? "text-[var(--brand)]" : "text-[var(--text-muted)]"
            }`}
          >
            <CornerDownRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Sağ Üste Taşı"
            onClick={() => onChangeCorner("top-right")}
            className={`p-1 rounded hover:bg-white cursor-pointer ${
              corner === "top-right" ? "text-[var(--brand)]" : "text-[var(--text-muted)]"
            }`}
          >
            <CornerUpRight className="w-3 h-3" />
          </button>
          <button
            type="button"
            title="Mini haritayı kapat"
            onClick={onClose}
            className="p-1 rounded hover:bg-white text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="p-2 bg-[var(--page)]">
        <svg
          ref={svgRef}
          width={MAP_W}
          height={MAP_H}
          className="rounded-lg border border-[var(--line)] bg-white cursor-crosshair block"
          onMouseDown={(e) => {
            draggingRef.current = true
            jumpToClientPoint(e.clientX, e.clientY)
          }}
          onMouseMove={(e) => {
            if (draggingRef.current) jumpToClientPoint(e.clientX, e.clientY)
          }}
          onMouseUp={() => {
            draggingRef.current = false
          }}
          onMouseLeave={() => {
            draggingRef.current = false
          }}
        >
          {/* Frames */}
          {frames
            .filter((f) => !f.hidden)
            .map((f) => (
              <rect
                key={f.id}
                x={(f.x - worldBounds.minX) * scale}
                y={(f.y - worldBounds.minY) * scale}
                width={Math.max(4, f.width * scale)}
                height={Math.max(4, f.height * scale)}
                fill="#EEF5FF"
                stroke="#BBD7FD"
                strokeWidth={1}
                rx={2}
              />
            ))}

          {/* Objects */}
          {objects
            .filter((o) => !o.hidden)
            .map((o) => (
              <rect
                key={o.id}
                x={(o.x - worldBounds.minX) * scale}
                y={(o.y - worldBounds.minY) * scale}
                width={Math.max(3, o.width * scale)}
                height={Math.max(3, o.height * scale)}
                fill={
                  o.type === "erp_card"
                    ? "#1267E6"
                    : o.type === "mindmap_node"
                    ? "#07254A"
                    : o.style.backgroundColor === "#FFFFFF"
                    ? "#CBD5E1"
                    : o.style.backgroundColor || "#94A3B8"
                }
                rx={1.5}
              />
            ))}

          {/* Current Viewport Box */}
          <rect
            x={(worldBounds.viewMinX - worldBounds.minX) * scale}
            y={(worldBounds.viewMinY - worldBounds.minY) * scale}
            width={Math.max(10, worldBounds.viewW * scale)}
            height={Math.max(8, worldBounds.viewH * scale)}
            fill="rgba(18, 103, 230, 0.14)"
            stroke="#1267E6"
            strokeWidth={1.5}
            rx={2}
          />
        </svg>
      </div>
    </div>
  )
}
