# Hesaplama Aracı — Mimari Keşif ve Özet (`00-ozet.md`)

## 1. Mevcut Dosyalar ve Menü Yeri
- **Ekran:** `app/dashboard/hesaplama-araci/page.tsx` (Finans & Muhasebe menüsü altında, `resource: "hesaplama"`, `app/dashboard/layout.tsx:555-559`).
- **Mevcut API'ler (sözleşme korunur, yetki değiştirilmez):**
  - `app/api/calculator/calculate/route.ts` (`POST`, `calculationSchema` + `calculatePrice`)
  - `app/api/calculator/history/route.ts` (`GET`, `DELETE`, `prisma.calculationHistory`)
- **Mevcut Servis:** `lib/services/calculationService.ts` (`calculatePrice`, `applyRounding`, `getProfitMargin`, `RoundingStrategy`).
- **Veritabanı:** `prisma/schema.prisma` (`postgresql`), `prisma/migrations/*` (eklemeli `migration.sql` + `rollback.sql`), yerel JSON DB fallback `lib/db.ts` (`storage/ajans-kutuphanesi/.local-db.json`). Mevcut `CalculationHistory` tablosunda 3 demo kaydı (`calc-01..03`) bulunur.

## 2. Yeniden Kullanılacak ERP Altyapısı ve Mevcut Alanlar
- **Stok / Ürün:** `Product` (`id`, `name`, `unit`) + `BranchPrice` (`price`) ve `InventoryItem` (`sku`, `name`, `standardCost`, `currentAvgCost`, `fifoUnitCost`, `lastPurchaseCost`, `salesPrice`, `currency`, `taxRate`, `baseUnit`, `weightKg`, `volumeM3`), `UnitConversion` (`fromUnit`, `toUnit`, `multiplier`). Demo: 23 ürün, 14 stok kalemi.
- **Müşteri / CRM:** `Customer` (`id`, `name`, `company`, `email`, `phone`, `segment`, `status`) ve `Lead` (`id`, `name`, `company`, `status`). `Customer.segment` alanı zaten mevcut (`A`, `B`, vb.). Demo: 48 müşteri, fırsat/lead ve sipariş kayıtları.
- **Üretim BOM Maliyeti:** `BomHeader` (`outputQty`, `laborCostPerBatch`, `overheadCostPerBatch`, `scrapRatePercent`) + `BomComponent` (`componentItemId`, `quantity`, `scrapPercent`) ve `lib/services/productionBomRotaEngine.ts` (`calculateTheoreticalBomCost`) / `productionBomRotaServerDb.ts`.
- **Fatura KDV Yuvarlama Kalıbı:** `lib/logistics/providers/efatura-irsaliye.ts` satır bazında `Math.round(val * 100) / 100` (kuruş tamsayı aritmetiği ile uyumlu; yuvarlama noktası ayarlanabilir).
- **Yetki, Audit, KVKK Maskeleme:** `lib/auth/server-permission.ts` (`getAuthPayload`, `requirePermission`, `checkPermission`, `isSuperAdminUser`), `lib/audit.ts` (`createAuditLog`), `lib/notes-tasks/ai/piiMasker.ts` (`maskPiiForAi`). Maliyet/marj görünürlüğü: yönetici/muhasebe/finans/yetkili roller görür; Saha Satış (`role-saha-satis`) vb. yalnızca fiyat görür.
- **Demo Seed Çerçevesi:** `lib/logistics/seed/framework.ts` (`executeLogisticsDemoSeed`, `executeLogisticsDemoRollback`, `isDemoEnvironment` kilidi, `createDatabaseBackup` otomatik yedeği, pre-existing parmak izi doğrulaması).

## 3. Mimari Kararlar (Parça 1)
1. **Yerinde Genişletme:** `/dashboard/hesaplama-araci` ekranı, `CalculationHistory` tablosu ve `/api/calculator/*` uçları korunur. Eski `v1` kayıtları (`schemaVersion` boş/1) sorunsuz açılır ve geri yüklenir. Yeni gelişmiş uçlar `/api/calculator/v2/...` altında (session + permission + audit + Zod doğrulama) açılır.
2. **Kuruş Hassasiyeti & Tek Gerçek Kaynak:** Tüm para tutarları saf motor içinde tamsayı kuruş (`Math.round(x * 100)` / banker-half-up ayarlanabilir) aritmetiği ile işlenir; istemci önizleme ve sunucu hesabı `lib/calculator/engine/` saf modüllerini ortak kullanır.
3. **Sıfır Gömülü Vergi/Kur:** KDV, tevkifat ve döviz kurları tamamen geçerlilik tarihli veritabanı tablolarından okunur; kur için sağlayıcı adaptör arayüzü (`ManualTableExchangeRateProvider` varsayılan) kurulur.
4. **Güvenli Formül Motoru:** `eval`/`new Function` kullanmadan tokenizer + AST (recursive descent / shunting-yard) ayrıştırıcı, uzunluk/derinlik/adım sınırı, döngüsel değişken kontrolü ve Türkçe hata konumlandırması yazılır.
5. **Tasarım:** Yalnızca mevcut tema değişkenleri (`var(--bg)`, `var(--brand)`, `var(--line)`, `var(--ok/warn/bad)` vb.) ve mevcut UI bileşenleri kullanılır; sabit hex/px yazılmaz.

## 4. Parça 1 Uygulama Özeti
- **Migration & DB:** `prisma/migrations/20261208220000_hesaplama_motoru_v2_parca1/{migration,rollback}.sql`, `prisma/schema.prisma` (+20 tablo, `CalculationHistory` additive v2 alanları) ve `lib/db.ts` JSON DB koleksiyonları.
- **Saf Motor & Test:** `lib/calculator/engine/{types,money,formula,rules,calculator,index}.ts` (7 fiyat modeli + karma, kuruş aritmetiği, eval'siz güvenli formül ayrıştırıcı, kural motoru, ters hesap, ne-olurdu, kur duyarlılığı, anket motoru); `scripts/test-hesaplama-motoru.ts` (80/80 başarılı).
- **Sunucu & API'ler:** `lib/calculator/server/{authAndMasking,exchangeRateProvider,calcServerService}.ts` ve `/api/calculator/v2/{bootstrap,calculate,calculations,calculations/[id],templates,settings,formula-validate}` (oturum+yetki+audit+Zod+maliyet gizleme+KVKK maskeleme). Eski `/api/calculator/*` değişmedi.
- **Arayüz (Yerinde Genişletme):** `app/dashboard/hesaplama-araci/page.tsx` ve `components/{types,FormulaEditorBox,TemplatesAndQuestionnaireTab,RulesAndVariablesTab,SettingsTab,HistoryAndLegacyTab}.tsx` (tema değişkenleriyle, eski v1 kayıtları destekli).
- **Demo Seed:** `lib/calculator/seed/{faz1-hesaplama-motoru,index}.ts` + `scripts/seed-hesaplama-demo.ts` (249 kayıt: 10 şablon, 4 soru formu, 67 kur, 14 değişken, 7 kural, 22 örnek hesap; 2. çalıştırmada 0 ekleme).
- **Parça 2 Notları:** Sürümleme (`versionNo` mevcut), marj eşiği altı onay akışı (`marginWarning` hazır), teklif PDF/yazdırma, sipariş/fatura dönüşümü ve dış paylaşım token'ı Parça 2'de bu v2 API ve `CalculationHistory`/`CalcLine` tabloları üzerine eklenecektir.

## 5. Parça 2 Uygulama Özeti
- **Migration & DB:** `prisma/migrations/20261208233000_hesaplama_motoru_v2_parca2/{migration,rollback}.sql`, `prisma/schema.prisma` (+9 tablo: `QuoteScenario`, `QuoteTermsTemplate`, `QuoteApprovalRequest`, `QuoteShareToken`, `QuoteCustomerResponse`, `QuotePdfArchive`, `QuoteConversionLog`, `SubscriptionBillingSchedule`, `QuoteActivityLog`; `CalculationHistory`/`CalcEngineSetting`/`Lead` additive alanları) ve `lib/db.ts`.
- **Saf & Çevrimdışı Motorlar:** `lib/calculator/engine/{quoteDiff,quoteReports}.ts` ve `lib/calculator/offline/calcOfflineSync.ts` (WMS kalıbı, `clientSyncId`, çakışma/fark çözümü).
- **Sunucu, İzinler, Cron & API'ler:** `lib/auth/permissions.ts` (`hesaplama` 8 izin kodu), `lib/calculator/server/{quoteLifecycleService,quoteCronEngine}.ts`, `lib/services/cronService.ts`, `vercel.json` (`/api/cron/hesaplama-teklif`) ve `/api/calculator/v2/{versions,scenarios,approvals,share,pdf-archive,convert,reports,offline-sync}` + herkese açık `/api/teklif-onay/[token]`.
- **Arayüz & Entegrasyonlar:** `QuoteLifecycleTab`, `ReportsAndApprovalsTab` (Excel/PDF), `QuickMobileAndOfflinePanel`, masaüstü klavye/sürükle-bırak/toplu işlem kalem tablosu, `[id]/print/page.tsx`, `/teklif-onay/[token]/page.tsx`, CRM `customers` & `leads` bağlantıları ve `docs/hesaplama/KILAVUZ.md`.
- **Demo Seed:** `lib/calculator/seed/faz2-teklif-yasam-dongusu.ts` (38 yeni teklif/sürüm kaydı, v1–v4 çok sürümlüler, 12 A/B/C senaryo, 4 onay talebi, 5 paylaşım token'ı, dönüşüm & abonelik planı & çevrimdışı kayıtları).
