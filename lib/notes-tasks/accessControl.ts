/**
 * Notlar ve Yapılacaklar — Tekil Erişim Kontrolü (Unified `canAccess`)
 *
 * Kural seti:
 * 1. Gizli (isConfidential=true) ve özel (visibility="private") notlar YALNIZCA
 *    oluşturan kişiye veya açıkça (ve süresi dolmamış) NoteShare ile paylaşılanlara görünür.
 * 2. Kayda bağlı not/görevlerde: kullanıcı ilgili kayda erişebiliyorsa (recordLinkResolver)
 *    ve görünürlük/gizlilik kuralı izin veriyorsa o kaydın not/görevlerine erişebilir.
 * 3. Rol ve departman görünürlük kuralları tek noktadan değerlendirilir.
 * 4. Harici portal kullanıcıları (Tedarikçi / Partner) dahili workspace kayıtlarını göremez.
 */

import { prisma } from "@/lib/db"
import { checkPermission, isSuperAdminUser } from "@/lib/auth/server-permission"
import { canUserAccessRecord } from "./recordLinkResolver"
import type {
  AccessAction,
  AccessCheckResult,
  LinkableRecordType,
  NoteSharePermission,
} from "./types"

export interface UserAccessContext {
  userId: string
  username: string
  fullName: string
  branchId?: string
  department: string | null
  position: string | null
  supplierId: string | null
  partnerCompanyId: string | null
  isExternalPortalUser: boolean
  isSuperAdmin: boolean
  isBranchAdmin: boolean
  roleIds: Set<string>
  roleNames: Set<string>
  branchIds: Set<string>
}

const SHARE_PERMISSION_RANK: Record<NoteSharePermission, number> = {
  view: 1,
  comment: 2,
  edit: 3,
  manage: 4,
}

const ACTION_REQUIRED_SHARE_RANK: Record<AccessAction, number> = {
  read: 1,
  comment: 2,
  update: 3,
  share: 4,
  delete: 4,
  assign: 3,
}

export async function getUserAccessContext(
  userId: string,
  branchId?: string
): Promise<UserAccessContext> {
  const [user, userBranches, superAdmin] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId } }),
    prisma.userBranchRole.findMany({ where: { userId } }),
    isSuperAdminUser(userId),
  ])

  const allRoles = userBranches.length > 0 ? await prisma.role.findMany() : []
  const roleMap = new Map<string, any>(allRoles.map((r: any) => [r.id, r]))

  const roleIds = new Set<string>()
  const roleNames = new Set<string>()
  const branchIds = new Set<string>()

  for (const ub of userBranches) {
    if (ub.branchId) branchIds.add(ub.branchId)
    if (ub.roleId) {
      roleIds.add(ub.roleId)
      const matched = roleMap.get(ub.roleId)
      if (matched?.name) {
        roleNames.add(matched.name)
        roleNames.add(String(matched.name).toLowerCase())
      }
    }
  }

  const isBranchAdmin =
    superAdmin ||
    roleNames.has("Branch Admin") ||
    roleNames.has("Şube Müdürü") ||
    roleNames.has("branch admin") ||
    roleNames.has("şube müdürü")

  const supplierId = user?.supplierId ?? null
  const partnerCompanyId = user?.partnerCompanyId ?? null

  return {
    userId,
    username: user?.username ?? userId,
    fullName: user?.fullName ?? user?.username ?? "Kullanıcı",
    branchId: branchId ?? Array.from(branchIds)[0],
    department: user?.department ?? null,
    position: user?.position ?? null,
    supplierId,
    partnerCompanyId,
    isExternalPortalUser: Boolean(supplierId || partnerCompanyId),
    isSuperAdmin: superAdmin,
    isBranchAdmin,
    roleIds,
    roleNames,
    branchIds,
  }
}

function getHighestMatchingShareRank(ctx: UserAccessContext, shares: any[]): number {
  const now = Date.now()
  let highest = 0
  for (const s of shares) {
    if (s.expiresAt) {
      const exp = new Date(s.expiresAt).getTime()
      if (!Number.isNaN(exp) && exp < now) continue
    }

    let matched = false
    if (s.targetType === "user" && s.targetId === ctx.userId) {
      matched = true
    } else if (
      s.targetType === "role" &&
      (ctx.roleIds.has(s.targetId) ||
        ctx.roleNames.has(s.targetId) ||
        ctx.roleNames.has(String(s.targetId).toLowerCase()))
    ) {
      matched = true
    } else if (
      s.targetType === "department" &&
      ctx.department &&
      ctx.department.trim().toLowerCase() === String(s.targetId).trim().toLowerCase()
    ) {
      matched = true
    }

    if (matched) {
      const rank = SHARE_PERMISSION_RANK[s.permission as NoteSharePermission] ?? 1
      if (rank > highest) highest = rank
    }
  }
  return highest
}

/**
 * Bir not kaydına erişim kontrolü.
 */
export async function canAccessNote(
  ctx: UserAccessContext,
  note: any,
  action: AccessAction,
  preloadedShares?: any[]
): Promise<AccessCheckResult> {
  if (!note) {
    return { allowed: false, reason: "Not bulunamadı." }
  }

  // 1. Notun sahibi her aksiyona yetkilidir
  if (note.userId === ctx.userId) {
    return { allowed: true }
  }

  const shares =
    preloadedShares ??
    (await prisma.noteShare.findMany({ where: { noteId: note.id } }))
  const shareRank = getHighestMatchingShareRank(ctx, shares)
  const requiredRank = ACTION_REQUIRED_SHARE_RANK[action] ?? 1

  // 2. GİZLİ veya ÖZEL notlar YALNIZCA sahibine ve açıkça paylaşılanlara görünür
  if (note.isConfidential || note.visibility === "private") {
    if (shareRank >= requiredRank) {
      return { allowed: true }
    }
    return {
      allowed: false,
      reason: "Gizli veya özel not yalnızca paylaşılan kullanıcılara açıktır.",
    }
  }

  // 3. Paylaşım listesi açıkça izin veriyorsa
  if (shareRank >= requiredRank) {
    return { allowed: true }
  }

  // 4. Sadece "shared" görünürlüğündeki notlar için: paylaşım yoksa erişim reddedilir (Super Admin hariç)
  if (note.visibility === "shared") {
    if (ctx.isSuperAdmin) return { allowed: true }
    return { allowed: false, reason: "Bu not yalnızca paylaşılan kişilere açıktır." }
  }

  // 5. Super Admin gizli/özel olmayan tüm notlara erişebilir
  if (ctx.isSuperAdmin) {
    return { allowed: true }
  }

  // 6. Kayda bağlı not: kullanıcının bağlı kayda erişimi zorunludur
  if (note.recordType && note.recordId) {
    const canReadRecord = await canUserAccessRecord(
      ctx.userId,
      ctx.branchId,
      note.recordType as LinkableRecordType,
      note.recordId
    )
    if (!canReadRecord) {
      return {
        allowed: false,
        reason: "Bu notun bağlı olduğu kayda erişim yetkiniz bulunmamaktadır.",
      }
    }
  } else if (ctx.isExternalPortalUser) {
    // Harici portal kullanıcıları kayda bağlı olmayan dahili notları göremez
    return { allowed: false, reason: "Dahili çalışma alanı notlarına erişim izniniz yok." }
  }

  // 7. Görünürlük kısıtlarını kontrol et (role / department / branch / workspace)
  const visibility = note.visibility || "private"
  if (visibility === "role") {
    const roleMatch =
      note.visibilityRole &&
      (ctx.roleIds.has(note.visibilityRole) ||
        ctx.roleNames.has(note.visibilityRole) ||
        ctx.roleNames.has(String(note.visibilityRole).toLowerCase()))
    if (!roleMatch) {
      return { allowed: false, reason: "Bu not yalnızca belirli roller tarafından görüntülenebilir." }
    }
  } else if (visibility === "department") {
    const deptMatch =
      ctx.department &&
      note.visibilityDept &&
      ctx.department.trim().toLowerCase() === String(note.visibilityDept).trim().toLowerCase()
    if (!deptMatch) {
      return { allowed: false, reason: "Bu not yalnızca ilgili departman üyelerine açıktır." }
    }
  } else if (visibility === "branch") {
    if (note.branchId && ctx.branchIds.size > 0 && !ctx.branchIds.has(note.branchId)) {
      return { allowed: false, reason: "Bu not yalnızca ilgili şube kullanıcılarına açıktır." }
    }
  }

  // 8. Aksiyon düzeyinde yetki doğrulaması
  if (action === "read" || action === "comment") {
    return { allowed: true }
  }
  if (action === "update") {
    if (ctx.isBranchAdmin) return { allowed: true }
    const hasUpdatePerm = await checkPermission(ctx.userId, ctx.branchId, "notes", "update")
    if (hasUpdatePerm && (visibility === "workspace" || visibility === "branch" || visibility === "department")) {
      return { allowed: true }
    }
    return { allowed: false, reason: "Bu notu düzenleme yetkiniz yok." }
  }
  if (action === "share") {
    if (ctx.isBranchAdmin) return { allowed: true }
    return { allowed: false, reason: "Yalnızca not sahibi veya yöneticiler paylaşım ayarlarını değiştirebilir." }
  }
  if (action === "delete") {
    if (ctx.isBranchAdmin) return { allowed: true }
    return { allowed: false, reason: "Yalnızca not sahibi veya yöneticiler bu notu silebilir." }
  }

  return { allowed: false, reason: "Erişim reddedildi." }
}

/**
 * Bir görev (Todo) kaydına erişim kontrolü.
 */
export async function canAccessTodo(
  ctx: UserAccessContext,
  todo: any,
  action: AccessAction
): Promise<AccessCheckResult> {
  if (!todo) {
    return { allowed: false, reason: "Görev bulunamadı." }
  }

  // 1. Oluşturan kişi her aksiyonu yapabilir
  if (todo.userId === ctx.userId) {
    return { allowed: true }
  }

  // 2. Atanan kişi okuyabilir, yorumlayabilir ve güncelleyebilir
  if (todo.assigneeId && todo.assigneeId === ctx.userId) {
    if (action === "read" || action === "comment" || action === "update") {
      return { allowed: true }
    }
  }

  const visibility = todo.visibility || "workspace"

  // 3. Özel (private) görev yalnızca oluşturan ve atanan kişiye görünür
  if (visibility === "private") {
    return { allowed: false, reason: "Bu görev özel olarak işaretlenmiştir." }
  }

  // 4. Super Admin özel olmayan tüm görevlere erişebilir
  if (ctx.isSuperAdmin) {
    return { allowed: true }
  }

  // 5. Kayda bağlı görevde ilgili kayıt erişimi şarttır
  if (todo.recordType && todo.recordId) {
    const canReadRecord = await canUserAccessRecord(
      ctx.userId,
      ctx.branchId,
      todo.recordType as LinkableRecordType,
      todo.recordId
    )
    if (!canReadRecord) {
      return {
        allowed: false,
        reason: "Bu görevin bağlı olduğu kayda erişim yetkiniz bulunmamaktadır.",
      }
    }
  } else if (ctx.isExternalPortalUser) {
    return { allowed: false, reason: "Dahili görevlere erişim yetkiniz yok." }
  }

  // 6. Departman veya şube görünürlük kuralı
  if (visibility === "department") {
    const deptMatch =
      ctx.department &&
      todo.department &&
      ctx.department.trim().toLowerCase() === String(todo.department).trim().toLowerCase()
    if (!deptMatch && !ctx.isBranchAdmin) {
      return { allowed: false, reason: "Bu görev yalnızca ilgili departmana açıktır." }
    }
  }

  if (todo.branchId && ctx.branchIds.size > 0 && !ctx.branchIds.has(todo.branchId)) {
    return { allowed: false, reason: "Bu görev başka bir şubeye aittir." }
  }

  // 7. Aksiyon bazlı yetki kontrolü
  if (action === "read" || action === "comment") {
    return { allowed: true }
  }
  if (action === "update") {
    if (ctx.isBranchAdmin) return { allowed: true }
    const hasUpdate = await checkPermission(ctx.userId, ctx.branchId, "todos", "update")
    return hasUpdate
      ? { allowed: true }
      : { allowed: false, reason: "Görevi güncelleme yetkiniz bulunmamaktadır." }
  }
  if (action === "assign") {
    if (ctx.isBranchAdmin) return { allowed: true }
    const hasAssign = await checkPermission(ctx.userId, ctx.branchId, "todos", "assign")
    return hasAssign
      ? { allowed: true }
      : { allowed: false, reason: "Görev atama yetkiniz bulunmamaktadır." }
  }
  if (action === "delete") {
    if (ctx.isBranchAdmin) return { allowed: true }
    return { allowed: false, reason: "Yalnızca görevi oluşturan kişi veya yöneticiler silebilir." }
  }

  return { allowed: false, reason: "Erişim reddedildi." }
}

/**
 * Bir klasöre (NoteFolder) erişim kontrolü.
 */
export function canAccessFolder(
  ctx: UserAccessContext,
  folder: any,
  action: AccessAction
): AccessCheckResult {
  if (!folder || folder.isDeleted) {
    return { allowed: false, reason: "Klasör bulunamadı." }
  }

  if (folder.createdById === ctx.userId) return { allowed: true }

  const visibility = folder.visibility || "workspace"
  if (visibility === "private") {
    return { allowed: false, reason: "Özel klasöre erişim yetkiniz yok." }
  }

  if (ctx.isSuperAdmin) return { allowed: true }
  if (ctx.isExternalPortalUser) {
    return { allowed: false, reason: "Harici kullanıcılar wiki klasörlerine erişemez." }
  }

  if (visibility === "department") {
    const deptMatch =
      ctx.department &&
      folder.department &&
      ctx.department.trim().toLowerCase() === String(folder.department).trim().toLowerCase()
    if (!deptMatch && !ctx.isBranchAdmin) {
      return { allowed: false, reason: "Bu klasör yalnızca ilgili departmana açıktır." }
    }
  }

  if (action === "read") return { allowed: true }
  if (ctx.isBranchAdmin) return { allowed: true }
  return { allowed: false, reason: "Klasörü değiştirme veya silme yetkiniz yok." }
}

/**
 * Tekil giriş noktası: `canAccess`.
 * Tüm yeni API uçları ve servisler erişim kararını bu fonksiyon üzerinden alır.
 */
export async function canAccess(params: {
  ctx: UserAccessContext
  entityType: "note" | "todo" | "folder" | "record"
  entity?: any
  recordType?: LinkableRecordType
  recordId?: string
  action: AccessAction
  preloadedShares?: any[]
}): Promise<AccessCheckResult> {
  if (params.entityType === "note") {
    return canAccessNote(params.ctx, params.entity, params.action, params.preloadedShares)
  }
  if (params.entityType === "todo") {
    return canAccessTodo(params.ctx, params.entity, params.action)
  }
  if (params.entityType === "folder") {
    return canAccessFolder(params.ctx, params.entity, params.action)
  }
  if (params.entityType === "record" && params.recordType && params.recordId) {
    const ok = await canUserAccessRecord(
      params.ctx.userId,
      params.ctx.branchId,
      params.recordType,
      params.recordId
    )
    return ok
      ? { allowed: true }
      : { allowed: false, reason: "Bağlı kayda erişim yetkiniz bulunmamaktadır." }
  }
  return { allowed: false, reason: "Geçersiz erişim kontrolü parametresi." }
}

/**
 * Bir not veya görevin gizli/özel olması halinde bildirim almaya yetkili kullanıcı ID listesini çözer.
 */
export async function resolveAllowedNoteRecipientIds(note: any): Promise<string[]> {
  const ids = new Set<string>()
  if (note?.userId) ids.add(note.userId)
  if (!note?.id) return Array.from(ids)

  const shares = await prisma.noteShare.findMany({ where: { noteId: note.id } })
  const now = Date.now()

  const roleTargets = new Set<string>()
  const deptTargets = new Set<string>()

  for (const s of shares) {
    if (s.expiresAt && new Date(s.expiresAt).getTime() < now) continue
    if (s.targetType === "user" && s.targetId) {
      ids.add(s.targetId)
    } else if (s.targetType === "role" && s.targetId) {
      roleTargets.add(s.targetId.toLowerCase())
    } else if (s.targetType === "department" && s.targetId) {
      deptTargets.add(s.targetId.toLowerCase())
    }
  }

  if (roleTargets.size > 0 || deptTargets.size > 0) {
    const [users, roles, ubrs] = await Promise.all([
      prisma.user.findMany({ where: { isActive: true } }),
      roleTargets.size > 0 ? prisma.role.findMany() : Promise.resolve([]),
      roleTargets.size > 0 ? prisma.userBranchRole.findMany() : Promise.resolve([]),
    ])

    const matchingRoleIds = new Set(
      roles
        .filter(
          (r: any) =>
            roleTargets.has(String(r.id).toLowerCase()) ||
            roleTargets.has(String(r.name).toLowerCase())
        )
        .map((r: any) => r.id)
    )

    for (const u of users) {
      if (u.department && deptTargets.has(String(u.department).toLowerCase())) {
        ids.add(u.id)
      }
    }
    for (const ub of ubrs) {
      if (matchingRoleIds.has(ub.roleId)) {
        ids.add(ub.userId)
      }
    }
  }

  return Array.from(ids)
}
