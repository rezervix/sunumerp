/**
 * Sunum ERP — Kurumsal Finans Modülü Kapsamlı, İlişkisel, Dengeli Demo Seed Modülü
 *
 * Mevcut `.local-db.json` sahte veritabanına (Müşteriler, Tedarikçiler, Siparişler,
 * Satın Alma, Projeler, Filo, Kullanıcılar ve Şubelerle birebir ilişkili)
 * tüm finansal tabloları tutarlı, borç=alacak dengeli ve geri alınabilir biçimde ekler.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import { generateLoanAmortizationSchedule } from "../engines/loanAndFxEngine"
import { generateDepreciationSchedule } from "../engines/agingCostAndAssetEngine"
import {
  computeAuditChainHash,
  GENESIS_AUDIT_HASH,
  runWhatIfSimulation,
} from "../engines/cashFlowSimulationAndIntelligenceEngine"

const NOW = new Date("2026-12-09T10:00:00.000Z")
const isoOffset = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString()

function buildFinanceSeedPayload() {
  const mainComp = "fin-comp-main"
  const subComp = "fin-comp-turizm"
  const hq = "local-debug-branch"
  const ank = "branch-ankara"
  const izm = "branch-izmir"

  const finCompany = [
    {
      id: mainComp,
      code: "SUNUM-AS",
      name: "Sunum Kurumsal A.Ş.",
      legalName: "Sunum Kurumsal Hizmetler, Ticaret ve Teknoloji A.Ş.",
      taxNumber: "7810459210",
      taxOffice: "Büyük Mükellefler V.D.",
      baseCurrency: "TRY",
      consolidationGroup: "SUNUM_GRUP",
      branchIdsJson: JSON.stringify([hq, ank, izm, "branch-bursa"]),
      isDefault: true,
      isActive: true,
      createdAt: isoOffset(-180),
      updatedAt: isoOffset(-1),
    },
    {
      id: subComp,
      code: "SUNUM-TRZ",
      name: "Sunum Turizm & Filo A.Ş.",
      legalName: "Sunum Turizm Otelcilik ve Filo İşletmeciliği A.Ş.",
      taxNumber: "7810459299",
      taxOffice: "Boğaziçi Kurumlar V.D.",
      baseCurrency: "TRY",
      consolidationGroup: "SUNUM_GRUP",
      branchIdsJson: JSON.stringify([hq, izm]),
      isDefault: false,
      isActive: true,
      createdAt: isoOffset(-180),
      updatedAt: isoOffset(-1),
    },
  ]

  const finFiscalPeriod = [
    {
      id: "fin-per-2026-09",
      companyId: mainComp,
      code: "2026-09",
      name: "Eylül 2026 Dönemi",
      fiscalYear: 2026,
      month: 9,
      startDate: "2026-09-01T00:00:00.000Z",
      endDate: "2026-09-30T23:59:59.999Z",
      status: "LOCKED",
      openingCarryForward: true,
      closedBy: "local-debug-user",
      closedAt: "2026-10-05T14:00:00.000Z",
      notes: "Mali müşavir mutabakatı tamamlandı, dönem kilitlendi.",
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-10-05T14:00:00.000Z",
    },
    {
      id: "fin-per-2026-10",
      companyId: mainComp,
      code: "2026-10",
      name: "Ekim 2026 Dönemi",
      fiscalYear: 2026,
      month: 10,
      startDate: "2026-10-01T00:00:00.000Z",
      endDate: "2026-10-31T23:59:59.999Z",
      status: "CLOSED",
      openingCarryForward: true,
      closedBy: "local-debug-user",
      closedAt: "2026-11-06T16:30:00.000Z",
      notes: "KDV ve geçici vergi kapaması tamamlandı.",
      createdAt: "2026-10-01T00:00:00.000Z",
      updatedAt: "2026-11-06T16:30:00.000Z",
    },
    {
      id: "fin-per-2026-11",
      companyId: mainComp,
      code: "2026-11",
      name: "Kasım 2026 Dönemi",
      fiscalYear: 2026,
      month: 11,
      startDate: "2026-11-01T00:00:00.000Z",
      endDate: "2026-11-30T23:59:59.999Z",
      status: "OPEN",
      openingCarryForward: false,
      createdAt: "2026-11-01T00:00:00.000Z",
      updatedAt: "2026-11-01T00:00:00.000Z",
    },
    {
      id: "fin-per-2026-12",
      companyId: mainComp,
      code: "2026-12",
      name: "Aralık 2026 Dönemi",
      fiscalYear: 2026,
      month: 12,
      startDate: "2026-12-01T00:00:00.000Z",
      endDate: "2026-12-31T23:59:59.999Z",
      status: "OPEN",
      openingCarryForward: false,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ]

  // TDHP Hiyerarşik Hesap Planı (openingBalance'lar açılış fişi üzerinden dengelenir!)
  const accDefs: Array<[string, string, string, string, string, number, string, boolean, boolean?, string?]> = [
    ["fin-acc-100", "100", "Kasa", "ASSET", "10 Hazır Değerler", 2, "DEBIT", false],
    ["fin-acc-100-01", "100.01", "Merkez TL Kasası", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true, false, "fin-acc-100"],
    ["fin-acc-100-02", "100.02", "Döviz Kasası (USD/EUR)", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true, false, "fin-acc-100"],
    ["fin-acc-101-01", "101.01", "Portföydeki Alınan Çekler", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true],
    ["fin-acc-102", "102", "Bankalar", "ASSET", "10 Hazır Değerler", 2, "DEBIT", false],
    ["fin-acc-102-01", "102.01", "Garanti BBVA TL Ticari", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true, false, "fin-acc-102"],
    ["fin-acc-102-02", "102.02", "İş Bankası EUR & USD Hesapları", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true, false, "fin-acc-102"],
    ["fin-acc-103-01", "103.01", "Verilen Çekler ve Ödeme Emirleri (-)", "ASSET", "10 Hazır Değerler", 3, "CREDIT", true],
    ["fin-acc-108-01", "108.01", "Sanal POS ve Kredi Kartı Tahsilatları", "ASSET", "10 Hazır Değerler", 3, "DEBIT", true],
    ["fin-acc-120-01", "120.01", "Yurtiçi Alıcılar (Müşteriler)", "ASSET", "12 Ticari Alacaklar", 3, "DEBIT", true],
    ["fin-acc-121-01", "121.01", "Alacak Senetleri", "ASSET", "12 Ticari Alacaklar", 3, "DEBIT", true],
    ["fin-acc-128-01", "128.01", "Şüpheli Ticari Alacaklar", "ASSET", "12 Ticari Alacaklar", 3, "DEBIT", true],
    ["fin-acc-131-90", "131.90", "Grup Şirketlerden Alacaklar (Konsolidasyon)", "ASSET", "13 Diğer Alacaklar", 3, "DEBIT", true, true],
    ["fin-acc-153-01", "153.01", "Ticari Mallar ve Stoklar", "ASSET", "15 Stoklar", 3, "DEBIT", true],
    ["fin-acc-191-01", "191.01", "İndirilecek KDV", "ASSET", "19 Diğer Dönen Varlıklar", 3, "DEBIT", true],
    ["fin-acc-196-01", "196.01", "Personel Avansları", "ASSET", "19 Diğer Dönen Varlıklar", 3, "DEBIT", true],
    ["fin-acc-197-01", "197.01", "Sayım ve Tesellüm Noksanları", "ASSET", "19 Diğer Dönen Varlıklar", 3, "DEBIT", true],
    ["fin-acc-254-01", "254.01", "Taşıtlar (Filo & Operasyon)", "ASSET", "25 Maddi Duran Varlıklar", 3, "DEBIT", true],
    ["fin-acc-255-01", "255.01", "Demirbaşlar & BT Ekipmanları", "ASSET", "25 Maddi Duran Varlıklar", 3, "DEBIT", true],
    ["fin-acc-257-01", "257.01", "Birikmiş Amortismanlar (-)", "ASSET", "25 Maddi Duran Varlıklar", 3, "CREDIT", true],
    ["fin-acc-300-01", "300.01", "Kısa Vadeli Banka Kredileri", "LIABILITY", "30 Mali Borçlar", 3, "CREDIT", true],
    ["fin-acc-320-01", "320.01", "Yurtiçi Satıcılar (Tedarikçiler)", "LIABILITY", "32 Ticari Borçlar", 3, "CREDIT", true],
    ["fin-acc-321-01", "321.01", "Borç Senetleri", "LIABILITY", "32 Ticari Borçlar", 3, "CREDIT", true],
    ["fin-acc-331-90", "331.90", "Grup Şirketlere Borçlar (Konsolidasyon)", "LIABILITY", "33 Diğer Borçlar", 3, "CREDIT", true, true],
    ["fin-acc-335-01", "335.01", "Personele Borçlar", "LIABILITY", "33 Diğer Borçlar", 3, "CREDIT", true],
    ["fin-acc-360-01", "360.01", "Ödenecek Vergi, SGK ve Fonlar", "LIABILITY", "36 Ödenecek Vergiler", 3, "CREDIT", true],
    ["fin-acc-391-01", "391.01", "Hesaplanan KDV", "LIABILITY", "39 Diğer Kısa Vad. Yük.", 3, "CREDIT", true],
    ["fin-acc-397-01", "397.01", "Sayım ve Tesellüm Fazlaları", "LIABILITY", "39 Diğer Kısa Vad. Yük.", 3, "CREDIT", true],
    ["fin-acc-400-01", "400.01", "Uzun Vadeli Banka Kredileri", "LIABILITY", "40 Mali Borçlar", 3, "CREDIT", true],
    ["fin-acc-500-01", "500.01", "Ödenmiş Sermaye", "EQUITY", "50 Ödenmiş Sermaye", 3, "CREDIT", true],
    ["fin-acc-570-01", "570.01", "Geçmiş Yıllar Kârları", "EQUITY", "57 Geçmiş Yıllar Kârları", 3, "CREDIT", true],
    ["fin-acc-590-01", "590.01", "Dönem Net Kârı / (Zararı)", "EQUITY", "59 Dönem Net Kârı", 3, "CREDIT", true],
    ["fin-acc-600-01", "600.01", "Yurtiçi Hizmet & Ürün Satışları", "REVENUE", "60 Brüt Satışlar", 3, "CREDIT", true],
    ["fin-acc-601-01", "601.01", "Yurtdışı Dövizli Satışlar", "REVENUE", "60 Brüt Satışlar", 3, "CREDIT", true],
    ["fin-acc-610-01", "610.01", "Satıştan İadeler", "EXPENSE", "61 Satış İndirimleri", 3, "DEBIT", true],
    ["fin-acc-621-01", "621.01", "Satılan Ticari Mal / Hizmet Maliyeti (COGS)", "EXPENSE", "62 Satışların Maliyeti", 3, "DEBIT", true],
    ["fin-acc-642-01", "642.01", "Faiz ve Vade Farkı Gelirleri", "REVENUE", "64 Diğer Faaliyet Gelirleri", 3, "CREDIT", true],
    ["fin-acc-646-01", "646.01", "Kambiyo Kârları", "REVENUE", "64 Diğer Faaliyet Gelirleri", 3, "CREDIT", true],
    ["fin-acc-656-01", "656.01", "Kambiyo Zararları", "EXPENSE", "65 Diğer Faaliyet Giderleri", 3, "DEBIT", true],
    ["fin-acc-679-01", "679.01", "Diğer Olağandışı Gelir ve Kârlar", "REVENUE", "67 Olağandışı Gelirler", 3, "CREDIT", true],
    ["fin-acc-689-01", "689.01", "Diğer Olağandışı Gider ve Zararlar", "EXPENSE", "68 Olağandışı Giderler", 3, "DEBIT", true],
    ["fin-acc-760-02", "760.02", "Filo Yakıt & Lojistik Operasyon Giderleri", "EXPENSE", "76 Pazarlama & Dağıtım", 3, "DEBIT", true],
    ["fin-acc-760-03", "760.03", "Filo Bakım & Servis Giderleri", "EXPENSE", "76 Pazarlama & Dağıtım", 3, "DEBIT", true],
    ["fin-acc-770-01", "770.01", "Genel Yönetim & Ofis Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-02", "770.02", "Merkez & Şube Kira Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-03", "770.03", "Enerji, İletişim ve Abonelik Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-04", "770.04", "Yazılım, Bulut & Lisans Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-05", "770.05", "Banka Komisyon ve Masrafları", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-06", "770.06", "Amortisman Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-770-07", "770.07", "Personel Maaş, SGK ve Harcırah Giderleri", "EXPENSE", "77 Genel Yönetim Giderleri", 3, "DEBIT", true],
    ["fin-acc-780-01", "780.01", "Kredi Faiz ve Finansman Giderleri", "EXPENSE", "78 Finansman Giderleri", 3, "DEBIT", true],
  ]

  const finAccount = [
    ...accDefs.map(([id, code, name, accountType, accountGroup, level, normalBalance, allowPosting, isIntercompany, parentId]) => ({
      id,
      companyId: mainComp,
      code,
      name,
      parentId: parentId || null,
      level,
      accountType,
      accountGroup,
      normalBalance,
      currency: code === "100.02" || code === "102.02" ? "USD" : "TRY",
      isControlAccount: !allowPosting,
      allowPosting,
      isIntercompany: Boolean(isIntercompany),
      openingBalance: 0,
      isActive: true,
      createdAt: isoOffset(-150),
      updatedAt: isoOffset(-10),
    })),
    // Bağlı şirket (Sunum Turizm) temel hesapları (konsolidasyon testi için)
    {
      id: "fin-acc-sub-102",
      companyId: subComp,
      code: "102.01",
      name: "Turizm İşletme Banka Hesabı",
      parentId: null,
      level: 3,
      accountType: "ASSET",
      accountGroup: "10 Hazır Değerler",
      normalBalance: "DEBIT",
      currency: "TRY",
      isControlAccount: false,
      allowPosting: true,
      isIntercompany: false,
      openingBalance: 0,
      isActive: true,
      createdAt: isoOffset(-150),
      updatedAt: isoOffset(-10),
    },
    {
      id: "fin-acc-sub-331",
      companyId: subComp,
      code: "331.90",
      name: "Ana Şirkete Borçlar (Konsolidasyon)",
      parentId: null,
      level: 3,
      accountType: "LIABILITY",
      accountGroup: "33 Diğer Borçlar",
      normalBalance: "CREDIT",
      currency: "TRY",
      isControlAccount: false,
      allowPosting: true,
      isIntercompany: true,
      openingBalance: 0,
      isActive: true,
      createdAt: isoOffset(-150),
      updatedAt: isoOffset(-10),
    },
    {
      id: "fin-acc-sub-500",
      companyId: subComp,
      code: "500.01",
      name: "Turizm Ödenmiş Sermaye",
      parentId: null,
      level: 3,
      accountType: "EQUITY",
      accountGroup: "50 Ödenmiş Sermaye",
      normalBalance: "CREDIT",
      currency: "TRY",
      isControlAccount: false,
      allowPosting: true,
      isIntercompany: false,
      openingBalance: 0,
      isActive: true,
      createdAt: isoOffset(-150),
      updatedAt: isoOffset(-10),
    },
    {
      id: "fin-acc-sub-600",
      companyId: subComp,
      code: "600.01",
      name: "Turizm & Otel Gelirleri",
      parentId: null,
      level: 3,
      accountType: "REVENUE",
      accountGroup: "60 Brüt Satışlar",
      normalBalance: "CREDIT",
      currency: "TRY",
      isControlAccount: false,
      allowPosting: true,
      isIntercompany: false,
      openingBalance: 0,
      isActive: true,
      createdAt: isoOffset(-150),
      updatedAt: isoOffset(-10),
    },
  ]

  // Masraf Merkezleri
  const finCostCenter = [
    { id: "fin-cc-hq", code: "MM-01", name: "Merkez Yönetim & Finans", companyId: mainComp, branchId: hq, centerType: "DEPARTMENT", allocationMethod: "PROPORTIONAL", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
    { id: "fin-cc-dijital", code: "MM-02", name: "Dijital Prodüksiyon & Kreatif", companyId: mainComp, branchId: hq, centerType: "DEPARTMENT", allocationMethod: "DIRECT", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
    { id: "fin-cc-yazilim", code: "MM-03", name: "Yazılım & Teknosa B2B Projesi", companyId: mainComp, branchId: hq, centerType: "PROJECT", linkedEntityType: "project", linkedEntityId: "proj-02", allocationMethod: "DIRECT", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
    { id: "fin-cc-filo", code: "MM-04", name: "Lojistik & Soğuk Zincir Filosu", companyId: mainComp, branchId: hq, centerType: "VEHICLE", linkedEntityType: "vehicle", linkedEntityId: "f5-veh-01", allocationMethod: "DIRECT", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
    { id: "fin-cc-turizm", code: "MM-05", name: "Turizm, Otel & Tur Operasyonları", companyId: mainComp, branchId: izm, centerType: "TOUR", allocationMethod: "DIRECT", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
    { id: "fin-cc-ankara", code: "MM-06", name: "Ankara Çankaya Şubesi", companyId: mainComp, branchId: ank, centerType: "BRANCH", allocationMethod: "EQUAL", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-5) },
  ]

  // Birleşik Cari Hesaplar (Mevcut gerçek Müşteri ve Tedarikçilere bağlı!)
  const finCurrentAccount = [
    { id: "fin-ca-ziraat", code: "120.01.001", partyType: "CUSTOMER", customerId: "cust-01", companyId: mainComp, branchId: hq, title: "Ziraat Bankası A.Ş.", taxNumber: "9980069675", taxOffice: "Büyük Mükellefler", email: "finans@ziraatbank.com.tr", phone: "0555 123 4567", currency: "TRY", creditLimit: 500000, riskLimit: 600000, paymentTermDays: 30, paymentTermsLabel: "30 Gün Vadeli", riskScore: 96, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-ciceksepeti", code: "120.01.002", partyType: "CUSTOMER", customerId: "cust-02", companyId: mainComp, branchId: hq, title: "Çiçek Sepeti İnternet Hizmetleri A.Ş.", taxNumber: "2560418923", taxOffice: "Mecidiyeköy", email: "muhasebe@ciceksepeti.com", phone: "0212 310 20 00", currency: "TRY", creditLimit: 300000, riskLimit: 350000, paymentTermDays: 30, paymentTermsLabel: "30 Gün Vadeli", riskScore: 72, riskSegment: "MEDIUM", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-vodafone", code: "120.01.003", partyType: "CUSTOMER", customerId: "cust-03", companyId: mainComp, branchId: hq, title: "Vodafone Telekomünikasyon A.Ş.", taxNumber: "8150034561", taxOffice: "Büyük Mükellefler", email: "ap@vodafone.com.tr", phone: "0212 367 00 00", currency: "EUR", creditLimit: 400000, riskLimit: 450000, paymentTermDays: 45, paymentTermsLabel: "45 Gün Vadeli (EUR)", riskScore: 84, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-riskli", code: "120.01.004", partyType: "CUSTOMER", companyId: mainComp, branchId: ank, title: "Anadolu Medya & Etkinlik Ltd. Şti.", taxNumber: "4120987341", taxOffice: "Çankaya", email: "muhasebe@anadolumedya.com.tr", phone: "0312 425 18 90", currency: "TRY", creditLimit: 120000, riskLimit: 130000, paymentTermDays: 15, paymentTermsLabel: "15 Gün Vadeli", riskScore: 22, riskSegment: "CRITICAL", isDoubtful: true, doubtfulProvisionAmount: 68500, notes: "90+ gün gecikmeli bakiye, karşılıksız çek mevcut — hukuki ihtar sürecinde.", isActive: true, createdAt: isoOffset(-150), updatedAt: isoOffset(-1) },
    { id: "fin-ca-flora", code: "320.01.001", partyType: "SUPPLIER", supplierId: "sup-holland-01", companyId: mainComp, branchId: hq, title: "Royal Flora Holland İthalat Konsorsiyumu", taxNumber: "8472910382", taxOffice: "Marmara Kurumlar", email: "orders@royalfloraholland.com.tr", phone: "0212 465 88 00", currency: "EUR", creditLimit: 450000, riskLimit: 500000, paymentTermDays: 30, paymentTermsLabel: "30 Gün Vadeli", riskScore: 92, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-yalova", code: "320.01.002", partyType: "SUPPLIER", supplierId: "sup-yalova-02", companyId: mainComp, branchId: hq, title: "Yalova Çiçekçilik & Kesme Gül Kooperatifi", taxNumber: "9381029381", taxOffice: "Yalova", email: "tedarik@yalovacicek.coop", phone: "0226 814 30 40", currency: "TRY", creditLimit: 200000, riskLimit: 220000, paymentTermDays: 21, paymentTermsLabel: "21 Gün Vadeli", riskScore: 88, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-pasabahce", code: "320.01.003", partyType: "BOTH", supplierId: "sup-pasabahce-03", companyId: mainComp, branchId: hq, title: "Paşabahçe & Paşa Cam Sanayi A.Ş.", taxNumber: "7210948271", taxOffice: "Boğaziçi", email: "b2bkurumsal@pasabahce.com.tr", phone: "0216 578 70 00", currency: "TRY", creditLimit: 350000, riskLimit: 400000, paymentTermDays: 45, paymentTermsLabel: "45 Gün Vadeli", riskScore: 90, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
    { id: "fin-ca-opet", code: "320.01.004", partyType: "SUPPLIER", companyId: mainComp, branchId: hq, title: "Opet Petrolcülük A.Ş. (Filo Akaryakıt)", taxNumber: "6440019283", taxOffice: "Büyük Mükellefler", email: "kurumsal@opet.com.tr", phone: "0216 554 30 00", currency: "TRY", creditLimit: 180000, riskLimit: 200000, paymentTermDays: 15, paymentTermsLabel: "15 Gün Vadeli", riskScore: 95, riskSegment: "LOW", isDoubtful: false, doubtfulProvisionAmount: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-2) },
  ]

  // Kasa & Banka Hesapları
  const finCashBankAccount = [
    { id: "fin-cb-kasa-tl", code: "KASA-01", accountKind: "CASH", companyId: mainComp, branchId: hq, name: "Merkez TL Kasası", currency: "TRY", glAccountId: "fin-acc-100-01", openingBalance: 85000, currentBalance: 142650, creditLimit: 0, commissionRatePct: 0, isActive: true, createdAt: isoOffset(-150), updatedAt: isoOffset(-1) },
    { id: "fin-cb-kasa-usd", code: "KASA-02", accountKind: "CASH", companyId: mainComp, branchId: hq, name: "Merkez USD Döviz Kasası", currency: "USD", glAccountId: "fin-acc-100-02", openingBalance: 3200, currentBalance: 4850, creditLimit: 0, commissionRatePct: 0, isActive: true, createdAt: isoOffset(-150), updatedAt: isoOffset(-1) },
    { id: "fin-cb-garanti-tl", code: "BNK-01", accountKind: "BANK", companyId: mainComp, branchId: hq, name: "Garanti BBVA Levent Ticari TL", bankName: "Garanti BBVA", bankBranch: "Levent Ticari (0412)", iban: "TR420006200041200006298412", accountNumber: "6298412", currency: "TRY", glAccountId: "fin-acc-102-01", openingBalance: 620000, currentBalance: 984500, creditLimit: 500000, commissionRatePct: 0, isActive: true, createdAt: isoOffset(-150), updatedAt: isoOffset(-1) },
    { id: "fin-cb-isbank-eur", code: "BNK-02", accountKind: "BANK", companyId: mainComp, branchId: hq, name: "İş Bankası Kurumsal EUR Hesabı", bankName: "Türkiye İş Bankası", bankBranch: "Maslak Kurumsal", iban: "TR880006400000211480912345", accountNumber: "1148091", currency: "EUR", glAccountId: "fin-acc-102-02", openingBalance: 14500, currentBalance: 22400, creditLimit: 0, commissionRatePct: 0, isActive: true, createdAt: isoOffset(-150), updatedAt: isoOffset(-1) },
    { id: "fin-cb-pos-iyzico", code: "POS-01", accountKind: "VIRTUAL_POS", companyId: mainComp, branchId: hq, name: "iyzico Sanal POS & E-Ticaret", bankName: "iyzico Ödeme Hizmetleri", currency: "TRY", glAccountId: "fin-acc-108-01", openingBalance: 42000, currentBalance: 118400, creditLimit: 0, commissionRatePct: 2.39, posProvider: "iyzico", isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-1) },
    { id: "fin-cb-kk-bonus", code: "KK-01", accountKind: "CREDIT_CARD", companyId: mainComp, branchId: hq, name: "Garanti Bonus Business Kurumsal KK", bankName: "Garanti BBVA", currency: "TRY", glAccountId: "fin-acc-300-01", openingBalance: 0, currentBalance: -46800, creditLimit: 250000, commissionRatePct: 0, isActive: true, createdAt: isoOffset(-120), updatedAt: isoOffset(-1) },
  ]

  // Dengeli Muhasebe Fişleri (Her fiş borç = alacak %100 kuruş eşit!)
  const finJournalEntry = [
    { id: "fin-je-01", entryNo: "FIS-2026-00001", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-10", entryType: "ACILIS", entryDate: "2026-10-01T09:00:00.000Z", description: "2026 Q4 Dönem Açılış Bilançosu Fişi", currency: "TRY", exchangeRate: 1, totalDebit: 3320000, totalCredit: 3320000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: "2026-10-01T09:05:00.000Z", createdAt: "2026-10-01T09:00:00.000Z", updatedAt: "2026-10-01T09:05:00.000Z" },
    { id: "fin-je-02", entryNo: "FIS-2026-00002", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-11", entryType: "OTOMATIK", entryDate: isoOffset(-34), description: "Satış Faturası — Ziraat Bankası A.Ş. (SAT202600101)", sourceModule: "INVOICE", sourceRecordId: "fin-inv-01", currency: "TRY", exchangeRate: 1, totalDebit: 240000, totalCredit: 240000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-34), createdAt: isoOffset(-34), updatedAt: isoOffset(-34) },
    { id: "fin-je-03", entryNo: "FIS-2026-00003", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-11", entryType: "TAHSILAT", entryDate: isoOffset(-20), description: "Banka Tahsilatı — Ziraat Bankası A.Ş. (SAT202600101)", sourceModule: "CASH_BANK_TX", sourceRecordId: "fin-tx-01", currency: "TRY", exchangeRate: 1, totalDebit: 240000, totalCredit: 240000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-20), createdAt: isoOffset(-20), updatedAt: isoOffset(-20) },
    { id: "fin-je-04", entryNo: "FIS-2026-00004", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-11", entryType: "OTOMATIK", entryDate: isoOffset(-25), description: "Satış Faturası — Çiçek Sepeti A.Ş. & Vodafone EUR (SAT202600102/103)", sourceModule: "INVOICE", sourceRecordId: "fin-inv-02", currency: "TRY", exchangeRate: 1, totalDebit: 495400, totalCredit: 495400, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-25), createdAt: isoOffset(-25), updatedAt: isoOffset(-25) },
    { id: "fin-je-05", entryNo: "FIS-2026-00005", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-11", entryType: "OTOMATIK", entryDate: isoOffset(-18), description: "Alış Faturası — Royal Flora Holland PO-2026-0911 & Opet Yakıt", sourceModule: "INVOICE", sourceRecordId: "fin-inv-05", currency: "TRY", exchangeRate: 1, totalDebit: 168000, totalCredit: 168000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-18), createdAt: isoOffset(-18), updatedAt: isoOffset(-18) },
    { id: "fin-je-06", entryNo: "FIS-2026-00006", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-12", entryType: "TAHAKKUK", entryDate: isoOffset(-8), description: "Kasım 2026 Personel Bordro, SGK ve Operasyon Gider Tahakkuku", sourceModule: "PERSONNEL_EXPENSE", sourceRecordId: "fin-pers-01", currency: "TRY", exchangeRate: 1, totalDebit: 215000, totalCredit: 215000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-8), createdAt: isoOffset(-8), updatedAt: isoOffset(-8) },
    { id: "fin-je-07", entryNo: "FIS-2026-00007", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-12", entryType: "AMORTISMAN", entryDate: isoOffset(-5), description: "Aralık 2026 Sabit Kıymet Amortisman ve COGS Yansıtma Kaydı", sourceModule: "FIXED_ASSET_DEPR", sourceRecordId: "fin-fa-01", currency: "TRY", exchangeRate: 1, totalDebit: 142500, totalCredit: 142500, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-5), createdAt: isoOffset(-5), updatedAt: isoOffset(-5) },
    { id: "fin-je-08", entryNo: "FIS-2026-00008", companyId: mainComp, branchId: hq, fiscalPeriodId: "fin-per-2026-12", entryType: "MAHSUP", entryDate: isoOffset(-3), description: "Grup Şirketi (Sunum Turizm A.Ş.) Cari Finansman Aktarımı", sourceModule: "INTERCOMPANY", currency: "TRY", exchangeRate: 1, totalDebit: 120000, totalCredit: 120000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-3), createdAt: isoOffset(-3), updatedAt: isoOffset(-3) },
    { id: "fin-je-09", entryNo: "FIS-2026-00009", companyId: subComp, branchId: hq, entryType: "OTOMATIK", entryDate: isoOffset(-3), description: "Sunum Turizm A.Ş. Açılış, Grup Borçlanma ve Q4 Turizm Gelirleri", sourceModule: "INTERCOMPANY", currency: "TRY", exchangeRate: 1, totalDebit: 680000, totalCredit: 680000, status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user", postedBy: "local-debug-user", postedAt: isoOffset(-3), createdAt: isoOffset(-3), updatedAt: isoOffset(-3) },
    { id: "fin-je-10", entryNo: "FIS-2026-00010", companyId: mainComp, branchId: ank, fiscalPeriodId: "fin-per-2026-12", entryType: "GELECEK_DONEM", entryDate: isoOffset(-1), description: "2027 Q1 Yıllık Yazılım Lisans Peşin Ödeme Tahakkuku (Onay Bekliyor)", currency: "TRY", exchangeRate: 1, totalDebit: 96000, totalCredit: 96000, status: "PENDING_APPROVAL", createdBy: "user-developer", createdAt: isoOffset(-1), updatedAt: isoOffset(-1) },
  ]

  const finJournalLine = [
    // FIS-01 Açılış (3.320.000 Borç = 3.320.000 Alacak)
    { id: "fin-jl-01-1", entryId: "fin-je-01", lineNo: 1, accountId: "fin-acc-100-01", accountCode: "100.01", accountName: "Merkez TL Kasası", debit: 142650, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-2", entryId: "fin-je-01", lineNo: 2, accountId: "fin-acc-102-01", accountCode: "102.01", accountName: "Garanti BBVA TL Ticari", debit: 984500, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-3", entryId: "fin-je-01", lineNo: 3, accountId: "fin-acc-102-02", accountCode: "102.02", accountName: "İş Bankası EUR & USD Hesapları", debit: 840000, credit: 0, currency: "EUR", exchangeRate: 37.5, branchId: hq },
    { id: "fin-jl-01-4", entryId: "fin-je-01", lineNo: 4, accountId: "fin-acc-108-01", accountCode: "108.01", accountName: "Sanal POS ve Kredi Kartı Tahsilatları", debit: 118400, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-5", entryId: "fin-je-01", lineNo: 5, accountId: "fin-acc-153-01", accountCode: "153.01", accountName: "Ticari Mallar ve Stoklar", debit: 264450, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-6", entryId: "fin-je-01", lineNo: 6, accountId: "fin-acc-254-01", accountCode: "254.01", accountName: "Taşıtlar (Filo & Operasyon)", debit: 620000, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-7", entryId: "fin-je-01", lineNo: 7, accountId: "fin-acc-255-01", accountCode: "255.01", accountName: "Demirbaşlar & BT Ekipmanları", debit: 350000, credit: 0, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-8", entryId: "fin-je-01", lineNo: 8, accountId: "fin-acc-257-01", accountCode: "257.01", accountName: "Birikmiş Amortismanlar (-)", debit: 0, credit: 145000, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-9", entryId: "fin-je-01", lineNo: 9, accountId: "fin-acc-300-01", accountCode: "300.01", accountName: "Kısa Vadeli Banka Kredileri", debit: 0, credit: 325000, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-10", entryId: "fin-je-01", lineNo: 10, accountId: "fin-acc-400-01", accountCode: "400.01", accountName: "Uzun Vadeli Banka Kredileri", debit: 0, credit: 450000, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-11", entryId: "fin-je-01", lineNo: 11, accountId: "fin-acc-500-01", accountCode: "500.01", accountName: "Ödenmiş Sermaye", debit: 0, credit: 1500000, currency: "TRY", exchangeRate: 1, branchId: hq },
    { id: "fin-jl-01-12", entryId: "fin-je-01", lineNo: 12, accountId: "fin-acc-570-01", accountCode: "570.01", accountName: "Geçmiş Yıllar Kârları", debit: 0, credit: 900000, currency: "TRY", exchangeRate: 1, branchId: hq },
    // FIS-02 Satış Faturası Ziraat (240.000)
    { id: "fin-jl-02-1", entryId: "fin-je-02", lineNo: 1, accountId: "fin-acc-120-01", accountCode: "120.01", accountName: "Yurtiçi Alıcılar (Müşteriler)", debit: 240000, credit: 0, currentAccountId: "fin-ca-ziraat", costCenterId: "fin-cc-dijital", branchId: hq },
    { id: "fin-jl-02-2", entryId: "fin-je-02", lineNo: 2, accountId: "fin-acc-600-01", accountCode: "600.01", accountName: "Yurtiçi Hizmet & Ürün Satışları", debit: 0, credit: 200000, costCenterId: "fin-cc-dijital", branchId: hq },
    { id: "fin-jl-02-3", entryId: "fin-je-02", lineNo: 3, accountId: "fin-acc-391-01", accountCode: "391.01", accountName: "Hesaplanan KDV", debit: 0, credit: 40000, branchId: hq },
    // FIS-03 Tahsilat Ziraat (240.000)
    { id: "fin-jl-03-1", entryId: "fin-je-03", lineNo: 1, accountId: "fin-acc-102-01", accountCode: "102.01", accountName: "Garanti BBVA TL Ticari", debit: 240000, credit: 0, branchId: hq },
    { id: "fin-jl-03-2", entryId: "fin-je-03", lineNo: 2, accountId: "fin-acc-120-01", accountCode: "120.01", accountName: "Yurtiçi Alıcılar (Müşteriler)", debit: 0, credit: 240000, currentAccountId: "fin-ca-ziraat", branchId: hq },
    // FIS-04 Satış Faturaları (495.400)
    { id: "fin-jl-04-1", entryId: "fin-je-04", lineNo: 1, accountId: "fin-acc-120-01", accountCode: "120.01", accountName: "Yurtiçi Alıcılar (Müşteriler)", debit: 495400, credit: 0, currentAccountId: "fin-ca-vodafone", costCenterId: "fin-cc-yazilim", projectId: "proj-02", branchId: hq },
    { id: "fin-jl-04-2", entryId: "fin-je-04", lineNo: 2, accountId: "fin-acc-600-01", accountCode: "600.01", accountName: "Yurtiçi Hizmet & Ürün Satışları", debit: 0, credit: 245000, costCenterId: "fin-cc-yazilim", projectId: "proj-02", branchId: hq },
    { id: "fin-jl-04-3", entryId: "fin-je-04", lineNo: 3, accountId: "fin-acc-601-01", accountCode: "601.01", accountName: "Yurtdışı Dövizli Satışlar", debit: 0, credit: 185400, costCenterId: "fin-cc-turizm", branchId: hq },
    { id: "fin-jl-04-4", entryId: "fin-je-04", lineNo: 4, accountId: "fin-acc-391-01", accountCode: "391.01", accountName: "Hesaplanan KDV", debit: 0, credit: 65000, branchId: hq },
    // FIS-05 Alış Faturaları (168.000)
    { id: "fin-jl-05-1", entryId: "fin-je-05", lineNo: 1, accountId: "fin-acc-153-01", accountCode: "153.01", accountName: "Ticari Mallar ve Stoklar", debit: 92000, credit: 0, costCenterId: "fin-cc-filo", branchId: hq },
    { id: "fin-jl-05-2", entryId: "fin-je-05", lineNo: 2, accountId: "fin-acc-760-02", accountCode: "760.02", accountName: "Filo Yakıt & Lojistik Operasyon Giderleri", debit: 48000, credit: 0, costCenterId: "fin-cc-filo", vehicleId: "f5-veh-01", branchId: hq },
    { id: "fin-jl-05-3", entryId: "fin-je-05", lineNo: 3, accountId: "fin-acc-191-01", accountCode: "191.01", accountName: "İndirilecek KDV", debit: 28000, credit: 0, branchId: hq },
    { id: "fin-jl-05-4", entryId: "fin-je-05", lineNo: 4, accountId: "fin-acc-320-01", accountCode: "320.01", accountName: "Yurtiçi Satıcılar (Tedarikçiler)", debit: 0, credit: 168000, currentAccountId: "fin-ca-flora", branchId: hq },
    // FIS-06 Bordro & Giderler (215.000)
    { id: "fin-jl-06-1", entryId: "fin-je-06", lineNo: 1, accountId: "fin-acc-770-07", accountCode: "770.07", accountName: "Personel Maaş, SGK ve Harcırah Giderleri", debit: 165000, credit: 0, costCenterId: "fin-cc-hq", department: "Yönetim & Teknoloji", branchId: hq },
    { id: "fin-jl-06-2", entryId: "fin-je-06", lineNo: 2, accountId: "fin-acc-770-02", accountCode: "770.02", accountName: "Merkez & Şube Kira Giderleri", debit: 50000, credit: 0, costCenterId: "fin-cc-hq", branchId: hq },
    { id: "fin-jl-06-3", entryId: "fin-je-06", lineNo: 3, accountId: "fin-acc-360-01", accountCode: "360.01", accountName: "Ödenecek Vergi, SGK ve Fonlar", debit: 0, credit: 42000, branchId: hq },
    { id: "fin-jl-06-4", entryId: "fin-je-06", lineNo: 4, accountId: "fin-acc-335-01", accountCode: "335.01", accountName: "Personele Borçlar", debit: 0, credit: 123000, branchId: hq },
    { id: "fin-jl-06-5", entryId: "fin-je-06", lineNo: 5, accountId: "fin-acc-102-01", accountCode: "102.01", accountName: "Garanti BBVA TL Ticari", debit: 0, credit: 50000, branchId: hq },
    // FIS-07 Amortisman & COGS (142.500)
    { id: "fin-jl-07-1", entryId: "fin-je-07", lineNo: 1, accountId: "fin-acc-621-01", accountCode: "621.01", accountName: "Satılan Ticari Mal / Hizmet Maliyeti (COGS)", debit: 118500, credit: 0, costCenterId: "fin-cc-yazilim", branchId: hq },
    { id: "fin-jl-07-2", entryId: "fin-je-07", lineNo: 2, accountId: "fin-acc-770-06", accountCode: "770.06", accountName: "Amortisman Giderleri", debit: 24000, credit: 0, costCenterId: "fin-cc-filo", branchId: hq },
    { id: "fin-jl-07-3", entryId: "fin-je-07", lineNo: 3, accountId: "fin-acc-153-01", accountCode: "153.01", accountName: "Ticari Mallar ve Stoklar", debit: 0, credit: 118500, branchId: hq },
    { id: "fin-jl-07-4", entryId: "fin-je-07", lineNo: 4, accountId: "fin-acc-257-01", accountCode: "257.01", accountName: "Birikmiş Amortismanlar (-)", debit: 0, credit: 24000, branchId: hq },
    // FIS-08 Şirketler Arası (120.000)
    { id: "fin-jl-08-1", entryId: "fin-je-08", lineNo: 1, accountId: "fin-acc-131-90", accountCode: "131.90", accountName: "Grup Şirketlerden Alacaklar (Konsolidasyon)", debit: 120000, credit: 0, branchId: hq },
    { id: "fin-jl-08-2", entryId: "fin-je-08", lineNo: 2, accountId: "fin-acc-102-01", accountCode: "102.01", accountName: "Garanti BBVA TL Ticari", debit: 0, credit: 120000, branchId: hq },
    // FIS-09 Bağlı Şirket Turizm (680.000)
    { id: "fin-jl-09-1", entryId: "fin-je-09", lineNo: 1, accountId: "fin-acc-sub-102", accountCode: "102.01", accountName: "Turizm İşletme Banka Hesabı", debit: 680000, credit: 0, branchId: hq },
    { id: "fin-jl-09-2", entryId: "fin-je-09", lineNo: 2, accountId: "fin-acc-sub-331", accountCode: "331.90", accountName: "Ana Şirkete Borçlar (Konsolidasyon)", debit: 0, credit: 120000, branchId: hq },
    { id: "fin-jl-09-3", entryId: "fin-je-09", lineNo: 3, accountId: "fin-acc-sub-500", accountCode: "500.01", accountName: "Turizm Ödenmiş Sermaye", debit: 0, credit: 300000, branchId: hq },
    { id: "fin-jl-09-4", entryId: "fin-je-09", lineNo: 4, accountId: "fin-acc-sub-600", accountCode: "600.01", accountName: "Turizm & Otel Gelirleri", debit: 0, credit: 260000, branchId: hq },
    // FIS-10 Onay Bekleyen
    { id: "fin-jl-10-1", entryId: "fin-je-10", lineNo: 1, accountId: "fin-acc-770-04", accountCode: "770.04", accountName: "Yazılım, Bulut & Lisans Giderleri", debit: 96000, credit: 0, costCenterId: "fin-cc-ankara", branchId: ank },
    { id: "fin-jl-10-2", entryId: "fin-je-10", lineNo: 2, accountId: "fin-acc-320-01", accountCode: "320.01", accountName: "Yurtiçi Satıcılar (Tedarikçiler)", debit: 0, credit: 96000, branchId: ank },
  ]

  // Faturalar & E-Dönüşüm (Tüm durumlar: PAID, PARTIAL_PAID, APPROVED, OVERDUE, PENDING_APPROVAL, CANCELLED + 3-Yönlü Eşleşme!)
  const finInvoice = [
    {
      id: "fin-inv-01", invoiceNo: "SAT202600101", invoiceType: "SALES", eDocProfile: "E_FATURA", direction: "OUTGOING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-ziraat", customerId: "cust-01", orderId: "ord-01", costCenterId: "fin-cc-dijital",
      invoiceDate: isoOffset(-34), dueDate: isoOffset(-4), currency: "TRY", exchangeRate: 1,
      subtotal: 200000, discountTotal: 0, extraChargesTotal: 0, vatTotal: 40000, withholdingTotal: 0, grandTotal: 240000, baseGrandTotal: 240000,
      paidAmount: 240000, remainingAmount: 0, status: "PAID",
      ettnUuid: "F1010000-2026-4100-9100-000000000101", gibStatusCode: "1300-SIM", gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "Ziraat Bankası Dijital İletişim & Lansman Prodüksiyonu", quantity: 1, unit: "Paket", unitPrice: 200000, vatRate: 20, lineNet: 200000, lineVat: 40000 }]),
      journalEntryId: "fin-je-02", sourceModule: "SALES_ORDER", sourceRecordId: "ord-01", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-34), updatedAt: isoOffset(-20),
    },
    {
      id: "fin-inv-02", invoiceNo: "SAT202600102", invoiceType: "SALES", eDocProfile: "E_FATURA", direction: "OUTGOING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-ciceksepeti", customerId: "cust-02", orderId: "ord-02", projectId: "proj-02", costCenterId: "fin-cc-yazilim",
      invoiceDate: isoOffset(-28), dueDate: isoOffset(-5), currency: "TRY", exchangeRate: 1,
      subtotal: 175000, discountTotal: 5000, extraChargesTotal: 0, vatTotal: 35000, withholdingTotal: 0, grandTotal: 210000, baseGrandTotal: 210000,
      paidAmount: 95000, remainingAmount: 115000, status: "PARTIAL_PAID",
      ettnUuid: "F1020000-2026-4100-9100-000000000102", gibStatusCode: "1300-SIM", gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "Çiçek Sepeti 360° Reklam Banner & Bayi Portalı", quantity: 1, unit: "Proje", unitPrice: 180000, discountPct: 2.78, vatRate: 20, lineNet: 175000, lineVat: 35000 }]),
      journalEntryId: "fin-je-04", sourceModule: "SALES_ORDER", sourceRecordId: "ord-02", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-28), updatedAt: isoOffset(-10),
    },
    {
      id: "fin-inv-03", invoiceNo: "SAT202600103", invoiceType: "SALES", eDocProfile: "E_FATURA", direction: "OUTGOING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-vodafone", customerId: "cust-03", projectId: "proj-03", costCenterId: "fin-cc-yazilim",
      invoiceDate: isoOffset(-22), dueDate: isoOffset(23), currency: "EUR", exchangeRate: 37.54,
      subtotal: 6500, discountTotal: 0, extraChargesTotal: 0, vatTotal: 1300, withholdingTotal: 0, grandTotal: 7800, baseGrandTotal: 292812,
      paidAmount: 0, remainingAmount: 7800, status: "APPROVED",
      ettnUuid: "F1030000-2026-4100-9100-000000000103", gibStatusCode: "1300-SIM", gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "Kurumsal UX Tasarım & Bulut Entegrasyon Danışmanlığı (EUR)", quantity: 65, unit: "Saat", unitPrice: 100, vatRate: 20, lineNet: 6500, lineVat: 1300 }]),
      journalEntryId: "fin-je-04", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-22), updatedAt: isoOffset(-22),
    },
    {
      id: "fin-inv-04", invoiceNo: "SAT202600104", invoiceType: "SALES", eDocProfile: "E_ARSIV", direction: "OUTGOING",
      companyId: mainComp, branchId: ank, currentAccountId: "fin-ca-riskli", costCenterId: "fin-cc-ankara",
      invoiceDate: isoOffset(-108), dueDate: isoOffset(-93), currency: "TRY", exchangeRate: 1,
      subtotal: 120000, discountTotal: 0, extraChargesTotal: 0, vatTotal: 24000, withholdingTotal: 0, grandTotal: 144000, baseGrandTotal: 144000,
      paidAmount: 20000, remainingAmount: 124000, status: "OVERDUE",
      ettnUuid: "F1040000-2026-4100-9100-000000000104", gibStatusCode: "1300-SIM", gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "Ankara Lansman Etkinlik Prodüksiyon Hizmeti", quantity: 1, unit: "Etkinlik", unitPrice: 120000, vatRate: 20, lineNet: 120000, lineVat: 24000 }]),
      notes: "90+ gün vadesi geçmiş, kredi limiti aşılmış riskli alacak.", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-108), updatedAt: isoOffset(-15),
    },
    {
      id: "fin-inv-05", invoiceNo: "ALS202600201", invoiceType: "PURCHASE", eDocProfile: "E_FATURA", direction: "INCOMING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-flora", supplierId: "sup-holland-01", purchaseOrderId: "f3-po-hist-01", costCenterId: "fin-cc-filo",
      invoiceDate: isoOffset(-48), dueDate: isoOffset(-18), currency: "EUR", exchangeRate: 37.2,
      subtotal: 1052.87, discountTotal: 0, extraChargesTotal: 0, vatTotal: 210.57, withholdingTotal: 0, grandTotal: 1263.44, baseGrandTotal: 47000,
      paidAmount: 1263.44, remainingAmount: 0, status: "PAID",
      ettnUuid: "F2010000-2026-4100-9100-000000000201", gibStatusCode: "1300-SIM", gibStatusText: "Gelen e-Fatura Kabul Edildi (Demo)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "MATCHED",
      threeWayMatchJson: JSON.stringify({ poNumber: "PO-2026-0911", poAgreedAmount: 47000, invoiceBaseAmount: 47000, amountVariance: 0, poOrderedQty: 200, poReceivedQty: 196, invoicedQty: 196, qtyVariance: 0 }),
      linesJson: JSON.stringify([{ name: "PO-2026-0911 Ekvator Gülü & Orkide İthalatı", quantity: 196, unit: "Kutu", unitPrice: 5.37, vatRate: 20, lineNet: 1052.87, lineVat: 210.57 }]),
      journalEntryId: "fin-je-05", sourceModule: "PURCHASE_ORDER", sourceRecordId: "f3-po-hist-01", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-48), updatedAt: isoOffset(-18),
    },
    {
      id: "fin-inv-06", invoiceNo: "ALS202600202", invoiceType: "PURCHASE", eDocProfile: "E_FATURA", direction: "INCOMING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-flora", supplierId: "sup-holland-01", purchaseOrderId: "f3-po-hist-02", costCenterId: "fin-cc-filo",
      invoiceDate: isoOffset(-16), dueDate: isoOffset(14), currency: "TRY", exchangeRate: 1,
      subtotal: 33250, discountTotal: 0, extraChargesTotal: 0, vatTotal: 6650, withholdingTotal: 0, grandTotal: 39900, baseGrandTotal: 39900,
      paidAmount: 0, remainingAmount: 39900, status: "PENDING_APPROVAL",
      ettnUuid: "F2020000-2026-4100-9100-000000000202", gibStatusCode: "TASLAK", gibStatusText: "3-Yönlü Eşleşme Sapması — Onay Bekliyor", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "VARIANCE",
      threeWayMatchJson: JSON.stringify({ poNumber: "PO-2026-0984", poAgreedAmount: 36000, invoiceBaseAmount: 39900, amountVariance: 3900, poOrderedQty: 150, poReceivedQty: 150, invoicedQty: 150, qtyVariance: 0 }),
      linesJson: JSON.stringify([{ name: "PO-2026-0984 Kesme Çiçek Sevkiyatı (Fiyat Farklı)", quantity: 150, unit: "Kutu", unitPrice: 221.67, vatRate: 20, lineNet: 33250, lineVat: 6650 }]),
      sourceModule: "PURCHASE_ORDER", sourceRecordId: "f3-po-hist-02", createdBy: "local-debug-user", createdAt: isoOffset(-16), updatedAt: isoOffset(-16),
    },
    {
      id: "fin-inv-07", invoiceNo: "ALS202600203", invoiceType: "PURCHASE", eDocProfile: "E_FATURA", direction: "INCOMING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-opet", costCenterId: "fin-cc-filo",
      invoiceDate: isoOffset(-24), dueDate: isoOffset(-9), currency: "TRY", exchangeRate: 1,
      subtotal: 48000, discountTotal: 0, extraChargesTotal: 0, vatTotal: 9600, withholdingTotal: 0, grandTotal: 57600, baseGrandTotal: 57600,
      paidAmount: 0, remainingAmount: 57600, status: "OVERDUE",
      ettnUuid: "F2030000-2026-4100-9100-000000000203", gibStatusCode: "1300-SIM", gibStatusText: "Gelen e-Fatura (Demo)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "Kasım Ayı Filo Akaryakıt Kart Toplu Faturası", quantity: 1, unit: "Dönem", unitPrice: 48000, vatRate: 20, lineNet: 48000, lineVat: 9600 }]),
      journalEntryId: "fin-je-05", createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-24), updatedAt: isoOffset(-24),
    },
    {
      id: "fin-inv-08", invoiceNo: "SAT202600105", invoiceType: "SALES", eDocProfile: "E_IRSALIYE", direction: "OUTGOING",
      companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-pasabahce", costCenterId: "fin-cc-dijital",
      invoiceDate: isoOffset(-6), dueDate: isoOffset(39), currency: "USD", exchangeRate: 34.95,
      subtotal: 3200, discountTotal: 0, extraChargesTotal: 0, vatTotal: 640, withholdingTotal: 0, grandTotal: 3840, baseGrandTotal: 134208,
      paidAmount: 0, remainingAmount: 3840, status: "APPROVED",
      ettnUuid: "F1050000-2026-4100-9100-000000000105", gibStatusCode: "1300-SIM", gibStatusText: "Demo GİB Simülatörü Onayladı (Gerçek GİB Gönderimi Değildir)", providerMode: "DEMO_SIMULATOR",
      threeWayMatchStatus: "NOT_APPLICABLE",
      linesJson: JSON.stringify([{ name: "B2B Katalog & E-Ticaret Stüdyo Çekim Paketi (USD)", quantity: 1, unit: "Paket", unitPrice: 3200, vatRate: 20, lineNet: 3200, lineVat: 640 }]),
      createdBy: "local-debug-user", approvedBy: "local-debug-user", createdAt: isoOffset(-6), updatedAt: isoOffset(-6),
    },
  ]

  // Cari Hesap Hareketleri (Faturalar ve Tahsilat/Ödemelerle %100 Tutarlı!)
  const finCurrentAccountMovement = [
    { id: "fin-cam-01", currentAccountId: "fin-ca-ziraat", companyId: mainComp, branchId: hq, movementDate: isoOffset(-34), dueDate: isoOffset(-4), documentNo: "SAT202600101", documentType: "SALES_INVOICE", direction: "DEBIT", originalCurrency: "TRY", originalAmount: 240000, exchangeRate: 1, baseAmount: 240000, paidAmount: 240000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-01", journalEntryId: "fin-je-02" },
    { id: "fin-cam-02", currentAccountId: "fin-ca-ziraat", companyId: mainComp, branchId: hq, movementDate: isoOffset(-20), documentNo: "KBH-2026-01001", documentType: "COLLECTION", direction: "CREDIT", originalCurrency: "TRY", originalAmount: 240000, exchangeRate: 1, baseAmount: 240000, paidAmount: 240000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-01", journalEntryId: "fin-je-03" },
    { id: "fin-cam-03", currentAccountId: "fin-ca-ciceksepeti", companyId: mainComp, branchId: hq, movementDate: isoOffset(-28), dueDate: isoOffset(-5), documentNo: "SAT202600102", documentType: "SALES_INVOICE", direction: "DEBIT", originalCurrency: "TRY", originalAmount: 210000, exchangeRate: 1, baseAmount: 210000, paidAmount: 95000, remainingAmount: 115000, isClosed: false, invoiceId: "fin-inv-02", journalEntryId: "fin-je-04" },
    { id: "fin-cam-04", currentAccountId: "fin-ca-ciceksepeti", companyId: mainComp, branchId: hq, movementDate: isoOffset(-10), documentNo: "KBH-2026-01002", documentType: "COLLECTION", direction: "CREDIT", originalCurrency: "TRY", originalAmount: 95000, exchangeRate: 1, baseAmount: 95000, paidAmount: 95000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-02" },
    { id: "fin-cam-05", currentAccountId: "fin-ca-vodafone", companyId: mainComp, branchId: hq, movementDate: isoOffset(-22), dueDate: isoOffset(23), documentNo: "SAT202600103", documentType: "SALES_INVOICE", direction: "DEBIT", originalCurrency: "EUR", originalAmount: 7800, exchangeRate: 37.54, baseAmount: 292812, paidAmount: 0, remainingAmount: 292812, isClosed: false, invoiceId: "fin-inv-03", journalEntryId: "fin-je-04" },
    { id: "fin-cam-06", currentAccountId: "fin-ca-riskli", companyId: mainComp, branchId: ank, movementDate: isoOffset(-108), dueDate: isoOffset(-93), documentNo: "SAT202600104", documentType: "SALES_INVOICE", direction: "DEBIT", originalCurrency: "TRY", originalAmount: 144000, exchangeRate: 1, baseAmount: 144000, paidAmount: 20000, remainingAmount: 124000, isClosed: false, invoiceId: "fin-inv-04" },
    { id: "fin-cam-07", currentAccountId: "fin-ca-riskli", companyId: mainComp, branchId: ank, movementDate: isoOffset(-60), documentNo: "KBH-2026-01003", documentType: "COLLECTION", direction: "CREDIT", originalCurrency: "TRY", originalAmount: 20000, exchangeRate: 1, baseAmount: 20000, paidAmount: 20000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-04" },
    { id: "fin-cam-08", currentAccountId: "fin-ca-flora", companyId: mainComp, branchId: hq, movementDate: isoOffset(-48), dueDate: isoOffset(-18), documentNo: "ALS202600201", documentType: "PURCHASE_INVOICE", direction: "CREDIT", originalCurrency: "EUR", originalAmount: 1263.44, exchangeRate: 37.2, baseAmount: 47000, paidAmount: 47000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-05", journalEntryId: "fin-je-05" },
    { id: "fin-cam-09", currentAccountId: "fin-ca-flora", companyId: mainComp, branchId: hq, movementDate: isoOffset(-18), documentNo: "KBH-2026-01004", documentType: "PAYMENT", direction: "DEBIT", originalCurrency: "EUR", originalAmount: 1263.44, exchangeRate: 37.2, baseAmount: 47000, paidAmount: 47000, remainingAmount: 0, isClosed: true, invoiceId: "fin-inv-05" },
    { id: "fin-cam-10", currentAccountId: "fin-ca-flora", companyId: mainComp, branchId: hq, movementDate: isoOffset(-16), dueDate: isoOffset(14), documentNo: "ALS202600202", documentType: "PURCHASE_INVOICE", direction: "CREDIT", originalCurrency: "TRY", originalAmount: 39900, exchangeRate: 1, baseAmount: 39900, paidAmount: 0, remainingAmount: 39900, isClosed: false, invoiceId: "fin-inv-06" },
    { id: "fin-cam-11", currentAccountId: "fin-ca-opet", companyId: mainComp, branchId: hq, movementDate: isoOffset(-24), dueDate: isoOffset(-9), documentNo: "ALS202600203", documentType: "PURCHASE_INVOICE", direction: "CREDIT", originalCurrency: "TRY", originalAmount: 57600, exchangeRate: 1, baseAmount: 57600, paidAmount: 0, remainingAmount: 57600, isClosed: false, invoiceId: "fin-inv-07", journalEntryId: "fin-je-05" },
    { id: "fin-cam-12", currentAccountId: "fin-ca-pasabahce", companyId: mainComp, branchId: hq, movementDate: isoOffset(-6), dueDate: isoOffset(39), documentNo: "SAT202600105", documentType: "SALES_INVOICE", direction: "DEBIT", originalCurrency: "USD", originalAmount: 3840, exchangeRate: 34.95, baseAmount: 134208, paidAmount: 0, remainingAmount: 134208, isClosed: false, invoiceId: "fin-inv-08" },
  ]

  // Kasa & Banka Hareketleri
  const finCashBankTransaction = [
    { id: "fin-tx-01", txNo: "KBH-2026-01001", cashBankAccountId: "fin-cb-garanti-tl", companyId: mainComp, branchId: hq, txType: "EFT_IN", direction: "IN", txDate: isoOffset(-20), valueDate: isoOffset(-20), amount: 240000, currency: "TRY", exchangeRate: 1, baseAmount: 240000, feeAmount: 0, description: "Ziraat Bankası SAT202600101 fatura tahsilatı", referenceNo: "EFT-984210", currentAccountId: "fin-ca-ziraat", invoiceId: "fin-inv-01", journalEntryId: "fin-je-03", reconciliationStatus: "MATCHED", matchedStatementLineId: "fin-bsl-01", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-02", txNo: "KBH-2026-01002", cashBankAccountId: "fin-cb-garanti-tl", companyId: mainComp, branchId: hq, txType: "FAST_IN", direction: "IN", txDate: isoOffset(-10), valueDate: isoOffset(-10), amount: 95000, currency: "TRY", exchangeRate: 1, baseAmount: 95000, feeAmount: 0, description: "Çiçek Sepeti SAT202600102 kısmi tahsilat", referenceNo: "FAST-552104", currentAccountId: "fin-ca-ciceksepeti", invoiceId: "fin-inv-02", reconciliationStatus: "UNMATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-03", txNo: "KBH-2026-01004", cashBankAccountId: "fin-cb-isbank-eur", companyId: mainComp, branchId: hq, txType: "EFT_OUT", direction: "OUT", txDate: isoOffset(-18), valueDate: isoOffset(-18), amount: 1263.44, currency: "EUR", exchangeRate: 37.2, baseAmount: 47000, feeAmount: 15, description: "Royal Flora Holland PO-2026-0911 SWIFT ödemesi", referenceNo: "SWF-774120", currentAccountId: "fin-ca-flora", invoiceId: "fin-inv-05", reconciliationStatus: "MATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-04", txNo: "KBH-2026-01005", cashBankAccountId: "fin-cb-garanti-tl", companyId: mainComp, branchId: hq, txType: "HAVALE_OUT", direction: "OUT", txDate: isoOffset(-8), valueDate: isoOffset(-8), amount: 50000, currency: "TRY", exchangeRate: 1, baseAmount: 50000, feeAmount: 0, description: "Levent Kanyon Ofis Aralık Kira Ödemesi", referenceNo: "KIRA-2026-12", journalEntryId: "fin-je-06", reconciliationStatus: "UNMATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-05", txNo: "KBH-2026-01006", cashBankAccountId: "fin-cb-pos-iyzico", companyId: mainComp, branchId: hq, txType: "POS_SETTLEMENT", direction: "IN", txDate: isoOffset(-4), valueDate: isoOffset(-4), amount: 64200, currency: "TRY", exchangeRate: 1, baseAmount: 64200, feeAmount: 1534.38, description: "iyzico Haftalık B2B & Turizm Sanal POS Hakedişi", referenceNo: "IYZ-2026-W49", reconciliationStatus: "MATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-06", txNo: "KBH-2026-01007", cashBankAccountId: "fin-cb-kasa-tl", companyId: mainComp, branchId: hq, txType: "CASH_OUT", direction: "OUT", txDate: isoOffset(-3), valueDate: isoOffset(-3), amount: 8450, currency: "TRY", exchangeRate: 1, baseAmount: 8450, feeAmount: 0, description: "Ofis misafir ikram ve acil kurye nakit ödemesi", referenceNo: "MKZ-409", reconciliationStatus: "RECONCILED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-07", txNo: "KBH-2026-01008", cashBankAccountId: "fin-cb-garanti-tl", companyId: mainComp, branchId: hq, txType: "EFT_OUT", direction: "OUT", txDate: isoOffset(-2), valueDate: isoOffset(-2), amount: 18500, currency: "TRY", exchangeRate: 1, baseAmount: 18500, feeAmount: 0, description: "Yalova Çiçekçilik Avans Ödemesi", referenceNo: "EFT-883101", currentAccountId: "fin-ca-yalova", reconciliationStatus: "UNMATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
    { id: "fin-tx-08", txNo: "KBH-2026-01009", cashBankAccountId: "fin-cb-garanti-tl", companyId: mainComp, branchId: hq, txType: "EFT_OUT", direction: "OUT", txDate: isoOffset(-1), valueDate: isoOffset(-1), amount: 18500, currency: "TRY", exchangeRate: 1, baseAmount: 18500, feeAmount: 0, description: "Yalova Çiçekçilik Avans Ödemesi", referenceNo: "EFT-883199", currentAccountId: "fin-ca-yalova", reconciliationStatus: "UNMATCHED", status: "POSTED", createdBy: "local-debug-user", approvedBy: "local-debug-user" },
  ]

  const finBankStatementLine = [
    { id: "fin-bsl-01", batchId: "BCH-202612", cashBankAccountId: "fin-cb-garanti-tl", statementDate: isoOffset(-20), valueDate: isoOffset(-20), amount: 240000, currency: "TRY", direction: "IN", description: "ZIRAAT BANKASI A.S. SAT202600101 TAHSILAT", referenceNo: "EFT-984210", counterpartyName: "Ziraat Bankası A.Ş.", matchStatus: "MATCHED", matchedTxId: "fin-tx-01", matchConfidence: 100, matchRuleApplied: "Referans No + Tutar Birebir Eşleşme", importedAt: isoOffset(-2) },
    { id: "fin-bsl-02", batchId: "BCH-202612", cashBankAccountId: "fin-cb-garanti-tl", statementDate: isoOffset(-10), valueDate: isoOffset(-10), amount: 95000, currency: "TRY", direction: "IN", description: "CICEK SEPETI FAST TAHSILAT SAT202600102", referenceNo: "FAST-552104", counterpartyName: "Çiçek Sepeti A.Ş.", matchStatus: "SUGGESTED", matchedTxId: "fin-tx-02", matchConfidence: 98, matchRuleApplied: "Referans No + Tutar Birebir Eşleşme", importedAt: isoOffset(-2) },
    { id: "fin-bsl-03", batchId: "BCH-202612", cashBankAccountId: "fin-cb-garanti-tl", statementDate: isoOffset(-8), valueDate: isoOffset(-8), amount: 50000, currency: "TRY", direction: "OUT", description: "LEVENT KANYON OFIS ARALIK KIRA", referenceNo: "KIRA-2026-12", counterpartyName: "Levent Gayrimenkul A.Ş.", matchStatus: "SUGGESTED", matchedTxId: "fin-tx-04", matchConfidence: 96, matchRuleApplied: "Kural: Kira Otomatik Eşleştirme", importedAt: isoOffset(-2) },
    { id: "fin-bsl-04", batchId: "BCH-202612", cashBankAccountId: "fin-cb-garanti-tl", statementDate: isoOffset(-1), valueDate: isoOffset(-1), amount: 1245.5, currency: "TRY", direction: "OUT", description: "GARANTI BANKA HESAP ISLETIM VE EFT KOMISYONU", referenceNo: "KOM-2026-12", counterpartyName: "Garanti BBVA", matchStatus: "UNMATCHED", matchConfidence: 0, importedAt: isoOffset(-1) },
  ]

  const finBankMatchingRule = [
    { id: "fin-bmr-01", name: "Ofis Kira Ödemeleri", cashBankAccountId: "fin-cb-garanti-tl", keywordPattern: "KIRA", direction: "OUT", targetGlAccountId: "fin-acc-770-02", targetCostCenterId: "fin-cc-hq", autoPost: false, priority: 1, isActive: true },
    { id: "fin-bmr-02", name: "Banka Masraf & Komisyon", cashBankAccountId: "fin-cb-garanti-tl", keywordPattern: "KOMISYON", direction: "OUT", targetGlAccountId: "fin-acc-770-05", targetCostCenterId: "fin-cc-hq", autoPost: false, priority: 2, isActive: true },
    { id: "fin-bmr-03", name: "iyzico Sanal POS Hakedişi", cashBankAccountId: "fin-cb-garanti-tl", keywordPattern: "IYZICO", direction: "IN", targetGlAccountId: "fin-acc-108-01", autoPost: false, priority: 3, isActive: true },
  ]

  const finCashCount = [
    { id: "fin-ccnt-01", countNo: "KSY-2026-0101", cashBankAccountId: "fin-cb-kasa-tl", countDate: isoOffset(-5), systemBalance: 142650, countedBalance: 142650, differenceAmount: 0, denominationsJson: JSON.stringify({ "200": 600, "100": 200, "50": 53 }), status: "POSTED", countedBy: "Murat Çiçek", notes: "Haftalık kasa sayımı tam mutabık." },
  ]

  const finPaymentOrder = [
    { id: "fin-po-01", orderNo: "ODM-2026-0101", companyId: mainComp, branchId: hq, cashBankAccountId: "fin-cb-garanti-tl", title: "Aralık Tedarikçi Toplu EFT Talimatı", scheduledDate: isoOffset(3), totalAmount: 97500, currency: "TRY", itemCount: 2, itemsJson: JSON.stringify([{ beneficiaryName: "Opet Petrolcülük A.Ş.", iban: "TR120006200010000009998877", amount: 57600, currentAccountId: "fin-ca-opet", invoiceId: "fin-inv-07", description: "ALS202600203 Yakıt Ödemesi" }, { beneficiaryName: "Royal Flora Holland", iban: "TR550006400000112233445566", amount: 39900, currentAccountId: "fin-ca-flora", invoiceId: "fin-inv-06", description: "ALS202600202" }]), status: "PENDING_APPROVAL", requestedBy: "user-developer", notes: "Yönetim onayını bekliyor.", createdAt: isoOffset(-1), updatedAt: isoOffset(-1) },
  ]

  // Çek ve Senetler (Alınan/Verilen + Tüm Durumlar)
  const finCheckNote = [
    { id: "fin-chk-01", instrumentNo: "CEK-2026-4410", instrumentType: "RECEIVED_CHECK", companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-ciceksepeti", bankAccountId: "fin-cb-garanti-tl", drawerName: "Çiçek Sepeti A.Ş.", beneficiaryName: "Sunum Kurumsal A.Ş.", bankName: "Yapı Kredi", bankBranch: "Levent", amount: 85000, currency: "TRY", exchangeRate: 1, baseAmount: 85000, issueDate: isoOffset(-20), dueDate: isoOffset(5), status: "SENT_TO_COLLECTION", historyJson: JSON.stringify([{ from: null, to: "PORTFOLIO", at: isoOffset(-20), actorName: "Murat Çiçek", note: "Portföye alındı" }, { from: "PORTFOLIO", to: "SENT_TO_COLLECTION", at: isoOffset(-6), actorName: "Murat Çiçek", note: "Garanti BBVA tahsilata gönderildi" }]), notes: "Vadesine 5 gün kaldı." },
    { id: "fin-chk-02", instrumentNo: "CEK-2026-4418", instrumentType: "RECEIVED_CHECK", companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-ziraat", drawerName: "Ziraat Bankası A.Ş.", beneficiaryName: "Sunum Kurumsal A.Ş.", bankName: "Ziraat Bankası", bankBranch: "Kurumsal", amount: 110000, currency: "TRY", exchangeRate: 1, baseAmount: 110000, issueDate: isoOffset(-10), dueDate: isoOffset(35), status: "PORTFOLIO", historyJson: JSON.stringify([{ from: null, to: "PORTFOLIO", at: isoOffset(-10), actorName: "Murat Çiçek", note: "Portföye alındı" }]) },
    { id: "fin-chk-03", instrumentNo: "CEK-2026-3990", instrumentType: "RECEIVED_CHECK", companyId: mainComp, branchId: ank, currentAccountId: "fin-ca-riskli", drawerName: "Anadolu Medya Ltd. Şti.", beneficiaryName: "Sunum Kurumsal A.Ş.", bankName: "Akbank", bankBranch: "Çankaya", amount: 45000, currency: "TRY", exchangeRate: 1, baseAmount: 45000, issueDate: isoOffset(-65), dueDate: isoOffset(-15), status: "BOUNCED", historyJson: JSON.stringify([{ from: null, to: "PORTFOLIO", at: isoOffset(-65), actorName: "Murat Çiçek", note: "Portföye alındı" }, { from: "PORTFOLIO", to: "BOUNCED", at: isoOffset(-14), actorName: "Murat Çiçek", note: "Karşılıksız kaşesi vuruldu, cariye iade edildi" }]), notes: "Hukuk birimine aktarıldı." },
    { id: "fin-chk-04", instrumentNo: "VCEK-2026-901", instrumentType: "GIVEN_CHECK", companyId: mainComp, branchId: hq, currentAccountId: "fin-ca-pasabahce", bankAccountId: "fin-cb-garanti-tl", drawerName: "Sunum Kurumsal A.Ş.", beneficiaryName: "Paşabahçe Cam Sanayi A.Ş.", bankName: "Garanti BBVA", bankBranch: "Levent Ticari", amount: 62000, currency: "TRY", exchangeRate: 1, baseAmount: 62000, issueDate: isoOffset(-15), dueDate: isoOffset(18), status: "PORTFOLIO", historyJson: JSON.stringify([{ from: null, to: "PORTFOLIO", at: isoOffset(-15), actorName: "Murat Çiçek", note: "Tedarikçiye keşide edildi" }]) },
    { id: "fin-chk-05", instrumentNo: "SNT-2026-712", instrumentType: "RECEIVED_NOTE", companyId: mainComp, branchId: izm, currentAccountId: "fin-ca-ciceksepeti", drawerName: "Çiçek Sepeti A.Ş.", beneficiaryName: "Sunum Kurumsal A.Ş.", amount: 40000, currency: "TRY", exchangeRate: 1, baseAmount: 40000, issueDate: isoOffset(-30), dueDate: isoOffset(12), status: "ENDORSED", endorsedToCurrentAccountId: "fin-ca-yalova", historyJson: JSON.stringify([{ from: null, to: "PORTFOLIO", at: isoOffset(-30), actorName: "Murat Çiçek", note: "Senet alındı" }, { from: "PORTFOLIO", to: "ENDORSED", at: isoOffset(-12), actorName: "Murat Çiçek", note: "Yalova Kooperatifi'ne ciro edildi" }]) },
  ]

  // Krediler & Gerçek PMT Taksit Planları
  const loan1Sched = generateLoanAmortizationSchedule({
    principalAmount: 600000,
    annualInterestRatePct: 38,
    termMonths: 12,
    firstPaymentDate: isoOffset(-45),
    taxBsmvKkdfPct: 15,
    commissionAmount: 4500,
  })
  const loan2Sched = generateLoanAmortizationSchedule({
    principalAmount: 450000,
    annualInterestRatePct: 34,
    termMonths: 12,
    firstPaymentDate: isoOffset(-15),
    taxBsmvKkdfPct: 15,
    commissionAmount: 3000,
  })
  const loan3Sched = generateLoanAmortizationSchedule({
    principalAmount: 120000,
    annualInterestRatePct: 0,
    termMonths: 6,
    firstPaymentDate: isoOffset(10),
    taxBsmvKkdfPct: 0,
  })

  const finLoan = [
    { id: "fin-loan-01", loanNo: "KRD-2026-0101", loanType: "BANK_LOAN", companyId: mainComp, branchId: hq, lenderOrPartyName: "Garanti BBVA Ticari İşletme Kredisi", bankAccountId: "fin-cb-garanti-tl", principalAmount: 600000, currency: "TRY", exchangeRate: 1, interestType: "FIXED", annualInterestRatePct: 38, commissionAmount: 4500, taxBsmvKkdfPct: 15, termMonths: 12, startDate: isoOffset(-75), firstPaymentDate: isoOffset(-45), remainingPrincipal: loan1Sched.rows[1].remainingPrincipalAfter, totalInterestPlanned: loan1Sched.totalInterest, status: "ACTIVE", notes: "İşletme sermayesi kredisi; ilk 2 taksit ödendi." },
    { id: "fin-loan-02", loanNo: "KRD-2026-0102", loanType: "COMMERCIAL_LOAN", companyId: mainComp, branchId: hq, lenderOrPartyName: "İş Bankası Soğuk Zincir Filo Taşıt Kredisi", bankAccountId: "fin-cb-garanti-tl", principalAmount: 450000, currency: "TRY", exchangeRate: 1, interestType: "VARIABLE", annualInterestRatePct: 34, commissionAmount: 3000, taxBsmvKkdfPct: 15, termMonths: 12, startDate: isoOffset(-45), firstPaymentDate: isoOffset(-15), remainingPrincipal: loan2Sched.rows[0].remainingPrincipalAfter, totalInterestPlanned: loan2Sched.totalInterest, status: "ACTIVE", notes: "34 SNR 808 frigo araç alımı." },
    { id: "fin-loan-03", loanNo: "TKS-2026-0103", loanType: "CUSTOMER_INSTALLMENT", companyId: mainComp, branchId: hq, lenderOrPartyName: "Çiçek Sepeti A.Ş. 6 Taksitli Yapılandırma", currentAccountId: "fin-ca-ciceksepeti", principalAmount: 120000, currency: "TRY", exchangeRate: 1, interestType: "FIXED", annualInterestRatePct: 0, commissionAmount: 0, taxBsmvKkdfPct: 0, termMonths: 6, startDate: isoOffset(-5), firstPaymentDate: isoOffset(10), remainingPrincipal: 120000, totalInterestPlanned: 0, status: "ACTIVE", notes: "Müşteri taksitli tahsilat planı." },
  ]

  const finLoanInstallment = [
    ...loan1Sched.rows.map((r, idx) => ({
      id: `fin-li-1-${r.installmentNo}`,
      loanId: "fin-loan-01",
      ...r,
      paidAmount: idx < 2 ? r.totalAmount : 0,
      status: idx < 2 ? "PAID" : "PENDING",
      paidAt: idx < 2 ? r.dueDate : null,
    })),
    ...loan2Sched.rows.map((r, idx) => ({
      id: `fin-li-2-${r.installmentNo}`,
      loanId: "fin-loan-02",
      ...r,
      paidAmount: idx === 0 ? r.totalAmount : 0,
      status: idx === 0 ? "PAID" : "PENDING",
      paidAt: idx === 0 ? r.dueDate : null,
    })),
    ...loan3Sched.rows.map((r) => ({
      id: `fin-li-3-${r.installmentNo}`,
      loanId: "fin-loan-03",
      ...r,
      paidAmount: 0,
      status: "PENDING",
      paidAt: null,
    })),
  ]

  // Bütçeler
  const finBudget = [
    { id: "fin-bdg-01", code: "BTC-2026-001", name: "2026 Yıllık Kurumsal Ana Bütçe", companyId: mainComp, branchId: hq, periodType: "ANNUAL", fiscalYear: 2026, versionNo: 1, isRevision: false, budgetScope: "COMPANY", scopeRefLabel: "Sunum Kurumsal A.Ş.", status: "APPROVED", totalPlannedIncome: 4200000, totalPlannedExpense: 2650000, spendLimitWarningPct: 85, spendLimitBlockPct: 100, linesJson: JSON.stringify([{ category: "Personel & Maaş", plannedIncome: 0, plannedExpense: 1100000 }, { category: "Filo & Lojistik", plannedIncome: 0, plannedExpense: 550000 }, { category: "Kira & Ofis", plannedIncome: 0, plannedExpense: 420000 }, { category: "Yazılım & Pazarlama", plannedIncome: 0, plannedExpense: 580000 }, { category: "Kurumsal Satış Geliri", plannedIncome: 4200000, plannedExpense: 0 }]), createdBy: "local-debug-user", approvedBy: "local-debug-user", approvedAt: isoOffset(-90) },
    { id: "fin-bdg-02", code: "BTC-2026-002-R2", name: "2026 Operasyon & Filo Bütçesi (Revize v2)", companyId: mainComp, branchId: hq, periodType: "QUARTERLY", fiscalYear: 2026, versionNo: 2, isRevision: true, parentBudgetId: "fin-bdg-01", budgetScope: "OPERATIONS", scopeRefLabel: "Filo & Lojistik", status: "APPROVED", totalPlannedIncome: 950000, totalPlannedExpense: 185000, spendLimitWarningPct: 80, spendLimitBlockPct: 100, linesJson: JSON.stringify([{ category: "Araç & Yakıt", plannedIncome: 0, plannedExpense: 110000 }, { category: "Bakım Onarım", plannedIncome: 0, plannedExpense: 75000 }]), createdBy: "local-debug-user", approvedBy: "local-debug-user", approvedAt: isoOffset(-45) },
    { id: "fin-bdg-03", code: "BTC-2026-003", name: "2026 İK & Personel Gider Bütçesi", companyId: mainComp, branchId: hq, periodType: "ANNUAL", fiscalYear: 2026, versionNo: 1, isRevision: false, budgetScope: "HR", scopeRefLabel: "İnsan Kaynakları", status: "APPROVED", totalPlannedIncome: 0, totalPlannedExpense: 1450000, spendLimitWarningPct: 85, spendLimitBlockPct: 100, linesJson: JSON.stringify([{ category: "Maaş & SGK", plannedIncome: 0, plannedExpense: 1250000 }, { category: "Harcırah & Prim", plannedIncome: 0, plannedExpense: 200000 }]), createdBy: "local-debug-user", approvedBy: "local-debug-user", approvedAt: isoOffset(-90) },
  ]

  // Masraf Dağıtımları
  const finCostAllocation = [
    { id: "fin-ca-alloc-01", allocationNo: "DGT-2026-0101", companyId: mainComp, branchId: hq, sourceDescription: "Merkez Ofis Kira ve Elektrik Genel Gider Dağıtımı (Aralık)", totalAmount: 65000, allocationDate: isoOffset(-5), method: "PROPORTIONAL", targetsJson: JSON.stringify([{ costCenterId: "fin-cc-dijital", costCenterName: "Dijital Prodüksiyon & Kreatif", ratioPct: 40, amount: 26000 }, { costCenterId: "fin-cc-yazilim", costCenterName: "Yazılım & Teknosa B2B Projesi", ratioPct: 35, amount: 22750 }, { costCenterId: "fin-cc-filo", costCenterName: "Lojistik & Soğuk Zincir Filosu", ratioPct: 25, amount: 16250 }]), status: "POSTED", createdBy: "local-debug-user" },
  ]

  // Sabit Kıymetler (Gerçek amortisman planlarıyla!)
  const fa1Sched = generateDepreciationSchedule({ acquisitionCost: 1480000, salvageValue: 180000, usefulLifeYears: 5, acquisitionDate: "2025-03-15", method: "STRAIGHT_LINE" })
  const fa2Sched = generateDepreciationSchedule({ acquisitionCost: 420000, salvageValue: 20000, usefulLifeYears: 4, acquisitionDate: "2025-09-01", method: "DECLINING_BALANCE" })
  const fa3Sched = generateDepreciationSchedule({ acquisitionCost: 260000, salvageValue: 0, usefulLifeYears: 5, acquisitionDate: "2024-06-01", method: "STRAIGHT_LINE" })
  const fa4Sched = generateDepreciationSchedule({ acquisitionCost: 340000, salvageValue: 40000, usefulLifeYears: 5, acquisitionDate: "2022-01-10", method: "STRAIGHT_LINE" })

  const finFixedAsset = [
    { id: "fin-fa-01", assetCode: "DMR-0101", name: "Mercedes Sprinter Soğutuculu Frigo Araç (34 SNR 808)", assetCategory: "VEHICLE", companyId: mainComp, branchId: hq, location: "Tuzla Soğuk Hava Deposu", responsibleUserId: "local-debug-user", linkedVehicleId: "f5-veh-01", costCenterId: "fin-cc-filo", acquisitionDate: "2025-03-15T00:00:00.000Z", acquisitionCost: 1480000, salvageValue: 180000, usefulLifeYears: 5, depreciationMethod: "STRAIGHT_LINE", accumulatedDepreciation: 390000, impairmentLoss: 0, netBookValue: 1090000, status: "ACTIVE", scheduleJson: JSON.stringify(fa1Sched), notes: "Filo modülüne bağlı aktif soğuk zincir aracı." },
    { id: "fin-fa-02", assetCode: "DMR-0102", name: "Mac Studio M3 Ultra Prodüksiyon İş İstasyonları (6 Adet)", assetCategory: "IT_ELECTRONICS", companyId: mainComp, branchId: hq, location: "Levent Merkez Stüdyo", responsibleUserId: "user-art-director", costCenterId: "fin-cc-dijital", acquisitionDate: "2025-09-01T00:00:00.000Z", acquisitionCost: 420000, salvageValue: 20000, usefulLifeYears: 4, depreciationMethod: "DECLINING_BALANCE", accumulatedDepreciation: 155000, impairmentLoss: 0, netBookValue: 265000, status: "ACTIVE", scheduleJson: JSON.stringify(fa2Sched) },
    { id: "fin-fa-03", assetCode: "DMR-0103", name: "Levent Ofis Modüler Mobilya & Konferans Donanımı", assetCategory: "FIXTURE", companyId: mainComp, branchId: hq, location: "Levent Kanyon K:14", responsibleUserId: "user-admin", costCenterId: "fin-cc-hq", acquisitionDate: "2024-06-01T00:00:00.000Z", acquisitionCost: 260000, salvageValue: 0, usefulLifeYears: 5, depreciationMethod: "STRAIGHT_LINE", accumulatedDepreciation: 104000, impairmentLoss: 0, netBookValue: 156000, status: "ACTIVE", scheduleJson: JSON.stringify(fa3Sched) },
    { id: "fin-fa-04", assetCode: "DMR-0104", name: "2022 Ford Transit Panelvan (Satıldı)", assetCategory: "VEHICLE", companyId: mainComp, branchId: ank, location: "Ankara Şube", acquisitionDate: "2022-01-10T00:00:00.000Z", acquisitionCost: 340000, salvageValue: 40000, usefulLifeYears: 5, depreciationMethod: "STRAIGHT_LINE", accumulatedDepreciation: 240000, impairmentLoss: 0, netBookValue: 0, status: "SOLD", disposalDate: isoOffset(-40), disposalProceeds: 165000, disposalGainLoss: 65000, scheduleJson: JSON.stringify(fa4Sched), notes: "Filo yenileme kapsamında kârlı elden çıkarıldı." },
  ]

  // Mutabakat Kayıtları
  const finReconciliation = [
    { id: "fin-rec-01", reconciliationNo: "MTB-2026-0101", reconciliationType: "CUSTOMER", companyId: mainComp, branchId: hq, targetId: "fin-ca-ziraat", targetName: "Ziraat Bankası A.Ş.", periodStart: "2026-11-01T00:00:00.000Z", periodEnd: "2026-11-30T23:59:59.000Z", ourBalance: 0, counterpartyBalance: 0, differenceAmount: 0, currency: "TRY", status: "CONFIRMED", confirmedBy: "Murat Çiçek", confirmedAt: isoOffset(-4), notes: "Kasım BA/BS ve cari ekstre %100 mutabık." },
    { id: "fin-rec-02", reconciliationNo: "MTB-2026-0102", reconciliationType: "SUPPLIER", companyId: mainComp, branchId: hq, targetId: "fin-ca-flora", targetName: "Royal Flora Holland İthalat Konsorsiyumu", periodStart: "2026-11-01T00:00:00.000Z", periodEnd: "2026-11-30T23:59:59.000Z", ourBalance: -36000, counterpartyBalance: -39900, differenceAmount: 3900, currency: "TRY", status: "DISPUTED", discrepanciesJson: JSON.stringify([{ reason: "PO-2026-0984 fiyat farkı itirazı", amount: 3900 }]), notes: "3-yönlü eşleşme fiyat sapması tedarikçiye bildirildi." },
    { id: "fin-rec-03", reconciliationNo: "MTB-2026-0103", reconciliationType: "BANK", companyId: mainComp, branchId: hq, targetId: "fin-cb-garanti-tl", targetName: "Garanti BBVA Levent Ticari TL", periodStart: "2026-12-01T00:00:00.000Z", periodEnd: isoOffset(-1), ourBalance: 984500, counterpartyBalance: 983254.5, differenceAmount: 1245.5, currency: "TRY", status: "SENT", discrepanciesJson: JSON.stringify([{ reason: "Eşleşmemiş banka komisyonu (KOM-2026-12)", amount: 1245.5 }]) },
    { id: "fin-rec-04", reconciliationNo: "MTB-2026-0104", reconciliationType: "INTERCOMPANY", companyId: mainComp, branchId: hq, targetId: subComp, targetName: "Sunum Turizm & Filo A.Ş.", periodStart: "2026-12-01T00:00:00.000Z", periodEnd: isoOffset(-1), ourBalance: 120000, counterpartyBalance: 120000, differenceAmount: 0, currency: "TRY", status: "CONFIRMED", confirmedBy: "Murat Çiçek", confirmedAt: isoOffset(-2), notes: "Konsolidasyon eliminasyonuna hazır." },
  ]

  // Onay Kuralları & Bekleyen Onaylar
  const finApprovalRule = [
    { id: "fin-ar-01", name: "Standart Ödeme Talimatı (0 - 50.000 ₺)", entityType: "PAYMENT_ORDER", minAmount: 0, maxAmount: 50000, requiredSteps: 1, approverRolesJson: JSON.stringify(["Muhasebe & Finans", "Super Admin"]), enforceMakerCheck: true, isActive: true },
    { id: "fin-ar-02", name: "Yüksek Tutarlı Ödeme Talimatı (50.000 ₺+)", entityType: "PAYMENT_ORDER", minAmount: 50000, maxAmount: null, requiredSteps: 2, approverRolesJson: JSON.stringify(["Muhasebe & Finans", "Şube Müdürü", "Super Admin"]), enforceMakerCheck: true, isActive: true },
    { id: "fin-ar-03", name: "Bütçe & Revizyon Onayı", entityType: "BUDGET", minAmount: 0, maxAmount: null, requiredSteps: 1, approverRolesJson: JSON.stringify(["Super Admin"]), enforceMakerCheck: true, isActive: true },
    { id: "fin-ar-04", name: "Yüksek Tutarlı Muhasebe Fişi (75.000 ₺+)", entityType: "JOURNAL", minAmount: 75000, maxAmount: null, requiredSteps: 1, approverRolesJson: JSON.stringify(["Super Admin", "Muhasebe & Finans"]), enforceMakerCheck: true, isActive: true },
  ]

  const finApprovalRequest = [
    { id: "fin-apr-01", entityType: "PAYMENT_ORDER", entityId: "fin-po-01", entityRefNo: "ODM-2026-0101", amount: 97500, currency: "TRY", companyId: mainComp, branchId: hq, requestedBy: "user-developer", requestedByName: "Emre Yıldırım", currentStep: 1, requiredSteps: 2, status: "PENDING", reason: "Aralık Tedarikçi Toplu EFT Talimatı (2 kalem)", historyJson: JSON.stringify([{ step: 0, action: "SUBMITTED", actorId: "user-developer", actorName: "Emre Yıldırım", at: isoOffset(-1), note: "Onaya sunuldu" }]), createdAt: isoOffset(-1), updatedAt: isoOffset(-1) },
    { id: "fin-apr-02", entityType: "INVOICE", entityId: "fin-inv-06", entityRefNo: "ALS202600202", amount: 39900, currency: "TRY", companyId: mainComp, branchId: hq, requestedBy: "user-copywriter", requestedByName: "Cem Aslan", currentStep: 1, requiredSteps: 1, status: "PENDING", reason: "PO-2026-0984 ile 3.900 TL fiyat sapması mevcut — Mali işler onayı gerekli", historyJson: JSON.stringify([{ step: 0, action: "SUBMITTED", actorId: "user-copywriter", actorName: "Cem Aslan", at: isoOffset(-2), note: "Sapma onayı talep edildi" }]), createdAt: isoOffset(-2), updatedAt: isoOffset(-2) },
    { id: "fin-apr-03", entityType: "JOURNAL", entityId: "fin-je-10", entityRefNo: "FIS-2026-00010", amount: 96000, currency: "TRY", companyId: mainComp, branchId: ank, requestedBy: "user-developer", requestedByName: "Emre Yıldırım", currentStep: 1, requiredSteps: 1, status: "PENDING", reason: "2027 Q1 Yıllık Yazılım Lisans Peşin Ödeme Tahakkuku", historyJson: JSON.stringify([{ step: 0, action: "SUBMITTED", actorId: "user-developer", actorName: "Emre Yıldırım", at: isoOffset(-1), note: "Defter onayı bekleniyor" }]), createdAt: isoOffset(-1), updatedAt: isoOffset(-1) },
  ]

  // Finansal Anomali Uyarıları (Sadece uyarı üretir, otomatik işlem yapmaz!)
  const finAnomalyAlert = [
    { id: "fin-anm-01", alertCode: "ANM-2026-01", companyId: mainComp, branchId: hq, anomalyType: "DUPLICATE_PAYMENT", severity: "HIGH", title: "Tekrarlanan Ödeme Şüphesi (Yalova Çiçekçilik)", reason: "Yalova Çiçekçilik carisine 1 gün arayla aynı tutarda (18.500 ₺) iki EFT çıkışı (KBH-2026-01008 & 01009) tespit edildi.", sourceEntityType: "finCashBankTransaction", sourceEntityId: "fin-tx-08", sourceRefNo: "KBH-2026-01009", amount: 18500, detectedAt: isoOffset(-1), recommendedAction: "Mükerrer avans ödemesi olasılığına karşı banka ekstresini inceleyin ve cari mutabakat başlatın.", providerMode: "DETERMINISTIC_RULES", reviewStatus: "OPEN" },
    { id: "fin-anm-02", alertCode: "ANM-2026-02", companyId: mainComp, branchId: ank, anomalyType: "SUSPICIOUS_PAYMENT_BEHAVIOR", severity: "CRITICAL", title: "Kritik Gecikme & Karşılıksız Çek (Anadolu Medya)", reason: "Anadolu Medya Ltd. Şti. kredi limitini (%103) aşmış, 93 gün gecikmiş fatura ve 45.000 ₺ karşılıksız çek kaydı mevcut.", sourceEntityType: "finCurrentAccount", sourceEntityId: "fin-ca-riskli", sourceRefNo: "120.01.004", amount: 124000, detectedAt: isoOffset(-2), recommendedAction: "Yeni sevkiyatı durdurun, şüpheli alacak karşılığı ve yasal takip görevini tetikleyin.", providerMode: "DETERMINISTIC_RULES", reviewStatus: "INVESTIGATING", reviewedBy: "Murat Çiçek", reviewNote: "Hukuk müşavirliği ihtarname hazırlıyor." },
    { id: "fin-anm-03", alertCode: "ANM-2026-03", companyId: mainComp, branchId: hq, anomalyType: "COST_SURGE", severity: "HIGH", title: "Satın Alma Birim Fiyat Artışı (PO-2026-0984)", reason: "Royal Flora Holland faturası (ALS202600202) anlaşılan PO tutarından 3.900 ₺ (+%10,8) yüksek gelmiştir.", sourceEntityType: "finInvoice", sourceEntityId: "fin-inv-06", sourceRefNo: "ALS202600202", amount: 3900, detectedAt: isoOffset(-3), recommendedAction: "Tedarikçiden fiyat farkı faturası veya kredi notası talep edilmeden ödemeyi onaylamayın.", providerMode: "DETERMINISTIC_RULES", reviewStatus: "OPEN" },
  ]

  // What-If Simülasyon Senaryoları
  const simBase = { monthlyRevenue: 480000, monthlyCogs: 190000, monthlyOperatingExpense: 175000, currentCashAndBank: 1245550, openReceivables: 666020, openPayables: 97500, monthlyBudgetExpense: 380000 }
  const sim1Assump = { horizonMonths: 6, revenueChangePct: 15, expenseChangePct: 5, newHireCount: 2, avgMonthlyCostPerHire: 48000 }
  const sim2Assump = { horizonMonths: 6, revenueChangePct: -5, supplierPriceIncreasePct: 12, customerPaymentDelayDays: 20, newLoanPrincipal: 350000, newLoanAnnualRatePct: 36, newLoanTermMonths: 24 }
  const sim1Res = runWhatIfSimulation(simBase, sim1Assump)
  const sim2Res = runWhatIfSimulation(simBase, sim2Assump)

  const finSimulationScenario = [
    { id: "fin-sim-01", name: "2027 Q1-Q2 Büyüme (+%15 Gelir, +2 Uzman İstihdam)", companyId: mainComp, branchId: hq, horizonMonths: 6, assumptionsJson: JSON.stringify(sim1Assump), baselineSnapshotJson: JSON.stringify(simBase), projectedResultJson: JSON.stringify(sim1Res), riskFlagsJson: JSON.stringify(sim1Res.risks), createdBy: "Murat Çiçek", notes: "Yeni ekip yatırımı ile kârlılık ve nakit projeksiyonu." },
    { id: "fin-sim-02", name: "Stres Testi (20 Gün Tahsilat Gecikmesi + %12 Maliyet Artışı)", companyId: mainComp, branchId: hq, horizonMonths: 6, assumptionsJson: JSON.stringify(sim2Assump), baselineSnapshotJson: JSON.stringify(simBase), projectedResultJson: JSON.stringify(sim2Res), riskFlagsJson: JSON.stringify(sim2Res.risks), createdBy: "Murat Çiçek", notes: "İşletme sermayesi ve kredi finansman tamponu senaryosu." },
  ]

  // Akıllı Belge OCR Kayıtları
  const finSmartDocument = [
    { id: "fin-ocr-01", docNo: "FTR-2026-88412", fileName: "opet_filo_yakit_aralik_18600TL.pdf", docType: "INVOICE", companyId: mainComp, branchId: hq, providerMode: "DEMO_OCR", extractedJson: JSON.stringify({ documentNo: "FTR-2026-88412", documentDate: "2026-12-07", supplierName: "Opet Petrolcülük A.Ş.", taxNumber: "6440019283", currency: "TRY", netAmount: 15500, vatRate: 20, vatAmount: 3100, grossAmount: 18600, suggestedGlAccountCode: "760.02", suggestedCategory: "Araç & Yakıt" }), suggestedGlAccountCode: "760.02", suggestedCategory: "Araç & Yakıt", suggestedCurrentAccountId: "fin-ca-opet", isDuplicateWarning: false, confidenceScore: 95, status: "PARSED", uploadedBy: "Murat Çiçek", createdAt: isoOffset(-2), updatedAt: isoOffset(-2) },
    { id: "fin-ocr-02", docNo: "ALS202600203", fileName: "opet_kasim_57600TL_kopya.pdf", docType: "INVOICE", companyId: mainComp, branchId: hq, providerMode: "DEMO_OCR", extractedJson: JSON.stringify({ documentNo: "ALS202600203", documentDate: "2026-11-15", supplierName: "Opet Petrolcülük A.Ş.", taxNumber: "6440019283", currency: "TRY", netAmount: 48000, vatRate: 20, vatAmount: 9600, grossAmount: 57600, suggestedGlAccountCode: "760.02", suggestedCategory: "Araç & Yakıt" }), suggestedGlAccountCode: "760.02", suggestedCategory: "Araç & Yakıt", suggestedCurrentAccountId: "fin-ca-opet", isDuplicateWarning: true, duplicateOfId: "fin-inv-07", confidenceScore: 93, status: "PARSED", uploadedBy: "Cem Aslan", createdAt: isoOffset(-1), updatedAt: isoOffset(-1) },
  ]

  // Personel & İK Finans Kayıtları (Mevcut gerçek kullanıcılara bağlı!)
  const finPersonnelExpense = [
    { id: "fin-pers-01", docNo: "PRS-2026-0101", expenseKind: "PAYROLL", companyId: mainComp, branchId: hq, userId: "user-developer", employeeName: "Emre Yıldırım", department: "Yazılım & Ar-Ge", costCenterId: "fin-cc-yazilim", periodMonth: "2026-11", grossAmount: 92000, deductionsAmount: 24500, netAmount: 67500, currency: "TRY", status: "PAID", journalEntryId: "fin-je-06", notes: "Kasım 2026 maaş bordro tahakkuku ve ödemesi.", createdAt: isoOffset(-9), updatedAt: isoOffset(-8) },
    { id: "fin-pers-02", docNo: "PRS-2026-0102", expenseKind: "PAYROLL", companyId: mainComp, branchId: hq, userId: "user-art-director", employeeName: "Melis Şen", department: "Kreatif & Tasarım", costCenterId: "fin-cc-dijital", periodMonth: "2026-11", grossAmount: 73000, deductionsAmount: 17500, netAmount: 55500, currency: "TRY", status: "PAID", journalEntryId: "fin-je-06", notes: "Kasım 2026 maaş bordro tahakkuku.", createdAt: isoOffset(-9), updatedAt: isoOffset(-8) },
    { id: "fin-pers-03", docNo: "PRS-2026-0103", expenseKind: "PER_DIEM", companyId: mainComp, branchId: izm, userId: "user-copywriter", employeeName: "Cem Aslan", department: "İçerik Stratejisi", costCenterId: "fin-cc-turizm", periodMonth: "2026-12", grossAmount: 12400, deductionsAmount: 0, netAmount: 12400, currency: "TRY", status: "PENDING_APPROVAL", notes: "İzmir / Bodrum Tur çekimi harcırah ve konaklama masraf formu.", createdAt: isoOffset(-2), updatedAt: isoOffset(-2) },
    { id: "fin-pers-04", docNo: "PRS-2026-0104", expenseKind: "ADVANCE", companyId: mainComp, branchId: hq, userId: "local-debug-user", employeeName: "Murat Çiçek", department: "Yönetim Kurulu", costCenterId: "fin-cc-hq", periodMonth: "2026-12", grossAmount: 25000, deductionsAmount: 0, netAmount: 25000, currency: "TRY", status: "APPROVED", notes: "Fuar ve yurtdışı müşteri toplantısı iş avansı.", createdAt: isoOffset(-3), updatedAt: isoOffset(-2) },
  ]

  // Düzenli / Tekrarlayan Finans Planları
  const finRecurringSchedule = [
    { id: "fin-rs-01", code: "DZN-KIRA", scheduleKind: "PAYMENT", title: "Levent Kanyon Merkez Ofis Aylık Kira", companyId: mainComp, branchId: hq, frequency: "MONTHLY", amount: 50000, currency: "TRY", templatePayloadJson: JSON.stringify({ debitAccountCode: "770.02", creditAccountCode: "102.01" }), nextRunDate: isoOffset(22), lastRunDate: isoOffset(-8), runCount: 11, isActive: true },
    { id: "fin-rs-02", code: "DZN-BORDRO", scheduleKind: "JOURNAL", title: "Aylık Personel Maaş & SGK Tahakkuku", companyId: mainComp, branchId: hq, frequency: "MONTHLY", amount: 165000, currency: "TRY", templatePayloadJson: JSON.stringify({ debitAccountCode: "770.07", creditAccountCode: "335.01" }), nextRunDate: isoOffset(21), lastRunDate: isoOffset(-8), runCount: 11, isActive: true },
    { id: "fin-rs-03", code: "DZN-BAKIM", scheduleKind: "COLLECTION", title: "Ziraat Bankası Aylık Dijital Bakım Retainer Faturası", companyId: mainComp, branchId: hq, frequency: "MONTHLY", amount: 75000, currency: "TRY", templatePayloadJson: JSON.stringify({ debitAccountCode: "120.01", creditAccountCode: "600.01" }), nextRunDate: isoOffset(15), lastRunDate: isoOffset(-15), runCount: 10, isActive: true },
  ]

  // SHA-256 Kriptografik Değişiklik Kanıt Zinciri (Genesis'ten doğrulanan!)
  const rawAuditEvents = [
    { id: "fin-ac-01", entityType: "FISCAL_PERIOD", entityId: "fin-per-2026-09", action: "PERIOD_LOCKED", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: JSON.stringify({ status: "CLOSED" }), afterJson: JSON.stringify({ status: "LOCKED" }), createdAt: "2026-10-05T14:00:00.000Z" },
    { id: "fin-ac-02", entityType: "JOURNAL_ENTRY", entityId: "fin-je-01", action: "CREATE_AND_POST_JOURNAL", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: null, afterJson: JSON.stringify({ entryNo: "FIS-2026-00001", totalDebit: 3320000, totalCredit: 3320000 }), createdAt: "2026-10-01T09:05:00.000Z" },
    { id: "fin-ac-03", entityType: "INVOICE", entityId: "fin-inv-01", action: "CREATE_INVOICE", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: null, afterJson: JSON.stringify({ invoiceNo: "SAT202600101", grandTotal: 240000 }), createdAt: isoOffset(-34) },
    { id: "fin-ac-04", entityType: "INVOICE_PAYMENT", entityId: "fin-inv-01", action: "RECORD_INVOICE_PAYMENT", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: JSON.stringify({ paidAmount: 0 }), afterJson: JSON.stringify({ paidAmount: 240000, status: "PAID" }), createdAt: isoOffset(-20) },
    { id: "fin-ac-05", entityType: "CHECK_NOTE", entityId: "fin-chk-03", action: "CHECK_NOTE_BOUNCED", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: JSON.stringify({ status: "PORTFOLIO" }), afterJson: JSON.stringify({ status: "BOUNCED" }), createdAt: isoOffset(-14) },
    { id: "fin-ac-06", entityType: "RECONCILIATION", entityId: "fin-rec-04", action: "RECON_CONFIRMED", actorUserId: "local-debug-user", actorName: "Murat Çiçek", beforeJson: JSON.stringify({ status: "SENT" }), afterJson: JSON.stringify({ status: "CONFIRMED", differenceAmount: 0 }), createdAt: isoOffset(-2) },
  ]
  const finAuditChain: any[] = []
  let prevHash = GENESIS_AUDIT_HASH
  rawAuditEvents.forEach((ev, idx) => {
    const seqNo = idx + 1
    const currHash = computeAuditChainHash({
      seqNo,
      entityType: ev.entityType,
      entityId: ev.entityId,
      action: ev.action,
      actorUserId: ev.actorUserId,
      beforeJson: ev.beforeJson,
      afterJson: ev.afterJson,
      createdAtIso: ev.createdAt,
      prevHash,
    })
    finAuditChain.push({
      ...ev,
      seqNo,
      companyId: mainComp,
      branchId: hq,
      metadataJson: null,
      prevHash,
      currHash,
    })
    prevHash = currHash
  })

  // Finans Ekibi Performans & Gamification (İsteğe bağlı görünüm)
  const finTeamMetric = [
    { id: "fin-tm-01", userId: "local-debug-user", userName: "Murat Çiçek (CFO / Direktör)", periodKey: "2026-12", onTimeTasks: 24, reconciliationsDone: 9, pendingClosures: 18, periodCloseStreak: 6, collectionsCompleted: 14, points: 940, badgesJson: JSON.stringify(["Dönem Kapanış Ustası", "Sıfır Fark Mutabakatçı", "Tahsilat Lideri"]), updatedAt: isoOffset(-1) },
    { id: "fin-tm-02", userId: "user-admin", userName: "Sistem Yöneticisi (Finans Kontrol)", periodKey: "2026-12", onTimeTasks: 19, reconciliationsDone: 7, pendingClosures: 15, periodCloseStreak: 5, collectionsCompleted: 10, points: 790, badgesJson: JSON.stringify(["Denetim Zinciri Koruyucu", "Hızlı Onay"]) , updatedAt: isoOffset(-1) },
    { id: "fin-tm-03", userId: "user-developer", userName: "Emre Yıldırım (Bütçe & Maliyet)", periodKey: "2026-12", onTimeTasks: 16, reconciliationsDone: 5, pendingClosures: 11, periodCloseStreak: 4, collectionsCompleted: 6, points: 645, badgesJson: JSON.stringify(["Bütçe Analisti"]) , updatedAt: isoOffset(-1) },
  ]

  return {
    finCompany,
    finFiscalPeriod,
    finAccount,
    finJournalEntry,
    finJournalLine,
    finCurrentAccount,
    finCurrentAccountMovement,
    finCashBankAccount,
    finCashBankTransaction,
    finBankStatementLine,
    finBankMatchingRule,
    finCashCount,
    finPaymentOrder,
    finCheckNote,
    finLoan,
    finLoanInstallment,
    finInvoice,
    finBudget,
    finCostCenter,
    finCostAllocation,
    finFixedAsset,
    finReconciliation,
    finApprovalRule,
    finApprovalRequest,
    finAnomalyAlert,
    finSimulationScenario,
    finSmartDocument,
    finPersonnelExpense,
    finRecurringSchedule,
    finAuditChain,
    finTeamMetric,
  }
}

const seedData = buildFinanceSeedPayload()
const seededIdsByCollection: Record<string, string[]> = {}
for (const [col, rows] of Object.entries(seedData)) {
  seededIdsByCollection[col] = (rows as any[]).map((r) => r.id)
}

export const financeEnterpriseDemoSeedModule: LogisticsSeedModule = {
  moduleKey: "finance_enterprise_suite",
  phase: 1,
  seededIdsByCollection,
  seededIdPrefixes: ["fin-"],
  seed(db) {
    const inserted: Record<string, number> = {}
    let skippedExisting = 0

    for (const [col, rows] of Object.entries(seedData)) {
      if (!Array.isArray(db[col])) db[col] = []
      const existingIds = new Set(db[col].map((r: any) => r.id))
      let added = 0
      for (const row of rows as any[]) {
        if (existingIds.has(row.id)) {
          skippedExisting++
          continue
        }
        db[col].push(row)
        added++
      }
      if (added > 0) inserted[col] = added
    }

    return {
      moduleKey: "finance_enterprise_suite",
      inserted,
      skippedExisting,
      repairedAnomalies: 0,
      notes: ["Kurumsal Finans demo verileri başarıyla eklendi."],
    }
  },
}
