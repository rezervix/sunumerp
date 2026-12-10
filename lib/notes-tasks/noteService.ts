/**
 * Notlar Servis Katmanı (`noteService.ts`)
 *
 * Mevcut `Note` modeli üzerinde eklemeli alanlarla tam CRUD, sürüm geçmişi,
 * hiyerarşik klasör (wiki), parametreli şablon, paylaşım, dosya ekleri,
 * arşiv/çöp kutusu, etiketleme, takip ve bahsetme yönetimi.
 *
 * Tüm erişim kararları tekil `canAccess` üzerinden verilir; her yazma işlemi
 * `createAuditLog` ve `publishActivityEvent` ile kaydedilir.
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import {
  canAccess,
  resolveAllowedNoteRecipientIds,
  type UserAccessContext,
} from "./accessControl"
import {
  NOTE_SHARE_PERMISSIONS,
  NOTE_SHARE_TARGET_TYPES,
  THEME_COLOR_TOKENS,
  isValidLinkableRecordType,
  isValidNoteContentFormat,
  isValidNoteVisibility,
  renderNoteTemplate,
  safeJsonParse,
  slugifyTr,
  toIsoString,
  toIsoStringOrNull,
} from "./constants"
import { NotesTasksDomainError, parseOptionalDate } from "./errors"
import { publishActivityEvent, syncMentionsAndNotify } from "./eventPublisher"
import {
  buildSearchSnippet,
  extractHashtags,
  htmlToPlainText,
  sanitizeNoteHtml,
} from "./htmlSanitizer"
import { resolveRecordSummariesBatch, resolveRecordSummary } from "./recordLinkResolver"
import {
  getTagsForEntity,
  getTagsMapForEntities,
  loadUserSummaryMap,
  syncEntityTags,
} from "./sharedMetaService"
import type {
  ExtendedNoteDTO,
  LinkableRecordType,
  MentionCandidateDTO,
  NoteAttachmentDTO,
  NoteContentFormat,
  NoteFilterParams,
  NoteFolderDTO,
  NoteShareDTO,
  NoteSharePermission,
  NoteShareTargetType,
  NoteTemplateDTO,
  NoteTemplateVariable,
  NoteTrashConfigDTO,
  NoteVersionDTO,
  NoteVisibility,
  SearchMatchField,
} from "./types"

/**
 * İçerikte geçen #etiket ifadelerini mevcut Tag tablosuyla eşleştirir
 * (yoksa yeni etiket oluşturur) ve verilen tagIds ile birleştirir.
 */
async function resolveHashtagIdsFromContent(
  ctx: UserAccessContext,
  content: string,
  baseTagIds?: string[]
): Promise<string[] | undefined> {
  const hashtags = extractHashtags(content)
  if (hashtags.length === 0) return baseTagIds

  const allTags = await prisma.tag.findMany()
  const bySlug = new Map<string, any>(allTags.map((t: any) => [String(t.slug).toLowerCase(), t]))
  const merged = new Set<string>(baseTagIds ?? [])

  for (const rawTag of hashtags) {
    const slug = slugifyTr(rawTag)
    if (!slug) continue
    const existing = bySlug.get(slug)
    if (existing) {
      merged.add(existing.id)
    } else {
      try {
        const createdTag = await prisma.tag.create({
          data: {
            name: rawTag.slice(0, 60),
            slug,
            colorToken: "primary",
            category: "genel",
            branchId: ctx.branchId ?? null,
            createdById: ctx.userId,
            isActive: true,
          },
        })
        bySlug.set(slug, createdTag)
        merged.add(createdTag.id)
      } catch {
        // Eş zamanlı aynı slug oluştuysa atla
      }
    }
  }
  return Array.from(merged)
}

export async function getTrashConfig(ctx: UserAccessContext): Promise<NoteTrashConfigDTO> {
  const configs = await prisma.noteWorkspaceConfig.findMany()
  const matched =
    (ctx.branchId ? configs.find((c: any) => c.branchId === ctx.branchId) : null) ??
    configs.find((c: any) => !c.branchId) ??
    configs[0] ??
    null
  return {
    trashRetentionDays: Number(matched?.trashRetentionDays ?? 30),
    branchId: matched?.branchId ?? ctx.branchId ?? null,
    updatedAt: matched ? toIsoString(matched.updatedAt) : null,
  }
}

export async function updateTrashConfig(
  ctx: UserAccessContext,
  trashRetentionDays: number
): Promise<NoteTrashConfigDTO> {
  if (!ctx.isSuperAdmin && !ctx.isBranchAdmin) {
    throw new NotesTasksDomainError(
      "Çöp kutusu saklama süresini yalnızca yöneticiler değiştirebilir.",
      403,
      "FORBIDDEN"
    )
  }
  const days = Math.round(Number(trashRetentionDays))
  if (!Number.isFinite(days) || days < 1 || days > 365) {
    throw new NotesTasksDomainError("Saklama süresi 1 ile 365 gün arasında olmalıdır.", 400)
  }

  const branchKey = ctx.branchId ?? null
  const configs = await prisma.noteWorkspaceConfig.findMany()
  const existing = configs.find((c: any) => (c.branchId ?? null) === branchKey) ?? null

  const saved = existing
    ? await prisma.noteWorkspaceConfig.update({
        where: { id: existing.id },
        data: { trashRetentionDays: days, updatedById: ctx.userId },
      })
    : await prisma.noteWorkspaceConfig.create({
        data: { branchId: branchKey, trashRetentionDays: days, updatedById: ctx.userId },
      })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "note_trash_config",
    resourceId: saved.id,
    details: { trashRetentionDays: days, branchId: branchKey },
  })

  return {
    trashRetentionDays: Number(saved.trashRetentionDays),
    branchId: saved.branchId ?? null,
    updatedAt: toIsoString(saved.updatedAt),
  }
}

function normalizeTemplateDto(raw: any): NoteTemplateDTO {
  return {
    id: raw.id,
    code: raw.code,
    name: raw.name,
    description: raw.description ?? null,
    category: raw.category || "genel",
    titleTemplate: raw.titleTemplate,
    contentTemplate: raw.contentTemplate,
    contentFormat: (raw.contentFormat as NoteContentFormat) || "rich_text",
    variables: safeJsonParse<NoteTemplateVariable[]>(raw.variablesJson, []),
    defaultFolderId: raw.defaultFolderId ?? null,
    defaultVisibility: (raw.defaultVisibility as NoteVisibility) || "workspace",
    defaultTags: safeJsonParse<string[]>(raw.defaultTagsJson, []),
    isSystem: Boolean(raw.isSystem),
    isActive: raw.isActive !== false,
    usageCount: Number(raw.usageCount ?? 0),
    createdById: raw.createdById,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  }
}

function normalizeFolderDto(raw: any, noteCount = 0): NoteFolderDTO {
  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug ?? null,
    description: raw.description ?? null,
    icon: raw.icon ?? null,
    colorToken: raw.colorToken || "primary",
    parentId: raw.parentId ?? null,
    branchId: raw.branchId ?? null,
    visibility: raw.visibility || "workspace",
    department: raw.department ?? null,
    sortOrder: Number(raw.sortOrder ?? 0),
    isWiki: raw.isWiki !== false,
    createdById: raw.createdById,
    isDeleted: Boolean(raw.isDeleted),
    noteCount,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  }
}

// ── NOT LİSTELEME VE ARAMA ───────────────────────────────────────────────────

export async function listNotes(
  ctx: UserAccessContext,
  filters: NoteFilterParams = {}
): Promise<{
  data: ExtendedNoteDTO[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}> {
  // Belirli bir kayda bağlı notlar isteniyorsa önce kayıt erişimini kontrol et
  if (filters.recordType && filters.recordId) {
    const recAccess = await canAccess({
      ctx,
      entityType: "record",
      recordType: filters.recordType,
      recordId: filters.recordId,
      action: "read",
    })
    if (!recAccess.allowed) {
      throw new NotesTasksDomainError(recAccess.reason || "Kayıt erişimi reddedildi.", 403, "FORBIDDEN")
    }
  }

  const [
    allNotes,
    allShares,
    allFolders,
    allFollows,
    allVersions,
    allAttachments,
    allTags,
    allNoteTagLinks,
    trashCfg,
  ] = await Promise.all([
    prisma.note.findMany(),
    prisma.noteShare.findMany(),
    prisma.noteFolder.findMany({ where: { isDeleted: false } }),
    prisma.follow.findMany({ where: { entityType: "note" } }),
    prisma.noteVersion.findMany(),
    prisma.noteAttachment.findMany(),
    prisma.tag.findMany(),
    prisma.tagLink.findMany({ where: { entityType: "note" } }),
    getTrashConfig(ctx),
  ])

  const sharesByNote = new Map<string, any[]>()
  for (const s of allShares) {
    const list = sharesByNote.get(s.noteId) ?? []
    list.push(s)
    sharesByNote.set(s.noteId, list)
  }

  const folderById = new Map<string, any>(allFolders.map((f: any) => [f.id, f]))

  const tagById = new Map<string, any>(allTags.map((t: any) => [t.id, t]))
  const tagNamesByNote = new Map<string, string[]>()
  for (const link of allNoteTagLinks) {
    const tag = tagById.get(link.tagId)
    if (!tag) continue
    const list = tagNamesByNote.get(link.entityId) ?? []
    list.push(String(tag.name || ""))
    tagNamesByNote.set(link.entityId, list)
  }

  const followersByNote = new Map<string, Set<string>>()
  for (const f of allFollows) {
    const set = followersByNote.get(f.entityId) ?? new Set<string>()
    set.add(f.userId)
    followersByNote.set(f.entityId, set)
  }

  const versionCountByNote = new Map<string, number>()
  for (const v of allVersions) {
    versionCountByNote.set(v.noteId, (versionCountByNote.get(v.noteId) ?? 0) + 1)
  }

  const attachmentsByNote = new Map<string, any[]>()
  for (const a of allAttachments) {
    const list = attachmentsByNote.get(a.noteId) ?? []
    list.push(a)
    attachmentsByNote.set(a.noteId, list)
  }

  // Etiket filtresi varsa eşleşen not ID'lerini önceden çöz
  let tagFilteredIds: Set<string> | null = null
  if (filters.tagId || filters.tagSlug) {
    let targetTagId = filters.tagId
    if (!targetTagId && filters.tagSlug) {
      const tag = await prisma.tag.findFirst({ where: { slug: filters.tagSlug } })
      targetTagId = tag?.id
    }
    if (!targetTagId) {
      const pageSize = filters.take ?? 50
      return { data: [], total: 0, page: 1, pageSize, totalPages: 1 }
    }
    const links = await prisma.tagLink.findMany({
      where: { entityType: "note", tagId: targetTagId },
    })
    tagFilteredIds = new Set(links.map((l: any) => l.entityId))
  }

  const qRaw = (filters.query || "").trim()
  const qLower = qRaw.toLowerCase()
  const dateFromMs = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null
  const dateToMs = filters.dateTo
    ? new Date(
        filters.dateTo.length === 10 ? `${filters.dateTo}T23:59:59.999Z` : filters.dateTo
      ).getTime()
    : null

  const accessibleNotes: Array<{
    note: any
    matchedIn: SearchMatchField[]
    matchSnippet: string | null
  }> = []

  const nowMs = Date.now()

  for (const note of allNotes) {
    const isDeleted = Boolean(note.isDeleted)
    const isArchived = Boolean(note.isArchived)

    if (filters.onlyDeleted) {
      if (!isDeleted) continue
    } else if (!filters.includeDeleted && isDeleted) {
      continue
    }

    if (filters.isArchived !== undefined && isArchived !== filters.isArchived) continue
    if (filters.isArchived === undefined && !filters.onlyDeleted && !filters.includeDeleted && isArchived) {
      // Varsayılan liste arşivlenmemiş aktif notları gösterir
      continue
    }

    if (filters.folderId !== undefined) {
      if (filters.folderId === null && note.folderId) continue
      if (filters.folderId !== null && note.folderId !== filters.folderId) continue
    }
    if (filters.recordType && note.recordType !== filters.recordType) continue
    if (filters.recordId && note.recordId !== filters.recordId) continue
    if (filters.visibility && (note.visibility || "private") !== filters.visibility) continue
    if (filters.isPinned !== undefined && Boolean(note.isPinned) !== filters.isPinned) continue
    if (filters.isConfidential !== undefined && Boolean(note.isConfidential) !== filters.isConfidential) continue
    if (filters.authorId && note.userId !== filters.authorId) continue
    if (tagFilteredIds && !tagFilteredIds.has(note.id)) continue
    if (filters.onlyFollowing && !followersByNote.get(note.id)?.has(ctx.userId)) continue

    const updatedMs = new Date(note.updatedAt).getTime()
    if (dateFromMs && !Number.isNaN(dateFromMs) && updatedMs < dateFromMs) continue
    if (dateToMs && !Number.isNaN(dateToMs) && updatedMs > dateToMs) continue

    const noteShares = sharesByNote.get(note.id) ?? []
    if (filters.onlySharedWithMe) {
      if (note.userId === ctx.userId) continue
      const hasDirectShare = noteShares.some((s: any) => {
        if (s.expiresAt && new Date(s.expiresAt).getTime() < nowMs) return false
        if (s.targetType === "user" && s.targetId === ctx.userId) return true
        if (
          s.targetType === "role" &&
          (ctx.roleIds.has(s.targetId) ||
            ctx.roleNames.has(s.targetId) ||
            ctx.roleNames.has(String(s.targetId).toLowerCase()))
        ) {
          return true
        }
        if (
          s.targetType === "department" &&
          ctx.department &&
          ctx.department.trim().toLowerCase() === String(s.targetId).trim().toLowerCase()
        ) {
          return true
        }
        return false
      })
      if (!hasDirectShare) continue
    }

    const readCheck = await canAccess({
      ctx,
      entityType: "note",
      entity: note,
      action: "read",
      preloadedShares: noteShares,
    })
    if (!readCheck.allowed) continue

    const matchedIn: SearchMatchField[] = []
    let matchSnippet: string | null = null

    if (qLower) {
      const titlePlain = String(note.title || "")
      const contentPlain = htmlToPlainText(note.content || "")
      const folderName = note.folderId ? String(folderById.get(note.folderId)?.name || "") : "Genel"
      const noteTagNames = tagNamesByNote.get(note.id) ?? []
      const noteAttachmentNames = (attachmentsByNote.get(note.id) ?? []).map((a: any) =>
        String(a.fileName || "")
      )

      if (titlePlain.toLowerCase().includes(qLower)) matchedIn.push("title")
      if (contentPlain.toLowerCase().includes(qLower)) matchedIn.push("content")
      if (noteTagNames.some((tn) => tn.toLowerCase().includes(qLower))) matchedIn.push("tag")
      if (folderName.toLowerCase().includes(qLower)) matchedIn.push("folder")
      if (noteAttachmentNames.some((fn) => fn.toLowerCase().includes(qLower))) matchedIn.push("attachment")

      if (matchedIn.length === 0) continue

      if (matchedIn.includes("content")) {
        matchSnippet = buildSearchSnippet(contentPlain, qRaw, 170)
      } else if (matchedIn.includes("attachment")) {
        const hitFile = noteAttachmentNames.find((fn) => fn.toLowerCase().includes(qLower))
        matchSnippet = `Ek dosya: ${hitFile}`
      } else if (matchedIn.includes("tag")) {
        const hitTag = noteTagNames.find((tn) => tn.toLowerCase().includes(qLower))
        matchSnippet = `Etiket: #${hitTag}`
      } else if (matchedIn.includes("folder")) {
        matchSnippet = `Klasör: ${folderName}`
      } else {
        matchSnippet = buildSearchSnippet(contentPlain, qRaw, 150)
      }
    }

    accessibleNotes.push({ note, matchedIn, matchSnippet })
  }

  // Sabitlenenler en üstte, ardından en son güncellenenler
  accessibleNotes.sort((a, b) => {
    const pinDiff = Number(Boolean(b.note.isPinned)) - Number(Boolean(a.note.isPinned))
    if (pinDiff !== 0) return pinDiff
    return new Date(b.note.updatedAt).getTime() - new Date(a.note.updatedAt).getTime()
  })

  const total = accessibleNotes.length
  const skip = filters.skip ?? 0
  const take = filters.take ?? 50
  const pageEntries = accessibleNotes.slice(skip, skip + take)
  const pageItems = pageEntries.map((e) => e.note)

  const pageIds = pageItems.map((n) => n.id)
  const [userMap, tagsMap, recordMap] = await Promise.all([
    loadUserSummaryMap(pageItems.map((n) => n.userId)),
    getTagsMapForEntities("note", pageIds),
    resolveRecordSummariesBatch(pageItems),
  ])

  const retentionMs = trashCfg.trashRetentionDays * 24 * 60 * 60 * 1000

  const dtos: ExtendedNoteDTO[] = await Promise.all(
    pageEntries.map(async ({ note, matchedIn, matchSnippet }) => {
      const nShares = sharesByNote.get(note.id) ?? []
      const [editRes, deleteRes, shareRes] = await Promise.all([
        canAccess({ ctx, entityType: "note", entity: note, action: "update", preloadedShares: nShares }),
        canAccess({ ctx, entityType: "note", entity: note, action: "delete", preloadedShares: nShares }),
        canAccess({ ctx, entityType: "note", entity: note, action: "share", preloadedShares: nShares }),
      ])
      const folder = note.folderId ? folderById.get(note.folderId) : null
      const followers = followersByNote.get(note.id)
      const recordKey = note.recordType && note.recordId ? `${note.recordType}:${note.recordId}` : null
      let daysUntilPurge: number | null = null
      if (note.isDeleted && note.deletedAt) {
        const purgeAt = new Date(note.deletedAt).getTime() + retentionMs
        daysUntilPurge = Math.max(0, Math.ceil((purgeAt - nowMs) / (24 * 60 * 60 * 1000)))
      }

      return {
        id: note.id,
        userId: note.userId,
        title: note.title,
        content: note.content,
        isDeleted: Boolean(note.isDeleted),
        branchId: note.branchId ?? null,
        recordType: (note.recordType as LinkableRecordType) ?? null,
        recordId: note.recordId ?? null,
        folderId: note.folderId ?? null,
        visibility: (note.visibility as NoteVisibility) || "private",
        visibilityRole: note.visibilityRole ?? null,
        visibilityDept: note.visibilityDept ?? null,
        isConfidential: Boolean(note.isConfidential),
        contentFormat: (note.contentFormat as NoteContentFormat) || "rich_text",
        isPinned: Boolean(note.isPinned),
        templateId: note.templateId ?? null,
        isTemplate: Boolean(note.isTemplate),
        version: Number(note.version ?? 1),
        isArchived: Boolean(note.isArchived),
        archivedAt: toIsoStringOrNull(note.archivedAt),
        deletedAt: toIsoStringOrNull(note.deletedAt),
        deletedBy: note.deletedBy ?? null,
        lastEditedBy: note.lastEditedBy ?? null,
        createdAt: toIsoString(note.createdAt),
        updatedAt: toIsoString(note.updatedAt),
        author: userMap.get(note.userId) ?? null,
        folder: folder
          ? {
              id: folder.id,
              name: folder.name,
              colorToken: folder.colorToken || "primary",
              icon: folder.icon ?? null,
            }
          : null,
        linkedRecord: recordKey ? (recordMap.get(recordKey) ?? null) : null,
        tags: tagsMap.get(note.id) ?? [],
        shares: nShares.map((s: any) => ({
          id: s.id,
          noteId: s.noteId,
          targetType: s.targetType as NoteShareTargetType,
          targetId: s.targetId,
          permission: s.permission as NoteSharePermission,
          sharedById: s.sharedById,
          expiresAt: toIsoStringOrNull(s.expiresAt),
          createdAt: toIsoString(s.createdAt),
          updatedAt: toIsoString(s.updatedAt),
        })),
        attachments: (attachmentsByNote.get(note.id) ?? []).map((a: any) => ({
          id: a.id,
          noteId: a.noteId,
          fileName: a.fileName,
          fileUrl: a.fileUrl,
          fileId: a.fileId ?? null,
          mimeType: a.mimeType ?? null,
          fileSize: a.fileSize ?? null,
          uploadedById: a.uploadedById,
          createdAt: toIsoString(a.createdAt),
        })),
        versionCount: versionCountByNote.get(note.id) ?? Number(note.version ?? 1),
        followerCount: followers?.size ?? 0,
        isFollowing: Boolean(followers?.has(ctx.userId)),
        canEdit: editRes.allowed,
        canDelete: deleteRes.allowed,
        canShare: shareRes.allowed,
        matchSnippet,
        matchedIn,
        daysUntilPurge,
      }
    })
  )

  const pageSize = Math.max(1, take)
  const page = Math.floor(skip / pageSize) + 1
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return { data: dtos, total, page, pageSize, totalPages }
}

export async function getNoteById(ctx: UserAccessContext, noteId: string): Promise<ExtendedNoteDTO> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  if (!note) {
    throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  }

  const shares = await prisma.noteShare.findMany({ where: { noteId } })
  const access = await canAccess({
    ctx,
    entityType: "note",
    entity: note,
    action: "read",
    preloadedShares: shares,
  })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu nota erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  const [
    userMap,
    tags,
    folder,
    linkedRecord,
    attachments,
    versions,
    follows,
    spawnedTodoRows,
    closedStatusRows,
    editRes,
    deleteRes,
    shareRes,
  ] = await Promise.all([
    loadUserSummaryMap([note.userId, ...shares.filter((s: any) => s.targetType === "user").map((s: any) => s.targetId)]),
    getTagsForEntity("note", noteId),
    note.folderId ? prisma.noteFolder.findUnique({ where: { id: note.folderId } }) : Promise.resolve(null),
    note.recordType && note.recordId
      ? resolveRecordSummary(note.recordType, note.recordId)
      : Promise.resolve(null),
    prisma.noteAttachment.findMany({ where: { noteId }, orderBy: { createdAt: "desc" } }),
    prisma.noteVersion.findMany({ where: { noteId } }),
    prisma.follow.findMany({ where: { entityType: "note", entityId: noteId } }),
    prisma.todo.findMany({ where: { sourceNoteId: noteId, isDeleted: false } }),
    prisma.taskStatusConfig.findMany({ where: { isClosed: true } }),
    canAccess({ ctx, entityType: "note", entity: note, action: "update", preloadedShares: shares }),
    canAccess({ ctx, entityType: "note", entity: note, action: "delete", preloadedShares: shares }),
    canAccess({ ctx, entityType: "note", entity: note, action: "share", preloadedShares: shares }),
  ])

  const closedTodoKeys = new Set<string>([
    "completed",
    "done",
    "tamamlandi",
    "cancelled",
    ...closedStatusRows.map((s: any) => s.key),
  ])

  return {
    id: note.id,
    userId: note.userId,
    title: note.title,
    content: note.content,
    isDeleted: Boolean(note.isDeleted),
    branchId: note.branchId ?? null,
    recordType: (note.recordType as LinkableRecordType) ?? null,
    recordId: note.recordId ?? null,
    folderId: note.folderId ?? null,
    visibility: (note.visibility as NoteVisibility) || "private",
    visibilityRole: note.visibilityRole ?? null,
    visibilityDept: note.visibilityDept ?? null,
    isConfidential: Boolean(note.isConfidential),
    contentFormat: (note.contentFormat as NoteContentFormat) || "rich_text",
    isPinned: Boolean(note.isPinned),
    templateId: note.templateId ?? null,
    isTemplate: Boolean(note.isTemplate),
    version: Number(note.version ?? 1),
    isArchived: Boolean(note.isArchived),
    archivedAt: toIsoStringOrNull(note.archivedAt),
    deletedAt: toIsoStringOrNull(note.deletedAt),
    deletedBy: note.deletedBy ?? null,
    lastEditedBy: note.lastEditedBy ?? null,
    createdAt: toIsoString(note.createdAt),
    updatedAt: toIsoString(note.updatedAt),
    author: userMap.get(note.userId) ?? null,
    folder: folder
      ? {
          id: folder.id,
          name: folder.name,
          colorToken: folder.colorToken || "primary",
          icon: folder.icon ?? null,
        }
      : null,
    linkedRecord,
    tags,
    shares: shares.map((s: any) => ({
      id: s.id,
      noteId: s.noteId,
      targetType: s.targetType as NoteShareTargetType,
      targetId: s.targetId,
      targetLabel: s.targetType === "user" ? (userMap.get(s.targetId)?.fullName ?? s.targetId) : s.targetId,
      permission: s.permission as NoteSharePermission,
      sharedById: s.sharedById,
      expiresAt: toIsoStringOrNull(s.expiresAt),
      createdAt: toIsoString(s.createdAt),
      updatedAt: toIsoString(s.updatedAt),
    })),
    attachments: attachments.map((a: any) => ({
      id: a.id,
      noteId: a.noteId,
      fileName: a.fileName,
      fileUrl: a.fileUrl,
      fileId: a.fileId ?? null,
      mimeType: a.mimeType ?? null,
      fileSize: a.fileSize ?? null,
      uploadedById: a.uploadedById,
      createdAt: toIsoString(a.createdAt),
    })),
    versionCount: Math.max(versions.length, Number(note.version ?? 1)),
    followerCount: follows.length,
    isFollowing: follows.some((f: any) => f.userId === ctx.userId),
    canEdit: editRes.allowed,
    canDelete: deleteRes.allowed,
    canShare: shareRes.allowed,
    spawnedTodos: spawnedTodoRows.map((t: any) => ({
      id: t.id,
      title: t.title,
      status: t.status || "pending",
      priority: (t.priority as any) || "medium",
      dueDate: toIsoStringOrNull(t.dueDate),
      isClosed: closedTodoKeys.has(t.status),
    })),
  }
}

// ── NOT OLUŞTURMA VE GÜNCELLEME ──────────────────────────────────────────────

export interface CreateNoteInput {
  title?: string
  content?: string
  contentFormat?: NoteContentFormat
  folderId?: string | null
  recordType?: LinkableRecordType | null
  recordId?: string | null
  visibility?: NoteVisibility
  visibilityRole?: string | null
  visibilityDept?: string | null
  isConfidential?: boolean
  isPinned?: boolean
  templateId?: string | null
  templateVariables?: Record<string, string>
  tagIds?: string[]
  shares?: Array<{
    targetType: NoteShareTargetType
    targetId: string
    permission?: NoteSharePermission
    expiresAt?: string | null
  }>
}

export async function createNote(
  ctx: UserAccessContext,
  input: CreateNoteInput
): Promise<ExtendedNoteDTO> {
  let title = (input.title || "").trim()
  let content = input.content ?? ""
  let contentFormat: NoteContentFormat =
    input.contentFormat && isValidNoteContentFormat(input.contentFormat)
      ? input.contentFormat
      : "rich_text"
  let folderId = input.folderId ?? null
  let visibility: NoteVisibility =
    input.visibility && isValidNoteVisibility(input.visibility) ? input.visibility : "private"

  // Şablondan oluşturma desteği
  if (input.templateId) {
    const rawTpl = await prisma.noteTemplate.findUnique({ where: { id: input.templateId } })
    if (!rawTpl || rawTpl.isActive === false) {
      throw new NotesTasksDomainError("Seçilen not şablonu bulunamadı.", 404, "TEMPLATE_NOT_FOUND")
    }
    const tpl = normalizeTemplateDto(rawTpl)
    const rendered = renderNoteTemplate(tpl, {
      tarih: new Date().toLocaleDateString("tr-TR"),
      hazirlayan: ctx.fullName,
      departman: ctx.department || "",
      ...(input.templateVariables || {}),
    })
    if (!title) title = rendered.title
    if (!content) content = rendered.content
    if (!input.contentFormat) contentFormat = rendered.contentFormat
    if (folderId === null && tpl.defaultFolderId) folderId = tpl.defaultFolderId
    if (!input.visibility && tpl.defaultVisibility) visibility = tpl.defaultVisibility

    await prisma.noteTemplate.update({
      where: { id: rawTpl.id },
      data: { usageCount: Number(rawTpl.usageCount ?? 0) + 1 },
    })
  }

  if (!title) {
    throw new NotesTasksDomainError("Not başlığı zorunludur.", 400, "TITLE_REQUIRED")
  }
  if (title.length > 240) {
    throw new NotesTasksDomainError("Not başlığı en fazla 240 karakter olabilir.", 400)
  }

  // Bağlı kayıt doğrulaması ve erişim kontrolü
  let recordType: LinkableRecordType | null = null
  let recordId: string | null = null
  if (input.recordType || input.recordId) {
    if (!input.recordType || !input.recordId || !isValidLinkableRecordType(input.recordType)) {
      throw new NotesTasksDomainError("Bağlı kayıt için geçerli recordType ve recordId gereklidir.", 400)
    }
    const recAccess = await canAccess({
      ctx,
      entityType: "record",
      recordType: input.recordType,
      recordId: input.recordId,
      action: "read",
    })
    if (!recAccess.allowed) {
      throw new NotesTasksDomainError(
        recAccess.reason || "Erişiminizin olmadığı bir kayda not bağlayamazsınız.",
        403,
        "FORBIDDEN"
      )
    }
    recordType = input.recordType
    recordId = input.recordId
  }

  // Klasör erişim kontrolü
  if (folderId) {
    const folder = await prisma.noteFolder.findUnique({ where: { id: folderId } })
    const folderAccess = await canAccess({ ctx, entityType: "folder", entity: folder, action: "read" })
    if (!folderAccess.allowed) {
      throw new NotesTasksDomainError(folderAccess.reason || "Seçilen klasöre erişiminiz yok.", 403, "FORBIDDEN")
    }
  }

  // Sunucu tarafı XSS temizleme
  const safeContent = sanitizeNoteHtml(content, contentFormat)

  const created = await prisma.note.create({
    data: {
      userId: ctx.userId,
      branchId: ctx.branchId ?? null,
      title,
      content: safeContent,
      isDeleted: false,
      recordType,
      recordId,
      folderId,
      visibility,
      visibilityRole: input.visibilityRole ?? null,
      visibilityDept: input.visibilityDept ?? (visibility === "department" ? ctx.department : null),
      isConfidential: Boolean(input.isConfidential),
      contentFormat,
      isPinned: Boolean(input.isPinned),
      templateId: input.templateId ?? null,
      isTemplate: false,
      version: 1,
      isArchived: false,
      lastEditedBy: ctx.userId,
    },
  })

  // İlk sürüm anlık görüntüsü (v1)
  await prisma.noteVersion.create({
    data: {
      noteId: created.id,
      version: 1,
      title: created.title,
      content: created.content,
      contentFormat,
      changeSummary: "İlk sürüm oluşturuldu",
      createdById: ctx.userId,
    },
  })

  // Etiketleri ve içerikteki #etiket ifadelerini bağla
  const resolvedTagIds = await resolveHashtagIdsFromContent(ctx, safeContent, input.tagIds)
  if (Array.isArray(resolvedTagIds) && resolvedTagIds.length > 0) {
    await syncEntityTags(ctx, "note", created.id, resolvedTagIds)
  }

  // Başlangıç paylaşımlarını oluştur
  if (Array.isArray(input.shares) && input.shares.length > 0) {
    for (const s of input.shares) {
      if (
        !(NOTE_SHARE_TARGET_TYPES as readonly string[]).includes(s.targetType) ||
        !s.targetId?.trim()
      ) {
        continue
      }
      const perm: NoteSharePermission =
        s.permission && (NOTE_SHARE_PERMISSIONS as readonly string[]).includes(s.permission)
          ? s.permission
          : "view"
      await prisma.noteShare.create({
        data: {
          noteId: created.id,
          targetType: s.targetType,
          targetId: s.targetId.trim(),
          permission: perm,
          sharedById: ctx.userId,
          expiresAt: parseOptionalDate(s.expiresAt, "expiresAt") ?? null,
        },
      })
    }
  }

  // Oluşturan kişiyi otomatik takipçi ekle
  try {
    await prisma.follow.create({
      data: {
        entityType: "note",
        entityId: created.id,
        userId: ctx.userId,
        notifyOnUpdate: true,
        notifyOnComment: true,
        notifyOnStatus: true,
      },
    })
  } catch {
    // Tekil takip hatası ana işlemi etkilemez
  }

  const allowedRecipients =
    created.isConfidential || created.visibility === "private"
      ? await resolveAllowedNoteRecipientIds(created)
      : undefined

  await syncMentionsAndNotify({
    sourceType: "note",
    sourceId: created.id,
    content: created.content,
    authorUserId: ctx.userId,
    authorName: ctx.fullName,
    entityTitle: created.title,
    recordType,
    recordId,
    branchId: ctx.branchId ?? null,
    isConfidential: Boolean(created.isConfidential),
    allowedUserIds: allowedRecipients,
    link: `/dashboard/notes?id=${created.id}`,
  })

  await publishActivityEvent({
    eventType: "NoteCreated",
    entityType: "note",
    entityId: created.id,
    recordType,
    recordId,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    branchId: ctx.branchId ?? null,
    title: `Yeni not oluşturuldu: ${created.title}`,
    summary: created.title,
    metadata: { version: 1, visibility, isConfidential: Boolean(created.isConfidential), folderId },
    visibility,
    isConfidential: Boolean(created.isConfidential),
    allowedRecipientIds: allowedRecipients,
    followerNotificationChannel: recordType && recordId ? "update" : "none",
    link: `/dashboard/notes?id=${created.id}`,
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "notes",
    resourceId: created.id,
    details: { title: created.title, recordType, recordId, visibility, isConfidential: created.isConfidential },
  })

  return getNoteById(ctx, created.id)
}

export interface UpdateNoteInput {
  title?: string
  content?: string
  contentFormat?: NoteContentFormat
  folderId?: string | null
  recordType?: LinkableRecordType | null
  recordId?: string | null
  visibility?: NoteVisibility
  visibilityRole?: string | null
  visibilityDept?: string | null
  isConfidential?: boolean
  isPinned?: boolean
  isArchived?: boolean
  tagIds?: string[]
  changeSummary?: string
  expectedVersion?: number
  forceOverwrite?: boolean
}

export async function updateNote(
  ctx: UserAccessContext,
  noteId: string,
  input: UpdateNoteInput
): Promise<ExtendedNoteDTO> {
  const existing = await prisma.note.findUnique({ where: { id: noteId } })
  if (!existing) {
    throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  }

  const access = await canAccess({ ctx, entityType: "note", entity: existing, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu notu düzenleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  // Sürüm numarası ile iyimser çakışma koruması (optimistic concurrency)
  const currentVersion = Number(existing.version ?? 1)
  if (
    typeof input.expectedVersion === "number" &&
    !input.forceOverwrite &&
    input.expectedVersion !== currentVersion
  ) {
    const editorMap = existing.lastEditedBy
      ? await loadUserSummaryMap([existing.lastEditedBy])
      : new Map()
    const lastEditor = existing.lastEditedBy ? editorMap.get(existing.lastEditedBy) : null
    throw new NotesTasksDomainError(
      `Çakışma algılandı: Not siz düzenlerken v${currentVersion} sürümüne güncellenmiş.`,
      409,
      "VERSION_CONFLICT",
      {
        serverNote: {
          id: existing.id,
          version: currentVersion,
          title: existing.title,
          content: existing.content,
          contentFormat: (existing.contentFormat as NoteContentFormat) || "rich_text",
          updatedAt: toIsoString(existing.updatedAt),
          lastEditedBy: existing.lastEditedBy ?? null,
          lastEditedByName: lastEditor?.fullName ?? null,
        },
      }
    )
  }

  const updateData: Record<string, any> = { lastEditedBy: ctx.userId }

  if (input.title !== undefined) {
    const trimmed = input.title.trim()
    if (!trimmed || trimmed.length > 240) {
      throw new NotesTasksDomainError("Not başlığı 1–240 karakter arasında olmalıdır.", 400)
    }
    updateData.title = trimmed
  }
  const effectiveFormat: NoteContentFormat =
    input.contentFormat && isValidNoteContentFormat(input.contentFormat)
      ? input.contentFormat
      : ((existing.contentFormat as NoteContentFormat) || "rich_text")
  if (input.content !== undefined) {
    updateData.content = sanitizeNoteHtml(input.content, effectiveFormat)
  }
  if (input.contentFormat !== undefined) {
    if (!isValidNoteContentFormat(input.contentFormat)) {
      throw new NotesTasksDomainError("Geçersiz içerik biçimi.", 400)
    }
    updateData.contentFormat = input.contentFormat
  }
  if (input.folderId !== undefined) {
    if (input.folderId !== null) {
      const folder = await prisma.noteFolder.findUnique({ where: { id: input.folderId } })
      const folderAccess = await canAccess({ ctx, entityType: "folder", entity: folder, action: "read" })
      if (!folderAccess.allowed) {
        throw new NotesTasksDomainError("Seçilen klasöre erişiminiz yok.", 403, "FORBIDDEN")
      }
    }
    updateData.folderId = input.folderId
  }

  if (input.recordType !== undefined || input.recordId !== undefined) {
    if (input.recordType === null || input.recordId === null) {
      updateData.recordType = null
      updateData.recordId = null
    } else {
      const nextType = input.recordType ?? existing.recordType
      const nextId = input.recordId ?? existing.recordId
      if (!nextType || !nextId || !isValidLinkableRecordType(nextType)) {
        throw new NotesTasksDomainError("Geçerli recordType ve recordId gereklidir.", 400)
      }
      const recAccess = await canAccess({
        ctx,
        entityType: "record",
        recordType: nextType,
        recordId: nextId,
        action: "read",
      })
      if (!recAccess.allowed) {
        throw new NotesTasksDomainError("Bağlanmak istenen kayda erişim yetkiniz yok.", 403, "FORBIDDEN")
      }
      updateData.recordType = nextType
      updateData.recordId = nextId
    }
  }

  if (input.visibility !== undefined) {
    if (!isValidNoteVisibility(input.visibility)) {
      throw new NotesTasksDomainError("Geçersiz görünürlük değeri.", 400)
    }
    updateData.visibility = input.visibility
  }
  if (input.visibilityRole !== undefined) updateData.visibilityRole = input.visibilityRole
  if (input.visibilityDept !== undefined) updateData.visibilityDept = input.visibilityDept
  if (input.isConfidential !== undefined) updateData.isConfidential = Boolean(input.isConfidential)
  if (input.isPinned !== undefined) updateData.isPinned = Boolean(input.isPinned)
  if (input.isArchived !== undefined) {
    updateData.isArchived = Boolean(input.isArchived)
    updateData.archivedAt = input.isArchived ? new Date() : null
  }

  const contentOrTitleChanged =
    (updateData.title !== undefined && updateData.title !== existing.title) ||
    (updateData.content !== undefined && updateData.content !== existing.content)

  const nextVersion = contentOrTitleChanged ? Number(existing.version ?? 1) + 1 : Number(existing.version ?? 1)
  if (contentOrTitleChanged) {
    updateData.version = nextVersion
  }

  const updated = await prisma.note.update({
    where: { id: noteId },
    data: updateData,
  })

  if (contentOrTitleChanged) {
    await prisma.noteVersion.create({
      data: {
        noteId,
        version: nextVersion,
        title: updated.title,
        content: updated.content,
        contentFormat: updated.contentFormat || "rich_text",
        changeSummary: input.changeSummary?.trim() || `Sürüm ${nextVersion} güncellendi`,
        createdById: ctx.userId,
      },
    })
  }

  if (Array.isArray(input.tagIds) || input.content !== undefined) {
    const existingTagIds = Array.isArray(input.tagIds)
      ? input.tagIds
      : (await getTagsForEntity("note", noteId)).map((t) => t.id)
    const mergedTagIds =
      input.content !== undefined
        ? await resolveHashtagIdsFromContent(ctx, updated.content, existingTagIds)
        : existingTagIds
    if (Array.isArray(mergedTagIds)) {
      await syncEntityTags(ctx, "note", noteId, mergedTagIds)
    }
  }

  const allowedRecipients =
    updated.isConfidential || updated.visibility === "private"
      ? await resolveAllowedNoteRecipientIds(updated)
      : undefined

  if (input.content !== undefined) {
    await syncMentionsAndNotify({
      sourceType: "note",
      sourceId: noteId,
      content: updated.content,
      authorUserId: ctx.userId,
      authorName: ctx.fullName,
      entityTitle: updated.title,
      recordType: (updated.recordType as LinkableRecordType) ?? null,
      recordId: updated.recordId ?? null,
      branchId: updated.branchId ?? ctx.branchId ?? null,
      isConfidential: Boolean(updated.isConfidential),
      allowedUserIds: allowedRecipients,
      link: `/dashboard/notes?id=${noteId}`,
    })
  }

  const eventType =
    input.isArchived !== undefined && input.isArchived !== Boolean(existing.isArchived)
      ? "NoteArchived"
      : "NoteUpdated"

  await publishActivityEvent({
    eventType,
    entityType: "note",
    entityId: noteId,
    recordType: (updated.recordType as LinkableRecordType) ?? null,
    recordId: updated.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    branchId: updated.branchId ?? ctx.branchId ?? null,
    title:
      eventType === "NoteArchived"
        ? `Not arşiv durumu değişti: ${updated.title}`
        : `Not güncellendi (v${nextVersion}): ${updated.title}`,
    summary: input.changeSummary || updated.title,
    metadata: { version: nextVersion },
    visibility: updated.visibility || "private",
    isConfidential: Boolean(updated.isConfidential),
    allowedRecipientIds: allowedRecipients,
    followerNotificationChannel: "update",
    link: `/dashboard/notes?id=${noteId}`,
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "notes",
    resourceId: noteId,
    details: { version: nextVersion, fields: Object.keys(updateData) },
  })

  return getNoteById(ctx, noteId)
}

export async function softDeleteNote(ctx: UserAccessContext, noteId: string): Promise<ExtendedNoteDTO> {
  const existing = await prisma.note.findUnique({ where: { id: noteId } })
  if (!existing) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")

  const access = await canAccess({ ctx, entityType: "note", entity: existing, action: "delete" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu notu silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  await prisma.note.update({
    where: { id: noteId },
    data: { isDeleted: true, deletedAt: new Date(), deletedBy: ctx.userId },
  })

  await publishActivityEvent({
    eventType: "NoteDeleted",
    entityType: "note",
    entityId: noteId,
    recordType: (existing.recordType as LinkableRecordType) ?? null,
    recordId: existing.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    branchId: existing.branchId ?? ctx.branchId ?? null,
    title: `Not çöp kutusuna taşındı: ${existing.title}`,
    visibility: existing.visibility || "private",
    isConfidential: Boolean(existing.isConfidential),
    followerNotificationChannel: "none",
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "notes",
    resourceId: noteId,
    details: { mode: "soft_delete", title: existing.title },
  })

  return getNoteById(ctx, noteId)
}

export async function restoreNote(ctx: UserAccessContext, noteId: string): Promise<ExtendedNoteDTO> {
  const existing = await prisma.note.findUnique({ where: { id: noteId } })
  if (!existing) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")

  const access = await canAccess({ ctx, entityType: "note", entity: existing, action: "delete" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Bu notu geri yükleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  await prisma.note.update({
    where: { id: noteId },
    data: { isDeleted: false, deletedAt: null, deletedBy: null, isArchived: false, archivedAt: null },
  })

  await publishActivityEvent({
    eventType: "NoteRestored",
    entityType: "note",
    entityId: noteId,
    recordType: (existing.recordType as LinkableRecordType) ?? null,
    recordId: existing.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Not geri yüklendi: ${existing.title}`,
    visibility: existing.visibility || "private",
    isConfidential: Boolean(existing.isConfidential),
    followerNotificationChannel: "none",
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "RESTORE",
    resource: "notes",
    resourceId: noteId,
    details: { title: existing.title },
  })

  return getNoteById(ctx, noteId)
}

export async function permanentDeleteNote(ctx: UserAccessContext, noteId: string): Promise<void> {
  const existing = await prisma.note.findUnique({ where: { id: noteId } })
  if (!existing) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")

  const access = await canAccess({ ctx, entityType: "note", entity: existing, action: "delete" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Bu notu kalıcı olarak silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  await Promise.all([
    prisma.noteVersion.deleteMany({ where: { noteId } }),
    prisma.noteShare.deleteMany({ where: { noteId } }),
    prisma.noteAttachment.deleteMany({ where: { noteId } }),
    prisma.tagLink.deleteMany({ where: { entityType: "note", entityId: noteId } }),
    prisma.follow.deleteMany({ where: { entityType: "note", entityId: noteId } }),
  ])
  await prisma.note.delete({ where: { id: noteId } })

  await createAuditLog({
    userId: ctx.userId,
    action: "PURGE",
    resource: "notes",
    resourceId: noteId,
    details: { mode: "permanent_delete", title: existing.title },
  })
}

export async function purgeExpiredTrashedNotes(
  ctx: UserAccessContext
): Promise<{ purgedCount: number; retentionDays: number }> {
  const cfg = await getTrashConfig(ctx)
  const cutoffMs = Date.now() - cfg.trashRetentionDays * 24 * 60 * 60 * 1000
  const trashed = await prisma.note.findMany({ where: { isDeleted: true } })

  let purgedCount = 0
  for (const note of trashed) {
    const deletedAtMs = note.deletedAt
      ? new Date(note.deletedAt).getTime()
      : new Date(note.updatedAt).getTime()
    if (deletedAtMs > cutoffMs) continue
    const access = await canAccess({ ctx, entityType: "note", entity: note, action: "delete" })
    if (!access.allowed) continue
    await permanentDeleteNote(ctx, note.id)
    purgedCount++
  }

  return { purgedCount, retentionDays: cfg.trashRetentionDays }
}

// ── SÜRÜM GEÇMİŞİ (NoteVersion) ──────────────────────────────────────────────

export async function listNoteVersions(
  ctx: UserAccessContext,
  noteId: string
): Promise<NoteVersionDTO[]> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const versions = await prisma.noteVersion.findMany({
    where: { noteId },
    orderBy: { version: "desc" },
  })
  const userMap = await loadUserSummaryMap(versions.map((v: any) => v.createdById))

  return versions.map((v: any) => ({
    id: v.id,
    noteId: v.noteId,
    version: Number(v.version),
    title: v.title,
    content: v.content,
    contentFormat: v.contentFormat || "rich_text",
    changeSummary: v.changeSummary ?? null,
    createdById: v.createdById,
    createdBy: userMap.get(v.createdById) ?? null,
    createdAt: toIsoString(v.createdAt),
  }))
}

export async function restoreNoteVersion(
  ctx: UserAccessContext,
  noteId: string,
  versionNumber: number
): Promise<ExtendedNoteDTO> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  if (!note) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Sürüm geri yükleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const target = await prisma.noteVersion.findFirst({
    where: { noteId, version: versionNumber },
  })
  if (!target) {
    throw new NotesTasksDomainError(`Sürüm ${versionNumber} bulunamadı.`, 404, "VERSION_NOT_FOUND")
  }

  const restored = await updateNote(ctx, noteId, {
    title: target.title,
    content: target.content,
    contentFormat: (target.contentFormat as NoteContentFormat) || "rich_text",
    changeSummary: `Sürüm ${versionNumber} geri yüklendi`,
  })

  await publishActivityEvent({
    eventType: "NoteVersionRestored",
    entityType: "note",
    entityId: noteId,
    recordType: (note.recordType as LinkableRecordType) ?? null,
    recordId: note.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Not sürüm ${versionNumber} geri yüklendi: ${restored.title}`,
    metadata: { restoredFromVersion: versionNumber, newVersion: restored.version },
    visibility: restored.visibility,
    isConfidential: restored.isConfidential,
    followerNotificationChannel: "none",
    moduleType: "notes",
  })

  return restored
}

// ── PAYLAŞIM (NoteShare) ─────────────────────────────────────────────────────

export async function listNoteShares(ctx: UserAccessContext, noteId: string): Promise<NoteShareDTO[]> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const shares = await prisma.noteShare.findMany({ where: { noteId } })
  const userIds = shares.filter((s: any) => s.targetType === "user").map((s: any) => s.targetId)
  const userMap = await loadUserSummaryMap(userIds)

  return shares.map((s: any) => ({
    id: s.id,
    noteId: s.noteId,
    targetType: s.targetType as NoteShareTargetType,
    targetId: s.targetId,
    targetLabel: s.targetType === "user" ? (userMap.get(s.targetId)?.fullName ?? s.targetId) : s.targetId,
    permission: s.permission as NoteSharePermission,
    sharedById: s.sharedById,
    expiresAt: toIsoStringOrNull(s.expiresAt),
    createdAt: toIsoString(s.createdAt),
    updatedAt: toIsoString(s.updatedAt),
  }))
}

export async function upsertNoteShare(
  ctx: UserAccessContext,
  noteId: string,
  input: {
    targetType: NoteShareTargetType
    targetId: string
    permission?: NoteSharePermission
    expiresAt?: string | null
  }
): Promise<NoteShareDTO> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  if (!note) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "share" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu notu paylaşma yetkiniz yok.", 403, "FORBIDDEN")
  }

  if (!(NOTE_SHARE_TARGET_TYPES as readonly string[]).includes(input.targetType)) {
    throw new NotesTasksDomainError("Geçersiz paylaşım hedef türü (user/role/department).", 400)
  }
  const targetId = (input.targetId || "").trim()
  if (!targetId) {
    throw new NotesTasksDomainError("Paylaşım hedefi zorunludur.", 400)
  }
  const permission: NoteSharePermission =
    input.permission && (NOTE_SHARE_PERMISSIONS as readonly string[]).includes(input.permission)
      ? input.permission
      : "view"
  const expiresAt = parseOptionalDate(input.expiresAt, "expiresAt") ?? null

  const existing = await prisma.noteShare.findFirst({
    where: { noteId, targetType: input.targetType, targetId },
  })

  const row = existing
    ? await prisma.noteShare.update({
        where: { id: existing.id },
        data: { permission, expiresAt, sharedById: ctx.userId },
      })
    : await prisma.noteShare.create({
        data: {
          noteId,
          targetType: input.targetType,
          targetId,
          permission,
          sharedById: ctx.userId,
          expiresAt,
        },
      })

  const notifyIds = input.targetType === "user" ? [targetId] : []
  await publishActivityEvent({
    eventType: "NoteShared",
    entityType: "note",
    entityId: noteId,
    recordType: (note.recordType as LinkableRecordType) ?? null,
    recordId: note.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Sizinle bir not paylaşıldı: ${note.title}`,
    summary: `"${note.title}" notu (${permission}) izniyle paylaşıldı.`,
    metadata: { targetType: input.targetType, targetId, permission },
    visibility: note.visibility || "shared",
    isConfidential: Boolean(note.isConfidential),
    notifyUserIds: notifyIds,
    allowedRecipientIds: notifyIds,
    followerNotificationChannel: "none",
    link: `/dashboard/notes?id=${noteId}`,
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "SHARE",
    resource: "notes",
    resourceId: noteId,
    details: { targetType: input.targetType, targetId, permission },
  })

  return {
    id: row.id,
    noteId: row.noteId,
    targetType: row.targetType as NoteShareTargetType,
    targetId: row.targetId,
    permission: row.permission as NoteSharePermission,
    sharedById: row.sharedById,
    expiresAt: toIsoStringOrNull(row.expiresAt),
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export async function removeNoteShare(
  ctx: UserAccessContext,
  noteId: string,
  shareId: string
): Promise<void> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "share" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Paylaşımı kaldırma yetkiniz yok.", 403, "FORBIDDEN")
  }

  const share = await prisma.noteShare.findUnique({ where: { id: shareId } })
  if (!share || share.noteId !== noteId) {
    throw new NotesTasksDomainError("Paylaşım kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  await prisma.noteShare.delete({ where: { id: shareId } })

  await createAuditLog({
    userId: ctx.userId,
    action: "UNSHARE",
    resource: "notes",
    resourceId: noteId,
    details: { shareId, targetType: share.targetType, targetId: share.targetId },
  })
}

// ── DOSYA EKLERİ (NoteAttachment) ────────────────────────────────────────────

export async function listNoteAttachments(
  ctx: UserAccessContext,
  noteId: string
): Promise<NoteAttachmentDTO[]> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const rows = await prisma.noteAttachment.findMany({
    where: { noteId },
    orderBy: { createdAt: "desc" },
  })
  const userMap = await loadUserSummaryMap(rows.map((r: any) => r.uploadedById))
  return rows.map((a: any) => ({
    id: a.id,
    noteId: a.noteId,
    fileName: a.fileName,
    fileUrl: a.fileUrl,
    fileId: a.fileId ?? null,
    mimeType: a.mimeType ?? null,
    fileSize: a.fileSize ?? null,
    uploadedById: a.uploadedById,
    uploadedBy: userMap.get(a.uploadedById) ?? null,
    createdAt: toIsoString(a.createdAt),
  }))
}

export async function addNoteAttachment(
  ctx: UserAccessContext,
  noteId: string,
  input: {
    fileName: string
    fileUrl: string
    fileId?: string | null
    mimeType?: string | null
    fileSize?: number | null
  }
): Promise<NoteAttachmentDTO> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  if (!note) throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Nota dosya ekleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const fileName = (input.fileName || "").trim()
  const fileUrl = (input.fileUrl || "").trim()
  if (!fileName || !fileUrl) {
    throw new NotesTasksDomainError("Dosya adı ve adresi zorunludur.", 400)
  }

  const created = await prisma.noteAttachment.create({
    data: {
      noteId,
      fileName,
      fileUrl,
      fileId: input.fileId ?? null,
      mimeType: input.mimeType ?? null,
      fileSize: typeof input.fileSize === "number" ? input.fileSize : null,
      uploadedById: ctx.userId,
    },
  })

  await publishActivityEvent({
    eventType: "NoteAttachmentAdded",
    entityType: "note",
    entityId: noteId,
    recordType: (note.recordType as LinkableRecordType) ?? null,
    recordId: note.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Nota dosya eklendi: ${fileName}`,
    metadata: { attachmentId: created.id, fileName },
    visibility: note.visibility || "private",
    isConfidential: Boolean(note.isConfidential),
    followerNotificationChannel: "none",
    moduleType: "notes",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "ATTACH_FILE",
    resource: "notes",
    resourceId: noteId,
    details: { attachmentId: created.id, fileName },
  })

  return {
    id: created.id,
    noteId: created.noteId,
    fileName: created.fileName,
    fileUrl: created.fileUrl,
    fileId: created.fileId ?? null,
    mimeType: created.mimeType ?? null,
    fileSize: created.fileSize ?? null,
    uploadedById: created.uploadedById,
    createdAt: toIsoString(created.createdAt),
  }
}

export async function removeNoteAttachment(
  ctx: UserAccessContext,
  noteId: string,
  attachmentId: string
): Promise<void> {
  const note = await prisma.note.findUnique({ where: { id: noteId } })
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Dosya ekini kaldırma yetkiniz yok.", 403, "FORBIDDEN")
  }
  const att = await prisma.noteAttachment.findUnique({ where: { id: attachmentId } })
  if (!att || att.noteId !== noteId) {
    throw new NotesTasksDomainError("Dosya eki bulunamadı.", 404, "NOT_FOUND")
  }
  await prisma.noteAttachment.delete({ where: { id: attachmentId } })
}

// ── KLASÖRLER / WİKİ (NoteFolder) ────────────────────────────────────────────

export async function listNoteFolders(
  ctx: UserAccessContext,
  asTree = true
): Promise<NoteFolderDTO[]> {
  const [folders, notes] = await Promise.all([
    prisma.noteFolder.findMany({ where: { isDeleted: false }, orderBy: { sortOrder: "asc" } }),
    prisma.note.findMany({ where: { isDeleted: false } }),
  ])

  const noteCountByFolder = new Map<string, number>()
  for (const n of notes) {
    if (n.folderId && !n.isArchived) {
      noteCountByFolder.set(n.folderId, (noteCountByFolder.get(n.folderId) ?? 0) + 1)
    }
  }

  const accessible: NoteFolderDTO[] = []
  for (const f of folders) {
    const acc = await canAccess({ ctx, entityType: "folder", entity: f, action: "read" })
    if (acc.allowed) {
      accessible.push(normalizeFolderDto(f, noteCountByFolder.get(f.id) ?? 0))
    }
  }

  accessible.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, "tr"))
  if (!asTree) return accessible

  const byId = new Map<string, NoteFolderDTO>()
  for (const f of accessible) {
    byId.set(f.id, { ...f, children: [] })
  }

  const roots: NoteFolderDTO[] = []
  for (const node of byId.values()) {
    if (node.parentId && byId.has(node.parentId)) {
      byId.get(node.parentId)!.children!.push(node)
    } else {
      roots.push(node)
    }
  }
  return roots
}

export async function createNoteFolder(
  ctx: UserAccessContext,
  input: {
    name: string
    description?: string | null
    icon?: string | null
    colorToken?: string
    parentId?: string | null
    visibility?: string
    department?: string | null
    sortOrder?: number
    isWiki?: boolean
  }
): Promise<NoteFolderDTO> {
  const name = (input.name || "").trim()
  if (!name || name.length > 100) {
    throw new NotesTasksDomainError("Klasör adı 1–100 karakter arasında olmalıdır.", 400)
  }

  if (input.parentId) {
    const parent = await prisma.noteFolder.findUnique({ where: { id: input.parentId } })
    const pAccess = await canAccess({ ctx, entityType: "folder", entity: parent, action: "read" })
    if (!pAccess.allowed) {
      throw new NotesTasksDomainError("Üst klasör bulunamadı veya erişim izniniz yok.", 403, "FORBIDDEN")
    }
  }

  const colorToken =
    input.colorToken && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)
      ? input.colorToken
      : "primary"

  const created = await prisma.noteFolder.create({
    data: {
      name,
      slug: slugifyTr(name),
      description: input.description?.trim() || null,
      icon: input.icon?.trim() || null,
      colorToken,
      parentId: input.parentId ?? null,
      branchId: ctx.branchId ?? null,
      visibility: input.visibility || "workspace",
      department: input.department ?? (input.visibility === "department" ? ctx.department : null),
      sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : 0,
      isWiki: input.isWiki !== false,
      createdById: ctx.userId,
      isDeleted: false,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "note_folder",
    resourceId: created.id,
    details: { name: created.name, parentId: created.parentId },
  })

  return normalizeFolderDto(created, 0)
}

export async function updateNoteFolder(
  ctx: UserAccessContext,
  folderId: string,
  input: {
    name?: string
    description?: string | null
    icon?: string | null
    colorToken?: string
    parentId?: string | null
    visibility?: string
    department?: string | null
    sortOrder?: number
    isWiki?: boolean
  }
): Promise<NoteFolderDTO> {
  const existing = await prisma.noteFolder.findUnique({ where: { id: folderId } })
  const access = await canAccess({ ctx, entityType: "folder", entity: existing, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Klasör düzenleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  if (input.parentId === folderId) {
    throw new NotesTasksDomainError("Bir klasör kendisinin üst klasörü olamaz.", 400)
  }

  const data: Record<string, any> = {}
  if (input.name !== undefined) {
    const trimmed = input.name.trim()
    if (!trimmed || trimmed.length > 100) {
      throw new NotesTasksDomainError("Klasör adı 1–100 karakter arasında olmalıdır.", 400)
    }
    data.name = trimmed
    data.slug = slugifyTr(trimmed)
  }
  if (input.description !== undefined) data.description = input.description?.trim() || null
  if (input.icon !== undefined) data.icon = input.icon?.trim() || null
  if (input.colorToken !== undefined && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)) {
    data.colorToken = input.colorToken
  }
  if (input.parentId !== undefined) data.parentId = input.parentId
  if (input.visibility !== undefined) data.visibility = input.visibility
  if (input.department !== undefined) data.department = input.department
  if (input.sortOrder !== undefined) data.sortOrder = Number(input.sortOrder)
  if (input.isWiki !== undefined) data.isWiki = Boolean(input.isWiki)

  const updated = await prisma.noteFolder.update({ where: { id: folderId }, data })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "note_folder",
    resourceId: folderId,
    details: data,
  })

  return normalizeFolderDto(updated)
}

export async function deleteNoteFolder(ctx: UserAccessContext, folderId: string): Promise<void> {
  const existing = await prisma.noteFolder.findUnique({ where: { id: folderId } })
  if (!existing) throw new NotesTasksDomainError("Klasör bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "folder", entity: existing, action: "delete" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Klasör silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  // Alt klasörleri üst klasöre taşı ve klasörü yumuşak sil
  await prisma.noteFolder.updateMany({
    where: { parentId: folderId },
    data: { parentId: existing.parentId ?? null },
  })
  await prisma.note.updateMany({
    where: { folderId },
    data: { folderId: null },
  })
  await prisma.noteFolder.update({
    where: { id: folderId },
    data: { isDeleted: true },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "note_folder",
    resourceId: folderId,
    details: { name: existing.name },
  })
}

// ── ŞABLONLAR (NoteTemplate) ─────────────────────────────────────────────────

export async function listNoteTemplates(
  params?: {
    category?: string
    query?: string
    includeInactive?: boolean
  },
  ctx?: UserAccessContext
): Promise<NoteTemplateDTO[]> {
  const rows = await prisma.noteTemplate.findMany({ orderBy: { name: "asc" } })
  const qLower = (params?.query || "").trim().toLowerCase()

  return rows
    .filter((r: any) => {
      if (!params?.includeInactive && r.isActive === false) return false
      if (ctx && r.defaultVisibility === "private" && r.createdById !== ctx.userId && !ctx.isSuperAdmin) {
        return false
      }
      if (params?.category && r.category !== params.category) return false
      if (qLower) {
        const hay = `${r.name || ""} ${r.description || ""} ${r.category || ""}`.toLowerCase()
        if (!hay.includes(qLower)) return false
      }
      return true
    })
    .map(normalizeTemplateDto)
}

export async function createNoteTemplate(
  ctx: UserAccessContext,
  input: {
    code?: string
    name: string
    description?: string | null
    category?: string
    titleTemplate: string
    contentTemplate: string
    contentFormat?: NoteContentFormat
    variables?: NoteTemplateVariable[]
    defaultFolderId?: string | null
    defaultVisibility?: NoteVisibility
    defaultTags?: string[]
    isShared?: boolean
  }
): Promise<NoteTemplateDTO> {
  const name = (input.name || "").trim()
  const titleTemplate = (input.titleTemplate || "").trim()
  if (!name || !titleTemplate || !input.contentTemplate) {
    throw new NotesTasksDomainError("Şablon adı, başlık şablonu ve içerik şablonu zorunludur.", 400)
  }

  const wantsShared =
    input.isShared === true ||
    (input.isShared === undefined && input.defaultVisibility !== "private")
  if (wantsShared && !ctx.isSuperAdmin && !ctx.isBranchAdmin) {
    throw new NotesTasksDomainError(
      "Ortak (şirket geneli) şablon yayınlamak için yönetici yetkisi gereklidir; kişisel şablon olarak kaydedebilirsiniz.",
      403,
      "FORBIDDEN"
    )
  }

  const resolvedVisibility: NoteVisibility = wantsShared
    ? input.defaultVisibility && isValidNoteVisibility(input.defaultVisibility) && input.defaultVisibility !== "private"
      ? input.defaultVisibility
      : "workspace"
    : "private"

  const code = (input.code?.trim() || `${slugifyTr(name)}-${Date.now().toString(36).slice(-4)}`).toLowerCase()
  const dup = await prisma.noteTemplate.findFirst({ where: { code } })
  if (dup) {
    throw new NotesTasksDomainError(`"${code}" kodlu şablon zaten mevcut.`, 409, "DUPLICATE_TEMPLATE")
  }

  const format: NoteContentFormat =
    input.contentFormat && isValidNoteContentFormat(input.contentFormat)
      ? input.contentFormat
      : "rich_text"

  const created = await prisma.noteTemplate.create({
    data: {
      code,
      name,
      description: input.description?.trim() || null,
      category: input.category?.trim() || "genel",
      titleTemplate,
      contentTemplate: sanitizeNoteHtml(input.contentTemplate, format),
      contentFormat: format,
      variablesJson: JSON.stringify(input.variables ?? []),
      defaultFolderId: input.defaultFolderId ?? null,
      defaultVisibility: resolvedVisibility,
      defaultTagsJson: JSON.stringify(input.defaultTags ?? []),
      isSystem: false,
      isActive: true,
      usageCount: 0,
      createdById: ctx.userId,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "note_template",
    resourceId: created.id,
    details: { code: created.code, name: created.name, shared: wantsShared },
  })

  return normalizeTemplateDto(created)
}

export async function deleteNoteTemplate(ctx: UserAccessContext, templateId: string): Promise<void> {
  const existing = await prisma.noteTemplate.findUnique({ where: { id: templateId } })
  if (!existing) throw new NotesTasksDomainError("Şablon bulunamadı.", 404, "NOT_FOUND")
  if (existing.isSystem) {
    throw new NotesTasksDomainError("Sistem varsayılan şablonları silinemez.", 400, "SYSTEM_TEMPLATE")
  }
  if (existing.createdById !== ctx.userId && !ctx.isSuperAdmin && !ctx.isBranchAdmin) {
    throw new NotesTasksDomainError("Bu şablonu silme yetkiniz yok.", 403, "FORBIDDEN")
  }
  await prisma.noteTemplate.delete({ where: { id: templateId } })
  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "note_template",
    resourceId: templateId,
    details: { name: existing.name },
  })
}

export async function listMentionAndShareCandidates(
  ctx: UserAccessContext,
  query?: string
): Promise<MentionCandidateDTO[]> {
  if (ctx.isExternalPortalUser) return []
  const qLower = (query || "").trim().toLowerCase()
  const [users, roles] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true } }),
    prisma.role.findMany(),
  ])

  const candidates: MentionCandidateDTO[] = []
  const deptCounts = new Map<string, number>()

  for (const u of users) {
    if (u.supplierId || u.partnerCompanyId) continue
    if (u.department) {
      const dept = String(u.department).trim()
      if (dept) deptCounts.set(dept, (deptCounts.get(dept) ?? 0) + 1)
    }
    const handle = String(u.username || u.id)
    const label = String(u.fullName || u.username || "Kullanıcı")
    const subtitle = [u.department, u.position].filter(Boolean).join(" · ") || null
    if (
      !qLower ||
      label.toLowerCase().includes(qLower) ||
      handle.toLowerCase().includes(qLower) ||
      (subtitle || "").toLowerCase().includes(qLower)
    ) {
      candidates.push({ kind: "user", id: u.id, handle, label, subtitle })
    }
  }

  for (const [dept, count] of deptCounts.entries()) {
    const handle = `ekip-${slugifyTr(dept)}`
    if (!qLower || dept.toLowerCase().includes(qLower) || handle.includes(qLower) || "ekip".includes(qLower)) {
      candidates.push({
        kind: "team",
        id: dept,
        handle,
        label: `${dept} Ekibi`,
        subtitle: `${count} kişi`,
        memberCount: count,
      })
    }
  }

  for (const r of roles) {
    const name = String(r.name || "")
    if (!name) continue
    if (!qLower || name.toLowerCase().includes(qLower)) {
      candidates.push({
        kind: "role",
        id: name,
        handle: slugifyTr(name),
        label: name,
        subtitle: r.description ?? "Rol",
      })
    }
  }

  return candidates.slice(0, 60)
}

export async function previewOrApplyNoteTemplate(
  ctx: UserAccessContext,
  templateId: string,
  input: {
    variables?: Record<string, string>
    createNote?: boolean
    folderId?: string | null
    recordType?: LinkableRecordType | null
    recordId?: string | null
    visibility?: NoteVisibility
    isConfidential?: boolean
    tagIds?: string[]
  }
) {
  const raw = await prisma.noteTemplate.findUnique({ where: { id: templateId } })
  if (!raw || raw.isActive === false) {
    throw new NotesTasksDomainError("Şablon bulunamadı.", 404, "NOT_FOUND")
  }
  const tpl = normalizeTemplateDto(raw)

  const autoValues: Record<string, string> = {
    tarih: new Date().toLocaleDateString("tr-TR"),
    hazirlayan: ctx.fullName,
    departman: ctx.department || "",
  }

  if (input.recordType && input.recordId) {
    const rec = await resolveRecordSummary(input.recordType, input.recordId)
    if (rec) {
      autoValues.kayit_no = rec.code || rec.recordId.slice(0, 8)
      if (input.recordType === "customer") autoValues.musteri_adi = rec.title
      if (input.recordType === "vehicle") autoValues.plaka = rec.code || rec.title
    }
  }

  const rendered = renderNoteTemplate(tpl, { ...autoValues, ...(input.variables || {}) })
  if (!input.createNote) {
    return { template: tpl, rendered }
  }

  // Varsayılan etiket slug'larını ID'lere çöz
  let resolvedTagIds = input.tagIds ? [...input.tagIds] : []
  if (resolvedTagIds.length === 0 && tpl.defaultTags.length > 0) {
    const allTags = await prisma.tag.findMany()
    resolvedTagIds = allTags
      .filter((t: any) => tpl.defaultTags.includes(t.slug) || tpl.defaultTags.includes(t.id))
      .map((t: any) => t.id)
  }

  const note = await createNote(ctx, {
    title: rendered.title || tpl.name,
    content: rendered.content,
    contentFormat: rendered.contentFormat,
    templateId: tpl.id,
    templateVariables: { ...autoValues, ...(input.variables || {}) },
    folderId: input.folderId !== undefined ? input.folderId : tpl.defaultFolderId,
    recordType: input.recordType ?? null,
    recordId: input.recordId ?? null,
    visibility: input.visibility ?? tpl.defaultVisibility,
    isConfidential: Boolean(input.isConfidential),
    tagIds: resolvedTagIds,
  })

  return { template: tpl, rendered, note }
}
