/**
 * Collaboration Manager (Gerçek Zamanlı Eşzamanlı Çalışma, Varlık/İmleç ve Çakışma Yönetimi)
 *
 * - Sunucu bellek içi SSE yayın merkezi (mevcut Chat SSE mimarisiyle uyumlu)
 * - Aktif kullanıcı imleçleri, seçili nesneleri ve aktif araçları (30 sn TTL)
 * - Nesne/alan bazlı operasyonel birleştirme (CRDT-benzeri akıllı çakışma çözümleme:
 *   farklı alanlardaki eşzamanlı düzenlemeleri veri kaybetmeden birleştirir, aynı alan
 *   çakışmalarını istemciye raporlar).
 */

import { COLLABORATOR_COLORS } from "./constants"
import type {
  BoardConflictItem,
  BoardObject,
  BoardPresence,
  ToolMode,
} from "./types"

interface SseSubscriber {
  connectionId: string
  userId: string
  boardId: string
  controller: ReadableStreamDefaultController
}

interface InternalPresence extends BoardPresence {
  expiresAt: number
}

const PRESENCE_TTL_MS = 35_000

const globalForCollab = globalThis as unknown as {
  __sunumWbSseSubs?: Map<string, SseSubscriber>
  __sunumWbPresence?: Map<string, Map<string, InternalPresence>>
}

function getSubscribers(): Map<string, SseSubscriber> {
  if (!globalForCollab.__sunumWbSseSubs) {
    globalForCollab.__sunumWbSseSubs = new Map()
  }
  return globalForCollab.__sunumWbSseSubs
}

function getPresenceStore(): Map<string, Map<string, InternalPresence>> {
  if (!globalForCollab.__sunumWbPresence) {
    globalForCollab.__sunumWbPresence = new Map()
  }
  return globalForCollab.__sunumWbPresence
}

function hashColor(userId: string): string {
  let h = 0
  for (let i = 0; i < userId.length; i++) {
    h = (h * 31 + userId.charCodeAt(i)) >>> 0
  }
  return COLLABORATOR_COLORS[h % COLLABORATOR_COLORS.length]
}

export function registerBoardSseSubscriber(sub: SseSubscriber): void {
  getSubscribers().set(sub.connectionId, sub)
}

export function unregisterBoardSseSubscriber(connectionId: string): void {
  getSubscribers().delete(connectionId)
}

export function broadcastBoardEvent(params: {
  boardId: string
  event: string
  payload: unknown
  excludeUserId?: string
}): void {
  const subs = getSubscribers()
  const encoded = new TextEncoder().encode(
    `event: ${params.event}\ndata: ${JSON.stringify(params.payload)}\n\n`
  )
  for (const [connId, sub] of subs.entries()) {
    if (sub.boardId !== params.boardId) continue
    if (params.excludeUserId && sub.userId === params.excludeUserId) continue
    try {
      sub.controller.enqueue(encoded)
    } catch {
      subs.delete(connId)
    }
  }
}

function pruneExpiredPresence(boardMap: Map<string, InternalPresence>, now: number) {
  for (const [uid, entry] of boardMap.entries()) {
    if (entry.expiresAt <= now) {
      boardMap.delete(uid)
    }
  }
}

export function upsertBoardPresence(params: {
  boardId: string
  userId: string
  fullName: string
  avatarUrl?: string | null
  cursorX: number
  cursorY: number
  selectedObjectIds?: string[]
  activeTool?: ToolMode | null
}): BoardPresence[] {
  const store = getPresenceStore()
  let boardMap = store.get(params.boardId)
  if (!boardMap) {
    boardMap = new Map()
    store.set(params.boardId, boardMap)
  }
  const now = Date.now()
  pruneExpiredPresence(boardMap, now)

  const entry: InternalPresence = {
    id: `pres-${params.boardId}-${params.userId}`,
    boardId: params.boardId,
    userId: params.userId,
    fullName: params.fullName,
    avatarUrl: params.avatarUrl ?? null,
    color: hashColor(params.userId),
    cursorX: Math.round(params.cursorX),
    cursorY: Math.round(params.cursorY),
    selectedObjectIds: params.selectedObjectIds ?? [],
    activeTool: params.activeTool ?? "select",
    lastSeenAt: new Date(now).toISOString(),
    isOnline: true,
    expiresAt: now + PRESENCE_TTL_MS,
  }
  boardMap.set(params.userId, entry)

  const list = getBoardPresenceList(params.boardId)
  broadcastBoardEvent({
    boardId: params.boardId,
    event: "presence",
    payload: { presence: list },
    excludeUserId: params.userId,
  })
  return list
}

export function getBoardPresenceList(boardId: string): BoardPresence[] {
  const store = getPresenceStore()
  const boardMap = store.get(boardId)
  if (!boardMap) return []
  const now = Date.now()
  pruneExpiredPresence(boardMap, now)
  return Array.from(boardMap.values()).map(({ expiresAt: _exp, ...rest }) => rest)
}

export function removeBoardPresence(boardId: string, userId: string): void {
  const store = getPresenceStore()
  const boardMap = store.get(boardId)
  if (!boardMap) return
  boardMap.delete(userId)
  if (boardMap.size === 0) store.delete(boardId)
  broadcastBoardEvent({
    boardId,
    event: "presence",
    payload: { presence: getBoardPresenceList(boardId) },
    excludeUserId: userId,
  })
}

/**
 * Operasyonel Nesne Birleştirme (Alan Bazlı Çakışma Yönetimi)
 *
 * Eğer istemci eski bir nesne versiyonuyla güncelleme gönderirse:
 * - Kilitli (locked) nesnelere gelen dış konum değişiklikleri reddedilir.
 * - Sunucu ve istemcinin farklı alt-alanlarını (ör. biri pozisyon, diğeri metin/stil/etiket)
 *   veri kaybetmeden birleştirir ve conflict listesine ekler.
 */
export function mergeObjectWithConflictDetection(
  serverObj: BoardObject | undefined,
  incomingObj: BoardObject,
  actorId: string
): { merged: BoardObject; conflict: BoardConflictItem | null } {
  const now = new Date().toISOString()

  if (!serverObj) {
    return {
      merged: {
        ...incomingObj,
        version: Math.max(1, incomingObj.version || 1),
        updatedById: actorId,
        updatedAt: now,
      },
      conflict: null,
    }
  }

  // Normal sıra: istemci sürümü sunucu sürümüyle güncel
  if ((incomingObj.version ?? 0) >= (serverObj.version ?? 0)) {
    return {
      merged: {
        ...serverObj,
        ...incomingObj,
        style: { ...serverObj.style, ...incomingObj.style },
        content: { ...serverObj.content, ...incomingObj.content },
        version: (serverObj.version || 1) + 1,
        updatedById: actorId,
        updatedAt: now,
      },
      conflict: null,
    }
  }

  // Eşzamanlı düzenleme tespit edildi (serverObj.version > incomingObj.version)
  const changedFields: string[] = []
  if (serverObj.x !== incomingObj.x || serverObj.y !== incomingObj.y) changedFields.push("position")
  if (serverObj.width !== incomingObj.width || serverObj.height !== incomingObj.height) changedFields.push("size")
  if (JSON.stringify(serverObj.content) !== JSON.stringify(incomingObj.content)) changedFields.push("content")
  if (JSON.stringify(serverObj.style) !== JSON.stringify(incomingObj.style)) changedFields.push("style")

  // Alan bazlı birleştirme: kilit, ERP linki ve en güncel sunucu metadatası korunurken
  // farklı alan değişiklikleri birleştirilir
  const merged: BoardObject = {
    ...serverObj,
    x: serverObj.locked ? serverObj.x : incomingObj.x,
    y: serverObj.locked ? serverObj.y : incomingObj.y,
    width: serverObj.locked ? serverObj.width : incomingObj.width,
    height: serverObj.locked ? serverObj.height : incomingObj.height,
    style: { ...serverObj.style, ...incomingObj.style },
    content: {
      ...serverObj.content,
      ...incomingObj.content,
      // ERP bağlantısı sunucuda kurulduysa silinmesini önle
      erpLinkId: incomingObj.content.erpLinkId ?? serverObj.content.erpLinkId,
    },
    tagIds: Array.from(new Set([...(serverObj.tagIds || []), ...(incomingObj.tagIds || [])])),
    version: (serverObj.version || 1) + 1,
    updatedById: actorId,
    updatedAt: now,
  }

  return {
    merged,
    conflict: {
      entityType: "object",
      entityId: serverObj.id,
      localVersion: incomingObj.version,
      serverVersion: serverObj.version,
      resolution: "merged",
      changedFields,
    },
  }
}
