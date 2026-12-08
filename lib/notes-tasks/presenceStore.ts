/**
 * Notlar — Eş Zamanlı Düzenleme Varlık (Presence) Deposu
 *
 * Kısa aralıklı yoklama (heartbeat polling) ile "şu an X düzenliyor" bilgisini tutar.
 * Kalıcı WebSocket gerektirmeden sıcak sunucu bellek haritasında 30 sn TTL ile çalışır.
 */

import type { NotePresenceUser } from "./types"

interface InternalPresenceEntry extends NotePresenceUser {
  expiresAt: number
}

const PRESENCE_TTL_MS = 30_000

const globalForPresence = globalThis as unknown as {
  __sunumNotePresenceMap?: Map<string, Map<string, InternalPresenceEntry>>
}

function getStore(): Map<string, Map<string, InternalPresenceEntry>> {
  if (!globalForPresence.__sunumNotePresenceMap) {
    globalForPresence.__sunumNotePresenceMap = new Map()
  }
  return globalForPresence.__sunumNotePresenceMap
}

function pruneExpired(noteMap: Map<string, InternalPresenceEntry>, now: number) {
  for (const [uid, entry] of noteMap.entries()) {
    if (entry.expiresAt <= now) {
      noteMap.delete(uid)
    }
  }
}

export function touchNotePresence(
  noteId: string,
  user: { userId: string; fullName: string; avatarUrl?: string | null; isEditing?: boolean }
): NotePresenceUser[] {
  const store = getStore()
  let noteMap = store.get(noteId)
  if (!noteMap) {
    noteMap = new Map()
    store.set(noteId, noteMap)
  }

  const now = Date.now()
  pruneExpired(noteMap, now)

  noteMap.set(user.userId, {
    userId: user.userId,
    fullName: user.fullName,
    avatarUrl: user.avatarUrl ?? null,
    isEditing: user.isEditing !== false,
    lastSeenAt: new Date(now).toISOString(),
    expiresAt: now + PRESENCE_TTL_MS,
  })

  return getNotePresence(noteId, user.userId)
}

export function getNotePresence(noteId: string, excludeUserId?: string): NotePresenceUser[] {
  const store = getStore()
  const noteMap = store.get(noteId)
  if (!noteMap) return []

  const now = Date.now()
  pruneExpired(noteMap, now)

  const active: NotePresenceUser[] = []
  for (const entry of noteMap.values()) {
    if (excludeUserId && entry.userId === excludeUserId) continue
    active.push({
      userId: entry.userId,
      fullName: entry.fullName,
      avatarUrl: entry.avatarUrl,
      isEditing: entry.isEditing,
      lastSeenAt: entry.lastSeenAt,
    })
  }
  return active
}

export function clearNotePresence(noteId: string, userId: string): void {
  const store = getStore()
  const noteMap = store.get(noteId)
  if (!noteMap) return
  noteMap.delete(userId)
  if (noteMap.size === 0) store.delete(noteId)
}
