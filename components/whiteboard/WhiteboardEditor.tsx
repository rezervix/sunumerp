"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Command,
  Compass,
  Download,
  Eye,
  FileUp,
  Focus,
  Frame,
  GitBranch,
  Grid3X3,
  Hand,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Link2,
  Loader2,
  Map as MapIcon,
  Maximize,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Pencil,
  Play,
  Redo2,
  RefreshCw,
  Search,
  Settings,
  Shapes,
  Share2,
  SlidersHorizontal,
  SquareDashed,
  Star,
  StickyNote,
  Table2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react"
import { toast } from "sonner"
import {
  alignObjects,
  autoArrangeObjects,
  distributeObjects,
  type AlignMode,
} from "@/lib/whiteboard/alignment"
import {
  BOARD_VISIBILITY_LABELS,
  DEFAULT_BOARD_SETTINGS,
  DEFAULT_SHAPE_STYLE,
  DEFAULT_STICKY_STYLE,
  SHAPE_CATALOG,
} from "@/lib/whiteboard/constants"
import { HistoryManager } from "@/lib/whiteboard/history"
import {
  addMindMapChild,
  createMindMapRoot,
  getMindMapRootId,
  layoutMindMapTree,
  reorderMindMapSibling,
  reparentMindMapNode,
} from "@/lib/whiteboard/mindmap"
import {
  bringToFront,
  cloneObjectsWithConnections,
  computeSelectionBounds,
  sendToBack,
} from "@/lib/whiteboard/selection"
import { instantiateTemplateBlueprint } from "@/lib/whiteboard/templateCatalog"
import {
  clampZoom,
  computeContentBounds,
  fitBoundsToViewport,
} from "@/lib/whiteboard/viewport"
import type {
  Board,
  BoardComment,
  BoardConnection,
  BoardErpLink,
  BoardFrame,
  BoardHistory,
  BoardLayer,
  BoardMember,
  BoardObject,
  BoardPermission,
  BoardPresence,
  BoardTag,
  BoardTemplate,
  BoardVersion,
  ConnectorAnchorSide,
  EffectiveBoardPermissions,
  MindMapDirection,
  ShapeKind,
  ToolMode,
  ViewportState,
} from "@/lib/whiteboard/types"
import { CanvasStage } from "./CanvasStage"
import { InspectorPanel, type WhiteboardMetaLookups } from "./InspectorPanel"
import { LayersPanel } from "./LayersPanel"
import { Minimap } from "./Minimap"
import {
  CommandPaletteModal,
  ExportAndCopyModal,
  PresentationControlBar,
  SharePermissionsModal,
  TemplateGalleryModal,
  VersionHistoryModal,
  type CommandAction,
} from "./BoardModals"

type SaveState = "saved" | "saving" | "unsaved" | "error"

export function WhiteboardEditor({ boardId }: { boardId: string }) {
  const router = useRouter()
  const clientIdRef = useRef(`cli-${Math.random().toString(36).slice(2, 9)}`)
  const historyRef = useRef(new HistoryManager(90))
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)

  // Core hydrated state
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [objects, setObjects] = useState<BoardObject[]>([])
  const [connections, setConnections] = useState<BoardConnection[]>([])
  const [frames, setFrames] = useState<BoardFrame[]>([])
  const [layers, setLayers] = useState<BoardLayer[]>([])
  const [comments, setComments] = useState<BoardComment[]>([])
  const [tags, setTags] = useState<BoardTag[]>([])
  const [members, setMembers] = useState<BoardMember[]>([])
  const [permissions, setPermissions] = useState<BoardPermission[]>([])
  const [versions, setVersions] = useState<Array<Omit<BoardVersion, "snapshot">>>([])
  const [historyLogs, setHistoryLogs] = useState<BoardHistory[]>([])
  const [erpLinks, setErpLinks] = useState<BoardErpLink[]>([])
  const [presence, setPresence] = useState<BoardPresence[]>([])
  const [effPerms, setEffPerms] = useState<EffectiveBoardPermissions | null>(null)
  const [meta, setMeta] = useState<WhiteboardMetaLookups | null>(null)
  const [allBoards, setAllBoards] = useState<Board[]>([])

  // Viewport & layout UI states
  const [viewport, setViewport] = useState<ViewportState>({ x: 60, y: 40, zoom: 0.9 })
  const [containerSize, setContainerSize] = useState({ width: 1200, height: 760 })
  const [tool, setTool] = useState<ToolMode>("select")
  const [activeShapeKind, setActiveShapeKind] = useState<ShapeKind>("rounded_rectangle")
  const [shapesMenuOpen, setShapesMenuOpen] = useState(false)
  const [spaceHeld, setSpaceHeld] = useState(false)
  const [activeLayerId, setActiveLayerId] = useState<string>("")
  const [selectedObjectIds, setSelectedObjectIds] = useState<string[]>([])
  const [selectedFrameId, setSelectedFrameId] = useState<string | null>(null)
  const [selectedConnectionId, setSelectedConnectionId] = useState<string | null>(null)
  const [clipboard, setClipboard] = useState<{ objects: BoardObject[]; connections: BoardConnection[] } | null>(null)

  // Panels & Modals
  const [leftRailCollapsed, setLeftRailCollapsed] = useState(false)
  const [layersOpen, setLayersOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [inspectorTab, setInspectorTab] = useState<"properties" | "erp" | "comments" | "info">("properties")
  const [minimapOpen, setMinimapOpen] = useState(true)
  const [minimapCorner, setMinimapCorner] = useState<"bottom-right" | "bottom-left" | "top-right">("bottom-right")
  const [commandOpen, setCommandOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [versionsOpen, setVersionsOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportInitialSection, setExportInitialSection] = useState<"export" | "copy">("export")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [historyPopoverOpen, setHistoryPopoverOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [focusMode, setFocusMode] = useState(false)
  const [presentationMode, setPresentationMode] = useState(false)
  const [activeSlideIndex, setActiveSlideIndex] = useState(0)

  // Save / Sync Queue
  const [saveState, setSaveState] = useState<SaveState>("saved")
  const [sseConnected, setSseConnected] = useState(false)
  const [historyTick, setHistoryTick] = useState(0)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingDiffRef = useRef<{
    upsertObjects: Map<string, BoardObject>
    deleteObjectIds: Set<string>
    upsertConnections: Map<string, BoardConnection>
    deleteConnectionIds: Set<string>
    upsertFrames: Map<string, BoardFrame>
    deleteFrameIds: Set<string>
    upsertLayers: Map<string, BoardLayer>
    deleteLayerIds: Set<string>
    upsertTags: Map<string, BoardTag>
    summary?: string
  }>({
    upsertObjects: new Map(),
    deleteObjectIds: new Set(),
    upsertConnections: new Map(),
    deleteConnectionIds: new Set(),
    upsertFrames: new Map(),
    deleteFrameIds: new Set(),
    upsertLayers: new Map(),
    deleteLayerIds: new Set(),
    upsertTags: new Map(),
  })

  const boardRef = useRef(board)
  boardRef.current = board
  const objectsRef = useRef(objects)
  objectsRef.current = objects
  const connectionsRef = useRef(connections)
  connectionsRef.current = connections
  const framesRef = useRef(frames)
  framesRef.current = frames
  const layersRef = useRef(layers)
  layersRef.current = layers

  const readOnly = presentationMode || !(effPerms?.canEdit ?? false)

  // ── LOAD HYDRATED BOARD + META ───────────────────────────────────────────
  const loadBoard = useCallback(async (resetHistory = false) => {
    try {
      const [boardRes, metaRes, listRes] = await Promise.all([
        fetch(`/api/whiteboards/${boardId}`),
        fetch("/api/whiteboards/meta"),
        fetch("/api/whiteboards"),
      ])
      if (!boardRes.ok) {
        const err = await boardRes.json().catch(() => ({}))
        setLoadError(err.error || "Pano yüklenemedi.")
        setLoading(false)
        return
      }
      const payload = await boardRes.json()
      setBoard(payload.board)
      setObjects(payload.objects || [])
      setConnections(payload.connections || [])
      setFrames(payload.frames || [])
      setLayers(payload.layers || [])
      setComments(payload.comments || [])
      setTags(payload.tags || [])
      setMembers(payload.members || [])
      setPermissions(payload.permissions || [])
      setVersions(payload.versions || [])
      setHistoryLogs(payload.history || [])
      setErpLinks(payload.erpLinks || [])
      setPresence(payload.presence || [])
      setEffPerms(payload.effectivePermissions)
      setActiveLayerId((prev) => prev || payload.layers?.[0]?.id || "layer-default")

      if (payload.board?.settings?.minimapCorner) {
        setMinimapCorner(payload.board.settings.minimapCorner)
      }
      if (resetHistory) {
        if (payload.board?.settings?.defaultViewport) {
          setViewport(payload.board.settings.defaultViewport)
        }
        historyRef.current.reset(
          {
            objects: payload.objects || [],
            connections: payload.connections || [],
            frames: payload.frames || [],
            layers: payload.layers || [],
          },
          "Pano açıldı"
        )
        setHistoryTick((t) => t + 1)
      }

      if (metaRes.ok) setMeta(await metaRes.json())
      if (listRes.ok) {
        const lj = await listRes.json()
        setAllBoards(lj.data || [])
      }
      setLoadError(null)
    } catch {
      setLoadError("Sunucu bağlantısı kurulamadı.")
    } finally {
      setLoading(false)
    }
  }, [boardId])

  useEffect(() => {
    setLoading(true)
    loadBoard(true)
  }, [loadBoard])

  // ── DEBOUNCED ATOMIC AUTO-SAVE ───────────────────────────────────────────
  const flushSave = useCallback(async () => {
    const b = boardRef.current
    if (!b || !(effPerms?.canEdit)) return
    const p = pendingDiffRef.current
    const hasChanges =
      p.upsertObjects.size > 0 ||
      p.deleteObjectIds.size > 0 ||
      p.upsertConnections.size > 0 ||
      p.deleteConnectionIds.size > 0 ||
      p.upsertFrames.size > 0 ||
      p.deleteFrameIds.size > 0 ||
      p.upsertLayers.size > 0 ||
      p.deleteLayerIds.size > 0 ||
      p.upsertTags.size > 0

    if (!hasChanges) {
      setSaveState("saved")
      return
    }

    const payload = {
      baseRevision: b.revision,
      clientId: clientIdRef.current,
      summary: p.summary,
      upsertObjects: Array.from(p.upsertObjects.values()),
      deleteObjectIds: Array.from(p.deleteObjectIds),
      upsertConnections: Array.from(p.upsertConnections.values()),
      deleteConnectionIds: Array.from(p.deleteConnectionIds),
      upsertFrames: Array.from(p.upsertFrames.values()),
      deleteFrameIds: Array.from(p.deleteFrameIds),
      upsertLayers: Array.from(p.upsertLayers.values()),
      deleteLayerIds: Array.from(p.deleteLayerIds),
      upsertTags: Array.from(p.upsertTags.values()),
    }

    // Clear queue optimistically before network call (if error, restore!)
    const backupQueue = {
      upsertObjects: new Map(p.upsertObjects),
      deleteObjectIds: new Set(p.deleteObjectIds),
      upsertConnections: new Map(p.upsertConnections),
      deleteConnectionIds: new Set(p.deleteConnectionIds),
      upsertFrames: new Map(p.upsertFrames),
      deleteFrameIds: new Set(p.deleteFrameIds),
      upsertLayers: new Map(p.upsertLayers),
      deleteLayerIds: new Set(p.deleteLayerIds),
      upsertTags: new Map(p.upsertTags),
      summary: p.summary,
    }
    p.upsertObjects.clear()
    p.deleteObjectIds.clear()
    p.upsertConnections.clear()
    p.deleteConnectionIds.clear()
    p.upsertFrames.clear()
    p.deleteFrameIds.clear()
    p.upsertLayers.clear()
    p.deleteLayerIds.clear()
    p.upsertTags.clear()
    p.summary = undefined

    setSaveState("saving")
    try {
      const res = await fetch(`/api/whiteboards/${boardId}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      if (!res.ok) throw new Error("Save failed")
      const result = await res.json()
      setBoard((prev) => (prev ? { ...prev, revision: result.revision, updatedAt: result.savedAt } : prev))
      if (Array.isArray(result.conflicts) && result.conflicts.length > 0) {
        toast.info(`Eşzamanlı düzenleme tespit edildi: ${result.conflicts.length} nesne veri kaybetmeden birleştirildi.`)
        await loadBoard(false)
      }
      setSaveState("saved")
    } catch {
      // Restore pending changes so nothing is lost!
      for (const [k, v] of backupQueue.upsertObjects) p.upsertObjects.set(k, v)
      for (const k of backupQueue.deleteObjectIds) p.deleteObjectIds.add(k)
      for (const [k, v] of backupQueue.upsertConnections) p.upsertConnections.set(k, v)
      for (const k of backupQueue.deleteConnectionIds) p.deleteConnectionIds.add(k)
      for (const [k, v] of backupQueue.upsertFrames) p.upsertFrames.set(k, v)
      for (const k of backupQueue.deleteFrameIds) p.deleteFrameIds.add(k)
      for (const [k, v] of backupQueue.upsertLayers) p.upsertLayers.set(k, v)
      for (const k of backupQueue.deleteLayerIds) p.deleteLayerIds.add(k)
      for (const [k, v] of backupQueue.upsertTags) p.upsertTags.set(k, v)
      p.summary = backupQueue.summary
      setSaveState("error")
    }
  }, [boardId, effPerms?.canEdit, loadBoard])

  const scheduleSave = useCallback(
    (summary?: string) => {
      if (summary) pendingDiffRef.current.summary = summary
      setSaveState("unsaved")
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        flushSave()
      }, 480)
    },
    [flushSave]
  )

  // Unsaved changes browser warning
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (saveState === "unsaved" || saveState === "saving" || saveState === "error") {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [saveState])

  // ── REAL-TIME SSE STREAM & PRESENCE HEARTBEAT ────────────────────────────
  useEffect(() => {
    if (!boardId) return
    const es = new EventSource(`/api/whiteboards/${boardId}/sse`)

    es.addEventListener("connected", (e: any) => {
      setSseConnected(true)
      try {
        const d = JSON.parse(e.data)
        if (Array.isArray(d.presence)) setPresence(d.presence)
      } catch {}
    })

    es.addEventListener("presence", (e: any) => {
      try {
        const d = JSON.parse(e.data)
        if (Array.isArray(d.presence)) setPresence(d.presence)
      } catch {}
    })

    es.addEventListener("board_synced", (e: any) => {
      try {
        const d = JSON.parse(e.data)
        if (d.clientId === clientIdRef.current) return // Kendi güncellememiz
        if (Array.isArray(d.upsertObjects) && d.upsertObjects.length > 0) {
          setObjects((prev) => {
            const map = new Map(prev.map((o) => [o.id, o]))
            for (const u of d.upsertObjects) map.set(u.id, { ...map.get(u.id), ...u })
            return Array.from(map.values())
          })
        }
        if (Array.isArray(d.deleteObjectIds) && d.deleteObjectIds.length > 0) {
          const del = new Set(d.deleteObjectIds)
          setObjects((prev) => prev.filter((o) => !del.has(o.id)))
        }
        if (Array.isArray(d.upsertConnections) && d.upsertConnections.length > 0) {
          setConnections((prev) => {
            const map = new Map(prev.map((c) => [c.id, c]))
            for (const u of d.upsertConnections) map.set(u.id, u)
            return Array.from(map.values())
          })
        }
        if (Array.isArray(d.deleteConnectionIds) && d.deleteConnectionIds.length > 0) {
          const del = new Set(d.deleteConnectionIds)
          setConnections((prev) => prev.filter((c) => !del.has(c.id)))
        }
        if (Array.isArray(d.upsertFrames) && d.upsertFrames.length > 0) {
          setFrames((prev) => {
            const map = new Map(prev.map((f) => [f.id, f]))
            for (const u of d.upsertFrames) map.set(u.id, u)
            return Array.from(map.values())
          })
        }
        if (Array.isArray(d.deleteFrameIds) && d.deleteFrameIds.length > 0) {
          const del = new Set(d.deleteFrameIds)
          setFrames((prev) => prev.filter((f) => !del.has(f.id)))
        }
        if (typeof d.revision === "number") {
          setBoard((prev) => (prev ? { ...prev, revision: d.revision } : prev))
        }
      } catch {}
    })

    es.addEventListener("comment_updated", () => {
      fetch(`/api/whiteboards/${boardId}/comments`)
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.data) setComments(j.data)
        })
        .catch(() => {})
    })

    es.addEventListener("erp_synced", () => {
      loadBoard(false)
    })

    es.addEventListener("version_restored", () => {
      toast.info("Pano başka bir oturumda önceki bir sürüme geri yüklendi, güncelleniyor...")
      loadBoard(false)
    })

    es.onerror = () => {
      setSseConnected(false)
    }

    return () => {
      es.close()
      fetch(`/api/whiteboards/${boardId}/presence`, { method: "DELETE" }).catch(() => {})
    }
  }, [boardId, loadBoard])

  // Throttled Presence Cursor Heartbeat
  const cursorPosRef = useRef({ x: 300, y: 200 })
  const lastPresenceSentRef = useRef(0)
  const sendPresence = useCallback(
    (force = false) => {
      const now = Date.now()
      if (!force && now - lastPresenceSentRef.current < 1200) return
      lastPresenceSentRef.current = now
      fetch(`/api/whiteboards/${boardId}/presence`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cursorX: cursorPosRef.current.x,
          cursorY: cursorPosRef.current.y,
          selectedObjectIds,
          activeTool: tool,
        }),
      }).catch(() => {})
    },
    [boardId, selectedObjectIds, tool]
  )

  useEffect(() => {
    const iv = setInterval(() => sendPresence(true), 12_000)
    return () => clearInterval(iv)
  }, [sendPresence])

  // ── STATE COMMIT HELPERS (PUSHES HISTORY + QUEUES SYNC) ──────────────────
  const commitCanvasState = useCallback(
    (
      next: {
        objects?: BoardObject[]
        connections?: BoardConnection[]
        frames?: BoardFrame[]
        layers?: BoardLayer[]
      },
      label: string
    ) => {
      const nextObjs = next.objects ?? objectsRef.current
      const nextConns = next.connections ?? connectionsRef.current
      const nextFrames = next.frames ?? framesRef.current
      const nextLayers = next.layers ?? layersRef.current

      // Compute diff against current state
      if (next.objects) {
        const prevMap = new Map(objectsRef.current.map((o) => [o.id, o]))
        const nextMap = new Map(nextObjs.map((o) => [o.id, o]))
        for (const [id, o] of nextMap) {
          if (prevMap.get(id) !== o) {
            pendingDiffRef.current.upsertObjects.set(id, o)
            pendingDiffRef.current.deleteObjectIds.delete(id)
          }
        }
        for (const id of prevMap.keys()) {
          if (!nextMap.has(id)) {
            pendingDiffRef.current.deleteObjectIds.add(id)
            pendingDiffRef.current.upsertObjects.delete(id)
          }
        }
        setObjects(nextObjs)
      }

      if (next.connections) {
        const prevMap = new Map(connectionsRef.current.map((c) => [c.id, c]))
        const nextMap = new Map(nextConns.map((c) => [c.id, c]))
        for (const [id, c] of nextMap) {
          if (prevMap.get(id) !== c) {
            pendingDiffRef.current.upsertConnections.set(id, c)
            pendingDiffRef.current.deleteConnectionIds.delete(id)
          }
        }
        for (const id of prevMap.keys()) {
          if (!nextMap.has(id)) {
            pendingDiffRef.current.deleteConnectionIds.add(id)
            pendingDiffRef.current.upsertConnections.delete(id)
          }
        }
        setConnections(nextConns)
      }

      if (next.frames) {
        const prevMap = new Map(framesRef.current.map((f) => [f.id, f]))
        const nextMap = new Map(nextFrames.map((f) => [f.id, f]))
        for (const [id, f] of nextMap) {
          if (prevMap.get(id) !== f) {
            pendingDiffRef.current.upsertFrames.set(id, f)
            pendingDiffRef.current.deleteFrameIds.delete(id)
          }
        }
        for (const id of prevMap.keys()) {
          if (!nextMap.has(id)) {
            pendingDiffRef.current.deleteFrameIds.add(id)
            pendingDiffRef.current.upsertFrames.delete(id)
          }
        }
        setFrames(nextFrames)
      }

      if (next.layers) {
        const prevMap = new Map(layersRef.current.map((l) => [l.id, l]))
        const nextMap = new Map(nextLayers.map((l) => [l.id, l]))
        for (const [id, l] of nextMap) {
          if (prevMap.get(id) !== l) {
            pendingDiffRef.current.upsertLayers.set(id, l)
            pendingDiffRef.current.deleteLayerIds.delete(id)
          }
        }
        for (const id of prevMap.keys()) {
          if (!nextMap.has(id)) {
            pendingDiffRef.current.deleteLayerIds.add(id)
            pendingDiffRef.current.upsertLayers.delete(id)
          }
        }
        setLayers(nextLayers)
      }

      historyRef.current.push(
        { objects: nextObjs, connections: nextConns, frames: nextFrames, layers: nextLayers },
        label
      )
      setHistoryTick((t) => t + 1)
      scheduleSave(label)
    },
    [scheduleSave]
  )

  const handleUndo = useCallback(() => {
    if (readOnly) return
    const res = historyRef.current.undo()
    if (!res) return
    const snap = res.snapshot
    // Queue full reconciliation
    const prevObjIds = new Set(objectsRef.current.map((o) => o.id))
    const snapObjIds = new Set(snap.objects.map((o) => o.id))
    for (const o of snap.objects) {
      pendingDiffRef.current.upsertObjects.set(o.id, o)
      pendingDiffRef.current.deleteObjectIds.delete(o.id)
    }
    for (const id of prevObjIds) {
      if (!snapObjIds.has(id)) pendingDiffRef.current.deleteObjectIds.add(id)
    }
    const prevConnIds = new Set(connectionsRef.current.map((c) => c.id))
    const snapConnIds = new Set(snap.connections.map((c) => c.id))
    for (const c of snap.connections) {
      pendingDiffRef.current.upsertConnections.set(c.id, c)
      pendingDiffRef.current.deleteConnectionIds.delete(c.id)
    }
    for (const id of prevConnIds) {
      if (!snapConnIds.has(id)) pendingDiffRef.current.deleteConnectionIds.add(id)
    }
    for (const f of snap.frames) pendingDiffRef.current.upsertFrames.set(f.id, f)
    for (const l of snap.layers) pendingDiffRef.current.upsertLayers.set(l.id, l)

    setObjects(snap.objects)
    setConnections(snap.connections)
    setFrames(snap.frames)
    setLayers(snap.layers)
    setHistoryTick((t) => t + 1)
    scheduleSave(`Geri alındı: ${res.label}`)
  }, [readOnly, scheduleSave])

  const handleRedo = useCallback(() => {
    if (readOnly) return
    const res = historyRef.current.redo()
    if (!res) return
    const snap = res.snapshot
    for (const o of snap.objects) {
      pendingDiffRef.current.upsertObjects.set(o.id, o)
      pendingDiffRef.current.deleteObjectIds.delete(o.id)
    }
    for (const c of snap.connections) {
      pendingDiffRef.current.upsertConnections.set(c.id, c)
      pendingDiffRef.current.deleteConnectionIds.delete(c.id)
    }
    for (const f of snap.frames) pendingDiffRef.current.upsertFrames.set(f.id, f)
    for (const l of snap.layers) pendingDiffRef.current.upsertLayers.set(l.id, l)

    setObjects(snap.objects)
    setConnections(snap.connections)
    setFrames(snap.frames)
    setLayers(snap.layers)
    setHistoryTick((t) => t + 1)
    scheduleSave(`Yinelendi: ${res.label}`)
  }, [readOnly, scheduleSave])

  // ── OBJECT & FRAME CREATION ──────────────────────────────────────────────
  const getViewportCenterWorld = useCallback(() => {
    return {
      x: Math.round((containerSize.width / 2 - viewport.x) / viewport.zoom),
      y: Math.round((containerSize.height / 2 - viewport.y) / viewport.zoom),
    }
  }, [containerSize, viewport])

  const createObjectAt = useCallback(
    (kind: ToolMode, worldX: number, worldY: number, shapeOverride?: ShapeKind) => {
      if (readOnly || !board) return
      const now = new Date().toISOString()
      const uid = `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      const layerId = activeLayerId || layers[0]?.id || "layer-default"
      const maxZ = objects.reduce((m, o) => Math.max(m, o.zIndex || 0), 10)
      const userId = meta?.currentUser.id || "local-debug-user"

      if (kind === "frame" || kind === "section") {
        const newFrame: BoardFrame = {
          id: uid,
          boardId: board.id,
          title: kind === "section" ? `Bölüm ${frames.length + 1}` : `Çerçeve ${frames.length + 1}`,
          sectionType: kind === "section" ? "section" : "frame",
          description: "",
          x: Math.round(worldX - 240),
          y: Math.round(worldY - 160),
          width: 520,
          height: 360,
          color: "#FFFFFF",
          borderColor: "#BBD7FD",
          headerBg: "#EEF5FF",
          zIndex: 0,
          layerId,
          orderIndex: frames.length,
          locked: false,
          hidden: false,
          collapsed: false,
          version: 1,
          createdById: userId,
          createdAt: now,
          updatedAt: now,
        }
        commitCanvasState({ frames: [...frames, newFrame] }, "Yeni çerçeve oluşturuldu")
        setSelectedFrameId(newFrame.id)
        setSelectedObjectIds([])
        setTool("select")
        return
      }

      if (kind === "mindmap") {
        const root = createMindMapRoot({
          boardId: board.id,
          layerId,
          userId,
          x: worldX - 120,
          y: worldY - 38,
          title: "Yeni Zihin Haritası",
          zIndex: maxZ + 1,
        })
        commitCanvasState({ objects: [...objects, root] }, "Zihin haritası oluşturuldu")
        setSelectedObjectIds([root.id])
        setTool("select")
        return
      }

      let newObj: BoardObject
      if (kind === "sticky") {
        newObj = {
          id: uid,
          boardId: board.id,
          type: "sticky",
          x: Math.round(worldX - 110),
          y: Math.round(worldY - 75),
          width: 220,
          height: 150,
          rotation: 0,
          zIndex: maxZ + 1,
          layerId,
          frameId: null,
          groupId: null,
          parentNodeId: null,
          side: null,
          collapsed: false,
          locked: false,
          hidden: false,
          style: { ...DEFAULT_STICKY_STYLE },
          content: { title: "Yeni Not", text: "Not içeriğini düzenlemek için çift tıklayın...", category: "Genel", priority: "medium" },
          tagIds: [],
          version: 1,
          createdById: userId,
          updatedById: userId,
          createdAt: now,
          updatedAt: now,
        }
      } else if (kind === "text") {
        newObj = {
          id: uid,
          boardId: board.id,
          type: "text",
          x: Math.round(worldX - 100),
          y: Math.round(worldY - 24),
          width: 220,
          height: 54,
          rotation: 0,
          zIndex: maxZ + 1,
          layerId,
          frameId: null,
          groupId: null,
          parentNodeId: null,
          side: null,
          collapsed: false,
          locked: false,
          hidden: false,
          style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "transparent", borderWidth: 0, fontSize: 18, fontWeight: "semibold", textAlign: "left" },
          content: { title: "Başlık Metni", text: "Başlık Metni" },
          tagIds: [],
          version: 1,
          createdById: userId,
          updatedById: userId,
          createdAt: now,
          updatedAt: now,
        }
      } else if (kind === "table") {
        newObj = {
          id: uid,
          boardId: board.id,
          type: "table",
          x: Math.round(worldX - 210),
          y: Math.round(worldY - 110),
          width: 420,
          height: 220,
          rotation: 0,
          zIndex: maxZ + 1,
          layerId,
          frameId: null,
          groupId: null,
          parentNodeId: null,
          side: null,
          collapsed: false,
          locked: false,
          hidden: false,
          style: { ...DEFAULT_SHAPE_STYLE, borderColor: "#E3E8F0", borderWidth: 1, borderRadius: 14 },
          content: {
            title: "Yeni Tablo",
            tableData: {
              rows: 3,
              cols: 3,
              headerRow: true,
              cells: [
                [
                  { text: "Başlık 1", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
                  { text: "Başlık 2", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
                  { text: "Durum", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
                ],
                [{ text: "Madde 1" }, { text: "Açıklama" }, { text: "Planlandı" }],
                [{ text: "Madde 2" }, { text: "Açıklama" }, { text: "Devam Ediyor" }],
              ],
            },
          },
          tagIds: [],
          version: 1,
          createdById: userId,
          updatedById: userId,
          createdAt: now,
          updatedAt: now,
        }
      } else if (kind === "checklist") {
        newObj = {
          id: uid,
          boardId: board.id,
          type: "checklist",
          x: Math.round(worldX - 150),
          y: Math.round(worldY - 105),
          width: 300,
          height: 215,
          rotation: 0,
          zIndex: maxZ + 1,
          layerId,
          frameId: null,
          groupId: null,
          parentNodeId: null,
          side: null,
          collapsed: false,
          locked: false,
          hidden: false,
          style: { ...DEFAULT_SHAPE_STYLE, borderColor: "#BBD7FD", borderWidth: 1.5, borderRadius: 16 },
          content: {
            title: "Kontrol Listesi",
            priority: "medium",
            checklistItems: [
              { id: `${uid}-1`, text: "İlk adımın tamamlanması", done: false },
              { id: `${uid}-2`, text: "Ekip incelemesi ve onay", done: false },
            ],
          },
          tagIds: [],
          version: 1,
          createdById: userId,
          updatedById: userId,
          createdAt: now,
          updatedAt: now,
        }
      } else {
        // Shape
        const shKind = shapeOverride || activeShapeKind
        const spec = SHAPE_CATALOG.find((s) => s.kind === shKind) || SHAPE_CATALOG[1]
        newObj = {
          id: uid,
          boardId: board.id,
          type: "shape",
          x: Math.round(worldX - spec.defaultWidth / 2),
          y: Math.round(worldY - spec.defaultHeight / 2),
          width: spec.defaultWidth,
          height: spec.defaultHeight,
          rotation: 0,
          zIndex: maxZ + 1,
          layerId,
          frameId: null,
          groupId: null,
          parentNodeId: null,
          side: null,
          collapsed: false,
          locked: false,
          hidden: false,
          style: { ...DEFAULT_SHAPE_STYLE, shapeKind: shKind },
          content: { title: spec.label, text: spec.label },
          tagIds: [],
          version: 1,
          createdById: userId,
          updatedById: userId,
          createdAt: now,
          updatedAt: now,
        }
      }

      commitCanvasState({ objects: [...objects, newObj] }, `${newObj.content.title || "Nesne"} eklendi`)
      setSelectedObjectIds([newObj.id])
      setSelectedFrameId(null)
      setSelectedConnectionId(null)
      setTool("select")
    },
    [readOnly, board, activeLayerId, layers, objects, frames, meta, activeShapeKind, commitCanvasState]
  )

  // File / Image upload handler (stores real file via /api/whiteboards/[id]/attachments)
  const handleUploadFile = async (file: File, asImage: boolean) => {
    if (!board || readOnly) return
    const fd = new FormData()
    fd.append("file", file)
    const toastId = toast.loading("Dosya yükleniyor...")
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/attachments`, {
        method: "POST",
        body: fd,
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "Dosya yüklenemedi", { id: toastId })
        return
      }
      const att = json.data
      const center = getViewportCenterWorld()
      const now = new Date().toISOString()
      const uid = `wb-att-obj-${Date.now().toString(36)}`
      const isImg = asImage || String(att.mimeType || "").startsWith("image/")
      const obj: BoardObject = {
        id: uid,
        boardId: board.id,
        type: isImg ? "image" : "file",
        x: center.x - 140,
        y: center.y - 100,
        width: isImg ? 320 : 270,
        height: isImg ? 230 : 135,
        rotation: 0,
        zIndex: objects.reduce((m, o) => Math.max(m, o.zIndex || 0), 10) + 1,
        layerId: activeLayerId || layers[0]?.id || "layer-default",
        frameId: null,
        groupId: null,
        parentNodeId: null,
        side: null,
        collapsed: false,
        locked: false,
        hidden: false,
        style: { ...DEFAULT_SHAPE_STYLE, borderColor: "#BBD7FD", borderWidth: 1.5, borderRadius: 14 },
        content: {
          title: att.originalName,
          fileName: att.originalName,
          fileUrl: att.storageUrl,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          attachmentId: att.id,
          description: isImg ? "" : "Panoya eklenen doküman",
        },
        tagIds: [],
        version: 1,
        createdById: meta?.currentUser.id || "local-debug-user",
        updatedById: meta?.currentUser.id || "local-debug-user",
        createdAt: now,
        updatedAt: now,
      }
      commitCanvasState({ objects: [...objects, obj] }, `${att.originalName} eklendi`)
      setSelectedObjectIds([obj.id])
      toast.success("Dosya çalışma alanına eklendi", { id: toastId })
    } catch {
      toast.error("Dosya yükleme hatası", { id: toastId })
    }
  }

  // ── OBJECT / CONNECTION / FRAME / MINDMAP / LAYER ACTIONS ────────────────
  const handleUpdateSingleObject = useCallback(
    (id: string, patch: Partial<BoardObject>, label = "Nesne güncellendi") => {
      if (readOnly) return
      const now = new Date().toISOString()
      const next = objectsRef.current.map((o) =>
        o.id === id
          ? {
              ...o,
              ...patch,
              style: patch.style ? { ...o.style, ...patch.style } : o.style,
              content: patch.content ? { ...o.content, ...patch.content } : o.content,
              version: (o.version || 1) + 1,
              updatedAt: now,
            }
          : o
      )
      commitCanvasState({ objects: next }, label)
    },
    [readOnly, commitCanvasState]
  )

  const handleCreateConnection = useCallback(
    (
      sourceId: string,
      targetId: string,
      srcAnchor: ConnectorAnchorSide = "auto",
      tgtAnchor: ConnectorAnchorSide = "auto"
    ) => {
      if (readOnly || !board) return
      const now = new Date().toISOString()
      const newConn: BoardConnection = {
        id: `wb-conn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        boardId: board.id,
        sourceObjectId: sourceId,
        targetObjectId: targetId,
        sourceAnchor: srcAnchor,
        targetAnchor: tgtAnchor,
        lineType: "curved",
        startArrow: "none",
        endArrow: "arrow",
        bidirectional: false,
        label: "",
        color: "#1267E6",
        strokeWidth: 2,
        strokeStyle: "solid",
        isMindMapEdge: false,
        version: 1,
        createdById: meta?.currentUser.id || "local-debug-user",
        createdAt: now,
        updatedAt: now,
      }
      commitCanvasState({ connections: [...connectionsRef.current, newConn] }, "Bağlantı çizgisi eklendi")
      setSelectedConnectionId(newConn.id)
      setSelectedObjectIds([])
      setTool("select")
    },
    [readOnly, board, meta, commitCanvasState]
  )

  const handleCreateDrawingStroke = useCallback(
    (worldPoints: Array<{ x: number; y: number }>) => {
      if (readOnly || !board || worldPoints.length < 2) return
      const minX = Math.min(...worldPoints.map((p) => p.x))
      const minY = Math.min(...worldPoints.map((p) => p.y))
      const maxX = Math.max(...worldPoints.map((p) => p.x))
      const maxY = Math.max(...worldPoints.map((p) => p.y))
      const relPoints = worldPoints.map((p) => ({ x: Math.round(p.x - minX), y: Math.round(p.y - minY) }))
      const now = new Date().toISOString()
      const obj: BoardObject = {
        id: `wb-draw-${Date.now().toString(36)}`,
        boardId: board.id,
        type: "drawing",
        x: Math.round(minX),
        y: Math.round(minY),
        width: Math.max(24, Math.round(maxX - minX)),
        height: Math.max(24, Math.round(maxY - minY)),
        rotation: 0,
        zIndex: objectsRef.current.reduce((m, o) => Math.max(m, o.zIndex || 0), 10) + 1,
        layerId: activeLayerId || layersRef.current[0]?.id || "layer-default",
        frameId: null,
        groupId: null,
        parentNodeId: null,
        side: null,
        collapsed: false,
        locked: false,
        hidden: false,
        style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "transparent", borderWidth: 0 },
        content: {
          title: "Serbest Çizim",
          strokes: [{ points: relPoints, color: "#1267E6", width: 3 }],
        },
        tagIds: [],
        version: 1,
        createdById: meta?.currentUser.id || "local-debug-user",
        updatedById: meta?.currentUser.id || "local-debug-user",
        createdAt: now,
        updatedAt: now,
      }
      commitCanvasState({ objects: [...objectsRef.current, obj] }, "Serbest çizim eklendi")
    },
    [readOnly, board, activeLayerId, meta, commitCanvasState]
  )

  const handleDeleteSelection = useCallback(() => {
    if (readOnly) return
    if (selectedObjectIds.length > 0) {
      const delSet = new Set(selectedObjectIds)
      const nextObjs = objectsRef.current.filter((o) => !delSet.has(o.id) || o.locked)
      const removedIds = new Set(objectsRef.current.filter((o) => delSet.has(o.id) && !o.locked).map((o) => o.id))
      const nextConns = connectionsRef.current.filter(
        (c) => !removedIds.has(c.sourceObjectId) && !removedIds.has(c.targetObjectId)
      )
      commitCanvasState({ objects: nextObjs, connections: nextConns }, `${removedIds.size} nesne silindi`)
      setSelectedObjectIds([])
    } else if (selectedFrameId) {
      const nextFrames = framesRef.current.filter((f) => f.id !== selectedFrameId || f.locked)
      commitCanvasState({ frames: nextFrames }, "Çerçeve silindi")
      setSelectedFrameId(null)
    } else if (selectedConnectionId) {
      const nextConns = connectionsRef.current.filter((c) => c.id !== selectedConnectionId)
      commitCanvasState({ connections: nextConns }, "Bağlantı çizgisi silindi")
      setSelectedConnectionId(null)
    }
  }, [readOnly, selectedObjectIds, selectedFrameId, selectedConnectionId, commitCanvasState])

  const handleDuplicateSelection = useCallback(() => {
    if (readOnly || !board || selectedObjectIds.length === 0) return
    const selSet = new Set(selectedObjectIds)
    const srcObjs = objectsRef.current.filter((o) => selSet.has(o.id))
    const maxZ = objectsRef.current.reduce((m, o) => Math.max(m, o.zIndex || 0), 10)
    const cloned = cloneObjectsWithConnections({
      sourceObjects: srcObjs,
      allConnections: connectionsRef.current,
      boardId: board.id,
      userId: meta?.currentUser.id || "local-debug-user",
      offsetX: 36,
      offsetY: 36,
      maxZ,
    })
    commitCanvasState(
      {
        objects: [...objectsRef.current, ...cloned.objects],
        connections: [...connectionsRef.current, ...cloned.connections],
      },
      `${cloned.objects.length} nesne çoğaltıldı`
    )
    setSelectedObjectIds(cloned.objects.map((o) => o.id))
  }, [readOnly, board, selectedObjectIds, meta, commitCanvasState])

  const handleCopy = useCallback(() => {
    if (selectedObjectIds.length === 0) return
    const selSet = new Set(selectedObjectIds)
    const srcObjs = objectsRef.current.filter((o) => selSet.has(o.id))
    const srcConns = connectionsRef.current.filter(
      (c) => selSet.has(c.sourceObjectId) && selSet.has(c.targetObjectId)
    )
    setClipboard({ objects: srcObjs, connections: srcConns })
    toast.success(`${srcObjs.length} nesne kopyalandı`)
  }, [selectedObjectIds])

  const handleCut = useCallback(() => {
    if (readOnly || selectedObjectIds.length === 0) return
    handleCopy()
    handleDeleteSelection()
  }, [readOnly, selectedObjectIds, handleCopy, handleDeleteSelection])

  const handlePaste = useCallback(() => {
    if (readOnly || !board || !clipboard || clipboard.objects.length === 0) return
    const maxZ = objectsRef.current.reduce((m, o) => Math.max(m, o.zIndex || 0), 10)
    const cloned = cloneObjectsWithConnections({
      sourceObjects: clipboard.objects,
      allConnections: clipboard.connections,
      boardId: board.id,
      userId: meta?.currentUser.id || "local-debug-user",
      offsetX: 44,
      offsetY: 44,
      maxZ,
    })
    commitCanvasState(
      {
        objects: [...objectsRef.current, ...cloned.objects],
        connections: [...connectionsRef.current, ...cloned.connections],
      },
      `${cloned.objects.length} nesne yapıştırıldı`
    )
    setSelectedObjectIds(cloned.objects.map((o) => o.id))
  }, [readOnly, board, clipboard, meta, commitCanvasState])

  const handleGroupSelection = useCallback(() => {
    if (readOnly || selectedObjectIds.length < 2) return
    const gid = `grp-${Date.now().toString(36)}`
    const selSet = new Set(selectedObjectIds)
    const next = objectsRef.current.map((o) =>
      selSet.has(o.id) ? { ...o, groupId: gid, groupCollapsed: false, version: o.version + 1 } : o
    )
    commitCanvasState({ objects: next }, "Nesneler gruplandı")
    toast.success(`${selectedObjectIds.length} nesne gruplandı`)
  }, [readOnly, selectedObjectIds, commitCanvasState])

  const handleUngroupSelection = useCallback(() => {
    if (readOnly || selectedObjectIds.length === 0) return
    const selSet = new Set(selectedObjectIds)
    const next = objectsRef.current.map((o) =>
      selSet.has(o.id) ? { ...o, groupId: null, groupCollapsed: false, version: o.version + 1 } : o
    )
    commitCanvasState({ objects: next }, "Grup çözüldü")
    toast.success("Grup çözüldü")
  }, [readOnly, selectedObjectIds, commitCanvasState])

  const handleToggleCollapseGroup = useCallback(
    (groupId: string) => {
      if (readOnly) return
      const members = objectsRef.current.filter((o) => o.groupId === groupId)
      const nextCollapsed = !members.some((m) => m.groupCollapsed)
      const next = objectsRef.current.map((o) =>
        o.groupId === groupId ? { ...o, groupCollapsed: nextCollapsed, version: o.version + 1 } : o
      )
      commitCanvasState({ objects: next }, nextCollapsed ? "Grup daraltıldı" : "Grup genişletildi")
    },
    [readOnly, commitCanvasState]
  )

  // Mind map helpers
  const handleAddMindMapChild = useCallback(
    (parentId: string, side?: "left" | "right") => {
      if (readOnly || !board) return
      const parent = objectsRef.current.find((o) => o.id === parentId)
      if (!parent) return
      const { node, connection } = addMindMapChild({
        parent,
        allObjects: objectsRef.current,
        boardId: board.id,
        userId: meta?.currentUser.id || "local-debug-user",
        sideOverride: side,
      })
      const withAdded = [...objectsRef.current, node].map((o) =>
        o.id === parentId && o.collapsed ? { ...o, collapsed: false } : o
      )
      const rootId = getMindMapRootId(parentId, withAdded)
      const laidOut = layoutMindMapTree(rootId, withAdded, parent.content.mindMapDirection || "horizontal")
      commitCanvasState(
        { objects: laidOut, connections: [...connectionsRef.current, connection] },
        "Zihin haritası alt dalı eklendi"
      )
      setSelectedObjectIds([node.id])
    },
    [readOnly, board, meta, commitCanvasState]
  )

  const handleToggleCollapseMindMap = useCallback(
    (id: string) => {
      const next = objectsRef.current.map((o) =>
        o.id === id ? { ...o, collapsed: !o.collapsed, version: o.version + 1 } : o
      )
      commitCanvasState({ objects: next }, "Zihin haritası dalı daraltıldı/genişletildi")
    },
    [commitCanvasState]
  )

  // Viewport actions
  const handleFitContent = useCallback(() => {
    const b = computeContentBounds(objectsRef.current, framesRef.current)
    if (!b) {
      setViewport({ x: 80, y: 60, zoom: 1 })
      return
    }
    setViewport(fitBoundsToViewport(b, containerSize.width, containerSize.height, 72))
  }, [containerSize])

  const handleZoomToSelection = useCallback(() => {
    if (selectedObjectIds.length > 0) {
      const box = computeSelectionBounds(objectsRef.current, selectedObjectIds)
      if (box) {
        setViewport(
          fitBoundsToViewport(
            { minX: box.x, minY: box.y, maxX: box.x + box.width, maxY: box.y + box.height, width: box.width, height: box.height },
            containerSize.width,
            containerSize.height,
            100,
            1.6
          )
        )
      }
    } else if (selectedFrameId) {
      const fr = framesRef.current.find((f) => f.id === selectedFrameId)
      if (fr) {
        setViewport(
          fitBoundsToViewport(
            { minX: fr.x, minY: fr.y, maxX: fr.x + fr.width, maxY: fr.y + fr.height, width: fr.width, height: fr.height },
            containerSize.width,
            containerSize.height,
            64,
            1.4
          )
        )
      }
    }
  }, [selectedObjectIds, selectedFrameId, containerSize])

  const goToPresentationSlide = useCallback(
    (idx: number) => {
      const sorted = [...framesRef.current].filter((f) => !f.hidden).sort((a, b) => a.orderIndex - b.orderIndex)
      if (sorted.length === 0) {
        handleFitContent()
        return
      }
      const clamped = Math.max(0, Math.min(sorted.length - 1, idx))
      setActiveSlideIndex(clamped)
      const fr = sorted[clamped]
      setViewport(
        fitBoundsToViewport(
          { minX: fr.x, minY: fr.y, maxX: fr.x + fr.width, maxY: fr.y + fr.height, width: fr.width, height: fr.height },
          containerSize.width,
          containerSize.height,
          56,
          1.35
        )
      )
    },
    [containerSize, handleFitContent]
  )

  const startPresentation = useCallback(() => {
    setPresentationMode(true)
    setInspectorOpen(false)
    setLayersOpen(false)
    setMinimapOpen(false)
    setTimeout(() => goToPresentationSlide(0), 60)
  }, [goToPresentationSlide])

  // ── KEYBOARD SHORTCUTS (OS-AWARE) ────────────────────────────────────────
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false
      return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey

      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
        return
      }
      if (mod && e.key.toLowerCase() === "f") {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
        return
      }

      if (e.key === "Escape") {
        if (presentationMode) {
          setPresentationMode(false)
          setInspectorOpen(true)
          return
        }
        if (focusMode) {
          setFocusMode(false)
          return
        }
        setCommandOpen(false)
        setSearchOpen(false)
        setSelectedObjectIds([])
        setSelectedFrameId(null)
        setSelectedConnectionId(null)
        setTool("select")
        return
      }

      if (presentationMode) {
        if (e.key === "ArrowRight" || e.key === "PageDown") {
          e.preventDefault()
          goToPresentationSlide(activeSlideIndex + 1)
        } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
          e.preventDefault()
          goToPresentationSlide(activeSlideIndex - 1)
        }
        return
      }

      if (isTypingTarget(e.target)) return

      if (e.code === "Space") {
        e.preventDefault()
        setSpaceHeld(true)
        return
      }

      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault()
        if (e.shiftKey) handleRedo()
        else handleUndo()
        return
      }
      if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault()
        handleRedo()
        return
      }
      if (mod && e.key.toLowerCase() === "c") {
        e.preventDefault()
        handleCopy()
        return
      }
      if (mod && e.key.toLowerCase() === "x") {
        e.preventDefault()
        handleCut()
        return
      }
      if (mod && e.key.toLowerCase() === "v") {
        e.preventDefault()
        handlePaste()
        return
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault()
        setSelectedObjectIds(objectsRef.current.filter((o) => !o.hidden).map((o) => o.id))
        return
      }
      if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault()
        handleDuplicateSelection()
        return
      }
      if (mod && e.key.toLowerCase() === "g") {
        e.preventDefault()
        if (e.shiftKey) handleUngroupSelection()
        else handleGroupSelection()
        return
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault()
        handleDeleteSelection()
        return
      }
      if (e.key === "+" || e.key === "=") {
        e.preventDefault()
        setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom * 1.15) }))
        return
      }
      if (e.key === "-") {
        e.preventDefault()
        setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom / 1.15) }))
        return
      }
      if (!mod && e.key.toLowerCase() === "v") setTool("select")
      if (!mod && e.key.toLowerCase() === "h") setTool("pan")
      if (!mod && e.key.toLowerCase() === "s") setTool("sticky")
      if (!mod && e.key.toLowerCase() === "t") setTool("text")
      if (!mod && e.key.toLowerCase() === "c") setTool("connector")
      if (!mod && e.key.toLowerCase() === "m") setTool("mindmap")
      if (!mod && e.key.toLowerCase() === "d") setTool("drawing")
      if (!mod && e.key.toLowerCase() === "f") setTool("frame")
      if (!mod && e.key.toLowerCase() === "l") setLayersOpen((prev) => !prev)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceHeld(false)
    }

    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [
    presentationMode,
    focusMode,
    activeSlideIndex,
    goToPresentationSlide,
    handleUndo,
    handleRedo,
    handleCopy,
    handleCut,
    handlePaste,
    handleDuplicateSelection,
    handleGroupSelection,
    handleUngroupSelection,
    handleDeleteSelection,
  ])

  // Quick Convert Checklist to ERP Tasks
  const handleConvertChecklistToTasks = async (obj: BoardObject) => {
    if (!board) return
    const res = await fetch(`/api/whiteboards/${board.id}/erp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "convert_checklist", objectId: obj.id }),
    })
    const json = await res.json()
    if (res.ok) {
      toast.success(`${json.createdCount} kontrol listesi maddesi ERP görevine dönüştürüldü`)
      await loadBoard(false)
    } else {
      toast.error(json.error || "Görevler oluşturulamadı")
    }
  }

  // Insert Template onto current board
  const handleInsertTemplate = (tpl: BoardTemplate) => {
    if (!board || readOnly) return
    const center = getViewportCenterWorld()
    const maxZ = objects.reduce((m, o) => Math.max(m, o.zIndex || 0), 10)
    const inst = instantiateTemplateBlueprint({
      boardId: board.id,
      blueprint: tpl.blueprint,
      userId: meta?.currentUser.id || "local-debug-user",
      offsetX: center.x - 420,
      offsetY: center.y - 220,
      existingLayerId: activeLayerId || layers[0]?.id,
      existingMaxZ: maxZ,
      existingMaxFrameOrder: frames.length,
    })
    commitCanvasState(
      {
        frames: [...frames, ...inst.frames],
        objects: [...objects, ...inst.objects],
        connections: [...connections, ...inst.connections],
      },
      `Şablon eklendi: ${tpl.name}`
    )
    toast.success(`"${tpl.name}" şablonu düzenlenebilir nesneler olarak eklendi`)
  }

  const handleCreateBoardFromTemplate = async (tpl: BoardTemplate) => {
    const res = await fetch("/api/whiteboards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: `${tpl.name} — Yeni Pano`,
        description: tpl.description,
        category: tpl.category === "mindmap" ? "mindmap" : tpl.category === "sales" ? "sales" : "planning",
        templateId: tpl.id,
      }),
    })
    if (res.ok) {
      const json = await res.json()
      toast.success("Şablondan yeni pano oluşturuldu")
      router.push(`/dashboard/beyaz-tahta/${json.data.id}`)
    }
  }

  const updateBoardMetaPatch = async (patch: Record<string, unknown>) => {
    if (!board) return
    const res = await fetch(`/api/whiteboards/${board.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    })
    if (res.ok) {
      const json = await res.json()
      setBoard((prev) => (prev ? { ...prev, ...json.data } : json.data))
    }
  }

  // Command Palette actions
  const commandActions: CommandAction[] = useMemo(() => {
    const center = getViewportCenterWorld()
    return [
      { id: "new-board", label: "Yeni Pano Oluştur", group: "Pano", onRun: () => router.push("/dashboard/beyaz-tahta?new=1") },
      { id: "add-sticky", label: "Yeni Yapışkan Not Ekle", group: "Nesne Ekle", shortcut: "S", onRun: () => createObjectAt("sticky", center.x, center.y) },
      { id: "add-shape", label: "Yeni Şekil / Akış Kutusu Ekle", group: "Nesne Ekle", onRun: () => createObjectAt("shape", center.x, center.y, "flow_process") },
      { id: "add-mindmap", label: "Zihin Haritası Oluştur", group: "Nesne Ekle", shortcut: "M", onRun: () => createObjectAt("mindmap", center.x, center.y) },
      { id: "add-connector", label: "Bağlantı Çizgisi Aracı", group: "Araç", shortcut: "C", onRun: () => setTool("connector") },
      { id: "add-frame", label: "Yeni Çerçeve (Frame) Oluştur", group: "Nesne Ekle", shortcut: "F", onRun: () => createObjectAt("frame", center.x, center.y) },
      { id: "add-table", label: "Yeni Tablo Ekle", group: "Nesne Ekle", onRun: () => createObjectAt("table", center.x, center.y) },
      { id: "add-checklist", label: "Yeni Kontrol Listesi Ekle", group: "Nesne Ekle", onRun: () => createObjectAt("checklist", center.x, center.y) },
      { id: "open-tpl", label: "Şablon Kütüphanesini Aç (24 Şablon)", group: "Şablonlar", onRun: () => setTemplatesOpen(true) },
      { id: "toggle-layers", label: "Katman Panelini Göster / Gizle", group: "Görünüm", shortcut: "L", onRun: () => setLayersOpen((p) => !p) },
      { id: "toggle-minimap", label: "Mini Haritayı Aç / Kapat", group: "Görünüm", onRun: () => setMinimapOpen((p) => !p) },
      { id: "fit-content", label: "Tüm İçeriğe Sığdır", group: "Görünüm", onRun: handleFitContent },
      { id: "focus-mode", label: "Odak Modunu Aç / Kapat", group: "Görünüm", onRun: () => setFocusMode((p) => !p) },
      { id: "presentation", label: "Sunum Moduna Geç", group: "Sunum", onRun: startPresentation },
      { id: "duplicate", label: "Seçili Nesneyi Çoğalt", group: "Düzenle", shortcut: "Ctrl+D", onRun: handleDuplicateSelection },
      {
        id: "erp-task",
        label: "Seçili Nesneyi ERP Görevine Dönüştür",
        group: "Sunum ERP",
        onRun: () => {
          setInspectorOpen(true)
          setInspectorTab("erp")
        },
      },
      {
        id: "erp-link",
        label: "Seçili Nesneyi ERP Kaydına Bağla",
        group: "Sunum ERP",
        onRun: () => {
          setInspectorOpen(true)
          setInspectorTab("erp")
        },
      },
      { id: "versions", label: "Pano Versiyonlarını & Karşılaştırmayı Aç", group: "Geçmiş", onRun: () => setVersionsOpen(true) },
      { id: "export", label: "Dışa Aktar (PNG / SVG / PDF / JSON)", group: "Dışa Aktar", onRun: () => { setExportInitialSection("export"); setExportOpen(true) } },
    ]
  }, [getViewportCenterWorld, router, createObjectAt, handleFitContent, startPresentation, handleDuplicateSelection])

  // In-board search results
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return []
    const hits: Array<{ id: string; kind: "object" | "frame"; title: string; subtitle: string; x: number; y: number; w: number; h: number }> = []
    for (const f of frames) {
      if (f.title.toLowerCase().includes(q) || (f.description || "").toLowerCase().includes(q)) {
        hits.push({ id: f.id, kind: "frame", title: f.title, subtitle: "Çerçeve / Bölüm", x: f.x, y: f.y, w: f.width, h: f.height })
      }
    }
    for (const o of objects) {
      const objTagsText = tags
        .filter((t) => (o.tagIds || []).includes(t.id))
        .map((t) => t.name)
        .join(" ")
      const hay = `${o.content.title || ""} ${o.content.text || ""} ${o.content.description || ""} ${o.content.category || ""} ${objTagsText}`.toLowerCase()
      if (hay.includes(q)) {
        hits.push({
          id: o.id,
          kind: "object",
          title: o.content.title || o.content.text || o.type,
          subtitle: o.type,
          x: o.x,
          y: o.y,
          w: o.width,
          h: o.height,
        })
      }
    }
    return hits.slice(0, 20)
  }, [searchQuery, frames, objects, tags])

  const jumpToSearchHit = (hit: (typeof searchResults)[number]) => {
    setViewport(
      fitBoundsToViewport(
        { minX: hit.x, minY: hit.y, maxX: hit.x + hit.w, maxY: hit.y + hit.h, width: hit.w, height: hit.h },
        containerSize.width,
        containerSize.height,
        110,
        1.4
      )
    )
    if (hit.kind === "object") {
      setSelectedObjectIds([hit.id])
      setSelectedFrameId(null)
    } else {
      setSelectedFrameId(hit.id)
      setSelectedObjectIds([])
    }
  }

  const selectedObject =
    selectedObjectIds.length === 1
      ? objects.find((o) => o.id === selectedObjectIds[0]) ?? null
      : null
  const selectedFrame = selectedFrameId ? frames.find((f) => f.id === selectedFrameId) ?? null : null
  const selectedConnection = selectedConnectionId
    ? connections.find((c) => c.id === selectedConnectionId) ?? null
    : null

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[var(--page)]">
        <div className="surface-glass px-8 py-6 flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 text-[var(--brand)] animate-spin" />
          <p className="text-xs font-medium text-[var(--text-2)]">Beyaz tahta çalışma alanı yükleniyor...</p>
        </div>
      </div>
    )
  }

  if (loadError || !board) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[var(--page)] p-6">
        <div className="surface-opaque p-8 max-w-md text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-[var(--bad)] mx-auto" />
          <h2 className="text-base font-semibold text-[var(--navy)]">Pano Açılamadı</h2>
          <p className="text-xs text-[var(--text-muted)]">{loadError || "Pano bulunamadı veya erişim yetkiniz yok."}</p>
          <Link href="/dashboard/beyaz-tahta" className="btn-brand-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs">
            <ArrowLeft className="w-4 h-4" /> Panolara Dön
          </Link>
        </div>
      </div>
    )
  }

  const historyTimeline = historyRef.current.getTimeline()
  void historyTick

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-[var(--page)] relative">
      {/* Hidden file inputs */}
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleUploadFile(f, true)
          e.target.value = ""
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.json,.zip,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) handleUploadFile(f, false)
          e.target.value = ""
        }}
      />

      {/* ═══════════════════════════════════════════════════════════════════
          ÜST ARAÇ ÇUBUĞU (Sunum Modunda Gizlenir)
          ═══════════════════════════════════════════════════════════════════ */}
      {!presentationMode && (
        <header className="h-13 shrink-0 bg-white/95 backdrop-blur-xl border-b border-[var(--line)] px-3 flex items-center justify-between gap-2 z-30">
          {/* Sol: Geri + Pano Adı + Favori + Undo/Redo + Kaydetme Durumu */}
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/dashboard/beyaz-tahta"
              title="Pano Listesine Dön"
              className="p-1.5 rounded-xl hover:bg-[var(--muted-bg)] text-[var(--text-2)] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>

            <input
              disabled={readOnly}
              defaultValue={board.title}
              key={board.id + board.title}
              onBlur={(e) => {
                const nextTitle = e.target.value.trim()
                if (nextTitle && nextTitle !== board.title) {
                  updateBoardMetaPatch({ title: nextTitle })
                }
              }}
              className="text-sm font-semibold text-[var(--navy)] bg-transparent hover:bg-[var(--muted-bg)] focus:bg-white focus:border-[var(--brand)] border border-transparent rounded-lg px-2 py-1 outline-none max-w-[260px] truncate"
            />

            <button
              type="button"
              title="Favorilere Ekle / Çıkar"
              onClick={() => updateBoardMetaPatch({ toggleFavorite: !board.isFavorite })}
              className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] cursor-pointer shrink-0"
            >
              <Star
                className={`w-4 h-4 ${
                  board.isFavorite ? "text-[var(--warn-fill)] fill-current" : "text-[var(--text-muted)]"
                }`}
              />
            </button>

            <span className="hidden xl:inline-flex px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[10px] font-medium text-[var(--text-2)] shrink-0">
              {BOARD_VISIBILITY_LABELS[board.visibility]}
            </span>

            <span className="h-5 w-px bg-[var(--line)] mx-0.5 shrink-0" />

            {/* Undo / Redo + History Popover */}
            <div className="flex items-center gap-0.5 relative shrink-0">
              <button
                type="button"
                disabled={readOnly || !historyRef.current.canUndo()}
                onClick={handleUndo}
                title="Geri Al (Ctrl+Z)"
                className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={readOnly || !historyRef.current.canRedo()}
                onClick={handleRedo}
                title="Yinele (Ctrl+Shift+Z)"
                className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] disabled:opacity-35 cursor-pointer"
              >
                <Redo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="İşlem Geçmişi"
                onClick={() => setHistoryPopoverOpen((p) => !p)}
                className="px-1.5 py-1 rounded-lg hover:bg-[var(--muted-bg)] text-[10.5px] font-medium text-[var(--text-muted)] cursor-pointer tabular-nums"
              >
                {historyTimeline.past.length - 1}
              </button>

              {historyPopoverOpen && (
                <div className="absolute left-0 top-10 w-64 bg-white border border-[var(--line)] rounded-xl shadow-xl p-2 z-50 max-h-64 overflow-y-auto text-xs space-y-1">
                  <div className="eyebrow-label px-2 py-1">Oturum İşlem Geçmişi</div>
                  {[...historyTimeline.past].reverse().map((h, i) => (
                    <div key={h.id} className={`px-2 py-1 rounded-lg text-[11px] ${i === 0 ? "bg-[var(--brand-soft)] text-[var(--brand)] font-semibold" : "text-[var(--text-2)]"}`}>
                      {h.label}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Kaydetme Durumu */}
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--page)] border border-[var(--line-soft)] text-[11px] shrink-0">
              {saveState === "saving" && (
                <>
                  <Loader2 className="w-3 h-3 text-[var(--brand)] animate-spin" />
                  <span className="text-[var(--brand)] font-medium">Kaydediliyor...</span>
                </>
              )}
              {saveState === "saved" && (
                <>
                  <Cloud className="w-3.5 h-3.5 text-[var(--ok)]" />
                  <span className="text-[var(--text-muted)]">Kaydedildi</span>
                </>
              )}
              {saveState === "unsaved" && (
                <>
                  <span className="size-2 rounded-full bg-[var(--warn-fill)]" />
                  <span className="text-[var(--warn)] font-medium">Değişiklik var</span>
                </>
              )}
              {saveState === "error" && (
                <button
                  type="button"
                  onClick={flushSave}
                  className="inline-flex items-center gap-1 text-[var(--bad)] font-semibold cursor-pointer"
                >
                  <CloudOff className="w-3.5 h-3.5" /> Hata — Tekrar Dene
                </button>
              )}
            </div>
          </div>

          {/* Sağ: Aktif Kullanıcılar, Arama, Komut Paleti, Versiyon, Paylaş, Odak, Sunum, Dışa Aktar, Ayarlar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Canlı İş Birliği Göstergesi */}
            <div
              title={sseConnected ? "Gerçek zamanlı eşzamanlı çalışma aktif" : "Yeniden bağlanıyor..."}
              className="hidden lg:flex items-center gap-1.5 px-2 py-1 rounded-full bg-[var(--page)] border border-[var(--line-soft)]"
            >
              <span className={`size-2 rounded-full ${sseConnected ? "bg-[var(--ok-fill)]" : "bg-[var(--warn-fill)]"}`} />
              <div className="flex -space-x-1.5">
                {presence.slice(0, 4).map((p) => (
                  <span
                    key={p.userId}
                    title={p.fullName}
                    style={{ backgroundColor: p.color }}
                    className="size-5 rounded-full text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white"
                  >
                    {p.fullName.slice(0, 2).toUpperCase()}
                  </span>
                ))}
              </div>
              <span className="text-[10.5px] text-[var(--text-muted)] tabular-nums">
                {Math.max(1, presence.length)} aktif
              </span>
            </div>

            <button
              type="button"
              onClick={() => setSearchOpen((p) => !p)}
              title="Pano İçinde Ara (Ctrl+F)"
              className={`p-1.5 rounded-lg border cursor-pointer ${
                searchOpen ? "bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)]" : "border-transparent hover:bg-[var(--muted-bg)] text-[var(--text-2)]"
              }`}
            >
              <Search className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Komut Paleti (Ctrl+K)"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--muted-bg)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] text-xs font-medium text-[var(--text-2)] cursor-pointer"
            >
              <Command className="w-3.5 h-3.5" />
              <span className="text-[10px] font-mono">Ctrl+K</span>
            </button>

            <button
              type="button"
              onClick={() => setVersionsOpen(true)}
              title="Versiyon Geçmişi & Karşılaştırma"
              className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
            >
              <History className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setFocusMode((p) => !p)}
              title="Odak Modu"
              className={`p-1.5 rounded-lg cursor-pointer ${
                focusMode ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "hover:bg-[var(--muted-bg)] text-[var(--text-2)]"
              }`}
            >
              <Focus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={startPresentation}
              title="Sunum Modu"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-[var(--line)] hover:border-[var(--brand-line)] hover:bg-[var(--brand-soft)] text-xs font-medium text-[var(--navy)] cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[var(--brand)]" />
              <span className="hidden md:inline">Sunum</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setExportInitialSection("export")
                setExportOpen(true)
              }}
              title="Dışa Aktar / Yazdır / Kopyala"
              className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="btn-brand-primary px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paylaş</span>
            </button>

            {/* Ayarlar Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSettingsOpen((p) => !p)}
                title="Çalışma Alanı Ayarları"
                className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
              >
                <Settings className="w-4 h-4" />
              </button>
              {settingsOpen && (
                <div className="absolute right-0 top-10 w-64 bg-white border border-[var(--line)] rounded-2xl shadow-xl p-3.5 z-50 text-xs space-y-3">
                  <div className="eyebrow-label">Çalışma Alanı Ayarları</div>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Izgara Görünümü</span>
                    <input
                      type="checkbox"
                      checked={board.settings.gridEnabled}
                      onChange={(e) =>
                        updateBoardMetaPatch({
                          settings: { ...board.settings, gridEnabled: e.target.checked },
                        })
                      }
                      className="accent-[var(--brand)]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Snap to Grid</span>
                    <input
                      type="checkbox"
                      checked={board.settings.snapToGrid}
                      onChange={(e) =>
                        updateBoardMetaPatch({
                          settings: { ...board.settings, snapToGrid: e.target.checked },
                        })
                      }
                      className="accent-[var(--brand)]"
                    />
                  </label>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Snap to Object (Kılavuzlar)</span>
                    <input
                      type="checkbox"
                      checked={board.settings.snapToObject}
                      onChange={(e) =>
                        updateBoardMetaPatch({
                          settings: { ...board.settings, snapToObject: e.target.checked },
                        })
                      }
                      className="accent-[var(--brand)]"
                    />
                  </label>
                  <div>
                    <label className="text-[10.5px] text-[var(--text-muted)] block mb-1">Arka Plan Deseni</label>
                    <select
                      value={board.settings.backgroundPattern}
                      onChange={(e) =>
                        updateBoardMetaPatch({
                          settings: { ...board.settings, backgroundPattern: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-[var(--page)] border border-[var(--line)] rounded-lg"
                    >
                      <option value="dots">Noktalı Izgara</option>
                      <option value="grid">Çizgili Izgara</option>
                      <option value="plain">Düz Sade</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              title={inspectorOpen ? "Sağ Paneli Gizle" : "Sağ Paneli Göster"}
              onClick={() => setInspectorOpen((p) => !p)}
              className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
            >
              {inspectorOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
            </button>
          </div>
        </header>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          ANA ÇALIŞMA ALANI (Sol Araç Çubuğu + Katmanlar + Sonsuz Tuval + Sağ Panel)
          ═══════════════════════════════════════════════════════════════════ */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* SOL ARAÇ ÇUBUĞU (Daraltılabilir) */}
        {!presentationMode && (
          <div className="relative z-20 flex flex-col justify-between bg-white/95 backdrop-blur-xl border-r border-[var(--line)] py-2 px-1.5 shrink-0">
            <div className="flex flex-col items-center gap-1 overflow-y-auto no-scrollbar">
              {!leftRailCollapsed && (
                <>
                  {(
                    [
                      { id: "select" as const, label: "Seçim (V)", icon: MousePointer2 },
                      { id: "pan" as const, label: "Kaydır / Pan (H)", icon: Hand },
                      { id: "sticky" as const, label: "Yapışkan Not (S)", icon: StickyNote },
                      { id: "text" as const, label: "Metin (T)", icon: Type },
                    ]
                  ).map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={readOnly && item.id !== "select" && item.id !== "pan"}
                        title={item.label}
                        onClick={() => {
                          setTool(item.id)
                          setShapesMenuOpen(false)
                        }}
                        className={`size-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 ${
                          tool === item.id
                            ? "bg-[var(--brand)] text-white shadow-sm"
                            : "text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    )
                  })}

                  {/* Şekiller & Akış Şeması Açılır Kütüphanesi */}
                  <div className="relative">
                    <button
                      type="button"
                      disabled={readOnly}
                      title="Şekiller & Akış Şeması (20 Şekil)"
                      onClick={() => {
                        setTool("shape")
                        setShapesMenuOpen((p) => !p)
                      }}
                      className={`size-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 ${
                        tool === "shape"
                          ? "bg-[var(--brand)] text-white shadow-sm"
                          : "text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
                      }`}
                    >
                      <Shapes className="w-4 h-4" />
                    </button>
                  </div>

                  {(
                    [
                      { id: "connector" as const, label: "Bağlantı Çizgisi (C)", icon: Link2 },
                      { id: "mindmap" as const, label: "Zihin Haritası (M)", icon: GitBranch },
                      { id: "drawing" as const, label: "Serbest Çizim (D)", icon: Pencil },
                      { id: "table" as const, label: "Tablo Ekle", icon: Table2 },
                      { id: "checklist" as const, label: "Kontrol Listesi", icon: CheckSquare },
                      { id: "frame" as const, label: "Çerçeve / Slayt (F)", icon: Frame },
                      { id: "section" as const, label: "Bölüm (Section)", icon: SquareDashed },
                    ]
                  ).map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={readOnly}
                        title={item.label}
                        onClick={() => {
                          setTool(item.id)
                          setShapesMenuOpen(false)
                        }}
                        className={`size-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-35 ${
                          tool === item.id
                            ? "bg-[var(--brand)] text-white shadow-sm"
                            : "text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </button>
                    )
                  })}

                  <div className="w-6 h-px bg-[var(--line)] my-1" />

                  <button
                    type="button"
                    disabled={readOnly}
                    title="Görsel Yükle"
                    onClick={() => imageInputRef.current?.click()}
                    className="size-9 rounded-xl flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] cursor-pointer disabled:opacity-35"
                  >
                    <ImageIcon className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={readOnly}
                    title="PDF / Doküman Ekle"
                    onClick={() => fileInputRef.current?.click()}
                    className="size-9 rounded-xl flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] cursor-pointer disabled:opacity-35"
                  >
                    <FileUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Şablon Kütüphanesi (24 Hazır Şablon)"
                    onClick={() => setTemplatesOpen(true)}
                    className="size-9 rounded-xl flex items-center justify-center text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] cursor-pointer"
                  >
                    <LayoutTemplate className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    title="Katmanlar Paneli (L)"
                    onClick={() => setLayersOpen((p) => !p)}
                    className={`size-9 rounded-xl flex items-center justify-center cursor-pointer ${
                      layersOpen
                        ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                        : "text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              title={leftRailCollapsed ? "Araç Çubuğunu Genişlet" : "Araç Çubuğunu Daralt"}
              onClick={() => setLeftRailCollapsed((p) => !p)}
              className="size-9 rounded-xl flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--muted-bg)] cursor-pointer"
            >
              {leftRailCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>

            {/* Şekiller Açılır Kütüphanesi */}
            {shapesMenuOpen && !leftRailCollapsed && (
              <div
                onMouseDown={(e) => e.stopPropagation()}
                className="absolute left-14 top-28 z-50 w-72 bg-white border border-[var(--line)] rounded-2xl shadow-xl p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="eyebrow-label">Şekil & Akış Şeması Kütüphanesi</span>
                  <button type="button" onClick={() => setShapesMenuOpen(false)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
                {(["basic", "arrows", "flowchart"] as const).map((grp) => (
                  <div key={grp} className="space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {grp === "basic" ? "Temel Şekiller" : grp === "arrows" ? "Oklar & Çizgiler" : "Akış Şeması (Flowchart)"}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {SHAPE_CATALOG.filter((s) => s.group === grp).map((s) => (
                        <button
                          key={s.kind}
                          type="button"
                          onClick={() => {
                            setActiveShapeKind(s.kind)
                            setTool("shape")
                            setShapesMenuOpen(false)
                            const c = getViewportCenterWorld()
                            createObjectAt("shape", c.x, c.y, s.kind)
                          }}
                          className={`px-2 py-1.5 rounded-lg text-left text-[11px] border transition-colors cursor-pointer ${
                            activeShapeKind === s.kind
                              ? "bg-[var(--brand-soft)] border-[var(--brand)] text-[var(--brand)] font-semibold"
                              : "bg-[var(--page)] border-[var(--line-soft)] hover:border-[var(--brand-line)] text-[var(--text-2)]"
                          }`}
                        >
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* KATMAN PANELİ */}
        {layersOpen && !presentationMode && (
          <LayersPanel
            layers={layers}
            objects={objects}
            activeLayerId={activeLayerId}
            selectedObjectIds={selectedObjectIds}
            readOnly={readOnly}
            onSelectActiveLayer={setActiveLayerId}
            onCreateLayer={(name) => {
              const now = new Date().toISOString()
              const nl: BoardLayer = {
                id: `wb-layer-${Date.now().toString(36)}`,
                boardId: board.id,
                name,
                orderIndex: layers.length,
                visible: true,
                locked: false,
                opacity: 1,
                color: "#1267E6",
                createdById: meta?.currentUser.id || "local-debug-user",
                createdAt: now,
                updatedAt: now,
              }
              commitCanvasState({ layers: [...layers, nl] }, `Katman oluşturuldu: ${name}`)
              setActiveLayerId(nl.id)
            }}
            onRenameLayer={(layerId, name) => {
              commitCanvasState(
                { layers: layers.map((l) => (l.id === layerId ? { ...l, name } : l)) },
                "Katman yeniden adlandırıldı"
              )
            }}
            onToggleLayerVisibility={(layerId) => {
              commitCanvasState(
                { layers: layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)) },
                "Katman görünürlüğü değiştirildi"
              )
            }}
            onToggleLayerLock={(layerId) => {
              commitCanvasState(
                { layers: layers.map((l) => (l.id === layerId ? { ...l, locked: !l.locked } : l)) },
                "Katman kilidi değiştirildi"
              )
            }}
            onMoveLayerOrder={(layerId, dir) => {
              const sorted = [...layers].sort((a, b) => a.orderIndex - b.orderIndex)
              const idx = sorted.findIndex((l) => l.id === layerId)
              const swap = dir === "up" ? idx - 1 : idx + 1
              if (idx < 0 || swap < 0 || swap >= sorted.length) return
              const arr = [...sorted]
              const [moved] = arr.splice(idx, 1)
              arr.splice(swap, 0, moved)
              commitCanvasState(
                { layers: arr.map((l, i) => ({ ...l, orderIndex: i })) },
                "Katman sırası güncellendi"
              )
            }}
            onDeleteLayer={(layerId) => {
              if (layers.length <= 1) return
              const fallback = layers.find((l) => l.id !== layerId)!
              const nextObjs = objects.map((o) => (o.layerId === layerId ? { ...o, layerId: fallback.id } : o))
              const nextFrames = frames.map((f) => (f.layerId === layerId ? { ...f, layerId: fallback.id } : f))
              commitCanvasState(
                {
                  layers: layers.filter((l) => l.id !== layerId),
                  objects: nextObjs,
                  frames: nextFrames,
                },
                "Katman silindi"
              )
              if (activeLayerId === layerId) setActiveLayerId(fallback.id)
            }}
            onSelectAllInLayer={(layerId) => {
              setSelectedObjectIds(objects.filter((o) => o.layerId === layerId && !o.hidden).map((o) => o.id))
            }}
            onMoveSelectionToLayer={(layerId) => {
              const selSet = new Set(selectedObjectIds)
              commitCanvasState(
                { objects: objects.map((o) => (selSet.has(o.id) ? { ...o, layerId, version: o.version + 1 } : o)) },
                "Seçili nesneler katmana taşındı"
              )
              toast.success("Nesneler katmana taşındı")
            }}
            onClose={() => setLayersOpen(false)}
          />
        )}

        {/* SONSUZ ÇALIŞMA ALANI (CANVAS STAGE) */}
        <div className="flex-1 relative min-w-0 h-full flex">
          <CanvasStage
            viewport={viewport}
            onViewportChange={setViewport}
            onContainerSizeChange={setContainerSize}
            settings={board.settings || DEFAULT_BOARD_SETTINGS}
            tool={tool}
            spaceHeld={spaceHeld}
            readOnly={readOnly}
            focusMode={focusMode}
            objects={objects}
            connections={connections}
            frames={frames}
            layers={layers}
            tags={tags}
            comments={comments}
            presence={presence}
            currentUserId={meta?.currentUser.id || ""}
            selectedObjectIds={selectedObjectIds}
            selectedFrameId={selectedFrameId}
            selectedConnectionId={selectedConnectionId}
            onSelectObjects={setSelectedObjectIds}
            onSelectFrame={setSelectedFrameId}
            onSelectConnection={setSelectedConnectionId}
            onCanvasCreateAt={(wx, wy) => createObjectAt(tool, wx, wy)}
            onUpdateObjectsLive={setObjects}
            onCommitObjects={(next, lbl) => commitCanvasState({ objects: next }, lbl)}
            onUpdateFramesLive={setFrames}
            onCommitFrames={(next, lbl) => commitCanvasState({ frames: next }, lbl)}
            onUpdateSingleObject={handleUpdateSingleObject}
            onCreateConnection={handleCreateConnection}
            onCreateDrawingStroke={handleCreateDrawingStroke}
            onAddMindMapChild={handleAddMindMapChild}
            onToggleCollapseMindMap={handleToggleCollapseMindMap}
            onQuickConvertTask={(obj) => {
              setSelectedObjectIds([obj.id])
              setInspectorOpen(true)
              setInspectorTab("erp")
            }}
            onConvertChecklistToTasks={handleConvertChecklistToTasks}
            onAlignSelection={(mode: AlignMode) =>
              commitCanvasState({ objects: alignObjects(objects, selectedObjectIds, mode) }, "Nesneler hizalandı")
            }
            onDistributeSelection={(axis) =>
              commitCanvasState({ objects: distributeObjects(objects, selectedObjectIds, axis) }, "Nesneler eşit dağıtıldı")
            }
            onAutoArrangeSelection={() =>
              commitCanvasState({ objects: autoArrangeObjects(objects, selectedObjectIds) }, "Nesneler otomatik düzenlendi")
            }
            onBulkColorSelection={(bg, border, text) => {
              const selSet = new Set(selectedObjectIds)
              commitCanvasState(
                {
                  objects: objects.map((o) =>
                    selSet.has(o.id)
                      ? { ...o, style: { ...o.style, backgroundColor: bg, borderColor: border, textColor: text }, version: o.version + 1 }
                      : o
                  ),
                },
                "Toplu renk uygulandı"
              )
            }}
            onBulkUniformSize={() => {
              const selObjs = objects.filter((o) => selectedObjectIds.includes(o.id))
              if (selObjs.length < 2) return
              const ref = selObjs[0]
              const selSet = new Set(selectedObjectIds)
              commitCanvasState(
                {
                  objects: objects.map((o) =>
                    selSet.has(o.id) && !o.locked
                      ? { ...o, width: ref.width, height: ref.height, version: o.version + 1 }
                      : o
                  ),
                },
                "Nesne boyutları eşitlendi"
              )
            }}
            onGroupSelection={handleGroupSelection}
            onUngroupSelection={handleUngroupSelection}
            onToggleCollapseGroup={handleToggleCollapseGroup}
            onDuplicateSelection={handleDuplicateSelection}
            onDeleteSelection={handleDeleteSelection}
            onToggleLockSelection={() => {
              const selSet = new Set(selectedObjectIds)
              const anyUnlocked = objects.some((o) => selSet.has(o.id) && !o.locked)
              commitCanvasState(
                { objects: objects.map((o) => (selSet.has(o.id) ? { ...o, locked: anyUnlocked, version: o.version + 1 } : o)) },
                anyUnlocked ? "Nesneler kilitlendi" : "Nesne kilidi açıldı"
              )
            }}
            onBringFront={() => commitCanvasState({ objects: bringToFront(objects, selectedObjectIds) }, "Öne getirildi")}
            onSendBack={() => commitCanvasState({ objects: sendToBack(objects, selectedObjectIds) }, "Arkaya gönderildi")}
            onOpenErpTab={() => {
              setInspectorOpen(true)
              setInspectorTab("erp")
            }}
            onOpenCopyToBoard={() => {
              setExportInitialSection("copy")
              setExportOpen(true)
            }}
            onPointerWorldMove={(wx, wy) => {
              cursorPosRef.current = { x: wx, y: wy }
              sendPresence(false)
            }}
          />

          {/* PANO İÇİ ARAMA ÇUBUĞU (Ctrl+F) */}
          {searchOpen && !presentationMode && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute top-3 right-4 z-40 w-80 bg-white/95 backdrop-blur-xl border border-[var(--line)] rounded-2xl shadow-xl overflow-hidden"
            >
              <div className="px-3 py-2 flex items-center gap-2 border-b border-[var(--line-soft)]">
                <Search className="w-4 h-4 text-[var(--brand)] shrink-0" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Metin, nesne adı, etiket veya bölüm ara..."
                  className="flex-1 text-xs outline-none"
                />
                <button type="button" onClick={() => setSearchOpen(false)} className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
              </div>
              {searchQuery.trim() && (
                <div className="max-h-60 overflow-y-auto p-1.5 space-y-1">
                  {searchResults.length === 0 && (
                    <div className="py-4 text-center text-xs text-[var(--text-muted)]">Sonuç bulunamadı.</div>
                  )}
                  {searchResults.map((hit) => (
                    <button
                      key={`${hit.kind}-${hit.id}`}
                      type="button"
                      onClick={() => jumpToSearchHit(hit)}
                      className="w-full px-2.5 py-1.5 rounded-xl hover:bg-[var(--brand-soft)] text-left flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs font-medium text-[var(--text)] truncate">{hit.title}</span>
                      <span className="text-[10px] text-[var(--brand)] shrink-0">{hit.subtitle}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* MİNİ HARİTA */}
          {minimapOpen && !presentationMode && (
            <Minimap
              objects={objects}
              frames={frames}
              viewport={viewport}
              containerSize={containerSize}
              corner={minimapCorner}
              onChangeCorner={(c) => {
                setMinimapCorner(c)
                updateBoardMetaPatch({ settings: { ...board.settings, minimapCorner: c } })
              }}
              onNavigate={setViewport}
              onClose={() => setMinimapOpen(false)}
            />
          )}

          {/* ALT DURUM & ZOOM KONTROL ÇUBUĞU */}
          {!presentationMode && (
            <div
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute bottom-3 left-3 right-3 pointer-events-none flex items-center justify-between gap-2 z-30"
            >
              {/* Sol: Durum Özeti */}
              <div className="pointer-events-auto bg-white/95 backdrop-blur-xl border border-[var(--line)] rounded-full px-3 py-1.5 shadow-sm flex items-center gap-2.5 text-[11px] text-[var(--text-2)]">
                <span className="tabular-nums font-medium">{objects.length} nesne</span>
                <span className="text-[var(--line)]">•</span>
                <span className="tabular-nums text-[var(--brand)] font-medium">{erpLinks.length} ERP bağı</span>
                {readOnly && (
                  <>
                    <span className="text-[var(--line)]">•</span>
                    <span className="text-[var(--warn)] font-semibold">Salt Okunur</span>
                  </>
                )}
                {focusMode && (
                  <>
                    <span className="text-[var(--line)]">•</span>
                    <button type="button" onClick={() => setFocusMode(false)} className="text-[var(--brand)] font-semibold cursor-pointer">
                      Odak Modu (Çık)
                    </button>
                  </>
                )}
              </div>

              {/* Sağ: Zoom & Fit & Minimap */}
              <div className="pointer-events-auto bg-white/95 backdrop-blur-xl border border-[var(--line)] rounded-full px-2 py-1 shadow-sm flex items-center gap-1 text-xs">
                <button
                  type="button"
                  title="Uzaklaştır (-)"
                  onClick={() => setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom / 1.18) }))}
                  className="p-1.5 rounded-full hover:bg-[var(--muted-bg)] cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Yakınlaştırmayı %100'e Sıfırla"
                  onClick={() => setViewport((v) => ({ ...v, zoom: 1 }))}
                  className="px-2 py-0.5 rounded-full hover:bg-[var(--muted-bg)] font-semibold text-[var(--navy)] tabular-nums min-w-[48px] cursor-pointer"
                >
                  {Math.round(viewport.zoom * 100)}%
                </button>
                <button
                  type="button"
                  title="Yakınlaştır (+)"
                  onClick={() => setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom * 1.18) }))}
                  className="p-1.5 rounded-full hover:bg-[var(--muted-bg)] cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <span className="h-4 w-px bg-[var(--line)] mx-0.5" />
                <button
                  type="button"
                  title="Tüm İçeriğe Sığdır"
                  onClick={handleFitContent}
                  className="p-1.5 rounded-full hover:bg-[var(--muted-bg)] cursor-pointer"
                >
                  <Maximize className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Seçili Nesneye Yakınlaştır"
                  disabled={selectedObjectIds.length === 0 && !selectedFrameId}
                  onClick={handleZoomToSelection}
                  className="p-1.5 rounded-full hover:bg-[var(--muted-bg)] disabled:opacity-35 cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Mini Haritayı Aç / Kapat"
                  onClick={() => setMinimapOpen((p) => !p)}
                  className={`p-1.5 rounded-full cursor-pointer ${
                    minimapOpen ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "hover:bg-[var(--muted-bg)]"
                  }`}
                >
                  <MapIcon className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* SAĞ ÖZELLİK, ERP VE YORUM PANELİ */}
        {inspectorOpen && !presentationMode && (
          <InspectorPanel
            board={board}
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            selectedObject={selectedObject}
            selectedCount={selectedObjectIds.length}
            selectedFrame={selectedFrame}
            selectedConnection={selectedConnection}
            allObjects={objects}
            layers={layers}
            tags={tags}
            comments={comments}
            erpLinks={erpLinks}
            history={historyLogs}
            meta={meta}
            readOnly={readOnly}
            canComment={Boolean(effPerms?.canComment)}
            onClose={() => setInspectorOpen(false)}
            onUpdateObject={handleUpdateSingleObject}
            onDeleteSelectedObject={handleDeleteSelection}
            onBringFront={() => commitCanvasState({ objects: bringToFront(objects, selectedObjectIds) }, "Öne getirildi")}
            onSendBack={() => commitCanvasState({ objects: sendToBack(objects, selectedObjectIds) }, "Arkaya gönderildi")}
            onUpdateFrame={(id, patch, lbl) => {
              const next = frames.map((f) => (f.id === id ? { ...f, ...patch, version: f.version + 1 } : f))
              commitCanvasState({ frames: next }, lbl || "Çerçeve güncellendi")
            }}
            onDeleteFrame={(id) => {
              commitCanvasState({ frames: frames.filter((f) => f.id !== id) }, "Çerçeve silindi")
              setSelectedFrameId(null)
            }}
            onUpdateConnection={(id, patch, lbl) => {
              const next = connections.map((c) => (c.id === id ? { ...c, ...patch, version: c.version + 1 } : c))
              commitCanvasState({ connections: next }, lbl || "Bağlantı güncellendi")
            }}
            onDeleteConnection={(id) => {
              commitCanvasState({ connections: connections.filter((c) => c.id !== id) }, "Bağlantı silindi")
              setSelectedConnectionId(null)
            }}
            onCreateTag={(name, color) => {
              const nt: BoardTag = {
                id: `wb-tag-${Date.now().toString(36)}`,
                boardId: board.id,
                name,
                color,
                category: "custom",
                createdById: meta?.currentUser.id || "local-debug-user",
                createdAt: new Date().toISOString(),
              }
              setTags((prev) => [...prev, nt])
              pendingDiffRef.current.upsertTags.set(nt.id, nt)
              scheduleSave(`Yeni etiket: ${name}`)
            }}
            onAddMindMapChild={handleAddMindMapChild}
            onLayoutMindMap={(nodeId, dir: MindMapDirection) => {
              const rootId = getMindMapRootId(nodeId, objects)
              commitCanvasState({ objects: layoutMindMapTree(rootId, objects, dir) }, "Zihin haritası düzenlendi")
            }}
            onReparentMindMap={(nodeId, newParentId) => {
              const res = reparentMindMapNode({
                nodeId,
                newParentId,
                objects,
                connections,
                userId: meta?.currentUser.id || "local-debug-user",
              })
              if (res.changed) {
                const rootId = getMindMapRootId(newParentId, res.objects)
                const laidOut = layoutMindMapTree(rootId, res.objects, "horizontal")
                commitCanvasState({ objects: laidOut, connections: res.connections }, "Düğüm yeni ana dala taşındı")
                toast.success("Zihin haritası düğümü taşındı")
              } else {
                toast.error("Bir düğüm kendi alt dalının altına taşınamaz.")
              }
            }}
            onReorderMindMap={(nodeId, delta) => {
              const reordered = reorderMindMapSibling(nodeId, delta, objects)
              const rootId = getMindMapRootId(nodeId, reordered)
              commitCanvasState({ objects: layoutMindMapTree(rootId, reordered, "horizontal") }, "Düğüm sırası değişti")
            }}
            onRefreshBoard={() => loadBoard(false)}
            onCommentsUpdated={setComments}
            onOpenCopyToBoard={() => {
              setExportInitialSection("copy")
              setExportOpen(true)
            }}
          />
        )}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          MODALLAR & SUNUM MODU KONTROL ÇUBUĞU
          ═══════════════════════════════════════════════════════════════════ */}
      <CommandPaletteModal
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        actions={commandActions}
      />

      <TemplateGalleryModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        mode="insert_or_create"
        sourceBoardId={board.id}
        onInsertTemplate={handleInsertTemplate}
        onCreateBoardFromTemplate={handleCreateBoardFromTemplate}
      />

      <SharePermissionsModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        board={board}
        members={members}
        permissions={permissions}
        meta={meta}
        canShare={Boolean(effPerms?.canShare)}
        onUpdated={() => loadBoard(false)}
      />

      <VersionHistoryModal
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        boardId={board.id}
        versions={versions}
        readOnly={readOnly}
        onVersionChanged={() => loadBoard(false)}
      />

      <ExportAndCopyModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        initialSection={exportInitialSection}
        board={board}
        objects={objects}
        connections={connections}
        frames={frames}
        layers={layers}
        viewport={viewport}
        containerSize={containerSize}
        selectedObjectIds={selectedObjectIds}
        selectedFrameId={selectedFrameId}
        onImportJson={(parsed) => {
          if (!Array.isArray(parsed.objects)) {
            toast.error("JSON içinde geçerli pano nesneleri bulunamadı.")
            return
          }
          const inst = instantiateTemplateBlueprint({
            boardId: board.id,
            blueprint: {
              layers: parsed.layers || [],
              frames: parsed.frames || [],
              objects: parsed.objects || [],
              connections: parsed.connections || [],
            },
            userId: meta?.currentUser.id || "local-debug-user",
            existingLayerId: activeLayerId || layers[0]?.id,
          })
          commitCanvasState(
            {
              frames: [...frames, ...inst.frames],
              objects: [...objects, ...inst.objects],
              connections: [...connections, ...inst.connections],
            },
            "JSON içeriği içe aktarıldı"
          )
          toast.success(`${inst.objects.length} nesne JSON'dan içe aktarıldı`)
        }}
        onBoardDuplicated={(newId) => router.push(`/dashboard/beyaz-tahta/${newId}`)}
      />

      {presentationMode && (
        <PresentationControlBar
          frames={frames}
          activeSlideIndex={activeSlideIndex}
          onSelectSlide={goToPresentationSlide}
          onZoomIn={() => setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom * 1.15) }))}
          onZoomOut={() => setViewport((v) => ({ ...v, zoom: clampZoom(v.zoom / 1.15) }))}
          onSwitchBoard={(nextId) => router.push(`/dashboard/beyaz-tahta/${nextId}`)}
          onExit={() => {
            setPresentationMode(false)
            setInspectorOpen(true)
          }}
          allBoards={allBoards}
          currentBoardId={board.id}
        />
      )}
    </div>
  )
}
