/**
 * Selection & Object Manager
 * Tekli/çoklu seçim, marquee kesişimi, gruplama/gruptan çıkarma, daraltma, kopyala/yapıştır ve Z-index.
 */

import type { BoardConnection, BoardObject } from "./types"

export interface RectBox {
  x: number
  y: number
  width: number
  height: number
}

export function normalizeRect(x1: number, y1: number, x2: number, y2: number): RectBox {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  }
}

export function rectsIntersect(a: RectBox, b: RectBox): boolean {
  return !(
    a.x + a.width < b.x ||
    a.x > b.x + b.width ||
    a.y + a.height < b.y ||
    a.y > b.y + b.height
  )
}

export function isRectInside(inner: RectBox, outer: RectBox): boolean {
  const cx = inner.x + inner.width / 2
  const cy = inner.y + inner.height / 2
  return cx >= outer.x && cx <= outer.x + outer.width && cy >= outer.y && cy <= outer.y + outer.height
}

/**
 * Marquee seçim kutusuna giren ve görünür/kilitsiz olan nesneleri (+ grup üyelerini) döndürür.
 */
export function selectByMarquee(
  objects: BoardObject[],
  marquee: RectBox,
  visibleLayerIds: Set<string>,
  lockedLayerIds: Set<string>
): string[] {
  const direct = objects.filter(
    (o) =>
      !o.hidden &&
      visibleLayerIds.has(o.layerId) &&
      !lockedLayerIds.has(o.layerId) &&
      rectsIntersect(o, marquee)
  )
  return expandSelectionWithGroups(
    direct.map((o) => o.id),
    objects
  )
}

export function expandSelectionWithGroups(selectedIds: string[], objects: BoardObject[]): string[] {
  const idSet = new Set(selectedIds)
  const groupIds = new Set<string>()
  for (const o of objects) {
    if (idSet.has(o.id) && o.groupId) {
      groupIds.add(o.groupId)
    }
  }
  if (groupIds.size === 0) return Array.from(idSet)
  for (const o of objects) {
    if (o.groupId && groupIds.has(o.groupId) && !o.hidden) {
      idSet.add(o.id)
    }
  }
  return Array.from(idSet)
}

export function computeSelectionBounds(objects: BoardObject[], selectedIds: string[]): RectBox | null {
  const set = new Set(selectedIds)
  const items = objects.filter((o) => set.has(o.id))
  if (items.length === 0) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const o of items) {
    minX = Math.min(minX, o.x)
    minY = Math.min(minY, o.y)
    maxX = Math.max(maxX, o.x + o.width)
    maxY = Math.max(maxY, o.y + o.height)
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/**
 * Nesneleri (ve aralarındaki dahili bağlantıları) yeni benzersiz ID'lerle çoğaltır.
 */
export function cloneObjectsWithConnections(params: {
  sourceObjects: BoardObject[]
  allConnections: BoardConnection[]
  boardId: string
  userId: string
  offsetX?: number
  offsetY?: number
  maxZ?: number
}): { objects: BoardObject[]; connections: BoardConnection[] } {
  const now = new Date().toISOString()
  const dx = params.offsetX ?? 32
  const dy = params.offsetY ?? 32
  const baseZ = params.maxZ ?? 10
  const uid = () => `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

  const idMap = new Map<string, string>()
  const groupMap = new Map<string, string>()

  for (const o of params.sourceObjects) {
    idMap.set(o.id, uid())
    if (o.groupId && !groupMap.has(o.groupId)) {
      groupMap.set(o.groupId, `grp-${uid()}`)
    }
  }

  const objects: BoardObject[] = params.sourceObjects.map((o, idx) => {
    const newId = idMap.get(o.id)!
    const clonedContent = JSON.parse(JSON.stringify(o.content || {}))
    // ERP linki klonlandığında mevcut link ID'si temizlenir (aynı kayda çakışan çift bağ önlenir)
    delete clonedContent.erpLinkId
    delete clonedContent.erpSnapshot
    return {
      ...o,
      id: newId,
      boardId: params.boardId,
      x: o.x + dx,
      y: o.y + dy,
      zIndex: baseZ + idx + 1,
      groupId: o.groupId ? (groupMap.get(o.groupId) ?? null) : null,
      parentNodeId: o.parentNodeId ? (idMap.get(o.parentNodeId) ?? null) : null,
      style: { ...o.style },
      content: clonedContent,
      tagIds: [...(o.tagIds || [])],
      version: 1,
      createdById: params.userId,
      updatedById: params.userId,
      createdAt: now,
      updatedAt: now,
    }
  })

  const connections: BoardConnection[] = []
  for (const c of params.allConnections) {
    const newSrc = idMap.get(c.sourceObjectId)
    const newTgt = idMap.get(c.targetObjectId)
    if (newSrc && newTgt) {
      connections.push({
        ...c,
        id: uid(),
        boardId: params.boardId,
        sourceObjectId: newSrc,
        targetObjectId: newTgt,
        version: 1,
        createdById: params.userId,
        createdAt: now,
        updatedAt: now,
      })
    }
  }

  return { objects, connections }
}

export function bringToFront(objects: BoardObject[], selectedIds: string[]): BoardObject[] {
  const set = new Set(selectedIds)
  const maxZ = objects.reduce((m, o) => Math.max(m, o.zIndex || 0), 0)
  let next = maxZ + 1
  return objects.map((o) => (set.has(o.id) ? { ...o, zIndex: next++, version: o.version + 1 } : o))
}

export function sendToBack(objects: BoardObject[], selectedIds: string[]): BoardObject[] {
  const set = new Set(selectedIds)
  const minZ = objects.reduce((m, o) => Math.min(m, o.zIndex || 0), 1)
  let next = minZ - selectedIds.length
  return objects.map((o) => (set.has(o.id) ? { ...o, zIndex: Math.max(1, next++), version: o.version + 1 } : o))
}
