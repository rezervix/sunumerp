-- Rollback: 20261208140000_gorevler_faz3_gorunum_ve_tekrar
-- Yalnızca Faz 3 tarafından eklenen TaskSavedView tablosunu ve Todo kolonlarını geri alır.

DROP TABLE IF EXISTS "TaskSavedView";
DROP INDEX IF EXISTS "Todo_recurrenceSeriesId_idx";

ALTER TABLE "Todo"
  DROP COLUMN IF EXISTS "lastUrgentRemindedAt",
  DROP COLUMN IF EXISTS "dailyUrgentReminder",
  DROP COLUMN IF EXISTS "recurrenceSpawnedNextId",
  DROP COLUMN IF EXISTS "recurrenceIndex",
  DROP COLUMN IF EXISTS "recurrenceMaxCount",
  DROP COLUMN IF EXISTS "recurrenceEndDate",
  DROP COLUMN IF EXISTS "recurrenceSeriesId";
