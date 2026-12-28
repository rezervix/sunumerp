-- Takvim Modülü — Parça 2 Rollback
-- Yalnızca Parça 2 ile eklenen tabloları ve kolonları kaldırır; Parça 1 ve eski veriler korunur.

DROP TABLE IF EXISTS "CalendarWebhookDeliveryLog";
DROP TABLE IF EXISTS "CalendarWebhookSubscription";
DROP TABLE IF EXISTS "CalendarSyncConfig";
DROP TABLE IF EXISTS "CalendarAgendaItem";
DROP TABLE IF EXISTS "CalendarMeetingTemplate";
DROP TABLE IF EXISTS "CalendarReminderLog";
DROP TABLE IF EXISTS "CalendarReminder";
DROP TABLE IF EXISTS "CalendarApprovalRule";
DROP TABLE IF EXISTS "CalendarShare";

DROP INDEX IF EXISTS "CalendarAttendee_rsvpToken_idx";
DROP INDEX IF EXISTS "Appointment_clientSyncId_idx";
DROP INDEX IF EXISTS "Appointment_approvalStatus_idx";

ALTER TABLE "CalendarWorkingHours" DROP COLUMN IF EXISTS "lastDailyDigestDate";
ALTER TABLE "CalendarWorkingHours" DROP COLUMN IF EXISTS "dailyDigestTime";
ALTER TABLE "CalendarWorkingHours" DROP COLUMN IF EXISTS "dailyDigestEnabled";
ALTER TABLE "CalendarWorkingHours" DROP COLUMN IF EXISTS "defaultReminderMinutes";

ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "lastNotifiedVersion";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "invitedAt";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "proposedNote";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "proposedEndDate";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "proposedStartDate";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "rsvpTokenExpiresAt";
ALTER TABLE "CalendarAttendee" DROP COLUMN IF EXISTS "rsvpToken";

ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "cancelReason";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "cancelledAt";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "rescheduleCount";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "loggedTimeEntryId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "actualMinutes";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "clientSyncId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "templateId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "minutesText";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "minutesNoteId";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "prepNote";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "approvalNote";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "approvedAt";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "approvedById";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "approvalRequestedAt";
ALTER TABLE "Appointment" DROP COLUMN IF EXISTS "approvalStatus";
