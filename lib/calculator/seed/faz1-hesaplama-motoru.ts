/**
 * Hesaplama ve Teklif Motoru v2 — Parça 1 Demo Seed Modülü
 *
 * KURALLAR:
 * - Mevcut `lib/logistics/seed/framework.ts` demo kilidi, yedekleme ve bütünlük doğrulamasını kullanır.
 * - Mevcut demo müşteri, ürün, stok, BOM, sipariş ve kullanıcı kayıtlarına bağlanır; kopya üretmez.
 * - Tüm tarihler Aralık 2026 civarıdır.
 * - Tamamen idempotent ve geri alınabilir (rollback).
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import {
  runCalculationEngine,
  type CalcLineInput,
  type CostComponentInput,
  type EngineCalculationInput,
  type ExchangeRateEntry,
  type PricingRuleInput,
  type UnitConversionEntry,
} from "@/lib/calculator/engine"

const SEED_PREFIX = "hsp2-"
const BASE_TS = "2026-12-08T10:00:00.000Z"

function ensureCollection(db: Record<string, any[]>, key: string): any[] {
  if (!Array.isArray(db[key])) db[key] = []
  return db[key]
}

function upsertIdempotent(
  db: Record<string, any[]>,
  collection: string,
  records: any[],
  inserted: Record<string, number>,
  skipped: { count: number }
) {
  const list = ensureCollection(db, collection)
  const existingIds = new Set(list.map((r) => String(r?.id ?? "")))
  let count = 0
  for (const rec of records) {
    if (existingIds.has(String(rec.id))) {
      skipped.count++
      continue
    }
    list.push(rec)
    existingIds.add(String(rec.id))
    count++
  }
  inserted[collection] = (inserted[collection] || 0) + count
}

function build30DayExchangeRates() {
  const rows: any[] = []
  const startDate = new Date("2026-11-09T09:00:00.000Z")
  // Gerçekçi Aralık 2026 civarı kur serisi (30 gün)
  for (let d = 0; d < 30; d++) {
    const dt = new Date(startDate.getTime() + d * 86400000)
    const isoDay = dt.toISOString().slice(0, 10)
    const usd = Number((34.85 + d * 0.022 + Math.sin(d * 0.6) * 0.08).toFixed(4))
    const eur = Number((37.45 + d * 0.025 + Math.cos(d * 0.5) * 0.09).toFixed(4))
    rows.push({
      id: `${SEED_PREFIX}fx-usd-${isoDay}`,
      baseCurrency: "USD",
      quoteCurrency: "TRY",
      rate: usd,
      effectiveDate: dt.toISOString(),
      providerName: "manual_table",
      sourceType: "manual",
      notes: "Günlük manuel demo kur kaydı",
      isActive: true,
      createdAt: dt.toISOString(),
      updatedAt: dt.toISOString(),
    })
    rows.push({
      id: `${SEED_PREFIX}fx-eur-${isoDay}`,
      baseCurrency: "EUR",
      quoteCurrency: "TRY",
      rate: eur,
      effectiveDate: dt.toISOString(),
      providerName: "manual_table",
      sourceType: "manual",
      notes: "Günlük manuel demo kur kaydı",
      isActive: true,
      createdAt: dt.toISOString(),
      updatedAt: dt.toISOString(),
    })
    if (d % 5 === 0 || d === 29) {
      const gbp = Number((44.2 + d * 0.03 + Math.sin(d * 0.4) * 0.1).toFixed(4))
      rows.push({
        id: `${SEED_PREFIX}fx-gbp-${isoDay}`,
        baseCurrency: "GBP",
        quoteCurrency: "TRY",
        rate: gbp,
        effectiveDate: dt.toISOString(),
        providerName: "manual_table",
        sourceType: "manual",
        notes: "Periyodik manuel demo kur kaydı",
        isActive: true,
        createdAt: dt.toISOString(),
        updatedAt: dt.toISOString(),
      })
    }
  }
  return rows
}

const COLLECTIONS_TOUCHED = [
  "calcEngineSetting",
  "taxRate",
  "withholdingRate",
  "exchangeRate",
  "unitOfMeasure",
  "unitOfMeasureConversion",
  "costComponent",
  "calcVariable",
  "pricingRule",
  "pricingModelConfig",
  "priceTier",
  "rateCard",
  "bundle",
  "bundleItem",
  "subscriptionPlan",
  "templateCategory",
  "calcTemplate",
  "questionnaireForm",
  "question",
  "calculationHistory",
  "calcLine",
] as const

export const faz1HesaplamaMotoruSeedModule: LogisticsSeedModule = {
  moduleKey: "hesaplama-v2-parca1",
  phase: 1,
  seededIdsByCollection: {},
  seededIdPrefixes: [SEED_PREFIX],

  seed(db: Record<string, any[]>) {
    const inserted: Record<string, number> = {}
    const skipped = { count: 0 }

    // Mevcut demo kullanıcı ve şubeyi bul (kopya üretme!)
    const adminUser =
      (db.user || []).find((u: any) => u.id === "user-admin") ||
      (db.user || []).find((u: any) => u.id === "local-debug-user") ||
      (db.user || [])[0]
    const ownerUserId = adminUser?.id || "user-admin"
    const branchId = (db.branch || [])[0]?.id || "local-debug-branch"

    const existingCustomers: any[] = db.customer || []
    const existingLeads: any[] = db.lead || []
    const existingProducts: any[] = db.product || []
    const existingInventory: any[] = db.inventoryItem || []
    const existingBoms: any[] = db.bomHeader || []

    const custId = (idx: number) => existingCustomers[idx % Math.max(1, existingCustomers.length)]?.id ?? null
    const custSeg = (idx: number) => existingCustomers[idx % Math.max(1, existingCustomers.length)]?.segment ?? null
    const leadId = (idx: number) => existingLeads[idx % Math.max(1, existingLeads.length)]?.id ?? null
    const prodId = (idx: number) => existingProducts[idx % Math.max(1, existingProducts.length)]?.id ?? null
    const invId = (idx: number) => existingInventory[idx % Math.max(1, existingInventory.length)]?.id ?? null
    const bomId0 = existingBoms[0]?.id ?? null

    // 1. Motor Ayarları
    upsertIdempotent(
      db,
      "calcEngineSetting",
      [
        {
          id: `${SEED_PREFIX}setting-default`,
          branchId: null,
          defaultCurrency: "TRY",
          roundingMode: "half_up",
          roundingPoint: "line",
          defaultPriceRounding: "none",
          discountOrder: "line_then_global",
          defaultMarginWarningPercent: 18,
          criticalMarginPercent: 5,
          defaultTaxIncluded: false,
          fxSensitivityPointsJson: JSON.stringify([-10, -5, 0, 5, 10, 15, 20]),
          exchangeRateProvider: "manual_table",
          updatedById: ownerUserId,
          createdAt: BASE_TS,
          updatedAt: BASE_TS,
        },
      ],
      inserted,
      skipped
    )

    // 2. KDV & Tevkifat Örnek Oran Tabloları (isSample: true)
    const taxRates = [
      { id: `${SEED_PREFIX}tax-0`, code: "KDV0", name: "İstisna / %0 (Örnek)", rate: 0, taxType: "KDV", effectiveFrom: "2026-01-01T00:00:00.000Z", isDefault: false, isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}tax-1`, code: "KDV1", name: "İndirimli %1 (Örnek)", rate: 1, taxType: "KDV", effectiveFrom: "2026-01-01T00:00:00.000Z", isDefault: false, isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}tax-10`, code: "KDV10", name: "İndirimli %10 (Örnek)", rate: 10, taxType: "KDV", effectiveFrom: "2026-01-01T00:00:00.000Z", isDefault: false, isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}tax-20`, code: "KDV20", name: "Genel %20 (Örnek)", rate: 20, taxType: "KDV", effectiveFrom: "2026-01-01T00:00:00.000Z", isDefault: true, isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "taxRate", taxRates, inserted, skipped)

    const withholdingRates = [
      { id: `${SEED_PREFIX}wh-2-10`, code: "TEV-2-10", name: "2/10 Tevkifat (Örnek)", numerator: 2, denominator: 10, ratePercent: 20, effectiveFrom: "2026-01-01T00:00:00.000Z", isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}wh-3-10`, code: "TEV-3-10", name: "3/10 Tevkifat (Örnek)", numerator: 3, denominator: 10, ratePercent: 30, effectiveFrom: "2026-01-01T00:00:00.000Z", isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}wh-4-10`, code: "TEV-4-10", name: "4/10 Yapım İşleri (Örnek)", numerator: 4, denominator: 10, ratePercent: 40, effectiveFrom: "2026-01-01T00:00:00.000Z", isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}wh-5-10`, code: "TEV-5-10", name: "5/10 Hizmet / Lojistik (Örnek)", numerator: 5, denominator: 10, ratePercent: 50, effectiveFrom: "2026-01-01T00:00:00.000Z", isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}wh-9-10`, code: "TEV-9-10", name: "9/10 İşgücü / Danışmanlık (Örnek)", numerator: 9, denominator: 10, ratePercent: 90, effectiveFrom: "2026-01-01T00:00:00.000Z", isSample: true, notes: "Örnek oran; mali müşavirinizle doğrulayın.", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "withholdingRate", withholdingRates, inserted, skipped)

    // 3. 30 Günlük Kur Geçmişi (USD, EUR, GBP -> TRY)
    const fxRows = build30DayExchangeRates()
    upsertIdempotent(db, "exchangeRate", fxRows, inserted, skipped)

    // 4. Ölçü Birimleri & Dönüşümler
    const units = [
      { id: `${SEED_PREFIX}u-adet`, code: "ADET", name: "Adet", symbol: "ad.", dimension: "count", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-paket`, code: "PAKET", name: "Paket", symbol: "pkt", dimension: "count", isBaseUnit: false, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-m`, code: "M", name: "Metre", symbol: "m", dimension: "length", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-cm`, code: "CM", name: "Santimetre", symbol: "cm", dimension: "length", isBaseUnit: false, factorToBase: 0.01, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-mm`, code: "MM", name: "Milimetre", symbol: "mm", dimension: "length", isBaseUnit: false, factorToBase: 0.001, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-m2`, code: "M2", name: "Metrekare", symbol: "m²", dimension: "area", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-cm2`, code: "CM2", name: "Santimetrekare", symbol: "cm²", dimension: "area", isBaseUnit: false, factorToBase: 0.0001, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-m3`, code: "M3", name: "Metreküp", symbol: "m³", dimension: "volume", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-kg`, code: "KG", name: "Kilogram", symbol: "kg", dimension: "weight", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-gr`, code: "GR", name: "Gram", symbol: "g", dimension: "weight", isBaseUnit: false, factorToBase: 0.001, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-ton`, code: "TON", name: "Ton", symbol: "t", dimension: "weight", isBaseUnit: false, factorToBase: 1000, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-saat`, code: "SAAT", name: "Saat", symbol: "sa", dimension: "time", isBaseUnit: true, factorToBase: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}u-gun`, code: "GUN", name: "İş Günü (8 Saat)", symbol: "gün", dimension: "time", isBaseUnit: false, factorToBase: 8, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "unitOfMeasure", units, inserted, skipped)

    const uomConversions = [
      { id: `${SEED_PREFIX}uc-cm-m`, fromUnitCode: "CM", toUnitCode: "M", multiplier: 0.01, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-mm-m`, fromUnitCode: "MM", toUnitCode: "M", multiplier: 0.001, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-cm2-m2`, fromUnitCode: "CM2", toUnitCode: "M2", multiplier: 0.0001, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-gr-kg`, fromUnitCode: "GR", toUnitCode: "KG", multiplier: 0.001, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-ton-kg`, fromUnitCode: "TON", toUnitCode: "KG", multiplier: 1000, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-gun-saat`, fromUnitCode: "GUN", toUnitCode: "SAAT", multiplier: 8, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}uc-saat-gun`, fromUnitCode: "SAAT", toUnitCode: "GUN", multiplier: 0.125, offset: 0, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "unitOfMeasureConversion", uomConversions, inserted, skipped)

    // 5. Maliyet Katmanı Hazır Kalemleri
    const costComponents = [
      { id: `${SEED_PREFIX}cc-ambalaj`, code: "COST-AMB", name: "Koruyucu Ambalaj & Paketleme", layer: "direct", subCategory: "packaging", valueType: "formula", value: 0, formula: "MAX(150; direkt_maliyet * 0.03)", percentBase: "direct_cost", currency: "TRY", isDefault: false, sortOrder: 1, notes: "En az 150 ₺ veya direkt maliyetin %3'ü", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-iscilik`, code: "COST-OPR", name: "Operasyon & Kalite Kontrol İşçiliği", layer: "labor", subCategory: "operations", valueType: "percent", value: 8, formula: null, percentBase: "direct_cost", currency: "TRY", isDefault: true, sortOrder: 2, notes: "Direkt maliyet üzerinden %8 işçilik", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-genel`, code: "COST-GNG", name: "Genel Yönetim & Ofis Gider Payı", layer: "overhead", subCategory: "overhead", valueType: "percent", value: 6, formula: null, percentBase: "subtotal_cost", currency: "TRY", isDefault: true, sortOrder: 3, notes: "Ara maliyet üzerinden %6 genel gider", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-odeme`, code: "COST-POS", name: "Ödeme Altyapısı / Sanal POS Komisyonu", layer: "sales_distribution", subCategory: "payment_gateway", valueType: "percent", value: 2.4, formula: null, percentBase: "sales_gross", currency: "TRY", isDefault: true, sortOrder: 4, notes: "Tahsilat brüt tutarı üzerinden %2,4", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-satis-kom`, code: "COST-KOM", name: "Satış Temsilcisi / Kanal Komisyonu", layer: "sales_distribution", subCategory: "commission", valueType: "percent", value: 4, formula: null, percentBase: "sales_net", currency: "TRY", isDefault: false, sortOrder: 5, notes: "Net satış üzerinden %4 komisyon", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-pazarlama`, code: "COST-PAZ", name: "Dijital Pazarlama & Müşteri Kazanım Payı", layer: "sales_distribution", subCategory: "marketing", valueType: "percent", value: 3, formula: null, percentBase: "sales_net", currency: "TRY", isDefault: false, sortOrder: 6, notes: "Net satış üzerinden %3 pazarlama payı", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-kargo`, code: "COST-KRG", name: "İç Lojistik / Sevkiyat Maliyeti", layer: "sales_distribution", subCategory: "shipping", valueType: "fixed", value: 650, formula: null, percentBase: "sales_net", currency: "TRY", isDefault: false, sortOrder: 7, notes: "Sabit şehir içi sevkiyat maliyeti", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cc-risk`, code: "COST-RSK", name: "Proje Garanti & Öngörülemeyen Risk Karşılığı", layer: "other", subCategory: "contingency", valueType: "percent", value: 2, formula: null, percentBase: "direct_cost", currency: "TRY", isDefault: false, sortOrder: 8, notes: "Beklenmeyen gider rezervi", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "costComponent", costComponents, inserted, skipped)

    // 6. 14 Değişken (Kapsamlı & Geçerlilik Tarihli; 2 tanesi formüllü)
    const variables = [
      { id: `${SEED_PREFIX}var-fire`, scope: "global", scopeId: null, key: "fire_orani", label: "Standart Fire / Artık Oranı", description: "Kesim, baskı ve üretim fire yüzdesi", valueType: "percent", numericValue: 8, formulaExpression: null, unit: "%", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-seyahat`, scope: "global", scopeId: null, key: "seyahat_gundelik", label: "Saha Ekibi Günlük Harcırah", description: "Şehir dışı görevlendirme kişi/gün", valueType: "currency", numericValue: 1250, formulaExpression: null, unit: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-ek-malz`, scope: "global", scopeId: null, key: "ek_malzeme_orani", label: "Sarf & Ek Malzeme Payı", description: "Vida, yapıştırıcı, kablo vb. sarf yüzdesi", valueType: "percent", numericValue: 5, formulaExpression: null, unit: "%", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-iscilik`, scope: "global", scopeId: null, key: "iscilik_katsayisi", label: "Zorluk / İşçilik Katsayısı", description: "Standart montaj ve işçilik çarpanı", valueType: "number", numericValue: 1.15, formulaExpression: null, unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-bolge-ist`, scope: "global", scopeId: null, key: "bolge_katsayisi_ist", label: "İstanbul Bölge Katsayısı", description: "Lojistik ve saha maliyet çarpanı (İstanbul)", valueType: "number", numericValue: 1.1, formulaExpression: null, unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-bolge-ana`, scope: "global", scopeId: null, key: "bolge_katsayisi_ana", label: "Anadolu Bölge Katsayısı", description: "Şehir dışı saha katsayısı", valueType: "number", numericValue: 1.22, formulaExpression: null, unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-gece`, scope: "global", scopeId: null, key: "gece_mesai_carpani", label: "Gece / AVM İçi Çalışma Çarpanı", description: "Mesai dışı uygulama çarpanı", valueType: "number", numericValue: 1.35, formulaExpression: null, unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-risk`, scope: "global", scopeId: null, key: "risk_tamponu", label: "Teklif Risk Tamponu", description: "Uzun vadeli projelerde risk payı", valueType: "percent", numericValue: 4, formulaExpression: null, unit: "%", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-nakliye`, scope: "global", scopeId: null, key: "nakliye_km_birim", label: "Km Başına Nakliye Maliyeti", description: "Ticari araç km birim gideri", valueType: "currency", numericValue: 28, formulaExpression: null, unit: "TRY/km", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-paket`, scope: "global", scopeId: null, key: "paketleme_birim", label: "Birim Paketleme Gideri", description: "Koli/palet başına standart paketleme", valueType: "currency", numericValue: 45, formulaExpression: null, unit: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-kur-tampon`, scope: "global", scopeId: null, key: "kur_tamponu", label: "Döviz Kur Dalgalanma Tamponu", description: "İthal girdili tekliflerde koruma payı", valueType: "percent", numericValue: 3.5, formulaExpression: null, unit: "%", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-sprint`, scope: "template", scopeId: `${SEED_PREFIX}tmpl-ajans-sprint`, key: "sprint_gun_sayisi", label: "Standart Ajans Sprint Süresi", description: "2 haftalık sprint iş günü adedi", valueType: "number", numericValue: 10, formulaExpression: null, unit: "gün", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-efektif-fire`, scope: "global", scopeId: null, key: "efektif_fire_carpani", label: "Efektif Fire + Sarf Çarpanı", description: "Fire ve ek malzeme toplam çarpanı (formül)", valueType: "formula", numericValue: 0, formulaExpression: "1 + (fire_orani + ek_malzeme_orani) / 100", unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}var-op-carpan`, scope: "global", scopeId: null, key: "toplam_operasyon_katsayisi", label: "Bileşik Saha Operasyon Çarpanı", description: "İşçilik × Bölge × Risk tamponu (formül)", valueType: "formula", numericValue: 0, formulaExpression: "YUVARLA(iscilik_katsayisi * bolge_katsayisi_ist * (1 + risk_tamponu / 100); 3)", unit: "×", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "calcVariable", variables, inserted, skipped)

    // 7. 7 Fiyat Kuralı
    const rules = [
      { id: `${SEED_PREFIX}rule-vip-high`, code: "KRL-VIP250", name: "250.000 ₺ Üzeri Kurumsal Proje İndirimi (%10)", description: "Yüksek hacimli kurumsal tekliflerde özel iskonto", priority: 10, conflictResolution: "best_for_customer", conditionsJson: JSON.stringify({ customerSegments: ["A"], minSubtotal: 250000 }), effectType: "discount_percent", effectValue: 10, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: "2027-06-30T23:59:59.000Z", appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-seg-a`, code: "KRL-SEGA6", name: "A Segmenti Müşteri Sadakat İndirimi (%6)", description: "A segmenti mevcut müşterilere otomatik indirim", priority: 20, conflictResolution: "best_for_customer", conditionsJson: JSON.stringify({ customerSegments: ["A"] }), effectType: "discount_percent", effectValue: 6, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: null, appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-aralik26`, code: "KRL-ARALIK26", name: "Aralık 2026 Yıl Sonu Kampanyası (%12)", description: "ARALIK2026 kampanya kodu girildiğinde uygulanır", priority: 15, conflictResolution: "best_for_customer", conditionsJson: JSON.stringify({ campaignCode: "ARALIK2026" }), effectType: "discount_percent", effectValue: 12, effectCurrency: "TRY", effectiveFrom: "2026-11-15T00:00:00.000Z", effectiveTo: "2026-12-31T23:59:59.000Z", appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-first-order`, code: "KRL-ILK10", name: "İlk Sipariş Hoş Geldin İndirimi (%10)", description: "İlk kez sipariş veren yeni müşterilere münhasır indirim", priority: 5, conflictResolution: "exclusive", conditionsJson: JSON.stringify({ firstOrderOnly: true }), effectType: "discount_percent", effectValue: 10, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: null, appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-bulk-qty`, code: "KRL-TOPTAN5", name: "100+ Adet Yüksek Hacim Ek İndirimi (%5)", description: "Toplam miktar 100 ve üzeri olduğunda birleşir", priority: 30, conflictResolution: "stack", conditionsJson: JSON.stringify({ minQuantity: 100 }), effectType: "discount_percent", effectValue: 5, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: null, appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-free-ship`, code: "KRL-KARGO0", name: "40.000 ₺ Üzeri Ücretsiz Kargo / Sevkiyat", description: "40.000 ₺ üstü siparişlerde kargo bedelini sıfırlar", priority: 40, conflictResolution: "stack", conditionsJson: JSON.stringify({ minSubtotal: 40000 }), effectType: "free_shipping", effectValue: 0, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: null, appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rule-express`, code: "KRL-ACIL8", name: "Ekspres Teslimat Öncelik Ek Ücreti (%8)", description: "ACIL24 kampanya/öncelik koduyla hızlı üretim ek ücreti", priority: 50, conflictResolution: "stack", conditionsJson: JSON.stringify({ campaignCode: "ACIL24" }), effectType: "surcharge_percent", effectValue: 8, effectCurrency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", effectiveTo: null, appliedCount: 0, isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "pricingRule", rules, inserted, skipped)

    // 8. Kademe Tabloları (PriceTier + PricingModelConfig)
    const modelConfigs = [
      { id: `${SEED_PREFIX}pmc-brosur`, code: "PMC-BROSUR", name: "Kuşe Broşür Kademeli Baskı Modeli", description: "Adet arttıkça birim fiyat düşen kademeli model", modelType: "tiered", productId: prodId(0), inventoryItemId: null, bomId: null, currency: "TRY", baseUnitPrice: 1850, costMultiplier: 1.5, tierMode: "volume", minQuantity: 1, isActive: true, branchId, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pmc-usb`, code: "PMC-USB", name: "Logo Baskılı Metal USB Dilimli Fiyatlama", description: "Dilimli yüzde indirimli kurumsal promosyon kademesi", modelType: "tiered", productId: prodId(4), inventoryItemId: null, bomId: null, currency: "TRY", baseUnitPrice: 4200, costMultiplier: 1.45, tierMode: "graduated", minQuantity: 1, isActive: true, branchId, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pmc-bom-arj`, code: "PMC-BOM-ARJ", name: "VIP Seramik Aranjman BOM Maliyet+Katsayı", description: "Güncel üretim BOM maliyetinden otomatik fiyat hesaplar", modelType: "cost_plus", productId: null, inventoryItemId: invId(0), bomId: bomId0, currency: "TRY", baseUnitPrice: 0, costMultiplier: 1.65, tierMode: null, minQuantity: 1, isActive: true, branchId, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "pricingModelConfig", modelConfigs, inserted, skipped)

    const priceTiers = [
      { id: `${SEED_PREFIX}pt-b1`, pricingModelConfigId: `${SEED_PREFIX}pmc-brosur`, tierGroupCode: "BASKI-KADEME", name: "1–9 Paket", minQty: 1, maxQty: 9, unitPrice: 1850, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-b2`, pricingModelConfigId: `${SEED_PREFIX}pmc-brosur`, tierGroupCode: "BASKI-KADEME", name: "10–49 Paket", minQty: 10, maxQty: 49, unitPrice: 1580, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 2, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-b3`, pricingModelConfigId: `${SEED_PREFIX}pmc-brosur`, tierGroupCode: "BASKI-KADEME", name: "50–199 Paket", minQty: 50, maxQty: 199, unitPrice: 1340, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 3, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-b4`, pricingModelConfigId: `${SEED_PREFIX}pmc-brosur`, tierGroupCode: "BASKI-KADEME", name: "200+ Paket", minQty: 200, maxQty: null, unitPrice: 1180, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 4, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-u1`, pricingModelConfigId: `${SEED_PREFIX}pmc-usb`, tierGroupCode: "PROMOSYON-DILIM", name: "1–9 Paket (Liste)", minQty: 1, maxQty: 9, unitPrice: null, discountPercent: 0, mode: "graduated", currency: "TRY", sortOrder: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-u2`, pricingModelConfigId: `${SEED_PREFIX}pmc-usb`, tierGroupCode: "PROMOSYON-DILIM", name: "10–29 Paket (%12 İnd.)", minQty: 10, maxQty: 29, unitPrice: null, discountPercent: 12, mode: "graduated", currency: "TRY", sortOrder: 2, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-u3`, pricingModelConfigId: `${SEED_PREFIX}pmc-usb`, tierGroupCode: "PROMOSYON-DILIM", name: "30+ Paket (%22 İnd.)", minQty: 30, maxQty: null, unitPrice: null, discountPercent: 22, mode: "graduated", currency: "TRY", sortOrder: 3, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-k1`, pricingModelConfigId: null, tierGroupCode: "TEKSTIL-TOPTAN", name: "1–24 Adet", minQty: 1, maxQty: 24, unitPrice: 480, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-k2`, pricingModelConfigId: null, tierGroupCode: "TEKSTIL-TOPTAN", name: "25–99 Adet", minQty: 25, maxQty: 99, unitPrice: 410, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 2, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}pt-k3`, pricingModelConfigId: null, tierGroupCode: "TEKSTIL-TOPTAN", name: "100+ Adet", minQty: 100, maxQty: null, unitPrice: 355, discountPercent: null, mode: "volume", currency: "TRY", sortOrder: 3, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "priceTier", priceTiers, inserted, skipped)

    // 9. Tarife Kartları (RateCard)
    const rateCards = [
      { id: `${SEED_PREFIX}rc-dev-sr`, code: "TRF-DEV-SR", name: "Kıdemli Yazılım Mimarı", roleTitle: "Senior Software Architect", category: "Yazılım & Ajans", billingUnit: "man_day", standardRate: 14500, overtimeRate: 21750, weekendRate: 29000, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 5, overageThresholdDays: 15, overageExtraPercent: 15, costRate: 7200, currency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rc-uiux`, code: "TRF-UIUX", name: "Ürün & Arayüz Tasarımcısı", roleTitle: "UI/UX Designer", category: "Yazılım & Ajans", billingUnit: "day", standardRate: 9800, overtimeRate: 14700, weekendRate: 19600, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 3, overageThresholdDays: 10, overageExtraPercent: 10, costRate: 4800, currency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rc-saha`, code: "TRF-SAHA", name: "Saha Montaj & Uygulama Ekibi", roleTitle: "Montaj Teknisyeni", category: "Saha & İnşaat", billingUnit: "day", standardRate: 6400, overtimeRate: 9600, weekendRate: 12800, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 2, overageThresholdDays: 7, overageExtraPercent: 20, costRate: 3400, currency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rc-danisman`, code: "TRF-DAN", name: "ERP Süreç & Maliyet Danışmanı", roleTitle: "Principal Consultant", category: "Danışmanlık", billingUnit: "hour", standardRate: 2400, overtimeRate: 3600, weekendRate: 4800, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 4, overageThresholdDays: null, overageExtraPercent: 0, costRate: 1100, currency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rc-eu-arch`, code: "TRF-EU-ARCH", name: "Global Danışmanlık (EUR Tarife)", roleTitle: "Lead Solutions Engineer", category: "İhracat / Global", billingUnit: "man_day", standardRate: 580, overtimeRate: 870, weekendRate: 1160, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 5, overageThresholdDays: 12, overageExtraPercent: 15, costRate: 260, currency: "EUR", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}rc-otomasyon`, code: "TRF-OTO", name: "Üretim Otomasyon & PLC Teknisyeni", roleTitle: "Automation Engineer", category: "Üretim & Bakım", billingUnit: "hour", standardRate: 1950, overtimeRate: 2925, weekendRate: 3900, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 4, overageThresholdDays: 5, overageExtraPercent: 12, costRate: 980, currency: "TRY", effectiveFrom: "2026-01-01T00:00:00.000Z", isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "rateCard", rateCards, inserted, skipped)

    // 10. 5 Paket / Bundle + BundleItem
    const bundles = [
      { id: `${SEED_PREFIX}bnd-lansman`, code: "PKT-LANSMAN", name: "Kurumsal Marka Lansman Paketi", description: "Broşür, kartvizit, roll-up ve opsiyonel USB promosyon seti", category: "Kurumsal Baskı", pricingMode: "discount_percent", fixedPrice: null, discountPercent: 15, discountAmount: 0, distributionMethod: "proportional_price", currency: "TRY", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}bnd-magaza`, code: "PKT-MAGAZA", name: "Yeni Şube Açılış & Tabela Paketi", description: "Işıklı pleksi kutu harf tabela, cam giydirme ve yönlendirme levhaları", category: "Tabela & Reklam", pricingMode: "fixed_price", fixedPrice: 84000, discountPercent: 0, discountAmount: 0, distributionMethod: "proportional_price", currency: "TRY", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}bnd-etkinlik`, code: "PKT-ETKINLIK", name: "VIP Kurumsal Etkinlik & Aranjman Paketi", description: "Protokol masası aranjmanları, fuaye dekoru ve opsiyonel sahne süsleme", category: "Etkinlik & Dekor", pricingMode: "discount_amount", fixedPrice: null, discountPercent: 0, discountAmount: 6500, distributionMethod: "proportional_cost", currency: "TRY", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}bnd-eticaret`, code: "PKT-ETICARET", name: "E-Ticaret Hızlı Başlangıç Paketi", description: "Mağaza kurulumu, ERP entegrasyonu, ürün fotoğraf çekimi ve eğitim", category: "Dijital Ajans", pricingMode: "fixed_price", fixedPrice: 125000, discountPercent: 0, discountAmount: 0, distributionMethod: "proportional_price", currency: "TRY", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}bnd-bakim`, code: "PKT-BAKIM", name: "Yıllık Tesis & Ekipman Bakım Paketi", description: "4 periyodik bakım ziyareti, acil müdahale ve yedek parça kiti", category: "Bakım & Servis", pricingMode: "discount_percent", fixedPrice: null, discountPercent: 12, discountAmount: 0, distributionMethod: "equal", currency: "TRY", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "bundle", bundles, inserted, skipped)

    const bundleItems = [
      { id: `${SEED_PREFIX}bi-1`, bundleId: `${SEED_PREFIX}bnd-lansman`, productId: prodId(0), inventoryItemId: null, name: "Kuşe Kağıt Broşür (1000 Adet)", quantity: 5, unitCode: "PAKET", unitPrice: 1850, unitCost: 920, isOptional: false, defaultSelected: true, sortOrder: 1, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-2`, bundleId: `${SEED_PREFIX}bnd-lansman`, productId: prodId(1), inventoryItemId: null, name: "Kabartma Laklı Kartvizit (1000 Adet)", quantity: 4, unitCode: "KUTU", unitPrice: 650, unitCost: 290, isOptional: false, defaultSelected: true, sortOrder: 2, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-3`, bundleId: `${SEED_PREFIX}bnd-lansman`, productId: prodId(2), inventoryItemId: null, name: "Roll-up Banner (85x200 cm)", quantity: 4, unitCode: "ADET", unitPrice: 1950, unitCost: 980, isOptional: false, defaultSelected: true, sortOrder: 3, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-4`, bundleId: `${SEED_PREFIX}bnd-lansman`, productId: prodId(4), inventoryItemId: null, name: "Logo Baskılı Metal USB 32GB (100 Adet)", quantity: 1, unitCode: "PAKET", unitPrice: 18500, unitCost: 11200, isOptional: true, defaultSelected: true, sortOrder: 4, createdAt: BASE_TS },

      { id: `${SEED_PREFIX}bi-5`, bundleId: `${SEED_PREFIX}bnd-magaza`, productId: prodId(3), inventoryItemId: null, name: "Işıklı Pleksi Kutu Harf Tabela", quantity: 8, unitCode: "M", unitPrice: 7800, unitCost: 4200, isOptional: false, defaultSelected: true, sortOrder: 1, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-6`, bundleId: `${SEED_PREFIX}bnd-magaza`, productId: null, inventoryItemId: null, name: "Vitrin Folyo & Kumlama Uygulaması", quantity: 22, unitCode: "M2", unitPrice: 950, unitCost: 470, isOptional: false, defaultSelected: true, sortOrder: 2, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-7`, bundleId: `${SEED_PREFIX}bnd-magaza`, productId: null, inventoryItemId: null, name: "Gece Montaj & Vinç Hizmeti (Opsiyonel)", quantity: 1, unitCode: "ADET", unitPrice: 14500, unitCost: 8500, isOptional: true, defaultSelected: true, sortOrder: 3, createdAt: BASE_TS },

      { id: `${SEED_PREFIX}bi-8`, bundleId: `${SEED_PREFIX}bnd-etkinlik`, productId: null, inventoryItemId: invId(0), name: "Ekvator Kırmızı Gül Protokol Buketleri", quantity: 30, unitCode: "DEMET", unitPrice: 650, unitCost: 250, isOptional: false, defaultSelected: true, sortOrder: 1, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-9`, bundleId: `${SEED_PREFIX}bnd-etkinlik`, productId: null, inventoryItemId: invId(2), name: "Mat Antrasit Seramik Vazo Seti", quantity: 20, unitCode: "ADET", unitPrice: 480, unitCost: 180, isOptional: false, defaultSelected: true, sortOrder: 2, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-10`, bundleId: `${SEED_PREFIX}bnd-etkinlik`, productId: null, inventoryItemId: invId(4), name: "Mor Phalaenopsis Orkide Karşılama", quantity: 12, unitCode: "SAKSI", unitPrice: 950, unitCost: 420, isOptional: true, defaultSelected: true, sortOrder: 3, createdAt: BASE_TS },

      { id: `${SEED_PREFIX}bi-11`, bundleId: `${SEED_PREFIX}bnd-eticaret`, productId: null, inventoryItemId: null, name: "E-Ticaret Arayüz & Ödeme Kurulumu", quantity: 1, unitCode: "PAKET", unitPrice: 68000, unitCost: 34000, isOptional: false, defaultSelected: true, sortOrder: 1, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-12`, bundleId: `${SEED_PREFIX}bnd-eticaret`, productId: null, inventoryItemId: null, name: "ERP Stok & Sipariş Entegrasyonu", quantity: 1, unitCode: "PAKET", unitPrice: 48000, unitCost: 22000, isOptional: false, defaultSelected: true, sortOrder: 2, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-13`, bundleId: `${SEED_PREFIX}bnd-eticaret`, productId: null, inventoryItemId: null, name: "Stüdyo Ürün Çekimi (50 SKU)", quantity: 1, unitCode: "PAKET", unitPrice: 28000, unitCost: 14500, isOptional: true, defaultSelected: true, sortOrder: 3, createdAt: BASE_TS },

      { id: `${SEED_PREFIX}bi-14`, bundleId: `${SEED_PREFIX}bnd-bakim`, productId: null, inventoryItemId: null, name: "3 Aylık Periyodik Önleyici Bakım", quantity: 4, unitCode: "ADET", unitPrice: 12500, unitCost: 6200, isOptional: false, defaultSelected: true, sortOrder: 1, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-15`, bundleId: `${SEED_PREFIX}bnd-bakim`, productId: null, inventoryItemId: null, name: "7/24 Acil Müdahale SLA Teminatı", quantity: 1, unitCode: "YIL", unitPrice: 24000, unitCost: 9000, isOptional: false, defaultSelected: true, sortOrder: 2, createdAt: BASE_TS },
      { id: `${SEED_PREFIX}bi-16`, bundleId: `${SEED_PREFIX}bnd-bakim`, productId: null, inventoryItemId: null, name: "Kritik Yedek Parça Kiti", quantity: 1, unitCode: "SET", unitPrice: 16000, unitCost: 9800, isOptional: true, defaultSelected: false, sortOrder: 3, createdAt: BASE_TS },
    ]
    upsertIdempotent(db, "bundleItem", bundleItems, inserted, skipped)

    // 11. 3 Abonelik Planı (Başlangıç / Profesyonel / Kurumsal)
    const subscriptionPlans = [
      { id: `${SEED_PREFIX}sub-starter`, code: "SUB-START", name: "Başlangıç Bulut ERP Planı", tier: "starter", description: "Küçük ekipler için temel stok, teklif ve müşteri yönetimi", billingPeriod: "monthly", customPeriodMonths: null, recurringPrice: 4900, recurringCost: 1150, setupFee: 4500, setupCost: 1800, trialDays: 14, firstPeriodDiscountPct: 20, includedSeats: 5, extraSeatPrice: 450, extraSeatCost: 95, assumedMonthlyChurnPct: 4.5, assumedLifetimeMonths: 24, currency: "TRY", featuresJson: JSON.stringify(["5 Kullanıcı", "Temel Raporlama", "E-Posta Destek"]), isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}sub-pro`, code: "SUB-PRO", name: "Profesyonel Büyüme Planı", tier: "professional", description: "Çok şubeli işletmeler için tam otomasyon, CRM ve kural motoru", billingPeriod: "monthly", customPeriodMonths: null, recurringPrice: 12900, recurringCost: 2600, setupFee: 12000, setupCost: 4200, trialDays: 14, firstPeriodDiscountPct: 10, includedSeats: 15, extraSeatPrice: 550, extraSeatCost: 110, assumedMonthlyChurnPct: 2.8, assumedLifetimeMonths: 36, currency: "TRY", featuresJson: JSON.stringify(["15 Kullanıcı", "Çoklu Şube", "API & Webhooks", "Öncelikli Destek"]), isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}sub-ent`, code: "SUB-ENT", name: "Kurumsal Yıllık Lisans Planı", tier: "enterprise", description: "Özel SLA, adanmış sunucu, ERP + WMS + Üretim tam paket", billingPeriod: "yearly", customPeriodMonths: null, recurringPrice: 288000, recurringCost: 54000, setupFee: 45000, setupCost: 18000, trialDays: 30, firstPeriodDiscountPct: 5, includedSeats: 50, extraSeatPrice: 4800, extraSeatCost: 950, assumedMonthlyChurnPct: 1.5, assumedLifetimeMonths: 48, currency: "TRY", featuresJson: JSON.stringify(["50 Kullanıcı", "99.9% SLA", "Özel Müşteri Yöneticisi", "Yerinde Eğitim"]), isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "subscriptionPlan", subscriptionPlans, inserted, skipped)

    // 12. Şablon Kategorileri + 10 Sektör Şablonu + 5 Soru Formu
    const categories = [
      { id: `${SEED_PREFIX}cat-hizmet`, code: "CAT-HIZMET", name: "Hizmet & Danışmanlık", description: "Teklif, bakım ve profesyonel hizmet şablonları", icon: "briefcase", sortOrder: 1, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cat-urun`, code: "CAT-URUN", name: "Ürün & Toptan Ticaret", description: "Kademeli satış, ürün maliyeti ve paket fiyatlama", icon: "package", sortOrder: 2, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cat-insaat`, code: "CAT-INSAAT", name: "İnşaat, Metraj & Reklam", description: "m² / m³ / kg ölçü, fire ve montaj şablonları", icon: "ruler", sortOrder: 3, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cat-ajans`, code: "CAT-AJANS", name: "Ajans & Yazılım Projeleri", description: "Sprint, adam-gün ve ekip zaman bazlı projeler", icon: "clock", sortOrder: 4, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cat-uretim`, code: "CAT-URETIM", name: "Üretim & BOM Maliyet", description: "BOM reçete maliyeti + katsayı fiyatlama", icon: "factory", sortOrder: 5, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}cat-abonelik`, code: "CAT-ABONELIK", name: "Abonelik & SaaS", description: "MRR, ARR, kurulum ve LTV analizi", icon: "repeat", sortOrder: 6, isActive: true, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "templateCategory", categories, inserted, skipped)

    const templates = [
      {
        id: `${SEED_PREFIX}tmpl-hizmet-teklif`,
        code: "SBL-HIZMET-01",
        name: "Kurumsal Hizmet & Bakım Teklifi",
        description: "Sabit birim fiyatlı kurumsal danışmanlık, kurulum ve periyodik hizmet teklifi.",
        categoryId: `${SEED_PREFIX}cat-hizmet`,
        sector: "Hizmet & Danışmanlık",
        pricingModel: "fixed",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          { name: "Süreç Analizi ve Kurulum Hizmeti", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 38000, unitCost: 17500, taxRatePercent: 20, isSelected: true },
          { name: "Kullanıcı Eğitimi ve Dokümantasyon", pricingModel: "fixed", quantity: 3, unitCode: "GUN", unitPrice: 8500, unitCost: 3900, taxRatePercent: 20, isSelected: true },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-GNG", name: "Genel Yönetim Payı", layer: "overhead", valueType: "percent", value: 6, percentBase: "subtotal_cost", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "seyahat_gundelik", value: 1250 }]),
        formulasJson: JSON.stringify({ saha_harcirah: "gun_sayisi * seyahat_gundelik" }),
        usageCount: 14,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-urun-kademeli`,
        code: "SBL-URUN-KAD",
        name: "Ürün Maliyet & Kademeli Toptan Fiyatlama",
        description: "Adet kademelerine göre tüm miktara veya dilimli fiyatlanan ürün teklifi.",
        categoryId: `${SEED_PREFIX}cat-urun`,
        sector: "Toptan & Baskı",
        pricingModel: "tiered",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Kuşe Kağıt Broşür (A4 Çift Yön, 1000 Adet)",
            productId: prodId(0),
            pricingModel: "tiered",
            quantity: 35,
            unitCode: "PAKET",
            unitPrice: 1850,
            unitCost: 890,
            taxRatePercent: 20,
            tierMode: "volume",
            tiers: [
              { name: "1–9 Paket", minQty: 1, maxQty: 9, unitPrice: 1850 },
              { name: "10–49 Paket", minQty: 10, maxQty: 49, unitPrice: 1580 },
              { name: "50+ Paket", minQty: 50, maxQty: null, unitPrice: 1340 },
            ],
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-AMB", name: "Ambalaj & Paketleme", layer: "direct", valueType: "formula", value: 0, formula: "MAX(150; direkt_maliyet * 0.03)", currency: "TRY" },
          { code: "COST-POS", name: "Ödeme Komisyonu", layer: "sales_distribution", valueType: "percent", value: 2.4, percentBase: "sales_gross", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "fire_orani", value: 8 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 19,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-proje-iscilik`,
        code: "SBL-PROJE-ISC",
        name: "Proje & Saha İşçilik Hesabı",
        description: "Ekip sayısı, gün/saat tarifesi, fazla mesai, hafta sonu ve süre aşımı kurallı saha teklifi.",
        categoryId: `${SEED_PREFIX}cat-hizmet`,
        sector: "Saha & Montaj",
        pricingModel: "time_based",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Saha Montaj & Uygulama Ekibi",
            rateCardId: `${SEED_PREFIX}rc-saha`,
            pricingModel: "time_based",
            quantity: 9,
            duration: 9,
            teamSize: 3,
            overtimeHours: 2,
            weekendHours: 1,
            unitCode: "GUN",
            unitPrice: 6400,
            unitCost: 3400,
            taxRatePercent: 20,
            rateCard: { billingUnit: "day", standardRate: 6400, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 2, overageThresholdDays: 7, overageExtraPercent: 20, costRate: 3400 },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-OPR", name: "Saha Harcırah & Konaklama", layer: "labor", valueType: "formula", value: 0, formula: "miktar * seyahat_gundelik", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "seyahat_gundelik", value: 1250 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 11,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-paket-lansman`,
        code: "SBL-PKT-LANSMAN",
        name: "Paket / Bundle Fiyatlama Şablonu",
        description: "Seçmeli kalemli ve indirim dağıtımlı kurumsal marka lansman paketi.",
        categoryId: `${SEED_PREFIX}cat-urun`,
        sector: "Pazarlama & Kurumsal",
        pricingModel: "bundle",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Kurumsal Marka Lansman Paketi",
            bundleId: `${SEED_PREFIX}bnd-lansman`,
            pricingModel: "bundle",
            quantity: 1,
            unitCode: "PAKET",
            unitPrice: 0,
            unitCost: 0,
            taxRatePercent: 20,
            bundle: {
              id: `${SEED_PREFIX}bnd-lansman`,
              name: "Kurumsal Marka Lansman Paketi",
              pricingMode: "discount_percent",
              discountPercent: 15,
              distributionMethod: "proportional_price",
              items: [
                { name: "Kuşe Kağıt Broşür (1000 Adet)", quantity: 5, unitPrice: 1850, unitCost: 920, isOptional: false, isSelected: true },
                { name: "Kabartma Laklı Kartvizit (1000 Adet)", quantity: 4, unitPrice: 650, unitCost: 290, isOptional: false, isSelected: true },
                { name: "Roll-up Banner (85x200 cm)", quantity: 4, unitPrice: 1950, unitCost: 980, isOptional: false, isSelected: true },
                { name: "Logo Baskılı Metal USB 32GB (100 Adet)", quantity: 1, unitPrice: 18500, unitCost: 11200, isOptional: true, isSelected: true },
              ],
            },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([]),
        defaultVariablesJson: JSON.stringify([]),
        formulasJson: JSON.stringify({}),
        usageCount: 16,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-insaat-metraj`,
        code: "SBL-INSAAT-M2",
        name: "İnşaat & Tadilat Metraj Bazlı Teklif",
        description: "Alan/hacim ölçü girişi, fire katsayısı, kat bazlı işçilik ve dikey keşif anketi içerir.",
        categoryId: `${SEED_PREFIX}cat-insaat`,
        sector: "İnşaat & Yapı",
        pricingModel: "dimension_based",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Dış Cephe Isı Yalıtım & Kaplama",
            pricingModel: "dimension_based",
            quantity: 1,
            unitCode: "M2",
            unitPrice: 1180,
            unitCost: 680,
            taxRatePercent: 20,
            withholdingRateId: `${SEED_PREFIX}wh-4-10`,
            withholdingNumerator: 4,
            withholdingDenominator: 10,
            dimension: { mode: "area", width: 24, length: 12, height: 0, inputUnitCode: "M2", targetUnitCode: "M2", wasteFactorPercent: 10, minQuantity: 50 },
            isSelected: true,
          },
          {
            name: "Şap & Zemin Dökümü (Hacim m³)",
            pricingModel: "dimension_based",
            quantity: 1,
            unitCode: "M3",
            unitPrice: 3650,
            unitCost: 2250,
            taxRatePercent: 20,
            dimension: { mode: "volume", width: 20, length: 15, height: 0.12, inputUnitCode: "M3", targetUnitCode: "M3", wasteFactorPercent: 6, minQuantity: 5 },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-OPR", name: "Şantiye İşçilik & Denetim", layer: "labor", valueType: "percent", value: 12, percentBase: "direct_cost", currency: "TRY" },
          { code: "COST-RSK", name: "Şantiye Risk Karşılığı", layer: "other", valueType: "percent", value: 4, percentBase: "direct_cost", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "fire_orani", value: 10 }, { key: "iscilik_katsayisi", value: 1.15 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 23,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-ajans-sprint`,
        code: "SBL-AJANS-SPR",
        name: "Dijital Ajans Sprint / Adam-Gün Teklifi",
        description: "Yazılım mimarı ve UI/UX tasarımcı sprint günleri + süre aşımı kuralı + keşif anketi.",
        categoryId: `${SEED_PREFIX}cat-ajans`,
        sector: "Dijital Ajans & Yazılım",
        pricingModel: "time_based",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Kıdemli Yazılım Mimarı — Sprint Geliştirme",
            rateCardId: `${SEED_PREFIX}rc-dev-sr`,
            pricingModel: "time_based",
            quantity: 10,
            duration: 10,
            teamSize: 2,
            overtimeHours: 0,
            weekendHours: 0,
            unitCode: "GUN",
            unitPrice: 14500,
            unitCost: 7200,
            taxRatePercent: 20,
            rateCard: { billingUnit: "man_day", standardRate: 14500, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 5, overageThresholdDays: 15, overageExtraPercent: 15, costRate: 7200 },
            isSelected: true,
          },
          {
            name: "Ürün & Arayüz Tasarımcısı (UI/UX)",
            rateCardId: `${SEED_PREFIX}rc-uiux`,
            pricingModel: "time_based",
            quantity: 6,
            duration: 6,
            teamSize: 1,
            overtimeHours: 0,
            weekendHours: 0,
            unitCode: "GUN",
            unitPrice: 9800,
            unitCost: 4800,
            taxRatePercent: 20,
            rateCard: { billingUnit: "day", standardRate: 9800, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 3, overageThresholdDays: 10, overageExtraPercent: 10, costRate: 4800 },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-GNG", name: "Ajans Genel Gider Payı", layer: "overhead", valueType: "percent", value: 8, percentBase: "subtotal_cost", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "sprint_gun_sayisi", value: 10 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 27,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-uretim-bom`,
        code: "SBL-URETIM-BOM",
        name: "Üretim BOM Maliyet + Katsayı Şablonu",
        description: "Aktif üretim BOM reçetesinden canlı birim maliyet çekerek hedef katsayıyla fiyatlar.",
        categoryId: `${SEED_PREFIX}cat-uretim`,
        sector: "Üretim & İmalat",
        pricingModel: "cost_plus",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "VIP Seramik Aranjman Standart İmalat Reçetesi",
            bomId: bomId0,
            pricingModel: "cost_plus",
            quantity: 25,
            unitCode: "ADET",
            unitPrice: 0,
            unitCost: 720,
            costCurrency: "TRY",
            costMultiplier: 1.75,
            taxRatePercent: 20,
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-AMB", name: "Özel Kutu & Ambalaj", layer: "direct", valueType: "formula", value: 0, formula: "miktar * paketleme_birim", currency: "TRY" },
          { code: "COST-KRG", name: "Soğuk Zincir Sevkiyat", layer: "sales_distribution", valueType: "fixed", value: 1450, currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "paketleme_birim", value: 45 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 15,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-abonelik-saas`,
        code: "SBL-SAAS-SUB",
        name: "Abonelik / SaaS Lisans Planı Teklifi",
        description: "Aylık/yıllık abonelik, kurulum bedeli, ek kullanıcı, MRR/ARR ve LTV hesaplaması.",
        categoryId: `${SEED_PREFIX}cat-abonelik`,
        sector: "Yazılım & SaaS",
        pricingModel: "subscription",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Profesyonel Büyüme Planı",
            subscriptionPlanId: `${SEED_PREFIX}sub-pro`,
            pricingModel: "subscription",
            quantity: 1,
            unitCode: "ABONELİK",
            unitPrice: 12900,
            unitCost: 2600,
            taxRatePercent: 20,
            subscription: {
              id: `${SEED_PREFIX}sub-pro`,
              name: "Profesyonel Büyüme Planı",
              tier: "professional",
              billingPeriod: "monthly",
              recurringPrice: 12900,
              recurringCost: 2600,
              setupFee: 12000,
              setupCost: 4200,
              trialDays: 14,
              firstPeriodDiscountPct: 10,
              includedSeats: 15,
              seatCount: 22,
              extraSeatPrice: 550,
              extraSeatCost: 110,
              assumedMonthlyChurnPct: 2.8,
              assumedLifetimeMonths: 36,
            },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-POS", name: "Tahsilat Komisyonu", layer: "sales_distribution", valueType: "percent", value: 2.4, percentBase: "sales_gross", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([]),
        formulasJson: JSON.stringify({}),
        usageCount: 21,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-tabela-cephe`,
        code: "SBL-TABELA-M2",
        name: "Tabela & Cephe Giydirme Ölçü Hesabı",
        description: "Santimetrekare→metrekare dönüşümlü, fireli ve minimum alan tabanlı reklam teklifi.",
        categoryId: `${SEED_PREFIX}cat-insaat`,
        sector: "Açıkhava & Reklam",
        pricingModel: "dimension_based",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          {
            name: "Alüminyum Kompozit Cephe Giydirme (cm² → m²)",
            pricingModel: "dimension_based",
            quantity: 1,
            unitCode: "M2",
            unitPrice: 1650,
            unitCost: 890,
            taxRatePercent: 20,
            dimension: { mode: "area", width: 450, length: 220, inputUnitCode: "CM2", targetUnitCode: "M2", wasteFactorPercent: 12, minQuantity: 6 },
            isSelected: true,
          },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-KRG", name: "Vinç & Saha Nakliye", layer: "sales_distribution", valueType: "fixed", value: 3200, currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([{ key: "fire_orani", value: 12 }]),
        formulasJson: JSON.stringify({}),
        usageCount: 12,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${SEED_PREFIX}tmpl-karma-anahtar`,
        code: "SBL-KARMA-01",
        name: "Karma Kurumsal Anahtar Teslim Teklif",
        description: "Ürün + paket + kurulum işçiliği + yıllık abonelik kalemlerini tek teklifte birleştirir.",
        categoryId: `${SEED_PREFIX}cat-hizmet`,
        sector: "Genel Kurumsal",
        pricingModel: "mixed",
        currency: "TRY",
        isPublic: true,
        isSystem: true,
        publishedById: ownerUserId,
        ownerUserId,
        branchId,
        defaultLinesJson: JSON.stringify([
          { name: "Kurumsal Donanım & Ekipman (USD Maliyet)", pricingModel: "cost_plus", quantity: 5, unitCode: "ADET", unitPrice: 0, unitCost: 380, costCurrency: "USD", costMultiplier: 1.4, taxRatePercent: 20, isSelected: true },
          { name: "Saha Kurulum & Devreye Alma", rateCardId: `${SEED_PREFIX}rc-saha`, pricingModel: "time_based", quantity: 4, duration: 4, teamSize: 2, overtimeHours: 0, weekendHours: 0, unitCode: "GUN", unitPrice: 6400, unitCost: 3400, taxRatePercent: 20, rateCard: { billingUnit: "day", standardRate: 6400, minDuration: 2, costRate: 3400 }, isSelected: true },
        ]),
        defaultCostComponentsJson: JSON.stringify([
          { code: "COST-GNG", name: "Proje Yönetim Payı", layer: "overhead", valueType: "percent", value: 5, percentBase: "subtotal_cost", currency: "TRY" },
        ]),
        defaultVariablesJson: JSON.stringify([]),
        formulasJson: JSON.stringify({}),
        usageCount: 9,
        isActive: true,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
    ]
    upsertIdempotent(db, "calcTemplate", templates, inserted, skipped)

    // 13. 4 Dikey Soru Formu + Sorular (Koşullu Gösterim + Otomatik Satır Eşleme)
    const questionnaireForms = [
      { id: `${SEED_PREFIX}qf-insaat`, templateId: `${SEED_PREFIX}tmpl-insaat-metraj`, code: "ANK-INSAAT-01", name: "İnşaat & Tadilat Keşif Soru Formu", description: "Tesis alanı, kat sayısı, malzeme kalitesi ve iskele ihtiyacına göre metraj kalemlerini otomatik üretir.", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}qf-ajans`, templateId: `${SEED_PREFIX}tmpl-ajans-sprint`, code: "ANK-AJANS-01", name: "Dijital Ajans Proje Kapsam Anketi", description: "Sprint sayısı, ekip büyüklüğü ve ek tasarım modüllerine göre adam-gün satırlarını oluşturur.", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}qf-tabela`, templateId: `${SEED_PREFIX}tmpl-tabela-cephe`, code: "ANK-TABELA-01", name: "Cephe & Tabela Ölçü Keşif Formu", description: "Cephe en/boy ölçüleri, LED aydınlatma ve gece montaj koşuluna göre teklif kalemleri üretir.", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}qf-saas`, templateId: `${SEED_PREFIX}tmpl-abonelik-saas`, code: "ANK-SAAS-01", name: "Kurumsal SaaS İhtiyaç Belirleme Formu", description: "Kullanıcı adedi, şube sayısı ve veri aktarım gereksinimine göre lisans + kurulum kalemleri üretir.", isActive: true, createdById: ownerUserId, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "questionnaireForm", questionnaireForms, inserted, skipped)

    const questions = [
      // İnşaat anketi
      { id: `${SEED_PREFIX}q-ins-1`, formId: `${SEED_PREFIX}qf-insaat`, code: "INS_ALAN", label: "Uygulama Yapılacak Tesis Alanı (En × Boy)", helpText: "Metre cinsinden en ve boy girin; alan otomatik çarpılır.", questionType: "dimension", variableKey: "tesis_alan", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Ana Yüzey Uygulama & Kaplama", pricingModel: "fixed", unitCode: "M2", unitPrice: 1150, unitCost: 660, quantityFormula: "tesis_alan * (1 + fire_orani / 100)" }), unit: "m²", minValue: 10, maxValue: 50000, defaultValue: null, isRequired: true, sortOrder: 1, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-ins-2`, formId: `${SEED_PREFIX}qf-insaat`, code: "INS_KAT", label: "Bina / Cephe Kat Sayısı", helpText: "2 kat üzeri yapılarda iskele kurulum sorusu otomatik açılır.", questionType: "number", variableKey: "kat_sayisi", optionsJson: null, conditionalLogicJson: null, lineMappingJson: null, unit: "Kat", minValue: 1, maxValue: 40, defaultValue: "3", isRequired: true, sortOrder: 2, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-ins-3`, formId: `${SEED_PREFIX}qf-insaat`, code: "INS_MALZ", label: "Malzeme Kalite Sınıfı", helpText: "Seçilen sınıfa göre m² ek malzeme katsayısı uygulanır.", questionType: "select", variableKey: "kalite_carpani", optionsJson: JSON.stringify([{ value: "std", label: "Standart Sınıf (×1.0)", numericValue: 1 }, { value: "pro", label: "A+ Yalıtım Sınıfı (×1.25)", numericValue: 1.25 }, { value: "pre", label: "Mimari Premium Sınıf (×1.55)", numericValue: 1.55 }]), conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Kalite Sınıfı Ek Malzeme Farkı", pricingModel: "fixed", unitCode: "M2", unitPrice: 320, unitCost: 190, quantityFormula: "EĞER(kalite_carpani > 1; tesis_alan * (kalite_carpani - 1); 0)" }), unit: "×", minValue: null, maxValue: null, defaultValue: "pro", isRequired: true, sortOrder: 3, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-ins-4`, formId: `${SEED_PREFIX}qf-insaat`, code: "INS_ISKELE", label: "Güvenlikli Cephe İskelesi Kurulumu Gerekli mi?", helpText: "Yalnızca kat sayısı 1'den büyük olduğunda gösterilir.", questionType: "boolean", variableKey: "iskele_gerekli", optionsJson: null, conditionalLogicJson: JSON.stringify({ dependsOnKey: "kat_sayisi", operator: "gt", value: 1 }), lineMappingJson: JSON.stringify({ lineName: "Güvenlikli Cephe İskelesi Kurulum & Söküm", pricingModel: "fixed", unitCode: "KAT", unitPrice: 12500, unitCost: 7100, quantityFormula: "EĞER(iskele_gerekli == 1; kat_sayisi; 0)" }), unit: "Kat", minValue: null, maxValue: null, defaultValue: "true", isRequired: false, sortOrder: 4, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-ins-5`, formId: `${SEED_PREFIX}qf-insaat`, code: "INS_EK", label: "Ek Hizmetler (Çoklu Seçim)", helpText: "Moloz kaldırma, son temizlik ve şantiye sigortası seçebilirsiniz.", questionType: "multi_select", variableKey: "ek_hizmet_puan", optionsJson: JSON.stringify([{ value: "moloz", label: "Moloz Kaldırma & Nakliye (+1)", numericValue: 1 }, { value: "temizlik", label: "Teslim Sonrası İnce Temizlik (+1)", numericValue: 1 }, { value: "sigorta", label: "All-Risk Şantiye Sigortası (+2)", numericValue: 2 }]), conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Şantiye Ek Hizmet Paketleri", pricingModel: "fixed", unitCode: "BIRIM", unitPrice: 6800, unitCost: 3900, quantityFormula: "ek_hizmet_puan" }), unit: "Birim", minValue: null, maxValue: null, defaultValue: "moloz,temizlik", isRequired: false, sortOrder: 5, createdAt: BASE_TS, updatedAt: BASE_TS },

      // Ajans Sprint Anketi
      { id: `${SEED_PREFIX}q-aj-1`, formId: `${SEED_PREFIX}qf-ajans`, code: "AJ_SPRINT", label: "Planlanan Sprint Sayısı (Her Sprint = 10 İş Günü)", helpText: "Proje süresi sprint adedi üzerinden hesaplanır.", questionType: "number", variableKey: "sprint_adedi", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Kıdemli Yazılım Geliştirme Sprintleri", pricingModel: "fixed", unitCode: "GUN", unitPrice: 14500, unitCost: 7200, quantityFormula: "sprint_adedi * 10 * ekip_kisi" }), unit: "Sprint", minValue: 1, maxValue: 24, defaultValue: "2", isRequired: true, sortOrder: 1, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-aj-2`, formId: `${SEED_PREFIX}qf-ajans`, code: "AJ_EKIP", label: "Geliştirici Ekip Sayısı", helpText: "Aynı anda çalışacak geliştirici sayısı.", questionType: "number", variableKey: "ekip_kisi", optionsJson: null, conditionalLogicJson: null, lineMappingJson: null, unit: "Kişi", minValue: 1, maxValue: 15, defaultValue: "2", isRequired: true, sortOrder: 2, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-aj-3`, formId: `${SEED_PREFIX}qf-ajans`, code: "AJ_UX", label: "Özel UI/UX Tasarım Sistemi Dahil Edilsin mi?", helpText: "Figma tasarım sistemi ve prototipleme eklenir.", questionType: "boolean", variableKey: "ux_dahil", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "UI/UX Tasarım Sistemi & Prototip", pricingModel: "fixed", unitCode: "GUN", unitPrice: 9800, unitCost: 4800, quantityFormula: "EĞER(ux_dahil == 1; MAX(4; sprint_adedi * 3); 0)" }), unit: "Gün", minValue: null, maxValue: null, defaultValue: "true", isRequired: false, sortOrder: 3, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-aj-4`, formId: `${SEED_PREFIX}qf-ajans`, code: "AJ_QA", label: "Otomatik Test & Performans Denetimi", helpText: "Yalnızca 2 ve üzeri sprint projelerinde önerilir.", questionType: "boolean", variableKey: "qa_dahil", optionsJson: null, conditionalLogicJson: JSON.stringify({ dependsOnKey: "sprint_adedi", operator: "gte", value: 2 }), lineMappingJson: JSON.stringify({ lineName: "QA Test Otomasyonu & Güvenlik Taraması", pricingModel: "fixed", unitCode: "GUN", unitPrice: 8200, unitCost: 4100, quantityFormula: "EĞER(qa_dahil == 1; sprint_adedi * 2; 0)" }), unit: "Gün", minValue: null, maxValue: null, defaultValue: "true", isRequired: false, sortOrder: 4, createdAt: BASE_TS, updatedAt: BASE_TS },

      // Tabela Anketi
      { id: `${SEED_PREFIX}q-tb-1`, formId: `${SEED_PREFIX}qf-tabela`, code: "TB_OLCU", label: "Tabela / Cephe Ölçüsü (En × Boy, metre)", helpText: "Fire katsayısı otomatik eklenir.", questionType: "dimension", variableKey: "tabela_m2", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Kompozit Cephe & Kutu Harf Uygulaması", pricingModel: "fixed", unitCode: "M2", unitPrice: 1950, unitCost: 1050, quantityFormula: "MAX(4; tabela_m2 * (1 + fire_orani / 100))" }), unit: "m²", minValue: 1, maxValue: 2000, defaultValue: null, isRequired: true, sortOrder: 1, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-tb-2`, formId: `${SEED_PREFIX}qf-tabela`, code: "TB_LED", label: "LED İçten Aydınlatma Eklensin mi?", helpText: "Samsung/Osram modül LED + trafo kiti.", questionType: "boolean", variableKey: "led_var", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "LED Aydınlatma & Trafo Kiti", pricingModel: "fixed", unitCode: "M2", unitPrice: 680, unitCost: 340, quantityFormula: "EĞER(led_var == 1; tabela_m2; 0)" }), unit: "m²", minValue: null, maxValue: null, defaultValue: "true", isRequired: false, sortOrder: 2, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-tb-3`, formId: `${SEED_PREFIX}qf-tabela`, code: "TB_GECE", label: "AVM / Gece Mesaisi Montajı", helpText: "Gece çalışması gerekiyorsa mesai çarpanı uygulanır.", questionType: "boolean", variableKey: "gece_montaj", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Gece Vinçli Montaj Ekibi", pricingModel: "fixed", unitCode: "ADET", unitPrice: 11500, unitCost: 6200, quantityFormula: "EĞER(gece_montaj == 1; 1; 0)" }), unit: "Ekip", minValue: null, maxValue: null, defaultValue: "false", isRequired: false, sortOrder: 3, createdAt: BASE_TS, updatedAt: BASE_TS },

      // SaaS Anketi
      { id: `${SEED_PREFIX}q-ss-1`, formId: `${SEED_PREFIX}qf-saas`, code: "SS_USERS", label: "Toplam Aktif Kullanıcı Sayısı", helpText: "Kullanıcı sayısına göre aylık lisans bedeli belirlenir.", questionType: "number", variableKey: "kullanici_sayisi", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Bulut ERP Aylık Kullanıcı Lisansı", pricingModel: "fixed", unitCode: "KULLANICI", unitPrice: 650, unitCost: 135, quantityFormula: "MAX(5; kullanici_sayisi)" }), unit: "Kişi", minValue: 1, maxValue: 500, defaultValue: "20", isRequired: true, sortOrder: 1, createdAt: BASE_TS, updatedAt: BASE_TS },
      { id: `${SEED_PREFIX}q-ss-2`, formId: `${SEED_PREFIX}qf-saas`, code: "SS_MIG", label: "Eski Sistemden Veri Aktarımı Gerekli mi?", helpText: "Excel / SQL veri temizleme ve aktarım hizmeti.", questionType: "boolean", variableKey: "veri_aktarim", optionsJson: null, conditionalLogicJson: null, lineMappingJson: JSON.stringify({ lineName: "Tek Seferlik Veri Göçü & Kurulum", pricingModel: "fixed", unitCode: "PAKET", unitPrice: 18500, unitCost: 7500, quantityFormula: "EĞER(veri_aktarim == 1; 1; 0)" }), unit: "Paket", minValue: null, maxValue: null, defaultValue: "true", isRequired: false, sortOrder: 2, createdAt: BASE_TS, updatedAt: BASE_TS },
    ]
    upsertIdempotent(db, "question", questions, inserted, skipped)

    // 14. 22 Hazır Örnek Hesaplama (Motor üzerinden birebir hesaplanarak tutarlı yazılır!)
    const fxEntries: ExchangeRateEntry[] = fxRows.map((r) => ({
      baseCurrency: r.baseCurrency,
      quoteCurrency: r.quoteCurrency,
      rate: r.rate,
      effectiveDate: r.effectiveDate,
      providerName: r.providerName,
    }))
    const convEntries: UnitConversionEntry[] = uomConversions.map((c) => ({
      fromUnitCode: c.fromUnitCode,
      toUnitCode: c.toUnitCode,
      multiplier: c.multiplier,
    }))
    const ruleInputs: PricingRuleInput[] = rules.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      priority: r.priority,
      conflictResolution: r.conflictResolution as any,
      conditions: JSON.parse(r.conditionsJson),
      effectType: r.effectType as any,
      effectValue: r.effectValue,
      effectCurrency: r.effectCurrency,
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo,
      isActive: true,
    }))

    interface SeedCalcSpec {
      key: string
      code: string
      title: string
      daysAgo: number
      custIdx: number
      leadIdx?: number
      templateId?: string
      status: "draft" | "calculated" | "quoted" | "approved" | "archived"
      notes: string
      input: Omit<EngineCalculationInput, "exchangeRates" | "unitConversions" | "rules">
    }

    const stdCosts: CostComponentInput[] = [
      { code: "COST-OPR", name: "Operasyon İşçiliği", layer: "labor", valueType: "percent", value: 8, percentBase: "direct_cost", currency: "TRY" },
      { code: "COST-GNG", name: "Genel Gider Payı", layer: "overhead", valueType: "percent", value: 6, percentBase: "subtotal_cost", currency: "TRY" },
      { code: "COST-POS", name: "Ödeme Komisyonu", layer: "sales_distribution", valueType: "percent", value: 2.4, percentBase: "sales_gross", currency: "TRY" },
    ]

    const specs: SeedCalcSpec[] = [
      // 1. Sabit birim fiyat — yüksek kârlı kurumsal baskı
      {
        key: "01", code: "HSP-2026-1001", title: "Ziraat Bankası Yıllık Kurumsal Baskı Teklifi", daysAgo: 1, custIdx: 0, leadIdx: 0, templateId: `${SEED_PREFIX}tmpl-hizmet-teklif`, status: "approved",
        notes: "A segmenti kurumsal indirim + ücretsiz kargo kuralı uygulandı.",
        input: { pricingModel: "fixed", currency: "TRY", shippingAmount: 1800, customerSegment: custSeg(0), lines: [{ name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed", quantity: 30, unitCode: "PAKET", unitPrice: 1850, unitCost: 890, taxRatePercent: 20 }, { name: "Roll-up Banner (85x200)", productId: prodId(2), pricingModel: "fixed", quantity: 12, unitCode: "ADET", unitPrice: 1950, unitCost: 980, taxRatePercent: 20 }], costComponents: stdCosts },
      },
      // 2. Kademeli — Volume modu
      {
        key: "02", code: "HSP-2026-1002", title: "Çiçek Sepeti 65 Paket Kademeli Katalog Baskısı", daysAgo: 2, custIdx: 1, templateId: `${SEED_PREFIX}tmpl-urun-kademeli`, status: "quoted",
        notes: "50+ paket kademesi tüm miktara (volume) uygulandı.",
        input: { pricingModel: "tiered", currency: "TRY", customerSegment: custSeg(1), lines: [{ name: "Kuşe Kağıt Broşür Kademeli", productId: prodId(0), pricingModel: "tiered", quantity: 65, unitCode: "PAKET", unitPrice: 1850, unitCost: 840, taxRatePercent: 20, tierMode: "volume", tiers: [{ name: "1-9", minQty: 1, maxQty: 9, unitPrice: 1850 }, { name: "10-49", minQty: 10, maxQty: 49, unitPrice: 1580 }, { name: "50+", minQty: 50, maxQty: null, unitPrice: 1340 }] }], costComponents: stdCosts },
      },
      // 3. Kademeli — Graduated (dilimli) yüzde indirim
      {
        key: "03", code: "HSP-2026-1003", title: "Vodafone Dilimli Kurumsal USB Promosyon Siparişi", daysAgo: 3, custIdx: 2, templateId: `${SEED_PREFIX}tmpl-urun-kademeli`, status: "approved",
        notes: "45 paket dilimli (graduated) kademe fiyatlaması.",
        input: { pricingModel: "tiered", currency: "TRY", customerSegment: custSeg(2), lines: [{ name: "Logo Baskılı Metal USB 32GB", productId: prodId(4), pricingModel: "tiered", quantity: 45, unitCode: "PAKET", unitPrice: 4200, unitCost: 2350, taxRatePercent: 20, tierMode: "graduated", tiers: [{ name: "1-9", minQty: 1, maxQty: 9, discountPercent: 0 }, { name: "10-29", minQty: 10, maxQty: 29, discountPercent: 12 }, { name: "30+", minQty: 30, maxQty: null, discountPercent: 22 }] }], costComponents: stdCosts },
      },
      // 4. Zaman bazlı — Ajans Sprint + fazla mesai + aşım kuralı
      {
        key: "04", code: "HSP-2026-1004", title: "Garanti BBVA Mobil Portal 18 Günlük Sprint Projesi", daysAgo: 4, custIdx: 3, templateId: `${SEED_PREFIX}tmpl-ajans-sprint`, status: "approved",
        notes: "15 günü aşan 3 gün için %15 süre aşımı kuralı devreye girdi.",
        input: { pricingModel: "time_based", currency: "TRY", customerSegment: custSeg(3), lines: [{ name: "Kıdemli Yazılım Mimarı", rateCardId: `${SEED_PREFIX}rc-dev-sr`, pricingModel: "time_based", quantity: 18, duration: 18, teamSize: 2, overtimeHours: 2, weekendHours: 1, unitCode: "GUN", unitPrice: 14500, unitCost: 7200, taxRatePercent: 20, rateCard: { billingUnit: "man_day", standardRate: 14500, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 5, overageThresholdDays: 15, overageExtraPercent: 15, costRate: 7200 } }], costComponents: [stdCosts[1]] },
      },
      // 5. Alan bazlı — İnşaat cephe + 4/10 Tevkifat
      {
        key: "05", code: "HSP-2026-1005", title: "Koç Holding Lojistik Merkezi Cephe Yalıtım (Tevkifatlı)", daysAgo: 5, custIdx: 4, templateId: `${SEED_PREFIX}tmpl-insaat-metraj`, status: "quoted",
        notes: "4/10 yapım işleri tevkifat örneği ve %10 fire dahil.",
        input: { pricingModel: "dimension_based", currency: "TRY", customerSegment: custSeg(4), lines: [{ name: "Dış Cephe Isı Yalıtım & Kaplama", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 1220, unitCost: 690, taxRatePercent: 20, withholdingRateId: `${SEED_PREFIX}wh-4-10`, withholdingNumerator: 4, withholdingDenominator: 10, dimension: { mode: "area", width: 32, length: 14, inputUnitCode: "M2", targetUnitCode: "M2", wasteFactorPercent: 10, minQuantity: 50 } }], costComponents: stdCosts },
      },
      // 6. Hacim bazlı — İnşaat şap/beton (m³)
      {
        key: "06", code: "HSP-2026-1006", title: "Depo Zemin Beton & Epoksi Hacim Hesabı", daysAgo: 6, custIdx: 5, templateId: `${SEED_PREFIX}tmpl-insaat-metraj`, status: "calculated",
        notes: "30×18×0.15 m hacim + %8 fire.",
        input: { pricingModel: "dimension_based", currency: "TRY", lines: [{ name: "Endüstriyel Zemin Betonu (m³)", pricingModel: "dimension_based", quantity: 1, unitCode: "M3", unitPrice: 4100, unitCost: 2450, taxRatePercent: 20, dimension: { mode: "volume", width: 30, length: 18, height: 0.15, inputUnitCode: "M3", targetUnitCode: "M3", wasteFactorPercent: 8, minQuantity: 10 } }], costComponents: [stdCosts[0]] },
      },
      // 7. Paket / Bundle — İndirim dağıtımlı kurumsal lansman
      {
        key: "07", code: "HSP-2026-1007", title: "Kurumsal Marka Lansman Paketi (ARALIK2026 Kampanya)", daysAgo: 7, custIdx: 6, templateId: `${SEED_PREFIX}tmpl-paket-lansman`, status: "approved",
        notes: "ARALIK2026 kampanya kodu ve paket indirimi birlikte.",
        input: { pricingModel: "bundle", currency: "TRY", campaignCode: "ARALIK2026", lines: [{ name: "Kurumsal Marka Lansman Paketi", bundleId: `${SEED_PREFIX}bnd-lansman`, pricingModel: "bundle", quantity: 2, unitCode: "PAKET", unitPrice: 0, unitCost: 0, taxRatePercent: 20, bundle: { pricingMode: "discount_percent", discountPercent: 15, distributionMethod: "proportional_price", items: [{ name: "Kuşe Broşür", quantity: 5, unitPrice: 1850, unitCost: 920, isSelected: true }, { name: "Kartvizit", quantity: 4, unitPrice: 650, unitCost: 290, isSelected: true }, { name: "Roll-up", quantity: 4, unitPrice: 1950, unitCost: 980, isSelected: true }, { name: "Metal USB 32GB", quantity: 1, unitPrice: 18500, unitCost: 11200, isOptional: true, isSelected: true }] } }], costComponents: [stdCosts[2]] },
      },
      // 8. Abonelik — Profesyonel aylık plan (MRR/ARR/LTV)
      {
        key: "08", code: "HSP-2026-1008", title: "Bulut ERP Profesyonel Plan (25 Kullanıcı + Kurulum)", daysAgo: 8, custIdx: 7, leadIdx: 1, templateId: `${SEED_PREFIX}tmpl-abonelik-saas`, status: "quoted",
        notes: "15 dahil + 10 ek kullanıcı, ilk dönem %10 indirimli.",
        input: { pricingModel: "subscription", currency: "TRY", lines: [{ name: "Profesyonel Büyüme Planı", subscriptionPlanId: `${SEED_PREFIX}sub-pro`, pricingModel: "subscription", quantity: 1, unitCode: "ABONELİK", unitPrice: 12900, unitCost: 2600, taxRatePercent: 20, subscription: { tier: "professional", billingPeriod: "monthly", recurringPrice: 12900, recurringCost: 2600, setupFee: 12000, setupCost: 4200, trialDays: 14, firstPeriodDiscountPct: 10, includedSeats: 15, seatCount: 25, extraSeatPrice: 550, extraSeatCost: 110, assumedMonthlyChurnPct: 2.8, assumedLifetimeMonths: 36 } }], costComponents: [stdCosts[2]] },
      },
      // 9. Abonelik — Kurumsal yıllık lisans
      {
        key: "09", code: "HSP-2026-1009", title: "Kurumsal Yıllık ERP + WMS Lisans Teklifi (65 Kullanıcı)", daysAgo: 9, custIdx: 0, templateId: `${SEED_PREFIX}tmpl-abonelik-saas`, status: "approved",
        notes: "Yıllık peşin taahhütlü kurumsal abonelik.",
        input: { pricingModel: "subscription", currency: "TRY", customerSegment: "A", lines: [{ name: "Kurumsal Yıllık Lisans Planı", subscriptionPlanId: `${SEED_PREFIX}sub-ent`, pricingModel: "subscription", quantity: 1, unitCode: "YIL", unitPrice: 288000, unitCost: 54000, taxRatePercent: 20, subscription: { tier: "enterprise", billingPeriod: "yearly", recurringPrice: 288000, recurringCost: 54000, setupFee: 45000, setupCost: 18000, trialDays: 30, firstPeriodDiscountPct: 5, includedSeats: 50, seatCount: 65, extraSeatPrice: 4800, extraSeatCost: 950, assumedMonthlyChurnPct: 1.5, assumedLifetimeMonths: 48 } }], costComponents: [stdCosts[1]] },
      },
      // 10. Maliyet + Katsayı — Üretim BOM bazlı
      {
        key: "10", code: "HSP-2026-1010", title: "VIP Seramik Aranjman BOM Maliyet+Katsayı (40 Adet)", daysAgo: 10, custIdx: 1, templateId: `${SEED_PREFIX}tmpl-uretim-bom`, status: "approved",
        notes: "BOM reçetesinden canlı birim maliyet × 1.75 katsayı.",
        input: { pricingModel: "cost_plus", currency: "TRY", lines: [{ name: "VIP Seramik Aranjman (BOM-ARJ-VIP-V1)", bomId: bomId0, pricingModel: "cost_plus", quantity: 40, unitCode: "ADET", unitPrice: 0, unitCost: 720, costCurrency: "TRY", costMultiplier: 1.75, taxRatePercent: 20 }], costComponents: [stdCosts[0], stdCosts[1]] },
      },
      // 11. Dövizli Maliyet (USD) / TRY Satış — Kur Duyarlılığı Örneği
      {
        key: "11", code: "HSP-2026-1011", title: "İthal Otomasyon Sensör Paketi (USD Maliyet / TRY Satış)", daysAgo: 11, custIdx: 8, templateId: `${SEED_PREFIX}tmpl-karma-anahtar`, status: "quoted",
        notes: "USD maliyet, TRY satış; kur %10 yükselirse kâr duyarlılığı izleniyor.",
        input: { pricingModel: "cost_plus", currency: "TRY", costCurrency: "USD", lines: [{ name: "Endüstriyel Optik Sensör Modülü", pricingModel: "cost_plus", quantity: 20, unitCode: "ADET", unitPrice: 0, unitCost: 185, costCurrency: "USD", costMultiplier: 1.38, taxRatePercent: 20 }], costComponents: [stdCosts[1], stdCosts[2]] },
      },
      // 12. EUR İhracat Teklifi (KDV %0 İstisna)
      {
        key: "12", code: "HSP-2026-1012", title: "Almanya İhracat Yazılım & Danışmanlık Teklifi (EUR)", daysAgo: 12, custIdx: 9, templateId: `${SEED_PREFIX}tmpl-ajans-sprint`, status: "approved",
        notes: "EUR satış & maliyet, hizmet ihracatı %0 KDV örneği.",
        input: { pricingModel: "time_based", currency: "EUR", costCurrency: "EUR", lines: [{ name: "Global Danışmanlık (EUR Tarife)", rateCardId: `${SEED_PREFIX}rc-eu-arch`, pricingModel: "time_based", quantity: 14, duration: 14, teamSize: 1, overtimeHours: 0, weekendHours: 0, unitCode: "GUN", unitPrice: 580, unitCost: 260, costCurrency: "EUR", taxRatePercent: 0, rateCard: { billingUnit: "man_day", standardRate: 580, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 5, overageThresholdDays: 12, overageExtraPercent: 15, costRate: 260, currency: "EUR" } }], costComponents: [] },
      },
      // 13. MARJ UYARISI ÖRNEĞİ (Eşik altı ~%11 marj)
      {
        key: "13", code: "HSP-2026-1013", title: "Agresif İhale Teklifi — Marj Uyarı Örneği (%11)", daysAgo: 13, custIdx: 10, status: "draft",
        notes: "Rekabetçi ihale fiyatı; marj %18 uyarı eşiğinin altında kaldı.",
        input: { pricingModel: "fixed", currency: "TRY", globalDiscountPercent: 8, lines: [{ name: "Kurumsal Roll-up ve Stand Seti", productId: prodId(2), pricingModel: "fixed", quantity: 40, unitCode: "ADET", unitPrice: 1520, unitCost: 1090, taxRatePercent: 20 }], costComponents: stdCosts },
      },
      // 14. BAŞA BAŞ (Break-Even) ÖRNEĞİ (~%1 marj)
      {
        key: "14", code: "HSP-2026-1014", title: "Referans Müşteri Başa Baş (Break-Even) Analizi", daysAgo: 14, custIdx: 11, status: "draft",
        notes: "Stratejik referans kazanımı için başa baş noktasına yakın fiyatlama.",
        input: { pricingModel: "fixed", currency: "TRY", lines: [{ name: "Pilot Kurulum & Entegrasyon", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 62000, unitCost: 51500, taxRatePercent: 20 }], costComponents: stdCosts },
      },
      // 15. ZARAR EDEN ÖRNEK (Negatif marj — Kritik kırmızı uyarı!)
      {
        key: "15", code: "HSP-2026-1015", title: "Kur Artışı Sonrası Zarar Eden Teklif Revizyonu (Kritik)", daysAgo: 15, custIdx: 2, status: "draft",
        notes: "Eski kurdan verilen sabit TRY fiyat EUR maliyet karşısında zarara döndü!",
        input: { pricingModel: "fixed", currency: "TRY", costCurrency: "EUR", globalDiscountPercent: 5, lines: [{ name: "İthal Pleksi LED Panel (EUR Maliyet)", pricingModel: "fixed", quantity: 15, unitCode: "ADET", unitPrice: 8200, unitCost: 235, costCurrency: "EUR", taxRatePercent: 20 }], costComponents: [stdCosts[0], stdCosts[2]] },
      },
      // 16. Ağırlık Bazlı (KG) + Ton→Kg Dönüşüm
      {
        key: "16", code: "HSP-2026-1016", title: "Çelik Konstrüksiyon Profil Ağırlık Bazlı Teklif (KG)", daysAgo: 16, custIdx: 3, templateId: `${SEED_PREFIX}tmpl-insaat-metraj`, status: "quoted",
        notes: "Doğrudan ağırlık (4.2 ton -> 4200 kg) + %5 kesim firesi.",
        input: { pricingModel: "dimension_based", currency: "TRY", lines: [{ name: "Galvanizli Çelik Profil İmalatı", pricingModel: "dimension_based", quantity: 1, unitCode: "KG", unitPrice: 84, unitCost: 53, taxRatePercent: 20, dimension: { mode: "weight", directWeight: 4.2, inputUnitCode: "TON", targetUnitCode: "KG", wasteFactorPercent: 5, minQuantity: 500 } }], costComponents: [stdCosts[0]] },
      },
      // 17. Tabela cm² → m² Dönüşümlü
      {
        key: "17", code: "HSP-2026-1017", title: "Levent Şube Cephe Tabela & Cam Giydirme (cm²→m²)", daysAgo: 17, custIdx: 4, templateId: `${SEED_PREFIX}tmpl-tabela-cephe`, status: "approved",
        notes: "Ölçü cm cinsinden girilip m²'ye dönüştürüldü; %12 fire uygulandı.",
        input: { pricingModel: "dimension_based", currency: "TRY", lines: [{ name: "Alüminyum Kompozit Cephe Giydirme", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 1720, unitCost: 910, taxRatePercent: 20, dimension: { mode: "area", width: 640, length: 280, inputUnitCode: "CM2", targetUnitCode: "M2", wasteFactorPercent: 12, minQuantity: 6 } }], costComponents: [stdCosts[0], stdCosts[1]] },
      },
      // 18. İlk Sipariş Münhasır Kural + KDV Dahil Giriş
      {
        key: "18", code: "HSP-2026-1018", title: "Yeni Müşteri İlk Sipariş — KDV Dahil Perakende Teklif", daysAgo: 18, custIdx: 5, leadIdx: 2, status: "quoted",
        notes: "KDV dahil giriş + ilk sipariş %10 münhasır kuralı uygulandı.",
        input: { pricingModel: "fixed", currency: "TRY", taxIncluded: true, isFirstOrder: true, lines: [{ name: "Gelin Buketi - Romantik Pastel", inventoryItemId: invId(5), pricingModel: "fixed", quantity: 8, unitCode: "ADET", unitPrice: 2400, unitCost: 850, taxRatePercent: 20 }], costComponents: [stdCosts[2]] },
      },
      // 19. 9/10 Tevkifatlı Danışmanlık (Saatlik Tarife)
      {
        key: "19", code: "HSP-2026-1019", title: "ERP Maliyet Muhasebesi Danışmanlığı (9/10 Tevkifatlı)", daysAgo: 19, custIdx: 6, status: "approved",
        notes: "9/10 tevkifat örneği: KDV'nin %90'ı alıcı, %10'u satıcı payı.",
        input: { pricingModel: "time_based", currency: "TRY", lines: [{ name: "ERP Süreç & Maliyet Danışmanı", rateCardId: `${SEED_PREFIX}rc-danisman`, pricingModel: "time_based", quantity: 32, duration: 32, teamSize: 1, overtimeHours: 4, weekendHours: 0, unitCode: "SAAT", unitPrice: 2400, unitCost: 1100, taxRatePercent: 20, withholdingRateId: `${SEED_PREFIX}wh-9-10`, withholdingNumerator: 9, withholdingDenominator: 10, rateCard: { billingUnit: "hour", standardRate: 2400, overtimeMultiplier: 1.5, weekendMultiplier: 2, minDuration: 4, costRate: 1100 } }], costComponents: [] },
      },
      // 20. Karma Çoklu Model Teklif (Ürün + Paket + Zaman)
      {
        key: "20", code: "HSP-2026-1020", title: "Eczacıbaşı Anahtar Teslim Mağaza & Dijital Kurulum", daysAgo: 20, custIdx: 7, templateId: `${SEED_PREFIX}tmpl-karma-anahtar`, status: "approved",
        notes: "Sabit + paket + saha montaj zaman bazlı 3 model aynı teklifte.",
        input: { pricingModel: "mixed", currency: "TRY", customerSegment: "A", shippingAmount: 4200, lines: [{ name: "Yeni Şube Açılış & Tabela Paketi", bundleId: `${SEED_PREFIX}bnd-magaza`, pricingModel: "bundle", quantity: 1, unitCode: "PAKET", unitPrice: 0, unitCost: 0, taxRatePercent: 20, bundle: { pricingMode: "fixed_price", fixedPrice: 84000, distributionMethod: "proportional_price", items: [{ name: "Işıklı Kutu Harf Tabela", quantity: 8, unitPrice: 7800, unitCost: 4200, isSelected: true }, { name: "Vitrin Folyo Uygulama", quantity: 22, unitPrice: 950, unitCost: 470, isSelected: true }, { name: "Gece Vinçli Montaj", quantity: 1, unitPrice: 14500, unitCost: 8500, isOptional: true, isSelected: true }] } }, { name: "Saha Devreye Alma & Eğitim", rateCardId: `${SEED_PREFIX}rc-saha`, pricingModel: "time_based", quantity: 3, duration: 3, teamSize: 2, unitCode: "GUN", unitPrice: 6400, unitCost: 3400, taxRatePercent: 20, rateCard: { billingUnit: "day", standardRate: 6400, minDuration: 2, costRate: 3400 } }], costComponents: [stdCosts[1]] },
      },
      // 21. Ekspres Acil Teslimat Ek Ücret Kuralı (ACIL24) + Formüllü Satır
      {
        key: "21", code: "HSP-2026-1021", title: "Acil 24 Saat Etkinlik Çiçek & Dekor (Formüllü + ACIL24)", daysAgo: 21, custIdx: 8, status: "approved",
        notes: "ACIL24 ekspres ek ücret (+%8) ve formüllü satır tutarı uygulandı.",
        input: { pricingModel: "fixed", currency: "TRY", campaignCode: "ACIL24", lines: [{ name: "VIP Etkinlik Aranjman (Gece Çarpanlı Formül)", inventoryItemId: invId(0), pricingModel: "fixed", quantity: 25, unitCode: "DEMET", unitPrice: 650, unitCost: 250, taxRatePercent: 20, formulaExpression: "YUVARLA(miktar * birim_fiyat * gece_mesai_carpani; 2)" }], costComponents: [stdCosts[0]] },
      },
      // 22. USD Satış / USD Maliyet Abonelik + Kurulum (Yurtdışı SaaS)
      {
        key: "22", code: "HSP-2026-1022", title: "MENA Bölgesi Bulut ERP Yıllık Abonelik (USD)", daysAgo: 22, custIdx: 9, templateId: `${SEED_PREFIX}tmpl-abonelik-saas`, status: "quoted",
        notes: "USD bazlı abonelik ve kurulum teklifi, %0 hizmet ihracatı KDV örneği.",
        input: { pricingModel: "subscription", currency: "USD", costCurrency: "USD", lines: [{ name: "Enterprise Cloud Subscription (USD)", pricingModel: "subscription", quantity: 1, unitCode: "YIL", unitPrice: 9600, unitCost: 1900, costCurrency: "USD", taxRatePercent: 0, subscription: { tier: "enterprise", billingPeriod: "yearly", recurringPrice: 9600, recurringCost: 1900, setupFee: 1800, setupCost: 650, trialDays: 14, firstPeriodDiscountPct: 10, includedSeats: 25, seatCount: 35, extraSeatPrice: 180, extraSeatCost: 35, assumedMonthlyChurnPct: 2, assumedLifetimeMonths: 36 } }], costComponents: [] },
      },
    ]

    const calcRecords: any[] = []
    const calcLineRecords: any[] = []
    const varInputs = variables.map((v) => ({
      scope: v.scope as any,
      key: v.key,
      label: v.label,
      valueType: v.valueType as any,
      numericValue: v.numericValue,
      formulaExpression: v.formulaExpression,
      effectiveFrom: v.effectiveFrom,
    }))

    for (const spec of specs) {
      const createdAt = new Date(new Date("2026-12-08T12:00:00.000Z").getTime() - spec.daysAgo * 86400000).toISOString()
      const fullInput: EngineCalculationInput = {
        ...spec.input,
        calculationDate: createdAt,
        variables: varInputs,
        rules: ruleInputs,
        exchangeRates: fxEntries,
        unitConversions: convEntries,
        roundingConfig: {
          roundingMode: "half_up",
          roundingPoint: "line",
          priceRoundingStrategy: "none",
          discountOrder: "line_then_global",
          marginWarningPercent: 18,
          criticalMarginPercent: 5,
          fxSensitivityPoints: [-10, -5, 0, 5, 10, 15, 20],
        },
      }
      const res = runCalculationEngine(fullInput)
      const calcId = `${SEED_PREFIX}calc-${spec.key}`

      calcRecords.push({
        id: calcId,
        userId: ownerUserId,
        productCost: res.directCostTotal,
        totalCost: res.totalCost,
        appliedProfitRate: res.markupPercent,
        profitAmount: res.netProfit,
        totalPrice: res.grossTotal,
        finalPrice: res.roundedGrandTotal,
        roundingStrategy: "none",
        createdAt,
        schemaVersion: 2,
        code: spec.code,
        title: spec.title,
        pricingModel: spec.input.pricingModel,
        currency: res.currency,
        costCurrency: res.costCurrency,
        exchangeRate: res.exchangeRateUsed,
        exchangeRateDate: res.exchangeRateDate,
        customerId: custId(spec.custIdx),
        leadId: spec.leadIdx !== undefined ? leadId(spec.leadIdx) : null,
        orderId: null,
        branchId,
        status: spec.status,
        templateId: spec.templateId ?? null,
        versionNo: 1,
        subtotalAmount: res.subtotalBeforeDiscounts,
        discountAmount: res.totalDiscount,
        taxAmount: res.taxTotal,
        withholdingAmount: res.withholdingBuyerVatTotal,
        grandTotal: res.roundedGrandTotal,
        grossProfit: res.grossProfit,
        netProfit: res.netProfit,
        marginPercent: res.marginPercent,
        markupPercent: res.markupPercent,
        marginWarning: res.marginStatus !== "healthy",
        campaignCode: spec.input.campaignCode ?? null,
        isFirstOrder: Boolean(spec.input.isFirstOrder),
        taxIncluded: Boolean(spec.input.taxIncluded),
        appliedRulesJson: JSON.stringify(res.appliedRules),
        costBreakdownJson: JSON.stringify(res.costLayers),
        variablesSnapshotJson: JSON.stringify(res.resolvedVariables),
        questionnaireAnswersJson: null,
        calculationInputJson: JSON.stringify(spec.input),
        calculationResultJson: JSON.stringify(res),
        notes: spec.notes,
        updatedAt: createdAt,
      })

      for (let i = 0; i < spec.input.lines.length; i++) {
        const lIn: CalcLineInput = spec.input.lines[i]
        const lOut = res.lines[i]
        calcLineRecords.push({
          id: `${SEED_PREFIX}line-${spec.key}-${i + 1}`,
          calculationId: calcId,
          sortOrder: i + 1,
          lineType: lIn.lineType || "item",
          name: lIn.name,
          description: lIn.description ?? null,
          productId: lIn.productId ?? null,
          inventoryItemId: lIn.inventoryItemId ?? null,
          bomId: lIn.bomId ?? null,
          pricingModelConfigId: lIn.pricingModelConfigId ?? null,
          rateCardId: lIn.rateCardId ?? null,
          bundleId: lIn.bundleId ?? null,
          subscriptionPlanId: lIn.subscriptionPlanId ?? null,
          pricingModel: lIn.pricingModel,
          quantity: lIn.quantity,
          unitCode: lOut?.unitCode || lIn.unitCode || "ADET",
          targetUnitCode: lIn.dimension?.targetUnitCode ?? null,
          unitConversionFactor: lIn.dimension?.unitConversionFactor ?? 1,
          width: lIn.dimension?.width ?? null,
          length: lIn.dimension?.length ?? null,
          height: lIn.dimension?.height ?? null,
          wasteFactorPercent: lIn.dimension?.wasteFactorPercent ?? 0,
          duration: lIn.duration ?? null,
          durationUnit: lIn.rateCard?.billingUnit ?? null,
          overtimeHours: lIn.overtimeHours ?? 0,
          weekendHours: lIn.weekendHours ?? 0,
          teamSize: lIn.teamSize ?? 1,
          unitPrice: lOut?.effectiveUnitPrice ?? lIn.unitPrice,
          unitCost: lIn.unitCost,
          costCurrency: lIn.costCurrency || res.costCurrency,
          discountPercent: lIn.discountPercent ?? 0,
          discountAmount: lIn.discountAmount ?? 0,
          taxRateId: lIn.taxRateId ?? null,
          taxRatePercent: lIn.taxRatePercent ?? 0,
          withholdingRateId: lIn.withholdingRateId ?? null,
          withholdingNumerator: lIn.withholdingNumerator ?? null,
          withholdingDenominator: lIn.withholdingDenominator ?? null,
          formulaExpression: lIn.formulaExpression ?? null,
          isOptional: Boolean(lIn.isOptional),
          isSelected: lIn.isSelected !== false,
          lineNetAmount: lOut?.netAmount ?? 0,
          lineDiscountAmount: lOut?.lineDiscountAmount ?? 0,
          lineTaxAmount: lOut?.taxAmount ?? 0,
          lineWithholdingAmount: lOut?.withholdingBuyerVat ?? 0,
          lineGrossAmount: lOut?.grossAmount ?? 0,
          lineCostTotal: lOut?.directCostInSaleCurrency ?? 0,
          lineProfit: lOut?.lineProfit ?? 0,
          lineMarginPercent: lOut?.lineMarginPercent ?? 0,
          metadataJson: JSON.stringify(lOut?.modelDetails || {}),
          createdAt,
          updatedAt: createdAt,
        })
      }
    }

    upsertIdempotent(db, "calculationHistory", calcRecords, inserted, skipped)
    upsertIdempotent(db, "calcLine", calcLineRecords, inserted, skipped)

    return {
      moduleKey: "hesaplama-v2-parca1",
      phase: 1,
      inserted,
      skippedExisting: skipped.count,
    }
  },

  rollback(db: Record<string, any[]>) {
    const removed: Record<string, number> = {}
    for (const col of COLLECTIONS_TOUCHED) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith(SEED_PREFIX))
      const diff = before - db[col].length
      if (diff > 0) removed[col] = diff
    }
    return removed
  },
}
