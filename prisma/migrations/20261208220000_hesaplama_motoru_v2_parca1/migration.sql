-- Hesaplama ve Teklif Motoru v2 — Parça 1 Eklemeli (Additive) Migration
-- Mevcut kolon silme, yeniden adlandırma veya tip değiştirme YOKTUR.
-- Mevcut CalculationHistory kayıtları schemaVersion = 1 (v1) olarak korunur.

ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "schemaVersion" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "code" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "title" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "pricingModel" TEXT DEFAULT 'legacy_v1';
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "currency" TEXT DEFAULT 'TRY';
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "costCurrency" TEXT DEFAULT 'TRY';
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "exchangeRate" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "exchangeRateDate" TIMESTAMP(3);
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "customerId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "leadId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "orderId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "branchId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "status" TEXT DEFAULT 'draft';
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "templateId" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "versionNo" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "subtotalAmount" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "discountAmount" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "taxAmount" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "withholdingAmount" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "grandTotal" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "grossProfit" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "netProfit" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "marginPercent" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "markupPercent" DOUBLE PRECISION;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "marginWarning" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "campaignCode" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "isFirstOrder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "taxIncluded" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "appliedRulesJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "costBreakdownJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "variablesSnapshotJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "questionnaireAnswersJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "calculationInputJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "calculationResultJson" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "notes" TEXT;
ALTER TABLE "CalculationHistory" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "CalculationHistory_userId_createdAt_idx" ON "CalculationHistory"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CalculationHistory_customerId_idx" ON "CalculationHistory"("customerId");
CREATE INDEX IF NOT EXISTS "CalculationHistory_templateId_idx" ON "CalculationHistory"("templateId");
CREATE INDEX IF NOT EXISTS "CalculationHistory_status_idx" ON "CalculationHistory"("status");

CREATE TABLE IF NOT EXISTS "CalcEngineSetting" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "defaultCurrency" TEXT NOT NULL DEFAULT 'TRY',
    "roundingMode" TEXT NOT NULL DEFAULT 'half_up',
    "roundingPoint" TEXT NOT NULL DEFAULT 'line',
    "defaultPriceRounding" TEXT NOT NULL DEFAULT 'none',
    "discountOrder" TEXT NOT NULL DEFAULT 'line_then_global',
    "defaultMarginWarningPercent" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "criticalMarginPercent" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "defaultTaxIncluded" BOOLEAN NOT NULL DEFAULT false,
    "fxSensitivityPointsJson" TEXT NOT NULL DEFAULT '[-10,-5,0,5,10,15,20]',
    "exchangeRateProvider" TEXT NOT NULL DEFAULT 'manual_table',
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalcEngineSetting_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalcEngineSetting_branchId_key" ON "CalcEngineSetting"("branchId");

CREATE TABLE IF NOT EXISTS "PricingModelConfig" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "modelType" TEXT NOT NULL,
    "productId" TEXT,
    "inventoryItemId" TEXT,
    "bomId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "baseUnitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costMultiplier" DOUBLE PRECISION DEFAULT 1.35,
    "tierMode" TEXT DEFAULT 'volume',
    "minQuantity" DOUBLE PRECISION DEFAULT 1,
    "minDuration" DOUBLE PRECISION,
    "overtimeMultiplier" DOUBLE PRECISION DEFAULT 1.5,
    "weekendMultiplier" DOUBLE PRECISION DEFAULT 2.0,
    "overageThresholdDays" INTEGER,
    "overageExtraPercent" DOUBLE PRECISION DEFAULT 0,
    "wasteFactorPercent" DOUBLE PRECISION DEFAULT 0,
    "defaultTaxRateId" TEXT,
    "defaultWithholdingRateId" TEXT,
    "configJson" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "branchId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PricingModelConfig_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PricingModelConfig_code_key" ON "PricingModelConfig"("code");
CREATE INDEX IF NOT EXISTS "PricingModelConfig_modelType_isActive_idx" ON "PricingModelConfig"("modelType", "isActive");
CREATE INDEX IF NOT EXISTS "PricingModelConfig_productId_idx" ON "PricingModelConfig"("productId");
CREATE INDEX IF NOT EXISTS "PricingModelConfig_inventoryItemId_idx" ON "PricingModelConfig"("inventoryItemId");

CREATE TABLE IF NOT EXISTS "PriceTier" (
    "id" TEXT NOT NULL,
    "pricingModelConfigId" TEXT,
    "tierGroupCode" TEXT NOT NULL,
    "name" TEXT,
    "minQty" DOUBLE PRECISION NOT NULL,
    "maxQty" DOUBLE PRECISION,
    "unitPrice" DOUBLE PRECISION,
    "discountPercent" DOUBLE PRECISION,
    "mode" TEXT NOT NULL DEFAULT 'volume',
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PriceTier_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PriceTier_pricingModelConfigId_fkey" FOREIGN KEY ("pricingModelConfigId") REFERENCES "PricingModelConfig"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "PriceTier_tierGroupCode_sortOrder_idx" ON "PriceTier"("tierGroupCode", "sortOrder");
CREATE INDEX IF NOT EXISTS "PriceTier_pricingModelConfigId_idx" ON "PriceTier"("pricingModelConfigId");

CREATE TABLE IF NOT EXISTS "RateCard" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "roleTitle" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Genel',
    "billingUnit" TEXT NOT NULL DEFAULT 'day',
    "standardRate" DOUBLE PRECISION NOT NULL,
    "overtimeRate" DOUBLE PRECISION,
    "weekendRate" DOUBLE PRECISION,
    "overtimeMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.5,
    "weekendMultiplier" DOUBLE PRECISION NOT NULL DEFAULT 2.0,
    "minDuration" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "overageThresholdDays" INTEGER,
    "overageExtraPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RateCard_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "RateCard_code_key" ON "RateCard"("code");
CREATE INDEX IF NOT EXISTS "RateCard_category_isActive_idx" ON "RateCard"("category", "isActive");

CREATE TABLE IF NOT EXISTS "UnitOfMeasure" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "dimension" TEXT NOT NULL,
    "isBaseUnit" BOOLEAN NOT NULL DEFAULT false,
    "factorToBase" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnitOfMeasure_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UnitOfMeasure_code_key" ON "UnitOfMeasure"("code");
CREATE INDEX IF NOT EXISTS "UnitOfMeasure_dimension_isActive_idx" ON "UnitOfMeasure"("dimension", "isActive");

CREATE TABLE IF NOT EXISTS "UnitOfMeasureConversion" (
    "id" TEXT NOT NULL,
    "fromUnitCode" TEXT NOT NULL,
    "toUnitCode" TEXT NOT NULL,
    "multiplier" DOUBLE PRECISION NOT NULL,
    "offset" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UnitOfMeasureConversion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "UnitOfMeasureConversion_fromUnitCode_toUnitCode_key" ON "UnitOfMeasureConversion"("fromUnitCode", "toUnitCode");

CREATE TABLE IF NOT EXISTS "Bundle" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'Genel',
    "pricingMode" TEXT NOT NULL DEFAULT 'discount_percent',
    "fixedPrice" DOUBLE PRECISION,
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "distributionMethod" TEXT NOT NULL DEFAULT 'proportional_price',
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bundle_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Bundle_code_key" ON "Bundle"("code");
CREATE INDEX IF NOT EXISTS "Bundle_category_isActive_idx" ON "Bundle"("category", "isActive");

CREATE TABLE IF NOT EXISTS "BundleItem" (
    "id" TEXT NOT NULL,
    "bundleId" TEXT NOT NULL,
    "productId" TEXT,
    "inventoryItemId" TEXT,
    "name" TEXT NOT NULL,
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitCode" TEXT NOT NULL DEFAULT 'ADET',
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "defaultSelected" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BundleItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "BundleItem_bundleId_fkey" FOREIGN KEY ("bundleId") REFERENCES "Bundle"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "BundleItem_bundleId_sortOrder_idx" ON "BundleItem"("bundleId", "sortOrder");

CREATE TABLE IF NOT EXISTS "SubscriptionPlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'starter',
    "description" TEXT,
    "billingPeriod" TEXT NOT NULL DEFAULT 'monthly',
    "customPeriodMonths" INTEGER,
    "recurringPrice" DOUBLE PRECISION NOT NULL,
    "recurringCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "setupFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "setupCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "trialDays" INTEGER NOT NULL DEFAULT 0,
    "firstPeriodDiscountPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "includedSeats" INTEGER NOT NULL DEFAULT 1,
    "extraSeatPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "extraSeatCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "assumedMonthlyChurnPct" DOUBLE PRECISION NOT NULL DEFAULT 3.5,
    "assumedLifetimeMonths" INTEGER NOT NULL DEFAULT 24,
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "featuresJson" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SubscriptionPlan_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "SubscriptionPlan_code_key" ON "SubscriptionPlan"("code");
CREATE INDEX IF NOT EXISTS "SubscriptionPlan_tier_isActive_idx" ON "SubscriptionPlan"("tier", "isActive");

CREATE TABLE IF NOT EXISTS "CostComponent" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "layer" TEXT NOT NULL,
    "subCategory" TEXT,
    "valueType" TEXT NOT NULL DEFAULT 'fixed',
    "value" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "formula" TEXT,
    "percentBase" TEXT NOT NULL DEFAULT 'sales_net',
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CostComponent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CostComponent_code_key" ON "CostComponent"("code");
CREATE INDEX IF NOT EXISTS "CostComponent_layer_isActive_idx" ON "CostComponent"("layer", "isActive");

CREATE TABLE IF NOT EXISTS "TaxRate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "taxType" TEXT NOT NULL DEFAULT 'KDV',
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaxRate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TaxRate_code_key" ON "TaxRate"("code");
CREATE INDEX IF NOT EXISTS "TaxRate_taxType_isActive_effectiveFrom_idx" ON "TaxRate"("taxType", "isActive", "effectiveFrom");

CREATE TABLE IF NOT EXISTS "WithholdingRate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "numerator" INTEGER NOT NULL,
    "denominator" INTEGER NOT NULL DEFAULT 10,
    "ratePercent" DOUBLE PRECISION NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isSample" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WithholdingRate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "WithholdingRate_code_key" ON "WithholdingRate"("code");
CREATE INDEX IF NOT EXISTS "WithholdingRate_isActive_effectiveFrom_idx" ON "WithholdingRate"("isActive", "effectiveFrom");

CREATE TABLE IF NOT EXISTS "ExchangeRate" (
    "id" TEXT NOT NULL,
    "baseCurrency" TEXT NOT NULL,
    "quoteCurrency" TEXT NOT NULL DEFAULT 'TRY',
    "rate" DOUBLE PRECISION NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "providerName" TEXT NOT NULL DEFAULT 'manual_table',
    "sourceType" TEXT NOT NULL DEFAULT 'manual',
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ExchangeRate_baseCurrency_quoteCurrency_effectiveDate_key" ON "ExchangeRate"("baseCurrency", "quoteCurrency", "effectiveDate");
CREATE INDEX IF NOT EXISTS "ExchangeRate_baseCurrency_quoteCurrency_effectiveDate_idx" ON "ExchangeRate"("baseCurrency", "quoteCurrency", "effectiveDate");

CREATE TABLE IF NOT EXISTS "CalcVariable" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'global',
    "scopeId" TEXT,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "valueType" TEXT NOT NULL DEFAULT 'number',
    "numericValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "formulaExpression" TEXT,
    "unit" TEXT,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalcVariable_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "CalcVariable_scope_scopeId_key_idx" ON "CalcVariable"("scope", "scopeId", "key");
CREATE INDEX IF NOT EXISTS "CalcVariable_key_isActive_idx" ON "CalcVariable"("key", "isActive");

CREATE TABLE IF NOT EXISTS "PricingRule" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "conflictResolution" TEXT NOT NULL DEFAULT 'stack',
    "conditionsJson" TEXT NOT NULL,
    "effectType" TEXT NOT NULL,
    "effectValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "effectCurrency" TEXT NOT NULL DEFAULT 'TRY',
    "effectiveFrom" TIMESTAMP(3),
    "effectiveTo" TIMESTAMP(3),
    "appliedCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PricingRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PricingRule_code_key" ON "PricingRule"("code");
CREATE INDEX IF NOT EXISTS "PricingRule_isActive_priority_idx" ON "PricingRule"("isActive", "priority");

CREATE TABLE IF NOT EXISTS "TemplateCategory" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TemplateCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TemplateCategory_code_key" ON "TemplateCategory"("code");

CREATE TABLE IF NOT EXISTS "CalcTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "categoryId" TEXT,
    "sector" TEXT NOT NULL DEFAULT 'Genel',
    "pricingModel" TEXT NOT NULL DEFAULT 'fixed',
    "currency" TEXT NOT NULL DEFAULT 'TRY',
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "publishedById" TEXT,
    "ownerUserId" TEXT,
    "branchId" TEXT,
    "defaultLinesJson" TEXT NOT NULL DEFAULT '[]',
    "defaultCostComponentsJson" TEXT NOT NULL DEFAULT '[]',
    "defaultVariablesJson" TEXT NOT NULL DEFAULT '[]',
    "formulasJson" TEXT NOT NULL DEFAULT '{}',
    "roundingConfigJson" TEXT,
    "notes" TEXT,
    "usageCount" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalcTemplate_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CalcTemplate_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TemplateCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "CalcTemplate_code_key" ON "CalcTemplate"("code");
CREATE INDEX IF NOT EXISTS "CalcTemplate_categoryId_isActive_idx" ON "CalcTemplate"("categoryId", "isActive");
CREATE INDEX IF NOT EXISTS "CalcTemplate_pricingModel_isActive_idx" ON "CalcTemplate"("pricingModel", "isActive");
CREATE INDEX IF NOT EXISTS "CalcTemplate_isPublic_ownerUserId_idx" ON "CalcTemplate"("isPublic", "ownerUserId");

CREATE TABLE IF NOT EXISTS "QuestionnaireForm" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "QuestionnaireForm_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "QuestionnaireForm_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CalcTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "QuestionnaireForm_code_key" ON "QuestionnaireForm"("code");
CREATE INDEX IF NOT EXISTS "QuestionnaireForm_templateId_isActive_idx" ON "QuestionnaireForm"("templateId", "isActive");

CREATE TABLE IF NOT EXISTS "Question" (
    "id" TEXT NOT NULL,
    "formId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "helpText" TEXT,
    "questionType" TEXT NOT NULL,
    "variableKey" TEXT NOT NULL,
    "optionsJson" TEXT,
    "conditionalLogicJson" TEXT,
    "lineMappingJson" TEXT,
    "unit" TEXT,
    "minValue" DOUBLE PRECISION,
    "maxValue" DOUBLE PRECISION,
    "defaultValue" TEXT,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Question_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Question_formId_fkey" FOREIGN KEY ("formId") REFERENCES "QuestionnaireForm"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Question_formId_sortOrder_idx" ON "Question"("formId", "sortOrder");

CREATE TABLE IF NOT EXISTS "CalcLine" (
    "id" TEXT NOT NULL,
    "calculationId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "lineType" TEXT NOT NULL DEFAULT 'item',
    "name" TEXT NOT NULL,
    "description" TEXT,
    "productId" TEXT,
    "inventoryItemId" TEXT,
    "bomId" TEXT,
    "pricingModelConfigId" TEXT,
    "rateCardId" TEXT,
    "bundleId" TEXT,
    "subscriptionPlanId" TEXT,
    "pricingModel" TEXT NOT NULL DEFAULT 'fixed',
    "quantity" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "unitCode" TEXT NOT NULL DEFAULT 'ADET',
    "targetUnitCode" TEXT,
    "unitConversionFactor" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "width" DOUBLE PRECISION,
    "length" DOUBLE PRECISION,
    "height" DOUBLE PRECISION,
    "wasteFactorPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "duration" DOUBLE PRECISION,
    "durationUnit" TEXT,
    "overtimeHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "weekendHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "teamSize" INTEGER NOT NULL DEFAULT 1,
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unitCost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "costCurrency" TEXT NOT NULL DEFAULT 'TRY',
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "taxRateId" TEXT,
    "taxRatePercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "withholdingRateId" TEXT,
    "withholdingNumerator" INTEGER,
    "withholdingDenominator" INTEGER,
    "formulaExpression" TEXT,
    "isOptional" BOOLEAN NOT NULL DEFAULT false,
    "isSelected" BOOLEAN NOT NULL DEFAULT true,
    "lineNetAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineDiscountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineTaxAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineWithholdingAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineGrossAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineCostTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineProfit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "lineMarginPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metadataJson" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CalcLine_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CalcLine_calculationId_fkey" FOREIGN KEY ("calculationId") REFERENCES "CalculationHistory"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "CalcLine_calculationId_sortOrder_idx" ON "CalcLine"("calculationId", "sortOrder");
