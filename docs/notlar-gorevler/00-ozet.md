# Notlar ve Yapılacaklar — Keşif ve Mimari Özet

## 1. Mevcut Modüller ve Dosya Yolları
- **Notlar**: `app/dashboard/notes/page.tsx`, `app/api/notes/route.ts`, `app/api/notes/[id]/route.ts`.
  - Model `Note` (`prisma/schema.prisma`): `id, userId, title, content, isDeleted, createdAt, updatedAt`.
  - Menü (`app/dashboard/layout.tsx`): `/dashboard/notes` (`resource: "notlarim"` → `notes`).
- **Yapılacaklar**: `app/dashboard/todos/page.tsx`, `app/api/todos/route.ts`, `app/api/todos/[id]/route.ts`.
  - Model `Todo` (`prisma/schema.prisma`): `id, userId, title, description, priority, status, dueDate, attachments, startDate, createdAt, updatedAt`.
  - Menü (`app/dashboard/layout.tsx`): `/dashboard/todos` (`resource: "yapilacaklar"` → `todos`).
- **Diğer İlişkili Modüller (dokunulmaz)**: `InternalTask` (`app/api/tasks`, `app/dashboard/tasks`), `CustomerNote`/`CustomerTask` (`app/dashboard/customers/relation-tabs.tsx`).

## 2. Yeniden Kullanılacak Altyapı ve Servisler
- **DB & JSON Fallback**: `lib/db.ts` (PostgreSQL Prisma + `storage/ajans-kutuphanesi/.local-db.json` simülatörü `ModelSimulate`, `fallbackModels`).
- **Yetki & Kullanıcı/Rol/Departman**: `lib/auth/server-permission.ts` (`getAuthPayload`, `requirePermission`, `checkPermission`, `isSuperAdminUser`), `lib/auth/permissions.ts` (`RESOURCE_ALIASES`, `DEFAULT_ROLES`, `hasPermission`), `lib/auth/types.ts`. Modeller: `User` (`department, position, supplierId, partnerCompanyId`), `Role` (`permissions` JSON), `UserBranchRole`.
- **Denetim (Audit)**: `lib/audit.ts` (`createAuditLog`).
- **Bildirim**: `lib/services/notificationService.ts` (`createNotification`, `createNotificationMany`, SSE `notificationEmitter`) + `Notification` tablosu.
- **Dosya Yükleme**: `app/api/upload/route.ts` (`/api/uploads/[filename]`, 20MB) ve `components/shared/file-picker.tsx`.
- **Zamanlanmış İş (Cron)**: `lib/services/cronService.ts` (60sn `ContentCronService`, `SUNUM_DISABLE_CRON=1` ile devre dışı).
- **Kayıt İlişki Sekmeleri**: `app/dashboard/customers/relation-tabs.tsx` (`/api/customers/relations`).
- **Global Arama**: Sunucu tarafı tekil global arama API'si yok; istemcide `components/ui/command.tsx` mevcut.
- **KVKK Maskeleme**: `lib/logistics/fleet/constantsAndHelpers.ts` (`maskTckn`, `maskPhone`, `maskDocumentNo`).
- **Yapay Zeka (Gemini)**: `lib/gemini.ts` (`generateWithRotation`, varsayılan `gemini-2.5-flash`).
- **Demo Seed Çerçevesi**: `lib/logistics/seed/framework.ts` (`executeLogisticsDemoSeed`, `executeLogisticsDemoRollback`, `isDemoEnvironment()` demo kilidi, `lib/services/databaseBackupService.ts` yedekleme).

## 3. Mimari Kararlar
1. **Yerinde ve Eklemeli Genişletme**: `Note` ve `Todo` modellerine yalnızca nullable/varsayılanlı yeni kolonlar + yeni yardımcı tablolar eklenir (`rollback.sql` + `lib/db.ts` JSON DB kaydı ile). Eski kayıtlar bozulmaz.
2. **Eski API Koruması**: Mevcut `/api/notes`, `/api/notes/[id]`, `/api/todos`, `/api/todos/[id]` dosyalarının yetkisine ve sözleşmesine dokunulmaz. Yeni işlevler yeni alt uçlardan (`/api/notes/...`, `/api/todos/...`, `/api/notes-tasks/...`) sunulur.
3. **İstemci/Sunucu Ayrımı**: Saf tip/sabit/doğrulayıcılar `lib/notes-tasks/types.ts` ve `lib/notes-tasks/constants.ts` içinde; sunucu servisleri (`recordLinkResolver`, `eventPublisher`, `accessControl`, `noteService`, `taskService`) yalnızca sunucu kodunda.
4. **Tekil Erişim & Kayıt Bağlantısı**: Tüm yeni uçlar `requirePermission` + tek `canAccess` (kayıt erişimi + görünürlük + rol/departman + gizli not kuralı) + `createAuditLog` kullanır. Kayıt seçici yalnızca sistemde var olan modellere bağlanır.
5. **İzin Kodları**: `notes` (`read, create, update, delete, share`) ve `todos` (`read, create, update, delete, assign, manage_automation`) izinleri mevcut rollere varsayılanla eklenir.
6. **Demo Seed**: `scripts/seed-demo-database.js` değiştirilmez; `lib/notes-tasks/seed/` ve `scripts/seed-notes-tasks-demo.ts` mevcut demo seed çerçevesiyle idempotent ve rollback'li çalışır.

## Faz 1 Özeti (Ortak Temel — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208100000_notlar_gorevler_faz1_temel/{migration,rollback}.sql`, `prisma/schema.prisma`, `lib/db.ts` (Note/Todo eklemeli kolonları + 15 yeni tablo ve JSON DB koleksiyonu).
- **Saf Tipler & Sabitler (istemci-güvenli)**: `lib/notes-tasks/types.ts`, `lib/notes-tasks/constants.ts` (tema tokenları, şablon render, `@mention` ayrıştırıcı, KVKK satır içi TC maskeleme).
- **Ortak Sunucu Servisleri**: `lib/notes-tasks/recordLinkResolver.ts` (19 kayıt türü çözücü + picker), `accessControl.ts` (tekil `canAccess`), `eventPublisher.ts` (`ActivityEvent` + bildirim + mention + `DependencyUnblocked` + `TaskOverdue`), `noteService.ts`, `taskService.ts`, `sharedMetaService.ts`, `authHelper.ts`, `errors.ts`.
- **İzinler**: `lib/auth/{permissions,server-permission,types}.ts` (`notes`: `read/create/update/delete/share`, `todos`: `read/create/update/delete/assign/manage_automation`).
- **Yeni Alt API Uçları (eski `/api/notes` ve `/api/todos` korundu)**: `/api/notes/{workspace,workspace/[id],folders,templates,[id]/versions,[id]/shares,[id]/attachments}`, `/api/todos/{workspace,workspace/[id],statuses,[id]/checklists,[id]/dependencies,[id]/comments}`, `/api/notes-tasks/{records/picker,tags,follows,mentions,activity}`.
- **Demo Seed**: `lib/notes-tasks/seed/{faz1-temel-notlar-ve-gorevler,index}.ts`, `scripts/seed-notes-tasks-demo.ts` (12 etiket, 10 wiki klasörü, 8 parametreli şablon, 6 kanban durumu, Aralık 2026 demo not/görevleri; `ntf1-*` ID, geri alınabilir).

## Faz 2 Özeti (Notlar Çalışma Alanı — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208120000_notlar_faz2_arama_ve_cop_kutusu/{migration,rollback}.sql`, `NoteWorkspaceConfig` (ayarlanabilir çöp saklama süresi) + arama indeksleri.
- **Saf Yardımcılar & Sunucu**: `lib/notes-tasks/htmlSanitizer.ts` (istemci+sunucu XSS allowlist, `#etiket`, arama özeti), `diffHelper.ts` (LCS satır farkı), `presenceStore.ts` (30sn TTL presence), `noteService.ts` (409 sürüm çakışması, çok alanlı tam metin arama, kalıcı silme/süresi dolan temizliği, kişisel/ortak şablon).
- **Yeni API Uçları**: `/api/notes/[id]/presence`, `/api/notes/trash`, `/api/notes-tasks/mention-candidates`; `GET /api/notes?search=` geriye uyumlu korundu.
- **Yeniden Kullanılabilir UI Bileşenleri (`components/notes/`)**: `RecordNotesPanel.tsx` (Faz 5'te diğer kayıt sayfalarına yerleştirilecek), `RichNoteEditor.tsx` (kütüphanesiz contentEditable + XSS + `@mention`/`@ekip` + `#etiket` + ek/görsel), `RecordPickerControl.tsx`, `FolderTreeSidebar.tsx` (sürükle-bırak), `NoteVersionHistoryModal.tsx`, `NoteShareModal.tsx`, `TemplatePickerModal.tsx`, `NoteConflictModal.tsx`, `NotesWorkspace.tsx`; `/dashboard/notes` yerinde genişletildi.
- **Demo Seed**: `lib/notes-tasks/seed/faz2-kapsamli-notlar.ts` (`ntf2-*` ID, 54 not / toplam 60 demo not, 120 sürüm, 16 ek, 9 paylaşım, 4 çöp kutusu notu; idempotent & geri alınabilir).

## Faz 3 Özeti (Yapılacaklar Çalışma Alanı — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208140000_gorevler_faz3_gorunum_ve_tekrar/{migration,rollback}.sql`, `Todo` eklemeli kolonları (`recurrenceSeriesId/EndDate/MaxCount/Index/SpawnedNextId`, `dailyUrgentReminder`, `lastUrgentRemindedAt`) + `TaskSavedView` tablosu ve JSON DB karşılığı.
- **Saf Yardımcı & Otomasyon**: `lib/notes-tasks/recurrenceHelper.ts` (istemci+sunucu tekrarlama kuralı & tarih hesaplayıcı), `lib/notes-tasks/taskCronEngine.ts` + `lib/services/cronService.ts` (saatlik hatırlatıcı, acil günlük hatırlatıcı, gecikme bildirimi, tekrarlayan sonraki görev üretimi).
- **Servis & Yeni API Uçları (eski `/api/todos` korundu)**: `taskService.ts` (409 bağımlılık engeli + otomatik engel çözümü, tek/seri güncelleme, nottan tek/toplu görev, toplu işlemler, kayıtlı görünüm); `noteService.ts` (çift yönlü `spawnedTodos`); `/api/todos/{views,bulk,from-note}`, `POST /api/notes-tasks/activity` (`record_opened`).
- **UI & Yeniden Kullanılabilir Bileşenler (`components/tasks-workspace/`, `components/notes/NoteToTaskModal.tsx`)**: Liste (sıralama/gruplama/toplu işlem), Kanban (dinamik sütun + WIP + sürükle-bırak + buton alternatifi), Takvim (ay/hafta + sürükle-taşı + hızlı ekleme), zengin `TaskDetailDrawer`, çift yönlü Nottan Görev akışı ve Faz 5 için `RecordTasksPanel.tsx`; `/dashboard/todos` yerinde genişletildi.
- **Demo Seed**: `lib/notes-tasks/seed/faz3-kapsamli-gorevler.ts` (`ntf3-*` ID, 78 görev / toplam 86 demo görev, 14 alt görev, 16 kontrol listesi, 51 madde, 10 bağımlılık, 10 tekrarlayan seri, 25 yorum, 6 kayıtlı görünüm; idempotent & geri alınabilir).

## Faz 4 Özeti (Gantt, Otomasyon, Zaman Takibi & Raporlar — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208160000_gorevler_faz4_gantt_otomasyon_zaman_rapor/{migration,rollback}.sql`, `Todo` (`actualMinutes`, `automationRuleId`, `automationRunId`) + `TaskAutomationRule`, `TaskAutomationRunLog`, `TaskTimeEntry`, `TaskAnalyticsConfig` ve JSON DB karşılığı.
- **Saf Yardımcılar**: `lib/notes-tasks/ganttHelper.ts` (kütüphanesiz CPM kritik yol + bağımlılık kısıt doğrulayıcı), `lib/notes-tasks/automationCatalog.ts` (11 tetikleyici, koşul, aksiyon, `{değişken}` şablonları).
- **Sunucu Servisleri & Olay Kancaları**: `automationEngine.ts` (idempotency kilidi, sonsuz döngü koruması, kuru test, cron taramaları), `timeTrackingService.ts` (kişi başına tek aktif zamanlayıcı, timesheet + Excel/PDF), `analyticsReportService.ts` (DB KPI eşiği, yönetici uyarısı, iş yükü + Excel/PDF). Kancalar (`try/catch` yalıtımlı): `rentACarOpsFinanceAndReportsService.ts`, `hotelOpsAndReportsService.ts`, `rmaService.ts`, `fleetOpsAndFinanceService.ts`, `rfqAndPoService.ts`, `taskService.ts`, `eventPublisher.ts`, `taskCronEngine.ts`.
- **Yeni API Uçları & UI (`components/tasks-workspace/`)**: `/api/todos/{gantt,automations,automations/[id],automations/test,time-entries,time-entries/[id],reports}`; `TaskGanttView.tsx`, `TaskTimeTrackerSection.tsx`, `TaskTimesheetView.tsx`, `TaskAutomationsView.tsx`, `TaskReportsView.tsx` (`/dashboard/todos` içinde 4. görünüm + sekmeler).
- **Demo Seed**: `lib/notes-tasks/seed/faz4-gantt-otomasyon-zaman-rapor.ts` (`ntf4-*` ID, DB KPI eşiği, 8 şablon + 6 kural, 14 günlük, 6 otomasyon görevi, 10 kritik yollu Gantt görevi + 10 bağımlılık, 4 aşırı yük görevi, 3 aylık 58 zaman kaydı; idempotent & geri alınabilir).

## Faz 5 Özeti (ERP Geneli Bağlama, Çekmece, Kısayollar, Bildirim & Genel Bakış — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208180000_notlar_gorevler_faz5_tercihler_ve_baglam/{migration,rollback}.sql`, `UserNotesTasksPrefs` (bildirim & klavye kısayol tercihleri) ve JSON DB karşılığı.
- **Saf Yardımcılar & Sunucu**: `lib/notes-tasks/shortcutConfig.ts` (Alt tabanlı özelleştirilebilir kısayollar + 7 bildirim kategorisi), `lib/notes-tasks/pageContextBridge.ts` (sayfa bağlam köprüsü), `lib/notes-tasks/preferencesService.ts` (tercih süzmeli + 24sa tekrar-önlemeli bildirim dağıtıcı), `lib/notes-tasks/overviewService.ts` (yetki süzmeli birleşik arama + Genel Bakış hub); `canAccess` denetimi tüm rapor ve mention uçlarında sıkılaştırıldı.
- **Yeni API Uçları**: `/api/notes-tasks/{preferences,search,overview}`.
- **Yeniden Kullanılabilir Bileşenler & Yerinde Entegrasyon**: `components/notes-tasks/{NotesTasksQuickDrawer,ShortcutHelpModal,RecordContextPanel,NotesTasksNotificationPrefsSection}.tsx`, `components/tasks-workspace/TaskOverviewHubView.tsx`; `app/dashboard/layout.tsx` (tek çekmece), `components/notification-panel.tsx` (7 tercih + filtre), `/dashboard/todos` (Genel Bakış sekmesi) ve 11 ERP kayıt sayfası (`customers`, `orders`, `finance`, `filo`, `sevkiyat`, `satinalma`, `omnichannel`, `uretim/is-emirleri`, `arac-kiralama`, `otel`, `tur`) cerrahi olarak bağlandı.
- **Demo Seed**: `lib/notes-tasks/seed/faz5-baglam-bildirim-tercih.ts` (`ntf5-*` ID, eksik iş emri/sipariş not+görevleri, 14 kayıt etkinlik akışı, 7 kategorili bildirim örnekleri ve kullanıcı tercihleri; idempotent & geri alınabilir).

## Faz 6 Özeti (Yapay Zeka Yardımcıları — Tamamlandı)
- **Migration & DB**: `prisma/migrations/20261208200000_notlar_gorevler_faz6_yapay_zeka/{migration,rollback}.sql`, `NotesTasksAiConfig`, `NotesTasksAiConsent`, `NotesTasksAiUsageLog`, `NotesTasksAiDemoOutput` + JSON DB karşılığı.
- **Sağlayıcı, KVKK Maskeleme & Güvenli Sorgu Araçları (`lib/notes-tasks/ai/`)**: `providerAdapter.ts` (mevcut `lib/gemini.ts` adaptörü + STT/Harici Toplantı arayüzleri), `piiMasker.ts` (TC/IBAN/kart/tel/e-posta maskeleme), `queryTools.ts` (6 salt-okunur, `canAccess` süzmeli araç — SQL üretimi YOK), `aiService.ts` (öneri-tabanlı akış, ilk kullanım rızası 428, günlük kota + dakikalık oran sınırı 429, gizli not ek onayı 403, içeriksiz kullanım günlüğü).
- **Yeni API Uçları & Takvim Kancası**: `/api/notes-tasks/ai/{status,assist,admin}` ve `app/api/appointments/[id]/route.ts` (`MeetingCompleted` kancası).
- **UI & Yerinde Entegrasyon**: `NoteAiAssistBar` (Notlar), `AiNaturalTaskBar` (Yapılacaklar), `TaskDetailDrawer` (AI Öneri Al), `RecordContextPanel` (Bu Kayıt İçin Özet), `NotesTasksQuickDrawer` (Ara / Sor), `MeetingNoteModal` (`/dashboard/takvim`), `AiAdminSettingsSection` (`/dashboard/settings` içinde). Gerçek müşteri ortamında API anahtarı yoksa tüm AI düğmeleri gizlenir; demo ortamında DB örnekleri `"Örnek çıktı"` etiketiyle sunulur; ses yükleme düğmesi STT anahtarı olmadığı için gizlidir.
- **Demo Seed**: `lib/notes-tasks/seed/faz6-yapay-zeka-demo.ts` (`ntf6-*` ID, yönetici AI ayarı + 1 kullanıcı kapalı, 8 DB örnek çıktı, 3 rıza kaydı, 8 içeriksiz kullanım günlüğü; idempotent & geri alınabilir).





