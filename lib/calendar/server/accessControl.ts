/**
 * Takvim Modülü — Tekil Sunucu Erişim, Paylaşım ve Delegasyon Servisi (A)
 *
 * Tüm yeni takvim uçları tekil `canViewEvent` ve `canEditEvent` karar motorunu kullanır:
 * - Seviye 1 (free_busy): yalnızca meşgul/müsait zaman bloğu
 * - Seviye 2 (view_details): özel olmayan etkinlik detayları salt okunur
 * - Seviye 3 (edit): asistan/editör (sahibi adına oluşturur/düzenler)
 * - Seviye 4 (delegate): tam yetkili delege (davetlere yanıt verir; canViewPrivate=true ise özel etkinlikleri görür)
 */

import { prisma } from "@/lib/db"
import type {
  CalendarAttendeeDTO,
  CalendarColorKey,
  CalendarEventRecord,
} from "../pure/types"
import type {
  CalendarShareDTO,
  CalendarShareLevel,
  CalendarShareTargetType,
} from "../pure/part2Types"
import { CALENDAR_SHARE_LEVEL_META } from "../pure/part2Types"
import { logCalendarAudit, type CalendarActor } from "./authHelper"

export interface ShareViewerContext {
  userId: string | null
  isAdmin?: boolean
  department?: string | null
  roleName?: string | null
}

export interface EffectiveSharePermission {
  level: CalendarShareLevel | null
  canViewPrivate: boolean
  isAssistant: boolean
}

export function resolveEffectiveShare(
  shares: CalendarShareDTO[],
  ownerUserId: string | null | undefined,
  viewer: ShareViewerContext
): EffectiveSharePermission {
  if (!ownerUserId || !viewer.userId) {
    return { level: null, canViewPrivate: false, isAssistant: false }
  }
  if (ownerUserId === viewer.userId) {
    return { level: "delegate", canViewPrivate: true, isAssistant: false }
  }

  let bestLevel: CalendarShareLevel | null = null
  let bestRank = 0
  let canViewPrivate = false
  let isAssistant = false

  for (const s of shares) {
    if (s.ownerUserId !== ownerUserId) continue
    const matches =
      (s.targetType === "user" && s.targetUserId === viewer.userId) ||
      (s.targetType === "department" &&
        Boolean(viewer.department) &&
        s.targetDepartment === viewer.department) ||
      (s.targetType === "role" &&
        Boolean(viewer.roleName) &&
        s.targetRoleName === viewer.roleName)
    if (!matches) continue

    const rank = CALENDAR_SHARE_LEVEL_META[s.level]?.rank ?? 0
    if (rank > bestRank) {
      bestRank = rank
      bestLevel = s.level
    }
    if (s.level === "delegate" && s.canViewPrivate) canViewPrivate = true
    if (s.isAssistant) isAssistant = true
  }

  return { level: bestLevel, canViewPrivate, isAssistant }
}

export type EventViewDecision = "full" | "free_busy_only" | "denied"

/**
 * Sunucu tarafı tekil `canViewEvent` kuralı:
 * Özel etkinlik detayı yetkisiz kullanıcıya hiçbir yoldan sızmaz.
 */
export function canViewEvent(
  event: Pick<CalendarEventRecord, "visibility" | "ownerId" | "createdById">,
  viewer: ShareViewerContext,
  attendees: CalendarAttendeeDTO[],
  shares: CalendarShareDTO[]
): EventViewDecision {
  const isOwner = Boolean(viewer.userId && event.ownerId && event.ownerId === viewer.userId)
  const isCreator = Boolean(viewer.userId && event.createdById && event.createdById === viewer.userId)
  const isAttendee = Boolean(
    viewer.userId && attendees.some((a) => a.userId && a.userId === viewer.userId)
  )

  const sharePerm = resolveEffectiveShare(shares, event.ownerId, viewer)

  // Özel etkinlikler: yalnız sahip, oluşturan, davetli veya canViewPrivate=true delege tam görür
  if (event.visibility === "private") {
    if (isOwner || isCreator || isAttendee) return "full"
    if (sharePerm.level === "delegate" && sharePerm.canViewPrivate) return "full"
    return "free_busy_only"
  }

  // Herkese açık veya ekip etkinlikleri
  if (isOwner || isCreator || isAttendee || viewer.isAdmin) return "full"
  if (sharePerm.level === "free_busy") return "free_busy_only"
  return "full"
}

export interface EventEditDecision {
  allowed: boolean
  isDelegate: boolean
  isOnBehalf: boolean
  reason?: string
}

/**
 * Sunucu tarafı tekil `canEditEvent` kuralı.
 */
export function canEditEvent(
  event: Pick<CalendarEventRecord, "ownerId" | "createdById" | "sourceType" | "visibility">,
  viewer: ShareViewerContext,
  shares: CalendarShareDTO[]
): EventEditDecision {
  if (!viewer.userId) {
    return { allowed: false, isDelegate: false, isOnBehalf: false, reason: "Oturum gerekli." }
  }

  const isOwner = Boolean(event.ownerId && event.ownerId === viewer.userId)
  const isCreator = Boolean(event.createdById && event.createdById === viewer.userId)
  const sharePerm = resolveEffectiveShare(shares, event.ownerId, viewer)
  const isDelegate = sharePerm.level === "delegate"
  const isEditor = sharePerm.level === "edit" || isDelegate

  // Özel etkinlikte yetkisi olmayan delege düzenleyemez
  if (
    event.visibility === "private" &&
    !isOwner &&
    !isCreator &&
    !(isDelegate && sharePerm.canViewPrivate)
  ) {
    return {
      allowed: false,
      isDelegate: false,
      isOnBehalf: false,
      reason: "Özel etkinlik üzerinde yetkiniz yok.",
    }
  }

  if (isOwner || isCreator || !event.ownerId) {
    return { allowed: true, isDelegate: false, isOnBehalf: false }
  }
  if (isEditor || viewer.isAdmin) {
    return {
      allowed: true,
      isDelegate,
      isOnBehalf: Boolean(event.ownerId && event.ownerId !== viewer.userId),
    }
  }
  return {
    allowed: false,
    isDelegate: false,
    isOnBehalf: false,
    reason: "Bu takvimde düzenleme yetkiniz bulunmuyor.",
  }
}

export function canRespondOnBehalf(
  ownerUserId: string,
  viewer: ShareViewerContext,
  shares: CalendarShareDTO[]
): boolean {
  if (!viewer.userId) return false
  if (ownerUserId === viewer.userId) return true
  const perm = resolveEffectiveShare(shares, ownerUserId, viewer)
  return perm.level === "delegate"
}

export async function loadBranchShares(branchId: string): Promise<CalendarShareDTO[]> {
  const [rows, users] = await Promise.all([
    prisma.calendarShare.findMany({ where: { branchId } }).catch(() => []),
    prisma.user.findMany().catch(() => []),
  ])
  const userNameMap = new Map<string, string>()
  for (const u of users as any[]) {
    userNameMap.set(u.id, u.fullName || u.name || u.username || "Kullanıcı")
  }

  return (rows as any[]).map((r) => ({
    id: r.id,
    branchId: r.branchId,
    ownerUserId: r.ownerUserId,
    ownerName: userNameMap.get(r.ownerUserId) || r.ownerUserId,
    targetType: (r.targetType || "user") as CalendarShareTargetType,
    targetUserId: r.targetUserId ?? null,
    targetUserName: r.targetUserId ? userNameMap.get(r.targetUserId) || r.targetUserId : null,
    targetRoleName: r.targetRoleName ?? null,
    targetDepartment: r.targetDepartment ?? null,
    level: (r.level || "view_details") as CalendarShareLevel,
    canViewPrivate: Boolean(r.canViewPrivate),
    isAssistant: Boolean(r.isAssistant),
    displayColorKey: (r.displayColorKey || null) as CalendarColorKey | null,
    isVisibleInSidebar: r.isVisibleInSidebar !== false,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : undefined,
  }))
}

export async function createCalendarShare(
  input: {
    ownerUserId?: string
    targetType: CalendarShareTargetType
    targetUserId?: string | null
    targetRoleName?: string | null
    targetDepartment?: string | null
    level: CalendarShareLevel
    canViewPrivate?: boolean
    isAssistant?: boolean
    displayColorKey?: CalendarColorKey | null
  },
  actor: CalendarActor
): Promise<{ ok: true; item: CalendarShareDTO } | { ok: false; status: number; error: string }> {
  const ownerId = input.ownerUserId || actor.userId
  if (ownerId !== actor.userId && !actor.isAdmin) {
    return {
      ok: false,
      status: 403,
      error: "Başkasının takvim paylaşımını yalnızca yöneticiler düzenleyebilir.",
    }
  }
  if (input.targetType === "user" && !input.targetUserId) {
    return { ok: false, status: 400, error: "Hedef kullanıcı seçilmelidir." }
  }
  if (input.targetType === "department" && !input.targetDepartment) {
    return { ok: false, status: 400, error: "Hedef departman/ekip seçilmelidir." }
  }
  if (input.targetType === "role" && !input.targetRoleName) {
    return { ok: false, status: 400, error: "Hedef rol belirtilmelidir." }
  }

  const created = await prisma.calendarShare.create({
    data: {
      branchId: actor.branchId,
      ownerUserId: ownerId,
      targetType: input.targetType,
      targetUserId: input.targetType === "user" ? input.targetUserId ?? null : null,
      targetRoleName: input.targetType === "role" ? input.targetRoleName ?? null : null,
      targetDepartment: input.targetType === "department" ? input.targetDepartment ?? null : null,
      level: input.level,
      canViewPrivate: input.level === "delegate" ? Boolean(input.canViewPrivate) : false,
      isAssistant: Boolean(input.isAssistant),
      displayColorKey: input.displayColorKey ?? "sky",
      isVisibleInSidebar: true,
      createdById: actor.userId,
    },
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_CALENDAR_SHARE",
    resourceId: created.id,
    ownerId,
    summary: `Takvim paylaşımı eklendi (seviye: ${input.level}${input.isAssistant ? ", asistan" : ""})`,
    details: {
      targetType: input.targetType,
      targetUserId: input.targetUserId,
      targetDepartment: input.targetDepartment,
      canViewPrivate: created.canViewPrivate,
    },
  })

  const all = await loadBranchShares(actor.branchId)
  const item = all.find((x) => x.id === created.id)!
  return { ok: true, item }
}

export async function updateCalendarShare(
  id: string,
  patch: Partial<{
    level: CalendarShareLevel
    canViewPrivate: boolean
    isAssistant: boolean
    displayColorKey: CalendarColorKey | null
    isVisibleInSidebar: boolean
  }>,
  actor: CalendarActor
): Promise<{ ok: true; item: CalendarShareDTO } | { ok: false; status: number; error: string }> {
  const existing = await prisma.calendarShare.findUnique({ where: { id } }).catch(() => null)
  if (!existing) return { ok: false, status: 404, error: "Paylaşım kaydı bulunamadı." }

  const isTargetOnlyToggle =
    existing.targetUserId === actor.userId &&
    patch.level === undefined &&
    patch.canViewPrivate === undefined &&
    patch.isAssistant === undefined

  if (!isTargetOnlyToggle && existing.ownerUserId !== actor.userId && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Bu paylaşımı güncelleme yetkiniz yok." }
  }

  const nextLevel = patch.level ?? (existing.level as CalendarShareLevel)
  await prisma.calendarShare.update({
    where: { id },
    data: {
      ...(patch.level !== undefined ? { level: patch.level } : {}),
      ...(patch.canViewPrivate !== undefined || patch.level !== undefined
        ? { canViewPrivate: nextLevel === "delegate" ? Boolean(patch.canViewPrivate ?? existing.canViewPrivate) : false }
        : {}),
      ...(patch.isAssistant !== undefined ? { isAssistant: patch.isAssistant } : {}),
      ...(patch.displayColorKey !== undefined ? { displayColorKey: patch.displayColorKey } : {}),
      ...(patch.isVisibleInSidebar !== undefined ? { isVisibleInSidebar: patch.isVisibleInSidebar } : {}),
    },
  })

  await logCalendarAudit({
    actor,
    action: "UPDATE_CALENDAR_SHARE",
    resourceId: id,
    ownerId: existing.ownerUserId,
    summary: `Takvim paylaşımı güncellendi (${nextLevel})`,
  })

  const all = await loadBranchShares(actor.branchId)
  return { ok: true, item: all.find((x) => x.id === id)! }
}

export async function deleteCalendarShare(
  id: string,
  actor: CalendarActor
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const existing = await prisma.calendarShare.findUnique({ where: { id } }).catch(() => null)
  if (!existing) return { ok: false, status: 404, error: "Paylaşım kaydı bulunamadı." }
  if (existing.ownerUserId !== actor.userId && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Bu paylaşımı kaldırma yetkiniz yok." }
  }

  await prisma.calendarShare.delete({ where: { id } })
  await logCalendarAudit({
    actor,
    action: "DELETE_CALENDAR_SHARE",
    resourceId: id,
    ownerId: existing.ownerUserId,
    summary: "Takvim paylaşımı kaldırıldı",
  })
  return { ok: true }
}
