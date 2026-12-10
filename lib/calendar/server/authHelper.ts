/**
 * Takvim Modülü — Sunucu Yetki, Aktör Çözümleme ve Denetim Günlüğü Yardımcıları
 *
 * KURAL A.5:
 * - Tüm YENİ uçlarda sunucu tarafı oturum + yetki (`requirePermission("takvim", ...)`),
 *   girdi doğrulama ve audit log zorunludur.
 * - Başkası adına yapılan işlemler "X adına Y" formatında audit log'a yazılır.
 * - ESKİ API'lere yetki ekleme/değiştirme yapılmaz.
 */

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import {
  isSuperAdminUser,
  requirePermission,
  type AuthPayload,
} from "@/lib/auth/server-permission"

export interface CalendarActor {
  userId: string
  username: string
  fullName: string
  email: string
  department: string | null
  branchId: string
  isAdmin: boolean
}

export async function resolveCalendarActorFromPayload(
  payload: AuthPayload,
  requestedBranchId?: string | null
): Promise<CalendarActor> {
  const user = await prisma.user.findUnique({ where: { id: payload.userId } }).catch(() => null)
  const isAdmin = await isSuperAdminUser(payload.userId).catch(() => payload.roleName === "Super Admin")

  let branchId = requestedBranchId || payload.branchId || "local-debug-branch"
  if (!branchId) {
    const firstBranch = await prisma.branch.findFirst().catch(() => null)
    branchId = firstBranch?.id || "local-debug-branch"
  }

  return {
    userId: payload.userId,
    username: payload.username || user?.username || "user",
    fullName: user?.fullName || user?.name || payload.username || "Kullanıcı",
    email: user?.email || "",
    department: user?.department || null,
    branchId,
    isAdmin,
  }
}

export async function requireCalendarActor(
  action: "read" | "create" | "update" | "delete",
  requestedBranchId?: string | null
): Promise<{ actor: CalendarActor } | NextResponse> {
  const auth = await requirePermission("takvim", action, requestedBranchId || undefined)
  if (auth instanceof NextResponse) return auth
  const actor = await resolveCalendarActorFromPayload(auth.payload, requestedBranchId)
  return { actor }
}

export async function requireCalendarAdmin(
  requestedBranchId?: string | null
): Promise<{ actor: CalendarActor } | NextResponse> {
  const res = await requireCalendarActor("update", requestedBranchId)
  if (res instanceof NextResponse) return res
  if (!res.actor.isAdmin) {
    return NextResponse.json(
      { error: "Bu takvim ayarı için yönetici yetkisi gereklidir." },
      { status: 403 }
    )
  }
  return res
}

/**
 * Başkası adına işlem yapıldığında "X adına Y" formatında audit log kaydı yazar.
 */
export async function logCalendarAudit(params: {
  actor: CalendarActor
  action: string
  resource?: string
  resourceId?: string
  ownerId?: string | null
  ownerName?: string | null
  summary: string
  details?: Record<string, unknown>
}) {
  const isOnBehalf = Boolean(params.ownerId && params.ownerId !== params.actor.userId)
  let resolvedOwnerName = params.ownerName || null
  if (isOnBehalf && !resolvedOwnerName && params.ownerId) {
    const ownerUser = await prisma.user.findUnique({ where: { id: params.ownerId } }).catch(() => null)
    resolvedOwnerName = ownerUser?.fullName || ownerUser?.name || params.ownerId
  }

  const auditMessage = isOnBehalf
    ? `${resolvedOwnerName} adına ${params.actor.fullName}: ${params.summary}`
    : `${params.actor.fullName}: ${params.summary}`

  await createAuditLog({
    userId: params.actor.userId,
    action: params.action,
    resource: params.resource || "takvim",
    resourceId: params.resourceId,
    details: {
      message: auditMessage,
      onBehalfOfUserId: isOnBehalf ? params.ownerId : undefined,
      onBehalfOfUserName: isOnBehalf ? resolvedOwnerName : undefined,
      actorUserId: params.actor.userId,
      actorName: params.actor.fullName,
      branchId: params.actor.branchId,
      ...(params.details || {}),
    },
  })
}
