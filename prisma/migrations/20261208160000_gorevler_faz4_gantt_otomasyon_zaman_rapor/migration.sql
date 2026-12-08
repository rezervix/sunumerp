-- Yapılacaklar — Faz 4 Eklemeli Migration (Gantt, Otomasyon Motoru, Zaman Takibi, Performans & KPI Eşiği)
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

-- 1. Todo tablosuna eklemeli zaman ve otomasyon izleme kolonları
ALTER TABLE "Todo" ADD COLUMN IF NOT EXISTS "actualMinutes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Todo" ADD COLUMN IF NOT EXISTS "automationRuleId" TEXT;
ALTER TABLE "Todo" ADD COLUMN IF NOT EXISTS "automationRunId" TEXT;

CREATE INDEX IF NOT EXISTS "Todo_automationRuleId_idx" ON "Todo"("automationRuleId");

-- 2. Kural Tabanlı Otomasyon Tanımları (TaskAutomationRule)
CREATE TABLE IF NOT EXISTS "TaskAutomationRule" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isTemplate" BOOLEAN NOT NULL DEFAULT false,
    "triggerType" TEXT NOT NULL,
    "triggerConfigJson" TEXT NOT NULL DEFAULT '{}',
    "conditionsJson" TEXT NOT NULL DEFAULT '[]',
    "actionsJson" TEXT NOT NULL DEFAULT '[]',
    "runCount" INTEGER NOT NULL DEFAULT 0,
    "lastRunAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskAutomationRule_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "TaskAutomationRule_triggerType_isActive_idx" ON "TaskAutomationRule"("triggerType", "isActive");
CREATE INDEX IF NOT EXISTS "TaskAutomationRule_isTemplate_idx" ON "TaskAutomationRule"("isTemplate");
CREATE INDEX IF NOT EXISTS "TaskAutomationRule_branchId_idx" ON "TaskAutomationRule"("branchId");

-- 3. Otomasyon Çalışma Günlüğü ve İdempotency Kilidi (TaskAutomationRunLog)
CREATE TABLE IF NOT EXISTS "TaskAutomationRunLog" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "ruleName" TEXT,
    "triggerType" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "eventEntityType" TEXT,
    "eventEntityId" TEXT,
    "recordType" TEXT,
    "recordId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'success',
    "isDryRun" BOOLEAN NOT NULL DEFAULT false,
    "createdTodoId" TEXT,
    "createdNoteId" TEXT,
    "resultSummary" TEXT,
    "payloadJson" TEXT,
    "errorMessage" TEXT,
    "actorUserId" TEXT,
    "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskAutomationRunLog_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TaskAutomationRunLog_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "TaskAutomationRule"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "TaskAutomationRunLog_idempotencyKey_key" ON "TaskAutomationRunLog"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "TaskAutomationRunLog_ruleId_executedAt_idx" ON "TaskAutomationRunLog"("ruleId", "executedAt");
CREATE INDEX IF NOT EXISTS "TaskAutomationRunLog_triggerType_executedAt_idx" ON "TaskAutomationRunLog"("triggerType", "executedAt");
CREATE INDEX IF NOT EXISTS "TaskAutomationRunLog_status_idx" ON "TaskAutomationRunLog"("status");

-- 4. Görev Zaman Takibi Kayıtları (TaskTimeEntry)
CREATE TABLE IF NOT EXISTS "TaskTimeEntry" (
    "id" TEXT NOT NULL,
    "todoId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT,
    "entryType" TEXT NOT NULL DEFAULT 'timer',
    "status" TEXT NOT NULL DEFAULT 'stopped',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "pausedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "accumulatedSeconds" INTEGER NOT NULL DEFAULT 0,
    "durationMinutes" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "isBillable" BOOLEAN NOT NULL DEFAULT false,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskTimeEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "TaskTimeEntry_todoId_fkey" FOREIGN KEY ("todoId") REFERENCES "Todo"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "TaskTimeEntry_todoId_isDeleted_idx" ON "TaskTimeEntry"("todoId", "isDeleted");
CREATE INDEX IF NOT EXISTS "TaskTimeEntry_userId_status_idx" ON "TaskTimeEntry"("userId", "status");
CREATE INDEX IF NOT EXISTS "TaskTimeEntry_userId_startedAt_idx" ON "TaskTimeEntry"("userId", "startedAt");

-- 5. Performans KPI Eşikleri ve Kapasite Yapılandırması (TaskAnalyticsConfig)
CREATE TABLE IF NOT EXISTS "TaskAnalyticsConfig" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "minCompletionRatePct" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "minOnTimeRatePct" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "maxOverdueTasksCount" INTEGER NOT NULL DEFAULT 10,
    "defaultWeeklyCapacityHours" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "overloadThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 90,
    "userCapacitiesJson" TEXT NOT NULL DEFAULT '{}',
    "alertManagerUserIdsJson" TEXT NOT NULL DEFAULT '[]',
    "lastAlertSentAt" TIMESTAMP(3),
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskAnalyticsConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TaskAnalyticsConfig_branchId_key" ON "TaskAnalyticsConfig"("branchId");
