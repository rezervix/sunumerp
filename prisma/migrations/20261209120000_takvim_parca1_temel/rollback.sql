-- Takvim Modülü — Parça 1 Rollback
-- Yalnızca Parça 1 ile eklenen tabloları ve kolonları kaldırır; eski Appointment kayıtlarına dokunmaz.

DROP TABLE IF EXISTS "CalendarSavedFilter";
DROP TABLE IF EXISTS "CalendarFeedToken";
DROP TABLE IF EXISTS "CalendarHoliday";
DROP TABLE IF EXISTS "CalendarWorkingHours";
DROP TABLE IF EXISTS "CalendarRecurrenceException";
DROP TABLE IF EXISTS "CalendarResourceBooking";
DROP TABLE IF EXISTS "CalendarResource";
DROP TABLE IF EXISTS "CalendarAttendee";
DROP TABLE IF EXISTS "CalendarCategory";

DROP INDEX IF EXISTS "Appointment_icsUid_idx";
DROP INDEX IF EXISTS "Appointment_sourceType_sourceId_idx";
DROP INDEX IF EXISTS "Appointment_recurrenceParentId_idx";
DROP INDEX IF EXISTS "Appointment_relatedType_relatedId_idx";
DROP INDEX IF EXISTS "Appointment_categoryId_idx";
DROP INDEX IF EXISTS "Appointment_branchId_ownerId_startDate_idx";

ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "version";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "attachmentsJson";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "icsUid";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "sourceId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "sourceType";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "createdById";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "ownerId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "recurrenceParentId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "recurrenceRule";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "relatedId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "relatedType";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "busyStatus";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "visibility";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "priority";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "categoryId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "videoUrl";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "allDayEndDate";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "allDayStartDate";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "timezone";
