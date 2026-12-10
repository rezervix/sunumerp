/**
 * Görevler (Yapılacaklar) Servis Katmanı (`taskService.ts`)
 *
 * Mevcut `Todo` modeli üzerinde eklemeli alanlarla tam CRUD, alt görevler,
 * ayarlanabilir kanban durum sütunları (`TaskStatusConfig`), sıralama,
 * kontrol listeleri (`TaskChecklist` + `ChecklistItem`), bağımlılıklar
 * (`TaskDependency` + döngü kontrolü + engel kalkma olayı), yorumlar (`TaskComment`),
 * bekleme durumu, tekrar kuralı ve nottan göreve kaynak bağlantısı (`sourceNoteId`).
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { canAccess, type UserAccessContext } from "./accessControl"
import {
  TASK_STATUS_CATEGORIES,
  THEME_COLOR_TOKENS,
  isValidLinkableRecordType,
  isValidTaskDependencyType,
  isValidTaskPriority,
  safeJsonParse,
  slugifyTr,
  toIsoString,
  toIsoStringOrNull,
} from "./constants"
import { NotesTasksDomainError, parseOptionalDate } from "./errors"
import {
  checkAndEmitDependencyUnblocked,
  publishActivityEvent,
  syncMentionsAndNotify,
} from "./eventPublisher"
import { sanitizeNoteHtml } from "./htmlSanitizer"
import { parseRecurrenceRule } from "./recurrenceHelper"
import { resolveRecordSummariesBatch } from "./recordLinkResolver"
import {
  getTagsMapForEntities,
  loadUserSummaryMap,
  syncEntityTags,
} from "./sharedMetaService"
import {
  generateRecurrenceSeriesId,
  spawnNextRecurringTodoIfNeeded,
} from "./taskCronEngine"
import type {
  ChecklistItemDTO,
  ExtendedTodoDTO,
  LinkableRecordType,
  TaskChecklistDTO,
  TaskCommentDTO,
  TaskDependencyDTO,
  TaskDependencyType,
  TaskGroupBy,
  TaskPriority,
  TaskSavedViewDTO,
  TaskStatusCategory,
  TaskStatusConfigDTO,
  TaskViewMode,
  TaskVisibility,
  TodoFilterParams,
} from "./types"

function normalizeStatusConfigDto(raw: any, taskCount?: number): TaskStatusConfigDTO {
  return {
    id: raw.id,
    key: raw.key,
    label: raw.label,
    description: raw.description ?? null,
    colorToken: raw.colorToken || "muted",
    category: (raw.category as TaskStatusCategory) || "todo",
    sortOrder: Number(raw.sortOrder ?? 0),
    wipLimit: raw.wipLimit ?? null,
    isDefault: Boolean(raw.isDefault),
    isClosed: Boolean(raw.isClosed),
    isSystem: Boolean(raw.isSystem),
    isActive: raw.isActive !== false,
    branchId: raw.branchId ?? null,
    taskCount,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  }
}

async function resolveClosedStatusKeys(): Promise<Set<string>> {
  const configs = await prisma.taskStatusConfig.findMany({ where: { isClosed: true } })
  return new Set<string>([
    "completed",
    "done",
    "tamamlandi",
    "cancelled",
    ...configs.map((c: any) => c.key),
  ])
}

async function resolveStatusConfigByKeyOrId(
  status?: string | null,
  statusConfigId?: string | null
): Promise<any | null> {
  if (statusConfigId) {
    const byId = await prisma.taskStatusConfig.findUnique({ where: { id: statusConfigId } })
    if (byId) return byId
  }
  if (status) {
    const byKey = await prisma.taskStatusConfig.findFirst({ where: { key: status } })
    if (byKey) return byKey
  }
  return null
}

// ── GÖREV LİSTELEME VE FİLTRELEME ────────────────────────────────────────────

export async function listTodos(
  ctx: UserAccessContext,
  filters: TodoFilterParams = {}
): Promise<{ data: ExtendedTodoDTO[]; total: number }> {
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
    allTodos,
    statusConfigs,
    allChecklists,
    allChecklistItems,
    allDeps,
    allComments,
    allFollows,
    allNotes,
  ] = await Promise.all([
    prisma.todo.findMany(),
    prisma.taskStatusConfig.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
    prisma.taskChecklist.findMany(),
    prisma.checklistItem.findMany(),
    prisma.taskDependency.findMany(),
    prisma.taskComment.findMany({ where: { isDeleted: false } }),
    prisma.follow.findMany({ where: { entityType: "todo" } }),
    prisma.note.findMany(),
  ])

  const statusByKey = new Map<string, any>(statusConfigs.map((s: any) => [s.key, s]))
  const statusById = new Map<string, any>(statusConfigs.map((s: any) => [s.id, s]))
  const closedKeys = new Set<string>([
    "completed",
    "done",
    "tamamlandi",
    "cancelled",
    ...statusConfigs.filter((s: any) => s.isClosed).map((s: any) => s.key),
  ])

  const todoById = new Map<string, any>(allTodos.map((t: any) => [t.id, t]))
  const noteById = new Map<string, any>(allNotes.map((n: any) => [n.id, n]))

  // Alt görev sayıları
  const subtaskStats = new Map<string, { total: number; completed: number }>()
  for (const t of allTodos) {
    if (t.parentId && !t.isDeleted) {
      const cur = subtaskStats.get(t.parentId) ?? { total: 0, completed: 0 }
      cur.total++
      if (closedKeys.has(t.status)) cur.completed++
      subtaskStats.set(t.parentId, cur)
    }
  }

  // Kontrol listesi ilerlemesi
  const checklistTodoMap = new Map<string, string>(allChecklists.map((c: any) => [c.id, c.todoId]))
  const checklistProgressMap = new Map<string, { completed: number; total: number }>()
  for (const item of allChecklistItems) {
    const todoId = checklistTodoMap.get(item.checklistId)
    if (!todoId) continue
    const cur = checklistProgressMap.get(todoId) ?? { completed: 0, total: 0 }
    cur.total++
    if (item.isCompleted) cur.completed++
    checklistProgressMap.set(todoId, cur)
  }

  // Engelleyen (blocking) bağımlılıklar ve başlıkları
  const blockedTodoIds = new Set<string>()
  const blockingTitlesByTodo = new Map<string, string[]>()
  for (const dep of allDeps) {
    if (dep.dependencyType === "finish_to_start" || dep.dependencyType === "finish_to_finish") {
      const pred = todoById.get(dep.predecessorTaskId)
      if (pred && !pred.isDeleted && !closedKeys.has(pred.status)) {
        blockedTodoIds.add(dep.successorTaskId)
        const list = blockingTitlesByTodo.get(dep.successorTaskId) ?? []
        list.push(pred.title)
        blockingTitlesByTodo.set(dep.successorTaskId, list)
      }
    }
  }

  // Yorum ve takipçi sayıları
  const commentCountByTodo = new Map<string, number>()
  for (const c of allComments) {
    commentCountByTodo.set(c.todoId, (commentCountByTodo.get(c.todoId) ?? 0) + 1)
  }
  const followersByTodo = new Map<string, Set<string>>()
  for (const f of allFollows) {
    const set = followersByTodo.get(f.entityId) ?? new Set<string>()
    set.add(f.userId)
    followersByTodo.set(f.entityId, set)
  }

  // Etiket filtresi
  let tagFilteredIds: Set<string> | null = null
  if (filters.tagId || filters.tagSlug) {
    let targetTagId = filters.tagId
    if (!targetTagId && filters.tagSlug) {
      const tag = await prisma.tag.findFirst({ where: { slug: filters.tagSlug } })
      targetTagId = tag?.id
    }
    if (!targetTagId) return { data: [], total: 0 }
    const links = await prisma.tagLink.findMany({
      where: { entityType: "todo", tagId: targetTagId },
    })
    tagFilteredIds = new Set(links.map((l: any) => l.entityId))
  }

  const nowMs = Date.now()
  const dueBeforeMs = filters.dueBefore ? new Date(filters.dueBefore).getTime() : null
  const dueAfterMs = filters.dueAfter ? new Date(filters.dueAfter).getTime() : null
  const qLower = (filters.query || "").trim().toLowerCase()

  const accessibleTodos: any[] = []
  for (const todo of allTodos) {
    const isDeleted = Boolean(todo.isDeleted)
    const isArchived = Boolean(todo.isArchived)
    if (!filters.includeDeleted && isDeleted) continue
    if (filters.isArchived !== undefined && isArchived !== filters.isArchived) continue
    if (filters.isArchived === undefined && !filters.includeDeleted && isArchived) continue

    if (filters.status && todo.status !== filters.status) continue
    if (filters.priority && todo.priority !== filters.priority) continue
    if (filters.assigneeId && (todo.assigneeId ?? todo.userId) !== filters.assigneeId) continue
    if (filters.creatorId && todo.userId !== filters.creatorId) continue
    if (filters.recordType && todo.recordType !== filters.recordType) continue
    if (filters.recordId && todo.recordId !== filters.recordId) continue
    if (filters.parentId !== undefined) {
      if (filters.parentId === null && todo.parentId) continue
      if (filters.parentId !== null && todo.parentId !== filters.parentId) continue
    }
    if (filters.sourceNoteId && todo.sourceNoteId !== filters.sourceNoteId) continue
    if (filters.isWaiting !== undefined && Boolean(todo.isWaiting) !== filters.isWaiting) continue
    if (tagFilteredIds && !tagFilteredIds.has(todo.id)) continue
    if (filters.onlyFollowing && !followersByTodo.get(todo.id)?.has(ctx.userId)) continue

    const dueMs = todo.dueDate ? new Date(todo.dueDate).getTime() : null
    const isOverdue = Boolean(dueMs && dueMs < nowMs && !closedKeys.has(todo.status))
    if (filters.isOverdue !== undefined && isOverdue !== filters.isOverdue) continue
    if (dueBeforeMs && (!dueMs || dueMs > dueBeforeMs)) continue
    if (dueAfterMs && (!dueMs || dueMs < dueAfterMs)) continue

    const readAccess = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
    if (!readAccess.allowed) continue

    if (qLower) {
      const hay = `${todo.title || ""} ${todo.description || ""} ${todo.waitingReason || ""}`.toLowerCase()
      if (!hay.includes(qLower)) continue
    }

    accessibleTodos.push(todo)
  }

  // Sıralama: sortOrder asc, ardından updatedAt desc
  accessibleTodos.sort((a, b) => {
    const orderDiff = Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0)
    if (orderDiff !== 0) return orderDiff
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  })

  const total = accessibleTodos.length
  const skip = filters.skip ?? 0
  const take = filters.take ?? 100
  const pageItems = accessibleTodos.slice(skip, skip + take)

  const pageIds = pageItems.map((t) => t.id)
  const userIds: Array<string | null | undefined> = []
  for (const t of pageItems) {
    userIds.push(t.userId, t.assigneeId)
  }

  const [userMap, tagsMap, recordMap] = await Promise.all([
    loadUserSummaryMap(userIds),
    getTagsMapForEntities("todo", pageIds),
    resolveRecordSummariesBatch(pageItems),
  ])

  const data: ExtendedTodoDTO[] = await Promise.all(
    pageItems.map(async (todo) => {
      const [editRes, deleteRes, assignRes] = await Promise.all([
        canAccess({ ctx, entityType: "todo", entity: todo, action: "update" }),
        canAccess({ ctx, entityType: "todo", entity: todo, action: "delete" }),
        canAccess({ ctx, entityType: "todo", entity: todo, action: "assign" }),
      ])
      const stCfg =
        (todo.statusConfigId ? statusById.get(todo.statusConfigId) : null) ??
        statusByKey.get(todo.status) ??
        null
      const recordKey = todo.recordType && todo.recordId ? `${todo.recordType}:${todo.recordId}` : null
      const sourceNote = todo.sourceNoteId ? noteById.get(todo.sourceNoteId) : null
      const subStat = subtaskStats.get(todo.id) ?? { total: 0, completed: 0 }
      const followers = followersByTodo.get(todo.id)
      const dueMs = todo.dueDate ? new Date(todo.dueDate).getTime() : null

      return {
        id: todo.id,
        userId: todo.userId,
        title: todo.title,
        description: todo.description ?? null,
        priority: (todo.priority as TaskPriority) || "medium",
        status: todo.status || "pending",
        dueDate: toIsoStringOrNull(todo.dueDate),
        attachments: safeJsonParse<string[]>(todo.attachments, []),
        startDate: toIsoStringOrNull(todo.startDate),
        branchId: todo.branchId ?? null,
        assigneeId: todo.assigneeId ?? null,
        recordType: (todo.recordType as LinkableRecordType) ?? null,
        recordId: todo.recordId ?? null,
        parentId: todo.parentId ?? null,
        statusConfigId: todo.statusConfigId ?? stCfg?.id ?? null,
        sortOrder: Number(todo.sortOrder ?? 0),
        reminderAt: toIsoStringOrNull(todo.reminderAt),
        reminderSentAt: toIsoStringOrNull(todo.reminderSentAt),
        recurrenceRule: todo.recurrenceRule ?? null,
        recurrenceSeriesId: todo.recurrenceSeriesId ?? null,
        recurrenceEndDate: toIsoStringOrNull(todo.recurrenceEndDate),
        recurrenceMaxCount: todo.recurrenceMaxCount ?? null,
        recurrenceIndex: Number(todo.recurrenceIndex ?? 0),
        recurrenceSpawnedNextId: todo.recurrenceSpawnedNextId ?? null,
        dailyUrgentReminder: Boolean(todo.dailyUrgentReminder),
        lastUrgentRemindedAt: toIsoStringOrNull(todo.lastUrgentRemindedAt),
        estimatedMinutes: todo.estimatedMinutes ?? null,
        actualMinutes: Number(todo.actualMinutes ?? 0),
        automationRuleId: todo.automationRuleId ?? null,
        automationRunId: todo.automationRunId ?? null,
        sourceNoteId: todo.sourceNoteId ?? null,
        isWaiting: Boolean(todo.isWaiting),
        waitingReason: todo.waitingReason ?? null,
        waitingSince: toIsoStringOrNull(todo.waitingSince),
        visibility: (todo.visibility as TaskVisibility) || "workspace",
        department: todo.department ?? null,
        completedAt: toIsoStringOrNull(todo.completedAt),
        isArchived: Boolean(todo.isArchived),
        isDeleted: Boolean(todo.isDeleted),
        deletedAt: toIsoStringOrNull(todo.deletedAt),
        createdAt: toIsoString(todo.createdAt),
        updatedAt: toIsoString(todo.updatedAt),
        creator: userMap.get(todo.userId) ?? null,
        assignee: todo.assigneeId ? (userMap.get(todo.assigneeId) ?? null) : null,
        statusConfig: stCfg
          ? {
              id: stCfg.id,
              key: stCfg.key,
              label: stCfg.label,
              colorToken: stCfg.colorToken || "muted",
              category: (stCfg.category as TaskStatusCategory) || "todo",
              isClosed: Boolean(stCfg.isClosed),
            }
          : null,
        linkedRecord: recordKey ? (recordMap.get(recordKey) ?? null) : null,
        sourceNote: sourceNote ? { id: sourceNote.id, title: sourceNote.title } : null,
        tags: tagsMap.get(todo.id) ?? [],
        subtaskCount: subStat.total,
        completedSubtaskCount: subStat.completed,
        subtaskProgressPct:
          subStat.total > 0 ? Math.round((subStat.completed / subStat.total) * 100) : 0,
        checklistProgress: checklistProgressMap.get(todo.id) ?? { completed: 0, total: 0 },
        commentCount: commentCountByTodo.get(todo.id) ?? 0,
        isBlocked: blockedTodoIds.has(todo.id),
        blockingTaskTitles: blockingTitlesByTodo.get(todo.id) ?? [],
        isOverdue: Boolean(dueMs && dueMs < nowMs && !closedKeys.has(todo.status)),
        followerCount: followers?.size ?? 0,
        isFollowing: Boolean(followers?.has(ctx.userId)),
        canEdit: editRes.allowed,
        canDelete: deleteRes.allowed,
        canAssign: assignRes.allowed,
      }
    })
  )

  return { data, total }
}

export async function getTodoDetailById(ctx: UserAccessContext, todoId: string) {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!todo) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")

  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu göreve erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  const [listRes, subtasksRes, checklists, dependencies, comments] = await Promise.all([
    listTodos(ctx, { includeDeleted: true, take: 1000 }),
    listTodos(ctx, { parentId: todoId, take: 100 }),
    listTaskChecklists(ctx, todoId),
    listTaskDependencies(ctx, todoId),
    listTaskComments(ctx, todoId),
  ])

  const dto = listRes.data.find((t) => t.id === todoId)
  if (!dto) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")

  return {
    ...dto,
    subtasks: subtasksRes.data,
    checklists,
    dependencies,
    comments,
  }
}

// ── GÖREV OLUŞTURMA VE GÜNCELLEME ────────────────────────────────────────────

export interface CreateTodoInput {
  title: string
  description?: string | null
  priority?: TaskPriority
  status?: string
  statusConfigId?: string | null
  dueDate?: string | null
  startDate?: string | null
  reminderAt?: string | null
  recurrenceRule?: string | null
  recurrenceSeriesId?: string | null
  recurrenceEndDate?: string | null
  recurrenceMaxCount?: number | null
  dailyUrgentReminder?: boolean
  estimatedMinutes?: number | null
  assigneeId?: string | null
  recordType?: LinkableRecordType | null
  recordId?: string | null
  parentId?: string | null
  sourceNoteId?: string | null
  sortOrder?: number
  isWaiting?: boolean
  waitingReason?: string | null
  visibility?: TaskVisibility
  department?: string | null
  attachments?: string[]
  tagIds?: string[]
}

export async function createTodo(
  ctx: UserAccessContext,
  input: CreateTodoInput
): Promise<ExtendedTodoDTO> {
  const title = (input.title || "").trim()
  if (!title || title.length > 240) {
    throw new NotesTasksDomainError("Görev başlığı 1–240 karakter arasında olmalıdır.", 400)
  }

  const priority: TaskPriority =
    input.priority && isValidTaskPriority(input.priority) ? input.priority : "medium"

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
      throw new NotesTasksDomainError("Erişiminizin olmadığı kayda görev bağlayamazsınız.", 403, "FORBIDDEN")
    }
    recordType = input.recordType
    recordId = input.recordId
  }

  if (input.parentId) {
    const parent = await prisma.todo.findUnique({ where: { id: input.parentId } })
    if (!parent) {
      throw new NotesTasksDomainError("Üst görev bulunamadı.", 404, "NOT_FOUND")
    }
    const pAccess = await canAccess({ ctx, entityType: "todo", entity: parent, action: "read" })
    if (!pAccess.allowed) {
      throw new NotesTasksDomainError("Üst görev bulunamadı veya erişiminiz yok.", 403, "FORBIDDEN")
    }
    // Alt görev kayda bağlı değilse üst görevin kaydını miras alabilir
    if (!recordType && parent.recordType && parent.recordId) {
      recordType = parent.recordType as LinkableRecordType
      recordId = parent.recordId
    }
  }

  if (input.sourceNoteId) {
    const srcNote = await prisma.note.findUnique({ where: { id: input.sourceNoteId } })
    if (!srcNote) {
      throw new NotesTasksDomainError("Kaynak not bulunamadı.", 404, "NOT_FOUND")
    }
    const nAccess = await canAccess({ ctx, entityType: "note", entity: srcNote, action: "read" })
    if (!nAccess.allowed) {
      throw new NotesTasksDomainError("Kaynak nota erişiminiz yok.", 403, "FORBIDDEN")
    }
    if (!recordType && srcNote.recordType && srcNote.recordId) {
      recordType = srcNote.recordType as LinkableRecordType
      recordId = srcNote.recordId
    }
  }

  const startDate = parseOptionalDate(input.startDate, "startDate") ?? null
  const dueDate = parseOptionalDate(input.dueDate, "dueDate") ?? null
  const reminderAt = parseOptionalDate(input.reminderAt, "reminderAt") ?? null

  if (startDate && dueDate && startDate.getTime() > dueDate.getTime()) {
    throw new NotesTasksDomainError("Başlangıç tarihi bitiş tarihinden sonra olamaz.", 400)
  }

  const stCfg = await resolveStatusConfigByKeyOrId(input.status, input.statusConfigId)
  const resolvedStatus = stCfg?.key || input.status?.trim() || "pending"
  const closedKeys = await resolveClosedStatusKeys()
  const isClosedNow = closedKeys.has(resolvedStatus)

  const recurrenceRule = input.recurrenceRule?.trim() || null
  const parsedRec = parseRecurrenceRule(recurrenceRule)
  const recurrenceEndDate =
    parseOptionalDate(input.recurrenceEndDate ?? parsedRec?.endDate, "recurrenceEndDate") ?? null
  const recurrenceMaxCount =
    typeof input.recurrenceMaxCount === "number"
      ? input.recurrenceMaxCount
      : (parsedRec?.maxCount ?? null)
  const safeDescription = input.description
    ? sanitizeNoteHtml(input.description.trim(), "rich_text")
    : null

  const created = await prisma.todo.create({
    data: {
      userId: ctx.userId,
      branchId: ctx.branchId ?? null,
      title,
      description: safeDescription,
      priority,
      status: resolvedStatus,
      statusConfigId: stCfg?.id ?? null,
      sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : 0,
      startDate,
      dueDate,
      reminderAt,
      recurrenceRule,
      recurrenceSeriesId: recurrenceRule
        ? input.recurrenceSeriesId || generateRecurrenceSeriesId()
        : null,
      recurrenceEndDate,
      recurrenceMaxCount,
      recurrenceIndex: 0,
      dailyUrgentReminder: Boolean(input.dailyUrgentReminder && priority === "urgent"),
      estimatedMinutes:
        typeof input.estimatedMinutes === "number" && input.estimatedMinutes >= 0
          ? Math.round(input.estimatedMinutes)
          : null,
      assigneeId: input.assigneeId ?? null,
      recordType,
      recordId,
      parentId: input.parentId ?? null,
      sourceNoteId: input.sourceNoteId ?? null,
      isWaiting: Boolean(input.isWaiting),
      waitingReason: input.isWaiting ? (input.waitingReason?.trim() || null) : null,
      waitingSince: input.isWaiting ? new Date() : null,
      visibility: input.visibility || "workspace",
      department: input.department ?? (input.visibility === "department" ? ctx.department : null),
      attachments: JSON.stringify(Array.isArray(input.attachments) ? input.attachments : []),
      completedAt: isClosedNow ? new Date() : null,
      isArchived: false,
      isDeleted: false,
    },
  })

  if (Array.isArray(input.tagIds) && input.tagIds.length > 0) {
    await syncEntityTags(ctx, "todo", created.id, input.tagIds)
  }

  // Oluşturan ve atanan kullanıcıları takipçi ekle
  const autoFollowers = Array.from(new Set([ctx.userId, created.assigneeId].filter(Boolean) as string[]))
  for (const uid of autoFollowers) {
    try {
      await prisma.follow.create({
        data: {
          entityType: "todo",
          entityId: created.id,
          userId: uid,
          notifyOnUpdate: true,
          notifyOnComment: true,
          notifyOnStatus: true,
        },
      })
    } catch {
      // ignore duplicate
    }
  }

  if (created.description) {
    await syncMentionsAndNotify({
      sourceType: "todo",
      sourceId: created.id,
      content: created.description,
      authorUserId: ctx.userId,
      authorName: ctx.fullName,
      entityTitle: created.title,
      recordType,
      recordId,
      branchId: ctx.branchId ?? null,
      link: `/dashboard/todos?id=${created.id}`,
    })
  }

  await publishActivityEvent({
    eventType: "TaskCreated",
    entityType: "todo",
    entityId: created.id,
    recordType,
    recordId,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    branchId: ctx.branchId ?? null,
    title: `Yeni görev oluşturuldu: ${created.title}`,
    summary: created.description?.slice(0, 160) || created.title,
    metadata: { priority, status: resolvedStatus, assigneeId: created.assigneeId },
    visibility: created.visibility || "workspace",
    notifyUserIds: created.assigneeId && created.assigneeId !== ctx.userId ? [created.assigneeId] : [],
    followerNotificationChannel: recordType && recordId ? "update" : "none",
    link: `/dashboard/todos?id=${created.id}`,
    moduleType: "todos",
  })

  if (created.assigneeId && created.assigneeId !== ctx.userId) {
    await publishActivityEvent({
      eventType: "TaskAssigned",
      entityType: "todo",
      entityId: created.id,
      recordType,
      recordId,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: ctx.branchId ?? null,
      title: `Size yeni bir görev atandı: ${created.title}`,
      summary: `"${created.title}" görevi size atandı.`,
      metadata: { assigneeId: created.assigneeId },
      visibility: created.visibility || "workspace",
      notifyUserIds: [created.assigneeId],
      followerNotificationChannel: "none",
      link: `/dashboard/todos?id=${created.id}`,
      notificationType: "task",
      moduleType: "todos",
    })
  }

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "todos",
    resourceId: created.id,
    details: { title: created.title, status: resolvedStatus, assigneeId: created.assigneeId, recordType, recordId },
  })

  const listed = await listTodos(ctx, { includeDeleted: true, take: 1000 })
  return listed.data.find((t) => t.id === created.id)!
}

export interface UpdateTodoInput {
  title?: string
  description?: string | null
  priority?: TaskPriority
  status?: string
  statusConfigId?: string | null
  sortOrder?: number
  dueDate?: string | null
  startDate?: string | null
  reminderAt?: string | null
  recurrenceRule?: string | null
  recurrenceEndDate?: string | null
  recurrenceMaxCount?: number | null
  dailyUrgentReminder?: boolean
  editScope?: "this" | "series"
  overrideBlock?: boolean
  estimatedMinutes?: number | null
  assigneeId?: string | null
  recordType?: LinkableRecordType | null
  recordId?: string | null
  parentId?: string | null
  sourceNoteId?: string | null
  isWaiting?: boolean
  waitingReason?: string | null
  visibility?: TaskVisibility
  department?: string | null
  attachments?: string[]
  isArchived?: boolean
  tagIds?: string[]
}

export async function updateTodo(
  ctx: UserAccessContext,
  todoId: string,
  input: UpdateTodoInput
): Promise<ExtendedTodoDTO> {
  const existing = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!existing) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")

  const updateAccess = await canAccess({ ctx, entityType: "todo", entity: existing, action: "update" })
  if (!updateAccess.allowed) {
    throw new NotesTasksDomainError(updateAccess.reason || "Görevi güncelleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  if (input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId) {
    const assignAccess = await canAccess({ ctx, entityType: "todo", entity: existing, action: "assign" })
    if (!assignAccess.allowed) {
      throw new NotesTasksDomainError(assignAccess.reason || "Görev atama yetkiniz yok.", 403, "FORBIDDEN")
    }
  }

  const data: Record<string, any> = {}
  if (input.title !== undefined) {
    const trimmed = input.title.trim()
    if (!trimmed || trimmed.length > 240) {
      throw new NotesTasksDomainError("Görev başlığı 1–240 karakter arasında olmalıdır.", 400)
    }
    data.title = trimmed
  }
  if (input.description !== undefined) {
    data.description = input.description
      ? sanitizeNoteHtml(input.description.trim(), "rich_text")
      : null
  }
  if (input.priority !== undefined) {
    if (!isValidTaskPriority(input.priority)) {
      throw new NotesTasksDomainError("Geçersiz öncelik değeri.", 400)
    }
    data.priority = input.priority
  }

  if (input.startDate !== undefined) data.startDate = parseOptionalDate(input.startDate, "startDate")
  if (input.dueDate !== undefined) data.dueDate = parseOptionalDate(input.dueDate, "dueDate")
  if (input.reminderAt !== undefined) {
    data.reminderAt = parseOptionalDate(input.reminderAt, "reminderAt")
    data.reminderSentAt = null
  }
  const finalStart = data.startDate !== undefined ? data.startDate : existing.startDate
  const finalDue = data.dueDate !== undefined ? data.dueDate : existing.dueDate
  if (finalStart && finalDue && new Date(finalStart).getTime() > new Date(finalDue).getTime()) {
    throw new NotesTasksDomainError("Başlangıç tarihi bitiş tarihinden sonra olamaz.", 400)
  }

  if (input.recurrenceRule !== undefined) {
    const nextRule = input.recurrenceRule?.trim() || null
    data.recurrenceRule = nextRule
    if (nextRule && !existing.recurrenceSeriesId) {
      data.recurrenceSeriesId = generateRecurrenceSeriesId()
    }
    const parsedRec = parseRecurrenceRule(nextRule)
    if (parsedRec?.endDate && input.recurrenceEndDate === undefined) {
      data.recurrenceEndDate = parseOptionalDate(parsedRec.endDate, "recurrenceEndDate")
    }
    if (parsedRec?.maxCount !== undefined && input.recurrenceMaxCount === undefined) {
      data.recurrenceMaxCount = parsedRec.maxCount
    }
  }
  if (input.recurrenceEndDate !== undefined) {
    data.recurrenceEndDate = parseOptionalDate(input.recurrenceEndDate, "recurrenceEndDate")
  }
  if (input.recurrenceMaxCount !== undefined) {
    data.recurrenceMaxCount =
      input.recurrenceMaxCount === null ? null : Math.max(1, Math.round(Number(input.recurrenceMaxCount)))
  }
  if (input.dailyUrgentReminder !== undefined) {
    data.dailyUrgentReminder = Boolean(input.dailyUrgentReminder)
  }
  if (input.estimatedMinutes !== undefined) {
    data.estimatedMinutes =
      input.estimatedMinutes === null ? null : Math.max(0, Math.round(Number(input.estimatedMinutes)))
  }
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId
  if (input.sortOrder !== undefined) data.sortOrder = Number(input.sortOrder)
  if (input.visibility !== undefined) data.visibility = input.visibility
  if (input.department !== undefined) data.department = input.department
  if (input.attachments !== undefined) data.attachments = JSON.stringify(input.attachments)
  if (input.isArchived !== undefined) data.isArchived = Boolean(input.isArchived)

  if (input.parentId !== undefined) {
    if (input.parentId === todoId) {
      throw new NotesTasksDomainError("Bir görev kendisinin üst görevi olamaz.", 400)
    }
    data.parentId = input.parentId
  }
  if (input.sourceNoteId !== undefined) data.sourceNoteId = input.sourceNoteId

  if (input.recordType !== undefined || input.recordId !== undefined) {
    if (input.recordType === null || input.recordId === null) {
      data.recordType = null
      data.recordId = null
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
      data.recordType = nextType
      data.recordId = nextId
    }
  }

  if (input.isWaiting !== undefined) {
    data.isWaiting = Boolean(input.isWaiting)
    if (input.isWaiting) {
      data.waitingSince = existing.waitingSince ?? new Date()
      if (input.waitingReason !== undefined) data.waitingReason = input.waitingReason?.trim() || null
    } else {
      data.waitingSince = null
      data.waitingReason = null
    }
  } else if (input.waitingReason !== undefined) {
    data.waitingReason = input.waitingReason?.trim() || null
  }

  const closedKeys = await resolveClosedStatusKeys()
  const prevStatus = existing.status
  let nextStatus = prevStatus

  if (input.status !== undefined || input.statusConfigId !== undefined) {
    const stCfg = await resolveStatusConfigByKeyOrId(input.status, input.statusConfigId)
    nextStatus = stCfg?.key || input.status?.trim() || prevStatus
    data.status = nextStatus
    if (stCfg) data.statusConfigId = stCfg.id

    // Bağımlılık bloklama kuralı (bitişte-başla öncül tamamlanmamışsa başlatma/tamamlama engellenir)
    const isActivatingOrClosing =
      nextStatus !== prevStatus &&
      nextStatus !== "pending" &&
      nextStatus !== "planned" &&
      nextStatus !== "waiting"

    if (isActivatingOrClosing) {
      const predDeps = await prisma.taskDependency.findMany({
        where: { successorTaskId: todoId },
      })
      const blockingTasks: Array<{ id: string; title: string; status: string }> = []
      for (const dep of predDeps) {
        if (dep.dependencyType !== "finish_to_start" && dep.dependencyType !== "finish_to_finish") {
          continue
        }
        const pred = await prisma.todo.findUnique({ where: { id: dep.predecessorTaskId } })
        if (pred && !pred.isDeleted && !closedKeys.has(pred.status)) {
          blockingTasks.push({ id: pred.id, title: pred.title, status: pred.status })
        }
      }
      if (blockingTasks.length > 0) {
        const canOverride = Boolean(input.overrideBlock && (ctx.isSuperAdmin || ctx.isBranchAdmin))
        if (!canOverride) {
          throw new NotesTasksDomainError(
            `Bu görev henüz tamamlanmamış öncül görevlere bağlı (${blockingTasks.map((b) => b.title).join(", ")}); öncül görev bitmeden başlatılamaz.`,
            409,
            "DEPENDENCY_BLOCKED",
            { blockingTasks }
          )
        }
      }
    }

    const wasClosed = closedKeys.has(prevStatus)
    const isClosedNow = closedKeys.has(nextStatus)
    if (!wasClosed && isClosedNow) {
      data.completedAt = new Date()
      data.isWaiting = false
      data.waitingSince = null
    } else if (wasClosed && !isClosedNow) {
      data.completedAt = null
    }
  }

  const updated = await prisma.todo.update({ where: { id: todoId }, data })

  // Çift yönlü Beyaz Tahta senkronizasyonu (ERP Todo → Pano)
  import("@/lib/whiteboard/erpIntegration")
    .then(({ syncErpRecordToBoards }) =>
      syncErpRecordToBoards("todo", todoId, {
        title: updated.title,
        description: updated.description,
        status: updated.status,
        priority: updated.priority,
        assigneeId: updated.assigneeId,
        dueDate: updated.dueDate ? String(updated.dueDate) : null,
      })
    )
    .catch(() => {})

  // Tüm seri düzenleme seçeneği: aynı serideki açık diğer oluşumları da güncelle
  if (input.editScope === "series" && updated.recurrenceSeriesId) {
    const seriesSiblings = await prisma.todo.findMany({
      where: { recurrenceSeriesId: updated.recurrenceSeriesId, isDeleted: false },
    })
    const seriesPatch: Record<string, any> = {}
    if (data.title !== undefined) seriesPatch.title = data.title
    if (data.description !== undefined) seriesPatch.description = data.description
    if (data.priority !== undefined) seriesPatch.priority = data.priority
    if (data.assigneeId !== undefined) seriesPatch.assigneeId = data.assigneeId
    if (data.recurrenceRule !== undefined) seriesPatch.recurrenceRule = data.recurrenceRule
    if (data.recurrenceEndDate !== undefined) seriesPatch.recurrenceEndDate = data.recurrenceEndDate
    if (data.recurrenceMaxCount !== undefined) seriesPatch.recurrenceMaxCount = data.recurrenceMaxCount
    if (data.estimatedMinutes !== undefined) seriesPatch.estimatedMinutes = data.estimatedMinutes
    if (data.dailyUrgentReminder !== undefined) seriesPatch.dailyUrgentReminder = data.dailyUrgentReminder

    if (Object.keys(seriesPatch).length > 0) {
      for (const sib of seriesSiblings) {
        if (sib.id === todoId || closedKeys.has(sib.status)) continue
        await prisma.todo.update({ where: { id: sib.id }, data: seriesPatch })
      }
    }
  }

  if (Array.isArray(input.tagIds)) {
    await syncEntityTags(ctx, "todo", todoId, input.tagIds)
  }

  const statusChanged = nextStatus !== prevStatus
  const justCompleted = statusChanged && closedKeys.has(nextStatus) && !closedKeys.has(prevStatus)
  const assigneeChanged = input.assigneeId !== undefined && input.assigneeId !== existing.assigneeId

  if (assigneeChanged && updated.assigneeId) {
    await publishActivityEvent({
      eventType: "TaskAssigned",
      entityType: "todo",
      entityId: todoId,
      recordType: (updated.recordType as LinkableRecordType) ?? null,
      recordId: updated.recordId ?? null,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: updated.branchId ?? ctx.branchId ?? null,
      title: `Görev atandı: ${updated.title}`,
      summary: `"${updated.title}" görevi yeni sorumluya atandı.`,
      metadata: { previousAssigneeId: existing.assigneeId, assigneeId: updated.assigneeId },
      visibility: updated.visibility || "workspace",
      notifyUserIds: [updated.assigneeId],
      followerNotificationChannel: "none",
      link: `/dashboard/todos?id=${todoId}`,
      moduleType: "todos",
    })
  }

  if (justCompleted) {
    await publishActivityEvent({
      eventType: "TaskCompleted",
      entityType: "todo",
      entityId: todoId,
      recordType: (updated.recordType as LinkableRecordType) ?? null,
      recordId: updated.recordId ?? null,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: updated.branchId ?? ctx.branchId ?? null,
      title: `Görev tamamlandı: ${updated.title}`,
      summary: `"${updated.title}" görevi tamamlandı.`,
      metadata: { previousStatus: prevStatus, status: nextStatus },
      visibility: updated.visibility || "workspace",
      notifyUserIds: [updated.userId].filter((id) => id && id !== ctx.userId),
      followerNotificationChannel: "status",
      link: `/dashboard/todos?id=${todoId}`,
      notificationType: "success",
      moduleType: "todos",
    })

    // Bağımlı görevlerin engelinin kalkıp kalkmadığını kontrol et
    await checkAndEmitDependencyUnblocked(todoId, ctx.userId, ctx.fullName)

    // Tekrarlayan görev tamamlandıysa sonraki oluşumu otomatik üret (idempotent)
    if (updated.recurrenceRule) {
      await spawnNextRecurringTodoIfNeeded(updated, ctx.userId)
    }

    // Faz 4 otomasyon kancası: görev tamamlandı olayı (sonsuz döngü korumalı)
    try {
      const { emitDomainAutomationEvent } = await import("./automationEngine")
      await emitDomainAutomationEvent({
        triggerType: "task_completed",
        eventKey: `todo:${todoId}:completed`,
        entityType: "todo",
        entityId: todoId,
        recordType: (updated.recordType as LinkableRecordType) ?? null,
        recordId: updated.recordId ?? null,
        recordOwnerUserId: updated.assigneeId ?? updated.userId,
        branchId: updated.branchId ?? ctx.branchId ?? null,
        actorUserId: ctx.userId,
        originAutomationRuleId: updated.automationRuleId ?? null,
        payload: {
          taskTitle: updated.title,
          priority: updated.priority,
          department: updated.department || "",
          actorName: ctx.fullName,
          recordCode: updated.recordId || todoId,
          recordTitle: updated.title,
        },
      })
    } catch (hookErr) {
      console.warn("[TaskService] task_completed otomasyon kancası hatası:", hookErr)
    }
  } else if (statusChanged) {
    await publishActivityEvent({
      eventType: "TaskStatusChanged",
      entityType: "todo",
      entityId: todoId,
      recordType: (updated.recordType as LinkableRecordType) ?? null,
      recordId: updated.recordId ?? null,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: updated.branchId ?? ctx.branchId ?? null,
      title: `Görev durumu değişti: ${updated.title}`,
      summary: `Durum "${prevStatus}" → "${nextStatus}" olarak güncellendi.`,
      metadata: { previousStatus: prevStatus, status: nextStatus },
      visibility: updated.visibility || "workspace",
      followerNotificationChannel: "status",
      link: `/dashboard/todos?id=${todoId}`,
      moduleType: "todos",
    })
  } else {
    await publishActivityEvent({
      eventType: "TaskUpdated",
      entityType: "todo",
      entityId: todoId,
      recordType: (updated.recordType as LinkableRecordType) ?? null,
      recordId: updated.recordId ?? null,
      actorUserId: ctx.userId,
      actorName: ctx.fullName,
      branchId: updated.branchId ?? ctx.branchId ?? null,
      title: `Görev güncellendi: ${updated.title}`,
      metadata: { fields: Object.keys(data) },
      visibility: updated.visibility || "workspace",
      followerNotificationChannel: "update",
      link: `/dashboard/todos?id=${todoId}`,
      moduleType: "todos",
    })
  }

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "todos",
    resourceId: todoId,
    details: { fields: Object.keys(data), prevStatus, nextStatus },
  })

  const listed = await listTodos(ctx, { includeDeleted: true, take: 1000 })
  return listed.data.find((t) => t.id === todoId)!
}

export async function reorderTodos(
  ctx: UserAccessContext,
  items: Array<{ id: string; status?: string; statusConfigId?: string | null; sortOrder: number }>
): Promise<{ updatedCount: number }> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new NotesTasksDomainError("Sıralanacak görev listesi boş olamaz.", 400)
  }

  let updatedCount = 0
  for (const item of items) {
    if (!item.id) continue
    await updateTodo(ctx, item.id, {
      status: item.status,
      statusConfigId: item.statusConfigId,
      sortOrder: item.sortOrder,
    })
    updatedCount++
  }
  return { updatedCount }
}

export async function softDeleteTodo(ctx: UserAccessContext, todoId: string): Promise<void> {
  const existing = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!existing) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")

  const access = await canAccess({ ctx, entityType: "todo", entity: existing, action: "delete" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Görevi silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  await prisma.todo.update({
    where: { id: todoId },
    data: { isDeleted: true, deletedAt: new Date() },
  })

  await publishActivityEvent({
    eventType: "TaskDeleted",
    entityType: "todo",
    entityId: todoId,
    recordType: (existing.recordType as LinkableRecordType) ?? null,
    recordId: existing.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Görev silindi: ${existing.title}`,
    visibility: existing.visibility || "workspace",
    followerNotificationChannel: "none",
    moduleType: "todos",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "todos",
    resourceId: todoId,
    details: { mode: "soft_delete", title: existing.title },
  })
}

// ── KONTROL LİSTELERİ (TaskChecklist + ChecklistItem) ────────────────────────

export async function listTaskChecklists(
  ctx: UserAccessContext,
  todoId: string
): Promise<TaskChecklistDTO[]> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const checklists = await prisma.taskChecklist.findMany({
    where: { todoId },
    orderBy: { sortOrder: "asc" },
  })
  if (checklists.length === 0) return []

  const clIds = checklists.map((c: any) => c.id)
  const items = await prisma.checklistItem.findMany({
    where: { checklistId: { in: clIds } },
    orderBy: { sortOrder: "asc" },
  })
  const userMap = await loadUserSummaryMap(items.map((i: any) => i.assigneeId))

  const itemsByCl = new Map<string, ChecklistItemDTO[]>()
  for (const item of items) {
    const list = itemsByCl.get(item.checklistId) ?? []
    list.push({
      id: item.id,
      checklistId: item.checklistId,
      title: item.title,
      isCompleted: Boolean(item.isCompleted),
      assigneeId: item.assigneeId ?? null,
      assignee: item.assigneeId ? (userMap.get(item.assigneeId) ?? null) : null,
      dueDate: toIsoStringOrNull(item.dueDate),
      sortOrder: Number(item.sortOrder ?? 0),
      completedAt: toIsoStringOrNull(item.completedAt),
      completedById: item.completedById ?? null,
      createdAt: toIsoString(item.createdAt),
      updatedAt: toIsoString(item.updatedAt),
    })
    itemsByCl.set(item.checklistId, list)
  }

  return checklists.map((c: any) => {
    const clItems = (itemsByCl.get(c.id) ?? []).sort((a, b) => a.sortOrder - b.sortOrder)
    return {
      id: c.id,
      todoId: c.todoId,
      title: c.title,
      sortOrder: Number(c.sortOrder ?? 0),
      items: clItems,
      completedCount: clItems.filter((i) => i.isCompleted).length,
      totalCount: clItems.length,
      createdAt: toIsoString(c.createdAt),
      updatedAt: toIsoString(c.updatedAt),
    }
  })
}

export async function createTaskChecklist(
  ctx: UserAccessContext,
  todoId: string,
  input: { title: string; items?: Array<{ title: string; assigneeId?: string | null; dueDate?: string | null }> }
): Promise<TaskChecklistDTO> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!todo) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Kontrol listesi ekleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const title = (input.title || "").trim()
  if (!title) throw new NotesTasksDomainError("Kontrol listesi başlığı zorunludur.", 400)

  const existingCount = await prisma.taskChecklist.count({ where: { todoId } })
  const checklist = await prisma.taskChecklist.create({
    data: {
      todoId,
      title,
      sortOrder: existingCount,
      createdById: ctx.userId,
    },
  })

  if (Array.isArray(input.items)) {
    for (let i = 0; i < input.items.length; i++) {
      const it = input.items[i]
      if (!it?.title?.trim()) continue
      await prisma.checklistItem.create({
        data: {
          checklistId: checklist.id,
          title: it.title.trim(),
          assigneeId: it.assigneeId ?? null,
          dueDate: parseOptionalDate(it.dueDate, "dueDate") ?? null,
          sortOrder: i,
          isCompleted: false,
        },
      })
    }
  }

  await publishActivityEvent({
    eventType: "TaskChecklistUpdated",
    entityType: "todo",
    entityId: todoId,
    recordType: (todo.recordType as LinkableRecordType) ?? null,
    recordId: todo.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Kontrol listesi eklendi: ${title}`,
    followerNotificationChannel: "none",
    moduleType: "todos",
  })

  const all = await listTaskChecklists(ctx, todoId)
  return all.find((c) => c.id === checklist.id)!
}

export async function addChecklistItem(
  ctx: UserAccessContext,
  todoId: string,
  checklistId: string,
  input: { title: string; assigneeId?: string | null; dueDate?: string | null }
): Promise<ChecklistItemDTO> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Madde ekleme yetkiniz yok.", 403, "FORBIDDEN")
  }
  const cl = await prisma.taskChecklist.findUnique({ where: { id: checklistId } })
  if (!cl || cl.todoId !== todoId) {
    throw new NotesTasksDomainError("Kontrol listesi bulunamadı.", 404, "NOT_FOUND")
  }

  const title = (input.title || "").trim()
  if (!title) throw new NotesTasksDomainError("Madde başlığı zorunludur.", 400)

  const count = await prisma.checklistItem.count({ where: { checklistId } })
  const item = await prisma.checklistItem.create({
    data: {
      checklistId,
      title,
      assigneeId: input.assigneeId ?? null,
      dueDate: parseOptionalDate(input.dueDate, "dueDate") ?? null,
      sortOrder: count,
      isCompleted: false,
    },
  })

  return {
    id: item.id,
    checklistId: item.checklistId,
    title: item.title,
    isCompleted: false,
    assigneeId: item.assigneeId ?? null,
    dueDate: toIsoStringOrNull(item.dueDate),
    sortOrder: Number(item.sortOrder ?? 0),
    completedAt: null,
    completedById: null,
    createdAt: toIsoString(item.createdAt),
    updatedAt: toIsoString(item.updatedAt),
  }
}

export async function updateChecklistItem(
  ctx: UserAccessContext,
  todoId: string,
  itemId: string,
  input: { title?: string; isCompleted?: boolean; assigneeId?: string | null; dueDate?: string | null; sortOrder?: number }
): Promise<ChecklistItemDTO> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Madde güncelleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const item = await prisma.checklistItem.findUnique({ where: { id: itemId } })
  if (!item) throw new NotesTasksDomainError("Kontrol listesi maddesi bulunamadı.", 404, "NOT_FOUND")
  const cl = await prisma.taskChecklist.findUnique({ where: { id: item.checklistId } })
  if (!cl || cl.todoId !== todoId) {
    throw new NotesTasksDomainError("Madde bu göreve ait değil.", 404, "NOT_FOUND")
  }

  const data: Record<string, any> = {}
  if (input.title !== undefined) {
    const t = input.title.trim()
    if (!t) throw new NotesTasksDomainError("Madde başlığı boş olamaz.", 400)
    data.title = t
  }
  if (input.assigneeId !== undefined) data.assigneeId = input.assigneeId
  if (input.dueDate !== undefined) data.dueDate = parseOptionalDate(input.dueDate, "dueDate")
  if (input.sortOrder !== undefined) data.sortOrder = Number(input.sortOrder)
  if (input.isCompleted !== undefined) {
    data.isCompleted = Boolean(input.isCompleted)
    data.completedAt = input.isCompleted ? new Date() : null
    data.completedById = input.isCompleted ? ctx.userId : null
  }

  const updated = await prisma.checklistItem.update({ where: { id: itemId }, data })
  return {
    id: updated.id,
    checklistId: updated.checklistId,
    title: updated.title,
    isCompleted: Boolean(updated.isCompleted),
    assigneeId: updated.assigneeId ?? null,
    dueDate: toIsoStringOrNull(updated.dueDate),
    sortOrder: Number(updated.sortOrder ?? 0),
    completedAt: toIsoStringOrNull(updated.completedAt),
    completedById: updated.completedById ?? null,
    createdAt: toIsoString(updated.createdAt),
    updatedAt: toIsoString(updated.updatedAt),
  }
}

export async function deleteChecklistOrItem(
  ctx: UserAccessContext,
  todoId: string,
  params: { checklistId?: string; itemId?: string }
): Promise<void> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "update" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  if (params.itemId) {
    const item = await prisma.checklistItem.findUnique({ where: { id: params.itemId } })
    if (!item) throw new NotesTasksDomainError("Madde bulunamadı.", 404, "NOT_FOUND")
    await prisma.checklistItem.delete({ where: { id: params.itemId } })
    return
  }

  if (params.checklistId) {
    const cl = await prisma.taskChecklist.findUnique({ where: { id: params.checklistId } })
    if (!cl || cl.todoId !== todoId) {
      throw new NotesTasksDomainError("Kontrol listesi bulunamadı.", 404, "NOT_FOUND")
    }
    await prisma.checklistItem.deleteMany({ where: { checklistId: params.checklistId } })
    await prisma.taskChecklist.delete({ where: { id: params.checklistId } })
  }
}

// ── BAĞIMLILIKLAR (TaskDependency + Döngü Kontrolü) ──────────────────────────

async function wouldCreateDependencyCycle(
  predecessorTaskId: string,
  successorTaskId: string
): Promise<boolean> {
  if (predecessorTaskId === successorTaskId) return true
  const allDeps = await prisma.taskDependency.findMany()
  const adj = new Map<string, string[]>()
  for (const d of allDeps) {
    const list = adj.get(d.predecessorTaskId) ?? []
    list.push(d.successorTaskId)
    adj.set(d.predecessorTaskId, list)
  }

  // successorTaskId'den başlayarak predecessorTaskId'ye ulaşılabiliyorsa döngü oluşur
  const visited = new Set<string>()
  const stack = [successorTaskId]
  while (stack.length > 0) {
    const cur = stack.pop()!
    if (cur === predecessorTaskId) return true
    if (visited.has(cur)) continue
    visited.add(cur)
    for (const nxt of adj.get(cur) ?? []) {
      if (!visited.has(nxt)) stack.push(nxt)
    }
  }
  return false
}

export async function listTaskDependencies(
  ctx: UserAccessContext,
  todoId: string
): Promise<{ predecessors: TaskDependencyDTO[]; successors: TaskDependencyDTO[] }> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const [predRows, succRows, allTodos, closedKeys] = await Promise.all([
    prisma.taskDependency.findMany({ where: { successorTaskId: todoId } }),
    prisma.taskDependency.findMany({ where: { predecessorTaskId: todoId } }),
    prisma.todo.findMany(),
    resolveClosedStatusKeys(),
  ])
  const todoMap = new Map<string, any>(allTodos.map((t: any) => [t.id, t]))

  const toDto = (d: any): TaskDependencyDTO => {
    const pred = todoMap.get(d.predecessorTaskId)
    const succ = todoMap.get(d.successorTaskId)
    const isBlocking =
      (d.dependencyType === "finish_to_start" || d.dependencyType === "finish_to_finish") &&
      Boolean(pred && !pred.isDeleted && !closedKeys.has(pred.status))
    return {
      id: d.id,
      predecessorTaskId: d.predecessorTaskId,
      successorTaskId: d.successorTaskId,
      dependencyType: (d.dependencyType as TaskDependencyType) || "finish_to_start",
      lagMinutes: Number(d.lagMinutes ?? 0),
      predecessorTitle: pred?.title ?? null,
      predecessorStatus: pred?.status ?? null,
      successorTitle: succ?.title ?? null,
      successorStatus: succ?.status ?? null,
      isBlocking,
      createdAt: toIsoString(d.createdAt),
    }
  }

  return {
    predecessors: predRows.map(toDto),
    successors: succRows.map(toDto),
  }
}

export async function addTaskDependency(
  ctx: UserAccessContext,
  todoId: string,
  input: {
    predecessorTaskId?: string
    successorTaskId?: string
    dependencyType?: TaskDependencyType
    lagMinutes?: number
  }
): Promise<TaskDependencyDTO> {
  const predecessorTaskId = input.predecessorTaskId || todoId
  const successorTaskId = input.successorTaskId || todoId

  if (!predecessorTaskId || !successorTaskId || predecessorTaskId === successorTaskId) {
    throw new NotesTasksDomainError("İki farklı görev arasında bağımlılık tanımlanmalıdır.", 400)
  }

  const [predTask, succTask] = await Promise.all([
    prisma.todo.findUnique({ where: { id: predecessorTaskId } }),
    prisma.todo.findUnique({ where: { id: successorTaskId } }),
  ])
  if (!predTask || !succTask) {
    throw new NotesTasksDomainError("Bağımlılık kurulacak görevlerden biri bulunamadı.", 404, "NOT_FOUND")
  }

  const [predAcc, succAcc] = await Promise.all([
    canAccess({ ctx, entityType: "todo", entity: predTask, action: "read" }),
    canAccess({ ctx, entityType: "todo", entity: succTask, action: "update" }),
  ])
  if (!predAcc.allowed || !succAcc.allowed) {
    throw new NotesTasksDomainError("Bağımlılık eklemek için her iki göreve de yetkiniz olmalıdır.", 403, "FORBIDDEN")
  }

  const dependencyType: TaskDependencyType =
    input.dependencyType && isValidTaskDependencyType(input.dependencyType)
      ? input.dependencyType
      : "finish_to_start"

  const existing = await prisma.taskDependency.findFirst({
    where: { predecessorTaskId, successorTaskId },
  })
  if (existing) {
    throw new NotesTasksDomainError("Bu iki görev arasında zaten bir bağımlılık tanımlı.", 409, "DUPLICATE_DEPENDENCY")
  }

  if (await wouldCreateDependencyCycle(predecessorTaskId, successorTaskId)) {
    throw new NotesTasksDomainError(
      "Döngüsel bağımlılık tespit edildi; bu bağlantı eklenemez.",
      400,
      "CYCLIC_DEPENDENCY"
    )
  }

  const created = await prisma.taskDependency.create({
    data: {
      predecessorTaskId,
      successorTaskId,
      dependencyType,
      lagMinutes: Number.isFinite(input.lagMinutes) ? Math.round(Number(input.lagMinutes)) : 0,
      createdById: ctx.userId,
    },
  })

  // Bitişte-başla bağımlılığında öncül görev henüz tamamlanmadıysa ardıl görevi "Bekliyor" durumuna al
  const closedKeysNow = await resolveClosedStatusKeys()
  if (
    (dependencyType === "finish_to_start" || dependencyType === "finish_to_finish") &&
    !closedKeysNow.has(predTask.status) &&
    !closedKeysNow.has(succTask.status)
  ) {
    await prisma.todo.update({
      where: { id: successorTaskId },
      data: {
        isWaiting: true,
        waitingReason: `Öncül görev tamamlanması bekleniyor: ${predTask.title}`,
        waitingSince: succTask.waitingSince ?? new Date(),
      },
    })
  }

  await publishActivityEvent({
    eventType: "TaskDependencyAdded",
    entityType: "todo",
    entityId: successorTaskId,
    recordType: (succTask.recordType as LinkableRecordType) ?? null,
    recordId: succTask.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    title: `Görev bağımlılığı eklendi: ${predTask.title} → ${succTask.title}`,
    metadata: { predecessorTaskId, successorTaskId, dependencyType },
    visibility: succTask.visibility || "workspace",
    followerNotificationChannel: "none",
    moduleType: "todos",
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "ADD_DEPENDENCY",
    resource: "todos",
    resourceId: successorTaskId,
    details: { predecessorTaskId, successorTaskId, dependencyType },
  })

  const closedKeys = await resolveClosedStatusKeys()
  return {
    id: created.id,
    predecessorTaskId,
    successorTaskId,
    dependencyType,
    lagMinutes: Number(created.lagMinutes ?? 0),
    predecessorTitle: predTask.title,
    predecessorStatus: predTask.status,
    successorTitle: succTask.title,
    successorStatus: succTask.status,
    isBlocking:
      (dependencyType === "finish_to_start" || dependencyType === "finish_to_finish") &&
      !closedKeys.has(predTask.status),
    createdAt: toIsoString(created.createdAt),
  }
}

export async function removeTaskDependency(
  ctx: UserAccessContext,
  todoId: string,
  dependencyId: string
): Promise<void> {
  const dep = await prisma.taskDependency.findUnique({ where: { id: dependencyId } })
  if (!dep || (dep.predecessorTaskId !== todoId && dep.successorTaskId !== todoId)) {
    throw new NotesTasksDomainError("Bağımlılık kaydı bulunamadı.", 404, "NOT_FOUND")
  }

  const targetTask = await prisma.todo.findUnique({ where: { id: dep.successorTaskId } })
  const acc = await canAccess({ ctx, entityType: "todo", entity: targetTask, action: "update" })
  if (!acc.allowed) {
    throw new NotesTasksDomainError("Bağımlılığı kaldırma yetkiniz yok.", 403, "FORBIDDEN")
  }

  await prisma.taskDependency.delete({ where: { id: dependencyId } })

  await createAuditLog({
    userId: ctx.userId,
    action: "REMOVE_DEPENDENCY",
    resource: "todos",
    resourceId: dep.successorTaskId,
    details: { dependencyId },
  })
}

// ── YORUMLAR (TaskComment) ───────────────────────────────────────────────────

export async function listTaskComments(
  ctx: UserAccessContext,
  todoId: string
): Promise<TaskCommentDTO[]> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Erişim reddedildi.", 403, "FORBIDDEN")
  }

  const rows = await prisma.taskComment.findMany({
    where: { todoId, isDeleted: false },
    orderBy: { createdAt: "asc" },
  })
  const userMap = await loadUserSummaryMap(rows.map((r: any) => r.userId))

  return rows.map((c: any) => ({
    id: c.id,
    todoId: c.todoId,
    userId: c.userId,
    parentCommentId: c.parentCommentId ?? null,
    content: c.content,
    contentFormat: c.contentFormat || "rich_text",
    attachments: safeJsonParse<string[]>(c.attachmentsJson, []),
    isEdited: Boolean(c.isEdited),
    isDeleted: Boolean(c.isDeleted),
    author: userMap.get(c.userId) ?? null,
    createdAt: toIsoString(c.createdAt),
    updatedAt: toIsoString(c.updatedAt),
  }))
}

export async function addTaskComment(
  ctx: UserAccessContext,
  todoId: string,
  input: {
    content: string
    contentFormat?: string
    parentCommentId?: string | null
    attachments?: string[]
  }
): Promise<TaskCommentDTO> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!todo) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "comment" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu göreve yorum ekleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const content = (input.content || "").trim()
  if (!content) {
    throw new NotesTasksDomainError("Yorum içeriği boş olamaz.", 400)
  }

  const created = await prisma.taskComment.create({
    data: {
      todoId,
      userId: ctx.userId,
      parentCommentId: input.parentCommentId ?? null,
      content,
      contentFormat: input.contentFormat || "rich_text",
      attachmentsJson: JSON.stringify(Array.isArray(input.attachments) ? input.attachments : []),
      isEdited: false,
      isDeleted: false,
    },
  })

  await syncMentionsAndNotify({
    sourceType: "task_comment",
    sourceId: created.id,
    content,
    authorUserId: ctx.userId,
    authorName: ctx.fullName,
    entityTitle: todo.title,
    recordType: (todo.recordType as LinkableRecordType) ?? null,
    recordId: todo.recordId ?? null,
    branchId: todo.branchId ?? ctx.branchId ?? null,
    link: `/dashboard/todos?id=${todoId}`,
  })

  const notifyIds = [todo.userId, todo.assigneeId].filter((id) => id && id !== ctx.userId) as string[]
  await publishActivityEvent({
    eventType: "TaskCommented",
    entityType: "todo",
    entityId: todoId,
    recordType: (todo.recordType as LinkableRecordType) ?? null,
    recordId: todo.recordId ?? null,
    actorUserId: ctx.userId,
    actorName: ctx.fullName,
    branchId: todo.branchId ?? ctx.branchId ?? null,
    title: `Göreve yorum eklendi: ${todo.title}`,
    summary: content.replace(/<[^>]+>/g, " ").slice(0, 180),
    metadata: { commentId: created.id },
    visibility: todo.visibility || "workspace",
    notifyUserIds: notifyIds,
    followerNotificationChannel: "comment",
    link: `/dashboard/todos?id=${todoId}`,
    moduleType: "todos",
  })

  const userMap = await loadUserSummaryMap([ctx.userId])
  return {
    id: created.id,
    todoId: created.todoId,
    userId: created.userId,
    parentCommentId: created.parentCommentId ?? null,
    content: created.content,
    contentFormat: created.contentFormat || "rich_text",
    attachments: safeJsonParse<string[]>(created.attachmentsJson, []),
    isEdited: false,
    isDeleted: false,
    author: userMap.get(ctx.userId) ?? null,
    createdAt: toIsoString(created.createdAt),
    updatedAt: toIsoString(created.updatedAt),
  }
}

export async function deleteTaskComment(
  ctx: UserAccessContext,
  todoId: string,
  commentId: string
): Promise<void> {
  const comment = await prisma.taskComment.findUnique({ where: { id: commentId } })
  if (!comment || comment.todoId !== todoId) {
    throw new NotesTasksDomainError("Yorum bulunamadı.", 404, "NOT_FOUND")
  }
  if (comment.userId !== ctx.userId && !ctx.isBranchAdmin && !ctx.isSuperAdmin) {
    throw new NotesTasksDomainError("Yalnızca kendi yorumunuzu silebilirsiniz.", 403, "FORBIDDEN")
  }
  await prisma.taskComment.update({ where: { id: commentId }, data: { isDeleted: true } })
}

// ── AYARLANABİLİR KANBAN DURUMLARI (TaskStatusConfig) ────────────────────────

export async function listTaskStatusConfigs(includeInactive = false): Promise<TaskStatusConfigDTO[]> {
  const [configs, todos] = await Promise.all([
    prisma.taskStatusConfig.findMany({ orderBy: { sortOrder: "asc" } }),
    prisma.todo.findMany({ where: { isDeleted: false } }),
  ])

  const counts = new Map<string, number>()
  for (const t of todos) {
    if (t.isArchived) continue
    counts.set(t.status, (counts.get(t.status) ?? 0) + 1)
  }

  return configs
    .filter((c: any) => includeInactive || c.isActive !== false)
    .sort((a: any, b: any) => Number(a.sortOrder ?? 0) - Number(b.sortOrder ?? 0))
    .map((c: any) => normalizeStatusConfigDto(c, counts.get(c.key) ?? 0))
}

export async function createTaskStatusConfig(
  ctx: UserAccessContext,
  input: {
    key?: string
    label: string
    description?: string | null
    colorToken?: string
    category?: TaskStatusCategory
    sortOrder?: number
    wipLimit?: number | null
    isDefault?: boolean
    isClosed?: boolean
  }
): Promise<TaskStatusConfigDTO> {
  const label = (input.label || "").trim()
  if (!label || label.length > 60) {
    throw new NotesTasksDomainError("Durum adı 1–60 karakter arasında olmalıdır.", 400)
  }
  const key = (input.key?.trim() || slugifyTr(label).replace(/-/g, "_")).toLowerCase()
  if (!key) throw new NotesTasksDomainError("Geçerli bir durum anahtarı gereklidir.", 400)

  const dup = await prisma.taskStatusConfig.findFirst({ where: { key } })
  if (dup) {
    throw new NotesTasksDomainError(`"${key}" anahtarlı durum zaten mevcut.`, 409, "DUPLICATE_STATUS")
  }

  const colorToken =
    input.colorToken && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)
      ? input.colorToken
      : "muted"
  const category: TaskStatusCategory =
    input.category && (TASK_STATUS_CATEGORIES as readonly string[]).includes(input.category)
      ? input.category
      : "todo"

  const existingCount = await prisma.taskStatusConfig.count()
  const created = await prisma.taskStatusConfig.create({
    data: {
      key,
      label,
      description: input.description?.trim() || null,
      colorToken,
      category,
      sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : existingCount,
      wipLimit: typeof input.wipLimit === "number" && input.wipLimit > 0 ? Math.round(input.wipLimit) : null,
      isDefault: Boolean(input.isDefault),
      isClosed: Boolean(input.isClosed ?? (category === "done" || category === "cancelled")),
      isSystem: false,
      isActive: true,
      branchId: ctx.branchId ?? null,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "task_status_config",
    resourceId: created.id,
    details: { key: created.key, label: created.label },
  })

  return normalizeStatusConfigDto(created, 0)
}

export async function updateTaskStatusConfig(
  ctx: UserAccessContext,
  id: string,
  input: {
    label?: string
    description?: string | null
    colorToken?: string
    category?: TaskStatusCategory
    sortOrder?: number
    wipLimit?: number | null
    isDefault?: boolean
    isClosed?: boolean
    isActive?: boolean
  }
): Promise<TaskStatusConfigDTO> {
  const existing = await prisma.taskStatusConfig.findUnique({ where: { id } })
  if (!existing) throw new NotesTasksDomainError("Durum sütunu bulunamadı.", 404, "NOT_FOUND")

  const data: Record<string, any> = {}
  if (input.label !== undefined) {
    const trimmed = input.label.trim()
    if (!trimmed || trimmed.length > 60) {
      throw new NotesTasksDomainError("Durum adı 1–60 karakter arasında olmalıdır.", 400)
    }
    data.label = trimmed
  }
  if (input.description !== undefined) {
    data.description = input.description
      ? sanitizeNoteHtml(input.description.trim(), "rich_text")
      : null
  }
  if (input.colorToken !== undefined && (THEME_COLOR_TOKENS as readonly string[]).includes(input.colorToken)) {
    data.colorToken = input.colorToken
  }
  if (input.category !== undefined && (TASK_STATUS_CATEGORIES as readonly string[]).includes(input.category)) {
    data.category = input.category
  }
  if (input.sortOrder !== undefined) data.sortOrder = Number(input.sortOrder)
  if (input.wipLimit !== undefined) {
    data.wipLimit = input.wipLimit === null ? null : Math.max(1, Math.round(Number(input.wipLimit)))
  }
  if (input.isDefault !== undefined) data.isDefault = Boolean(input.isDefault)
  if (input.isClosed !== undefined) data.isClosed = Boolean(input.isClosed)
  if (input.isActive !== undefined) data.isActive = Boolean(input.isActive)

  const updated = await prisma.taskStatusConfig.update({ where: { id }, data })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "task_status_config",
    resourceId: id,
    details: data,
  })

  return normalizeStatusConfigDto(updated)
}

export async function deleteTaskStatusConfig(ctx: UserAccessContext, id: string): Promise<void> {
  const existing = await prisma.taskStatusConfig.findUnique({ where: { id } })
  if (!existing) throw new NotesTasksDomainError("Durum sütunu bulunamadı.", 404, "NOT_FOUND")
  if (existing.isSystem) {
    throw new NotesTasksDomainError("Sistem varsayılan durum sütunları silinemez; pasife alabilirsiniz.", 400, "SYSTEM_STATUS")
  }

  const inUseCount = await prisma.todo.count({ where: { status: existing.key, isDeleted: false } })
  if (inUseCount > 0) {
    throw new NotesTasksDomainError(
      `Bu durumda ${inUseCount} aktif görev bulunuyor. Önce görevleri başka duruma taşıyın.`,
      409,
      "STATUS_IN_USE"
    )
  }

  await prisma.taskStatusConfig.delete({ where: { id } })

  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "task_status_config",
    resourceId: id,
    details: { key: existing.key, label: existing.label },
  })
}

// ── NOTTAN GÖREV OLUŞTURMA (TEKİL / ALT GÖREV / KONTROL LİSTESİ TOPLU) ──────

export async function createTodosFromNote(
  ctx: UserAccessContext,
  input: {
    noteId: string
    mode?: "single" | "checklist_bulk"
    title?: string
    description?: string
    items?: string[]
    priority?: TaskPriority
    assigneeId?: string | null
    dueDate?: string | null
    parentId?: string | null
  }
): Promise<{ created: ExtendedTodoDTO[]; count: number }> {
  const note = await prisma.note.findUnique({ where: { id: input.noteId } })
  if (!note) throw new NotesTasksDomainError("Kaynak not bulunamadı.", 404, "NOT_FOUND")

  const noteAccess = await canAccess({ ctx, entityType: "note", entity: note, action: "read" })
  if (!noteAccess.allowed) {
    throw new NotesTasksDomainError("Kaynak nota erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  // Nottaki mevcut takipçileri görevlere devralmak için oku
  const noteFollowers = await prisma.follow.findMany({
    where: { entityType: "note", entityId: note.id },
  })
  const followerUserIds = Array.from(new Set(noteFollowers.map((f: any) => f.userId)))

  const inheritFollowers = async (todoId: string) => {
    for (const uid of followerUserIds) {
      try {
        const exists = await prisma.follow.findFirst({
          where: { entityType: "todo", entityId: todoId, userId: uid },
        })
        if (!exists) {
          await prisma.follow.create({
            data: {
              entityType: "todo",
              entityId: todoId,
              userId: uid,
              notifyOnUpdate: true,
              notifyOnComment: true,
              notifyOnStatus: true,
            },
          })
        }
      } catch {
        // ignore
      }
    }
  }

  const createdList: ExtendedTodoDTO[] = []

  if (input.mode === "checklist_bulk") {
    const rawItems = Array.isArray(input.items)
      ? input.items.map((s) => String(s || "").trim()).filter(Boolean)
      : []
    if (rawItems.length === 0) {
      throw new NotesTasksDomainError("Göreve dönüştürülecek en az bir kontrol maddesi gereklidir.", 400)
    }

    for (const itemTitle of rawItems.slice(0, 30)) {
      const td = await createTodo(ctx, {
        title: itemTitle.slice(0, 220),
        description: `<p>Kaynak not: ${note.title}</p>`,
        priority: input.priority || "medium",
        assigneeId: input.assigneeId ?? null,
        dueDate: input.dueDate ?? null,
        parentId: input.parentId ?? null,
        sourceNoteId: note.id,
        recordType: (note.recordType as LinkableRecordType) ?? null,
        recordId: note.recordId ?? null,
      })
      await inheritFollowers(td.id)
      createdList.push(td)
    }
    return { created: createdList, count: createdList.length }
  }

  const title = (input.title || "").trim()
  if (!title) {
    throw new NotesTasksDomainError("Görev başlığı zorunludur.", 400)
  }

  const single = await createTodo(ctx, {
    title: title.slice(0, 220),
    description: input.description?.trim() || `<p>Kaynak not: ${note.title}</p>`,
    priority: input.priority || "medium",
    assigneeId: input.assigneeId ?? null,
    dueDate: input.dueDate ?? null,
    parentId: input.parentId ?? null,
    sourceNoteId: note.id,
    recordType: (note.recordType as LinkableRecordType) ?? null,
    recordId: note.recordId ?? null,
  })
  await inheritFollowers(single.id)
  return { created: [single], count: 1 }
}

// ── TOPLU GÖREV İŞLEMLERİ (Liste Görünümü) ───────────────────────────────────

export async function bulkUpdateTodos(
  ctx: UserAccessContext,
  input: {
    ids: string[]
    action: "status" | "priority" | "assign" | "archive" | "delete" | "add_tag"
    value?: string | null
  }
): Promise<{ processed: number; failed: Array<{ id: string; reason: string }> }> {
  if (!Array.isArray(input.ids) || input.ids.length === 0) {
    throw new NotesTasksDomainError("Toplu işlem için en az bir görev seçin.", 400)
  }

  let processed = 0
  const failed: Array<{ id: string; reason: string }> = []

  for (const id of input.ids.slice(0, 100)) {
    try {
      if (input.action === "status" && input.value) {
        await updateTodo(ctx, id, { status: input.value })
      } else if (input.action === "priority" && input.value) {
        await updateTodo(ctx, id, { priority: input.value as TaskPriority })
      } else if (input.action === "assign") {
        await updateTodo(ctx, id, { assigneeId: input.value || null })
      } else if (input.action === "archive") {
        await updateTodo(ctx, id, { isArchived: true })
      } else if (input.action === "delete") {
        await softDeleteTodo(ctx, id)
      } else if (input.action === "add_tag" && input.value) {
        const existingLinks = await prisma.tagLink.findMany({
          where: { entityType: "todo", entityId: id },
        })
        const nextIds = Array.from(new Set([...existingLinks.map((l: any) => l.tagId), input.value]))
        await updateTodo(ctx, id, { tagIds: nextIds })
      } else {
        throw new NotesTasksDomainError("Geçersiz toplu işlem parametresi.", 400)
      }
      processed++
    } catch (err: any) {
      failed.push({ id, reason: err?.message || "İşlem başarısız" })
    }
  }

  return { processed, failed }
}

// ── KULLANICI GÖRÜNÜM TERCİHİ VE KAYITLI FİLTRE GÖRÜNÜMLERİ (TaskSavedView) ──

export async function listTaskSavedViews(ctx: UserAccessContext): Promise<TaskSavedViewDTO[]> {
  const rows = await prisma.taskSavedView.findMany({
    where: { userId: ctx.userId },
    orderBy: { createdAt: "asc" },
  })
  return rows.map((r: any) => ({
    id: r.id,
    userId: r.userId,
    name: r.name,
    viewMode: (r.viewMode as TaskViewMode) || "list",
    filters: safeJsonParse<Record<string, unknown>>(r.filtersJson, {}),
    groupBy: (r.groupBy as TaskGroupBy) || "none",
    sortBy: r.sortBy ?? null,
    sortDir: r.sortDir === "desc" ? "desc" : "asc",
    isDefault: Boolean(r.isDefault),
    isPersonal: r.isPersonal !== false,
    createdAt: toIsoString(r.createdAt),
    updatedAt: toIsoString(r.updatedAt),
  }))
}

export async function upsertTaskSavedView(
  ctx: UserAccessContext,
  input: {
    id?: string
    name: string
    viewMode?: TaskViewMode
    filters?: Record<string, unknown>
    groupBy?: TaskGroupBy
    sortBy?: string | null
    sortDir?: "asc" | "desc"
    isDefault?: boolean
  }
): Promise<TaskSavedViewDTO> {
  const name = (input.name || "").trim()
  if (!name || name.length > 80) {
    throw new NotesTasksDomainError("Görünüm adı 1–80 karakter arasında olmalıdır.", 400)
  }
  const viewMode: TaskViewMode =
    input.viewMode === "kanban" || input.viewMode === "calendar" || input.viewMode === "gantt"
      ? input.viewMode
      : "list"

  if (input.isDefault) {
    await prisma.taskSavedView.updateMany({
      where: { userId: ctx.userId, isDefault: true },
      data: { isDefault: false },
    })
  }

  let saved: any
  if (input.id) {
    const existing = await prisma.taskSavedView.findUnique({ where: { id: input.id } })
    if (existing && existing.userId === ctx.userId) {
      saved = await prisma.taskSavedView.update({
        where: { id: input.id },
        data: {
          name,
          viewMode,
          filtersJson: JSON.stringify(input.filters ?? {}),
          groupBy: input.groupBy ?? "none",
          sortBy: input.sortBy ?? null,
          sortDir: input.sortDir === "desc" ? "desc" : "asc",
          isDefault: Boolean(input.isDefault),
        },
      })
    }
  }

  if (!saved) {
    // Varsayılan görünüm tercihi (`__default_pref__`) tekilleştirilir
    const existingDefaultPref =
      input.isDefault && name === "Varsayılan Görünüm"
        ? await prisma.taskSavedView.findFirst({
            where: { userId: ctx.userId, name: "Varsayılan Görünüm" },
          })
        : null

    if (existingDefaultPref) {
      saved = await prisma.taskSavedView.update({
        where: { id: existingDefaultPref.id },
        data: {
          viewMode,
          filtersJson: JSON.stringify(input.filters ?? {}),
          groupBy: input.groupBy ?? "none",
          sortBy: input.sortBy ?? null,
          sortDir: input.sortDir === "desc" ? "desc" : "asc",
          isDefault: true,
        },
      })
    } else {
      saved = await prisma.taskSavedView.create({
        data: {
          userId: ctx.userId,
          name,
          viewMode,
          filtersJson: JSON.stringify(input.filters ?? {}),
          groupBy: input.groupBy ?? "none",
          sortBy: input.sortBy ?? null,
          sortDir: input.sortDir === "desc" ? "desc" : "asc",
          isDefault: Boolean(input.isDefault),
          isPersonal: true,
        },
      })
    }
  }

  return {
    id: saved.id,
    userId: saved.userId,
    name: saved.name,
    viewMode: (saved.viewMode as TaskViewMode) || "list",
    filters: safeJsonParse<Record<string, unknown>>(saved.filtersJson, {}),
    groupBy: (saved.groupBy as TaskGroupBy) || "none",
    sortBy: saved.sortBy ?? null,
    sortDir: saved.sortDir === "desc" ? "desc" : "asc",
    isDefault: Boolean(saved.isDefault),
    isPersonal: true,
    createdAt: toIsoString(saved.createdAt),
    updatedAt: toIsoString(saved.updatedAt),
  }
}

export async function deleteTaskSavedView(ctx: UserAccessContext, id: string): Promise<void> {
  const existing = await prisma.taskSavedView.findUnique({ where: { id } })
  if (!existing || existing.userId !== ctx.userId) {
    throw new NotesTasksDomainError("Kayıtlı görünüm bulunamadı.", 404, "NOT_FOUND")
  }
  await prisma.taskSavedView.delete({ where: { id } })
}
