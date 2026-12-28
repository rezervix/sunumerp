-- Sunum ERP — Notlar Faz 2: Gelişmiş Arama İndeksleri ve Ayarlanabilir Çöp Kutusu Saklama Süresi (Additive Migration)
-- ÖNEMLİ: Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

CREATE TABLE IF NOT EXISTS "NoteWorkspaceConfig" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "branchId" TEXT UNIQUE,
  "trashRetentionDays" INTEGER NOT NULL DEFAULT 30,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "Note_updatedAt_idx" ON "Note"("updatedAt");
CREATE INDEX IF NOT EXISTS "Note_isDeleted_deletedAt_idx" ON "Note"("isDeleted", "deletedAt");
CREATE INDEX IF NOT EXISTS "Note_visibility_idx" ON "Note"("visibility");
CREATE INDEX IF NOT EXISTS "NoteAttachment_fileName_idx" ON "NoteAttachment"("fileName");
