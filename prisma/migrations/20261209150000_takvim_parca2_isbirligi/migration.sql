-- Takvim Modülü — Parça 2 Eklemeli (Additive) Migration
-- Delegasyon, RSVP/Onay, Hatırlatıcılar, Şablonlar, Gündem, Otomatik Modül Senkronu ve Webhooklar.
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "approvalStatus" TEXT NOT NULL DEFAULT 'approved';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "approvalRequestedAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "approvedById" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "approvalNote" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "prepNote" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "minutesNoteId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "minutesText" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "templateId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "clientSyncId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "actualMinutes" INTEGER;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "loggedTimeEntryId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "rescheduleCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3);
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "cancelReason" TEXT;

CREATE INDEX IF NOT EXISTS "Appointment_approvalStatus_idx" ON "Appointment"("approvalStatus");
CREATE INDEX IF NOT EXISTS "Appointment_clientSyncId_idx" ON "Appointment"("clientSyncId");

ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "rsvpToken" TEXT;
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "rsvpTokenExpiresAt" TIMESTAMP(3);
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "proposedStartDate" TIMESTAMP(3);
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "proposedEndDate" TIMESTAMP(3);
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "proposedNote" TEXT;
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "invitedAt" TIMESTAMP(3);
ALTER TABLE "CalendarAttendee" ADD COLUMN IF NOT EXISTS "lastNotifiedVersion" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS "CalendarAttendee_rsvpToken_idx" ON "CalendarAttendee"("rsvpToken");

ALTER TABLE "CalendarWorkingHours" ADD COLUMN IF NOT EXISTS "defaultReminderMinutes" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "CalendarWorkingHours" ADD COLUMN IF NOT EXISTS "dailyDigestEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "CalendarWorkingHours" ADD COLUMN IF NOT EXISTS "dailyDigestTime" TEXT NOT NULL DEFAULT '18:00';
ALTER TABLE "CalendarWorkingHours" ADD COLUMN IF NOT EXISTS "lastDailyDigestDate" TEXT;

CREATE TABLE IF NOT EXISTS "CalendarShare" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "targetType" TEXT NOT NULL DEFAULT 'user',
    "targetUserId" TEXT,
    "targetRoleName" TEXT,
    "targetDepartment" TEXT,
    "level" TEXT NOT NULL DEFAULT 'view_details',
    "canViewPrivate" BOOLEAN NOT NULL DEFAULT false,
    "isAssistant" BOOLEAN NOT NULL DEFAULT false,
    "displayColorKey" TEXT,
    "isVisibleInSidebar" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarShare_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarShare_branchId_ownerUserId_idx" ON "CalendarShare"("branchId", "ownerUserId");
CREATE INDEX IF NOT EXISTS "CalendarShare_targetUserId_idx" ON "CalendarShare"("targetUserId");
CREATE INDEX IF NOT EXISTS "CalendarShare_targetDepartment_idx" ON "CalendarShare"("targetDepartment");

CREATE TABLE IF NOT EXISTS "CalendarApprovalRule" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ruleType" TEXT NOT NULL,
    "targetOwnerId" TEXT,
    "targetResourceId" TEXT,
    "targetCategoryId" TEXT,
    "approverUserId" TEXT,
    "approverRoleName" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarApprovalRule_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarApprovalRule_branchId_ruleType_isActive_idx" ON "CalendarApprovalRule"("branchId", "ruleType", "isActive");

CREATE TABLE IF NOT EXISTS "CalendarReminder" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "minutesBefore" INTEGER NOT NULL DEFAULT 15,
    "channelsJson" TEXT NOT NULL DEFAULT '["in_app"]',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "snoozeUntil" TIMESTAMP(3),
    "lastSentOccurrenceDate" TEXT,
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarReminder_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarReminder_eventId_idx" ON "CalendarReminder"("eventId");
CREATE INDEX IF NOT EXISTS "CalendarReminder_userId_status_idx" ON "CalendarReminder"("userId", "status");
CREATE INDEX IF NOT EXISTS "CalendarReminder_branchId_status_idx" ON "CalendarReminder"("branchId", "status");

CREATE TABLE IF NOT EXISTS "CalendarReminderLog" (
    "id" TEXT NOT NULL,
    "reminderId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "occurrenceDate" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "detail" TEXT,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarReminderLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarReminderLog_idempotencyKey_key" ON "CalendarReminderLog"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "CalendarReminderLog_eventId_occurrenceDate_idx" ON "CalendarReminderLog"("eventId", "occurrenceDate");
CREATE INDEX IF NOT EXISTS "CalendarReminderLog_userId_sentAt_idx" ON "CalendarReminderLog"("userId", "sentAt");

CREATE TABLE IF NOT EXISTS "CalendarMeetingTemplate" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "ownerId" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'personal',
    "name" TEXT NOT NULL,
    "defaultTitle" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 60,
    "categoryId" TEXT,
    "defaultResourceIdsJson" TEXT,
    "defaultAttendeesJson" TEXT,
    "defaultRemindersJson" TEXT,
    "agendaItemsJson" TEXT,
    "relatedType" TEXT,
    "descriptionTemplate" TEXT,
    "linkedNoteTemplateId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarMeetingTemplate_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarMeetingTemplate_branchId_scope_idx" ON "CalendarMeetingTemplate"("branchId", "scope");
CREATE INDEX IF NOT EXISTS "CalendarMeetingTemplate_ownerId_idx" ON "CalendarMeetingTemplate"("ownerId");

CREATE TABLE IF NOT EXISTS "CalendarAgendaItem" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 10,
    "notes" TEXT,
    "isActionItem" BOOLEAN NOT NULL DEFAULT false,
    "assigneeUserId" TEXT,
    "dueDate" TIMESTAMP(3),
    "linkedTodoId" TEXT,
    "isCompleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarAgendaItem_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarAgendaItem_eventId_sortOrder_idx" ON "CalendarAgendaItem"("eventId", "sortOrder");

CREATE TABLE IF NOT EXISTS "CalendarSyncConfig" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "sourceModule" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "allowWriteBack" BOOLEAN NOT NULL DEFAULT false,
    "categoryId" TEXT,
    "updatedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarSyncConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarSyncConfig_branchId_sourceModule_key" ON "CalendarSyncConfig"("branchId", "sourceModule");
CREATE INDEX IF NOT EXISTS "CalendarSyncConfig_branchId_idx" ON "CalendarSyncConfig"("branchId");

CREATE TABLE IF NOT EXISTS "CalendarWebhookSubscription" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "secret" TEXT NOT NULL,
    "eventsJson" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "maxRetries" INTEGER NOT NULL DEFAULT 3,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarWebhookSubscription_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarWebhookSubscription_branchId_isActive_idx" ON "CalendarWebhookSubscription"("branchId", "isActive");

CREATE TABLE IF NOT EXISTS "CalendarWebhookDeliveryLog" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "eventId" TEXT,
    "payloadJson" TEXT NOT NULL,
    "signature" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'success',
    "httpStatus" INTEGER,
    "responseSnippet" TEXT,
    "errorMessage" TEXT,
    "deliveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarWebhookDeliveryLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarWebhookDeliveryLog_subscriptionId_deliveredAt_idx" ON "CalendarWebhookDeliveryLog"("subscriptionId", "deliveredAt");
CREATE INDEX IF NOT EXISTS "CalendarWebhookDeliveryLog_status_idx" ON "CalendarWebhookDeliveryLog"("status");
