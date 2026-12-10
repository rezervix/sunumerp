-- Hesaplama ve Teklif Motoru v2 — Parça 2 Rollback
-- Yalnızca Parça 2 ile eklenen tabloları ve kolonları kaldırır; Parça 1 ve eski v1 verilerine dokunmaz.

DROP TABLE IF EXISTS "QuoteActivityLog";
DROP TABLE IF EXISTS "SubscriptionBillingSchedule";
DROP TABLE IF EXISTS "QuoteConversionLog";
DROP TABLE IF EXISTS "QuotePdfArchive";
DROP TABLE IF EXISTS "QuoteCustomerResponse";
DROP TABLE IF EXISTS "QuoteShareToken";
DROP TABLE IF EXISTS "QuoteApprovalRequest";
DROP TABLE IF EXISTS "QuoteTermsTemplate";
DROP TABLE IF EXISTS "QuoteScenario";

DROP INDEX IF EXISTS "CalculationHistory_clientSyncId_idx";
DROP INDEX IF EXISTS "CalculationHistory_quoteNumber_idx";
DROP INDEX IF EXISTS "CalculationHistory_quoteGroupId_versionNo_idx";

ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "defaultTermsTemplateId";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "autoCreateInvoiceOnConvert";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "followUpReminderDays";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "expiryWarningDaysBefore";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "defaultValidityDays";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "approverUserIdsJson";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "approverRoleNamesJson";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "approvalMinMarginPct";
ALTER TABLE "CalcEngineSetting" DROP COLUMN IF EXISTS "approvalDiscountThresholdPct";

ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "expiryWarningSentAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "reminderSentAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "serverRecalcDelta";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "offlineClientTotal";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "syncedFromOffline";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "clientSyncId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "selectedScenarioId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedSubscriptionScheduleId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedWorkOrderId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedProjectId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedInvoiceDocNo";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedOrderId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "convertedAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "expiredAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "rejectionReason";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "rejectedAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "approvedById";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "approvedAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "sentAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "termsTextSnapshot";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "termsTemplateId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "validUntil";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "isLatestApproved";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "isLocked";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "isLatestVersion";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "createdByName";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "revisionReason";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "parentVersionId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "quoteNumber";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "quoteGroupId";

ALTER TABLE "Lead" DROP COLUMN IF EXISTS "lastQuoteAmount";
ALTER TABLE "Lead" DROP COLUMN IF EXISTS "lastQuoteStatus";
ALTER TABLE "Lead" DROP COLUMN IF EXISTS "lastQuoteCode";
ALTER TABLE "Lead" DROP COLUMN IF EXISTS "lastQuoteId";
