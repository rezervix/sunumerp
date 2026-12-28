/**
 * Board Persistence, Atomic Batch Sync, Duplication & Version Control Service
 *
 * Tüm CRUD, toplu nesne senkronizasyonu, pano/çerçeve kopyalama, versiyon alma,
 * iki versiyonu karşılaştırma (diff) ve güvenli geri yükleme işlemleri mevcut
 * `.local-db.json` / `lib/db.ts` veri katmanına kalıcı kaydedilir.
 */

import { runLocalDbBatch, prisma } from "@/lib/db"
import type { UserAccessContext } from "@/lib/notes-tasks/accessControl"
import { DEFAULT_BOARD_SETTINGS } from "./constants"
import {
  broadcastBoardEvent,
  getBoardPresenceList,
  mergeObjectWithConflictDetection,
} from "./collaboration"
import { resolveErpLinksForUser, syncBoardObjectToErp } from "./erpIntegration"
import { resolveBoardPermissions } from "./permissions"
import { instantiateTemplateBlueprint } from "./templateCatalog"
import type {
  Board,
  BoardCategory,
  BoardConflictItem,
  BoardConnection,
  BoardErpLink,
  BoardFrame,
  BoardLayer,
  BoardObject,
  BoardSyncOperation,
  BoardSyncResult,
  BoardTemplate,
  BoardVersion,
  BoardVersionDiff,
  BoardVisibility,
  HydratedBoardPayload,
} from "./types"

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

/**
 * Kullanıcının erişebildiği tüm panoları filtrelerle listeler.
 */
export async function listAccessibleBoards(
  ctx: UserAccessContext,
  filters: {
    tab?: "all" | "recent" | "favorites" | "personal" | "shared" | "department" | "project"
    category?: BoardCategory | "all"
    search?: string
    projectId?: string
    customerId?: string
  } = {}
): Promise<Board[]> {
  const snapshot = runLocalDbBatch((db) => ({
    result: {
      boards: (db.board || []) as Board[],
      permissions: (db.boardPermission || []) as any[],
      objects: (db.boardObject || []) as any[],
      erpLinks: (db.boardErpLink || []) as any[],
      members: (db.boardMember || []) as any[],
    },
    dirty: false,
  }))

  const permsByBoard = new Map<string, any[]>()
  for (const p of snapshot.permissions) {
    const list = permsByBoard.get(p.boardId) ?? []
    list.push(p)
    permsByBoard.set(p.boardId, list)
  }

  const objCounts = new Map<string, number>()
  for (const o of snapshot.objects) {
    objCounts.set(o.boardId, (objCounts.get(o.boardId) || 0) + 1)
  }

  const linkCounts = new Map<string, number>()
  for (const l of snapshot.erpLinks) {
    linkCounts.set(l.boardId, (linkCounts.get(l.boardId) || 0) + 1)
  }

  const memberCounts = new Map<string, number>()
  for (const m of snapshot.members) {
    memberCounts.set(m.boardId, (memberCounts.get(m.boardId) || 0) + 1)
  }

  const q = (filters.search || "").trim().toLowerCase()
  const accessible: Board[] = []

  for (const b of snapshot.boards) {
    if (b.isDeleted || b.isArchived) continue
    const eff = await resolveBoardPermissions(ctx, b, permsByBoard.get(b.id) ?? [])
    if (!eff.canView) continue

    const isFavorite = Array.isArray(b.favoriteByUserIds) && b.favoriteByUserIds.includes(ctx.userId)
    if (filters.projectId && b.projectId !== filters.projectId) continue
    if (filters.customerId && b.customerId !== filters.customerId) continue
    if (filters.category && filters.category !== "all" && b.category !== filters.category) continue

    if (filters.tab === "favorites" && !isFavorite) continue
    if (filters.tab === "personal" && b.ownerId !== ctx.userId) continue
    if (filters.tab === "shared" && b.visibility !== "shared" && (memberCounts.get(b.id) || 0) === 0) continue
    if (filters.tab === "department" && b.visibility !== "department") continue
    if (filters.tab === "project" && b.visibility !== "project" && !b.projectId) continue

    if (q) {
      const hay = `${b.title} ${b.description || ""} ${b.department || ""}`.toLowerCase()
      if (!hay.includes(q)) continue
    }

    accessible.push({
      ...b,
      objectCount: objCounts.get(b.id) || 0,
      erpLinkCount: linkCounts.get(b.id) || 0,
      memberCount: (memberCounts.get(b.id) || 0) + 1,
      isFavorite,
      effectivePermissions: eff,
    })
  }

  accessible.sort((a, b) => {
    if (filters.tab === "recent") {
      return String(b.lastOpenedAt || b.updatedAt).localeCompare(String(a.lastOpenedAt || a.updatedAt))
    }
    return String(b.updatedAt).localeCompare(String(a.updatedAt))
  })

  return accessible
}

/**
 * Yeni pano oluşturur (boş veya veritabanındaki bir şablondan).
 */
export async function createBoard(
  ctx: UserAccessContext,
  input: {
    title: string
    description?: string
    category?: BoardCategory
    visibility?: BoardVisibility
    department?: string | null
    branchId?: string
    projectId?: string | null
    customerId?: string | null
    templateId?: string | null
  }
): Promise<Board> {
  const now = new Date().toISOString()
  const boardId = uid("wb-board")
  const branchId = input.branchId || ctx.branchId || "local-debug-branch"

  const newBoard: Board = {
    id: boardId,
    title: input.title.trim() || "Yeni Beyaz Tahta",
    description: input.description?.trim() || "",
    category: input.category ?? (input.projectId ? "project" : "general"),
    visibility: input.visibility ?? (input.projectId ? "project" : "team"),
    department: input.department ?? ctx.department ?? null,
    branchId,
    ownerId: ctx.userId,
    ownerName: ctx.fullName,
    projectId: input.projectId ?? null,
    customerId: input.customerId ?? null,
    favoriteByUserIds: [],
    isArchived: false,
    isDeleted: false,
    settings: { ...DEFAULT_BOARD_SETTINGS },
    revision: 1,
    lastOpenedAt: now,
    createdAt: now,
    updatedAt: now,
  }

  runLocalDbBatch((db) => {
    if (!Array.isArray(db.board)) db.board = []
    if (!Array.isArray(db.boardLayer)) db.boardLayer = []
    if (!Array.isArray(db.boardFrame)) db.boardFrame = []
    if (!Array.isArray(db.boardObject)) db.boardObject = []
    if (!Array.isArray(db.boardConnection)) db.boardConnection = []
    if (!Array.isArray(db.boardHistory)) db.boardHistory = []
    if (!Array.isArray(db.boardVersion)) db.boardVersion = []

    db.board.push(newBoard)

    let createdLayers: BoardLayer[] = []
    let createdFrames: BoardFrame[] = []
    let createdObjects: BoardObject[] = []
    let createdConnections: BoardConnection[] = []

    if (input.templateId) {
      const tpl = (db.boardTemplate || []).find((t: BoardTemplate) => t.id === input.templateId)
      if (tpl && tpl.blueprint) {
        const inst = instantiateTemplateBlueprint({
          boardId,
          blueprint: tpl.blueprint,
          userId: ctx.userId,
        })
        createdLayers = inst.layers
        createdFrames = inst.frames
        createdObjects = inst.objects
        createdConnections = inst.connections
        tpl.usageCount = (tpl.usageCount || 0) + 1
      }
    }

    if (createdLayers.length === 0) {
      createdLayers = [
        {
          id: uid("wb-layer"),
          boardId,
          name: "Ana Katman",
          orderIndex: 0,
          visible: true,
          locked: false,
          opacity: 1,
          color: "#1267E6",
          createdById: ctx.userId,
          createdAt: now,
          updatedAt: now,
        },
      ]
    }

    db.boardLayer.push(...createdLayers)
    db.boardFrame.push(...createdFrames)
    db.boardObject.push(...createdObjects)
    db.boardConnection.push(...createdConnections)

    db.boardVersion.push({
      id: uid("wb-ver"),
      boardId,
      versionNumber: 1,
      name: "v1 — İlk Sürüm",
      description: input.templateId ? "Şablondan oluşturulan başlangıç sürümü" : "Başlangıç sürümü",
      snapshot: {
        objects: createdObjects,
        connections: createdConnections,
        frames: createdFrames,
        layers: createdLayers,
        settings: newBoard.settings,
      },
      objectCount: createdObjects.length,
      connectionCount: createdConnections.length,
      frameCount: createdFrames.length,
      createdById: ctx.userId,
      createdByName: ctx.fullName,
      isAutoSnapshot: true,
      restoredFromVersionId: null,
      createdAt: now,
    })

    db.boardHistory.push({
      id: uid("wb-hist"),
      boardId,
      actionType: "board.created",
      summary: `Pano oluşturuldu: ${newBoard.title}`,
      entityType: "board",
      entityId: boardId,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      createdAt: now,
    })

    return { result: true, dirty: true }
  })

  return newBoard
}

/**
 * Tek bir panoyu tüm ilişkili varlıkları ve yetki-filtreli canlı ERP kartlarıyla yükler.
 */
export async function getHydratedBoard(
  ctx: UserAccessContext,
  boardId: string
): Promise<HydratedBoardPayload | null> {
  const now = new Date().toISOString()
  const raw = runLocalDbBatch((db) => {
    const board = (db.board || []).find((b: Board) => b.id === boardId && !b.isDeleted) as Board | undefined
    if (!board) return { result: null, dirty: false }

    // Son açılma zamanını güncelle
    board.lastOpenedAt = now

    return {
      result: {
        board: { ...board },
        objects: (db.boardObject || []).filter((o: any) => o.boardId === boardId) as BoardObject[],
        connections: (db.boardConnection || []).filter((c: any) => c.boardId === boardId) as BoardConnection[],
        frames: (db.boardFrame || []).filter((f: any) => f.boardId === boardId) as BoardFrame[],
        layers: (db.boardLayer || []).filter((l: any) => l.boardId === boardId) as BoardLayer[],
        comments: (db.boardComment || []).filter((c: any) => c.boardId === boardId),
        tags: (db.boardTag || []).filter((t: any) => !t.boardId || t.boardId === boardId),
        members: (db.boardMember || []).filter((m: any) => m.boardId === boardId),
        permissions: (db.boardPermission || []).filter((p: any) => p.boardId === boardId),
        versions: (db.boardVersion || [])
          .filter((v: any) => v.boardId === boardId)
          .map(({ snapshot: _s, ...rest }: any) => rest)
          .sort((a: any, b: any) => b.versionNumber - a.versionNumber),
        history: (db.boardHistory || [])
          .filter((h: any) => h.boardId === boardId)
          .sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt)))
          .slice(0, 80),
        erpLinks: (db.boardErpLink || []).filter((l: any) => l.boardId === boardId) as BoardErpLink[],
        attachments: (db.boardAttachment || []).filter((a: any) => a.boardId === boardId),
      },
      dirty: true,
    }
  })

  if (!raw) return null

  const effectivePermissions = await resolveBoardPermissions(ctx, raw.board, raw.permissions)
  if (!effectivePermissions.canView) {
    throw new Error("FORBIDDEN")
  }

  // Canlı ERP bağlantılarını kullanıcının yetkisine göre çöz
  const resolvedLinks = await resolveErpLinksForUser(ctx, raw.erpLinks)
  const linkByObjId = new Map(resolvedLinks.map((l) => [l.objectId, l]))

  // Nesnelere canlı ERP anlık görüntüsünü ekle (unauthorized ise hassas içeriği maskele)
  const hydratedObjects: BoardObject[] = raw.objects.map((o) => {
    const link = linkByObjId.get(o.id)
    if (!link) return o
    const snap = link.liveSnapshot
    if (snap && !snap.authorized) {
      return {
        ...o,
        content: {
          ...o.content,
          title: snap.title,
          description: snap.subtitle ?? "",
          status: null,
          erpLinkId: link.id,
          erpSnapshot: snap,
        },
      }
    }
    return {
      ...o,
      content: {
        ...o.content,
        ...(snap?.exists && snap.title ? { title: snap.title } : {}),
        ...(snap?.exists && snap.status ? { status: snap.status } : {}),
        ...(snap?.exists && snap.priority ? { priority: snap.priority as any } : {}),
        ...(snap?.exists && snap.assigneeId ? { assigneeId: snap.assigneeId } : {}),
        ...(snap?.exists && snap.assigneeName ? { assigneeName: snap.assigneeName } : {}),
        ...(snap?.exists && snap.dueDate ? { dueDate: snap.dueDate } : {}),
        erpLinkId: link.id,
        erpSnapshot: snap ?? null,
      },
    }
  })

  // En az bir katman garantile
  const layers =
    raw.layers.length > 0
      ? raw.layers.sort((a, b) => a.orderIndex - b.orderIndex)
      : [
          {
            id: "layer-default",
            boardId,
            name: "Ana Katman",
            orderIndex: 0,
            visible: true,
            locked: false,
            opacity: 1,
            color: "#1267E6",
            createdById: raw.board.ownerId,
            createdAt: raw.board.createdAt,
            updatedAt: raw.board.updatedAt,
          },
        ]

  return {
    board: {
      ...raw.board,
      isFavorite:
        Array.isArray(raw.board.favoriteByUserIds) &&
        raw.board.favoriteByUserIds.includes(ctx.userId),
      effectivePermissions,
    },
    objects: hydratedObjects,
    connections: raw.connections,
    frames: raw.frames.sort((a, b) => a.orderIndex - b.orderIndex),
    layers,
    comments: raw.comments,
    tags: raw.tags,
    members: raw.members,
    permissions: raw.permissions,
    versions: raw.versions,
    history: raw.history,
    erpLinks: resolvedLinks,
    attachments: raw.attachments,
    presence: getBoardPresenceList(boardId),
    effectivePermissions,
  }
}

/**
 * Atomik Toplu Kayıt & Operasyonel Senkronizasyon (`POST /api/whiteboards/[id]/sync`)
 * - Tek disk yazmasıyla yüksek performans
 * - Nesne bazlı çakışma tespiti ve alan bazlı birleştirme
 * - Bağlı ERP kayıtlarına döngü-korumalı çift yönlü senkronizasyon
 * - Gerçek zamanlı SSE yayını
 */
export async function applyBoardSyncOperation(
  ctx: UserAccessContext,
  boardId: string,
  op: BoardSyncOperation
): Promise<BoardSyncResult> {
  const now = new Date().toISOString()
  const conflicts: BoardConflictItem[] = []
  const objectsToSyncErp: Array<{ link: BoardErpLink; obj: BoardObject }> = []

  const batchResult = runLocalDbBatch((db) => {
    const boardIdx = (db.board || []).findIndex((b: Board) => b.id === boardId && !b.isDeleted)
    if (boardIdx < 0) throw new Error("NOT_FOUND")
    const board = db.board![boardIdx] as Board

    if (!Array.isArray(db.boardObject)) db.boardObject = []
    if (!Array.isArray(db.boardConnection)) db.boardConnection = []
    if (!Array.isArray(db.boardFrame)) db.boardFrame = []
    if (!Array.isArray(db.boardLayer)) db.boardLayer = []
    if (!Array.isArray(db.boardTag)) db.boardTag = []
    if (!Array.isArray(db.boardErpLink)) db.boardErpLink = []
    if (!Array.isArray(db.boardHistory)) db.boardHistory = []

    const linksByObjId = new Map<string, BoardErpLink>(
      (db.boardErpLink as BoardErpLink[])
        .filter((l) => l.boardId === boardId)
        .map((l) => [l.objectId, l])
    )

    // 1. Layers
    if (op.upsertLayers && op.upsertLayers.length > 0) {
      for (const layer of op.upsertLayers) {
        const idx = db.boardLayer.findIndex((l: any) => l.id === layer.id && l.boardId === boardId)
        const nextLayer = { ...layer, boardId, updatedAt: now }
        if (idx >= 0) db.boardLayer[idx] = { ...db.boardLayer[idx], ...nextLayer }
        else db.boardLayer.push({ ...nextLayer, createdById: ctx.userId, createdAt: now })
      }
    }
    if (op.deleteLayerIds && op.deleteLayerIds.length > 0) {
      const delSet = new Set(op.deleteLayerIds)
      db.boardLayer = db.boardLayer.filter((l: any) => !(l.boardId === boardId && delSet.has(l.id)))
    }

    // 2. Frames
    if (op.upsertFrames && op.upsertFrames.length > 0) {
      for (const fr of op.upsertFrames) {
        const idx = db.boardFrame.findIndex((f: any) => f.id === fr.id && f.boardId === boardId)
        if (idx >= 0) {
          const existing = db.boardFrame[idx]
          db.boardFrame[idx] = {
            ...existing,
            ...fr,
            boardId,
            version: (existing.version || 1) + 1,
            updatedAt: now,
          }
        } else {
          db.boardFrame.push({
            ...fr,
            boardId,
            version: 1,
            createdById: ctx.userId,
            createdAt: now,
            updatedAt: now,
          })
        }
      }
    }
    if (op.deleteFrameIds && op.deleteFrameIds.length > 0) {
      const delSet = new Set(op.deleteFrameIds)
      db.boardFrame = db.boardFrame.filter((f: any) => !(f.boardId === boardId && delSet.has(f.id)))
    }

    // 3. Objects (Çakışma tespitli operasyonel birleştirme)
    if (op.upsertObjects && op.upsertObjects.length > 0) {
      for (const rawObj of op.upsertObjects) {
        // Anlık ERP snapshot alanını disk JSON'ına gereksiz yazma
        const cleanContent = { ...(rawObj.content || {}) }
        delete cleanContent.erpSnapshot
        const incoming: BoardObject = { ...rawObj, boardId, content: cleanContent }

        const idx = db.boardObject.findIndex((o: any) => o.id === incoming.id && o.boardId === boardId)
        const existing = idx >= 0 ? (db.boardObject[idx] as BoardObject) : undefined
        const { merged, conflict } = mergeObjectWithConflictDetection(existing, incoming, ctx.userId)
        if (conflict) conflicts.push(conflict)

        if (idx >= 0) db.boardObject[idx] = merged
        else db.boardObject.push({ ...merged, createdById: ctx.userId, createdAt: now })

        const erpLink = linksByObjId.get(merged.id)
        if (erpLink && erpLink.syncDirection !== "reference") {
          objectsToSyncErp.push({ link: erpLink, obj: merged })
        }
      }
    }
    if (op.deleteObjectIds && op.deleteObjectIds.length > 0) {
      const delSet = new Set(op.deleteObjectIds)
      db.boardObject = db.boardObject.filter((o: any) => !(o.boardId === boardId && delSet.has(o.id)))
      // Silinen nesneye ait bağlantı & ERP link temizliği
      db.boardConnection = db.boardConnection.filter(
        (c: any) =>
          !(c.boardId === boardId && (delSet.has(c.sourceObjectId) || delSet.has(c.targetObjectId)))
      )
      db.boardErpLink = db.boardErpLink.filter(
        (l: any) => !(l.boardId === boardId && delSet.has(l.objectId))
      )
    }

    // 4. Connections
    if (op.upsertConnections && op.upsertConnections.length > 0) {
      for (const c of op.upsertConnections) {
        const idx = db.boardConnection.findIndex((x: any) => x.id === c.id && x.boardId === boardId)
        if (idx >= 0) {
          db.boardConnection[idx] = {
            ...db.boardConnection[idx],
            ...c,
            boardId,
            version: (db.boardConnection[idx].version || 1) + 1,
            updatedAt: now,
          }
        } else {
          db.boardConnection.push({
            ...c,
            boardId,
            version: 1,
            createdById: ctx.userId,
            createdAt: now,
            updatedAt: now,
          })
        }
      }
    }
    if (op.deleteConnectionIds && op.deleteConnectionIds.length > 0) {
      const delSet = new Set(op.deleteConnectionIds)
      db.boardConnection = db.boardConnection.filter(
        (c: any) => !(c.boardId === boardId && delSet.has(c.id))
      )
    }

    // 5. Tags
    if (op.upsertTags && op.upsertTags.length > 0) {
      for (const t of op.upsertTags) {
        const idx = db.boardTag.findIndex((x: any) => x.id === t.id)
        if (idx >= 0) db.boardTag[idx] = { ...db.boardTag[idx], ...t }
        else db.boardTag.push({ ...t, createdById: ctx.userId, createdAt: now })
      }
    }
    if (op.deleteTagIds && op.deleteTagIds.length > 0) {
      const delSet = new Set(op.deleteTagIds)
      db.boardTag = db.boardTag.filter((t: any) => !delSet.has(t.id))
    }

    // 6. Board Meta & Revision bump
    const nextRevision = (board.revision || 1) + 1
    db.board![boardIdx] = {
      ...board,
      ...(op.boardMeta || {}),
      settings: op.boardMeta?.settings
        ? { ...board.settings, ...op.boardMeta.settings }
        : board.settings,
      revision: nextRevision,
      updatedAt: now,
    }

    if (op.summary) {
      db.boardHistory.push({
        id: uid("wb-hist"),
        boardId,
        actionType: "canvas.updated",
        summary: op.summary,
        entityType: "board",
        entityId: boardId,
        actorId: ctx.userId,
        actorName: ctx.fullName,
        createdAt: now,
      })
    }

    return {
      result: {
        revision: nextRevision,
        savedAt: now,
        conflicts,
        mergedObjects: db.boardObject.filter((o: any) => o.boardId === boardId) as BoardObject[],
        mergedConnections: db.boardConnection.filter((c: any) => c.boardId === boardId) as BoardConnection[],
        mergedFrames: db.boardFrame.filter((f: any) => f.boardId === boardId) as BoardFrame[],
        mergedLayers: db.boardLayer.filter((l: any) => l.boardId === boardId) as BoardLayer[],
      },
      dirty: true,
    }
  })

  // Çift yönlü ERP senkronizasyonu (Board → ERP)
  for (const item of objectsToSyncErp) {
    await syncBoardObjectToErp({ ctx, link: item.link, obj: item.obj }).catch(() => {})
  }

  // Gerçek zamanlı SSE yayını
  broadcastBoardEvent({
    boardId,
    event: "board_synced",
    payload: {
      boardId,
      revision: batchResult.revision,
      clientId: op.clientId,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      savedAt: now,
      upsertObjects: op.upsertObjects?.map((o) =>
        batchResult.mergedObjects.find((m) => m.id === o.id) || o
      ),
      deleteObjectIds: op.deleteObjectIds,
      upsertConnections: op.upsertConnections,
      deleteConnectionIds: op.deleteConnectionIds,
      upsertFrames: op.upsertFrames,
      deleteFrameIds: op.deleteFrameIds,
      upsertLayers: op.upsertLayers,
      deleteLayerIds: op.deleteLayerIds,
    },
    excludeUserId: undefined,
  })

  return batchResult
}

/**
 * Pano çoğaltma veya belirli çerçeve / seçili nesneleri başka panoya kopyalama.
 */
export async function duplicateBoardOrCopySelection(
  ctx: UserAccessContext,
  params: {
    sourceBoardId: string
    mode: "full_board" | "copy_frame" | "copy_objects"
    targetBoardId?: string
    frameId?: string
    objectIds?: string[]
    newTitle?: string
  }
): Promise<{ targetBoardId: string; copiedObjects: number; copiedFrames: number }> {
  const now = new Date().toISOString()

  return runLocalDbBatch((db) => {
    const srcBoard = (db.board || []).find((b: Board) => b.id === params.sourceBoardId && !b.isDeleted) as Board | undefined
    if (!srcBoard) throw new Error("Kaynak pano bulunamadı.")

    const srcLayers = (db.boardLayer || []).filter((l: any) => l.boardId === params.sourceBoardId)
    const srcFrames = (db.boardFrame || []).filter((f: any) => f.boardId === params.sourceBoardId)
    const srcObjects = (db.boardObject || []).filter((o: any) => o.boardId === params.sourceBoardId)
    const srcConns = (db.boardConnection || []).filter((c: any) => c.boardId === params.sourceBoardId)

    let targetBoardId = params.targetBoardId || ""
    const layerMap = new Map<string, string>()
    const frameMap = new Map<string, string>()
    const objMap = new Map<string, string>()

    if (params.mode === "full_board") {
      targetBoardId = uid("wb-board")
      const newBoard: Board = {
        ...srcBoard,
        id: targetBoardId,
        title: params.newTitle?.trim() || `${srcBoard.title} (Kopya)`,
        ownerId: ctx.userId,
        ownerName: ctx.fullName,
        favoriteByUserIds: [],
        revision: 1,
        lastOpenedAt: now,
        createdAt: now,
        updatedAt: now,
      }
      db.board!.push(newBoard)

      for (const l of srcLayers) {
        const nid = uid("wb-layer")
        layerMap.set(l.id, nid)
        db.boardLayer!.push({ ...l, id: nid, boardId: targetBoardId, createdById: ctx.userId, createdAt: now, updatedAt: now })
      }
      for (const f of srcFrames) {
        const nid = uid("wb-frame")
        frameMap.set(f.id, nid)
        db.boardFrame!.push({
          ...f,
          id: nid,
          boardId: targetBoardId,
          layerId: layerMap.get(f.layerId) ?? Array.from(layerMap.values())[0],
          version: 1,
          createdById: ctx.userId,
          createdAt: now,
          updatedAt: now,
        })
      }
      for (const o of srcObjects) objMap.set(o.id, uid("wb-obj"))
      for (const o of srcObjects) {
        const cleanContent = JSON.parse(JSON.stringify(o.content || {}))
        delete cleanContent.erpLinkId
        delete cleanContent.erpSnapshot
        db.boardObject!.push({
          ...o,
          id: objMap.get(o.id),
          boardId: targetBoardId,
          layerId: layerMap.get(o.layerId) ?? Array.from(layerMap.values())[0],
          frameId: o.frameId ? (frameMap.get(o.frameId) ?? null) : null,
          parentNodeId: o.parentNodeId ? (objMap.get(o.parentNodeId) ?? null) : null,
          content: cleanContent,
          version: 1,
          createdById: ctx.userId,
          updatedById: ctx.userId,
          createdAt: now,
          updatedAt: now,
        })
      }
      for (const c of srcConns) {
        const ns = objMap.get(c.sourceObjectId)
        const nt = objMap.get(c.targetObjectId)
        if (ns && nt) {
          db.boardConnection!.push({
            ...c,
            id: uid("wb-conn"),
            boardId: targetBoardId,
            sourceObjectId: ns,
            targetObjectId: nt,
            version: 1,
            createdById: ctx.userId,
            createdAt: now,
            updatedAt: now,
          })
        }
      }

      return {
        result: { targetBoardId, copiedObjects: srcObjects.length, copiedFrames: srcFrames.length },
        dirty: true,
      }
    }

    // Copy Frame or Selected Objects into targetBoardId
    const targetBoard = (db.board || []).find((b: Board) => b.id === targetBoardId && !b.isDeleted)
    if (!targetBoard) throw new Error("Hedef pano bulunamadı.")
    const targetLayer = (db.boardLayer || []).find((l: any) => l.boardId === targetBoardId)
    const fallbackLayerId = targetLayer?.id ?? uid("wb-layer")
    if (!targetLayer) {
      db.boardLayer!.push({
        id: fallbackLayerId,
        boardId: targetBoardId,
        name: "Ana Katman",
        orderIndex: 0,
        visible: true,
        locked: false,
        opacity: 1,
        color: "#1267E6",
        createdById: ctx.userId,
        createdAt: now,
        updatedAt: now,
      })
    }

    let pickedFrames: BoardFrame[] = []
    let pickedObjects: BoardObject[] = []
    if (params.mode === "copy_frame" && params.frameId) {
      const fr = srcFrames.find((f: any) => f.id === params.frameId)
      if (!fr) throw new Error("Kopyalanacak çerçeve bulunamadı.")
      pickedFrames = [fr]
      pickedObjects = srcObjects.filter(
        (o: any) =>
          o.frameId === fr.id ||
          (o.x >= fr.x && o.x + o.width <= fr.x + fr.width && o.y >= fr.y && o.y + o.height <= fr.y + fr.height)
      )
    } else if (params.objectIds && params.objectIds.length > 0) {
      const idSet = new Set(params.objectIds)
      pickedObjects = srcObjects.filter((o: any) => idSet.has(o.id))
    }

    const offset = targetBoardId === params.sourceBoardId ? 60 : 40
    for (const f of pickedFrames) {
      const nid = uid("wb-frame")
      frameMap.set(f.id, nid)
      db.boardFrame!.push({
        ...f,
        id: nid,
        boardId: targetBoardId,
        x: f.x + offset,
        y: f.y + offset,
        layerId: fallbackLayerId,
        version: 1,
        createdById: ctx.userId,
        createdAt: now,
        updatedAt: now,
      })
    }

    for (const o of pickedObjects) objMap.set(o.id, uid("wb-obj"))
    for (const o of pickedObjects) {
      const cleanContent = JSON.parse(JSON.stringify(o.content || {}))
      delete cleanContent.erpLinkId
      delete cleanContent.erpSnapshot
      db.boardObject!.push({
        ...o,
        id: objMap.get(o.id),
        boardId: targetBoardId,
        x: o.x + offset,
        y: o.y + offset,
        layerId: fallbackLayerId,
        frameId: o.frameId ? (frameMap.get(o.frameId) ?? null) : null,
        parentNodeId: o.parentNodeId ? (objMap.get(o.parentNodeId) ?? null) : null,
        content: cleanContent,
        version: 1,
        createdById: ctx.userId,
        updatedById: ctx.userId,
        createdAt: now,
        updatedAt: now,
      })
    }

    for (const c of srcConns) {
      const ns = objMap.get(c.sourceObjectId)
      const nt = objMap.get(c.targetObjectId)
      if (ns && nt) {
        db.boardConnection!.push({
          ...c,
          id: uid("wb-conn"),
          boardId: targetBoardId,
          sourceObjectId: ns,
          targetObjectId: nt,
          version: 1,
          createdById: ctx.userId,
          createdAt: now,
          updatedAt: now,
        })
      }
    }

    targetBoard.revision = (targetBoard.revision || 1) + 1
    targetBoard.updatedAt = now

    return {
      result: { targetBoardId, copiedObjects: pickedObjects.length, copiedFrames: pickedFrames.length },
      dirty: true,
    }
  })
}

/**
 * Yeni adlandırılmış pano versiyonu kaydeder.
 */
export function createBoardVersionSnapshot(
  ctx: UserAccessContext,
  boardId: string,
  params: { name: string; description?: string; isAutoSnapshot?: boolean; restoredFromVersionId?: string | null }
): BoardVersion {
  const now = new Date().toISOString()
  return runLocalDbBatch((db) => {
    const board = (db.board || []).find((b: Board) => b.id === boardId && !b.isDeleted) as Board | undefined
    if (!board) throw new Error("Pano bulunamadı.")
    if (!Array.isArray(db.boardVersion)) db.boardVersion = []
    if (!Array.isArray(db.boardHistory)) db.boardHistory = []

    const existingVersions = db.boardVersion.filter((v: any) => v.boardId === boardId)
    const nextNum = existingVersions.reduce((m: number, v: any) => Math.max(m, v.versionNumber || 0), 0) + 1

    const objects = JSON.parse(JSON.stringify((db.boardObject || []).filter((o: any) => o.boardId === boardId)))
    const connections = JSON.parse(JSON.stringify((db.boardConnection || []).filter((c: any) => c.boardId === boardId)))
    const frames = JSON.parse(JSON.stringify((db.boardFrame || []).filter((f: any) => f.boardId === boardId)))
    const layers = JSON.parse(JSON.stringify((db.boardLayer || []).filter((l: any) => l.boardId === boardId)))

    const version: BoardVersion = {
      id: uid("wb-ver"),
      boardId,
      versionNumber: nextNum,
      name: params.name.trim() || `v${nextNum}`,
      description: params.description?.trim() || "",
      snapshot: {
        objects,
        connections,
        frames,
        layers,
        settings: { ...board.settings },
      },
      objectCount: objects.length,
      connectionCount: connections.length,
      frameCount: frames.length,
      createdById: ctx.userId,
      createdByName: ctx.fullName,
      isAutoSnapshot: Boolean(params.isAutoSnapshot),
      restoredFromVersionId: params.restoredFromVersionId ?? null,
      createdAt: now,
    }

    db.boardVersion.push(version)
    db.boardHistory.push({
      id: uid("wb-hist"),
      boardId,
      actionType: "version.created",
      summary: `Versiyon oluşturuldu: ${version.name}`,
      entityType: "version",
      entityId: version.id,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      createdAt: now,
    })

    return { result: version, dirty: true }
  })
}

/**
 * İki versiyon arasındaki farkları (eklenen, silinen, değiştirilen nesneler/çerçeveler/bağlantılar) hesaplar.
 */
export function compareBoardVersions(boardId: string, fromVersionId: string, toVersionId: string): BoardVersionDiff {
  return runLocalDbBatch((db) => {
    const versions = (db.boardVersion || []).filter((v: any) => v.boardId === boardId) as BoardVersion[]
    const vFrom = versions.find((v) => v.id === fromVersionId)
    const vTo = versions.find((v) => v.id === toVersionId)
    if (!vFrom || !vTo) throw new Error("Karşılaştırılacak versiyonlar bulunamadı.")

    const fromMap = new Map((vFrom.snapshot?.objects || []).map((o) => [o.id, o]))
    const toMap = new Map((vTo.snapshot?.objects || []).map((o) => [o.id, o]))

    const addedObjects: BoardVersionDiff["addedObjects"] = []
    const removedObjects: BoardVersionDiff["removedObjects"] = []
    const modifiedObjects: BoardVersionDiff["modifiedObjects"] = []

    for (const [id, obj] of toMap) {
      const prev = fromMap.get(id)
      if (!prev) {
        addedObjects.push({ id, type: obj.type, title: obj.content?.title || obj.content?.text || obj.type })
      } else {
        const changedFields: string[] = []
        if (prev.x !== obj.x || prev.y !== obj.y) changedFields.push("Konum")
        if (prev.width !== obj.width || prev.height !== obj.height) changedFields.push("Boyut")
        if ((prev.content?.title || "") !== (obj.content?.title || "")) changedFields.push("Başlık")
        if ((prev.content?.text || "") !== (obj.content?.text || "")) changedFields.push("Metin")
        if ((prev.content?.status || "") !== (obj.content?.status || "")) changedFields.push("Durum")
        if (prev.style?.backgroundColor !== obj.style?.backgroundColor) changedFields.push("Renk")
        if (changedFields.length > 0) {
          modifiedObjects.push({
            id,
            type: obj.type,
            title: obj.content?.title || obj.content?.text || obj.type,
            changedFields,
          })
        }
      }
    }

    for (const [id, obj] of fromMap) {
      if (!toMap.has(id)) {
        removedObjects.push({ id, type: obj.type, title: obj.content?.title || obj.content?.text || obj.type })
      }
    }

    const fromFrameIds = new Set((vFrom.snapshot?.frames || []).map((f) => f.id))
    const toFrameIds = new Set((vTo.snapshot?.frames || []).map((f) => f.id))
    const fromConnIds = new Set((vFrom.snapshot?.connections || []).map((c) => c.id))
    const toConnIds = new Set((vTo.snapshot?.connections || []).map((c) => c.id))

    return {
      result: {
        fromVersion: {
          id: vFrom.id,
          versionNumber: vFrom.versionNumber,
          name: vFrom.name,
          createdAt: vFrom.createdAt,
          createdByName: vFrom.createdByName,
        },
        toVersion: {
          id: vTo.id,
          versionNumber: vTo.versionNumber,
          name: vTo.name,
          createdAt: vTo.createdAt,
          createdByName: vTo.createdByName,
        },
        addedObjects,
        removedObjects,
        modifiedObjects,
        addedFrames: Array.from(toFrameIds).filter((id) => !fromFrameIds.has(id)).length,
        removedFrames: Array.from(fromFrameIds).filter((id) => !toFrameIds.has(id)).length,
        addedConnections: Array.from(toConnIds).filter((id) => !fromConnIds.has(id)).length,
        removedConnections: Array.from(fromConnIds).filter((id) => !toConnIds.has(id)).length,
      },
      dirty: false,
    }
  })
}

/**
 * Güvenli Versiyon Geri Yükleme (Bölüm 4.9):
 * Mevcut pano durumunun üzerine kontrolsüz yazmaz — ÖNCE mevcut durumu otomatik yedek
 * versiyonu olarak kaydeder, ardından hedef sürümü geri yükleyip yeni bir denetlenebilir sürüm oluşturur.
 */
export function restoreBoardVersionSafely(
  ctx: UserAccessContext,
  boardId: string,
  targetVersionId: string
): { backupVersion: BoardVersion; restoredVersion: BoardVersion; revision: number } {
  // 1. Mevcut durumu koruma amaçlı otomatik yedekle
  const backupVersion = createBoardVersionSnapshot(ctx, boardId, {
    name: `Otomatik Yedek (Geri Yükleme Öncesi)`,
    description: "Önceki sürüme dönülmeden önce mevcut durum güvenle arşivlendi.",
    isAutoSnapshot: true,
  })

  const now = new Date().toISOString()
  const { restoredName, revision } = runLocalDbBatch((db) => {
    const target = (db.boardVersion || []).find(
      (v: any) => v.boardId === boardId && v.id === targetVersionId
    ) as BoardVersion | undefined
    if (!target || !target.snapshot) throw new Error("Geri yüklenecek versiyon bulunamadı.")

    const boardIdx = (db.board || []).findIndex((b: Board) => b.id === boardId)
    if (boardIdx < 0) throw new Error("Pano bulunamadı.")

    db.boardObject = (db.boardObject || []).filter((o: any) => o.boardId !== boardId)
    db.boardConnection = (db.boardConnection || []).filter((c: any) => c.boardId !== boardId)
    db.boardFrame = (db.boardFrame || []).filter((f: any) => f.boardId !== boardId)
    db.boardLayer = (db.boardLayer || []).filter((l: any) => l.boardId !== boardId)

    db.boardObject.push(...JSON.parse(JSON.stringify(target.snapshot.objects || [])))
    db.boardConnection.push(...JSON.parse(JSON.stringify(target.snapshot.connections || [])))
    db.boardFrame.push(...JSON.parse(JSON.stringify(target.snapshot.frames || [])))
    db.boardLayer.push(...JSON.parse(JSON.stringify(target.snapshot.layers || [])))

    const nextRev = (db.board![boardIdx].revision || 1) + 1
    db.board![boardIdx] = {
      ...db.board![boardIdx],
      settings: target.snapshot.settings ?? db.board![boardIdx].settings,
      revision: nextRev,
      updatedAt: now,
    }

    db.boardHistory!.push({
      id: uid("wb-hist"),
      boardId,
      actionType: "version.restored",
      summary: `'${target.name}' sürümüne geri dönüldü (önceki durum '${backupVersion.name}' olarak korundu)`,
      entityType: "version",
      entityId: target.id,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      createdAt: now,
    })

    return { result: { restoredName: target.name, revision: nextRev }, dirty: true }
  })

  const restoredVersion = createBoardVersionSnapshot(ctx, boardId, {
    name: `Geri Yükleme ← ${restoredName}`,
    description: `${ctx.fullName} tarafından '${restoredName}' sürümünden geri yüklendi.`,
    isAutoSnapshot: false,
    restoredFromVersionId: targetVersionId,
  })

  broadcastBoardEvent({
    boardId,
    event: "version_restored",
    payload: { boardId, revision, restoredVersionId: restoredVersion.id, actorName: ctx.fullName },
  })

  return { backupVersion, restoredVersion, revision }
}

export async function getWhiteboardMetaLookups(ctx: UserAccessContext) {
  const [users, roles, branches, projects, customers] = await Promise.all([
    prisma.user.findMany({ take: 100 }).catch(() => []),
    prisma.role.findMany({ take: 50 }).catch(() => []),
    prisma.branch.findMany({ take: 30 }).catch(() => []),
    prisma.project.findMany({ take: 60 }).catch(() => []),
    prisma.customer.findMany({ take: 80 }).catch(() => []),
  ])

  const activeUsers = (users as any[])
    .filter((u) => u.isActive !== false)
    .map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.fullName || u.username,
      department: u.department || null,
      position: u.position || null,
      avatarUrl: u.avatarUrl || null,
    }))

  const departments = Array.from(
    new Set(activeUsers.map((u) => u.department).filter((d): d is string => Boolean(d)))
  )

  return {
    currentUser: {
      id: ctx.userId,
      username: ctx.username,
      fullName: ctx.fullName,
      department: ctx.department,
      branchId: ctx.branchId,
      isSuperAdmin: ctx.isSuperAdmin,
    },
    users: activeUsers,
    departments,
    roles: (roles as any[]).map((r) => ({ id: r.id, name: r.name })),
    branches: (branches as any[]).map((b) => ({ id: b.id, name: b.name, code: b.code })),
    projects: (projects as any[]).map((p) => ({ id: p.id, name: p.name, status: p.status, progress: p.progress })),
    customers: (customers as any[]).map((c) => ({
      id: c.id,
      name: c.name,
      company: c.company || c.name,
      status: c.status,
    })),
  }
}
