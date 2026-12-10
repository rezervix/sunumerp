-- Rollback: 20261208120000_notlar_faz2_arama_ve_cop_kutusu
-- Yalnızca Faz 2 tarafından eklenen indeksleri ve NoteWorkspaceConfig tablosunu geri alır.

DROP INDEX IF EXISTS "NoteAttachment_fileName_idx";
DROP INDEX IF EXISTS "Note_visibility_idx";
DROP INDEX IF EXISTS "Note_isDeleted_deletedAt_idx";
DROP INDEX IF EXISTS "Note_updatedAt_idx";
DROP TABLE IF EXISTS "NoteWorkspaceConfig";
