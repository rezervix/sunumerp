/**
 * Notlar ve Yapılacaklar — Saf (İstemci-Güvenli) Tip Tanımları
 *
 * Bu dosya hiçbir sunucu modülünü (fs, db, audit, prisma) import etmez.
 * Hem sunucu servisleri hem "use client" bileşenleri tarafından güvenle kullanılabilir.
 */

export type NoteVisibility =
  | "private"
  | "shared"
  | "role"
  | "department"
  | "branch"
  | "workspace"

export type NoteContentFormat = "plain" | "markdown" | "rich_text" | "html"

export type NoteShareTargetType = "user" | "role" | "department"

export type NoteSharePermission = "view" | "comment" | "edit" | "manage"

export type TaskPriority = "low" | "medium" | "high" | "urgent"

export type TaskStatusCategory =
  | "todo"
  | "in_progress"
  | "waiting"
  | "done"
  | "cancelled"

export type TaskVisibility = "private" | "shared" | "department" | "workspace"

export type TaskDependencyType =
  | "finish_to_start"
  | "start_to_start"
  | "finish_to_finish"
  | "start_to_finish"

export type TagEntityType = "note" | "todo"

export type FollowEntityType = "note" | "todo" | "record"

export type MentionSourceType = "note" | "task_comment" | "todo"

export type ActivityEntityType = "note" | "todo" | "folder" | "template"

export type ActivityEventType =
  | "NoteCreated"
  | "NoteUpdated"
  | "NoteDeleted"
  | "NoteRestored"
  | "NoteArchived"
  | "NoteShared"
  | "NoteMentioned"
  | "NoteVersionRestored"
  | "NoteAttachmentAdded"
  | "TaskCreated"
  | "TaskUpdated"
  | "TaskAssigned"
  | "TaskStatusChanged"
  | "TaskCompleted"
  | "TaskOverdue"
  | "TaskDeleted"
  | "TaskCommented"
  | "TaskMentioned"
  | "TaskChecklistUpdated"
  | "TaskDependencyAdded"
  | "DependencyUnblocked"
  | "TaskReminderSent"
  | "TaskRecurrenceSpawned"
  | "RecordOpened"
  | "EntityFollowed"

export type ThemeColorToken =
  | "primary"
  | "secondary"
  | "accent"
  | "muted"
  | "destructive"
  | "info"
  | "success"
  | "warning"

/**
 * Sistemde gerçekten var olan ve Not/Görev bağlanabilen kayıt türleri.
 */
export type LinkableRecordType =
  | "customer"
  | "lead"
  | "order"
  | "project"
  | "finance"
  | "product"
  | "inventory_item"
  | "supplier"
  | "purchase_order"
  | "rma"
  | "vehicle"
  | "shipment"
  | "work_order"
  | "rent_reservation"
  | "hotel_reservation"
  | "tour_booking"
  | "partner_company"
  | "support_ticket"
  | "user"

export interface LinkableRecordMeta {
  type: LinkableRecordType
  label: string
  pluralLabel: string
  permissionResource: string
  category: "crm" | "finans" | "lojistik" | "uretim" | "turizm" | "genel"
  baseUrl: string
}

export interface ResolvedRecordSummary {
  recordType: LinkableRecordType
  recordId: string
  typeLabel: string
  title: string
  subtitle?: string | null
  code?: string | null
  status?: string | null
  url: string
  branchId?: string | null
  exists: boolean
}

export interface RecordPickerItem {
  recordType: LinkableRecordType
  recordId: string
  typeLabel: string
  title: string
  subtitle?: string | null
  code?: string | null
  status?: string | null
  url: string
}

export interface NoteTemplateVariable {
  key: string
  label: string
  required?: boolean
  defaultValue?: string
  placeholder?: string
  source?: "manual" | "date" | "user" | "record_code" | "customer_name" | "department"
}

export interface RenderedTemplateResult {
  title: string
  content: string
  contentFormat: NoteContentFormat
  missingVariables: string[]
}

export interface UserSummaryDTO {
  id: string
  fullName: string
  username?: string | null
  avatarUrl?: string | null
  department?: string | null
  position?: string | null
}

export interface TagDTO {
  id: string
  name: string
  slug: string
  colorToken: string
  category: string | null
  description: string | null
  branchId: string | null
  isActive: boolean
  usageCount?: number
  createdAt: string
  updatedAt: string
}

export interface NoteFolderDTO {
  id: string
  name: string
  slug: string | null
  description: string | null
  icon: string | null
  colorToken: string
  parentId: string | null
  branchId: string | null
  visibility: string
  department: string | null
  sortOrder: number
  isWiki: boolean
  createdById: string
  isDeleted: boolean
  noteCount?: number
  children?: NoteFolderDTO[]
  createdAt: string
  updatedAt: string
}

export interface NoteTemplateDTO {
  id: string
  code: string
  name: string
  description: string | null
  category: string
  titleTemplate: string
  contentTemplate: string
  contentFormat: NoteContentFormat
  variables: NoteTemplateVariable[]
  defaultFolderId: string | null
  defaultVisibility: NoteVisibility
  defaultTags: string[]
  isSystem: boolean
  isActive: boolean
  usageCount: number
  createdById: string
  createdAt: string
  updatedAt: string
}

export interface NoteVersionDTO {
  id: string
  noteId: string
  version: number
  title: string
  content: string
  contentFormat: string
  changeSummary: string | null
  createdById: string
  createdBy?: UserSummaryDTO | null
  createdAt: string
}

export interface NoteAttachmentDTO {
  id: string
  noteId: string
  fileName: string
  fileUrl: string
  fileId: string | null
  mimeType: string | null
  fileSize: number | null
  uploadedById: string
  uploadedBy?: UserSummaryDTO | null
  createdAt: string
}

export interface NoteShareDTO {
  id: string
  noteId: string
  targetType: NoteShareTargetType
  targetId: string
  targetLabel?: string | null
  permission: NoteSharePermission
  sharedById: string
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}

export type SearchMatchField = "title" | "content" | "tag" | "folder" | "attachment"

export interface NotePresenceUser {
  userId: string
  fullName: string
  avatarUrl: string | null
  isEditing: boolean
  lastSeenAt: string
}

export interface NoteVersionConflictPayload {
  serverNote: {
    id: string
    version: number
    title: string
    content: string
    contentFormat: NoteContentFormat
    updatedAt: string
    lastEditedBy: string | null
    lastEditedByName: string | null
  }
}

export interface NoteTrashConfigDTO {
  trashRetentionDays: number
  branchId: string | null
  updatedAt: string | null
}

export interface MentionCandidateDTO {
  kind: "user" | "team" | "role"
  id: string
  handle: string
  label: string
  subtitle: string | null
  memberCount?: number
}

export type TaskViewMode = "list" | "kanban" | "calendar"

export type TaskGroupBy = "none" | "status" | "assignee" | "priority" | "record"

export interface TaskSavedViewDTO {
  id: string
  userId: string
  name: string
  viewMode: TaskViewMode
  filters: Record<string, unknown>
  groupBy: TaskGroupBy
  sortBy: string | null
  sortDir: "asc" | "desc"
  isDefault: boolean
  isPersonal: boolean
  createdAt: string
  updatedAt: string
}

export interface SpawnedTodoBadgeDTO {
  id: string
  title: string
  status: string
  priority: TaskPriority
  dueDate: string | null
  isClosed: boolean
}

export interface ExtendedNoteDTO {
  id: string
  userId: string
  title: string
  content: string
  isDeleted: boolean
  branchId: string | null
  recordType: LinkableRecordType | null
  recordId: string | null
  folderId: string | null
  visibility: NoteVisibility
  visibilityRole: string | null
  visibilityDept: string | null
  isConfidential: boolean
  contentFormat: NoteContentFormat
  isPinned: boolean
  templateId: string | null
  isTemplate: boolean
  version: number
  isArchived: boolean
  archivedAt: string | null
  deletedAt: string | null
  deletedBy: string | null
  lastEditedBy: string | null
  createdAt: string
  updatedAt: string
  author?: UserSummaryDTO | null
  folder?: Pick<NoteFolderDTO, "id" | "name" | "colorToken" | "icon"> | null
  linkedRecord?: ResolvedRecordSummary | null
  tags?: TagDTO[]
  shares?: NoteShareDTO[]
  attachments?: NoteAttachmentDTO[]
  versionCount?: number
  followerCount?: number
  isFollowing?: boolean
  canEdit?: boolean
  canDelete?: boolean
  canShare?: boolean
  matchSnippet?: string | null
  matchedIn?: SearchMatchField[]
  daysUntilPurge?: number | null
  spawnedTodos?: SpawnedTodoBadgeDTO[]
}

export interface TaskStatusConfigDTO {
  id: string
  key: string
  label: string
  description: string | null
  colorToken: string
  category: TaskStatusCategory
  sortOrder: number
  wipLimit: number | null
  isDefault: boolean
  isClosed: boolean
  isSystem: boolean
  isActive: boolean
  branchId: string | null
  taskCount?: number
  createdAt: string
  updatedAt: string
}

export interface ChecklistItemDTO {
  id: string
  checklistId: string
  title: string
  isCompleted: boolean
  assigneeId: string | null
  assignee?: UserSummaryDTO | null
  dueDate: string | null
  sortOrder: number
  completedAt: string | null
  completedById: string | null
  createdAt: string
  updatedAt: string
}

export interface TaskChecklistDTO {
  id: string
  todoId: string
  title: string
  sortOrder: number
  items: ChecklistItemDTO[]
  completedCount: number
  totalCount: number
  createdAt: string
  updatedAt: string
}

export interface TaskDependencyDTO {
  id: string
  predecessorTaskId: string
  successorTaskId: string
  dependencyType: TaskDependencyType
  lagMinutes: number
  predecessorTitle?: string | null
  predecessorStatus?: string | null
  successorTitle?: string | null
  successorStatus?: string | null
  isBlocking?: boolean
  createdAt: string
}

export interface TaskCommentDTO {
  id: string
  todoId: string
  userId: string
  parentCommentId: string | null
  content: string
  contentFormat: string
  attachments: string[]
  isEdited: boolean
  isDeleted: boolean
  author?: UserSummaryDTO | null
  createdAt: string
  updatedAt: string
}

export interface ExtendedTodoDTO {
  id: string
  userId: string
  title: string
  description: string | null
  priority: TaskPriority
  status: string
  dueDate: string | null
  attachments: string[]
  startDate: string | null
  branchId: string | null
  assigneeId: string | null
  recordType: LinkableRecordType | null
  recordId: string | null
  parentId: string | null
  statusConfigId: string | null
  sortOrder: number
  reminderAt: string | null
  reminderSentAt: string | null
  recurrenceRule: string | null
  recurrenceSeriesId?: string | null
  recurrenceEndDate?: string | null
  recurrenceMaxCount?: number | null
  recurrenceIndex?: number
  recurrenceSpawnedNextId?: string | null
  dailyUrgentReminder?: boolean
  lastUrgentRemindedAt?: string | null
  estimatedMinutes: number | null
  sourceNoteId: string | null
  isWaiting: boolean
  waitingReason: string | null
  waitingSince: string | null
  visibility: TaskVisibility
  department: string | null
  completedAt: string | null
  isArchived: boolean
  isDeleted: boolean
  deletedAt: string | null
  createdAt: string
  updatedAt: string
  creator?: UserSummaryDTO | null
  assignee?: UserSummaryDTO | null
  statusConfig?: Pick<TaskStatusConfigDTO, "id" | "key" | "label" | "colorToken" | "category" | "isClosed"> | null
  linkedRecord?: ResolvedRecordSummary | null
  sourceNote?: { id: string; title: string } | null
  tags?: TagDTO[]
  subtaskCount?: number
  completedSubtaskCount?: number
  subtaskProgressPct?: number
  checklistProgress?: { completed: number; total: number }
  commentCount?: number
  isBlocked?: boolean
  blockingTaskTitles?: string[]
  isOverdue?: boolean
  followerCount?: number
  isFollowing?: boolean
  canEdit?: boolean
  canDelete?: boolean
  canAssign?: boolean
}

export interface FollowDTO {
  id: string
  entityType: FollowEntityType
  entityId: string
  userId: string
  user?: UserSummaryDTO | null
  notifyOnUpdate: boolean
  notifyOnComment: boolean
  notifyOnStatus: boolean
  createdAt: string
}

export interface MentionDTO {
  id: string
  sourceType: MentionSourceType
  sourceId: string
  mentionedUserId: string
  authorUserId: string
  author?: UserSummaryDTO | null
  excerpt: string | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

export interface ActivityEventDTO {
  id: string
  eventType: ActivityEventType | string
  entityType: ActivityEntityType | string
  entityId: string
  recordType: LinkableRecordType | string | null
  recordId: string | null
  actorUserId: string
  actorName: string | null
  branchId: string | null
  title: string
  summary: string | null
  metadata: Record<string, unknown> | null
  visibility: string
  isConfidential: boolean
  createdAt: string
}

export type AccessAction = "read" | "update" | "delete" | "share" | "comment" | "assign"

export interface AccessCheckResult {
  allowed: boolean
  reason?: string
}

export interface NoteFilterParams {
  query?: string
  folderId?: string | null
  recordType?: LinkableRecordType
  recordId?: string
  tagId?: string
  tagSlug?: string
  visibility?: NoteVisibility
  isPinned?: boolean
  isConfidential?: boolean
  isArchived?: boolean
  includeDeleted?: boolean
  onlyDeleted?: boolean
  onlyFollowing?: boolean
  onlySharedWithMe?: boolean
  authorId?: string
  dateFrom?: string
  dateTo?: string
  take?: number
  skip?: number
}

export interface TodoFilterParams {
  query?: string
  status?: string
  priority?: TaskPriority
  assigneeId?: string
  creatorId?: string
  recordType?: LinkableRecordType
  recordId?: string
  parentId?: string | null
  sourceNoteId?: string
  tagId?: string
  tagSlug?: string
  isWaiting?: boolean
  isOverdue?: boolean
  isArchived?: boolean
  includeDeleted?: boolean
  onlyFollowing?: boolean
  dueBefore?: string
  dueAfter?: string
  take?: number
  skip?: number
}

export interface ActivityFilterParams {
  recordType?: LinkableRecordType
  recordId?: string
  entityType?: ActivityEntityType
  entityId?: string
  eventType?: ActivityEventType
  actorUserId?: string
  take?: number
  skip?: number
}
