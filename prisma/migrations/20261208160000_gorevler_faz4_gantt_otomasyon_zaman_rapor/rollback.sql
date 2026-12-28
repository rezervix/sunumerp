-- Faz 4 Rollback (yalnızca Faz 4 eklemelerini geri alır; Faz 1-3 ve eski Todo verilerine dokunmaz)

DROP TABLE IF EXISTS "TaskAnalyticsConfig";
DROP TABLE IF EXISTS "TaskTimeEntry";
DROP TABLE IF EXISTS "TaskAutomationRunLog";
DROP TABLE IF EXISTS "TaskAutomationRule";

DROP INDEX IF EXISTS "Todo_automationRuleId_idx";
ALTER TABLE "Todo" DROP COLUMN IF EXISTS "automationRunId";
ALTER TABLE "Todo" DROP COLUMN IF EXISTS "automationRuleId";
ALTER TABLE "Todo" DROP COLUMN IF EXISTS "actualMinutes";
