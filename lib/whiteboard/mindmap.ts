/**
 * Mind Map Engine
 * Sınırsız hiyerarşik dallanma, sağ/sol/yatay/dikey otomatik yerleşim,
 * dal daraltma-genişletme, yeniden sıralama ve başka ana düğüm altına taşıma (reparenting).
 */

import { DEFAULT_MINDMAP_CHILD_STYLE, DEFAULT_MINDMAP_ROOT_STYLE } from "./constants"
import type { BoardConnection, BoardObject, MindMapDirection, MindMapSide } from "./types"

const BRANCH_PALETTE = [
  { bg: "#EEF5FF", border: "#1267E6", text: "#07254A", edge: "#1267E6" },
  { bg: "#E7F6EC", border: "#0B7A3E", text: "#0B532B", edge: "#0B7A3E" },
  { bg: "#FFF4DC", border: "#F5C97B", text: "#5C3600", edge: "#9A5B00" },
  { bg: "#F3EEFF", border: "#D4C2FC", text: "#3B1E7A", edge: "#6D28D9" },
  { bg: "#E6F4FE", border: "#9AD0FA", text: "#0C4A6E", edge: "#0284C7" },
]

export function getMindMapRootId(nodeId: string, objects: BoardObject[]): string {
  const byId = new Map(objects.map((o) => [o.id, o]))
  let current = byId.get(nodeId)
  const visited = new Set<string>()
  while (current?.parentNodeId && !visited.has(current.id)) {
    visited.add(current.id)
    const parent = byId.get(current.parentNodeId)
    if (!parent) break
    current = parent
  }
  return current?.id ?? nodeId
}

export function getDescendantIds(parentId: string, objects: BoardObject[]): string[] {
  const childrenMap = new Map<string, BoardObject[]>()
  for (const o of objects) {
    if (o.type === "mindmap_node" && o.parentNodeId) {
      const list = childrenMap.get(o.parentNodeId) ?? []
      list.push(o)
      childrenMap.set(o.parentNodeId, list)
    }
  }
  const result: string[] = []
  const stack = [...(childrenMap.get(parentId) ?? [])]
  const seen = new Set<string>([parentId])
  while (stack.length > 0) {
    const curr = stack.pop()!
    if (seen.has(curr.id)) continue
    seen.add(curr.id)
    result.push(curr.id)
    const kids = childrenMap.get(curr.id)
    if (kids) stack.push(...kids)
  }
  return result
}

/**
 * Bir zihin haritası düğümünün herhangi bir atası daraltılmış (collapsed) ise düğüm gizlenir.
 */
export function getHiddenByCollapseSet(objects: BoardObject[]): Set<string> {
  const hidden = new Set<string>()
  for (const o of objects) {
    if (o.type === "mindmap_node" && o.collapsed) {
      for (const descId of getDescendantIds(o.id, objects)) {
        hidden.add(descId)
      }
    }
  }
  return hidden
}

export function createMindMapRoot(params: {
  boardId: string
  layerId: string
  userId: string
  x: number
  y: number
  title?: string
  zIndex?: number
}): BoardObject {
  const now = new Date().toISOString()
  return {
    id: `wb-mm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    boardId: params.boardId,
    type: "mindmap_node",
    x: Math.round(params.x),
    y: Math.round(params.y),
    width: 240,
    height: 76,
    rotation: 0,
    zIndex: params.zIndex ?? 20,
    layerId: params.layerId,
    frameId: null,
    groupId: null,
    parentNodeId: null,
    side: "root",
    collapsed: false,
    locked: false,
    hidden: false,
    style: { ...DEFAULT_MINDMAP_ROOT_STYLE },
    content: {
      title: params.title ?? "Merkez Fikir",
      text: params.title ?? "Merkez Fikir",
      description: "",
      mindMapDirection: "horizontal",
      mindMapOrder: 0,
    },
    tagIds: [],
    version: 1,
    createdById: params.userId,
    updatedById: params.userId,
    createdAt: now,
    updatedAt: now,
  }
}

export function addMindMapChild(params: {
  parent: BoardObject
  allObjects: BoardObject[]
  boardId: string
  userId: string
  sideOverride?: MindMapSide
  title?: string
}): { node: BoardObject; connection: BoardConnection } {
  const now = new Date().toISOString()
  const existingChildren = params.allObjects.filter(
    (o) => o.type === "mindmap_node" && o.parentNodeId === params.parent.id
  )

  const root =
    params.parent.parentNodeId === null
      ? params.parent
      : params.allObjects.find((o) => o.id === getMindMapRootId(params.parent.id, params.allObjects)) ?? params.parent
  const direction: MindMapDirection = root.content.mindMapDirection ?? "horizontal"

  let side: MindMapSide = params.sideOverride ?? "right"
  if (!params.sideOverride) {
    if (direction === "vertical") {
      side = "bottom"
    } else if (params.parent.side === "left") {
      side = "left"
    } else if (params.parent.side === "right") {
      side = "right"
    } else {
      // Root: dengeli sağ/sol dallanma
      const rightCount = existingChildren.filter((c) => c.side !== "left").length
      const leftCount = existingChildren.filter((c) => c.side === "left").length
      side = rightCount <= leftCount ? "right" : "left"
    }
  }

  const palette = BRANCH_PALETTE[existingChildren.length % BRANCH_PALETTE.length]
  const isDepth1 = params.parent.parentNodeId === null
  const xOffset = side === "left" ? -270 : side === "right" ? params.parent.width + 75 : (existingChildren.length - 1) * 230
  const yOffset =
    side === "bottom"
      ? params.parent.height + 85
      : (existingChildren.length - Math.floor(existingChildren.length / 2)) * 84

  const nodeId = `wb-mm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const node: BoardObject = {
    id: nodeId,
    boardId: params.boardId,
    type: "mindmap_node",
    x: Math.round(params.parent.x + xOffset),
    y: Math.round(params.parent.y + yOffset),
    width: 205,
    height: 60,
    rotation: 0,
    zIndex: Math.max(15, params.parent.zIndex - 1),
    layerId: params.parent.layerId,
    frameId: params.parent.frameId,
    groupId: null,
    parentNodeId: params.parent.id,
    side,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...DEFAULT_MINDMAP_CHILD_STYLE,
      backgroundColor: isDepth1 ? palette.bg : "#FFFFFF",
      borderColor: isDepth1 ? palette.border : "#CBD5E1",
      textColor: isDepth1 ? palette.text : "#0B1B33",
    },
    content: {
      title: params.title ?? `Alt Dal ${existingChildren.length + 1}`,
      text: params.title ?? `Alt Dal ${existingChildren.length + 1}`,
      description: "",
      mindMapOrder: existingChildren.length,
    },
    tagIds: [],
    version: 1,
    createdById: params.userId,
    updatedById: params.userId,
    createdAt: now,
    updatedAt: now,
  }

  const connection: BoardConnection = {
    id: `wb-mc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    boardId: params.boardId,
    sourceObjectId: params.parent.id,
    targetObjectId: nodeId,
    sourceAnchor: side === "left" ? "left" : side === "bottom" ? "bottom" : "right",
    targetAnchor: side === "left" ? "right" : side === "bottom" ? "top" : "left",
    lineType: "curved",
    startArrow: "none",
    endArrow: "none",
    bidirectional: false,
    label: "",
    color: palette.edge,
    strokeWidth: isDepth1 ? 2.5 : 2,
    strokeStyle: "solid",
    isMindMapEdge: true,
    version: 1,
    createdById: params.userId,
    createdAt: now,
    updatedAt: now,
  }

  return { node, connection }
}

/**
 * Zihin haritası ağacını seçilen yöne göre (horizontal sağ+sol / vertical aşağı) otomatik düzenler.
 */
export function layoutMindMapTree(
  rootId: string,
  objects: BoardObject[],
  direction: MindMapDirection = "horizontal"
): BoardObject[] {
  if (direction === "manual") return objects
  const byId = new Map(objects.map((o) => [o.id, o]))
  const root = byId.get(rootId)
  if (!root || root.type !== "mindmap_node") return objects

  const childrenOf = new Map<string, BoardObject[]>()
  for (const o of objects) {
    if (o.type === "mindmap_node" && o.parentNodeId) {
      const list = childrenOf.get(o.parentNodeId) ?? []
      list.push(o)
      childrenOf.set(o.parentNodeId, list)
    }
  }
  for (const [, list] of childrenOf) {
    list.sort((a, b) => (a.content.mindMapOrder ?? 0) - (b.content.mindMapOrder ?? 0))
  }

  const positions = new Map<string, { x: number; y: number; side: MindMapSide }>()
  const H_GAP = 72
  const V_GAP = 26

  if (direction === "vertical") {
    const measureW = (id: string): number => {
      const node = byId.get(id)!
      if (node.collapsed) return node.width
      const kids = childrenOf.get(id) ?? []
      if (kids.length === 0) return node.width
      const sum = kids.reduce((acc, k) => acc + measureW(k.id), 0) + (kids.length - 1) * 32
      return Math.max(node.width, sum)
    }
    const placeVertical = (id: string, centerX: number, topY: number) => {
      const node = byId.get(id)!
      positions.set(id, {
        x: Math.round(centerX - node.width / 2),
        y: Math.round(topY),
        side: id === rootId ? "root" : "bottom",
      })
      if (node.collapsed) return
      const kids = childrenOf.get(id) ?? []
      if (kids.length === 0) return
      const widths = kids.map((k) => measureW(k.id))
      const totalW = widths.reduce((a, b) => a + b, 0) + (kids.length - 1) * 32
      let curX = centerX - totalW / 2
      kids.forEach((k, idx) => {
        placeVertical(k.id, curX + widths[idx] / 2, topY + node.height + 76)
        curX += widths[idx] + 32
      })
    }
    placeVertical(rootId, root.x + root.width / 2, root.y)
  } else {
    // Horizontal (balanced left & right branches)
    const measureH = (id: string): number => {
      const node = byId.get(id)!
      if (node.collapsed) return node.height
      const kids = childrenOf.get(id) ?? []
      if (kids.length === 0) return node.height
      const sum = kids.reduce((acc, k) => acc + measureH(k.id), 0) + (kids.length - 1) * V_GAP
      return Math.max(node.height, sum)
    }

    const placeSide = (id: string, side: "left" | "right", anchorX: number, centerY: number) => {
      const node = byId.get(id)!
      const x = side === "right" ? anchorX : anchorX - node.width
      positions.set(id, {
        x: Math.round(x),
        y: Math.round(centerY - node.height / 2),
        side,
      })
      if (node.collapsed) return
      const kids = childrenOf.get(id) ?? []
      if (kids.length === 0) return
      const heights = kids.map((k) => measureH(k.id))
      const totalH = heights.reduce((a, b) => a + b, 0) + (kids.length - 1) * V_GAP
      let curY = centerY - totalH / 2
      const nextAnchorX = side === "right" ? x + node.width + H_GAP : x - H_GAP
      kids.forEach((k, idx) => {
        placeSide(k.id, side, nextAnchorX, curY + heights[idx] / 2)
        curY += heights[idx] + V_GAP
      })
    }

    positions.set(rootId, { x: root.x, y: root.y, side: "root" })
    const rootKids = childrenOf.get(rootId) ?? []
    const rightKids = rootKids.filter((k) => k.side !== "left")
    const leftKids = rootKids.filter((k) => k.side === "left")

    const placeGroup = (kids: BoardObject[], side: "left" | "right") => {
      if (kids.length === 0) return
      const heights = kids.map((k) => measureH(k.id))
      const totalH = heights.reduce((a, b) => a + b, 0) + (kids.length - 1) * (V_GAP + 8)
      let curY = root.y + root.height / 2 - totalH / 2
      const anchorX = side === "right" ? root.x + root.width + H_GAP + 12 : root.x - H_GAP - 12
      kids.forEach((k, idx) => {
        placeSide(k.id, side, anchorX, curY + heights[idx] / 2)
        curY += heights[idx] + V_GAP + 8
      })
    }
    placeGroup(rightKids, "right")
    placeGroup(leftKids, "left")
  }

  const now = new Date().toISOString()
  return objects.map((o) => {
    const pos = positions.get(o.id)
    if (!pos) return o
    return {
      ...o,
      x: pos.x,
      y: pos.y,
      side: pos.side,
      content: o.id === rootId ? { ...o.content, mindMapDirection: direction } : o.content,
      version: o.version + 1,
      updatedAt: now,
    }
  })
}

/**
 * Bir zihin haritası düğümünü döngü oluşturmadan başka bir düğümün altına taşır (reparent).
 */
export function reparentMindMapNode(params: {
  nodeId: string
  newParentId: string
  objects: BoardObject[]
  connections: BoardConnection[]
  userId: string
}): { objects: BoardObject[]; connections: BoardConnection[]; changed: boolean } {
  if (params.nodeId === params.newParentId) {
    return { objects: params.objects, connections: params.connections, changed: false }
  }
  const descendants = new Set(getDescendantIds(params.nodeId, params.objects))
  if (descendants.has(params.newParentId)) {
    // Döngü engelleme: bir düğüm kendi alt dalının altına taşınamaz
    return { objects: params.objects, connections: params.connections, changed: false }
  }
  const newParent = params.objects.find((o) => o.id === params.newParentId)
  const target = params.objects.find((o) => o.id === params.nodeId)
  if (!newParent || !target || target.type !== "mindmap_node" || newParent.type !== "mindmap_node") {
    return { objects: params.objects, connections: params.connections, changed: false }
  }

  const now = new Date().toISOString()
  const newSide: MindMapSide = newParent.side === "left" ? "left" : newParent.side === "bottom" ? "bottom" : "right"

  const nextObjects = params.objects.map((o) =>
    o.id === params.nodeId
      ? { ...o, parentNodeId: params.newParentId, side: newSide, version: o.version + 1, updatedAt: now }
      : o
  )

  const filteredConns = params.connections.filter(
    (c) => !(c.isMindMapEdge && c.targetObjectId === params.nodeId)
  )
  filteredConns.push({
    id: `wb-mc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    boardId: target.boardId,
    sourceObjectId: params.newParentId,
    targetObjectId: params.nodeId,
    sourceAnchor: newSide === "left" ? "left" : newSide === "bottom" ? "bottom" : "right",
    targetAnchor: newSide === "left" ? "right" : newSide === "bottom" ? "top" : "left",
    lineType: "curved",
    startArrow: "none",
    endArrow: "none",
    bidirectional: false,
    label: "",
    color: "#1267E6",
    strokeWidth: 2,
    strokeStyle: "solid",
    isMindMapEdge: true,
    version: 1,
    createdById: params.userId,
    createdAt: now,
    updatedAt: now,
  })

  return { objects: nextObjects, connections: filteredConns, changed: true }
}

export function reorderMindMapSibling(
  nodeId: string,
  delta: -1 | 1,
  objects: BoardObject[]
): BoardObject[] {
  const target = objects.find((o) => o.id === nodeId)
  if (!target || !target.parentNodeId) return objects
  const siblings = objects
    .filter((o) => o.type === "mindmap_node" && o.parentNodeId === target.parentNodeId && o.side === target.side)
    .sort((a, b) => (a.content.mindMapOrder ?? 0) - (b.content.mindMapOrder ?? 0))

  const idx = siblings.findIndex((s) => s.id === nodeId)
  const swapIdx = idx + delta
  if (idx < 0 || swapIdx < 0 || swapIdx >= siblings.length) return objects

  const orderMap = new Map<string, number>()
  const reordered = [...siblings]
  const [moved] = reordered.splice(idx, 1)
  reordered.splice(swapIdx, 0, moved)
  reordered.forEach((s, i) => orderMap.set(s.id, i))

  return objects.map((o) =>
    orderMap.has(o.id)
      ? { ...o, content: { ...o.content, mindMapOrder: orderMap.get(o.id)! }, version: o.version + 1 }
      : o
  )
}
