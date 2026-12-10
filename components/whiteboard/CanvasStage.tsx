"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Copy,
  Expand,
  FoldVertical,
  Grid,
  Group,
  Link2,
  Lock,
  Minimize2,
  MousePointer,
  RotateCw,
  Trash2,
  Ungroup,
  Unlock,
} from "lucide-react"
import { computeSmartSnap, type AlignMode } from "@/lib/whiteboard/alignment"
import { computeConnectionGeometry, getStrokeDashArray } from "@/lib/whiteboard/connectors"
import { getDescendantIds, getHiddenByCollapseSet } from "@/lib/whiteboard/mindmap"
import { isRectInside, normalizeRect, selectByMarquee } from "@/lib/whiteboard/selection"
import {
  getVisibleWorldRect,
  isBoxVisible,
  screenToWorld,
  zoomAtPoint,
} from "@/lib/whiteboard/viewport"
import { WHITEBOARD_COLOR_SWATCHES } from "@/lib/whiteboard/constants"
import type {
  AlignmentGuide,
  BoardComment,
  BoardConnection,
  BoardFrame,
  BoardLayer,
  BoardObject,
  BoardPresence,
  BoardSettings,
  BoardTag,
  ConnectorAnchorSide,
  ToolMode,
  ViewportState,
} from "@/lib/whiteboard/types"
import { ObjectRenderer } from "./ObjectRenderer"

export interface CanvasStageProps {
  viewport: ViewportState
  onViewportChange: (vp: ViewportState) => void
  onContainerSizeChange: (size: { width: number; height: number }) => void
  settings: BoardSettings
  tool: ToolMode
  spaceHeld: boolean
  readOnly: boolean
  focusMode: boolean
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
  tags: BoardTag[]
  comments: BoardComment[]
  presence: BoardPresence[]
  currentUserId: string
  selectedObjectIds: string[]
  selectedFrameId: string | null
  selectedConnectionId: string | null
  onSelectObjects: (ids: string[]) => void
  onSelectFrame: (id: string | null) => void
  onSelectConnection: (id: string | null) => void
  onCanvasCreateAt: (worldX: number, worldY: number) => void
  onUpdateObjectsLive: (updater: (prev: BoardObject[]) => BoardObject[]) => void
  onCommitObjects: (next: BoardObject[], label: string) => void
  onUpdateFramesLive: (updater: (prev: BoardFrame[]) => BoardFrame[]) => void
  onCommitFrames: (next: BoardFrame[], label: string) => void
  onUpdateSingleObject: (id: string, patch: Partial<BoardObject>, label?: string) => void
  onCreateConnection: (
    sourceId: string,
    targetId: string,
    srcAnchor?: ConnectorAnchorSide,
    tgtAnchor?: ConnectorAnchorSide
  ) => void
  onCreateDrawingStroke: (points: Array<{ x: number; y: number }>) => void
  onAddMindMapChild: (parentId: string, side?: "left" | "right") => void
  onToggleCollapseMindMap: (id: string) => void
  onQuickConvertTask: (obj: BoardObject) => void
  onConvertChecklistToTasks: (obj: BoardObject) => void
  onAlignSelection: (mode: AlignMode) => void
  onDistributeSelection: (axis: "horizontal" | "vertical") => void
  onAutoArrangeSelection: () => void
  onBulkColorSelection: (bg: string, border: string, text: string) => void
  onBulkUniformSize: () => void
  onGroupSelection: () => void
  onUngroupSelection: () => void
  onToggleCollapseGroup: (groupId: string) => void
  onDuplicateSelection: () => void
  onDeleteSelection: () => void
  onToggleLockSelection: () => void
  onBringFront: () => void
  onSendBack: () => void
  onOpenErpTab: () => void
  onOpenCopyToBoard: () => void
  onPointerWorldMove?: (wx: number, wy: number) => void
}

type DragState =
  | { kind: "pan"; startX: number; startY: number; origVpX: number; origVpY: number }
  | { kind: "marquee"; startWx: number; startWy: number; curWx: number; curWy: number }
  | {
      kind: "move_objects"
      startWx: number
      startWy: number
      origins: Map<string, { x: number; y: number }>
      moved: boolean
    }
  | {
      kind: "move_frame"
      frameId: string
      startWx: number
      startWy: number
      origFrame: { x: number; y: number }
      enclosedOrigins: Map<string, { x: number; y: number }>
      moved: boolean
    }
  | {
      kind: "resize_object"
      objectId: string
      handle: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w"
      startWx: number
      startWy: number
      orig: { x: number; y: number; width: number; height: number }
    }
  | {
      kind: "resize_frame"
      frameId: string
      startWx: number
      startWy: number
      orig: { width: number; height: number }
    }
  | {
      kind: "rotate_object"
      objectId: string
      cx: number
      cy: number
    }
  | {
      kind: "connect"
      sourceObjectId: string
      sourceAnchor: ConnectorAnchorSide
      startX: number
      startY: number
      curX: number
      curY: number
    }
  | {
      kind: "draw"
      points: Array<{ x: number; y: number }>
    }

export function CanvasStage(props: CanvasStageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 1200, height: 760 })
  const [drag, setDrag] = useState<DragState | null>(null)
  const [guides, setGuides] = useState<AlignmentGuide[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [connectStartId, setConnectStartId] = useState<string | null>(null)
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; objectId?: string; frameId?: string } | null>(null)

  const latestObjectsRef = useRef(props.objects)
  const latestFramesRef = useRef(props.frames)
  latestObjectsRef.current = props.objects
  latestFramesRef.current = props.frames

  // Container size observer
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const update = () => {
      const sz = { width: el.clientWidth || 1200, height: el.clientHeight || 760 }
      setContainerSize(sz)
      props.onContainerSizeChange(sz)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const visibleLayerIds = useMemo(
    () => new Set(props.layers.filter((l) => l.visible).map((l) => l.id)),
    [props.layers]
  )
  const lockedLayerIds = useMemo(
    () => new Set(props.layers.filter((l) => l.locked).map((l) => l.id)),
    [props.layers]
  )

  const hiddenByMindMap = useMemo(() => getHiddenByCollapseSet(props.objects), [props.objects])

  // Collapsed groups aggregation
  const collapsedGroups = useMemo(() => {
    const map = new Map<string, BoardObject[]>()
    for (const o of props.objects) {
      if (o.groupId && o.groupCollapsed && !o.hidden) {
        const list = map.get(o.groupId) ?? []
        list.push(o)
        map.set(o.groupId, list)
      }
    }
    return map
  }, [props.objects])

  const collapsedGroupMemberIds = useMemo(() => {
    const s = new Set<string>()
    for (const list of collapsedGroups.values()) {
      for (const o of list) s.add(o.id)
    }
    return s
  }, [collapsedGroups])

  // Viewport culling rect for huge boards
  const visibleRect = useMemo(
    () => getVisibleWorldRect(props.viewport, containerSize.width, containerSize.height, 420),
    [props.viewport, containerSize]
  )

  const renderFrames = useMemo(
    () =>
      props.frames
        .filter((f) => !f.hidden && visibleLayerIds.has(f.layerId) && isBoxVisible(f, visibleRect))
        .sort((a, b) => a.zIndex - b.zIndex),
    [props.frames, visibleLayerIds, visibleRect]
  )

  const renderObjects = useMemo(
    () =>
      props.objects
        .filter(
          (o) =>
            !o.hidden &&
            visibleLayerIds.has(o.layerId) &&
            !hiddenByMindMap.has(o.id) &&
            !collapsedGroupMemberIds.has(o.id) &&
            isBoxVisible(o, visibleRect)
        )
        .sort((a, b) => a.zIndex - b.zIndex),
    [props.objects, visibleLayerIds, hiddenByMindMap, collapsedGroupMemberIds, visibleRect]
  )

  const objById = useMemo(() => new Map(props.objects.map((o) => [o.id, o])), [props.objects])
  const selectedSet = useMemo(() => new Set(props.selectedObjectIds), [props.selectedObjectIds])

  const commentCountByObj = useMemo(() => {
    const m = new Map<string, number>()
    for (const c of props.comments) {
      if (c.objectId && !c.resolved) m.set(c.objectId, (m.get(c.objectId) || 0) + 1)
    }
    return m
  }, [props.comments])

  // Wheel Zoom (imleç odaklı)
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault()
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return
      if (e.shiftKey && !e.ctrlKey && !e.metaKey) {
        props.onViewportChange({
          ...props.viewport,
          x: props.viewport.x - e.deltaY,
        })
        return
      }
      const zoomFactor = e.deltaY < 0 ? 1.09 : 0.915
      const next = zoomAtPoint(
        props.viewport,
        props.viewport.zoom * zoomFactor,
        e.clientX,
        e.clientY,
        rect
      )
      props.onViewportChange(next)
    },
    [props]
  )

  // Canvas background mousedown
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    setContextMenu(null)
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return

    // Middle click, Space held, or Pan tool → Pan
    if (e.button === 1 || props.spaceHeld || props.tool === "pan") {
      e.preventDefault()
      setDrag({
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        origVpX: props.viewport.x,
        origVpY: props.viewport.y,
      })
      return
    }

    if (e.button !== 0) return

    const world = screenToWorld(e.clientX, e.clientY, props.viewport, rect)
    setEditingId(null)

    if (props.tool === "drawing" && !props.readOnly) {
      setDrag({ kind: "draw", points: [{ x: world.x, y: world.y }] })
      return
    }

    if (props.tool !== "select" && props.tool !== "connector" && !props.readOnly) {
      props.onCanvasCreateAt(world.x, world.y)
      return
    }

    // Marquee selection in Select tool
    props.onSelectObjects([])
    props.onSelectFrame(null)
    props.onSelectConnection(null)
    setConnectStartId(null)
    setDrag({
      kind: "marquee",
      startWx: world.x,
      startWy: world.y,
      curWx: world.x,
      curWy: world.y,
    })
  }

  // Object mousedown
  const handleObjectMouseDown = (e: React.MouseEvent, obj: BoardObject) => {
    e.stopPropagation()
    setContextMenu(null)

    if (e.button === 1 || props.spaceHeld || props.tool === "pan") {
      setDrag({
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        origVpX: props.viewport.x,
        origVpY: props.viewport.y,
      })
      return
    }

    if (e.button !== 0) return
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const world = screenToWorld(e.clientX, e.clientY, props.viewport, rect)

    // Connector mode: click source then target
    if (props.tool === "connector" && !props.readOnly) {
      if (!connectStartId) {
        setConnectStartId(obj.id)
        props.onSelectObjects([obj.id])
      } else {
        props.onCreateConnection(connectStartId, obj.id)
        setConnectStartId(null)
      }
      return
    }

    props.onSelectFrame(null)
    props.onSelectConnection(null)

    let nextSelected: string[]
    if (e.ctrlKey || e.metaKey || e.shiftKey) {
      if (selectedSet.has(obj.id)) {
        nextSelected = props.selectedObjectIds.filter((id) => id !== obj.id)
      } else {
        nextSelected = [...props.selectedObjectIds, obj.id]
      }
    } else if (selectedSet.has(obj.id)) {
      nextSelected = props.selectedObjectIds
    } else {
      // If object belongs to a group, select entire group
      if (obj.groupId) {
        nextSelected = props.objects.filter((o) => o.groupId === obj.groupId).map((o) => o.id)
      } else {
        nextSelected = [obj.id]
      }
    }
    props.onSelectObjects(nextSelected)

    if (props.readOnly || obj.locked || lockedLayerIds.has(obj.layerId)) return

    const origins = new Map<string, { x: number; y: number }>()
    for (const id of nextSelected) {
      const target = objById.get(id)
      if (target && !target.locked && !lockedLayerIds.has(target.layerId)) {
        origins.set(id, { x: target.x, y: target.y })
      }
    }

    setDrag({
      kind: "move_objects",
      startWx: world.x,
      startWy: world.y,
      origins,
      moved: false,
    })
  }

  // Frame header mousedown → moves Frame AND all enclosed objects together!
  const handleFrameHeaderMouseDown = (e: React.MouseEvent, fr: BoardFrame) => {
    e.stopPropagation()
    setContextMenu(null)
    if (e.button !== 0) return

    props.onSelectObjects([])
    props.onSelectConnection(null)
    props.onSelectFrame(fr.id)

    if (props.readOnly || fr.locked || lockedLayerIds.has(fr.layerId)) return
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    const world = screenToWorld(e.clientX, e.clientY, props.viewport, rect)

    const enclosedOrigins = new Map<string, { x: number; y: number }>()
    for (const o of props.objects) {
      if (o.locked) continue
      if (o.frameId === fr.id || isRectInside(o, fr)) {
        enclosedOrigins.set(o.id, { x: o.x, y: o.y })
      }
    }

    setDrag({
      kind: "move_frame",
      frameId: fr.id,
      startWx: world.x,
      startWy: world.y,
      origFrame: { x: fr.x, y: fr.y },
      enclosedOrigins,
      moved: false,
    })
  }

  // Global mouse move & up during drag
  useEffect(() => {
    if (!drag) return

    const onMove = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (!rect) return

      if (drag.kind === "pan") {
        props.onViewportChange({
          ...props.viewport,
          x: drag.origVpX + (e.clientX - drag.startX),
          y: drag.origVpY + (e.clientY - drag.startY),
        })
        return
      }

      const world = screenToWorld(e.clientX, e.clientY, props.viewport, rect)

      if (drag.kind === "marquee") {
        setDrag({ ...drag, curWx: world.x, curWy: world.y })
        return
      }

      if (drag.kind === "move_objects") {
        const rawDx = world.x - drag.startWx
        const rawDy = world.y - drag.startWy
        if (Math.abs(rawDx) < 2 && Math.abs(rawDy) < 2 && !drag.moved) return

        let snapDx = rawDx
        let snapDy = rawDy
        let nextGuides: AlignmentGuide[] = []

        // Tek nesne taşınırken akıllı hizalama kılavuzlarını hesapla
        if (drag.origins.size === 1) {
          const [movingId, origPos] = Array.from(drag.origins.entries())[0]
          const movingObj = latestObjectsRef.current.find((o) => o.id === movingId)
          if (movingObj) {
            const others = latestObjectsRef.current.filter(
              (o) => o.id !== movingId && !o.hidden && visibleLayerIds.has(o.layerId)
            )
            const snapped = computeSmartSnap({
              movingBox: {
                x: origPos.x + rawDx,
                y: origPos.y + rawDy,
                width: movingObj.width,
                height: movingObj.height,
              },
              otherObjects: others,
              snapToGrid: props.settings.snapToGrid,
              snapToObject: props.settings.snapToObject,
              gridSize: props.settings.gridSize,
            })
            snapDx = snapped.x - origPos.x
            snapDy = snapped.y - origPos.y
            nextGuides = snapped.guides
          }
        } else if (props.settings.snapToGrid) {
          const gs = props.settings.gridSize || 24
          snapDx = Math.round(rawDx / gs) * gs
          snapDy = Math.round(rawDy / gs) * gs
        }

        setGuides(nextGuides)
        drag.moved = true
        props.onUpdateObjectsLive((prev) =>
          prev.map((o) => {
            const orig = drag.origins.get(o.id)
            if (!orig) return o
            return { ...o, x: Math.round(orig.x + snapDx), y: Math.round(orig.y + snapDy) }
          })
        )
        return
      }

      if (drag.kind === "move_frame") {
        const dx = Math.round(world.x - drag.startWx)
        const dy = Math.round(world.y - drag.startWy)
        if (Math.abs(dx) < 2 && Math.abs(dy) < 2 && !drag.moved) return
        drag.moved = true
        props.onUpdateFramesLive((prev) =>
          prev.map((f) =>
            f.id === drag.frameId
              ? { ...f, x: drag.origFrame.x + dx, y: drag.origFrame.y + dy }
              : f
          )
        )
        if (drag.enclosedOrigins.size > 0) {
          props.onUpdateObjectsLive((prev) =>
            prev.map((o) => {
              const orig = drag.enclosedOrigins.get(o.id)
              if (!orig) return o
              return { ...o, x: orig.x + dx, y: orig.y + dy }
            })
          )
        }
        return
      }

      if (drag.kind === "resize_object") {
        const dx = world.x - drag.startWx
        const dy = world.y - drag.startWy
        const { x, y, width, height } = drag.orig
        let nx = x
        let ny = y
        let nw = width
        let nh = height
        const minW = 60
        const minH = 40

        if (drag.handle.includes("e")) nw = Math.max(minW, width + dx)
        if (drag.handle.includes("s")) nh = Math.max(minH, height + dy)
        if (drag.handle.includes("w")) {
          nw = Math.max(minW, width - dx)
          nx = x + (width - nw)
        }
        if (drag.handle.includes("n")) {
          nh = Math.max(minH, height - dy)
          ny = y + (height - nh)
        }

        props.onUpdateObjectsLive((prev) =>
          prev.map((o) =>
            o.id === drag.objectId
              ? { ...o, x: Math.round(nx), y: Math.round(ny), width: Math.round(nw), height: Math.round(nh) }
              : o
          )
        )
        return
      }

      if (drag.kind === "resize_frame") {
        const dx = world.x - drag.startWx
        const dy = world.y - drag.startWy
        props.onUpdateFramesLive((prev) =>
          prev.map((f) =>
            f.id === drag.frameId
              ? {
                  ...f,
                  width: Math.max(220, Math.round(drag.orig.width + dx)),
                  height: Math.max(160, Math.round(drag.orig.height + dy)),
                }
              : f
          )
        )
        return
      }

      if (drag.kind === "rotate_object") {
        const angleRad = Math.atan2(world.y - drag.cy, world.x - drag.cx)
        let deg = Math.round((angleRad * 180) / Math.PI + 90)
        if (e.shiftKey) deg = Math.round(deg / 15) * 15
        props.onUpdateObjectsLive((prev) =>
          prev.map((o) => (o.id === drag.objectId ? { ...o, rotation: deg } : o))
        )
        return
      }

      if (drag.kind === "connect") {
        setDrag({ ...drag, curX: world.x, curY: world.y })
        return
      }

      if (drag.kind === "draw") {
        const last = drag.points[drag.points.length - 1]
        if (!last || Math.hypot(world.x - last.x, world.y - last.y) > 3) {
          setDrag({ ...drag, points: [...drag.points, { x: world.x, y: world.y }] })
        }
      }
    }

    const onUp = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect()
      if (drag.kind === "marquee") {
        const box = normalizeRect(drag.startWx, drag.startWy, drag.curWx, drag.curWy)
        if (box.width > 5 || box.height > 5) {
          const hitIds = selectByMarquee(
            latestObjectsRef.current,
            box,
            visibleLayerIds,
            lockedLayerIds
          )
          props.onSelectObjects(hitIds)
        }
      } else if (drag.kind === "move_objects" && drag.moved) {
        // Çerçeve kapsama bilgisini otomatik güncelle
        const frames = latestFramesRef.current
        const nextObjs = latestObjectsRef.current.map((o) => {
          if (!drag.origins.has(o.id)) return o
          const containerFrame = frames.find((f) => !f.hidden && isRectInside(o, f))
          return {
            ...o,
            frameId: containerFrame ? containerFrame.id : null,
            version: (o.version || 1) + 1,
          }
        })
        props.onCommitObjects(nextObjs, "Nesneler taşındı")
      } else if (drag.kind === "move_frame" && drag.moved) {
        props.onCommitFrames(latestFramesRef.current, "Çerçeve taşındı")
        if (drag.enclosedOrigins.size > 0) {
          props.onCommitObjects(latestObjectsRef.current, "Çerçeve içeriği taşındı")
        }
      } else if (drag.kind === "resize_object") {
        const next = latestObjectsRef.current.map((o) =>
          o.id === drag.objectId ? { ...o, version: (o.version || 1) + 1 } : o
        )
        props.onCommitObjects(next, "Nesne boyutlandırıldı")
      } else if (drag.kind === "resize_frame") {
        props.onCommitFrames(latestFramesRef.current, "Çerçeve boyutlandırıldı")
      } else if (drag.kind === "rotate_object") {
        const next = latestObjectsRef.current.map((o) =>
          o.id === drag.objectId ? { ...o, version: (o.version || 1) + 1 } : o
        )
        props.onCommitObjects(next, "Nesne döndürüldü")
      } else if (drag.kind === "connect" && rect) {
        const world = screenToWorld(e.clientX, e.clientY, props.viewport, rect)
        const hitTarget = latestObjectsRef.current.find(
          (o) =>
            !o.hidden &&
            world.x >= o.x &&
            world.x <= o.x + o.width &&
            world.y >= o.y &&
            world.y <= o.y + o.height
        )
        if (hitTarget) {
          props.onCreateConnection(drag.sourceObjectId, hitTarget.id, drag.sourceAnchor, "auto")
        }
      } else if (drag.kind === "draw" && drag.points.length >= 2) {
        props.onCreateDrawingStroke(drag.points)
      }

      setGuides([])
      setDrag(null)
    }

    window.addEventListener("mousemove", onMove)
    window.addEventListener("mouseup", onUp)
    return () => {
      window.removeEventListener("mousemove", onMove)
      window.removeEventListener("mouseup", onUp)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drag, props.viewport, props.settings, visibleLayerIds, lockedLayerIds])

  // Background grid pattern
  const bgStyle = useMemo<React.CSSProperties>(() => {
    const gs = Math.max(12, (props.settings.gridSize || 24) * props.viewport.zoom)
    const offsetX = props.viewport.x % gs
    const offsetY = props.viewport.y % gs
    if (!props.settings.gridEnabled || props.settings.backgroundPattern === "plain") {
      return { backgroundColor: "var(--page)" }
    }
    if (props.settings.backgroundPattern === "grid") {
      return {
        backgroundColor: "var(--page)",
        backgroundImage: `linear-gradient(to right, rgba(18,103,230,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(18,103,230,0.08) 1px, transparent 1px)`,
        backgroundSize: `${gs}px ${gs}px`,
        backgroundPosition: `${offsetX}px ${offsetY}px`,
      }
    }
    return {
      backgroundColor: "var(--page)",
      backgroundImage: `radial-gradient(circle, rgba(11,27,51,0.16) 1.2px, transparent 1.2px)`,
      backgroundSize: `${gs}px ${gs}px`,
      backgroundPosition: `${offsetX}px ${offsetY}px`,
    }
  }, [props.settings, props.viewport])

  const cursorClass =
    drag?.kind === "pan"
      ? "cursor-grabbing"
      : props.spaceHeld || props.tool === "pan"
      ? "cursor-grab"
      : props.tool === "drawing" || props.tool === "connector"
      ? "cursor-crosshair"
      : props.tool !== "select"
      ? "cursor-cell"
      : "cursor-default"

  const focusedIds = useMemo(() => {
    if (!props.focusMode) return null
    const set = new Set<string>(props.selectedObjectIds)
    if (props.selectedFrameId) {
      const fr = props.frames.find((f) => f.id === props.selectedFrameId)
      if (fr) {
        for (const o of props.objects) {
          if (o.frameId === fr.id || isRectInside(o, fr)) set.add(o.id)
        }
      }
    }
    return set.size > 0 ? set : null
  }, [props.focusMode, props.selectedObjectIds, props.selectedFrameId, props.frames, props.objects])

  const selectedObjects = useMemo(
    () => props.objects.filter((o) => selectedSet.has(o.id)),
    [props.objects, selectedSet]
  )
  const hasGroupSelected = selectedObjects.some((o) => Boolean(o.groupId))
  const firstSelectedGroupId = selectedObjects.find((o) => o.groupId)?.groupId ?? null

  return (
    <div
      ref={containerRef}
      style={bgStyle}
      className={`relative flex-1 h-full overflow-hidden select-none ${cursorClass}`}
      onWheel={handleWheel}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={(e) => {
        if (!props.onPointerWorldMove) return
        const rect = containerRef.current?.getBoundingClientRect()
        if (!rect) return
        const w = screenToWorld(e.clientX, e.clientY, props.viewport, rect)
        props.onPointerWorldMove(w.x, w.y)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        setContextMenu({ x: e.clientX, y: e.clientY })
      }}
    >
      {/* ── TRANSFORMED WORLD LAYER ── */}
      <div
        className="absolute inset-0 origin-top-left pointer-events-none"
        style={{
          transform: `translate3d(${props.viewport.x}px, ${props.viewport.y}px, 0) scale(${props.viewport.zoom})`,
        }}
      >
        {/* 1. FRAMES & SECTIONS */}
        {renderFrames.map((fr) => {
          const isSel = props.selectedFrameId === fr.id
          const dimmed = props.focusMode && props.selectedFrameId && props.selectedFrameId !== fr.id
          return (
            <div
              key={fr.id}
              style={{
                left: fr.x,
                top: fr.y,
                width: fr.width,
                height: fr.collapsed ? 46 : fr.height,
                backgroundColor: fr.color || "#FFFFFF",
                borderColor: isSel ? "#1267E6" : fr.borderColor || "#BBD7FD",
                zIndex: fr.zIndex,
                opacity: dimmed ? 0.25 : 1,
              }}
              className={`absolute rounded-[20px] border-2 pointer-events-auto transition-opacity ${
                isSel ? "ring-4 ring-[var(--brand)]/15 shadow-lg" : "shadow-xs"
              }`}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) {
                  e.stopPropagation()
                  props.onSelectObjects([])
                  props.onSelectConnection(null)
                  props.onSelectFrame(fr.id)
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                props.onSelectFrame(fr.id)
                setContextMenu({ x: e.clientX, y: e.clientY, frameId: fr.id })
              }}
            >
              {/* Frame Header (drag to move frame + all enclosed items) */}
              <div
                onMouseDown={(e) => handleFrameHeaderMouseDown(e, fr)}
                style={{ backgroundColor: fr.headerBg || "#EEF5FF" }}
                className="h-11 px-4 rounded-t-[18px] border-b border-[var(--line)] flex items-center justify-between gap-2 cursor-move"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-1.5 py-0.5 rounded-md bg-white/80 text-[10px] font-bold text-[var(--brand)] border border-[var(--brand-line)] tabular-nums">
                    {fr.sectionType === "section" ? "BÖLÜM" : `SLAYT ${fr.orderIndex + 1}`}
                  </span>
                  <span className="text-xs font-semibold text-[var(--navy)] truncate">
                    {fr.title}
                  </span>
                  {fr.locked && <Lock className="w-3 h-3 text-[var(--warn)] shrink-0" />}
                </div>
                <button
                  type="button"
                  title={fr.collapsed ? "Bölümü genişlet" : "Bölümü daralt"}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    const next = props.frames.map((x) =>
                      x.id === fr.id ? { ...x, collapsed: !x.collapsed } : x
                    )
                    props.onCommitFrames(next, fr.collapsed ? "Çerçeve genişletildi" : "Çerçeve daraltıldı")
                  }}
                  className="p-1 rounded-md hover:bg-white/80 text-[var(--text-2)] cursor-pointer"
                >
                  {fr.collapsed ? <Expand className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                </button>
              </div>

              {/* Frame Resize Handle */}
              {isSel && !props.readOnly && !fr.locked && !fr.collapsed && (
                <div
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    const rect = containerRef.current?.getBoundingClientRect()
                    if (!rect) return
                    const w = screenToWorld(e.clientX, e.clientY, props.viewport, rect)
                    setDrag({
                      kind: "resize_frame",
                      frameId: fr.id,
                      startWx: w.x,
                      startWy: w.y,
                      orig: { width: fr.width, height: fr.height },
                    })
                  }}
                  className="absolute -bottom-2 -right-2 size-4 rounded-full bg-white border-2 border-[var(--brand)] cursor-se-resize shadow-sm"
                />
              )}
            </div>
          )
        })}

        {/* 2. SVG CONNECTIONS LAYER */}
        <svg className="absolute inset-0 overflow-visible pointer-events-none" style={{ zIndex: 8 }}>
          <defs>
            <marker id="wb-end-arrow" markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
              <polygon points="0 0, 9 3.5, 0 7" fill="context-stroke" />
            </marker>
            <marker id="wb-start-arrow" markerWidth="10" markerHeight="10" refX="1" refY="3.5" orient="auto">
              <polygon points="9 0, 0 3.5, 9 7" fill="context-stroke" />
            </marker>
            <marker id="wb-end-circle" markerWidth="8" markerHeight="8" refX="4" refY="4">
              <circle cx="4" cy="4" r="3" fill="context-stroke" />
            </marker>
            <marker id="wb-end-diamond" markerWidth="10" markerHeight="10" refX="5" refY="5" orient="auto">
              <polygon points="5 0, 10 5, 5 10, 0 5" fill="context-stroke" />
            </marker>
          </defs>

          {props.connections.map((c) => {
            const src = objById.get(c.sourceObjectId)
            const tgt = objById.get(c.targetObjectId)
            if (!src || !tgt) return null
            if (
              src.hidden ||
              tgt.hidden ||
              hiddenByMindMap.has(src.id) ||
              hiddenByMindMap.has(tgt.id) ||
              !visibleLayerIds.has(src.layerId) ||
              !visibleLayerIds.has(tgt.layerId)
            ) {
              return null
            }

            const geom = computeConnectionGeometry(c, src, tgt)
            const isSel = props.selectedConnectionId === c.id
            const dash = getStrokeDashArray(c.strokeStyle)
            const endMarker =
              c.endArrow === "arrow"
                ? "url(#wb-end-arrow)"
                : c.endArrow === "circle"
                ? "url(#wb-end-circle)"
                : c.endArrow === "diamond"
                ? "url(#wb-end-diamond)"
                : undefined
            const startMarker =
              c.bidirectional || c.startArrow === "arrow"
                ? "url(#wb-start-arrow)"
                : c.startArrow === "circle"
                ? "url(#wb-end-circle)"
                : undefined

            return (
              <g key={c.id} className="pointer-events-auto cursor-pointer">
                {/* Geniş tıklanabilir görünmez alan */}
                <path
                  d={geom.path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth={14}
                  onMouseDown={(e) => {
                    e.stopPropagation()
                    props.onSelectObjects([])
                    props.onSelectFrame(null)
                    props.onSelectConnection(c.id)
                  }}
                />
                <path
                  d={geom.path}
                  fill="none"
                  stroke={isSel ? "#1267E6" : c.color || "#1267E6"}
                  strokeWidth={isSel ? (c.strokeWidth || 2) + 1.5 : c.strokeWidth || 2}
                  strokeDasharray={dash}
                  markerEnd={endMarker}
                  markerStart={startMarker}
                  strokeLinecap="round"
                />
                {c.label && (
                  <g
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      props.onSelectObjects([])
                      props.onSelectFrame(null)
                      props.onSelectConnection(c.id)
                    }}
                  >
                    <rect
                      x={geom.labelPos.x - Math.max(26, c.label.length * 3.6 + 10)}
                      y={geom.labelPos.y - 11}
                      width={Math.max(52, c.label.length * 7.2 + 20)}
                      height={22}
                      rx={11}
                      fill="#FFFFFF"
                      stroke={isSel ? "#1267E6" : "#E3E8F0"}
                      strokeWidth={isSel ? 1.5 : 1}
                    />
                    <text
                      x={geom.labelPos.x}
                      y={geom.labelPos.y + 4}
                      textAnchor="middle"
                      fontSize={11}
                      fontWeight={500}
                      fill="#33445E"
                    >
                      {c.label}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {/* Canlı bağlantı önizlemesi */}
          {drag?.kind === "connect" && (
            <line
              x1={drag.startX}
              y1={drag.startY}
              x2={drag.curX}
              y2={drag.curY}
              stroke="#1267E6"
              strokeWidth={2}
              strokeDasharray="6 4"
            />
          )}

          {/* Canlı serbest çizim önizlemesi */}
          {drag?.kind === "draw" && drag.points.length > 1 && (
            <polyline
              points={drag.points.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke="#1267E6"
              strokeWidth={3}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Akıllı Hizalama Kılavuzları */}
          {guides.map((g, idx) =>
            g.orientation === "vertical" ? (
              <line
                key={idx}
                x1={g.position}
                y1={g.start}
                x2={g.position}
                y2={g.end}
                stroke={g.kind === "center" ? "#C42B31" : "#1267E6"}
                strokeWidth={1.25 / props.viewport.zoom}
                strokeDasharray="4 3"
              />
            ) : (
              <g key={idx}>
                <line
                  x1={g.start}
                  y1={g.position}
                  x2={g.end}
                  y2={g.position}
                  stroke={g.kind === "spacing" ? "#0B7A3E" : g.kind === "center" ? "#C42B31" : "#1267E6"}
                  strokeWidth={1.25 / props.viewport.zoom}
                  strokeDasharray="4 3"
                />
                {g.label && (
                  <text
                    x={(g.start + g.end) / 2}
                    y={g.position - 6}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={600}
                    fill="#0B7A3E"
                  >
                    {g.label}
                  </text>
                )}
              </g>
            )
          )}
        </svg>

        {/* 3. COLLAPSED GROUP CARDS */}
        {Array.from(collapsedGroups.entries()).map(([gid, members]) => {
          const minX = Math.min(...members.map((m) => m.x))
          const minY = Math.min(...members.map((m) => m.y))
          return (
            <div
              key={gid}
              style={{ left: minX, top: minY, width: 240, height: 84, zIndex: 25 }}
              className="absolute pointer-events-auto rounded-2xl bg-white border-2 border-[var(--brand)] shadow-md p-3 flex items-center justify-between gap-2"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--brand)]">
                  Daraltılmış Grup
                </div>
                <div className="text-xs font-semibold text-[var(--navy)] truncate mt-0.5">
                  {members[0]?.content.collapsedGroupLabel || `Grup (${members.length} nesne)`}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  {members.length} gizli nesne
                </div>
              </div>
              <button
                type="button"
                onClick={() => props.onToggleCollapseGroup(gid)}
                className="px-2.5 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-semibold hover:bg-[var(--brand)] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                Genişlet
              </button>
            </div>
          )
        })}

        {/* 4. BOARD OBJECTS */}
        {renderObjects.map((obj) => {
          const isSel = selectedSet.has(obj.id)
          const remoteSelectors = props.presence.filter(
            (p) => p.userId !== props.currentUserId && p.selectedObjectIds.includes(obj.id)
          )
          const dimmed = focusedIds !== null && !focusedIds.has(obj.id)
          const hiddenChildCount =
            obj.type === "mindmap_node" ? getDescendantIds(obj.id, props.objects).length : 0

          return (
            <div
              key={obj.id}
              data-wb-object={obj.id}
              style={{
                left: obj.x,
                top: obj.y,
                width: obj.width,
                height: obj.height,
                zIndex: isSel ? Math.max(obj.zIndex, 40) : obj.zIndex,
                transform: obj.rotation ? `rotate(${obj.rotation}deg)` : undefined,
                opacity: dimmed ? 0.2 : 1,
              }}
              className={`absolute pointer-events-auto group/obj transition-opacity ${
                isSel ? "ring-2 ring-[var(--brand)] ring-offset-2 rounded-[16px]" : ""
              } ${connectStartId === obj.id ? "ring-2 ring-[var(--ok-fill)] ring-offset-2" : ""}`}
              onMouseDown={(e) => handleObjectMouseDown(e, obj)}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (!selectedSet.has(obj.id)) props.onSelectObjects([obj.id])
                setContextMenu({ x: e.clientX, y: e.clientY, objectId: obj.id })
              }}
            >
              <ObjectRenderer
                obj={obj}
                tags={props.tags}
                isSelected={isSel}
                isEditing={editingId === obj.id}
                readOnly={props.readOnly}
                hiddenChildCount={hiddenChildCount}
                commentCount={commentCountByObj.get(obj.id) || 0}
                onStartEdit={setEditingId}
                onEndEdit={() => setEditingId(null)}
                onUpdateObject={props.onUpdateSingleObject}
                onAddMindMapChild={props.onAddMindMapChild}
                onToggleCollapseMindMap={props.onToggleCollapseMindMap}
                onQuickConvertTask={props.onQuickConvertTask}
                onConvertChecklistToTasks={props.onConvertChecklistToTasks}
              />

              {/* Uzak kullanıcı seçim çerçevesi */}
              {remoteSelectors.length > 0 && (
                <div
                  style={{ borderColor: remoteSelectors[0].color }}
                  className="pointer-events-none absolute -inset-1 rounded-[18px] border-2"
                >
                  <span
                    style={{ backgroundColor: remoteSelectors[0].color }}
                    className="absolute -top-5 left-0 px-1.5 py-0.5 rounded text-[9px] text-white font-semibold whitespace-nowrap"
                  >
                    {remoteSelectors[0].fullName}
                  </span>
                </div>
              )}

              {/* Hover Bağlantı Portları (sürükleyerek bağlantı oluşturma) */}
              {!props.readOnly && obj.type !== "drawing" && (
                <>
                  {(
                    [
                      { side: "top" as const, cls: "-top-2 left-1/2 -translate-x-1/2", sx: obj.x + obj.width / 2, sy: obj.y },
                      { side: "right" as const, cls: "-right-2 top-1/2 -translate-y-1/2", sx: obj.x + obj.width, sy: obj.y + obj.height / 2 },
                      { side: "bottom" as const, cls: "-bottom-2 left-1/2 -translate-x-1/2", sx: obj.x + obj.width / 2, sy: obj.y + obj.height },
                      { side: "left" as const, cls: "-left-2 top-1/2 -translate-y-1/2", sx: obj.x, sy: obj.y + obj.height / 2 },
                    ]
                  ).map((port) => (
                    <div
                      key={port.side}
                      title="Sürükleyerek başka nesneye bağla"
                      onMouseDown={(e) => {
                        e.stopPropagation()
                        setDrag({
                          kind: "connect",
                          sourceObjectId: obj.id,
                          sourceAnchor: port.side,
                          startX: port.sx,
                          startY: port.sy,
                          curX: port.sx,
                          curY: port.sy,
                        })
                      }}
                      className={`absolute ${port.cls} size-3.5 rounded-full bg-white border-2 border-[var(--brand)] opacity-0 group-hover/obj:opacity-100 hover:scale-125 transition-all cursor-crosshair z-30 shadow-xs`}
                    />
                  ))}
                </>
              )}

              {/* 8 Boyutlandırma Tutamacı + Döndürme Tutamacı (Tek seçili nesne) */}
              {isSel && props.selectedObjectIds.length === 1 && !props.readOnly && !obj.locked && (
                <>
                  {(
                    [
                      { h: "nw" as const, cls: "-top-1.5 -left-1.5 cursor-nw-resize" },
                      { h: "ne" as const, cls: "-top-1.5 -right-1.5 cursor-ne-resize" },
                      { h: "se" as const, cls: "-bottom-1.5 -right-1.5 cursor-se-resize" },
                      { h: "sw" as const, cls: "-bottom-1.5 -left-1.5 cursor-sw-resize" },
                      { h: "n" as const, cls: "-top-1.5 left-1/2 -translate-x-1/2 cursor-n-resize" },
                      { h: "s" as const, cls: "-bottom-1.5 left-1/2 -translate-x-1/2 cursor-s-resize" },
                      { h: "e" as const, cls: "top-1/2 -right-1.5 -translate-y-1/2 cursor-e-resize" },
                      { h: "w" as const, cls: "top-1/2 -left-1.5 -translate-y-1/2 cursor-w-resize" },
                    ]
                  ).map((item) => (
                    <div
                      key={item.h}
                      onMouseDown={(e) => {
                        e.stopPropagation()
                        const rect = containerRef.current?.getBoundingClientRect()
                        if (!rect) return
                        const w = screenToWorld(e.clientX, e.clientY, props.viewport, rect)
                        setDrag({
                          kind: "resize_object",
                          objectId: obj.id,
                          handle: item.h,
                          startWx: w.x,
                          startWy: w.y,
                          orig: { x: obj.x, y: obj.y, width: obj.width, height: obj.height },
                        })
                      }}
                      className={`absolute ${item.cls} size-3 rounded-sm bg-white border-2 border-[var(--brand)] z-40 shadow-xs`}
                    />
                  ))}
                  {/* Rotation handle */}
                  <div
                    title="Döndür (Shift: 15° adımla)"
                    onMouseDown={(e) => {
                      e.stopPropagation()
                      setDrag({
                        kind: "rotate_object",
                        objectId: obj.id,
                        cx: obj.x + obj.width / 2,
                        cy: obj.y + obj.height / 2,
                      })
                    }}
                    className="absolute -top-8 left-1/2 -translate-x-1/2 size-5 rounded-full bg-white border border-[var(--brand-line)] text-[var(--brand)] flex items-center justify-center cursor-grab shadow-xs z-40 hover:bg-[var(--brand)] hover:text-white"
                  >
                    <RotateCw className="w-3 h-3" />
                  </div>
                </>
              )}
            </div>
          )
        })}

        {/* 5. MARQUEE SELECTION RECT */}
        {drag?.kind === "marquee" && (() => {
          const r = normalizeRect(drag.startWx, drag.startWy, drag.curWx, drag.curWy)
          return (
            <div
              style={{ left: r.x, top: r.y, width: r.width, height: r.height, zIndex: 90 }}
              className="absolute border-2 border-[var(--brand)] bg-[var(--brand)]/10 rounded-md pointer-events-none"
            />
          )
        })()}

        {/* 6. LIVE REMOTE COLLABORATOR CURSORS */}
        {props.presence
          .filter((p) => p.userId !== props.currentUserId && p.isOnline)
          .map((p) => (
            <div
              key={p.userId}
              style={{ left: p.cursorX, top: p.cursorY, zIndex: 100 }}
              className="absolute pointer-events-none transition-all duration-100 flex items-start gap-1"
            >
              <MousePointer
                className="w-4 h-4 -rotate-12 drop-shadow-xs"
                style={{ color: p.color, fill: p.color }}
              />
              <span
                style={{ backgroundColor: p.color }}
                className="px-2 py-0.5 rounded-full text-[10px] font-semibold text-white whitespace-nowrap shadow-xs mt-2"
              >
                {p.fullName}
              </span>
            </div>
          ))}
      </div>

      {/* ── FLOATING MULTI-SELECTION BULK TOOLBAR ── */}
      {!props.readOnly && props.selectedObjectIds.length >= 2 && (
        <div
          onMouseDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-white/95 backdrop-blur-xl border border-[var(--line)] rounded-full px-3 py-1.5 shadow-lg flex items-center gap-1.5 flex-wrap max-w-[92%]"
        >
          <span className="text-[11px] font-semibold text-[var(--brand)] px-1.5 tabular-nums">
            {props.selectedObjectIds.length} seçili
          </span>
          <span className="h-4 w-px bg-[var(--line)]" />

          {/* Toplu Renk */}
          <div className="flex items-center gap-1 px-1">
            {WHITEBOARD_COLOR_SWATCHES.slice(0, 6).map((sw) => (
              <button
                key={sw.name}
                type="button"
                title={`Renk uygula: ${sw.name}`}
                onClick={() => props.onBulkColorSelection(sw.bg, sw.border, sw.text)}
                style={{ backgroundColor: sw.bg, borderColor: sw.border }}
                className="size-4 rounded-full border hover:scale-110 transition-transform cursor-pointer"
              />
            ))}
          </div>
          <span className="h-4 w-px bg-[var(--line)]" />

          {/* Toplu Hizalama */}
          <button type="button" title="Sola Hizala" onClick={() => props.onAlignSelection("left")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignStartVertical className="w-3.5 h-3.5" /></button>
          <button type="button" title="Yatay Ortala" onClick={() => props.onAlignSelection("center")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignCenterVertical className="w-3.5 h-3.5" /></button>
          <button type="button" title="Sağa Hizala" onClick={() => props.onAlignSelection("right")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignEndVertical className="w-3.5 h-3.5" /></button>
          <button type="button" title="Üste Hizala" onClick={() => props.onAlignSelection("top")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignStartHorizontal className="w-3.5 h-3.5" /></button>
          <button type="button" title="Dikey Ortala" onClick={() => props.onAlignSelection("middle")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignCenterHorizontal className="w-3.5 h-3.5" /></button>
          <button type="button" title="Alta Hizala" onClick={() => props.onAlignSelection("bottom")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignEndHorizontal className="w-3.5 h-3.5" /></button>
          <span className="h-4 w-px bg-[var(--line)]" />

          {/* Dağıtma & Otomatik Düzenleme & Eşit Boyut */}
          <button type="button" title="Yatay Eşit Dağıt" onClick={() => props.onDistributeSelection("horizontal")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignHorizontalDistributeCenter className="w-3.5 h-3.5" /></button>
          <button type="button" title="Dikey Eşit Dağıt" onClick={() => props.onDistributeSelection("vertical")} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><AlignVerticalDistributeCenter className="w-3.5 h-3.5" /></button>
          <button type="button" title="Otomatik Düzenle (Izgara)" onClick={props.onAutoArrangeSelection} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><Grid className="w-3.5 h-3.5" /></button>
          <button type="button" title="Aynı Boyuta Eşitle" onClick={props.onBulkUniformSize} className="px-2 py-1 rounded-lg text-[10.5px] font-medium hover:bg-[var(--muted-bg)] cursor-pointer">Boyut Eşitle</button>
          <span className="h-4 w-px bg-[var(--line)]" />

          {/* Grup / Daralt / Kilitle / Çoğalt / Sil */}
          {!hasGroupSelected ? (
            <button type="button" title="Grupla (Ctrl+G)" onClick={props.onGroupSelection} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><Group className="w-3.5 h-3.5" /></button>
          ) : (
            <>
              <button type="button" title="Gruptan Çıkar" onClick={props.onUngroupSelection} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><Ungroup className="w-3.5 h-3.5" /></button>
              {firstSelectedGroupId && (
                <button type="button" title="Grubu Tek Karta Daralt" onClick={() => props.onToggleCollapseGroup(firstSelectedGroupId)} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><FoldVertical className="w-3.5 h-3.5" /></button>
              )}
            </>
          )}
          <button type="button" title="Kilitle / Kilidi Aç" onClick={props.onToggleLockSelection} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><Lock className="w-3.5 h-3.5" /></button>
          <button type="button" title="Çoğalt (Ctrl+D)" onClick={props.onDuplicateSelection} className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer"><Copy className="w-3.5 h-3.5" /></button>
          <button type="button" title="Sil (Delete)" onClick={props.onDeleteSelection} className="p-1.5 rounded-lg hover:bg-[var(--bad-soft)] text-[var(--bad)] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* ── RIGHT-CLICK CONTEXT MENU ── */}
      {contextMenu && (
        <div
          style={{ left: Math.min(contextMenu.x, window.innerWidth - 220), top: Math.min(contextMenu.y, window.innerHeight - 280) }}
          onMouseDown={(e) => e.stopPropagation()}
          className="fixed z-50 w-52 bg-white border border-[var(--line)] rounded-xl shadow-xl py-1.5 text-xs text-[var(--text)]"
        >
          {props.selectedObjectIds.length > 0 && !props.readOnly && (
            <>
              <button type="button" onClick={() => { props.onDuplicateSelection(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--brand-soft)] flex items-center gap-2 cursor-pointer">
                <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Çoğalt (Ctrl+D)
              </button>
              <button type="button" onClick={() => { props.onOpenErpTab(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--brand-soft)] flex items-center gap-2 cursor-pointer text-[var(--brand)] font-medium">
                <Link2 className="w-3.5 h-3.5" /> ERP Kaydına Bağla / Görev Oluştur
              </button>
              <button type="button" onClick={() => { props.onOpenCopyToBoard(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--brand-soft)] flex items-center gap-2 cursor-pointer">
                <Copy className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Başka Panoya Kopyala
              </button>
              <div className="my-1 border-t border-[var(--line-soft)]" />
              <button type="button" onClick={() => { props.onBringFront(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--muted-bg)] cursor-pointer">
                Öne Getir
              </button>
              <button type="button" onClick={() => { props.onSendBack(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--muted-bg)] cursor-pointer">
                Arkaya Gönder
              </button>
              <button type="button" onClick={() => { props.onToggleLockSelection(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--muted-bg)] flex items-center gap-2 cursor-pointer">
                <Unlock className="w-3.5 h-3.5 text-[var(--text-muted)]" /> Kilitle / Kilidi Aç
              </button>
              <div className="my-1 border-t border-[var(--line-soft)]" />
              <button type="button" onClick={() => { props.onDeleteSelection(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--bad-soft)] text-[var(--bad)] flex items-center gap-2 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Sil
              </button>
            </>
          )}
          {props.selectedFrameId && !props.readOnly && (
            <button type="button" onClick={() => { props.onOpenCopyToBoard(); setContextMenu(null) }} className="w-full px-3 py-1.5 text-left hover:bg-[var(--brand-soft)] flex items-center gap-2 cursor-pointer">
              <Copy className="w-3.5 h-3.5 text-[var(--brand)]" /> Çerçeveyi Başka Panoya Kopyala
            </button>
          )}
          {props.selectedObjectIds.length === 0 && !props.selectedFrameId && (
            <div className="px-3 py-1.5 text-[11px] text-[var(--text-muted)]">
              Boş alan — yeni nesne için sol araç çubuğunu veya Ctrl+K komut paletini kullanın.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
