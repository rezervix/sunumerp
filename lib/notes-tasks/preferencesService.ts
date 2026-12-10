/**
 * Notlar & Görevler — Kullanıcı Bildirim Tercihleri, Klavye Kısayolları ve Tekrar-Önlemeli Bildirim Dağıtıcısı
 *
 * - Tercihler `UserNotesTasksPrefs` tablosunda kullanıcı bazlı saklanır.
 * - `dispatchFilteredNotesTasksNotifications`:
 *   1) Her alıcının ilgili bildirim kategorisi tercihini kontrol eder (kapalıysa göndermez).
 *   2) Aynı olay için aynı kullanıcıya tekrar bildirim üretmez (son 24 saatte aynı title+link+userId veya dedupKey kontrolü).
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { createNotificationMany } from "@/lib/services/notificationService"
import { safeJsonParse, toIsoString } from "./constants"

type NotificationPayloadItem = Parameters<typeof createNotificationMany>[0][number]
import {
  mergeNotificationPrefs,
  mergeShortcutPrefs,
  type NotesTasksNotificationCategory,
  type NotesTasksNotificationPrefs,
  type NotesTasksShortcutMap,
} from "./shortcutConfig"

export interface UserNotesTasksPrefsDTO {
  userId: string
  notificationPrefs: NotesTasksNotificationPrefs
  shortcuts: NotesTasksShortcutMap
  updatedAt: string | null
}

export async function getUserNotesTasksPrefs(userId: string): Promise<UserNotesTasksPrefsDTO> {
  const dbAny = prisma as any
  const row = await dbAny.userNotesTasksPrefs
    .findUnique({ where: { userId } })
    .catch(() => null)

  return {
    userId,
    notificationPrefs: mergeNotificationPrefs(
      row ? safeJsonParse<Partial<NotesTasksNotificationPrefs>>(row.notificationPrefsJson, {}) : {}
    ),
    shortcuts: mergeShortcutPrefs(
      row ? safeJsonParse<Partial<NotesTasksShortcutMap>>(row.shortcutsJson, {}) : {}
    ),
    updatedAt: row?.updatedAt ? toIsoString(row.updatedAt) : null,
  }
}

export async function updateUserNotesTasksPrefs(
  userId: string,
  patch: {
    notificationPrefs?: Partial<NotesTasksNotificationPrefs>
    shortcuts?: Partial<NotesTasksShortcutMap>
  }
): Promise<UserNotesTasksPrefsDTO> {
  const dbAny = prisma as any
  const current = await getUserNotesTasksPrefs(userId)

  const nextNotif = patch.notificationPrefs
    ? mergeNotificationPrefs({ ...current.notificationPrefs, ...patch.notificationPrefs })
    : current.notificationPrefs
  const nextShortcuts = patch.shortcuts
    ? mergeShortcutPrefs({ ...current.shortcuts, ...patch.shortcuts })
    : current.shortcuts

  const existing = await dbAny.userNotesTasksPrefs
    .findUnique({ where: { userId } })
    .catch(() => null)

  const saved = existing
    ? await dbAny.userNotesTasksPrefs.update({
        where: { userId },
        data: {
          notificationPrefsJson: JSON.stringify(nextNotif),
          shortcutsJson: JSON.stringify(nextShortcuts),
        },
      })
    : await dbAny.userNotesTasksPrefs.create({
        data: {
          userId,
          notificationPrefsJson: JSON.stringify(nextNotif),
          shortcutsJson: JSON.stringify(nextShortcuts),
        },
      })

  await createAuditLog({
    userId,
    action: "UPDATE",
    resource: "notifications",
    resourceId: userId,
    details: {
      entity: "UserNotesTasksPrefs",
      updatedNotificationPrefs: Boolean(patch.notificationPrefs),
      updatedShortcuts: Boolean(patch.shortcuts),
    },
  }).catch(() => undefined)

  return {
    userId,
    notificationPrefs: nextNotif,
    shortcuts: nextShortcuts,
    updatedAt: saved?.updatedAt ? toIsoString(saved.updatedAt) : new Date().toISOString(),
  }
}

/**
 * Not/Görev bildirimlerini kullanıcı tercihlerine göre süzer ve aynı olay için
 * aynı kullanıcıya mükerrer bildirim gönderilmesini engeller.
 */
export async function dispatchFilteredNotesTasksNotifications(
  items: NotificationPayloadItem[],
  category: NotesTasksNotificationCategory
): Promise<{ sent: number; skippedByPref: number; skippedDuplicate: number }> {
  if (!items || items.length === 0) {
    return { sent: 0, skippedByPref: 0, skippedDuplicate: 0 }
  }

  let skippedByPref = 0
  let skippedDuplicate = 0
  const eligible: NotificationPayloadItem[] = []

  try {
    const userIds = Array.from(new Set(items.map((i) => i.userId).filter(Boolean)))
    const dbAny = prisma as any
    const [prefRows, existingNotifs] = await Promise.all([
      dbAny.userNotesTasksPrefs
        .findMany({ where: { userId: { in: userIds } } })
        .catch(() => []),
      prisma.notification
        .findMany({ where: { userId: { in: userIds } } })
        .catch(() => []),
    ])

    const prefByUser = new Map<string, NotesTasksNotificationPrefs>()
    for (const row of prefRows) {
      prefByUser.set(
        row.userId,
        mergeNotificationPrefs(safeJsonParse(row.notificationPrefsJson, {}))
      )
    }

    const dedupWindowMs = 24 * 60 * 60 * 1000
    const nowMs = Date.now()
    const recentSignatures = new Set<string>()
    for (const n of existingNotifs as any[]) {
      const createdMs = n.createdAt ? new Date(n.createdAt).getTime() : 0
      if (nowMs - createdMs <= dedupWindowMs) {
        recentSignatures.add(`${n.userId}|${n.title}|${n.link || ""}|${n.message || ""}`)
      }
    }

    const batchSeen = new Set<string>()
    for (const item of items) {
      const prefs = prefByUser.get(item.userId) ?? mergeNotificationPrefs({})
      if (prefs[category] === false) {
        skippedByPref++
        continue
      }
      const sig = `${item.userId}|${item.title}|${item.link || ""}|${item.message || ""}`
      if (recentSignatures.has(sig) || batchSeen.has(sig)) {
        skippedDuplicate++
        continue
      }
      batchSeen.add(sig)
      eligible.push(item)
    }

    if (eligible.length > 0) {
      await createNotificationMany(eligible)
    }
  } catch (err) {
    console.warn("[NotesTasksPrefs] Bildirim süzme/gönderme hatası:", err)
  }

  return { sent: eligible.length, skippedByPref, skippedDuplicate }
}
