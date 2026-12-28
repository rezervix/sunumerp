/**
 * Hesaplama ve Teklif Motoru v2 — Parça 2 Demo Seed Modülü
 *
 * Kapsam:
 * - 4 Şart ve Koşul Metni Şablonu (isSample: true)
 * - 38 yeni teklif/sürüm kaydı (Parça 1 ile toplam 60):
 *   - Çok sürümlü (v1–v4) teklif grupları (fark ekranı için eklenen/çıkarılan/değişen kalemli)
 *   - 8 durumun tamamı (taslak, onay bekliyor, gönderildi, müşteride, onaylandı, reddedildi, süresi doldu, siparişe dönüştü)
 *   - A/B/C senaryolu teklifler (12 senaryo)
 *   - Marj/iskonto eşiği altında/üstünde yönetici onayı bekleyenler (QuoteApprovalRequest)
 *   - Müşteri onay bağlantıları (aktif, kullanılmış, süresi dolmuş, iptal edilmiş) + müşteri yanıtları
 *   - Siparişe/fatura taslağına/abonelik planına dönüşmüş kayıtlar (QuoteConversionLog, SubscriptionBillingSchedule)
 *   - CRM fırsatlarına (lead) bağlı teklifler
 *   - Çevrimdışı eşitlenmiş örnek kayıtlar (syncedFromOffline: true, serverRecalcDelta)
 *   - PDF arşiv kayıtları ve zaman damgalı aktivite günlüğü
 *
 * Mevcut kayıtlara dokunmaz; tamamen eklemeli, demo kilitli, idempotent ve geri alınabilir.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import {
  formatQuotePdfCode,
  roundMoney,
  runCalculationEngine,
  type CalcLineInput,
  type EngineCalculationInput,
  type ExchangeRateEntry,
} from "@/lib/calculator/engine"

const P2_PREFIX = "hsp2p2-"
const BASE_TS = "2026-12-08T11:30:00.000Z"

function ensureCol(db: Record<string, any[]>, col: string): any[] {
  if (!Array.isArray(db[col])) db[col] = []
  return db[col]
}

function upsert(
  db: Record<string, any[]>,
  col: string,
  items: any[],
  inserted: Record<string, number>,
  skipped: { count: number }
) {
  const list = ensureCol(db, col)
  const existing = new Set(list.map((r) => String(r?.id ?? "")))
  let added = 0
  for (const item of items) {
    if (existing.has(String(item.id))) {
      skipped.count++
      continue
    }
    list.push(item)
    existing.add(String(item.id))
    added++
  }
  inserted[col] = (inserted[col] || 0) + added
}

const TOUCHED_COLS = [
  "quoteTermsTemplate",
  "calculationHistory",
  "calcLine",
  "quoteScenario",
  "quoteApprovalRequest",
  "quoteShareToken",
  "quoteCustomerResponse",
  "quotePdfArchive",
  "quoteConversionLog",
  "subscriptionBillingSchedule",
  "quoteActivityLog",
] as const

export const faz2TeklifYasamDongusuSeedModule: LogisticsSeedModule = {
  moduleKey: "hesaplama-v2-parca2",
  phase: 2,
  seededIdsByCollection: {},
  seededIdPrefixes: [P2_PREFIX],

  seed(db: Record<string, any[]>) {
    const inserted: Record<string, number> = {}
    const skipped = { count: 0 }

    const adminUser =
      (db.user || []).find((u: any) => u.id === "user-admin") ||
      (db.user || []).find((u: any) => u.id === "local-debug-user") ||
      (db.user || [])[0]
    const ownerId = adminUser?.id || "user-admin"
    const ownerName = adminUser?.fullName || "Sistem Yöneticisi"
    const branchId = (db.branch || [])[0]?.id || "local-debug-branch"

    const customers: any[] = db.customer || []
    const leads: any[] = db.lead || []
    const products: any[] = db.product || []
    const orders: any[] = db.order || []
    const fxRates: ExchangeRateEntry[] = (db.exchangeRate || []).map((r: any) => ({
      baseCurrency: r.baseCurrency,
      quoteCurrency: r.quoteCurrency,
      rate: Number(r.rate || 1),
      effectiveDate: String(r.effectiveDate || BASE_TS),
    }))

    const custId = (i: number) => customers[i % Math.max(1, customers.length)]?.id ?? null
    const custName = (i: number) => {
      const c = customers[i % Math.max(1, customers.length)]
      return c?.company || c?.name || "Kurumsal Müşteri"
    }
    const leadId = (i: number) => leads[i % Math.max(1, leads.length)]?.id ?? null
    const prodId = (i: number) => products[i % Math.max(1, products.length)]?.id ?? null
    const existingOrderId = (i: number) => orders[i % Math.max(1, orders.length)]?.id ?? null
    const existingOrderNo = (i: number) => orders[i % Math.max(1, orders.length)]?.orderNumber ?? `ORD-2026-010${i + 1}`

    // 1. Şart ve Koşul Metni Şablonları (isSample: true)
    const termsTemplates = [
      {
        id: `${P2_PREFIX}terms-genel`,
        code: "SRT-GENEL",
        name: "Standart Ticari Teklif Şartları (Örnek Şablon)",
        category: "Genel",
        bodyText:
          "1. Bu teklif belirtilen geçerlilik tarihine kadar opsiyonludur.\n2. Ödeme koşulu: Sipariş onayında %40 avans, teslimatta %60 bakiye.\n3. Dövizli kalemlerde fatura tarihindeki kur tablosu esas alınır.\n4. İşbu metin örnek şablondur; firma politikalarınıza ve hukuk danışmanınıza göre uyarlayınız.",
        isDefault: true,
        isSample: true,
        isActive: true,
        updatedById: ownerId,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${P2_PREFIX}terms-hizmet`,
        code: "SRT-HIZMET",
        name: "Proje & Danışmanlık Hizmet Şartları (Örnek Şablon)",
        category: "Hizmet",
        bodyText:
          "1. Kapsam dışı ek talepler ayrıca fiyatlandırılır ve yeni sürüm onayı ile yürürlüğe girer.\n2. Müşteri kaynaklı bekleme süreleri proje takvimine eklenir.\n3. Fazla mesai ve hafta sonu çalışmaları tarife kartı çarpanları ile faturalanır.",
        isDefault: false,
        isSample: true,
        isActive: true,
        updatedById: ownerId,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${P2_PREFIX}terms-insaat`,
        code: "SRT-INSAAT",
        name: "Metraj & Saha Uygulama Şartları (Örnek Şablon)",
        category: "İnşaat",
        bodyText:
          "1. Nihai hakediş, uygulama sonrası yerinde alınacak kesin metraj ölçümüne göre düzenlenir.\n2. Şantiye elektrik, su ve iş güvenliği erişim izinleri işveren tarafından sağlanır.\n3. Tevkifat uygulanacak kalemler mali müşavir onayına göre faturalandırılır.",
        isDefault: false,
        isSample: true,
        isActive: true,
        updatedById: ownerId,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
      {
        id: `${P2_PREFIX}terms-saas`,
        code: "SRT-SAAS",
        name: "Abonelik / SaaS Kullanım Şartları (Örnek Şablon)",
        category: "Abonelik",
        bodyText:
          "1. Abonelik bedeli seçilen periyot başında faturalandırılır; kurulum bedeli tek seferliktir.\n2. Dönem içi ek kullanıcı artışları kalan dönem üzerinden oransal yansıtılır.\n3. Yenileme dönemi öncesinde taraflar yazılı bildirimle plan değişikliği yapabilir.",
        isDefault: false,
        isSample: true,
        isActive: true,
        updatedById: ownerId,
        createdAt: BASE_TS,
        updatedAt: BASE_TS,
      },
    ]
    upsert(db, "quoteTermsTemplate", termsTemplates, inserted, skipped)

    // Yardımcı: Teklif sürümü üretici
    const calcRecords: any[] = []
    const calcLines: any[] = []
    const scenarios: any[] = []
    const approvals: any[] = []
    const shareTokens: any[] = []
    const customerResponses: any[] = []
    const pdfArchives: any[] = []
    const conversionLogs: any[] = []
    const subSchedules: any[] = []
    const activities: any[] = []

    const buildVersion = (opts: {
      id: string
      groupId: string
      quoteNumber: string
      versionNo: number
      isLatestVersion: boolean
      isLocked: boolean
      isLatestApproved?: boolean
      parentVersionId?: string | null
      revisionReason: string
      title: string
      status: string
      daysAgo: number
      validDaysFromNow: number
      custIdx: number
      leadIdx?: number
      pricingModel: EngineCalculationInput["pricingModel"]
      currency?: string
      costCurrency?: string
      globalDiscountPercent?: number
      lines: CalcLineInput[]
      syncedFromOffline?: boolean
      offlineClientTotal?: number | null
      convertedOrderIdx?: number
      convertedInvoiceNo?: string
      notes?: string
    }) => {
      const createdAt = new Date(new Date("2026-12-08T12:00:00.000Z").getTime() - opts.daysAgo * 86400000).toISOString()
      const validUntil = new Date(new Date("2026-12-08T12:00:00.000Z").getTime() + opts.validDaysFromNow * 86400000).toISOString()
      const input: EngineCalculationInput = {
        pricingModel: opts.pricingModel,
        currency: opts.currency || "TRY",
        costCurrency: opts.costCurrency || opts.currency || "TRY",
        calculationDate: createdAt,
        globalDiscountPercent: opts.globalDiscountPercent ?? 0,
        lines: opts.lines,
        exchangeRates: fxRates,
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
      const res = runCalculationEngine(input)
      const recalcDelta =
        typeof opts.offlineClientTotal === "number"
          ? roundMoney(res.roundedGrandTotal - opts.offlineClientTotal)
          : null

      const rec = {
        id: opts.id,
        userId: ownerId,
        productCost: res.directCostTotal,
        totalCost: res.totalCost,
        appliedProfitRate: res.markupPercent,
        profitAmount: res.netProfit,
        totalPrice: res.grossTotal,
        finalPrice: res.roundedGrandTotal,
        roundingStrategy: "none",
        createdAt,
        updatedAt: createdAt,
        schemaVersion: 2,
        code: `${opts.quoteNumber}-v${opts.versionNo}`,
        quoteGroupId: opts.groupId,
        quoteNumber: opts.quoteNumber,
        parentVersionId: opts.parentVersionId ?? null,
        revisionReason: opts.revisionReason,
        createdByName: ownerName,
        isLatestVersion: opts.isLatestVersion,
        isLocked: opts.isLocked,
        isLatestApproved: Boolean(opts.isLatestApproved),
        title: opts.title,
        pricingModel: opts.pricingModel,
        currency: res.currency,
        costCurrency: res.costCurrency,
        exchangeRate: res.exchangeRateUsed,
        exchangeRateDate: res.exchangeRateDate,
        customerId: custId(opts.custIdx),
        leadId: opts.leadIdx !== undefined ? leadId(opts.leadIdx) : null,
        orderId: opts.convertedOrderIdx !== undefined ? existingOrderId(opts.convertedOrderIdx) : null,
        branchId,
        status: opts.status,
        versionNo: opts.versionNo,
        validUntil,
        termsTemplateId: `${P2_PREFIX}terms-genel`,
        termsTextSnapshot: termsTemplates[0].bodyText,
        sentAt: ["sent", "customer_pending", "approved", "rejected", "expired", "converted"].includes(opts.status)
          ? createdAt
          : null,
        approvedAt: ["approved", "converted"].includes(opts.status) ? createdAt : null,
        approvedById: ["approved", "converted"].includes(opts.status) ? ownerId : null,
        rejectedAt: opts.status === "rejected" ? createdAt : null,
        rejectionReason: opts.status === "rejected" ? "Bütçe sınırı nedeniyle teklif kapsam dışı bırakıldı." : null,
        expiredAt: opts.status === "expired" ? validUntil : null,
        convertedAt: opts.status === "converted" ? createdAt : null,
        convertedOrderId: opts.convertedOrderIdx !== undefined ? existingOrderId(opts.convertedOrderIdx) : null,
        convertedInvoiceDocNo: opts.convertedInvoiceNo ?? null,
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
        appliedRulesJson: JSON.stringify(res.appliedRules),
        costBreakdownJson: JSON.stringify(res.costLayers),
        variablesSnapshotJson: JSON.stringify(res.resolvedVariables),
        calculationInputJson: JSON.stringify(input),
        calculationResultJson: JSON.stringify(res),
        notes: opts.notes ?? null,
        clientSyncId: opts.syncedFromOffline ? `${P2_PREFIX}offsync-${opts.id}` : null,
        syncedFromOffline: Boolean(opts.syncedFromOffline),
        offlineClientTotal: opts.offlineClientTotal ?? null,
        serverRecalcDelta: recalcDelta,
      }
      calcRecords.push(rec)

      opts.lines.forEach((lIn, i) => {
        const lOut = res.lines[i]
        calcLines.push({
          id: `${opts.id}-ln-${i + 1}`,
          calculationId: opts.id,
          sortOrder: i + 1,
          lineType: lIn.lineType || "item",
          name: lIn.name,
          productId: lIn.productId ?? null,
          inventoryItemId: lIn.inventoryItemId ?? null,
          pricingModel: lIn.pricingModel,
          quantity: lIn.quantity,
          unitCode: lOut?.unitCode || lIn.unitCode || "ADET",
          unitPrice: lOut?.effectiveUnitPrice ?? lIn.unitPrice,
          unitCost: lIn.unitCost,
          costCurrency: lIn.costCurrency || res.costCurrency,
          discountPercent: lIn.discountPercent ?? 0,
          discountAmount: lIn.discountAmount ?? 0,
          taxRatePercent: lIn.taxRatePercent ?? 0,
          withholdingNumerator: lIn.withholdingNumerator ?? null,
          withholdingDenominator: lIn.withholdingDenominator ?? null,
          isOptional: false,
          isSelected: true,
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
      })

      return { rec, res }
    }

    // ── GRUP 1: 4 SÜRÜMLÜ TEKLİF (v1 → v2 → v3 [En Son Onaylı] → v4 [Revizyon]) — Fark ekranı şovu!
    const g1 = `${P2_PREFIX}grp-2001`
    buildVersion({
      id: `${P2_PREFIX}q-2001-v1`, groupId: g1, quoteNumber: "TKL-2026-2001", versionNo: 1,
      isLatestVersion: false, isLocked: true, revisionReason: "İlk keşif taslağı",
      title: "Ziraat Bankası Kurumsal Portal & Baskı Yenileme", status: "draft",
      daysAgo: 18, validDaysFromNow: 12, custIdx: 0, leadIdx: 0, pricingModel: "mixed",
      lines: [
        { name: "Kurumsal Portal UX Tasarımı", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 95000, unitCost: 48000, taxRatePercent: 20 },
        { name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed", quantity: 20, unitCode: "PAKET", unitPrice: 1850, unitCost: 900, taxRatePercent: 20 },
        { name: "Eski Sistem Bakım Modülü", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 24000, unitCost: 11000, taxRatePercent: 20 },
      ],
    })
    buildVersion({
      id: `${P2_PREFIX}q-2001-v2`, groupId: g1, quoteNumber: "TKL-2026-2001", versionNo: 2,
      isLatestVersion: false, isLocked: true, parentVersionId: `${P2_PREFIX}q-2001-v1`,
      revisionReason: "Eski bakım çıkarıldı, mobil entegrasyon eklendi, broşür 35 pakete çıktı",
      title: "Ziraat Bankası Kurumsal Portal & Baskı Yenileme", status: "sent",
      daysAgo: 14, validDaysFromNow: 12, custIdx: 0, leadIdx: 0, pricingModel: "mixed",
      lines: [
        { name: "Kurumsal Portal UX Tasarımı", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 105000, unitCost: 50000, taxRatePercent: 20 },
        { name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed", quantity: 35, unitCode: "PAKET", unitPrice: 1720, unitCost: 870, taxRatePercent: 20 },
        { name: "Mobil Uygulama API Entegrasyonu", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 64000, unitCost: 31000, taxRatePercent: 20 },
      ],
    })
    const g1v3 = buildVersion({
      id: `${P2_PREFIX}q-2001-v3`, groupId: g1, quoteNumber: "TKL-2026-2001", versionNo: 3,
      isLatestVersion: false, isLocked: true, isLatestApproved: true, parentVersionId: `${P2_PREFIX}q-2001-v2`,
      revisionReason: "Müşteri pazarlığı sonrası %6 iskonto ve SLA eğitimi eklendi — onaylandı",
      title: "Ziraat Bankası Kurumsal Portal & Baskı Yenileme", status: "approved",
      daysAgo: 9, validDaysFromNow: 15, custIdx: 0, leadIdx: 0, pricingModel: "mixed", globalDiscountPercent: 6,
      lines: [
        { name: "Kurumsal Portal UX Tasarımı", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 105000, unitCost: 50000, taxRatePercent: 20 },
        { name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed", quantity: 40, unitCode: "PAKET", unitPrice: 1650, unitCost: 860, discountPercent: 5, taxRatePercent: 20 },
        { name: "Mobil Uygulama API Entegrasyonu", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 64000, unitCost: 31000, taxRatePercent: 20 },
        { name: "Yerinde Yönetici Eğitimi (2 Gün)", pricingModel: "fixed", quantity: 2, unitCode: "GUN", unitPrice: 9500, unitCost: 4200, taxRatePercent: 20 },
      ],
    })
    const g1v4 = buildVersion({
      id: `${P2_PREFIX}q-2001-v4`, groupId: g1, quoteNumber: "TKL-2026-2001", versionNo: 4,
      isLatestVersion: true, isLocked: false, parentVersionId: `${P2_PREFIX}q-2001-v3`,
      revisionReason: "Ek şube Roll-up ve 7/24 SLA seçeneği için yeni revizyon",
      title: "Ziraat Bankası Kurumsal Portal & Baskı Yenileme", status: "customer_pending",
      daysAgo: 2, validDaysFromNow: 14, custIdx: 0, leadIdx: 0, pricingModel: "mixed", globalDiscountPercent: 5,
      lines: [
        { name: "Kurumsal Portal UX Tasarımı", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 105000, unitCost: 50000, taxRatePercent: 20 },
        { name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed", quantity: 45, unitCode: "PAKET", unitPrice: 1620, unitCost: 850, discountPercent: 5, taxRatePercent: 20 },
        { name: "Mobil Uygulama API Entegrasyonu", pricingModel: "fixed", quantity: 1, unitCode: "PAKET", unitPrice: 68000, unitCost: 32000, taxRatePercent: 20 },
        { name: "Roll-up Banner (85x200 cm)", productId: prodId(2), pricingModel: "fixed", quantity: 15, unitCode: "ADET", unitPrice: 1900, unitCost: 980, taxRatePercent: 20 },
      ],
    })

    // ── GRUP 2: 3 SÜRÜMLÜ İNŞAAT METRAJ (v3 Siparişe + Fatura Taslağına Dönüştü!)
    const g2 = `${P2_PREFIX}grp-2002`
    buildVersion({
      id: `${P2_PREFIX}q-2002-v1`, groupId: g2, quoteNumber: "TKL-2026-2002", versionNo: 1,
      isLatestVersion: false, isLocked: true, revisionReason: "İlk keşif metrajı",
      title: "Koç Holding Depo Cephe & Zemin Yenileme", status: "sent",
      daysAgo: 16, validDaysFromNow: 10, custIdx: 4, pricingModel: "dimension_based",
      lines: [
        { name: "Cephe Yalıtım Kaplama", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 1180, unitCost: 690, taxRatePercent: 20, dimension: { mode: "area", width: 25, length: 12, wasteFactorPercent: 10, minQuantity: 50 } },
      ],
    })
    buildVersion({
      id: `${P2_PREFIX}q-2002-v2`, groupId: g2, quoteNumber: "TKL-2026-2002", versionNo: 2,
      isLatestVersion: false, isLocked: true, parentVersionId: `${P2_PREFIX}q-2002-v1`,
      revisionReason: "4/10 tevkifat ve zemin epoksi kalemi eklendi",
      title: "Koç Holding Depo Cephe & Zemin Yenileme", status: "customer_pending",
      daysAgo: 11, validDaysFromNow: 10, custIdx: 4, pricingModel: "dimension_based",
      lines: [
        { name: "Cephe Yalıtım Kaplama", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 1180, unitCost: 690, taxRatePercent: 20, withholdingNumerator: 4, withholdingDenominator: 10, dimension: { mode: "area", width: 28, length: 12, wasteFactorPercent: 10, minQuantity: 50 } },
        { name: "Endüstriyel Zemin Epoksi", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 740, unitCost: 420, taxRatePercent: 20, dimension: { mode: "area", width: 30, length: 15, wasteFactorPercent: 6, minQuantity: 50 } },
      ],
    })
    const g2v3 = buildVersion({
      id: `${P2_PREFIX}q-2002-v3`, groupId: g2, quoteNumber: "TKL-2026-2002", versionNo: 3,
      isLatestVersion: true, isLocked: true, isLatestApproved: true, parentVersionId: `${P2_PREFIX}q-2002-v2`,
      revisionReason: "Kesin metraj onaylandı ve siparişe dönüştü",
      title: "Koç Holding Depo Cephe & Zemin Yenileme", status: "converted",
      daysAgo: 6, validDaysFromNow: 14, custIdx: 4, pricingModel: "dimension_based",
      convertedOrderIdx: 0, convertedInvoiceNo: "FTR20260002002",
      lines: [
        { name: "Cephe Yalıtım Kaplama", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 1200, unitCost: 690, taxRatePercent: 20, withholdingNumerator: 4, withholdingDenominator: 10, dimension: { mode: "area", width: 30, length: 12, wasteFactorPercent: 10, minQuantity: 50 } },
        { name: "Endüstriyel Zemin Epoksi", pricingModel: "dimension_based", quantity: 1, unitCode: "M2", unitPrice: 740, unitCost: 420, taxRatePercent: 20, dimension: { mode: "area", width: 30, length: 15, wasteFactorPercent: 6, minQuantity: 50 } },
      ],
    })

    // ── GRUP 3: 3 SÜRÜMLÜ ABONELİK (v3 Siparişe + Abonelik Fatura Planına Dönüştü!)
    const g3 = `${P2_PREFIX}grp-2003`
    buildVersion({
      id: `${P2_PREFIX}q-2003-v1`, groupId: g3, quoteNumber: "TKL-2026-2003", versionNo: 1,
      isLatestVersion: false, isLocked: true, revisionReason: "Aylık 15 kullanıcı başlangıç teklifi",
      title: "Garanti BBVA Bölge Müdürlüğü ERP Aboneliği", status: "sent",
      daysAgo: 15, validDaysFromNow: 10, custIdx: 3, leadIdx: 1, pricingModel: "subscription",
      lines: [
        { name: "Profesyonel Büyüme Planı (15 Kullanıcı)", pricingModel: "subscription", quantity: 1, unitCode: "AY", unitPrice: 12900, unitCost: 2600, taxRatePercent: 20, subscription: { tier: "professional", billingPeriod: "monthly", recurringPrice: 12900, recurringCost: 2600, setupFee: 12000, setupCost: 4200, includedSeats: 15, seatCount: 15, extraSeatPrice: 550, extraSeatCost: 110, assumedMonthlyChurnPct: 2.8, assumedLifetimeMonths: 36 } },
      ],
    })
    buildVersion({
      id: `${P2_PREFIX}q-2003-v2`, groupId: g3, quoteNumber: "TKL-2026-2003", versionNo: 2,
      isLatestVersion: false, isLocked: true, parentVersionId: `${P2_PREFIX}q-2003-v1`,
      revisionReason: "25 kullanıcıya yükseltildi",
      title: "Garanti BBVA Bölge Müdürlüğü ERP Aboneliği", status: "customer_pending",
      daysAgo: 10, validDaysFromNow: 12, custIdx: 3, leadIdx: 1, pricingModel: "subscription",
      lines: [
        { name: "Profesyonel Büyüme Planı (25 Kullanıcı)", pricingModel: "subscription", quantity: 1, unitCode: "AY", unitPrice: 12900, unitCost: 2600, taxRatePercent: 20, subscription: { tier: "professional", billingPeriod: "monthly", recurringPrice: 12900, recurringCost: 2600, setupFee: 12000, setupCost: 4200, includedSeats: 15, seatCount: 25, extraSeatPrice: 550, extraSeatCost: 110, assumedMonthlyChurnPct: 2.5, assumedLifetimeMonths: 36 } },
      ],
    })
    const g3v3 = buildVersion({
      id: `${P2_PREFIX}q-2003-v3`, groupId: g3, quoteNumber: "TKL-2026-2003", versionNo: 3,
      isLatestVersion: true, isLocked: true, isLatestApproved: true, parentVersionId: `${P2_PREFIX}q-2003-v2`,
      revisionReason: "Yıllık Kurumsal Plana geçildi ve sözleşme dönüştürüldü",
      title: "Garanti BBVA Bölge Müdürlüğü ERP Aboneliği", status: "converted",
      daysAgo: 4, validDaysFromNow: 20, custIdx: 3, leadIdx: 1, pricingModel: "subscription",
      convertedOrderIdx: 1,
      lines: [
        { name: "Kurumsal Yıllık Lisans Planı (55 Kullanıcı)", pricingModel: "subscription", quantity: 1, unitCode: "YIL", unitPrice: 288000, unitCost: 54000, taxRatePercent: 20, subscription: { tier: "enterprise", billingPeriod: "yearly", recurringPrice: 288000, recurringCost: 54000, setupFee: 45000, setupCost: 18000, firstPeriodDiscountPct: 5, includedSeats: 50, seatCount: 55, extraSeatPrice: 4800, extraSeatCost: 950, assumedMonthlyChurnPct: 1.5, assumedLifetimeMonths: 48 } },
      ],
    })

    // ── GRUP 4: 2 SÜRÜMLÜ AJANS SPRİNT
    const g4 = `${P2_PREFIX}grp-2004`
    buildVersion({
      id: `${P2_PREFIX}q-2004-v1`, groupId: g4, quoteNumber: "TKL-2026-2004", versionNo: 1,
      isLatestVersion: false, isLocked: true, revisionReason: "2 sprint ilk tahmin",
      title: "Vodafone Kurumsal Kampanya Mikro Sitesi", status: "sent",
      daysAgo: 12, validDaysFromNow: 6, custIdx: 2, pricingModel: "time_based",
      lines: [
        { name: "Kıdemli Yazılım Mimarı", pricingModel: "time_based", quantity: 10, duration: 10, teamSize: 2, unitCode: "GUN", unitPrice: 14500, unitCost: 7200, taxRatePercent: 20, rateCard: { billingUnit: "man_day", standardRate: 14500, minDuration: 5, costRate: 7200 } },
      ],
    })
    const g4v2 = buildVersion({
      id: `${P2_PREFIX}q-2004-v2`, groupId: g4, quoteNumber: "TKL-2026-2004", versionNo: 2,
      isLatestVersion: true, isLocked: false, parentVersionId: `${P2_PREFIX}q-2004-v1`,
      revisionReason: "UI/UX tasarımcı 6 gün eklendi ve 12 güne uzatıldı",
      title: "Vodafone Kurumsal Kampanya Mikro Sitesi", status: "customer_pending",
      daysAgo: 3, validDaysFromNow: 4, custIdx: 2, pricingModel: "time_based",
      lines: [
        { name: "Kıdemli Yazılım Mimarı", pricingModel: "time_based", quantity: 12, duration: 12, teamSize: 2, unitCode: "GUN", unitPrice: 14500, unitCost: 7200, taxRatePercent: 20, rateCard: { billingUnit: "man_day", standardRate: 14500, minDuration: 5, costRate: 7200 } },
        { name: "Ürün & Arayüz Tasarımcısı (UI/UX)", pricingModel: "time_based", quantity: 6, duration: 6, teamSize: 1, unitCode: "GUN", unitPrice: 9800, unitCost: 4800, taxRatePercent: 20, rateCard: { billingUnit: "day", standardRate: 9800, minDuration: 3, costRate: 4800 } },
      ],
    })

    // ── DİĞER 26 FARKLI TEKLİF (Toplam 38 yeni kayıt: her durum, marj onayı bekleyen, süresi dolan, çevrimdışı eşitlenen, dövizli, CRM fırsatlı!)
    const extraSpecs = [
      // 4 adet YÖNETİCİ ONAYI BEKLEYEN (marj eşiği altı veya yüksek iskonto!)
      { num: "2005", title: "Çiçek Sepeti İhale Baskı — Düşük Marj Onayı", status: "pending_approval", model: "tiered" as const, custIdx: 1, daysAgo: 2, valid: 10, disc: 18, lines: [{ name: "Kuşe Broşür Toptan", productId: prodId(0), pricingModel: "fixed" as const, quantity: 120, unitCode: "PAKET", unitPrice: 1250, unitCost: 920, taxRatePercent: 20 }], trigger: "both" as const },
      { num: "2006", title: "Migros Promosyon USB — Yüksek İskonto Onayı (%20)", status: "pending_approval", model: "fixed" as const, custIdx: 5, leadIdx: 0, daysAgo: 1, valid: 14, disc: 20, lines: [{ name: "Logo Baskılı Metal USB 32GB", productId: prodId(4), pricingModel: "fixed" as const, quantity: 30, unitCode: "PAKET", unitPrice: 4200, unitCost: 2350, taxRatePercent: 20 }], trigger: "high_discount" as const },
      { num: "2007", title: "İthal LED Tabela USD Maliyet — Marj Eşiği Altı", status: "pending_approval", model: "cost_plus" as const, custIdx: 6, daysAgo: 3, valid: 8, disc: 4, cur: "TRY", costCur: "USD", lines: [{ name: "LED Panel Modül (USD)", pricingModel: "cost_plus" as const, quantity: 25, unitCode: "ADET", unitPrice: 0, unitCost: 140, costCurrency: "USD", costMultiplier: 1.16, taxRatePercent: 20 }], trigger: "low_margin" as const },
      { num: "2008", title: "LC Waikiki Mağaza Açılış — Özel İskonto Onayı", status: "pending_approval", model: "bundle" as const, custIdx: 7, leadIdx: 1, daysAgo: 1, valid: 12, disc: 17, lines: [{ name: "Mağaza Tabela & Giydirme Seti", pricingModel: "fixed" as const, quantity: 3, unitCode: "PAKET", unitPrice: 82000, unitCost: 59000, taxRatePercent: 20 }], trigger: "both" as const },

      // 4 adet SÜRESİ DOLMAK ÜZERE OLAN / TAKİP GEREKTİREN
      { num: "2009", title: "Anadolu Grup Yıllık Bakım Paketi (2 Gün Kaldı)", status: "sent", model: "bundle" as const, custIdx: 8, daysAgo: 13, valid: 2, disc: 5, lines: [{ name: "Periyodik Bakım & SLA", pricingModel: "fixed" as const, quantity: 1, unitCode: "YIL", unitPrice: 78000, unitCost: 39000, taxRatePercent: 20 }] },
      { num: "2010", title: "Eczacıbaşı Showroom Cephe Uygulaması (3 Gün Kaldı)", status: "customer_pending", model: "dimension_based" as const, custIdx: 9, leadIdx: 2, daysAgo: 11, valid: 3, disc: 0, lines: [{ name: "Kompozit Cephe Giydirme", pricingModel: "dimension_based" as const, quantity: 1, unitCode: "M2", unitPrice: 1750, unitCost: 920, taxRatePercent: 20, dimension: { mode: "area" as const, width: 18, length: 6, wasteFactorPercent: 10, minQuantity: 20 } }] },
      { num: "2011", title: "B2B Bulut ERP Başlangıç Aboneliği (1 Gün Kaldı)", status: "sent", model: "subscription" as const, custIdx: 10, daysAgo: 14, valid: 1, disc: 0, lines: [{ name: "Başlangıç Bulut ERP (8 Kullanıcı)", pricingModel: "subscription" as const, quantity: 1, unitCode: "AY", unitPrice: 4900, unitCost: 1150, taxRatePercent: 20, subscription: { tier: "starter" as const, billingPeriod: "monthly" as const, recurringPrice: 4900, recurringCost: 1150, setupFee: 4500, setupCost: 1800, includedSeats: 5, seatCount: 8, extraSeatPrice: 450, extraSeatCost: 95, assumedMonthlyChurnPct: 4.5, assumedLifetimeMonths: 24 } }] },
      { num: "2012", title: "Avrupa İhracat Danışmanlık Teklifi (EUR, 5 Gün Kaldı)", status: "sent", model: "time_based" as const, custIdx: 11, daysAgo: 9, valid: 5, disc: 0, cur: "EUR", costCur: "EUR", lines: [{ name: "Global Solutions Architect", pricingModel: "time_based" as const, quantity: 10, duration: 10, teamSize: 1, unitCode: "GUN", unitPrice: 580, unitCost: 260, costCurrency: "EUR", taxRatePercent: 0, rateCard: { billingUnit: "man_day" as const, standardRate: 580, minDuration: 5, costRate: 260, currency: "EUR" } }] },

      // 4 adet SÜRESİ DOLMUŞ (expired)
      { num: "2013", title: "Kasım 2026 Fuar Stand & Baskı Teklifi", status: "expired", model: "fixed" as const, custIdx: 2, daysAgo: 28, valid: -6, disc: 0, lines: [{ name: "Fuar Stand Kurulumu", pricingModel: "fixed" as const, quantity: 1, unitCode: "PAKET", unitPrice: 145000, unitCost: 82000, taxRatePercent: 20 }] },
      { num: "2014", title: "Kademeli Tekstil Promosyon Teklifi", status: "expired", model: "tiered" as const, custIdx: 5, daysAgo: 25, valid: -4, disc: 0, lines: [{ name: "Baskılı Kurumsal Polo Tişört", pricingModel: "fixed" as const, quantity: 150, unitCode: "ADET", unitPrice: 355, unitCost: 195, taxRatePercent: 10 }] },
      { num: "2015", title: "Saha Otomasyon Bakım Teklifi (Eski)", status: "expired", model: "time_based" as const, custIdx: 6, daysAgo: 30, valid: -10, disc: 0, lines: [{ name: "PLC Teknisyen Desteği", pricingModel: "time_based" as const, quantity: 24, duration: 24, teamSize: 1, unitCode: "SAAT", unitPrice: 1950, unitCost: 980, taxRatePercent: 20, rateCard: { billingUnit: "hour" as const, standardRate: 1950, minDuration: 4, costRate: 980 } }] },
      { num: "2016", title: "Eski Dönem USD Donanım Teklifi", status: "expired", model: "cost_plus" as const, custIdx: 7, daysAgo: 27, valid: -5, disc: 0, cur: "USD", costCur: "USD", lines: [{ name: "Endüstriyel Barkod Terminali", pricingModel: "cost_plus" as const, quantity: 12, unitCode: "ADET", unitPrice: 0, unitCost: 420, costCurrency: "USD", costMultiplier: 1.35, taxRatePercent: 20 }] },

      // 3 adet REDDEDİLMİŞ (rejected)
      { num: "2017", title: "Özel Yazılım Modülü — Müşteri Reddi", status: "rejected", model: "time_based" as const, custIdx: 8, daysAgo: 17, valid: 5, disc: 0, lines: [{ name: "Özel ERP Entegrasyon Geliştirme", pricingModel: "time_based" as const, quantity: 25, duration: 25, teamSize: 2, unitCode: "GUN", unitPrice: 14500, unitCost: 7200, taxRatePercent: 20, rateCard: { billingUnit: "man_day" as const, standardRate: 14500, minDuration: 5, costRate: 7200 } }] },
      { num: "2018", title: "Komple Bina Cephe Giydirme — Bütçe Reddi", status: "rejected", model: "dimension_based" as const, custIdx: 9, daysAgo: 19, valid: 4, disc: 5, lines: [{ name: "Cam Giydirme & Alüminyum", pricingModel: "dimension_based" as const, quantity: 1, unitCode: "M2", unitPrice: 2450, unitCost: 1380, taxRatePercent: 20, dimension: { mode: "area" as const, width: 40, length: 18, wasteFactorPercent: 12, minQuantity: 50 } }] },
      { num: "2019", title: "VIP Etkinlik Paket — Tarih Uyuşmazlığı Reddi", status: "rejected", model: "bundle" as const, custIdx: 10, daysAgo: 14, valid: 6, disc: 0, lines: [{ name: "VIP Kurumsal Etkinlik Paketi", pricingModel: "fixed" as const, quantity: 1, unitCode: "PAKET", unitPrice: 92000, unitCost: 48000, taxRatePercent: 20 }] },

      // 4 adet ONAYLANDI (dönüştürmeye hazır!)
      { num: "2020", title: "Kurumsal Marka Lansman Paketi (Onaylı)", status: "approved", model: "bundle" as const, custIdx: 1, daysAgo: 3, valid: 15, disc: 5, lines: [{ name: "Kurumsal Marka Lansman Paketi", pricingModel: "fixed" as const, quantity: 2, unitCode: "PAKET", unitPrice: 36500, unitCost: 19200, taxRatePercent: 20 }] },
      { num: "2021", title: "Üretim BOM VIP Aranjman 60 Adet (Onaylı)", status: "approved", model: "cost_plus" as const, custIdx: 2, daysAgo: 2, valid: 18, disc: 0, lines: [{ name: "VIP Seramik Aranjman BOM", pricingModel: "cost_plus" as const, quantity: 60, unitCode: "ADET", unitPrice: 0, unitCost: 720, costCurrency: "TRY", costMultiplier: 1.7, taxRatePercent: 20 }] },
      { num: "2022", title: "Profesyonel SaaS 30 Kullanıcı Yıllık (Onaylı)", status: "approved", model: "subscription" as const, custIdx: 4, leadIdx: 2, daysAgo: 1, valid: 20, disc: 0, lines: [{ name: "Profesyonel Plan (30 Kullanıcı)", pricingModel: "subscription" as const, quantity: 1, unitCode: "AY", unitPrice: 12900, unitCost: 2600, taxRatePercent: 20, subscription: { tier: "professional" as const, billingPeriod: "monthly" as const, recurringPrice: 12900, recurringCost: 2600, setupFee: 15000, setupCost: 5000, includedSeats: 15, seatCount: 30, extraSeatPrice: 550, extraSeatCost: 110, assumedMonthlyChurnPct: 2.5, assumedLifetimeMonths: 36 } }] },
      { num: "2023", title: "Ankara Şube Işıklı Kutu Harf Tabela (Onaylı)", status: "approved", model: "dimension_based" as const, custIdx: 5, daysAgo: 4, valid: 12, disc: 3, lines: [{ name: "Işıklı Pleksi Kutu Harf", productId: prodId(3), pricingModel: "fixed" as const, quantity: 14, unitCode: "M", unitPrice: 7800, unitCost: 4200, taxRatePercent: 20 }] },

      // 3 adet SİPARİŞE DÖNÜŞMÜŞ (converted + sipariş/fatura bağlantısı)
      { num: "2024", title: "E-Ticaret Hızlı Başlangıç & ERP Entegrasyon (Siparişe Dönüştü)", status: "converted", model: "bundle" as const, custIdx: 6, daysAgo: 7, valid: 15, disc: 0, orderIdx: 2, invNo: "FTR20260002024", lines: [{ name: "E-Ticaret Başlangıç Paketi", pricingModel: "fixed" as const, quantity: 1, unitCode: "PAKET", unitPrice: 125000, unitCost: 64000, taxRatePercent: 20 }] },
      { num: "2025", title: "Kurumsal Kartvizit & Broşür 100 Paket (Siparişe Dönüştü)", status: "converted", model: "tiered" as const, custIdx: 7, daysAgo: 8, valid: 15, disc: 0, orderIdx: 0, invNo: "FTR20260002025", lines: [{ name: "Mat Selefonlu Kartvizit", productId: prodId(1), pricingModel: "fixed" as const, quantity: 100, unitCode: "KUTU", unitPrice: 520, unitCost: 245, taxRatePercent: 20 }] },
      { num: "2026", title: "MENA Bulut Abonelik Lisansı USD (Siparişe Dönüştü)", status: "converted", model: "subscription" as const, custIdx: 8, daysAgo: 5, valid: 25, disc: 0, cur: "USD", costCur: "USD", orderIdx: 1, lines: [{ name: "Enterprise Cloud Subscription (USD)", pricingModel: "subscription" as const, quantity: 1, unitCode: "YIL", unitPrice: 11400, unitCost: 2200, costCurrency: "USD", taxRatePercent: 0, subscription: { tier: "enterprise" as const, billingPeriod: "yearly" as const, recurringPrice: 11400, recurringCost: 2200, setupFee: 2000, setupCost: 700, includedSeats: 30, seatCount: 40, extraSeatPrice: 180, extraSeatCost: 35, assumedMonthlyChurnPct: 2, assumedLifetimeMonths: 36 } }] },

      // 4 adet ÇEVRİMDIŞI EŞİTLENMİŞ & TASLAK (offline sync örnekleri + saha hızlı teklif)
      { num: "2027", title: "Saha Ziyareti — Çevrimdışı Eşitlenmiş Baskı Teklifi", status: "draft", model: "fixed" as const, custIdx: 9, daysAgo: 1, valid: 15, disc: 0, offline: true, offlineClientTotal: 42800, lines: [{ name: "Kuşe Kağıt Broşür (1000 Adet)", productId: prodId(0), pricingModel: "fixed" as const, quantity: 20, unitCode: "PAKET", unitPrice: 1850, unitCost: 890, taxRatePercent: 20 }] },
      { num: "2028", title: "Saha Keşif — Çevrimdışı Eşitlenmiş Tabela Ölçüsü", status: "sent", model: "dimension_based" as const, custIdx: 10, daysAgo: 2, valid: 14, disc: 5, offline: true, offlineClientTotal: 54000, lines: [{ name: "Vitrin Folyo & Cephe Kaplama", pricingModel: "dimension_based" as const, quantity: 1, unitCode: "M2", unitPrice: 1450, unitCost: 780, taxRatePercent: 20, dimension: { mode: "area" as const, width: 12, length: 3, wasteFactorPercent: 10, minQuantity: 10 } }] },
      { num: "2029", title: "Taslak — Yeni Şube Yıllık Bakım Çalışması", status: "draft", model: "fixed" as const, custIdx: 11, daysAgo: 0, valid: 15, disc: 0, lines: [{ name: "3 Aylık Periyodik Bakım", pricingModel: "fixed" as const, quantity: 4, unitCode: "ADET", unitPrice: 12500, unitCost: 6200, taxRatePercent: 20 }] },
      { num: "2030", title: "Taslak — Karma Donanım & Kurulum Teklifi (USD Maliyet)", status: "draft", model: "mixed" as const, custIdx: 3, leadIdx: 0, daysAgo: 0, valid: 15, disc: 0, cur: "TRY", costCur: "USD", lines: [{ name: "Endüstriyel Panel (USD)", pricingModel: "cost_plus" as const, quantity: 4, unitCode: "ADET", unitPrice: 0, unitCost: 410, costCurrency: "USD", costMultiplier: 1.45, taxRatePercent: 20 }, { name: "Saha Devreye Alma", pricingModel: "fixed" as const, quantity: 2, unitCode: "GUN", unitPrice: 6400, unitCost: 3400, taxRatePercent: 20 }] },
    ]

    for (const sp of extraSpecs) {
      const id = `${P2_PREFIX}q-${sp.num}-v1`
      const grp = `${P2_PREFIX}grp-${sp.num}`
      const built = buildVersion({
        id,
        groupId: grp,
        quoteNumber: `TKL-2026-${sp.num}`,
        versionNo: 1,
        isLatestVersion: true,
        isLocked: sp.status === "approved" || sp.status === "converted",
        isLatestApproved: sp.status === "approved" || sp.status === "converted",
        revisionReason: sp.offline ? "Saha çevrimdışı taslaktan eşitlendi" : "İlk teklif sürümü",
        title: sp.title,
        status: sp.status,
        daysAgo: sp.daysAgo,
        validDaysFromNow: sp.valid,
        custIdx: sp.custIdx,
        leadIdx: sp.leadIdx,
        pricingModel: sp.model,
        currency: sp.cur || "TRY",
        costCurrency: sp.costCur || sp.cur || "TRY",
        globalDiscountPercent: sp.disc,
        lines: sp.lines,
        syncedFromOffline: Boolean(sp.offline),
        offlineClientTotal: sp.offlineClientTotal ?? null,
        convertedOrderIdx: sp.orderIdx,
        convertedInvoiceNo: sp.invNo,
      })

      if (sp.status === "pending_approval") {
        approvals.push({
          id: `${P2_PREFIX}ap-${sp.num}`,
          calculationId: id,
          quoteGroupId: grp,
          quoteNumber: `TKL-2026-${sp.num}`,
          versionNo: 1,
          requestedById: ownerId,
          requestedByName: ownerName,
          reason: "Eşik kontrolü nedeniyle yönetici onayı bekliyor.",
          triggerType: sp.trigger || "low_margin",
          currentMarginPct: built.res.marginPercent,
          currentDiscountPct: sp.disc,
          thresholdSnapshotJson: JSON.stringify({ approvalMinMarginPct: 18, approvalDiscountThresholdPct: 15 }),
          status: "pending",
          createdAt: built.rec.createdAt,
          updatedAt: built.rec.createdAt,
        })
      }

      if (sp.status === "converted") {
        conversionLogs.push({
          id: `${P2_PREFIX}conv-ord-${sp.num}`,
          calculationId: id,
          quoteGroupId: grp,
          versionNo: 1,
          targetType: "order",
          idempotencyKey: `${id}:order`,
          targetEntityId: existingOrderId(sp.orderIdx ?? 0) || `${P2_PREFIX}ord-${sp.num}`,
          targetReferenceNo: existingOrderNo(sp.orderIdx ?? 0),
          convertedById: ownerId,
          convertedAt: built.rec.createdAt,
          createdAt: built.rec.createdAt,
        })
        if (sp.invNo) {
          conversionLogs.push({
            id: `${P2_PREFIX}conv-inv-${sp.num}`,
            calculationId: id,
            quoteGroupId: grp,
            versionNo: 1,
            targetType: "invoice_draft",
            idempotencyKey: `${id}:invoice_draft`,
            targetEntityId: `ettn-${sp.num}`,
            targetReferenceNo: sp.invNo,
            convertedById: ownerId,
            convertedAt: built.rec.createdAt,
            createdAt: built.rec.createdAt,
          })
        }
      }
    }

    // ── A/B/C ALTERNATİF SENARYOLAR (4 farklı teklifte 12 senaryo!)
    const scenarioTargets = [
      { calc: g1v4.rec, baseNet: g1v4.res.netRevenue, baseTax: g1v4.res.taxTotal, baseGrand: g1v4.res.roundedGrandTotal, baseCost: g1v4.res.totalCost, cur: "TRY", selectedKey: "B" },
      { calc: g4v2.rec, baseNet: g4v2.res.netRevenue, baseTax: g4v2.res.taxTotal, baseGrand: g4v2.res.roundedGrandTotal, baseCost: g4v2.res.totalCost, cur: "TRY", selectedKey: null },
      { calc: g2v3.rec, baseNet: g2v3.res.netRevenue, baseTax: g2v3.res.taxTotal, baseGrand: g2v3.res.roundedGrandTotal, baseCost: g2v3.res.totalCost, cur: "TRY", selectedKey: "C" },
      { calc: g3v3.rec, baseNet: g3v3.res.netRevenue, baseTax: g3v3.res.taxTotal, baseGrand: g3v3.res.roundedGrandTotal, baseCost: g3v3.res.totalCost, cur: "TRY", selectedKey: "B" },
    ]

    scenarioTargets.forEach((st, sIdx) => {
      const tiers = [
        { key: "A", name: "Standart", desc: "Temel kapsam ve standart teslimat süresi", mult: 0.9, costMult: 0.92, days: 15, rec: false },
        { key: "B", name: "Gold", desc: "Önerilen kapsam, hızlı teslimat ve 6 ay destek", mult: 1.0, costMult: 1.0, days: 10, rec: true },
        { key: "C", name: "Platinum", desc: "Anahtar teslim, öncelikli 7/24 SLA ve yerinde eğitim", mult: 1.22, costMult: 1.12, days: 6, rec: false },
      ]
      tiers.forEach((t, tIdx) => {
        const net = roundMoney(st.baseNet * t.mult)
        const tax = roundMoney(st.baseTax * t.mult)
        const grand = roundMoney(net + tax)
        const cost = roundMoney(st.baseCost * t.costMult)
        const profit = roundMoney(net - cost)
        const margin = net > 0 ? Number(((profit / net) * 100).toFixed(2)) : 0
        scenarios.push({
          id: `${P2_PREFIX}scen-${sIdx + 1}-${t.key}`,
          calculationId: st.calc.id,
          quoteGroupId: st.calc.quoteGroupId,
          scenarioKey: t.key,
          name: t.name,
          description: t.desc,
          deliveryDays: t.days,
          deliveryNote: `${t.days} iş günü içinde teslim`,
          isRecommended: t.rec,
          isCustomerSelected: st.selectedKey === t.key,
          inputJson: st.calc.calculationInputJson,
          resultJson: st.calc.calculationResultJson,
          netRevenue: net,
          taxTotal: tax,
          grandTotal: grand,
          totalCost: cost,
          netProfit: profit,
          marginPercent: margin,
          currency: st.cur,
          sortOrder: tIdx + 1,
          createdAt: BASE_TS,
          updatedAt: BASE_TS,
        })
      })
    })

    // ── MÜŞTERİ ONAYI BAĞLANTILARI (Aktif, Kullanılmış, Süresi Dolmuş, İptal Edilmiş) + YANITLAR
    shareTokens.push(
      {
        id: `${P2_PREFIX}tok-aktif-1`,
        token: "demo-teklif-onay-aktif-2026-v4",
        calculationId: g1v4.rec.id,
        quoteGroupId: g1,
        quoteNumber: "TKL-2026-2001",
        versionNo: 4,
        expiresAt: "2026-12-28T23:59:59.000Z",
        isRevoked: false,
        allowScenarioSelect: true,
        allowSignature: true,
        viewCount: 4,
        lastViewedAt: "2026-12-08T09:15:00.000Z",
        usedAt: null,
        createdById: ownerId,
        createdAt: "2026-12-06T11:00:00.000Z",
        updatedAt: "2026-12-08T09:15:00.000Z",
      },
      {
        id: `${P2_PREFIX}tok-aktif-2`,
        token: "demo-teklif-onay-ajans-2026-v2",
        calculationId: g4v2.rec.id,
        quoteGroupId: g4,
        quoteNumber: "TKL-2026-2004",
        versionNo: 2,
        expiresAt: "2026-12-20T23:59:59.000Z",
        isRevoked: false,
        allowScenarioSelect: true,
        allowSignature: true,
        viewCount: 2,
        lastViewedAt: "2026-12-07T16:40:00.000Z",
        usedAt: null,
        createdById: ownerId,
        createdAt: "2026-12-05T10:00:00.000Z",
        updatedAt: "2026-12-07T16:40:00.000Z",
      },
      {
        id: `${P2_PREFIX}tok-kullanilmis`,
        token: "demo-teklif-onay-kabul-2026-v3",
        calculationId: g2v3.rec.id,
        quoteGroupId: g2,
        quoteNumber: "TKL-2026-2002",
        versionNo: 3,
        expiresAt: "2026-12-25T23:59:59.000Z",
        isRevoked: false,
        allowScenarioSelect: true,
        allowSignature: true,
        viewCount: 6,
        lastViewedAt: "2026-12-02T14:20:00.000Z",
        usedAt: "2026-12-02T14:22:00.000Z",
        createdById: ownerId,
        createdAt: "2026-12-01T09:00:00.000Z",
        updatedAt: "2026-12-02T14:22:00.000Z",
      },
      {
        id: `${P2_PREFIX}tok-suresi-dolmus`,
        token: "demo-teklif-onay-suresi-dolmus-2026",
        calculationId: `${P2_PREFIX}q-2013-v1`,
        quoteGroupId: `${P2_PREFIX}grp-2013`,
        quoteNumber: "TKL-2026-2013",
        versionNo: 1,
        expiresAt: "2026-11-30T23:59:59.000Z",
        isRevoked: false,
        allowScenarioSelect: false,
        allowSignature: true,
        viewCount: 3,
        lastViewedAt: "2026-11-28T10:00:00.000Z",
        usedAt: null,
        createdById: ownerId,
        createdAt: "2026-11-15T10:00:00.000Z",
        updatedAt: "2026-11-28T10:00:00.000Z",
      },
      {
        id: `${P2_PREFIX}tok-iptal`,
        token: "demo-teklif-onay-iptal-2026",
        calculationId: g1v3.rec.id,
        quoteGroupId: g1,
        quoteNumber: "TKL-2026-2001",
        versionNo: 3,
        expiresAt: "2026-12-24T23:59:59.000Z",
        isRevoked: true,
        revokedAt: "2026-12-06T10:55:00.000Z",
        revokedById: ownerId,
        allowScenarioSelect: true,
        allowSignature: true,
        viewCount: 5,
        createdById: ownerId,
        createdAt: "2026-11-29T10:00:00.000Z",
        updatedAt: "2026-12-06T10:55:00.000Z",
      }
    )

    customerResponses.push(
      {
        id: `${P2_PREFIX}resp-1`,
        shareTokenId: `${P2_PREFIX}tok-kullanilmis`,
        calculationId: g2v3.rec.id,
        quoteGroupId: g2,
        versionNo: 3,
        action: "accepted",
        selectedScenarioId: `${P2_PREFIX}scen-3-C`,
        selectedScenarioName: "C - Platinum",
        customerName: custName(4),
        customerNote: "Platinum kapsam ve 6 iş günü teslim planı ile onaylıyoruz.",
        signatureDataUrl: null,
        ipHashOrMasked: "85.105.*.* (#a3f91b42c1)",
        userAgentSummary: "Chrome/131 Windows",
        respondedAt: "2026-12-02T14:22:00.000Z",
        createdAt: "2026-12-02T14:22:00.000Z",
      },
      {
        id: `${P2_PREFIX}resp-2`,
        shareTokenId: `${P2_PREFIX}tok-aktif-1`,
        calculationId: g1v4.rec.id,
        quoteGroupId: g1,
        versionNo: 4,
        action: "revision_requested",
        selectedScenarioId: `${P2_PREFIX}scen-1-B`,
        selectedScenarioName: "B - Gold",
        customerName: custName(0),
        customerNote: "Gold senaryo uygun, teslim tarihini 18 Aralık olarak güncelleyebilir miyiz?",
        signatureDataUrl: null,
        ipHashOrMasked: "176.234.*.* (#7bc209e14d)",
        userAgentSummary: "Safari/18 iOS",
        respondedAt: "2026-12-08T09:16:00.000Z",
        createdAt: "2026-12-08T09:16:00.000Z",
      }
    )

    // ── PDF ARŞİVLERİ, DÖNÜŞÜM LOGLARI, ABONELİK FATURA PLANLARI & AKTİVİTELER
    pdfArchives.push(
      {
        id: `${P2_PREFIX}pdf-1`,
        calculationId: g1v3.rec.id,
        quoteGroupId: g1,
        versionNo: 3,
        fileName: `${formatQuotePdfCode("TKL-2026-2001", 3)}.pdf`,
        generatedById: ownerId,
        sentToEmail: "satinalma@ziraat-demo.local",
        sentAt: "2026-11-30T10:15:00.000Z",
        emailStatus: "demo_logged",
        termsSnapshot: termsTemplates[0].bodyText,
        createdAt: "2026-11-30T10:15:00.000Z",
      },
      {
        id: `${P2_PREFIX}pdf-2`,
        calculationId: g2v3.rec.id,
        quoteGroupId: g2,
        versionNo: 3,
        fileName: `${formatQuotePdfCode("TKL-2026-2002", 3)}.pdf`,
        generatedById: ownerId,
        sentToEmail: "proje@koc-demo.local",
        sentAt: "2026-12-02T11:00:00.000Z",
        emailStatus: "demo_logged",
        termsSnapshot: termsTemplates[2].bodyText,
        createdAt: "2026-12-02T11:00:00.000Z",
      }
    )

    conversionLogs.push(
      {
        id: `${P2_PREFIX}conv-g2-ord`,
        calculationId: g2v3.rec.id,
        quoteGroupId: g2,
        versionNo: 3,
        targetType: "order",
        idempotencyKey: `${g2v3.rec.id}:order`,
        targetEntityId: existingOrderId(0) || `${P2_PREFIX}ord-g2`,
        targetReferenceNo: existingOrderNo(0),
        convertedById: ownerId,
        convertedAt: "2026-12-02T15:00:00.000Z",
        createdAt: "2026-12-02T15:00:00.000Z",
      },
      {
        id: `${P2_PREFIX}conv-g2-inv`,
        calculationId: g2v3.rec.id,
        quoteGroupId: g2,
        versionNo: 3,
        targetType: "invoice_draft",
        idempotencyKey: `${g2v3.rec.id}:invoice_draft`,
        targetEntityId: "ettn-demo-2002",
        targetReferenceNo: "FTR20260002002",
        convertedById: ownerId,
        convertedAt: "2026-12-02T15:01:00.000Z",
        createdAt: "2026-12-02T15:01:00.000Z",
      },
      {
        id: `${P2_PREFIX}conv-g3-sub`,
        calculationId: g3v3.rec.id,
        quoteGroupId: g3,
        versionNo: 3,
        targetType: "subscription_schedule",
        idempotencyKey: `${g3v3.rec.id}:subscription_schedule`,
        targetEntityId: `${P2_PREFIX}subsched-1`,
        targetReferenceNo: "ABN-2026-2003",
        convertedById: ownerId,
        convertedAt: "2026-12-04T14:00:00.000Z",
        createdAt: "2026-12-04T14:00:00.000Z",
      }
    )

    subSchedules.push(
      {
        id: `${P2_PREFIX}subsched-1`,
        calculationId: g3v3.rec.id,
        quoteNumber: "TKL-2026-2003",
        customerId: custId(3),
        planName: "Kurumsal Yıllık Lisans Planı (55 Kullanıcı)",
        billingPeriod: "yearly",
        periodMonths: 12,
        recurringAmount: 312000,
        setupFee: 45000,
        mrr: 26000,
        arr: 312000,
        currency: "TRY",
        startDate: "2026-12-04T00:00:00.000Z",
        nextBillingDate: "2027-12-04T00:00:00.000Z",
        status: "active",
        createdById: ownerId,
        createdAt: "2026-12-04T14:00:00.000Z",
        updatedAt: "2026-12-04T14:00:00.000Z",
      },
      {
        id: `${P2_PREFIX}subsched-2`,
        calculationId: `${P2_PREFIX}q-2026-v1`,
        quoteNumber: "TKL-2026-2026",
        customerId: custId(8),
        planName: "Enterprise Cloud Subscription (USD)",
        billingPeriod: "yearly",
        periodMonths: 12,
        recurringAmount: 13200,
        setupFee: 2000,
        mrr: 1100,
        arr: 13200,
        currency: "USD",
        startDate: "2026-12-03T00:00:00.000Z",
        nextBillingDate: "2027-12-03T00:00:00.000Z",
        status: "active",
        createdById: ownerId,
        createdAt: "2026-12-03T11:00:00.000Z",
        updatedAt: "2026-12-03T11:00:00.000Z",
      }
    )

    activities.push(
      { id: `${P2_PREFIX}act-1`, calculationId: g1v3.rec.id, quoteGroupId: g1, versionNo: 3, eventType: "internal_approved", actorType: "user", actorId: ownerId, actorName: ownerName, summary: "TKL-2026-2001 v3 yönetici tarafından onaylandı ve en son onaylı sürüm işaretlendi.", createdAt: "2026-11-29T14:00:00.000Z" },
      { id: `${P2_PREFIX}act-2`, calculationId: g1v4.rec.id, quoteGroupId: g1, versionNo: 4, eventType: "customer_revision_requested", actorType: "customer", actorName: custName(0), summary: "Müşteri Gold senaryoyu seçti ve teslim tarihi revizesi talep etti.", ipMasked: "176.234.*.* (#7bc209e14d)", createdAt: "2026-12-08T09:16:00.000Z" },
      { id: `${P2_PREFIX}act-3`, calculationId: g2v3.rec.id, quoteGroupId: g2, versionNo: 3, eventType: "quote_converted", actorType: "user", actorId: ownerId, actorName: ownerName, summary: `Teklif siparişe (${existingOrderNo(0)}) ve fatura taslağına (FTR20260002002) dönüştürüldü.`, createdAt: "2026-12-02T15:01:00.000Z" },
      { id: `${P2_PREFIX}act-4`, calculationId: g3v3.rec.id, quoteGroupId: g3, versionNo: 3, eventType: "quote_converted", actorType: "user", actorId: ownerId, actorName: ownerName, summary: "Kurumsal yıllık abonelik teklifi tekrarlayan fatura planına (ABN-2026-2003) dönüştürüldü.", createdAt: "2026-12-04T14:00:00.000Z" }
    )

    upsert(db, "calculationHistory", calcRecords, inserted, skipped)
    upsert(db, "calcLine", calcLines, inserted, skipped)
    upsert(db, "quoteScenario", scenarios, inserted, skipped)
    upsert(db, "quoteApprovalRequest", approvals, inserted, skipped)
    upsert(db, "quoteShareToken", shareTokens, inserted, skipped)
    upsert(db, "quoteCustomerResponse", customerResponses, inserted, skipped)
    upsert(db, "quotePdfArchive", pdfArchives, inserted, skipped)
    upsert(db, "quoteConversionLog", conversionLogs, inserted, skipped)
    upsert(db, "subscriptionBillingSchedule", subSchedules, inserted, skipped)
    upsert(db, "quoteActivityLog", activities, inserted, skipped)

    return {
      moduleKey: "hesaplama-v2-parca2",
      phase: 2,
      inserted,
      skippedExisting: skipped.count,
    }
  },

  rollback(db: Record<string, any[]>) {
    const removed: Record<string, number> = {}
    for (const col of TOUCHED_COLS) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith(P2_PREFIX))
      const diff = before - db[col].length
      if (diff > 0) removed[col] = diff
    }
    return removed
  },
}
