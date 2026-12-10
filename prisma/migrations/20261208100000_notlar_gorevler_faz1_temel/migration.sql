-- Sunum ERP — Notlar ve Yapılacaklar Faz 1: Ortak Temel (Additive Migration)
-- ÖNEMLİ: Mevcut tablolarda kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.
-- Yalnızca Note ve Todo tablolarına eklemeli kolonlar ve 15 yeni yardımcı tablo eklenir.

-- 1. Yeni Destek Tabloları (Note/Todo FK bağımlılık sırasına göre önce ana referans tabloları)

CREATE TABLE IF NOT EXISTS "NoteFolder" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT,
  "description" TEXT,
  "icon" TEXT,
  "colorToken" TEXT NOT NULL DEFAULT 'primary',
  "parentId" TEXT REFERENCES "NoteFolder"("id") ON DELETE SET NULL,
  "branchId" TEXT,
  "visibility" TEXT NOT NULL DEFAULT 'workspace',
  "department" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "isWiki" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT NOT NULL,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "NoteFolder_parentId_sortOrder_idx" ON "NoteFolder"("parentId", "sortOrder");
CREATE INDEX IF NOT EXISTS "NoteFolder_branchId_idx" ON "NoteFolder"("branchId");

CREATE TABLE IF NOT EXISTS "NoteTemplate" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "category" TEXT NOT NULL DEFAULT 'genel',
  "titleTemplate" TEXT NOT NULL,
  "contentTemplate" TEXT NOT NULL,
  "contentFormat" TEXT NOT NULL DEFAULT 'rich_text',
  "variablesJson" TEXT NOT NULL DEFAULT '[]',
  "defaultFolderId" TEXT REFERENCES "NoteFolder"("id") ON DELETE SET NULL,
  "defaultVisibility" TEXT NOT NULL DEFAULT 'workspace',
  "defaultTagsJson" TEXT NOT NULL DEFAULT '[]',
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "usageCount" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "NoteTemplate_category_isActive_idx" ON "NoteTemplate"("category", "isActive");

CREATE TABLE IF NOT EXISTS "TaskStatusConfig" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "key" TEXT NOT NULL UNIQUE,
  "label" TEXT NOT NULL,
  "description" TEXT,
  "colorToken" TEXT NOT NULL DEFAULT 'muted',
  "category" TEXT NOT NULL DEFAULT 'todo',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "wipLimit" INTEGER,
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isClosed" BOOLEAN NOT NULL DEFAULT false,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "branchId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TaskStatusConfig_sortOrder_isActive_idx" ON "TaskStatusConfig"("sortOrder", "isActive");

-- 2. Mevcut Note Tablosu Eklemeli Kolonları

ALTER TABLE "Note"
  ADD COLUMN IF NOT EXISTS "branchId" TEXT,
  ADD COLUMN IF NOT EXISTS "recordType" TEXT,
  ADD COLUMN IF NOT EXISTS "recordId" TEXT,
  ADD COLUMN IF NOT EXISTS "folderId" TEXT REFERENCES "NoteFolder"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'private',
  ADD COLUMN IF NOT EXISTS "visibilityRole" TEXT,
  ADD COLUMN IF NOT EXISTS "visibilityDept" TEXT,
  ADD COLUMN IF NOT EXISTS "isConfidential" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "contentFormat" TEXT NOT NULL DEFAULT 'rich_text',
  ADD COLUMN IF NOT EXISTS "isPinned" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "templateId" TEXT REFERENCES "NoteTemplate"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "isTemplate" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "archivedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deletedBy" TEXT,
  ADD COLUMN IF NOT EXISTS "lastEditedBy" TEXT;

CREATE INDEX IF NOT EXISTS "Note_userId_isDeleted_isArchived_idx" ON "Note"("userId", "isDeleted", "isArchived");
CREATE INDEX IF NOT EXISTS "Note_recordType_recordId_idx" ON "Note"("recordType", "recordId");
CREATE INDEX IF NOT EXISTS "Note_folderId_idx" ON "Note"("folderId");
CREATE INDEX IF NOT EXISTS "Note_isPinned_idx" ON "Note"("isPinned");

-- 3. Mevcut Todo Tablosu Eklemeli Kolonları

ALTER TABLE "Todo"
  ADD COLUMN IF NOT EXISTS "branchId" TEXT,
  ADD COLUMN IF NOT EXISTS "assigneeId" TEXT,
  ADD COLUMN IF NOT EXISTS "recordType" TEXT,
  ADD COLUMN IF NOT EXISTS "recordId" TEXT,
  ADD COLUMN IF NOT EXISTS "parentId" TEXT REFERENCES "Todo"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "statusConfigId" TEXT REFERENCES "TaskStatusConfig"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "reminderAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "recurrenceRule" TEXT,
  ADD COLUMN IF NOT EXISTS "estimatedMinutes" INTEGER,
  ADD COLUMN IF NOT EXISTS "sourceNoteId" TEXT REFERENCES "Note"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "isWaiting" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "waitingReason" TEXT,
  ADD COLUMN IF NOT EXISTS "waitingSince" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'workspace',
  ADD COLUMN IF NOT EXISTS "department" TEXT,
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "isArchived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Todo_userId_isDeleted_idx" ON "Todo"("userId", "isDeleted");
CREATE INDEX IF NOT EXISTS "Todo_assigneeId_status_idx" ON "Todo"("assigneeId", "status");
CREATE INDEX IF NOT EXISTS "Todo_recordType_recordId_idx" ON "Todo"("recordType", "recordId");
CREATE INDEX IF NOT EXISTS "Todo_parentId_idx" ON "Todo"("parentId");
CREATE INDEX IF NOT EXISTS "Todo_status_sortOrder_idx" ON "Todo"("status", "sortOrder");
CREATE INDEX IF NOT EXISTS "Todo_dueDate_idx" ON "Todo"("dueDate");
CREATE INDEX IF NOT EXISTS "Todo_sourceNoteId_idx" ON "Todo"("sourceNoteId");

-- 4. Not Alt Tabloları

CREATE TABLE IF NOT EXISTS "NoteVersion" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "noteId" TEXT NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "contentFormat" TEXT NOT NULL DEFAULT 'rich_text',
  "changeSummary" TEXT,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NoteVersion_noteId_version_key" UNIQUE ("noteId", "version")
);

CREATE INDEX IF NOT EXISTS "NoteVersion_noteId_createdAt_idx" ON "NoteVersion"("noteId", "createdAt");

CREATE TABLE IF NOT EXISTS "NoteAttachment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "noteId" TEXT NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "fileName" TEXT NOT NULL,
  "fileUrl" TEXT NOT NULL,
  "fileId" TEXT,
  "mimeType" TEXT,
  "fileSize" INTEGER,
  "uploadedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "NoteAttachment_noteId_idx" ON "NoteAttachment"("noteId");

CREATE TABLE IF NOT EXISTS "NoteShare" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "noteId" TEXT NOT NULL REFERENCES "Note"("id") ON DELETE CASCADE,
  "targetType" TEXT NOT NULL,
  "targetId" TEXT NOT NULL,
  "permission" TEXT NOT NULL DEFAULT 'view',
  "sharedById" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "NoteShare_noteId_targetType_targetId_key" UNIQUE ("noteId", "targetType", "targetId")
);

CREATE INDEX IF NOT EXISTS "NoteShare_targetType_targetId_idx" ON "NoteShare"("targetType", "targetId");

-- 5. Ortak Etiketleme, Takip, Bahsetme ve Aktivite Akışı

CREATE TABLE IF NOT EXISTS "Tag" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL UNIQUE,
  "colorToken" TEXT NOT NULL DEFAULT 'primary',
  "category" TEXT DEFAULT 'genel',
  "description" TEXT,
  "branchId" TEXT,
  "createdById" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Tag_category_isActive_idx" ON "Tag"("category", "isActive");

CREATE TABLE IF NOT EXISTS "TagLink" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tagId" TEXT NOT NULL REFERENCES "Tag"("id") ON DELETE CASCADE,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TagLink_tagId_entityType_entityId_key" UNIQUE ("tagId", "entityType", "entityId")
);

CREATE INDEX IF NOT EXISTS "TagLink_entityType_entityId_idx" ON "TagLink"("entityType", "entityId");

CREATE TABLE IF NOT EXISTS "Follow" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "notifyOnUpdate" BOOLEAN NOT NULL DEFAULT true,
  "notifyOnComment" BOOLEAN NOT NULL DEFAULT true,
  "notifyOnStatus" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Follow_entityType_entityId_userId_key" UNIQUE ("entityType", "entityId", "userId")
);

CREATE INDEX IF NOT EXISTS "Follow_userId_idx" ON "Follow"("userId");
CREATE INDEX IF NOT EXISTS "Follow_entityType_entityId_idx" ON "Follow"("entityType", "entityId");

CREATE TABLE IF NOT EXISTS "Mention" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "mentionedUserId" TEXT NOT NULL,
  "authorUserId" TEXT NOT NULL,
  "excerpt" TEXT,
  "isRead" BOOLEAN NOT NULL DEFAULT false,
  "readAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Mention_mentionedUserId_isRead_idx" ON "Mention"("mentionedUserId", "isRead");
CREATE INDEX IF NOT EXISTS "Mention_sourceType_sourceId_idx" ON "Mention"("sourceType", "sourceId");

CREATE TABLE IF NOT EXISTS "ActivityEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "eventType" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "recordType" TEXT,
  "recordId" TEXT,
  "actorUserId" TEXT NOT NULL,
  "actorName" TEXT,
  "branchId" TEXT,
  "title" TEXT NOT NULL,
  "summary" TEXT,
  "metadataJson" TEXT,
  "visibility" TEXT NOT NULL DEFAULT 'workspace',
  "isConfidential" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ActivityEvent_recordType_recordId_createdAt_idx" ON "ActivityEvent"("recordType", "recordId", "createdAt");
CREATE INDEX IF NOT EXISTS "ActivityEvent_entityType_entityId_createdAt_idx" ON "ActivityEvent"("entityType", "entityId", "createdAt");
CREATE INDEX IF NOT EXISTS "ActivityEvent_actorUserId_createdAt_idx" ON "ActivityEvent"("actorUserId", "createdAt");
CREATE INDEX IF NOT EXISTS "ActivityEvent_eventType_idx" ON "ActivityEvent"("eventType");

-- 6. Görev Alt Tabloları

CREATE TABLE IF NOT EXISTS "TaskChecklist" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "todoId" TEXT NOT NULL REFERENCES "Todo"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TaskChecklist_todoId_sortOrder_idx" ON "TaskChecklist"("todoId", "sortOrder");

CREATE TABLE IF NOT EXISTS "ChecklistItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "checklistId" TEXT NOT NULL REFERENCES "TaskChecklist"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "isCompleted" BOOLEAN NOT NULL DEFAULT false,
  "assigneeId" TEXT,
  "dueDate" TIMESTAMP(3),
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "completedAt" TIMESTAMP(3),
  "completedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "ChecklistItem_checklistId_sortOrder_idx" ON "ChecklistItem"("checklistId", "sortOrder");

CREATE TABLE IF NOT EXISTS "TaskDependency" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "predecessorTaskId" TEXT NOT NULL REFERENCES "Todo"("id") ON DELETE CASCADE,
  "successorTaskId" TEXT NOT NULL REFERENCES "Todo"("id") ON DELETE CASCADE,
  "dependencyType" TEXT NOT NULL DEFAULT 'finish_to_start',
  "lagMinutes" INTEGER NOT NULL DEFAULT 0,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskDependency_predecessorTaskId_successorTaskId_key" UNIQUE ("predecessorTaskId", "successorTaskId")
);

CREATE INDEX IF NOT EXISTS "TaskDependency_predecessorTaskId_idx" ON "TaskDependency"("predecessorTaskId");
CREATE INDEX IF NOT EXISTS "TaskDependency_successorTaskId_idx" ON "TaskDependency"("successorTaskId");

CREATE TABLE IF NOT EXISTS "TaskComment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "todoId" TEXT NOT NULL REFERENCES "Todo"("id") ON DELETE CASCADE,
  "userId" TEXT NOT NULL,
  "parentCommentId" TEXT REFERENCES "TaskComment"("id") ON DELETE SET NULL,
  "content" TEXT NOT NULL,
  "contentFormat" TEXT NOT NULL DEFAULT 'rich_text',
  "attachmentsJson" TEXT DEFAULT '[]',
  "isEdited" BOOLEAN NOT NULL DEFAULT false,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TaskComment_todoId_createdAt_idx" ON "TaskComment"("todoId", "createdAt");
CREATE INDEX IF NOT EXISTS "TaskComment_userId_idx" ON "TaskComment"("userId");
