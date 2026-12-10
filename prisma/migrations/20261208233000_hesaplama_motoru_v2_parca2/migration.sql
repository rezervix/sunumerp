-- Hesaplama ve Teklif Motoru v2 — Parça 2 Eklemeli (Additive) Migration
-- Versiyonlama, Fark, Senaryolar (A/B/C), PDF/Şart Şablonları, İç Onay, Müşteri Onay Token'ı,
-- Satış Akışına Dönüşüm, Abonelik Fatura Planı, CRM Fırsat Bağı ve Çevrimdışı Eşitleme.
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastQuoteId" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastQuoteCode" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastQuoteStatus" TEXT;
ALTER TABLE "Lead" ADD COLUMN IF NOT EXISTS "lastQuoteAmount" DOUBLE PRECISION;

ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "quoteGroupId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "quoteNumber" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "parentVersionId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "revisionReason" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "createdByName" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "isLatestVersion" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "isLocked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "isLatestApproved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "validUntil" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "termsTemplateId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "termsTextSnapshot" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "sentAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "approvedById" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "rejectedAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "expiredAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedOrderId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedInvoiceDocNo" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedProjectId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedWorkOrderId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "convertedSubscriptionScheduleId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "selectedScenarioId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "clientSyncId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "syncedFromOffline" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "offlineClientTotal" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "serverRecalcDelta" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "reminderSentAt" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "expiryWarningSentAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "CalculationHistory_quoteGroupId_versionNo_idx" ON "CalculationHistory"("quoteGroupId", "versionNo");
CREATE INDEX IF NOT EXISTS "CalculationHistory_quoteNumber_idx" ON "CalculationHistory"("quoteNumber");
CREATE INDEX IF NOT EXISTS "CalculationHistory_clientSyncId_idx" ON "CalculationHistory"("clientSyncId");

ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "approvalDiscountThresholdPct" DOUBLE PRECISION NOT NULL DEFAULT 15;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "approvalMinMarginPct" DOUBLE PRECISION NOT NULL DEFAULT 18;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "approverRoleNamesJson" TEXT NOT NULL DEFAULT '["Super Admin","Şube Müdürü","Muhasebe & Finans"]';
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "approverUserIdsJson" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "defaultValidityDays" INTEGER NOT NULL DEFAULT 15;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "expiryWarningDaysBefore" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "followUpReminderDays" INTEGER NOT NULL DEFAULT 4;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "autoCreateInvoiceOnConvert" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalcEngineSetting" ADD COLUMN IF NOT EXISTS "defaultTermsTemplateId" TEXT;

CREATE TABLE IF NOT EXISTS "QuoteScenario" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "scenarioKey" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "deliveryDays" INTEGER,
    "deliveryNote" TEXT,
    "isRecommended" BOOLEAN NOT NULL DEFAULT false,
    "isCustomerSelected" BOOLEAN NOT NULL DEFAULT false,
    "inputJson" TEXT NOT NULL,
    "resultJson" TEXT NOT NULL,
    "netRevenue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "grandTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netProfit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "marginPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteScenario_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "QuoteScenario_calculationId_sortOrder_idx" ON "QuoteScenario"("calculationId", "sortOrder");
CREATE INDEX IF NOT EXISTS "QuoteScenario_quoteGroupId_idx" ON "QuoteScenario"("quoteGroupId");

CREATE TABLE IF NOT EXISTS "QuoteTermsTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Genel',
    "bodyText" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteTermsTemplate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "QuoteTermsTemplate_code_key" ON "QuoteTermsTemplate"("code");

CREATE TABLE IF NOT EXISTS "QuoteApprovalRequest" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "quoteNumber" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "requestedById" TEXT NOT NULL,
    "requestedByName" TEXT,
    "reason" TEXT,
    "triggerType" TEXT NOT NULL DEFAULT 'low_margin',
    "currentMarginPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currentDiscountPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "thresholdSnapshotJson" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decidedById" TEXT,
    "decidedByName" TEXT,
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteApprovalRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "QuoteApprovalRequest_calculationId_status_idx" ON "QuoteApprovalRequest"("calculationId", "status");
CREATE INDEX IF NOT EXISTS "QuoteApprovalRequest_status_createdAt_idx" ON "QuoteApprovalRequest"("status", "createdAt");

CREATE TABLE IF NOT EXISTS "QuoteShareToken" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "quoteNumber" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "allowScenarioSelect" BOOLEAN NOT NULL DEFAULT true,
    "allowSignature" BOOLEAN NOT NULL DEFAULT true,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "usedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteShareToken_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "QuoteShareToken_token_key" ON "QuoteShareToken"("token");
CREATE INDEX IF NOT EXISTS "QuoteShareToken_calculationId_isRevoked_idx" ON "QuoteShareToken"("calculationId", "isRevoked");
CREATE INDEX IF NOT EXISTS "QuoteShareToken_expiresAt_idx" ON "QuoteShareToken"("expiresAt");

CREATE TABLE IF NOT EXISTS "QuoteCustomerResponse" (
    "id" TEXT NOT NULL,
    "shareTokenId" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "action" TEXT NOT NULL,
    "selectedScenarioId" TEXT,
    "selectedScenarioName" TEXT,
    "customerName" TEXT NOT NULL,
    "customerNote" TEXT,
    "signatureDataUrl" TEXT,
    "ipHashOrMasked" TEXT,
    "userAgentSummary" TEXT,
    "respondedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteCustomerResponse_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "QuoteCustomerResponse_calculationId_respondedAt_idx" ON "QuoteCustomerResponse"("calculationId", "respondedAt");
CREATE INDEX IF NOT EXISTS "QuoteCustomerResponse_shareTokenId_idx" ON "QuoteCustomerResponse"("shareTokenId");

CREATE TABLE IF NOT EXISTS "QuotePdfArchive" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "fileName" TEXT NOT NULL,
    "fileId" TEXT,
    "generatedById" TEXT NOT NULL,
    "sentToEmail" TEXT,
    "sentAt" TIMESTAMP(3),
    "emailStatus" TEXT,
    "termsSnapshot" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuotePdfArchive_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "QuotePdfArchive_calculationId_createdAt_idx" ON "QuotePdfArchive"("calculationId", "createdAt");

CREATE TABLE IF NOT EXISTS "QuoteConversionLog" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "targetType" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "targetEntityId" TEXT NOT NULL,
    "targetReferenceNo" TEXT,
    "mappedLinesJson" TEXT,
    "convertedById" TEXT NOT NULL,
    "convertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteConversionLog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "QuoteConversionLog_idempotencyKey_key" ON "QuoteConversionLog"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "QuoteConversionLog_calculationId_targetType_idx" ON "QuoteConversionLog"("calculationId", "targetType");

CREATE TABLE IF NOT EXISTS "SubscriptionBillingSchedule" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteNumber" TEXT,
    "customerId" TEXT,
    "planName" TEXT NOT NULL,
    "billingPeriod" TEXT NOT NULL DEFAULT 'monthly',
    "periodMonths" INTEGER NOT NULL DEFAULT 1,
    "recurringAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "setupFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "mrr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "arr" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "startDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextBillingDate" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubscriptionBillingSchedule_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "SubscriptionBillingSchedule_calculationId_idx" ON "SubscriptionBillingSchedule"("calculationId");
CREATE INDEX IF NOT EXISTS "SubscriptionBillingSchedule_customerId_status_idx" ON "SubscriptionBillingSchedule"("customerId", "status");

CREATE TABLE IF NOT EXISTS "QuoteActivityLog" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "quoteGroupId" TEXT,
    "versionNo" INTEGER NOT NULL DEFAULT 1,
    "eventType" TEXT NOT NULL,
    "actorType" TEXT NOT NULL DEFAULT 'user',
    "actorId" TEXT,
    "actorName" TEXT,
    "summary" TEXT NOT NULL,
    "metadataJson" TEXT,
    "ipMasked" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuoteActivityLog_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "QuoteActivityLog_calculationId_createdAt_idx" ON "QuoteActivityLog"("calculationId", "createdAt");
CREATE INDEX IF NOT EXISTS "QuoteActivityLog_quoteGroupId_createdAt_idx" ON "QuoteActivityLog"("quoteGroupId", "createdAt");
