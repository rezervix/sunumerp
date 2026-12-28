/**
 * Permission Manager (Sunucu Tarafı Yetkilendirme)
 *
 * Mevcut Sunum ERP kullanıcı, şube, departman ve rol sistemini kullanır.
 * Harici portal (Tedarikçi/Partner) kiracı izolasyonunu korur.
 * Pano bazlı Görüntüleme / Düzenleme / Yorum / Paylaşma / Silme / Yönetici yetkilerini çözer.
 */

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { checkPermission, getAuthPayload, isSuperAdminUser } from "@/lib/auth/server-permission"
import { getUserAccessContext, type UserAccessContext } from "@/lib/notes-tasks/accessControl"
import type {
  Board,
  BoardPermission,
  BoardPermissionRole,
  EffectiveBoardPermissions,
} from "./types"

export type WhiteboardAuthResult = { ctx: UserAccessContext } | NextResponse

/**
 * Beyaz Tahta API uçları için oturum ve temel modül erişim doğrulaması.
 * Not: Mevcut DB'deki eski rollerde `whiteboard` anahtarı henüz tanımlı değilse
 * kullanıcının `notes` veya `todos` okuma iznine bakarak kesintisiz dahili erişim sağlar;
 * Tedarikçi/Partner gibi harici portal hesaplarını engeller.
 */
export async function requireWhiteboardAuth(
  action: "read" | "create" | "update" | "delete" | "share" = "read"
): Promise<WhiteboardAuthResult> {
  const payload = await getAuthPayload()
  if (!payload) {
    return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 })
  }

  const ctx = await getUserAccessContext(payload.userId, payload.branchId)
  if (ctx.isExternalPortalUser && !ctx.isSuperAdmin) {
    return NextResponse.json(
      { error: "Harici portal hesapları dahili Beyaz Tahta modülüne erişemez." },
      { status: 403 }
    )
  }

  if (ctx.isSuperAdmin || ctx.isBranchAdmin) {
    return { ctx }
  }

  const hasDirect = await checkPermission(ctx.userId, ctx.branchId, "whiteboard", action)
  if (hasDirect) return { ctx }

  // Eski şablon rollerle uyumluluk (notes/todos yetkisi olan dahili çalışanlar)
  const fallbackAction = action === "share" ? "read" : action
  const [hasNotes, hasTodos] = await Promise.all([
    checkPermission(ctx.userId, ctx.branchId, "notes", fallbackAction),
    checkPermission(ctx.userId, ctx.branchId, "todos", fallbackAction),
  ])
  if (hasNotes || hasTodos) {
    return { ctx }
  }

  return NextResponse.json(
    { error: "Bu beyaz tahta işlemi için yetkiniz bulunmamaktadır." },
    { status: 403 }
  )
}

export function roleToPermissionFlags(role: BoardPermissionRole): Omit<
  EffectiveBoardPermissions,
  "role"
> {
  switch (role) {
    case "admin":
      return { canView: true, canEdit: true, canComment: true, canShare: true, canDelete: true, isAdmin: true }
    case "manager":
      return { canView: true, canEdit: true, canComment: true, canShare: true, canDelete: false, isAdmin: false }
    case "editor":
      return { canView: true, canEdit: true, canComment: true, canShare: false, canDelete: false, isAdmin: false }
    case "commenter":
      return { canView: true, canEdit: false, canComment: true, canShare: false, canDelete: false, isAdmin: false }
    case "viewer":
    default:
      return { canView: true, canEdit: false, canComment: false, canShare: false, canDelete: false, isAdmin: false }
  }
}

function matchesShareTarget(ctx: UserAccessContext, perm: BoardPermission): boolean {
  if (perm.expiresAt) {
    const exp = new Date(perm.expiresAt).getTime()
    if (!Number.isNaN(exp) && exp < Date.now()) return false
  }
  if (perm.targetType === "user") {
    return perm.targetId === ctx.userId
  }
  if (perm.targetType === "department") {
    return Boolean(
      ctx.department &&
        ctx.department.trim().toLowerCase() === String(perm.targetId).trim().toLowerCase()
    )
  }
  if (perm.targetType === "role") {
    return (
      ctx.roleIds.has(perm.targetId) ||
      ctx.roleNames.has(perm.targetId) ||
      ctx.roleNames.has(String(perm.targetId).toLowerCase())
    )
  }
  return false
}

/**
 * Kullanıcının belirli bir pano üzerindeki efektif izinlerini hesaplar.
 */
export async function resolveBoardPermissions(
  ctx: UserAccessContext,
  board: Board,
  preloadedPermissions?: BoardPermission[]
): Promise<EffectiveBoardPermissions> {
  const denied: EffectiveBoardPermissions = {
    canView: false,
    canEdit: false,
    canComment: false,
    canShare: false,
    canDelete: false,
    isAdmin: false,
    role: "viewer",
  }

  if (!board || board.isDeleted) return denied
  if (ctx.isExternalPortalUser && !ctx.isSuperAdmin) return denied

  // 1. Pano sahibi tam yetkiye sahiptir
  if (board.ownerId === ctx.userId) {
    return {
      canView: true,
      canEdit: true,
      canComment: true,
      canShare: true,
      canDelete: true,
      isAdmin: true,
      role: "owner",
    }
  }

  // 2. Açıkça verilmiş BoardPermission kayıtlarını birleştir
  const perms: BoardPermission[] =
    preloadedPermissions ??
    (await (prisma as any).boardPermission.findMany({ where: { boardId: board.id } }))

  const matchedPerms = perms.filter((p) => matchesShareTarget(ctx, p))
  if (matchedPerms.length > 0) {
    const canView = matchedPerms.some((p) => p.canView || p.canEdit || p.canComment || p.isAdmin)
    const canEdit = matchedPerms.some((p) => p.canEdit || p.isAdmin)
    const canComment = matchedPerms.some((p) => p.canComment || p.canEdit || p.isAdmin)
    const canShare = matchedPerms.some((p) => p.canShare || p.isAdmin)
    const canDelete = matchedPerms.some((p) => p.canDelete || p.isAdmin)
    const isAdmin = matchedPerms.some((p) => p.isAdmin)
    const role: BoardPermissionRole = isAdmin
      ? "admin"
      : canShare
      ? "manager"
      : canEdit
      ? "editor"
      : canComment
      ? "commenter"
      : "viewer"
    return { canView, canEdit, canComment, canShare, canDelete, isAdmin, role }
  }

  // 3. Özel / Kişisel panolar yalnızca sahibine ve açıkça paylaşılanlara açıktır
  if (board.visibility === "private" || board.visibility === "personal") {
    return denied
  }

  // 4. Super Admin özel olmayan tüm panolara tam erişime sahiptir
  if (ctx.isSuperAdmin) {
    return {
      canView: true,
      canEdit: true,
      canComment: true,
      canShare: true,
      canDelete: true,
      isAdmin: true,
      role: "admin",
    }
  }

  // 5. Şube izolasyonu
  if (board.branchId && ctx.branchIds.size > 0 && !ctx.branchIds.has(board.branchId)) {
    return denied
  }

  // 6. Paylaşılan pano: yalnızca açık izni olanlara (yukarıda yakalandı)
  if (board.visibility === "shared") {
    return denied
  }

  // 7. Departman panosu
  if (board.visibility === "department") {
    const deptOk =
      !board.department ||
      ctx.isBranchAdmin ||
      (ctx.department &&
        ctx.department.trim().toLowerCase() === board.department.trim().toLowerCase())
    if (!deptOk) return denied
    return {
      canView: true,
      canEdit: true,
      canComment: true,
      canShare: ctx.isBranchAdmin,
      canDelete: ctx.isBranchAdmin,
      isAdmin: ctx.isBranchAdmin,
      role: ctx.isBranchAdmin ? "admin" : "editor",
    }
  }

  // 8. Proje panosu
  if (board.visibility === "project") {
    const canReadProj = await checkPermission(ctx.userId, ctx.branchId, "projects", "read")
    if (!canReadProj && !ctx.isBranchAdmin) return denied
    const canEditProj = await checkPermission(ctx.userId, ctx.branchId, "projects", "update")
    return {
      canView: true,
      canEdit: canEditProj || ctx.isBranchAdmin,
      canComment: true,
      canShare: ctx.isBranchAdmin,
      canDelete: ctx.isBranchAdmin,
      isAdmin: ctx.isBranchAdmin,
      role: ctx.isBranchAdmin ? "admin" : canEditProj ? "editor" : "commenter",
    }
  }

  // 9. Ekip panosu (team)
  return {
    canView: true,
    canEdit: true,
    canComment: true,
    canShare: ctx.isBranchAdmin,
    canDelete: ctx.isBranchAdmin,
    isAdmin: ctx.isBranchAdmin,
    role: ctx.isBranchAdmin ? "admin" : "editor",
  }
}

export async function canUserAccessErpResource(
  ctx: UserAccessContext,
  resource: string,
  action: string = "read"
): Promise<boolean> {
  if (ctx.isSuperAdmin) return true
  if (await isSuperAdminUser(ctx.userId)) return true
  return checkPermission(ctx.userId, ctx.branchId, resource, action)
}
