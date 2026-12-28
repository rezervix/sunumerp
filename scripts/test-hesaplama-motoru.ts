/**
 * Hesaplama ve Teklif Motoru v2 — Saf Motor Doğrulama Betiği (~24 elle doğrulanmış senaryo)
 * Sunucu başlatmadan çalışır (< 5 sn).
 * Kullanım: npx tsx scripts/test-hesaplama-motoru.ts
 */

import {
  applyPriceRoundingStrategy,
  calculateBreakEven,
  distributeMinorExact,
  evaluateFormula,
  evaluatePricingRules,
  evaluateQuestionnaireToLines,
  FormulaError,
  resolveCalcVariables,
  roundMoney,
  runCalculationEngine,
  simulateWhatIf,
  solveForTargetProfit,
  solvePriceForTargetMargin,
  validateFormula,
  type EngineCalculationInput,
} from "../lib/calculator/engine"

let passed = 0
let failed = 0

function assertEq(name: string, actual: unknown, expected: unknown) {
  const ok =
    typeof actual === "number" && typeof expected === "number"
      ? Math.abs(actual - expected) < 0.005
      : JSON.stringify(actual) === JSON.stringify(expected)
  if (ok) {
    passed++
  } else {
    failed++
    console.error(`❌ BAŞARISIZ [${name}]: beklenen=${JSON.stringify(expected)}, gelen=${JSON.stringify(actual)}`)
  }
}

function assertTrue(name: string, cond: boolean, detail?: string) {
  if (cond) {
    passed++
  } else {
    failed++
    console.error(`❌ BAŞARISIZ [${name}]${detail ? `: ${detail}` : ""}`)
  }
}

// 1. Sabit birim fiyat + KDV hariç
{
  const r = runCalculationEngine({
    pricingModel: "fixed",
    currency: "TRY",
    taxIncluded: false,
    lines: [{ name: "Broşür", pricingModel: "fixed", quantity: 10, unitPrice: 150, unitCost: 80, taxRatePercent: 20 }],
  })
  assertEq("S01 Sabit netRevenue", r.netRevenue, 1500)
  assertEq("S01 Sabit taxTotal", r.taxTotal, 300)
  assertEq("S01 Sabit grossTotal", r.grossTotal, 1800)
  assertEq("S01 Sabit netProfit", r.netProfit, 700)
  assertEq("S01 Sabit margin%", r.marginPercent, 46.67)
  assertEq("S01 Sabit markup%", r.markupPercent, 87.5)
}

// 2. KDV dahil fiyat çözme
{
  const r = runCalculationEngine({
    pricingModel: "fixed",
    currency: "TRY",
    taxIncluded: true,
    lines: [{ name: "Hizmet", pricingModel: "fixed", quantity: 1, unitPrice: 1200, unitCost: 500, taxRatePercent: 20 }],
  })
  assertEq("S02 KDV dahil netRevenue", r.netRevenue, 1000)
  assertEq("S02 KDV dahil taxTotal", r.taxTotal, 200)
  assertEq("S02 KDV dahil grossTotal", r.grossTotal, 1200)
}

// 3. Kademeli — Volume (tüm miktara kademe fiyatı)
{
  const tiers = [
    { name: "1-9", minQty: 1, maxQty: 9, unitPrice: 100 },
    { name: "10-49", minQty: 10, maxQty: 49, unitPrice: 85 },
    { name: "50+", minQty: 50, maxQty: null, unitPrice: 70 },
  ]
  const r = runCalculationEngine({
    pricingModel: "tiered",
    currency: "TRY",
    lines: [{ name: "Kartvizit", pricingModel: "tiered", quantity: 25, unitPrice: 100, unitCost: 40, taxRatePercent: 20, tierMode: "volume", tiers }],
  })
  assertEq("S03 Kademeli volume netRevenue", r.netRevenue, 2125)
  assertEq("S03 Kademeli volume unitPrice", r.lines[0].effectiveUnitPrice, 85)
}

// 4. Kademeli — Graduated (dilimli)
{
  const tiers = [
    { name: "1-9", minQty: 1, maxQty: 9, unitPrice: 100 },
    { name: "10-49", minQty: 10, maxQty: 49, unitPrice: 85 },
    { name: "50+", minQty: 50, maxQty: null, unitPrice: 70 },
  ]
  const r = runCalculationEngine({
    pricingModel: "tiered",
    currency: "TRY",
    lines: [{ name: "Kartvizit Dilimli", pricingModel: "tiered", quantity: 60, unitPrice: 100, unitCost: 40, taxRatePercent: 0, tierMode: "graduated", tiers }],
  })
  assertEq("S04 Kademeli graduated netRevenue", r.netRevenue, 5070)
  assertEq("S04 Kademeli graduated avgUnit", r.lines[0].effectiveUnitPrice, 84.5)
  assertEq("S04 Dilim sayısı", r.lines[0].modelDetails.tierBreakdown?.length, 3)
}

// 5. Kademeli — Yüzde indirim kademesi
{
  const tiers = [
    { minQty: 1, maxQty: 9, discountPercent: 0 },
    { minQty: 10, maxQty: 49, discountPercent: 15 },
    { minQty: 50, maxQty: null, discountPercent: 25 },
  ]
  const r = runCalculationEngine({
    pricingModel: "tiered",
    currency: "TRY",
    lines: [{ name: "USB", pricingModel: "tiered", quantity: 15, unitPrice: 200, unitCost: 90, taxRatePercent: 0, tierMode: "volume", tiers }],
  })
  assertEq("S05 Kademeli yüzde indirim", r.netRevenue, 2550)
}

// 6. Zaman bazlı — ekip, fazla mesai, hafta sonu, süre aşımı
{
  const r = runCalculationEngine({
    pricingModel: "time_based",
    currency: "TRY",
    lines: [{
      name: "Kıdemli Geliştirici",
      pricingModel: "time_based",
      quantity: 12,
      duration: 12,
      teamSize: 2,
      overtimeHours: 1,
      weekendHours: 1,
      unitPrice: 4000,
      unitCost: 2000,
      taxRatePercent: 20,
      rateCard: {
        billingUnit: "day",
        standardRate: 4000,
        overtimeMultiplier: 1.5,
        weekendMultiplier: 2.0,
        minDuration: 5,
        overageThresholdDays: 10,
        overageExtraPercent: 20,
        costRate: 2000,
      },
    }],
  })
  assertEq("S06 Zaman bazlı netRevenue", r.netRevenue, 127200)
  assertEq("S06 Zaman bazlı directCost", r.directCostTotal, 62000)
  assertEq("S06 Zaman bazlı overageAmount", r.lines[0].modelDetails.timeBreakdown?.overageAmount, 3200)
}

// 7. Zaman bazlı minimum süre kontrolü
{
  const r = runCalculationEngine({
    pricingModel: "time_based",
    currency: "TRY",
    lines: [{
      name: "Danışmanlık",
      pricingModel: "time_based",
      quantity: 2,
      duration: 2,
      teamSize: 1,
      unitPrice: 1000,
      unitCost: 500,
      taxRatePercent: 0,
      rateCard: { billingUnit: "hour", standardRate: 1000, minDuration: 5, costRate: 500 },
    }],
  })
  assertEq("S07 Zaman minimum süre", r.netRevenue, 5000)
}

// 8. Alan/Hacim/Ağırlık — birim dönüşümü + fire katsayısı
{
  const r = runCalculationEngine({
    pricingModel: "dimension_based",
    currency: "TRY",
    unitConversions: [{ fromUnitCode: "CM2", toUnitCode: "M2", multiplier: 0.0001 }],
    lines: [{
      name: "Cephe Giydirme",
      pricingModel: "dimension_based",
      quantity: 1,
      unitPrice: 500,
      unitCost: 300,
      taxRatePercent: 0,
      dimension: {
        mode: "area",
        width: 200,
        length: 300,
        inputUnitCode: "CM2",
        targetUnitCode: "M2",
        wasteFactorPercent: 10,
        minQuantity: 2,
      },
    }],
  })
  assertEq("S08 Ölçü efektif m2", r.lines[0].effectiveQuantity, 6.6)
  assertEq("S08 Ölçü netRevenue", r.netRevenue, 3300)
  assertEq("S08 Ölçü directCost", r.directCostTotal, 1980)
}

// 9. Alan bazlı minimum miktar tabanı
{
  const r = runCalculationEngine({
    pricingModel: "dimension_based",
    currency: "TRY",
    lines: [{
      name: "Küçük Tabela",
      pricingModel: "dimension_based",
      quantity: 1,
      unitPrice: 400,
      unitCost: 200,
      taxRatePercent: 0,
      dimension: { mode: "area", width: 1, length: 2, wasteFactorPercent: 0, minQuantity: 5 },
    }],
  })
  assertEq("S09 Ölçü minQuantity", r.netRevenue, 2000)
  assertTrue("S09 minQuantityApplied bayrağı", r.lines[0].modelDetails.dimensionBreakdown?.minQuantityApplied === true)
}

// 10. Paket/Bundle — sabit fiyat + seçmeli kalem + indirim dağıtımı
{
  const r = runCalculationEngine({
    pricingModel: "bundle",
    currency: "TRY",
    lines: [{
      name: "Kurumsal Başlangıç Paketi",
      pricingModel: "bundle",
      quantity: 1,
      unitPrice: 0,
      unitCost: 0,
      taxRatePercent: 0,
      bundle: {
        pricingMode: "fixed_price",
        fixedPrice: 1200,
        distributionMethod: "proportional_price",
        items: [
          { name: "Kalem A", quantity: 1, unitPrice: 1000, unitCost: 500, isOptional: false, isSelected: true },
          { name: "Kalem B", quantity: 1, unitPrice: 500, unitCost: 250, isOptional: false, isSelected: true },
          { name: "Opsiyonel C", quantity: 1, unitPrice: 300, unitCost: 100, isOptional: true, isSelected: false },
        ],
      },
    }],
  })
  assertEq("S10 Bundle netRevenue", r.netRevenue, 1200)
  assertEq("S10 Bundle directCost", r.directCostTotal, 750)
  assertEq("S10 Bundle Kalem A net", r.lines[0].modelDetails.bundleBreakdown?.items[0].effectiveNetAmount, 800)
  assertEq("S10 Bundle Kalem B net", r.lines[0].modelDetails.bundleBreakdown?.items[1].effectiveNetAmount, 400)
}

// 11. Kuruş-kesin indirim dağıtımı (10.00 / 3)
{
  const parts = distributeMinorExact(10, [1, 1, 1])
  const sum = roundMoney(parts.reduce((a, b) => a + b, 0))
  assertEq("S11 Kuruş kesin toplam", sum, 10)
  assertEq("S11 Kuruş dağılımı", parts, [3.34, 3.33, 3.33])
}

// 12. Abonelik — MRR, ARR, kurulum, ilk dönem indirimi, LTV
{
  const r = runCalculationEngine({
    pricingModel: "subscription",
    currency: "TRY",
    lines: [{
      name: "ERP Pro Plan",
      pricingModel: "subscription",
      quantity: 1,
      unitPrice: 12000,
      unitCost: 2400,
      taxRatePercent: 20,
      subscription: {
        tier: "professional",
        billingPeriod: "yearly",
        recurringPrice: 12000,
        recurringCost: 2400,
        setupFee: 2000,
        setupCost: 500,
        includedSeats: 5,
        seatCount: 7,
        extraSeatPrice: 1200,
        extraSeatCost: 240,
        firstPeriodDiscountPct: 10,
        assumedMonthlyChurnPct: 5,
        assumedLifetimeMonths: 36,
      },
    }],
  })
  assertEq("S12 Abonelik MRR", r.subscriptionSummary?.mrr, 1200)
  assertEq("S12 Abonelik ARR", r.subscriptionSummary?.arr, 14400)
  assertEq("S12 Abonelik ilk fatura", r.subscriptionSummary?.firstInvoiceTotal, 14960)
  assertEq("S12 Abonelik efektif ömür", r.subscriptionSummary?.effectiveLifetimeMonths, 20)
  assertEq("S12 Abonelik LTV brüt kâr", r.subscriptionSummary?.ltvGrossProfit, 20700)
}

// 13. Maliyet + Katsayı + Dövizli Maliyet
{
  const r = runCalculationEngine({
    pricingModel: "cost_plus",
    currency: "TRY",
    costCurrency: "USD",
    exchangeRates: [{ baseCurrency: "USD", quoteCurrency: "TRY", rate: 35, effectiveDate: "2026-12-01" }],
    lines: [{
      name: "İthal Ekipman",
      pricingModel: "cost_plus",
      quantity: 2,
      unitPrice: 0,
      unitCost: 400,
      costCurrency: "USD",
      costMultiplier: 1.4,
      taxRatePercent: 20,
    }],
  })
  assertEq("S13 Maliyet+katsayı birim fiyat", r.lines[0].effectiveUnitPrice, 19600)
  assertEq("S13 Maliyet+katsayı net", r.netRevenue, 39200)
  assertEq("S13 Maliyet+katsayı maliyet", r.directCostTotal, 28000)
  assertEq("S13 Maliyet+katsayı brüt kâr", r.grossProfit, 11200)
}

// 14. KDV + Tevkifat (5/10 alıcı/satıcı payı)
{
  const r = runCalculationEngine({
    pricingModel: "fixed",
    currency: "TRY",
    lines: [{
      name: "Yazılım Danışmanlık",
      pricingModel: "fixed",
      quantity: 1,
      unitPrice: 10000,
      unitCost: 4000,
      taxRatePercent: 20,
      withholdingNumerator: 5,
      withholdingDenominator: 10,
    }],
  })
  assertEq("S14 KDV toplam", r.taxTotal, 2000)
  assertEq("S14 Alıcı tevkifat KDV", r.withholdingBuyerVatTotal, 1000)
  assertEq("S14 Satıcı tahsil KDV", r.withholdingSellerVatTotal, 1000)
  assertEq("S14 Müşteri ödenecek tutar", r.payableByCustomerTotal, 11000)
}

// 15. Çoklu Maliyet Katmanı (direkt, işçilik, genel gider %, satış/ödeme %, formül)
{
  const r = runCalculationEngine({
    pricingModel: "fixed",
    currency: "TRY",
    lines: [{ name: "Proje", pricingModel: "fixed", quantity: 1, unitPrice: 10000, unitCost: 4000, taxRatePercent: 0 }],
    costComponents: [
      { name: "Operasyon İşçilik", layer: "labor", valueType: "fixed", value: 1000 },
      { name: "Genel Gider", layer: "overhead", valueType: "percent", value: 10, percentBase: "direct_cost" },
      { name: "Ödeme Komisyonu", layer: "sales_distribution", valueType: "percent", value: 2.5, percentBase: "sales_net" },
      { name: "Ambalaj Formül", layer: "other", valueType: "formula", value: 0, formula: "direkt_maliyet * 0.05" },
    ],
  })
  assertEq("S15 Toplam maliyet", r.totalCost, 5850)
  assertEq("S15 Brüt kâr", r.grossProfit, 6000)
  assertEq("S15 Net kâr", r.netProfit, 4150)
  assertEq("S15 Marj %", r.marginPercent, 41.5)
  assertEq("S15 Markup %", r.markupPercent, 70.94)
}

// 16. Çoklu Para Birimi & Kur Duyarlılığı Tablosu
{
  const r = runCalculationEngine({
    pricingModel: "fixed",
    currency: "TRY",
    costCurrency: "USD",
    exchangeRates: [{ baseCurrency: "USD", quoteCurrency: "TRY", rate: 35, effectiveDate: "2026-12-01" }],
    roundingConfig: { fxSensitivityPoints: [-10, 0, 10] },
    lines: [{ name: "İthal Ürün", pricingModel: "fixed", quantity: 1, unitPrice: 100000, unitCost: 2000, costCurrency: "USD", taxRatePercent: 0 }],
  })
  const plus10 = r.fxSensitivity.find((x) => x.deltaPercent === 10)
  assertEq("S16 Kur +10% simüle kur", plus10?.simulatedRate, 38.5)
  assertEq("S16 Kur +10% maliyet", plus10?.convertedTotalCost, 77000)
  assertEq("S16 Kur +10% net kâr", plus10?.netProfit, 23000)
  assertEq("S16 Kur +10% kâr farkı", plus10?.profitDelta, -7000)
}

// 17. Ters Hesap — Hedef Marj -> Satış Fiyatı
{
  const ok = solvePriceForTargetMargin({ fixedCostTotal: 6000, targetMarginPercent: 25, salesPercentCostRate: 5, taxRatePercent: 20 })
  assertTrue("S17 Hedef marj mümkün", ok.possible)
  assertEq("S17 Gerekli net fiyat", ok.requiredNetPrice, 8571.43)
  assertEq("S17 Gerekli brüt fiyat", ok.requiredGrossPrice, 10285.72)

  const bad = solvePriceForTargetMargin({ fixedCostTotal: 6000, targetMarginPercent: 80, salesPercentCostRate: 25 })
  assertTrue("S17 İmkansız marj reddi", bad.possible === false)
}

// 18. Ters Hesap — Hedef Kâr & Başa Baş (Break-Even)
{
  const be = calculateBreakEven({ fixedCosts: 10000, unitPrice: 500, unitVariableCost: 300 })
  assertTrue("S18 Başa baş mümkün", be.possible)
  assertEq("S18 Başa baş adet", be.breakEvenQuantity, 50)
  assertEq("S18 Başa baş ciro", be.breakEvenRevenue, 25000)

  const tp = solveForTargetProfit({ targetProfit: 6000, fixedCosts: 10000, unitVariableCost: 300, currentUnitPrice: 500, currentQuantity: 40 })
  assertEq("S18 Hedef kâr birim fiyat", tp.requiredUnitPriceAtCurrentQty, 700)
  assertEq("S18 Hedef kâr miktar", tp.requiredQuantityAtCurrentPrice, 80)
}

// 19. Kural Motoru — Öncelik, best_for_customer, free_shipping ve exclusive
{
  const res = evaluatePricingRules(
    [
      { id: "r1", code: "SEG_A_10", name: "A Segment %10", priority: 20, conflictResolution: "best_for_customer", conditions: { customerSegments: ["A"] }, effectType: "discount_percent", effectValue: 10 },
      { id: "r2", code: "CAMP_15", name: "Kampanya %15", priority: 30, conflictResolution: "best_for_customer", conditions: { campaignCode: "ARALIK26" }, effectType: "discount_percent", effectValue: 15 },
      { id: "r3", code: "FREE_SHIP", name: "Ücretsiz Kargo", priority: 40, conflictResolution: "stack", conditions: { minSubtotal: 5000 }, effectType: "free_shipping", effectValue: 0 },
    ],
    { customerSegment: "A", campaignCode: "ARALIK26", totalQuantity: 10, subtotalAmount: 10000, shippingAmount: 250, pricingModels: ["fixed"], currency: "TRY" }
  )
  assertEq("S19 best_for_customer kazanan indirim", res.discountTotal, 1500)
  assertTrue("S19 free_shipping uygulandı", res.freeShippingApplied)

  const excl = evaluatePricingRules(
    [
      { id: "e1", code: "EXCL_20", name: "Özel %20", priority: 10, conflictResolution: "exclusive", conditions: { firstOrderOnly: true }, effectType: "discount_percent", effectValue: 20 },
      { id: "e2", code: "STACK_5", name: "Ek %5", priority: 20, conflictResolution: "stack", conditions: {}, effectType: "discount_percent", effectValue: 5 },
    ],
    { isFirstOrder: true, totalQuantity: 5, subtotalAmount: 1000, shippingAmount: 0, pricingModels: ["fixed"], currency: "TRY" }
  )
  assertEq("S19 exclusive yalnızca ilk kural", excl.discountTotal, 200)
}

// 20. Formül Motoru — Türkçe fonksiyonlar ve mantıksal operatörler
{
  const out = evaluateFormula("EĞER(miktar >= 10 VE bolge == 2; YUVARLA(miktar * 12.345; 2); TAVAN(miktar * 15.1))", { miktar: 10, bolge: 2 })
  assertEq("S20 Türkçe formül sonucu", out.value, 123.45)

  const out2 = evaluateFormula("TOPLA(MIN(10; 4; 8); MAX(2; 7); MUTLAK(-3); TABAN(2.9))")
  assertEq("S20 Beyaz listeli fonksiyonlar", out2.value, 16)
}

// 21. Formül Motoru — Güvenlik ve Hata Durumları
{
  const badFn = validateFormula("eval(1 + 1)")
  assertEq("S21 eval reddi", badFn.error?.code, "UNKNOWN_FUNCTION")

  let divZeroCode = ""
  try {
    evaluateFormula("100 / (5 - 5)")
  } catch (e) {
    if (e instanceof FormulaError) divZeroCode = e.code
  }
  assertEq("S21 Sıfıra bölme", divZeroCode, "DIV_ZERO")

  const circ = resolveCalcVariables([
    { key: "a", label: "A", valueType: "formula", formulaExpression: "b + 1" },
    { key: "b", label: "B", valueType: "formula", formulaExpression: "c + 1" },
    { key: "c", label: "C", valueType: "formula", formulaExpression: "a + 1" },
  ])
  assertTrue("S21 Döngüsel değişken tespiti", circ.errors.length > 0 && circ.errors[0].message.includes("Döngüsel"))

  const tooLong = validateFormula("1+".repeat(600) + "1")
  assertEq("S21 Uzunluk sınırı", tooLong.error?.code, "TOO_LONG")

  const tooDeep = validateFormula("(".repeat(40) + "1" + ")".repeat(40))
  assertEq("S21 Derinlik sınırı", tooDeep.error?.code, "MAX_DEPTH")
}

// 22. Yuvarlama Kuralları ve Stratejileri
{
  assertEq("S22 half_up", roundMoney(2.345, "half_up"), 2.35)
  assertEq("S22 bankers even down", roundMoney(2.345, "bankers"), 2.34)
  assertEq("S22 bankers even up", roundMoney(2.355, "bankers"), 2.36)
  assertEq("S22 fiyat 90", applyPriceRoundingStrategy(1440, "90"), 1490)
  assertEq("S22 fiyat hundred", applyPriceRoundingStrategy(1460, "hundred"), 1500)
}

// 23. Soru Formu — Koşullu Gösterim + Otomatik Satır Üretimi
{
  const qRes = evaluateQuestionnaireToLines(
    [
      { id: "q1", code: "Q1", label: "Alan", questionType: "number", variableKey: "alan", unit: "m2", sortOrder: 1 },
      { id: "q2", code: "Q2", label: "Kat", questionType: "number", variableKey: "kat", sortOrder: 2 },
      {
        id: "q3",
        code: "Q3",
        label: "İskele Kurulumu",
        questionType: "boolean",
        variableKey: "iskele",
        conditionalLogic: { dependsOnKey: "kat", operator: "gt", value: 1 },
        lineMapping: { lineName: "Dış Cephe Boya", pricingModel: "fixed", unitCode: "M2", unitPrice: 250, unitCost: 140, quantityFormula: "alan * kat" },
        sortOrder: 3,
      },
    ],
    { alan: 120, kat: 2, iskele: true },
    {},
    20
  )
  assertTrue("S23 Koşullu soru görünür", qRes.visibleQuestionIds.includes("q3"))
  assertEq("S23 Üretilen satır miktarı", qRes.generatedLines[0]?.quantity, 240)
}

// 24. Ne-Olurdu (What-If) Simülasyonu
{
  const baseInput: EngineCalculationInput = {
    pricingModel: "fixed",
    currency: "TRY",
    lines: [{ name: "Paket", pricingModel: "fixed", quantity: 1, unitPrice: 10000, unitCost: 6000, taxRatePercent: 0 }],
  }
  const sim = simulateWhatIf(baseInput, { extraDiscountPercent: 5 })
  assertEq("S24 What-If netRevenue", sim.netRevenue, 9500)
  assertEq("S24 What-If netProfit", sim.netProfit, 3500)
}

console.log(`\nHesaplama Motoru Saf Test Özeti: ${passed} başarılı, ${failed} başarısız.`)
if (failed > 0) {
  process.exit(1)
}
