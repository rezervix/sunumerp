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

export type ActivityEntityType = "note" | "todo" | "folder" | "template" | "record"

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
  | "MeetingCompleted"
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

export type TaskViewMode = "list" | "kanban" | "calendar" | "gantt"

export type TaskWorkspaceTab = "overview" | "tasks" | "automations" | "timesheet" | "reports"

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
  actualMinutes?: number
  automationRuleId?: string | null
  automationRunId?: string | null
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

// ── FAZ 4: OTOMASYON MOTORU, ZAMAN TAKİBİ, GANTT & PERFORMANS RAPORLARI ─────

export type AutomationTriggerType =
  | "rent_handover_damage"
  | "finance_overdue"
  | "hotel_checkout_incomplete"
  | "rma_approved"
  | "po_overdue"
  | "po_created"
  | "vehicle_document_expiring"
  | "fleet_maintenance_opened"
  | "cron_schedule"
  | "task_completed"
  | "task_overdue"

export type AutomationConditionOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "exists"

export interface AutomationCondition {
  field: string
  operator: AutomationConditionOperator
  value?: string | number | boolean | null
}

export type AutomationActionType =
  | "create_task"
  | "add_note"
  | "send_notification"
  | "change_status"
  | "add_tag"

export type AutomationAssigneeMode = "user" | "role" | "record_owner"

export interface AutomationAction {
  type: AutomationActionType
  /** create_task / add_note / send_notification */
  titleTemplate?: string
  descriptionTemplate?: string
  priority?: TaskPriority
  assigneeMode?: AutomationAssigneeMode
  assigneeUserId?: string | null
  assigneeRole?: string | null
  dueInDays?: number
  estimatedMinutes?: number | null
  /** change_status */
  targetStatus?: string
  /** add_tag */
  tagId?: string | null
  tagSlug?: string | null
  /** send_notification */
  notifyRole?: string | null
  notifyUserIds?: string[]
}

export interface AutomationTriggerConfig {
  daysBeforeExpiry?: number
  minDelayDays?: number
  cronIntervalHours?: number
  onlyHighPriority?: boolean
}

export interface TaskAutomationRuleDTO {
  id: string
  branchId: string | null
  code: string | null
  name: string
  description: string | null
  isActive: boolean
  isTemplate: boolean
  triggerType: AutomationTriggerType
  triggerConfig: AutomationTriggerConfig
  conditions: AutomationCondition[]
  actions: AutomationAction[]
  runCount: number
  lastRunAt: string | null
  createdById: string | null
  createdAt: string
  updatedAt: string
}

export type AutomationRunStatus =
  | "success"
  | "skipped_duplicate"
  | "skipped_condition"
  | "skipped_loop"
  | "dry_run"
  | "error"

export interface TaskAutomationRunLogDTO {
  id: string
  ruleId: string
  ruleName: string | null
  triggerType: string
  idempotencyKey: string
  eventEntityType: string | null
  eventEntityId: string | null
  recordType: string | null
  recordId: string | null
  status: AutomationRunStatus | string
  isDryRun: boolean
  createdTodoId: string | null
  createdNoteId: string | null
  resultSummary: string | null
  errorMessage: string | null
  actorUserId: string | null
  executedAt: string
}

export interface AutomationDryRunResultDTO {
  matched: boolean
  conditionResults: Array<{
    field: string
    operator: string
    expected: unknown
    actual: unknown
    passed: boolean
  }>
  plannedActions: Array<{
    type: AutomationActionType
    summary: string
    renderedTitle?: string
    renderedDescription?: string
    resolvedAssigneeId?: string | null
    resolvedAssigneeName?: string | null
    computedDueDate?: string | null
  }>
  samplePayload: Record<string, unknown>
}

export type TimeEntryType = "timer" | "manual"
export type TimeEntryStatus = "running" | "paused" | "stopped"

export interface TaskTimeEntryDTO {
  id: string
  todoId: string
  todoTitle?: string | null
  userId: string
  user?: UserSummaryDTO | null
  branchId: string | null
  entryType: TimeEntryType
  status: TimeEntryStatus
  startedAt: string
  pausedAt: string | null
  endedAt: string | null
  accumulatedSeconds: number
  durationMinutes: number
  liveSeconds: number
  note: string | null
  isBillable: boolean
  canEdit: boolean
  canDelete: boolean
  createdAt: string
  updatedAt: string
}

export interface TimesheetDayRowDTO {
  date: string
  dayLabel: string
  totalMinutes: number
  billableMinutes: number
  entries: TaskTimeEntryDTO[]
}

export interface TimesheetSummaryDTO {
  userId: string
  userName: string
  period: "daily" | "weekly"
  dateFrom: string
  dateTo: string
  totalMinutes: number
  billableMinutes: number
  entryCount: number
  days: TimesheetDayRowDTO[]
  byTask: Array<{
    todoId: string
    todoTitle: string
    estimatedMinutes: number | null
    loggedMinutes: number
    varianceMinutes: number | null
  }>
}

export interface TaskAnalyticsConfigDTO {
  id: string
  branchId: string | null
  minCompletionRatePct: number
  minOnTimeRatePct: number
  maxOverdueTasksCount: number
  defaultWeeklyCapacityHours: number
  overloadThresholdPct: number
  userCapacities: Record<string, number>
  alertManagerUserIds: string[]
  lastAlertSentAt: string | null
  updatedAt: string
}

export interface WorkloadUserRowDTO {
  userId: string
  fullName: string
  department: string
  roleName: string
  openTaskCount: number
  overdueTaskCount: number
  completedTaskCount: number
  estimatedOpenHours: number
  loggedHoursInPeriod: number
  weeklyCapacityHours: number
  utilizationPct: number
  loadStatus: "overloaded" | "balanced" | "idle"
}

export interface WorkloadDepartmentRowDTO {
  department: string
  memberCount: number
  openTaskCount: number
  overdueTaskCount: number
  completedTaskCount: number
  estimatedOpenHours: number
  loggedHoursInPeriod: number
  totalWeeklyCapacityHours: number
  utilizationPct: number
}

export interface KpiBreachDTO {
  metric: "completion_rate" | "on_time_rate" | "overdue_count"
  label: string
  currentValue: number
  thresholdValue: number
  unit: "%" | "adet"
  message: string
}

export interface TaskPerformanceReportDTO {
  generatedAt: string
  dateFrom: string
  dateTo: string
  filters: {
    userId: string | null
    department: string | null
  }
  config: TaskAnalyticsConfigDTO
  kpis: {
    totalTasks: number
    completedTasks: number
    openTasks: number
    overdueTasks: number
    completionRatePct: number
    onTimeCompletedTasks: number
    onTimeRatePct: number
    avgCompletionHours: number
    automatedTasksCount: number
    automatedTasksRatePct: number
    totalLoggedHours: number
    totalEstimatedHours: number
  }
  usageStats: {
    totalNotes: number
    notesWithRecord: number
    notesConvertedToTask: number
    tasksLinkedToRecord: number
    totalComments: number
    totalChecklistItems: number
    completedChecklistItems: number
    activeAutomationRules: number
    automationRunsInPeriod: number
  }
  kpiBreaches: KpiBreachDTO[]
  workloadByUser: WorkloadUserRowDTO[]
  workloadByDepartment: WorkloadDepartmentRowDTO[]
  monthlyTrend: Array<{
    month: string
    label: string
    created: number
    completed: number
    loggedHours: number
  }>
}

export interface UnifiedSearchResultDTO {
  query: string
  notes: Array<{
    id: string
    title: string
    snippet: string | null
    folderName: string | null
    isConfidential: boolean
    linkedRecord: ExtendedNoteDTO["linkedRecord"]
    updatedAt: string
    href: string
  }>
  todos: Array<{
    id: string
    title: string
    status: string
    statusLabel: string
    priority: ExtendedTodoDTO["priority"]
    dueDate: string | null
    isOverdue: boolean
    assigneeName: string | null
    linkedRecord: ExtendedTodoDTO["linkedRecord"]
    href: string
  }>
  total: number
}

export interface NotesTasksOverviewHubDTO {
  referenceDate: string
  counts: {
    assignedToMe: number
    overdue: number
    dueToday: number
    upcoming7Days: number
    unreadMentions: number
    recentNotesCount: number
  }
  assignedToMe: ExtendedTodoDTO[]
  overdueTasks: ExtendedTodoDTO[]
  todayTasks: ExtendedTodoDTO[]
  upcomingTasks: ExtendedTodoDTO[]
  recentNotes: ExtendedNoteDTO[]
  mentions: MentionDTO[]
  recentActivities: ActivityEventDTO[]
  isManager: boolean
  teamWorkload: WorkloadUserRowDTO[]
}

// ── FAZ 6: YAPAY ZEKA YARDIMCILARI (ÖNERİ TABANLI, KVKK MASKELİ) ────────────

export type AiAssistPurpose =
  | "note_summarize"
  | "note_extract_actions"
  | "nl_create_task"
  | "task_suggest"
  | "record_context_summary"
  | "nl_query"
  | "meeting_note_assist"

export interface AiRuntimeStatusDTO {
  showAiButtons: boolean
  mode: "live" | "demo_sample" | "disabled"
  isDemoEnv: boolean
  hasLiveApiKey: boolean
  isEnabledByAdmin: boolean
  isDisabledForUser: boolean
  speechToTextAvailable: boolean
  providerName: string
  modelName: string
  hasAcceptedConsent: boolean
  consentVersion: string
  consentTextTemplate: string
  dailyQuotaPerUser: number
  usedToday: number
  quotaRemainingToday: number
  supportedQueryTools: Array<{ name: string; label: string; description: string }>
}

export interface AiSuggestedActionTask {
  title: string
  description?: string | null
  assigneeId: string | null
  assigneeName: string | null
  dueDate: string | null
  priority: TaskPriority
}

export interface AiNoteSummaryOutput {
  summary: string
  keyPoints: string[]
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiExtractActionsOutput {
  items: AiSuggestedActionTask[]
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiNaturalTaskOutput {
  title: string
  description: string | null
  assigneeId: string | null
  assigneeName: string | null
  assigneeAmbiguous: boolean
  candidateAssignees: Array<{ id: string; fullName: string; department: string | null }>
  dueDate: string | null
  priority: TaskPriority
  tagIds: string[]
  tagNames: string[]
  recordType: LinkableRecordType | null
  recordId: string | null
  recordLabel: string | null
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiTaskSuggestionOutput {
  priority: TaskPriority
  estimatedMinutes: number
  recommendedAssigneeId: string | null
  recommendedAssigneeName: string | null
  assigneeReason: string
  suggestedTagIds: string[]
  suggestedTagNames: string[]
  reasoning: string
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiRecordContextSummaryOutput {
  summary: string
  recurringTopics: string[]
  openRisks: string[]
  similarRecords: Array<{ recordType: string; recordId: string; label: string; reason: string }>
  notesAnalyzedCount: number
  tasksAnalyzedCount: number
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiNaturalQueryOutput {
  question: string
  toolUsed: string
  toolLabel: string
  answer: string
  items: Array<{
    kind: "note" | "todo" | "record"
    id: string
    title: string
    subtitle: string | null
    href: string
  }>
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiMeetingAssistOutput {
  summary: string
  decisions: string[]
  actionItems: AiSuggestedActionTask[]
  isDemoSample: boolean
  maskedPiiCount: number
}

export interface AiAdminConfigDTO {
  id: string
  branchId: string | null
  isEnabled: boolean
  providerName: string
  modelName: string
  dailyQuotaPerUser: number
  rateLimitPerMinute: number
  consentTextTemplate: string
  consentVersion: string
  speechProviderName: string
  userDisabledIds: string[]
  hasLiveApiKey: boolean
  isDemoEnv: boolean
  speechToTextAvailable: boolean
  updatedAt: string
}

export interface AiUsageLogDTO {
  id: string
  userId: string
  userName?: string | null
  purpose: string
  providerName: string
  entityType: string | null
  entityId: string | null
  recordType: string | null
  recordId: string | null
  inputLength: number
  outputLength: number
  maskedPiiCount: number
  includedConfidential: boolean
  isDemoFallback: boolean
  success: boolean
  errorCode: string | null
  summaryNote: string | null
  createdAt: string
}
