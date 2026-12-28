-- Sunum ERP — Görevler (Yapılacaklar) Faz 3: Tekrarlama Serisi, Acil Günlük Hatırlatma ve Kayıtlı Görünümler (Additive Migration)
-- ÖNEMLİ: Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

ALTER TABLE "Todo"
  ADD COLUMN IF NOT EXISTS "recurrenceSeriesId" TEXT,
  ADD COLUMN IF NOT EXISTS "recurrenceEndDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "recurrenceMaxCount" INTEGER,
  ADD COLUMN IF NOT EXISTS "recurrenceIndex" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "recurrenceSpawnedNextId" TEXT,
  ADD COLUMN IF NOT EXISTS "dailyUrgentReminder" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "lastUrgentRemindedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Todo_recurrenceSeriesId_idx" ON "Todo"("recurrenceSeriesId");

CREATE TABLE IF NOT EXISTS "TaskSavedView" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "viewMode" TEXT NOT NULL DEFAULT 'list',
  "filtersJson" TEXT NOT NULL DEFAULT '{}',
  "groupBy" TEXT,
  "sortBy" TEXT,
  "sortDir" TEXT DEFAULT 'asc',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "isPersonal" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "TaskSavedView_userId_isDefault_idx" ON "TaskSavedView"("userId", "isDefault");
