-- Hesaplama ve Teklif Motoru v2 — Parça 1 Rollback
-- Yalnızca Parça 1 ile eklenen yeni tabloları ve CalculationHistory v2 ek kolonlarını kaldırır.
-- Eski v1 CalculationHistory verilerine dokunmaz.

DROP TABLE IF EXISTS "CalcLine";
DROP TABLE IF EXISTS "Question";
DROP TABLE IF EXISTS "QuestionnaireForm";
DROP TABLE IF EXISTS "CalcTemplate";
DROP TABLE IF EXISTS "TemplateCategory";
DROP TABLE IF EXISTS "PricingRule";
DROP TABLE IF EXISTS "CalcVariable";
DROP TABLE IF EXISTS "ExchangeRate";
DROP TABLE IF EXISTS "WithholdingRate";
DROP TABLE IF EXISTS "TaxRate";
DROP TABLE IF EXISTS "CostComponent";
DROP TABLE IF EXISTS "SubscriptionPlan";
DROP TABLE IF EXISTS "BundleItem";
DROP TABLE IF EXISTS "Bundle";
DROP TABLE IF EXISTS "UnitOfMeasureConversion";
DROP TABLE IF EXISTS "UnitOfMeasure";
DROP TABLE IF EXISTS "RateCard";
DROP TABLE IF EXISTS "PriceTier";
DROP TABLE IF EXISTS "PricingModelConfig";
DROP TABLE IF EXISTS "CalcEngineSetting";

DROP INDEX IF EXISTS "CalculationHistory_status_idx";
DROP INDEX IF EXISTS "CalculationHistory_templateId_idx";
DROP INDEX IF EXISTS "CalculationHistory_customerId_idx";
DROP INDEX IF EXISTS "CalculationHistory_userId_createdAt_idx";

ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "updatedAt";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "notes";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "calculationResultJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "calculationInputJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "questionnaireAnswersJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "variablesSnapshotJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "costBreakdownJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "appliedRulesJson";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "taxIncluded";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "isFirstOrder";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "campaignCode";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "marginWarning";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "markupPercent";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "marginPercent";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "netProfit";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "grossProfit";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "grandTotal";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "withholdingAmount";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "taxAmount";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "discountAmount";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "subtotalAmount";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "versionNo";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "templateId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "status";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "branchId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "orderId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "leadId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "customerId";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "exchangeRateDate";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "exchangeRate";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "costCurrency";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "currency";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "pricingModel";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "title";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "code";
ALTER TABLE "CalculationHistory" DROP COLUMN IF EXISTS "schemaVersion";
