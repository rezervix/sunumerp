/**
 * Takvim Modülü — Çevrimdışı (Offline-First) Önbellek ve Taslak Eşitleme Motoru (J)
 *
 * Mevcut `lib/calculator/offline/calcOfflineSync.ts` kalıbıyla aynı yaklaşım:
 * - Yeni paket yok; tarayıcı `localStorage` + benzersiz `clientSyncId` (çift kayıt engeli).
 * - Son 14 gün / ileri 30 gün etkinlik önbelleği.
 * - Çevrimdışı oluşturma & düzenleme kuyruğu.
 * - Bağlantı dönünce eşitleme; sürüm çakışmasında kullanıcıya seçenek,
 *   kaynak çakışmasında sunucu kararı esastır.
 */

import type { CalendarEventOccurrence } from "./types"
import type { CalendarOfflineCacheSnapshot, CalendarOfflineQueueItem } from "./part2Types"

const CACHE_KEY_PREFIX = "sunum_calendar_offline_cache_v1:"
const QUEUE_KEY = "sunum_calendar_offline_queue_v1"

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined"
}

export function generateCalendarClientSyncId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `cal-sync-${crypto.randomUUID()}`
  }
  return `cal-sync-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function saveCalendarOfflineCache(snapshot: CalendarOfflineCacheSnapshot): void {
  if (!isBrowser()) return
  try {
    window.localStorage.setItem(
      `${CACHE_KEY_PREFIX}${snapshot.branchId}`,
      JSON.stringify(snapshot)
    )
  } catch {
    // Depolama kotası dolarsa sessizce geç
  }
}

export function loadCalendarOfflineCache(branchId: string): CalendarOfflineCacheSnapshot | null {
  if (!isBrowser()) return null
  try {
    const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${branchId}`)
    if (!raw) return null
    return JSON.parse(raw) as CalendarOfflineCacheSnapshot
  } catch {
    return null
  }
}

export function listCalendarOfflineQueue(): CalendarOfflineQueueItem[] {
  if (!isBrowser()) return []
  try {
    const raw = window.localStorage.getItem(QUEUE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeQueue(items: CalendarOfflineQueueItem[]): void {
  if (!isBrowser()) return
  try {
    window.localStorage.setItem(QUEUE_KEY, JSON.stringify(items))
  } catch {
    // ignore
  }
}

export function enqueueCalendarOfflineMutation(
  item: Omit<CalendarOfflineQueueItem, "clientSyncId" | "savedAt" | "status"> & {
    clientSyncId?: string
  }
): CalendarOfflineQueueItem {
  const queue = listCalendarOfflineQueue()
  const entry: CalendarOfflineQueueItem = {
    ...item,
    clientSyncId: item.clientSyncId || generateCalendarClientSyncId(),
    savedAt: new Date().toISOString(),
    status: "QUEUED",
    errorMessage: null,
    conflictDetail: null,
  }
  const idx = queue.findIndex((q) => q.clientSyncId === entry.clientSyncId)
  if (idx >= 0) queue[idx] = entry
  else queue.push(entry)
  writeQueue(queue)
  return entry
}

export function removeCalendarOfflineQueueItem(clientSyncId: string): void {
  writeQueue(listCalendarOfflineQueue().filter((q) => q.clientSyncId !== clientSyncId))
}

export function updateCalendarOfflineQueueItem(
  clientSyncId: string,
  patch: Partial<CalendarOfflineQueueItem>
): void {
  const queue = listCalendarOfflineQueue()
  const next = queue.map((q) => (q.clientSyncId === clientSyncId ? { ...q, ...patch } : q))
  writeQueue(next)
}

/**
 * Bekleyen çevrimdışı kuyruk öğelerini sırayla sunucuya eşitler.
 * - `clientSyncId` ile çift kayıt oluşumu engellenir.
 * - Kaynak çakışmasında (HTTP 409 + conflictResult.hasBlockingConflict) sunucu kararı esastır.
 * - Sürüm çakışmasında (HTTP 409 + versionConflict) kullanıcıya seçenek sunulmak üzere CONFLICT işaretlenir.
 */
export async function syncCalendarOfflineQueue(options?: {
  forceOverwriteClientSyncId?: string
}): Promise<{ synced: number; conflicts: number; errors: number }> {
  const queue = listCalendarOfflineQueue()
  let synced = 0
  let conflicts = 0
  let errors = 0

  for (const item of queue) {
    if (item.status === "SYNCED") continue
    if (
      item.status === "CONFLICT" &&
      options?.forceOverwriteClientSyncId !== item.clientSyncId
    ) {
      continue
    }

    updateCalendarOfflineQueueItem(item.clientSyncId, { status: "SYNCING", errorMessage: null })

    try {
      const isCreate = item.action === "create"
      const url = isCreate
        ? "/api/calendar/events"
        : `/api/calendar/events/${encodeURIComponent(item.targetEventId || "")}`

      const body = {
        ...item.payload,
        clientSyncId: item.clientSyncId,
        expectedVersion:
          options?.forceOverwriteClientSyncId === item.clientSyncId ? undefined : item.baseVersion,
      }

      const res = await fetch(url, {
        method: isCreate ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })

      if (res.ok) {
        synced++
        removeCalendarOfflineQueueItem(item.clientSyncId)
        continue
      }

      const json = await res.json().catch(() => ({}))
      if (res.status === 409) {
        conflicts++
        const isResource = Boolean(json.conflictResult?.hasBlockingConflict)
        updateCalendarOfflineQueueItem(item.clientSyncId, {
          status: "CONFLICT",
          errorMessage: json.error || "Çakışma algılandı.",
          conflictDetail: {
            kind: isResource ? "resource" : "version",
            serverVersion: json.serverVersion,
            message: json.error || "Sunucuda çakışma oluştu.",
            suggestions: json.conflictResult?.suggestions || [],
          },
        })
      } else {
        errors++
        updateCalendarOfflineQueueItem(item.clientSyncId, {
          status: "ERROR",
          errorMessage: json.error || `Eşitleme hatası (${res.status})`,
        })
      }
    } catch {
      errors++
      updateCalendarOfflineQueueItem(item.clientSyncId, {
        status: "QUEUED",
        errorMessage: "Bağlantı yok; bağlantı gelince tekrar denenecek.",
      })
    }
  }

  return { synced, conflicts, errors }
}

/** Önbellekteki etkinliklerle çevrimdışı bekleyen yeni taslakları birleştirir */
export function mergeCachedEventsWithOfflineDrafts(
  cached: CalendarEventOccurrence[],
  queue: CalendarOfflineQueueItem[]
): CalendarEventOccurrence[] {
  const result = [...cached]
  for (const q of queue) {
    if (q.action === "create" && q.status !== "SYNCED") {
      result.push({
        id: `offline-${q.clientSyncId}`,
        title: `[Çevrimdışı] ${q.payload.title || "Taslak Etkinlik"}`,
        date: q.payload.startDate,
        endDate: q.payload.endDate,
        type: "appointment",
        color: "var(--warn-fill)",
        colorKey: "warn",
        categoryName: "Çevrimdışı Kuyruk",
        allDay: Boolean(q.payload.allDay),
        location: q.payload.location || undefined,
        description: q.payload.description || undefined,
        status: "scheduled",
        canEdit: false,
        canDelete: false,
      })
    }
  }
  return result
}
