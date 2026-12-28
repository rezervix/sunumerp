/**
 * Connection Manager
 * Otomatik & manuel bağlantı noktaları, düz / dirsek (elbow) / eğri (curved) yollar,
 * döngüsel (self-loop) bağlantılar ve etiket orta noktası hesaplaması.
 */

import type { BoardConnection, BoardObject, ConnectorAnchorSide } from "./types"

export interface Point2D {
  x: number
  y: number
}

export interface ComputedConnectorGeometry {
  path: string
  start: Point2D
  end: Point2D
  labelPos: Point2D
  startAngle: number
  endAngle: number
}

export function getAnchorPoint(
  obj: BoardObject,
  side: ConnectorAnchorSide,
  customOffset?: { x: number; y: number } | null
): Point2D {
  const cx = obj.x + obj.width / 2
  const cy = obj.y + obj.height / 2
  switch (side) {
    case "top":
      return { x: cx, y: obj.y }
    case "right":
      return { x: obj.x + obj.width, y: cy }
    case "bottom":
      return { x: cx, y: obj.y + obj.height }
    case "left":
      return { x: obj.x, y: cy }
    case "custom":
      if (customOffset) {
        return {
          x: obj.x + obj.width * Math.max(0, Math.min(1, customOffset.x)),
          y: obj.y + obj.height * Math.max(0, Math.min(1, customOffset.y)),
        }
      }
      return { x: cx, y: cy }
    default:
      return { x: cx, y: cy }
  }
}

export function resolveAutoAnchors(
  src: BoardObject,
  tgt: BoardObject
): { srcSide: ConnectorAnchorSide; tgtSide: ConnectorAnchorSide } {
  const sCx = src.x + src.width / 2
  const sCy = src.y + src.height / 2
  const tCx = tgt.x + tgt.width / 2
  const tCy = tgt.y + tgt.height / 2
  const dx = tCx - sCx
  const dy = tCy - sCy

  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0
      ? { srcSide: "right", tgtSide: "left" }
      : { srcSide: "left", tgtSide: "right" }
  }
  return dy >= 0
    ? { srcSide: "bottom", tgtSide: "top" }
    : { srcSide: "top", tgtSide: "bottom" }
}

function sideNormal(side: ConnectorAnchorSide): Point2D {
  switch (side) {
    case "top":
      return { x: 0, y: -1 }
    case "right":
      return { x: 1, y: 0 }
    case "bottom":
      return { x: 0, y: 1 }
    case "left":
      return { x: -1, y: 0 }
    default:
      return { x: 1, y: 0 }
  }
}

export function computeConnectionGeometry(
  conn: BoardConnection,
  src: BoardObject,
  tgt: BoardObject
): ComputedConnectorGeometry {
  // Döngüsel bağlantı (kendi kendine bağlanan nesne)
  if (src.id === tgt.id) {
    const start = { x: src.x + src.width, y: src.y + src.height * 0.35 }
    const end = { x: src.x + src.width * 0.65, y: src.y }
    const c1 = { x: src.x + src.width + 64, y: src.y + src.height * 0.35 }
    const c2 = { x: src.x + src.width * 0.65, y: src.y - 64 }
    const path = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`
    return {
      path,
      start,
      end,
      labelPos: { x: src.x + src.width + 28, y: src.y - 24 },
      startAngle: 0,
      endAngle: Math.PI / 2,
    }
  }

  const auto = resolveAutoAnchors(src, tgt)
  const srcSide = conn.sourceAnchor === "auto" ? auto.srcSide : conn.sourceAnchor
  const tgtSide = conn.targetAnchor === "auto" ? auto.tgtSide : conn.targetAnchor

  const start = getAnchorPoint(src, srcSide, conn.sourceAnchorOffset)
  const end = getAnchorPoint(tgt, tgtSide, conn.targetAnchorOffset)

  if (conn.lineType === "straight") {
    const angle = Math.atan2(end.y - start.y, end.x - start.x)
    return {
      path: `M ${start.x} ${start.y} L ${end.x} ${end.y}`,
      start,
      end,
      labelPos: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
      startAngle: angle + Math.PI,
      endAngle: angle,
    }
  }

  if (conn.lineType === "elbow") {
    const midX = (start.x + end.x) / 2
    const midY = (start.y + end.y) / 2
    const isHorizontalExit = srcSide === "left" || srcSide === "right"
    const isHorizontalEnter = tgtSide === "left" || tgtSide === "right"

    let pts: Point2D[]
    if (isHorizontalExit && isHorizontalEnter) {
      pts = [start, { x: midX, y: start.y }, { x: midX, y: end.y }, end]
    } else if (!isHorizontalExit && !isHorizontalEnter) {
      pts = [start, { x: start.x, y: midY }, { x: end.x, y: midY }, end]
    } else if (isHorizontalExit && !isHorizontalEnter) {
      pts = [start, { x: end.x, y: start.y }, end]
    } else {
      pts = [start, { x: start.x, y: end.y }, end]
    }

    const path = pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")
    const midIdx = Math.floor(pts.length / 2)
    const pA = pts[Math.max(0, midIdx - 1)]
    const pB = pts[Math.min(pts.length - 1, midIdx)]
    const lastSegA = pts[pts.length - 2]
    const firstSegB = pts[1]
    return {
      path,
      start,
      end,
      labelPos: { x: (pA.x + pB.x) / 2, y: (pA.y + pB.y) / 2 },
      startAngle: Math.atan2(start.y - firstSegB.y, start.x - firstSegB.x),
      endAngle: Math.atan2(end.y - lastSegA.y, end.x - lastSegA.x),
    }
  }

  // Curved (Cubic Bezier — Mind Map ve akıcı ilişkiler için ideal)
  const dist = Math.hypot(end.x - start.x, end.y - start.y)
  const curvature = Math.max(48, Math.min(180, dist * 0.42))
  const n1 = sideNormal(srcSide)
  const n2 = sideNormal(tgtSide)
  const c1 = { x: start.x + n1.x * curvature, y: start.y + n1.y * curvature }
  const c2 = { x: end.x + n2.x * curvature, y: end.y + n2.y * curvature }
  const path = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`

  // Cubic Bezier midpoint at t = 0.5
  const t = 0.5
  const labelPos = {
    x: 0.125 * start.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * end.x,
    y: 0.125 * start.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * end.y,
  }
  const endAngle = Math.atan2(end.y - c2.y, end.x - c2.x)
  const startAngle = Math.atan2(start.y - c1.y, start.x - c1.x)

  void t
  return { path, start, end, labelPos, startAngle, endAngle }
}

export function getStrokeDashArray(style: BoardConnection["strokeStyle"]): string | undefined {
  if (style === "dashed") return "8 5"
  if (style === "dotted") return "2 5"
  return undefined
}
