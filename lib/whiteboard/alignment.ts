/**
 * Smart Alignment & Auto-Layout Engine
 * Snap-to-grid, Snap-to-object kılavuzları (kenar, merkez, eşit aralık),
 * toplu hizalama, yatay/dikey dağıtma, çakışma önleme ve otomatik düzenleme.
 */

import type { AlignmentGuide, BoardObject } from "./types"

const SNAP_THRESHOLD = 7

export function snapValueToGrid(value: number, gridSize: number): number {
  if (gridSize <= 1) return value
  return Math.round(value / gridSize) * gridSize
}

export interface SnapResult {
  x: number
  y: number
  guides: AlignmentGuide[]
}

/**
 * Taşınan nesne kutusunu ızgaraya ve diğer görünür nesnelerin kenar/merkezlerine hizalar.
 */
export function computeSmartSnap(params: {
  movingBox: { x: number; y: number; width: number; height: number }
  otherObjects: BoardObject[]
  snapToGrid: boolean
  snapToObject: boolean
  gridSize: number
}): SnapResult {
  let { x, y } = params.movingBox
  const { width, height } = params.movingBox
  const guides: AlignmentGuide[] = []

  if (params.snapToGrid && params.gridSize > 1) {
    x = snapValueToGrid(x, params.gridSize)
    y = snapValueToGrid(y, params.gridSize)
  }

  if (!params.snapToObject || params.otherObjects.length === 0) {
    return { x, y, guides }
  }

  let bestDx = Infinity
  let bestDy = Infinity
  let vGuide: AlignmentGuide | null = null
  let hGuide: AlignmentGuide | null = null

  const mLeft = x
  const mCenterX = x + width / 2
  const mRight = x + width
  const mTop = y
  const mCenterY = y + height / 2
  const mBottom = y + height

  for (const other of params.otherObjects) {
    if (other.hidden) continue
    const oLeft = other.x
    const oCenterX = other.x + other.width / 2
    const oRight = other.x + other.width
    const oTop = other.y
    const oCenterY = other.y + other.height / 2
    const oBottom = other.y + other.height

    const vCandidates: Array<{ delta: number; pos: number; kind: "edge" | "center" }> = [
      { delta: oLeft - mLeft, pos: oLeft, kind: "edge" },
      { delta: oRight - mRight, pos: oRight, kind: "edge" },
      { delta: oLeft - mRight, pos: oLeft, kind: "edge" },
      { delta: oRight - mLeft, pos: oRight, kind: "edge" },
      { delta: oCenterX - mCenterX, pos: oCenterX, kind: "center" },
    ]

    for (const c of vCandidates) {
      if (Math.abs(c.delta) <= SNAP_THRESHOLD && Math.abs(c.delta) < Math.abs(bestDx)) {
        bestDx = c.delta
        vGuide = {
          orientation: "vertical",
          position: c.pos,
          start: Math.min(mTop, oTop) - 24,
          end: Math.max(mBottom, oBottom) + 24,
          kind: c.kind,
        }
      }
    }

    const hCandidates: Array<{ delta: number; pos: number; kind: "edge" | "center" }> = [
      { delta: oTop - mTop, pos: oTop, kind: "edge" },
      { delta: oBottom - mBottom, pos: oBottom, kind: "edge" },
      { delta: oTop - mBottom, pos: oTop, kind: "edge" },
      { delta: oBottom - mTop, pos: oBottom, kind: "edge" },
      { delta: oCenterY - mCenterY, pos: oCenterY, kind: "center" },
    ]

    for (const c of hCandidates) {
      if (Math.abs(c.delta) <= SNAP_THRESHOLD && Math.abs(c.delta) < Math.abs(bestDy)) {
        bestDy = c.delta
        hGuide = {
          orientation: "horizontal",
          position: c.pos,
          start: Math.min(mLeft, oLeft) - 24,
          end: Math.max(mRight, oRight) + 24,
          kind: c.kind,
        }
      }
    }
  }

  if (Math.abs(bestDx) <= SNAP_THRESHOLD) {
    x += bestDx
    if (vGuide) guides.push(vGuide)
  }
  if (Math.abs(bestDy) <= SNAP_THRESHOLD) {
    y += bestDy
    if (hGuide) guides.push(hGuide)
  }

  // Eşit aralık (spacing) kılavuzu tespiti — yatay komşular
  const sameRow = params.otherObjects
    .filter((o) => !o.hidden && Math.abs(o.y + o.height / 2 - (y + height / 2)) < Math.max(o.height, height))
    .sort((a, b) => a.x - b.x)
  if (sameRow.length >= 2) {
    const gap = Math.round(sameRow[1].x - (sameRow[0].x + sameRow[0].width))
    if (gap > 8 && gap < 300) {
      const last = sameRow[sameRow.length - 1]
      const expectedX = last.x + last.width + gap
      if (Math.abs(x - expectedX) <= SNAP_THRESHOLD) {
        x = expectedX
        guides.push({
          orientation: "horizontal",
          position: y + height / 2,
          start: last.x + last.width,
          end: x,
          kind: "spacing",
          label: `${gap}px`,
        })
      }
    }
  }

  return { x: Math.round(x), y: Math.round(y), guides }
}

export type AlignMode = "left" | "center" | "right" | "top" | "middle" | "bottom"

export function alignObjects(objects: BoardObject[], selectedIds: string[], mode: AlignMode): BoardObject[] {
  const set = new Set(selectedIds)
  const items = objects.filter((o) => set.has(o.id) && !o.locked)
  if (items.length < 2) return objects

  const minX = Math.min(...items.map((o) => o.x))
  const maxX = Math.max(...items.map((o) => o.x + o.width))
  const midX = (minX + maxX) / 2
  const minY = Math.min(...items.map((o) => o.y))
  const maxY = Math.max(...items.map((o) => o.y + o.height))
  const midY = (minY + maxY) / 2

  const now = new Date().toISOString()
  return objects.map((o) => {
    if (!set.has(o.id) || o.locked) return o
    let nextX = o.x
    let nextY = o.y
    if (mode === "left") nextX = minX
    else if (mode === "center") nextX = Math.round(midX - o.width / 2)
    else if (mode === "right") nextX = Math.round(maxX - o.width)
    else if (mode === "top") nextY = minY
    else if (mode === "middle") nextY = Math.round(midY - o.height / 2)
    else if (mode === "bottom") nextY = Math.round(maxY - o.height)
    return { ...o, x: nextX, y: nextY, version: o.version + 1, updatedAt: now }
  })
}

export function distributeObjects(
  objects: BoardObject[],
  selectedIds: string[],
  axis: "horizontal" | "vertical"
): BoardObject[] {
  const set = new Set(selectedIds)
  const items = objects.filter((o) => set.has(o.id) && !o.locked)
  if (items.length < 3) return objects

  const sorted = [...items].sort((a, b) => (axis === "horizontal" ? a.x - b.x : a.y - b.y))
  const first = sorted[0]
  const last = sorted[sorted.length - 1]

  const posMap = new Map<string, { x: number; y: number }>()
  if (axis === "horizontal") {
    const totalWidths = sorted.reduce((acc, o) => acc + o.width, 0)
    const span = last.x + last.width - first.x
    const gap = Math.max(16, (span - totalWidths) / (sorted.length - 1))
    let cursor = first.x
    for (const o of sorted) {
      posMap.set(o.id, { x: Math.round(cursor), y: o.y })
      cursor += o.width + gap
    }
  } else {
    const totalHeights = sorted.reduce((acc, o) => acc + o.height, 0)
    const span = last.y + last.height - first.y
    const gap = Math.max(16, (span - totalHeights) / (sorted.length - 1))
    let cursor = first.y
    for (const o of sorted) {
      posMap.set(o.id, { x: o.x, y: Math.round(cursor) })
      cursor += o.height + gap
    }
  }

  const now = new Date().toISOString()
  return objects.map((o) => {
    const next = posMap.get(o.id)
    if (!next) return o
    return { ...o, x: next.x, y: next.y, version: o.version + 1, updatedAt: now }
  })
}

/**
 * Seçili nesneleri çakışmasız düzenli bir ızgaraya otomatik yerleştirir (Tidy / Auto Arrange).
 */
export function autoArrangeObjects(
  objects: BoardObject[],
  selectedIds: string[],
  gap = 28
): BoardObject[] {
  const set = new Set(selectedIds)
  const items = objects.filter((o) => set.has(o.id) && !o.locked)
  if (items.length < 2) return objects

  const startX = Math.min(...items.map((o) => o.x))
  const startY = Math.min(...items.map((o) => o.y))
  const cols = Math.ceil(Math.sqrt(items.length))
  const sorted = [...items].sort((a, b) => a.y - b.y || a.x - b.x)

  const posMap = new Map<string, { x: number; y: number }>()
  let cursorX = startX
  let cursorY = startY
  let rowMaxH = 0

  sorted.forEach((item, idx) => {
    const col = idx % cols
    if (col === 0 && idx > 0) {
      cursorX = startX
      cursorY += rowMaxH + gap
      rowMaxH = 0
    }
    posMap.set(item.id, { x: Math.round(cursorX), y: Math.round(cursorY) })
    cursorX += item.width + gap
    rowMaxH = Math.max(rowMaxH, item.height)
  })

  const now = new Date().toISOString()
  return objects.map((o) => {
    const next = posMap.get(o.id)
    if (!next) return o
    return { ...o, x: next.x, y: next.y, version: o.version + 1, updatedAt: now }
  })
}
