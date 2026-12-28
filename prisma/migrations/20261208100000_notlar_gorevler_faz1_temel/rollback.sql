-- Rollback: 20261208100000_notlar_gorevler_faz1_temel
-- Yalnızca Notlar ve Yapılacaklar Faz 1 tarafından eklenen tabloları ve kolonları geri alır.

DROP TABLE IF EXISTS "TaskComment";
DROP TABLE IF EXISTS "TaskDependency";
DROP TABLE IF EXISTS "ChecklistItem";
DROP TABLE IF EXISTS "TaskChecklist";
DROP TABLE IF EXISTS "ActivityEvent";
DROP TABLE IF EXISTS "Mention";
DROP TABLE IF EXISTS "Follow";
DROP TABLE IF EXISTS "TagLink";
DROP TABLE IF EXISTS "Tag";
DROP TABLE IF EXISTS "NoteShare";
DROP TABLE IF EXISTS "NoteAttachment";
DROP TABLE IF EXISTS "NoteVersion";

DROP INDEX IF EXISTS "Todo_sourceNoteId_idx";
DROP INDEX IF EXISTS "Todo_dueDate_idx";
DROP INDEX IF EXISTS "Todo_status_sortOrder_idx";
DROP INDEX IF EXISTS "Todo_parentId_idx";
DROP INDEX IF EXISTS "Todo_recordType_recordId_idx";
DROP INDEX IF EXISTS "Todo_assigneeId_status_idx";
DROP INDEX IF EXISTS "Todo_userId_isDeleted_idx";

ALTER TABLE "Todo"
  DROP COLUMN IF EXISTS "deletedAt",
  DROP COLUMN IF EXISTS "isDeleted",
  DROP COLUMN IF EXISTS "isArchived",
  DROP COLUMN IF EXISTS "completedAt",
  DROP COLUMN IF EXISTS "department",
  DROP COLUMN IF EXISTS "visibility",
  DROP COLUMN IF EXISTS "waitingSince",
  DROP COLUMN IF EXISTS "waitingReason",
  DROP COLUMN IF EXISTS "isWaiting",
  DROP COLUMN IF EXISTS "sourceNoteId",
  DROP COLUMN IF EXISTS "estimatedMinutes",
  DROP COLUMN IF EXISTS "recurrenceRule",
  DROP COLUMN IF EXISTS "reminderSentAt",
  DROP COLUMN IF EXISTS "reminderAt",
  DROP COLUMN IF EXISTS "sortOrder",
  DROP COLUMN IF EXISTS "statusConfigId",
  DROP COLUMN IF EXISTS "parentId",
  DROP COLUMN IF EXISTS "recordId",
  DROP COLUMN IF EXISTS "recordType",
  DROP COLUMN IF EXISTS "assigneeId",
  DROP COLUMN IF EXISTS "branchId";

DROP INDEX IF EXISTS "Note_isPinned_idx";
DROP INDEX IF EXISTS "Note_folderId_idx";
DROP INDEX IF EXISTS "Note_recordType_recordId_idx";
DROP INDEX IF EXISTS "Note_userId_isDeleted_isArchived_idx";

ALTER TABLE "Note"
  DROP COLUMN IF EXISTS "lastEditedBy",
  DROP COLUMN IF EXISTS "deletedBy",
  DROP COLUMN IF EXISTS "deletedAt",
  DROP COLUMN IF EXISTS "archivedAt",
  DROP COLUMN IF EXISTS "isArchived",
  DROP COLUMN IF EXISTS "version",
  DROP COLUMN IF EXISTS "isTemplate",
  DROP COLUMN IF EXISTS "templateId",
  DROP COLUMN IF EXISTS "isPinned",
  DROP COLUMN IF EXISTS "contentFormat",
  DROP COLUMN IF EXISTS "isConfidential",
  DROP COLUMN IF EXISTS "visibilityDept",
  DROP COLUMN IF EXISTS "visibilityRole",
  DROP COLUMN IF EXISTS "visibility",
  DROP COLUMN IF EXISTS "folderId",
  DROP COLUMN IF EXISTS "recordId",
  DROP COLUMN IF EXISTS "recordType",
  DROP COLUMN IF EXISTS "branchId";

DROP TABLE IF EXISTS "TaskStatusConfig";
DROP TABLE IF EXISTS "NoteTemplate";
DROP TABLE IF EXISTS "NoteFolder";
