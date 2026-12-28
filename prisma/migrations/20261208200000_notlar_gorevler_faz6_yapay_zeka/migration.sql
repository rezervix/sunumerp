-- Notlar ve Yapılacaklar — Faz 6 Eklemeli Migration (Yapay Zeka Ayarları, Rıza, Kullanım Günlüğü ve Demo Çıktıları)
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.

CREATE TABLE IF NOT EXISTS "NotesTasksAiConfig" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "providerName" TEXT NOT NULL DEFAULT 'gemini',
    "modelName" TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    "dailyQuotaPerUser" INTEGER NOT NULL DEFAULT 30,
    "rateLimitPerMinute" INTEGER NOT NULL DEFAULT 6,
    "consentTextTemplate" TEXT NOT NULL DEFAULT 'Yapay zeka yardımcısı yalnızca erişim yetkiniz olan kayıtların maskelenmiş özetini işler ve tüm çıktıları onayınıza öneri olarak sunar.',
    "consentVersion" TEXT NOT NULL DEFAULT 'v1',
    "speechProviderName" TEXT NOT NULL DEFAULT 'none',
    "userDisabledIdsJson" TEXT NOT NULL DEFAULT '[]',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotesTasksAiConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NotesTasksAiConfig_branchId_key" ON "NotesTasksAiConfig"("branchId");

CREATE TABLE IF NOT EXISTS "NotesTasksAiConsent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "consentVersion" TEXT NOT NULL DEFAULT 'v1',
    "accepted" BOOLEAN NOT NULL DEFAULT true,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotesTasksAiConsent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "NotesTasksAiConsent_userId_key" ON "NotesTasksAiConsent"("userId");

CREATE TABLE IF NOT EXISTS "NotesTasksAiUsageLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT,
    "purpose" TEXT NOT NULL,
    "providerName" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "recordType" TEXT,
    "recordId" TEXT,
    "inputLength" INTEGER NOT NULL DEFAULT 0,
    "outputLength" INTEGER NOT NULL DEFAULT 0,
    "maskedPiiCount" INTEGER NOT NULL DEFAULT 0,
    "includedConfidential" BOOLEAN NOT NULL DEFAULT false,
    "isDemoFallback" BOOLEAN NOT NULL DEFAULT false,
    "success" BOOLEAN NOT NULL DEFAULT true,
    "errorCode" TEXT,
    "summaryNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotesTasksAiUsageLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NotesTasksAiUsageLog_userId_createdAt_idx" ON "NotesTasksAiUsageLog"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "NotesTasksAiUsageLog_purpose_createdAt_idx" ON "NotesTasksAiUsageLog"("purpose", "createdAt");

CREATE TABLE IF NOT EXISTS "NotesTasksAiDemoOutput" (
    "id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "matchKey" TEXT,
    "title" TEXT NOT NULL,
    "outputJson" TEXT NOT NULL,
    "isDemoSample" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "NotesTasksAiDemoOutput_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "NotesTasksAiDemoOutput_purpose_matchKey_idx" ON "NotesTasksAiDemoOutput"("purpose", "matchKey");
