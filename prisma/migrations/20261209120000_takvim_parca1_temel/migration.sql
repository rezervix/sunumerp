-- Takvim Modülü — Parça 1 Eklemeli (Additive) Migration
-- Mevcut Appointment tablosunu yerinde genişletir ve 9 yeni Takvim tablosu ekler.
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "timezone" TEXT NOT NULL DEFAULT 'Europe/Istanbul';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "allDayStartDate" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "allDayEndDate" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "videoUrl" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "categoryId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "priority" TEXT NOT NULL DEFAULT 'normal';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'team';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "busyStatus" TEXT NOT NULL DEFAULT 'busy';
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "relatedType" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "relatedId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "recurrenceRule" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "recurrenceParentId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "ownerId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "createdById" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "sourceType" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "sourceId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "icsUid" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "attachmentsJson" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS "Appointment_branchId_ownerId_startDate_idx" ON "Appointment"("branchId", "ownerId", "startDate");
CREATE INDEX IF NOT EXISTS "Appointment_categoryId_idx" ON "Appointment"("categoryId");
CREATE INDEX IF NOT EXISTS "Appointment_relatedType_relatedId_idx" ON "Appointment"("relatedType", "relatedId");
CREATE INDEX IF NOT EXISTS "Appointment_recurrenceParentId_idx" ON "Appointment"("recurrenceParentId");
CREATE INDEX IF NOT EXISTS "Appointment_sourceType_sourceId_idx" ON "Appointment"("sourceType", "sourceId");
CREATE INDEX IF NOT EXISTS "Appointment_icsUid_idx" ON "Appointment"("icsUid");

CREATE TABLE IF NOT EXISTS "CalendarCategory" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "ownerId" TEXT,
    "name" TEXT NOT NULL,
    "slug" TEXT,
    "colorKey" TEXT NOT NULL DEFAULT 'brand',
    "icon" TEXT NOT NULL DEFAULT 'calendar',
    "scope" TEXT NOT NULL DEFAULT 'system',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarCategory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarCategory_branchId_scope_idx" ON "CalendarCategory"("branchId", "scope");
CREATE INDEX IF NOT EXISTS "CalendarCategory_ownerId_idx" ON "CalendarCategory"("ownerId");

CREATE TABLE IF NOT EXISTS "CalendarAttendee" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT,
    "email" TEXT,
    "displayName" TEXT,
    "role" TEXT NOT NULL DEFAULT 'required',
    "responseStatus" TEXT NOT NULL DEFAULT 'needs_action',
    "comment" TEXT,
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarAttendee_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarAttendee_eventId_idx" ON "CalendarAttendee"("eventId");
CREATE INDEX IF NOT EXISTS "CalendarAttendee_userId_idx" ON "CalendarAttendee"("userId");
CREATE INDEX IF NOT EXISTS "CalendarAttendee_email_idx" ON "CalendarAttendee"("email");

CREATE TABLE IF NOT EXISTS "CalendarResource" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "capacity" INTEGER,
    "location" TEXT,
    "description" TEXT,
    "colorKey" TEXT NOT NULL DEFAULT 'sky',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sourceModel" TEXT,
    "sourceRecordId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarResource_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarResource_branchId_type_isActive_idx" ON "CalendarResource"("branchId", "type", "isActive");
CREATE INDEX IF NOT EXISTS "CalendarResource_sourceModel_sourceRecordId_idx" ON "CalendarResource"("sourceModel", "sourceRecordId");

CREATE TABLE IF NOT EXISTS "CalendarResourceBooking" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'confirmed',
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarResourceBooking_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarResourceBooking_resourceId_startDate_endDate_idx" ON "CalendarResourceBooking"("resourceId", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS "CalendarResourceBooking_eventId_idx" ON "CalendarResourceBooking"("eventId");
CREATE INDEX IF NOT EXISTS "CalendarResourceBooking_branchId_status_idx" ON "CalendarResourceBooking"("branchId", "status");

CREATE TABLE IF NOT EXISTS "CalendarRecurrenceException" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "occurrenceDate" TEXT NOT NULL,
    "exceptionType" TEXT NOT NULL,
    "overrideStartDate" TIMESTAMP(3),
    "overrideEndDate" TIMESTAMP(3),
    "overrideTitle" TEXT,
    "overrideLocation" TEXT,
    "overrideDescription" TEXT,
    "overrideStatus" TEXT,
    "overrideVideoUrl" TEXT,
    "overrideCategoryId" TEXT,
    "overrideBusyStatus" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarRecurrenceException_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarRecurrenceException_eventId_occurrenceDate_key" ON "CalendarRecurrenceException"("eventId", "occurrenceDate");
CREATE INDEX IF NOT EXISTS "CalendarRecurrenceException_eventId_idx" ON "CalendarRecurrenceException"("eventId");

CREATE TABLE IF NOT EXISTS "CalendarWorkingHours" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "scopeType" TEXT NOT NULL DEFAULT 'user',
    "userId" TEXT,
    "department" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'Europe/Istanbul',
    "weekStartDay" INTEGER NOT NULL DEFAULT 1,
    "scheduleJson" TEXT NOT NULL,
    "defaultView" TEXT,
    "shortcutKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarWorkingHours_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarWorkingHours_branchId_scopeType_idx" ON "CalendarWorkingHours"("branchId", "scopeType");
CREATE INDEX IF NOT EXISTS "CalendarWorkingHours_userId_idx" ON "CalendarWorkingHours"("userId");
CREATE INDEX IF NOT EXISTS "CalendarWorkingHours_department_idx" ON "CalendarWorkingHours"("department");

CREATE TABLE IF NOT EXISTS "CalendarHoliday" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "date" TEXT NOT NULL,
    "endDate" TEXT,
    "title" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL DEFAULT 'TR',
    "isRecurringYearly" BOOLEAN NOT NULL DEFAULT false,
    "isWorkingDay" BOOLEAN NOT NULL DEFAULT false,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarHoliday_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarHoliday_branchId_date_idx" ON "CalendarHoliday"("branchId", "date");
CREATE INDEX IF NOT EXISTS "CalendarHoliday_date_idx" ON "CalendarHoliday"("date");

CREATE TABLE IF NOT EXISTS "CalendarFeedToken" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT 'Kişisel Takvim Aboneliği',
    "token" TEXT NOT NULL,
    "includePrivateAsBusy" BOOLEAN NOT NULL DEFAULT true,
    "filterJson" TEXT,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarFeedToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarFeedToken_token_key" ON "CalendarFeedToken"("token");
CREATE INDEX IF NOT EXISTS "CalendarFeedToken_userId_revokedAt_idx" ON "CalendarFeedToken"("userId", "revokedAt");
CREATE INDEX IF NOT EXISTS "CalendarFeedToken_branchId_idx" ON "CalendarFeedToken"("branchId");

CREATE TABLE IF NOT EXISTS "CalendarSavedFilter" (
    "id" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isShared" BOOLEAN NOT NULL DEFAULT false,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "filterJson" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalendarSavedFilter_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalendarSavedFilter_branchId_userId_idx" ON "CalendarSavedFilter"("branchId", "userId");
