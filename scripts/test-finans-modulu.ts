/**
 * Sunum ERP — Kurumsal Finans Modülü Kapsamlı Doğrulama & Regresyon Test Süiti
 *
 * Kapsam (Bölüm 6 Test Gereksinimleri):
 * 1. Borç/alacak dengesi, Mizan, Bilanço (Aktif=Pasif), Gelir Tablosu, Konsolidasyon
 * 2. Dönem kilidi & Ters kayıt (Reversal)
 * 3. Cari bakiye, AR/AP yaşlandırma, DSO/DPO, limit aşımı & risk skoru
 * 4. Tarihsel kur, çapraz kur, gerçekleşmiş ve gerçekleşmemiş kur farkı
 * 5. Kredi PMT anüite taksit planı & erken kapama hesabı
 * 6. Banka ekstresi CSV & SWIFT MT940 ayrıştırma + eşleştirme + çift muhasebe engeli
 * 7. Stok maliyetlendirme (FIFO / LIFO / Ağırlıklı Ortalama) + Masraf dağıtımı + Sabit kıymet amortisman
 * 8. Bütçe sapması + Nakit akışı çift sayım engeli + What-If simülasyon + Anomali tespiti + Demo OCR
 * 9. SHA-256 Değişiklik Kanıt Zinciri doğrulaması & tahrifat yakalama
 * 10. Canlı .local-db.json bütünlüğü, idempotency, Maker-Checker onayı & CSV/XLSX/PDF rapor üretimi
 */

process.env.SUNUM_DISABLE_CRON = "1"

import {
  assertFiscalPeriodOpen,
  buildReversalLines,
  calculateAssetDisposal,
  calculateDsoAndDpo,
  calculateLoanEarlyPayoff,
  calculateRealizedFxDifference,
  computeAgingReport,
  computeAuditChainHash,
  computeBalanceSheet,
  computeCashFlowForecast,
  computeIncomeStatement,
  computePeriodEndFxRevaluation,
  computeTrialBalance,
  convertCurrencyHistorical,
  detectFinancialAnomalies,
  distributeCostToCenters,
  evaluateCustomerRiskAndCollection,
  evaluateInventoryCosting,
  extractSmartDocumentDemoOcr,
  generateDepreciationSchedule,
  generateLoanAmortizationSchedule,
  GENESIS_AUDIT_HASH,
  parseBankStatementContent,
  runWhatIfSimulation,
  suggestBankStatementMatch,
  validateJournalEntryLines,
  verifyAuditChain,
} from "../lib/finance/engines"
import { canTransitionCheckNoteStatus } from "../lib/finance/types"
import { getFinancialStatements } from "../lib/finance/server/accountingService"
import {
  generateFinanceReport,
  getCrossModuleIntegrationHub,
  getExecutiveFinanceDashboard,
  listBudgetsWithActuals,
} from "../lib/finance/server/planningIntegrationsAndReportingService"
import {
  exportFinanceReportToCsvBuffer,
  exportFinanceReportToExcelBuffer,
  exportFinanceReportToPdfBuffer,
} from "../lib/finance/server/reportExporter"
import { getAuditChainWithVerification } from "../lib/finance/server/financeAuthAndAudit"

let passed = 0
let failed = 0

function assertEq(name: string, actual: unknown, expected: unknown) {
  const ok =
    typeof actual === "number" && typeof expected === "number"
      ? Math.abs(actual - expected) < 0.01
      : JSON.stringify(actual) === JSON.stringify(expected)
  if (ok) {
    passed++
  } else {
    failed++
    console.error(`❌ BAŞARISIZ [${name}]: beklenen=${JSON.stringify(expected)}, gelen=${JSON.stringify(actual)}`)
  }
}

function assertTrue(name: string, cond: boolean, detail?: string) {
  if (cond) passed++
  else {
    failed++
    console.error(`❌ BAŞARISIZ [${name}]${detail ? `: ${detail}` : ""}`)
  }
}

async function runTests() {
  console.log("🧪 Sunum ERP Kurumsal Finans Modülü Test Süiti Başlatılıyor...\n")

  // 1. BORÇ / ALACAK DENGESİ & DÖNEM KİLİDİ & TERS KAYIT
  {
    const unbalanced = validateJournalEntryLines([
      { accountId: "a1", debit: 1000, credit: 0 },
      { accountId: "a2", debit: 0, credit: 950 },
    ])
    assertEq("T01 Dengesiz fiş reddedilmeli", unbalanced.valid, false)
    assertEq("T02 Dengesizlik tutarı 50 TL", unbalanced.imbalance, 50)

    const balanced = validateJournalEntryLines([
      { accountId: "a1", debit: 1200.45, credit: 0 },
      { accountId: "a2", debit: 0, credit: 1000.45 },
      { accountId: "a3", debit: 0, credit: 200 },
    ])
    assertEq("T03 Dengeli fiş kabul edilmeli", balanced.valid, true)
    assertEq("T04 Kuruş hassasiyetli toplam", balanced.totalDebit, 1200.45)

    let lockedThrew = false
    try {
      assertFiscalPeriodOpen("2026-09-15T12:00:00Z", "c1", [
        { id: "p1", companyId: "c1", code: "2026-09", name: "Eylül", fiscalYear: 2026, month: 9, startDate: "2026-09-01T00:00:00Z", endDate: "2026-09-30T23:59:59Z", status: "LOCKED" },
      ])
    } catch (e: any) {
      lockedThrew = e.code === "FISCAL_PERIOD_LOCKED"
    }
    assertTrue("T05 Kilitli döneme kayıt engellenmeli", lockedThrew)

    const revLines = buildReversalLines({
      id: "je-1", entryNo: "FIS-1", companyId: "c1", branchId: "b1", entryType: "MAHSUP", entryDate: "2026-12-01",
      description: "Test", status: "POSTED", currency: "TRY", exchangeRate: 1, totalDebit: 500, totalCredit: 500,
      lines: [
        { lineNo: 1, accountId: "a1", debit: 500, credit: 0 },
        { lineNo: 2, accountId: "a2", debit: 0, credit: 500 },
      ],
    })
    assertEq("T06 Ters kayıt borç/alacak çevrimi", revLines[0].credit, 500)
    assertEq("T07 Ters kayıt 2. satır borç", revLines[1].debit, 500)
  }

  // 2. CARİ YAŞLANDIRMA, DSO/DPO & RİSK SKORU
  {
    const aging = computeAgingReport({
      asOfDate: "2026-12-09T00:00:00Z",
      direction: "RECEIVABLE",
      items: [
        { id: "1", currentAccountId: "ca1", partyTitle: "Müşteri A", documentNo: "F1", dueDate: "2026-12-20", remainingAmount: 10000, direction: "RECEIVABLE" },
        { id: "2", currentAccountId: "ca1", partyTitle: "Müşteri A", documentNo: "F2", dueDate: "2026-11-20", remainingAmount: 5000, direction: "RECEIVABLE" },
        { id: "3", currentAccountId: "ca2", partyTitle: "Müşteri B", documentNo: "F3", dueDate: "2026-08-01", remainingAmount: 20000, direction: "RECEIVABLE" },
      ],
    })
    assertEq("T08 Yaşlandırma güncel", aging.summary.current, 10000)
    assertEq("T09 Yaşlandırma 1-30 gün", aging.summary.days1to30, 5000)
    assertEq("T10 Yaşlandırma 90+ gün", aging.summary.days90Plus, 20000)
    assertEq("T11 Toplam gecikmiş", aging.summary.totalOverdue, 25000)

    const dsoDpo = calculateDsoAndDpo({ totalReceivables: 100000, creditSalesPeriod: 400000, totalPayables: 50000, creditPurchasesPeriod: 250000, periodDays: 90 })
    assertEq("T12 DSO hesabı", dsoDpo.dsoDays, 22.5)
    assertEq("T13 DPO hesabı", dsoDpo.dpoDays, 18)

    const risk = evaluateCustomerRiskAndCollection({ openBalance: 150000, overdueBalance: 120000, maxOverdueDays: 95, creditLimit: 100000, riskLimit: 120000, bouncedCheckCount: 1, onTimePaymentRatioPct: 30, isDoubtful: true })
    assertEq("T14 Limit aşımı tespit", risk.creditLimitExceeded, true)
    assertEq("T15 Kritik risk segmenti", risk.riskSegment, "CRITICAL")
  }

  // 3. ÇOKLU DÖVİZ & KUR FARKI (GERÇEKLEŞMİŞ + GERÇEKLEŞMEMİŞ)
  {
    const rates = [
      { baseCurrency: "USD", quoteCurrency: "TRY", rate: 34.0, effectiveDate: "2026-11-01T00:00:00Z" },
      { baseCurrency: "USD", quoteCurrency: "TRY", rate: 35.5, effectiveDate: "2026-12-09T00:00:00Z" },
      { baseCurrency: "EUR", quoteCurrency: "TRY", rate: 37.4, effectiveDate: "2026-11-01T00:00:00Z" },
    ]
    const hist = convertCurrencyHistorical({ amount: 1000, fromCurrency: "USD", toCurrency: "TRY", rates, asOfDate: "2026-11-15T00:00:00Z" })
    assertEq("T16 Tarihsel kur korunması", hist.exchangeRate, 34.0)
    assertEq("T17 Tarihsel TL karşılığı", hist.baseAmount, 34000)

    const cross = convertCurrencyHistorical({ amount: 100, fromCurrency: "EUR", toCurrency: "USD", rates, asOfDate: "2026-11-15T00:00:00Z" })
    assertTrue("T18 Çapraz kur (EUR/USD) hesabı", cross.isCross && cross.exchangeRate > 1.05 && cross.exchangeRate < 1.15)

    const realized = calculateRealizedFxDifference({ foreignAmount: 1000, currency: "USD", originalRate: 34.0, settlementRate: 35.5, positionSide: "RECEIVABLE" })
    assertEq("T19 Gerçekleşmiş kur kârı", realized.fxDiffAmount, 1500)
    assertEq("T20 Kambiyo kârı hesabı 646", realized.glAccountCode, "646")

    const reval = computePeriodEndFxRevaluation({
      valuationDate: "2026-12-09T00:00:00Z",
      rates,
      positions: [{ id: "p1", label: "USD Borç", positionSide: "PAYABLE", currency: "USD", foreignAmount: 1000, historicalRate: 34.0 }],
    })
    assertEq("T21 Borç kur yükselmesi kur zararı (-1500)", reval.netUnrealizedFxImpact, -1500)
  }

  // 4. KREDİ PMT TAKSİT PLANI & ERKEN KAPAMA
  {
    const sched = generateLoanAmortizationSchedule({ principalAmount: 120000, annualInterestRatePct: 36, termMonths: 12, firstPaymentDate: "2026-12-15", taxBsmvKkdfPct: 15 })
    assertEq("T22 Taksit sayısı 12", sched.rows.length, 12)
    assertEq("T23 Son taksit kalan anapara 0", sched.rows[11].remainingPrincipalAfter, 0)
    const sumPrincipal = sched.rows.reduce((s, r) => s + r.principalAmount, 0)
    assertEq("T24 Toplam anapara 120.000 TL (kuruş kayıpsız)", sumPrincipal, 120000)

    const early = calculateLoanEarlyPayoff({ remainingPrincipal: 100000, annualInterestRatePct: 36, taxBsmvKkdfPct: 15, daysSinceLastInstallment: 10, earlyClosureFeePct: 1, remainingPlannedInterest: 18000 })
    assertTrue("T25 Erken kapama faiz tasarrufu > 15.000 TL", early.interestSavings > 15000)
    assertTrue("T26 Erken kapama tutarı > anapara", early.totalPayoffAmount > 100000)
  }

  // 5. ÇEK/SENET DURUM GEÇİŞİ, BANKA MT940/CSV & EŞLEŞTİRME
  {
    assertEq("T27 Çek PORTFOLIO -> SENT_TO_COLLECTION geçerli", canTransitionCheckNoteStatus("PORTFOLIO", "SENT_TO_COLLECTION"), true)
    assertEq("T28 Çek COLLECTED -> PORTFOLIO geçersiz", canTransitionCheckNoteStatus("COLLECTED", "PORTFOLIO"), false)

    const mt940Sample = `:20:STMT2026\n:60F:C261208TRY500000,00\n:61:2612081208C95000,00NTRFFAST-552104//REF\n:86:CICEK SEPETI TAHSILAT`
    const parsedMt = parseBankStatementContent(mt940Sample, "MT940")
    assertEq("T29 MT940 satır sayısı", parsedMt.length, 1)
    assertEq("T30 MT940 tutar", parsedMt[0].amount, 95000)
    assertEq("T31 MT940 yön IN", parsedMt[0].direction, "IN")

    const matchSug = suggestBankStatementMatch({
      line: { id: "s1", amount: 95000, direction: "IN", statementDate: "2026-12-08", description: "CICEK SEPETI", referenceNo: "FAST-552104" },
      unmatchedTxs: [{ id: "tx-1", txNo: "KBH-1", amount: 95000, direction: "IN", txDate: "2026-12-08", description: "Tahsilat", referenceNo: "FAST-552104" }],
      openInvoices: [],
    })
    assertEq("T32 Banka otomatik eşleştirme txId", matchSug?.matchedTxId, "tx-1")
    assertTrue("T33 Banka eşleştirme güveni >= 95", (matchSug?.confidence || 0) >= 95)
  }

  // 6. STOK MALİYETİ (FIFO / LIFO / ORTALAMA), MASRAF DAĞITIMI & AMORTİSMAN
  {
    const layers = [
      { itemId: "i1", layerDate: "2026-10-01", remainingQty: 10, unitCost: 100 },
      { itemId: "i1", layerDate: "2026-11-01", remainingQty: 10, unitCost: 200 },
    ]
    const fifo = evaluateInventoryCosting({ layers, method: "FIFO", simulateIssueQty: 10 })
    const lifo = evaluateInventoryCosting({ layers, method: "LIFO", simulateIssueQty: 10 })
    const wavg = evaluateInventoryCosting({ layers, method: "WEIGHTED_AVERAGE", simulateIssueQty: 10 })
    assertEq("T34 FIFO 10 adet COGS", fifo.simulatedCogsForQty?.totalCogs, 1000)
    assertEq("T35 LIFO 10 adet COGS", lifo.simulatedCogsForQty?.totalCogs, 2000)
    assertEq("T36 Ağırlıklı Ortalama 10 adet COGS", wavg.simulatedCogsForQty?.totalCogs, 1500)

    const dist = distributeCostToCenters({
      totalAmount: 100,
      method: "EQUAL",
      targets: [
        { costCenterId: "c1", costCenterName: "A" },
        { costCenterId: "c2", costCenterName: "B" },
        { costCenterId: "c3", costCenterName: "C" },
      ],
    })
    const distSum = dist.reduce((s, d) => s + d.amount, 0)
    assertEq("T37 Masraf dağıtımı kuruş toplamı tam 100.00", distSum, 100)

    const depr = generateDepreciationSchedule({ acquisitionCost: 100000, salvageValue: 0, usefulLifeYears: 5, acquisitionDate: "2026-01-01", method: "STRAIGHT_LINE" })
    assertEq("T38 Normal amortisman 1. yıl", depr[0].depreciationAmount, 20000)
    assertEq("T39 Normal amortisman son defter değeri", depr[4].closingBookValue, 0)

    const disp = calculateAssetDisposal({ acquisitionCost: 100000, accumulatedDepreciation: 60000, disposalProceeds: 55000 })
    assertEq("T40 Varlık satış kârı (+15.000)", disp.gainLoss, 15000)
  }

  // 7. NAKİT AKIŞI ÇİFT SAYIM ENGELİ, WHAT-IF SİMÜLASYON, ANOMALİ, OCR & SHA-256 ZİNCİR
  {
    const fc = computeCashFlowForecast({
      openingCashAndBankBalance: 100000,
      granularity: "MONTHLY",
      horizonCount: 3,
      items: [
        { id: "1", dedupeKey: "inv:1", date: "2026-12-20", direction: "INFLOW", amount: 50000, category: "AR_INVOICE", certainty: "COMMITTED", label: "F1" },
        { id: "2", dedupeKey: "inv:1", date: "2026-12-20", direction: "INFLOW", amount: 50000, category: "AR_INVOICE", certainty: "COMMITTED", label: "F1 Kopya" },
      ],
    })
    assertEq("T41 Nakit akışı çift sayım önleme", fc.deduplicatedCount, 1)
    assertEq("T42 Tekilleştirilmiş nakit girişi", fc.totalExpectedInflows, 50000)

    const sim = runWhatIfSimulation(
      { monthlyRevenue: 200000, monthlyCogs: 80000, monthlyOperatingExpense: 70000, currentCashAndBank: 100000, openReceivables: 50000, openPayables: 30000, monthlyBudgetExpense: 160000 },
      { horizonMonths: 6, revenueChangePct: 10, customerPaymentDelayDays: 15 }
    )
    assertEq("T43 What-If %10 gelir artışı delta", sim.delta.revenueDelta, 120000)

    const anoms = detectFinancialAnomalies({
      expenses: [
        { id: "e1", category: "Kira", amount: 10000, date: "2026-10-01", description: "A", branchId: "b1" },
        { id: "e2", category: "Kira", amount: 10000, date: "2026-11-01", description: "B", branchId: "b1" },
        { id: "e3", category: "Kira", amount: 65000, date: "2026-12-01", description: "C", branchId: "b1" },
      ],
      payments: [
        { id: "p1", counterparty: "X Ltd", amount: 15000, date: "2026-12-01", branchId: "b1" },
        { id: "p2", counterparty: "X Ltd", amount: 15000, date: "2026-12-03", branchId: "b1" },
      ],
      invoices: [],
      bankTransactions: [],
      budgets: [{ id: "b1", code: "B1", name: "Opex", plannedExpense: 100000, actualExpense: 120000, branchId: "b1" }],
    })
    assertTrue("T44 Yüksek gider, mükerrer ödeme ve bütçe aşımı yakalandı", anoms.length >= 3)

    const ocr = extractSmartDocumentDemoOcr({ fileName: "opet_yakit_FTR-2026-5555_12000TL.pdf" })
    assertEq("T45 Demo OCR kategori önerisi", ocr.suggestedCategory, "Araç & Yakıt")
    assertEq("T46 Demo OCR brüt tutar", ocr.grossAmount, 12000)

    const h1 = computeAuditChainHash({ seqNo: 1, entityType: "INV", entityId: "1", action: "CREATE", actorUserId: "u1", createdAtIso: "2026-12-01T00:00:00Z", prevHash: GENESIS_AUDIT_HASH })
    const h2 = computeAuditChainHash({ seqNo: 2, entityType: "INV", entityId: "1", action: "PAY", actorUserId: "u1", createdAtIso: "2026-12-02T00:00:00Z", prevHash: h1 })
    const okChain = verifyAuditChain([
      { seqNo: 1, entityType: "INV", entityId: "1", action: "CREATE", actorUserId: "u1", createdAt: "2026-12-01T00:00:00Z", prevHash: GENESIS_AUDIT_HASH, currHash: h1 },
      { seqNo: 2, entityType: "INV", entityId: "1", action: "PAY", actorUserId: "u1", createdAt: "2026-12-02T00:00:00Z", prevHash: h1, currHash: h2 },
    ])
    assertEq("T47 SHA-256 kanıt zinciri geçerli", okChain.valid, true)
    const tampered = verifyAuditChain([
      { seqNo: 1, entityType: "INV", entityId: "1", action: "TAMPERED", actorUserId: "u1", createdAt: "2026-12-01T00:00:00Z", prevHash: GENESIS_AUDIT_HASH, currHash: h1 },
      { seqNo: 2, entityType: "INV", entityId: "1", action: "PAY", actorUserId: "u1", createdAt: "2026-12-02T00:00:00Z", prevHash: h1, currHash: h2 },
    ])
    assertEq("T48 SHA-256 tahrifat yakalandı", tampered.valid, false)
  }

  // 8. CANLI .local-db.json BÜTÜNLÜK, KONSOLİDASYON, ÇİFT YÖNLÜ ENTEGRASYON & RAPOR EXPORT
  {
    const stMain = await getFinancialStatements({ companyId: "fin-comp-main" })
    assertEq("T49 Canlı DB Mizan tam dengeli", stMain.trialBalance.totals.isBalanced, true)
    assertEq("T50 Canlı DB Bilanço Aktif = Pasif tam dengeli", stMain.balanceSheet.isBalanced, true)

    const stCons = await getFinancialStatements({ consolidateAllCompanies: true })
    assertEq("T51 Konsolide Mizan şirketler arası eliminasyonla dengeli", stCons.trialBalance.totals.isBalanced, true)
    const hasEliminated = stCons.trialBalance.rows.some((r) => r.code === "131.90" || r.code === "331.90")
    assertEq("T52 Konsolidasyonda 131.90/331.90 elimine edildi", hasEliminated, false)

    const dash = await getExecutiveFinanceDashboard("fin-comp-main")
    assertTrue("T53 Dashboard 16 KPI canlı hesaplandı (Revenue > 0)", dash.kpis.totalRevenue > 0)
    assertTrue("T54 Dashboard Banka Bakiyesi > 0", dash.kpis.bankBalance > 0)

    const hub = await getCrossModuleIntegrationHub({ companyId: "fin-comp-main" })
    assertTrue("T55 Modüller arası hub Satış Siparişleri bağlı", hub.salesOrders.length > 0)
    assertTrue("T56 Modüller arası hub Satın Alma PO bağlı", hub.purchaseOrders.length > 0)
    assertTrue("T57 Modüller arası hub Stok Değerleme bağlı", hub.inventory.totalInventoryValueTry > 0)
    assertTrue("T58 Modüller arası hub Filo/Turizm/Otel bağlı", hub.sectoral.hotel.totalRevenueTry > 0 && hub.sectoral.fleet.vehicleCount > 0)

    const budgets = await listBudgetsWithActuals("fin-comp-main")
    assertTrue("T59 Bütçe gerçekleşen karşılaştırması canlı", budgets.length >= 3 && budgets[0].actualExpense > 0)

    const audit = await getAuditChainWithVerification(50)
    assertEq("T60 Canlı DB SHA-256 Denetim Zinciri %100 geçerli", audit.verification.valid, true)

    const dummyActor = { userId: "local-debug-user", username: "cicekana.dev", fullName: "Test", branchId: "local-debug-branch", companyId: "fin-comp-main", isAdmin: true, canApprove: true, roleNames: ["Super Admin"] }
    const rep = await generateFinanceReport({ reportKey: "BALANCE_SHEET", companyId: "fin-comp-main", actor: dummyActor })
    const csvBuf = exportFinanceReportToCsvBuffer(rep)
    const xlsxBuf = exportFinanceReportToExcelBuffer(rep)
    const pdfBuf = exportFinanceReportToPdfBuffer(rep)
    assertTrue("T61 CSV export buffer üretildi", csvBuf.length > 50)
    assertTrue("T62 Excel (.xlsx) export buffer üretildi", xlsxBuf.length > 1000)
    assertTrue("T63 PDF (.pdf) export buffer üretildi (%PDF)", pdfBuf.toString("ascii", 0, 4) === "%PDF")
  }

  console.log(`\n══════════════════════════════════════════════════════════`)
  console.log(`✅ GEÇEN TESTLER : ${passed}`)
  console.log(`❌ KALAN TESTLER : ${failed}`)
  console.log(`══════════════════════════════════════════════════════════`)
  if (failed > 0) process.exit(1)
}

runTests().catch((err) => {
  console.error("Test çalışma hatası:", err)
  process.exit(1)
})
