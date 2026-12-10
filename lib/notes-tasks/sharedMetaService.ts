/**
 * Notlar ve Yapılacaklar — Ortak Meta Servisleri
 *
 * - Etiketler (Tag + TagLink): nota ve göreve ortak etiketleme
 * - Takipçiler (Follow): not / görev / kayıt takibi
 * - Bahsetmeler (Mention): kullanıcının @mention listesi ve okundu işaretleme
 * - Aktivite Akışı (ActivityEvent): erişim kontrollü olay geçmişi
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { canAccess, type UserAccessContext } from "./accessControl"
import { THEME_COLOR_TOKENS, safeJsonParse, slugifyTr, toIsoString, toIsoStringOrNull } from "./constants"
import { NotesTasksDomainError } from "./errors"
import { publishActivityEvent } from "./eventPublisher"
import type {
  ActivityEventDTO,
  ActivityFilterParams,
  FollowDTO,
  FollowEntityType,
  LinkableRecordType,
  MentionDTO,
  TagDTO,
  TagEntityType,
  UserSummaryDTO,
} from "./types"

export async function loadUserSummaryMap(userIds: Array<string | null | undefined>): Promise<Map<string, UserSummaryDTO>> {
  const unique = Array.from(new Set(userIds.filter((id): id is string => Boolean(id))))
  if (unique.length === 0) return new Map()
  const users = await prisma.user.findMany({ where: { id: { in: unique } } })
  const map = new Map<string, UserSummaryDTO>()
  for (const u of users) {
    map.set(u.id, {
      id: u.id,
      fullName: u.fullName || u.username || "Kullanıcı",
      username: u.username ?? null,
      avatarUrl: u.avatarUrl ?? null,
      department: u.department ?? null,
      position: u.position ?? null,
    })
  }
  return map
}

// ── ETİKETLER (Tag + TagLink) ────────────────────────────────────────────────

export async function listTags(params?: {
  query?: string
  category?: string
  includeInactive?: boolean
}): Promise<TagDTO[]> {
  const [tags, links] = await Promise.all([
    prisma.tag.findMany({ orderBy: { name: "asc" } }),
    prisma.tagLink.findMany(),
  ])

  const countMap = new Map<string, number>()
  for (const l of links) {
    countMap.set(l.tagId, (countMap.get(l.tagId) ?? 0) + 1)
  }

  const qLower = (params?.query || "").trim().toLowerCase()
  return tags
    .filter((t: any) => {
      if (!params?.includeInactive && t.isActive === false) return false
      if (params?.category && t.category !== params.category) return false
      if (qLower && !String(t.name).toLowerCase().includes(qLower) && !String(t.slug).toLowerCase().includes(qLower)) {
        return false
      }
      return true
    })
    .map((t: any) => ({
      id: t.id,
      name: t.name,
      slug: t.slug,
      colorToken: t.colorToken || "primary",
      category: t.category ?? "genel",
      description: t.description ?? null,
      branchId: t.branchId ?? null,
      isActive: t.isActive !== false,
      usageCount: countMap.get(t.id) ?? 0,
      createdAt: toIsoString(t.createdAt),
      updatedAt: toIsoString(t.updatedAt),
    }))
}

export async function createTag(
  ctx: UserAccessContext,
  input: {
    name: string
    colorToken?: string
    category?: string
    description?: string | null
  }
): Promise<TagDTO> {
  const name = (input.name || "").trim()
  if (!name || name.length > 60) {
    throw new NotesTasksDomainError("Etiket adı 1–60 karakter arasında olmalıdır.", 400)
  }
  const slug = slugifyTr(name)
  if (!slug) {
    throw new NotesTasksDomainError("Geçerli bir etiket adı girin.", 400)
  }

  const existing = await prisma.tag.findFirst({ where: { slug } })
  if (existing) {
    throw new NotesTasksDomainError(`"${name}" etiketi zaten mevcut.`, 409, "DUPLICATE_TAG")
  }

  const colorToken =
    input.colorToken && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)
      ? input.colorToken
      : "primary"

  const created = await prisma.tag.create({
    data: {
      name,
      slug,
      colorToken,
      category: input.category?.trim() || "genel",
      description: input.description?.trim() || null,
      branchId: ctx.branchId ?? null,
      createdById: ctx.userId,
      isActive: true,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "tag",
    resourceId: created.id,
    details: { name: created.name, slug: created.slug },
  })

  return {
    id: created.id,
    name: created.name,
    slug: created.slug,
    colorToken: created.colorToken || "primary",
    category: created.category ?? "genel",
    description: created.description ?? null,
    branchId: created.branchId ?? null,
    isActive: true,
    usageCount: 0,
    createdAt: toIsoString(created.createdAt),
    updatedAt: toIsoString(created.updatedAt),
  }
}

export async function updateTag(
  ctx: UserAccessContext,
  tagId: string,
  input: {
    name?: string
    colorToken?: string
    category?: string | null
    description?: string | null
    isActive?: boolean
  }
): Promise<TagDTO> {
  const existing = await prisma.tag.findUnique({ where: { id: tagId } })
  if (!existing) {
    throw new NotesTasksDomainError("Etiket bulunamadı.", 404, "NOT_FOUND")
  }

  const data: Record<string, any> = {}
  if (input.name !== undefined) {
    const trimmed = input.name.trim()
    if (!trimmed || trimmed.length > 60) {
      throw new NotesTasksDomainError("Etiket adı 1–60 karakter arasında olmalıdır.", 400)
    }
    const nextSlug = slugifyTr(trimmed)
    const dup = await prisma.tag.findFirst({ where: { slug: nextSlug } })
    if (dup && dup.id !== tagId) {
      throw new NotesTasksDomainError(`"${trimmed}" adında başka bir etiket mevcut.`, 409, "DUPLICATE_TAG")
    }
    data.name = trimmed
    data.slug = nextSlug
  }
  if (input.colorToken !== undefined && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)) {
    data.colorToken = input.colorToken
  }
  if (input.category !== undefined) data.category = input.category?.trim() || "genel"
  if (input.description !== undefined) data.description = input.description?.trim() || null
  if (input.isActive !== undefined) data.isActive = Boolean(input.isActive)

  const updated = await prisma.tag.update({ where: { id: tagId }, data })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "tag",
    resourceId: tagId,
    details: data,
  })

  return {
    id: updated.id,
    name: updated.name,
    slug: updated.slug,
    colorToken: updated.colorToken || "primary",
    category: updated.category ?? "genel",
    description: updated.description ?? null,
    branchId: updated.branchId ?? null,
    isActive: updated.isActive !== false,
    createdAt: toIsoString(updated.createdAt),
    updatedAt: toIsoString(updated.updatedAt),
  }
}

export async function deleteTag(ctx: UserAccessContext, tagId: string): Promise<void> {
  const existing = await prisma.tag.findUnique({ where: { id: tagId } })
  if (!existing) {
    throw new NotesTasksDomainError("Etiket bulunamadı.", 404, "NOT_FOUND")
  }

  await prisma.tagLink.deleteMany({ where: { tagId } })
  await prisma.tag.delete({ where: { id: tagId } })

  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "tag",
    resourceId: tagId,
    details: { name: existing.name },
  })
}

export async function syncEntityTags(
  ctx: UserAccessContext,
  entityType: TagEntityType,
  entityId: string,
  tagIds: string[]
): Promise<TagDTO[]> {
  const uniqueIds = Array.from(new Set(tagIds.filter(Boolean)))
  const existingLinks = await prisma.tagLink.findMany({
    where: { entityType, entityId },
  })
  const existingTagIds = new Set(existingLinks.map((l: any) => l.tagId))
  const desiredTagIds = new Set(uniqueIds)

  for (const link of existingLinks) {
    if (!desiredTagIds.has(link.tagId)) {
      await prisma.tagLink.delete({ where: { id: link.id } })
    }
  }

  if (uniqueIds.length > 0) {
    const validTags = await prisma.tag.findMany({ where: { id: { in: uniqueIds } } })
    const validIdSet = new Set(validTags.map((t: any) => t.id))
    for (const tagId of uniqueIds) {
      if (!validIdSet.has(tagId) || existingTagIds.has(tagId)) continue
      await prisma.tagLink.create({
        data: {
          tagId,
          entityType,
          entityId,
          createdById: ctx.userId,
        },
      })
    }
  }

  return getTagsForEntity(entityType, entityId)
}

export async function getTagsForEntity(
  entityType: TagEntityType,
  entityId: string
): Promise<TagDTO[]> {
  const links = await prisma.tagLink.findMany({ where: { entityType, entityId } })
  if (links.length === 0) return []
  const tagIds = links.map((l: any) => l.tagId)
  const tags = await prisma.tag.findMany({ where: { id: { in: tagIds } } })
  return tags.map((t: any) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    colorToken: t.colorToken || "primary",
    category: t.category ?? "genel",
    description: t.description ?? null,
    branchId: t.branchId ?? null,
    isActive: t.isActive !== false,
    createdAt: toIsoString(t.createdAt),
    updatedAt: toIsoString(t.updatedAt),
  }))
}

export async function getTagsMapForEntities(
  entityType: TagEntityType,
  entityIds: string[]
): Promise<Map<string, TagDTO[]>> {
  const result = new Map<string, TagDTO[]>()
  if (entityIds.length === 0) return result

  const [links, tags] = await Promise.all([
    prisma.tagLink.findMany({ where: { entityType, entityId: { in: entityIds } } }),
    prisma.tag.findMany(),
  ])

  const tagById = new Map<string, TagDTO>()
  for (const t of tags) {
    tagById.set(t.id, {
      id: t.id,
      name: t.name,
      slug: t.slug,
      colorToken: t.colorToken || "primary",
      category: t.category ?? "genel",
      description: t.description ?? null,
      branchId: t.branchId ?? null,
      isActive: t.isActive !== false,
      createdAt: toIsoString(t.createdAt),
      updatedAt: toIsoString(t.updatedAt),
    })
  }

  for (const link of links) {
    const tag = tagById.get(link.tagId)
    if (!tag) continue
    const list = result.get(link.entityId) ?? []
    list.push(tag)
    result.set(link.entityId, list)
  }

  return result
}

// ── TAKİPÇİLER (Follow) ──────────────────────────────────────────────────────

async function verifyFollowTargetAccess(
  ctx: UserAccessContext,
  entityType: FollowEntityType,
  entityId: string
): Promise<{ title: string; recordType?: LinkableRecordType | null; recordId?: string | null }> {
  if (entityType === "note") {
    const note = await prisma.note.findUnique({ where: { id: entityId } })
    if (!note) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
    const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
    if (!access.allowed) {
      throw new NotesTasksDomainError(access.reason || "Bu nota erişim yetkiniz yok.", 403, "FORBIDDEN")
    }
    return {
      title: note.title,
      recordType: (note.recordType as LinkableRecordType) ?? null,
      recordId: note.recordId ?? null,
    }
  }
  if (entityType === "todo") {
    const todo = await prisma.todo.findUnique({ where: { id: entityId } })
    if (!todo) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
    const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
    if (!access.allowed) {
      throw new NotesTasksDomainError(access.reason || "Bu göreve erişim yetkiniz yok.", 403, "FORBIDDEN")
    }
    return {
      title: todo.title,
      recordType: (todo.recordType as LinkableRecordType) ?? null,
      recordId: todo.recordId ?? null,
    }
  }
  if (entityType === "record") {
    const [rType, rId] = entityId.split(":")
    if (!rType || !rId) {
      throw new NotesTasksDomainError("Kayıt takibi için entityId 'recordType:recordId' formatında olmalıdır.", 400)
    }
    const access = await canAccess({
      ctx,
      entityType: "record",
      recordType: rType as LinkableRecordType,
      recordId: rId,
      action: "read",
    })
    if (!access.allowed) {
      throw new NotesTasksDomainError(access.reason || "Bu kayda erişim yetkiniz yok.", 403, "FORBIDDEN")
    }
    return { title: `${rType}:${rId}`, recordType: rType as LinkableRecordType, recordId: rId }
  }
  throw new NotesTasksDomainError("Geçersiz takip varlık türü.", 400)
}

export async function listFollowers(
  ctx: UserAccessContext,
  entityType: FollowEntityType,
  entityId: string
): Promise<FollowDTO[]> {
  await verifyFollowTargetAccess(ctx, entityType, entityId)
  const rows = await prisma.follow.findMany({ where: { entityType, entityId } })
  const userMap = await loadUserSummaryMap(rows.map((r: any) => r.userId))
  return rows.map((r: any) => ({
    id: r.id,
    entityType: r.entityType as FollowEntityType,
    entityId: r.entityId,
    userId: r.userId,
    user: userMap.get(r.userId) ?? null,
    notifyOnUpdate: r.notifyOnUpdate !== false,
    notifyOnComment: r.notifyOnComment !== false,
    notifyOnStatus: r.notifyOnStatus !== false,
    createdAt: toIsoString(r.createdAt),
  }))
}

export async function followEntity(
  ctx: UserAccessContext,
  input: {
    entityType: FollowEntityType
    entityId: string
    notifyOnUpdate?: boolean
    notifyOnComment?: boolean
    notifyOnStatus?: boolean
  }
): Promise<FollowDTO> {
  const target = await verifyFollowTargetAccess(ctx, input.entityType, input.entityId)
  const existing = await prisma.follow.findFirst({
    where: { entityType: input.entityType, entityId: input.entityId, userId: ctx.userId },
  })

  const row = existing
    ? await prisma.follow.update({
        where: { id: existing.id },
        data: {
          notifyOnUpdate: input.notifyOnUpdate ?? existing.notifyOnUpdate ?? true,
          notifyOnComment: input.notifyOnComment ?? existing.notifyOnComment ?? true,
          notifyOnStatus: input.notifyOnStatus ?? existing.notifyOnStatus ?? true,
        },
      })
    : await prisma.follow.create({
        data: {
          entityType: input.entityType,
          entityId: input.entityId,
          userId: ctx.userId,
          notifyOnUpdate: input.notifyOnUpdate ?? true,
          notifyOnComment: input.notifyOnComment ?? true,
          notifyOnStatus: input.notifyOnStatus ?? true,
        },
      })

  if (!existing && (input.entityType === "note" || input.entityType === "todo")) {
    await publishActivityEvent({
      eventType: "EntityFollowed",
      entityType: input.entityType,
      entityId: input.entityId,
      recordType: target.recordType ?? null,
      recordId: target.recordId ?? null,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: ctx.branchId ?? null,
      title: `Takip edilmeye başlandı: ${target.title}`,
      followerNotificationChannel: "none",
    })
  }

  return {
    id: row.id,
    entityType: row.entityType as FollowEntityType,
    entityId: row.entityId,
    userId: row.userId,
    notifyOnUpdate: row.notifyOnUpdate !== false,
    notifyOnComment: row.notifyOnComment !== false,
    notifyOnStatus: row.notifyOnStatus !== false,
    createdAt: toIsoString(row.createdAt),
  }
}

export async function unfollowEntity(
  ctx: UserAccessContext,
  entityType: FollowEntityType,
  entityId: string
): Promise<boolean> {
  const existing = await prisma.follow.findFirst({
    where: { entityType, entityId, userId: ctx.userId },
  })
  if (!existing) return false
  await prisma.follow.delete({ where: { id: existing.id } })
  return true
}

// ── BAHSETMELER (Mention) ────────────────────────────────────────────────────

export async function listMyMentions(
  ctx: UserAccessContext,
  onlyUnread = false,
  take = 50
): Promise<MentionDTO[]> {
  const rows = await prisma.mention.findMany({
    where: {
      mentionedUserId: ctx.userId,
      ...(onlyUnread ? { isRead: false } : {}),
    },
    orderBy: { createdAt: "desc" },
    take,
  })
  const userMap = await loadUserSummaryMap(rows.map((r: any) => r.authorUserId))
  return rows.map((r: any) => ({
    id: r.id,
    sourceType: r.sourceType,
    sourceId: r.sourceId,
    mentionedUserId: r.mentionedUserId,
    authorUserId: r.authorUserId,
    author: userMap.get(r.authorUserId) ?? null,
    excerpt: r.excerpt ?? null,
    isRead: Boolean(r.isRead),
    readAt: toIsoStringOrNull(r.readAt),
    createdAt: toIsoString(r.createdAt),
  }))
}

export async function markMentionRead(ctx: UserAccessContext, mentionId: string): Promise<MentionDTO> {
  const existing = await prisma.mention.findUnique({ where: { id: mentionId } })
  if (!existing || existing.mentionedUserId !== ctx.userId) {
    throw new NotesTasksDomainError("Bahsetme kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const updated = await prisma.mention.update({
    where: { id: mentionId },
    data: { isRead: true, readAt: new Date() },
  })
  return {
    id: updated.id,
    sourceType: updated.sourceType as MentionDTO["sourceType"],
    sourceId: updated.sourceId,
    mentionedUserId: updated.mentionedUserId,
    authorUserId: updated.authorUserId,
    excerpt: updated.excerpt ?? null,
    isRead: true,
    readAt: toIsoStringOrNull(updated.readAt),
    createdAt: toIsoString(updated.createdAt),
  }
}

// ── AKTİVİTE AKIŞI (ActivityEvent) ───────────────────────────────────────────

export async function listActivityEvents(
  ctx: UserAccessContext,
  filters: ActivityFilterParams = {}
): Promise<{ data: ActivityEventDTO[]; total: number }> {
  // Kayıt bazlı filtre isteniyorsa önce kullanıcının o kayda erişimini doğrula
  if (filters.recordType && filters.recordId) {
    const recAccess = await canAccess({
      ctx,
      entityType: "record",
      recordType: filters.recordType,
      recordId: filters.recordId,
      action: "read",
    })
    if (!recAccess.allowed) {
      throw new NotesTasksDomainError(
        recAccess.reason || "Bu kaydın aktivite akışına erişim yetkiniz yok.",
        403,
        "FORBIDDEN"
      )
    }
  }

  const allEvents = await prisma.activityEvent.findMany({
    orderBy: { createdAt: "desc" },
  })

  const noteCache = new Map<string, any>()
  const noteSharesCache = new Map<string, any[]>()
  const todoCache = new Map<string, any>()

  const filtered: ActivityEventDTO[] = []

  for (const ev of allEvents) {
    if (filters.recordType && ev.recordType !== filters.recordType) continue
    if (filters.recordId && ev.recordId !== filters.recordId) continue
    if (filters.entityType && ev.entityType !== filters.entityType) continue
    if (filters.entityId && ev.entityId !== filters.entityId) continue
    if (filters.eventType && ev.eventType !== filters.eventType) continue
    if (filters.actorUserId && ev.actorUserId !== filters.actorUserId) continue

    // Erişim kontrolü: gizli/özel not ve görev olayları yetkisiz kullanıcılara ASLA sızmaz
    if (ev.entityType === "note") {
      if (!noteCache.has(ev.entityId)) {
        const note = await prisma.note.findUnique({ where: { id: ev.entityId } })
        noteCache.set(ev.entityId, note)
        if (note) {
          noteSharesCache.set(ev.entityId, await prisma.noteShare.findMany({ where: { noteId: ev.entityId } }))
        }
      }
      const note = noteCache.get(ev.entityId)
      if (note) {
        const acc = await canAccess({
          ctx,
          entityType: "note",
          entity: note,
          action: "read",
          preloadedShares: noteSharesCache.get(ev.entityId),
        })
        if (!acc.allowed) continue
      } else if (ev.isConfidential || ev.visibility === "private") {
        if (ev.actorUserId !== ctx.userId) continue
      }
    } else if (ev.entityType === "todo") {
      if (!todoCache.has(ev.entityId)) {
        todoCache.set(ev.entityId, await prisma.todo.findUnique({ where: { id: ev.entityId } }))
      }
      const todo = todoCache.get(ev.entityId)
      if (todo) {
        const acc = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
        if (!acc.allowed) continue
      } else if (ev.visibility === "private" && ev.actorUserId !== ctx.userId) {
        continue
      }
    } else if (ctx.isExternalPortalUser) {
      continue
    }

    filtered.push({
      id: ev.id,
      eventType: ev.eventType,
      entityType: ev.entityType,
      entityId: ev.entityId,
      recordType: ev.recordType ?? null,
      recordId: ev.recordId ?? null,
      actorUserId: ev.actorUserId,
      actorName: ev.actorName ?? null,
      branchId: ev.branchId ?? null,
      title: ev.title,
      summary: ev.summary ?? null,
      metadata: safeJsonParse<Record<string, unknown> | null>(ev.metadataJson, null),
      visibility: ev.visibility || "workspace",
      isConfidential: Boolean(ev.isConfidential),
      createdAt: toIsoString(ev.createdAt),
    })
  }

  const total = filtered.length
  const skip = filters.skip ?? 0
  const take = filters.take ?? 50
  return {
    data: filtered.slice(skip, skip + take),
    total,
  }
}
