# Sunum ERP — Takvim Modülü Kullanım ve Yönetim Kılavuzu

## 1. Modül Özeti ve Yenilikler
Mevcut `/dashboard/takvim` ekranı yerinde genişletilerek ekip planlaması, kaynak rezervasyonu, davet/onay yönetimi, otomatik modül senkronizasyonu ve analitik raporlama yetenekleriyle tek bir iş birliği aracına dönüştürüldü.

**Yenilikler (Kullanıcı Özeti)**
- **5 Görünüm & Sürükle-Bırak:** Gün, Hafta, Ay, Gündem ve Kaynak/Kişi görünümlerinde sürükle-taşı, kenardan süre değiştirme ve anlık çakışma uyarısı.
- **Paylaşım & Delegasyon:** Yönetici–asistan modeliyle başkası adına toplantı oluşturma ve davet yanıtlama ("X adına Y" denetim kaydıyla); ekip takvimlerini üst üste görüntüleme.
- **Davet (RSVP) & Onay Akışı:** İç kullanıcılar ve giriş yapmayan dış katılımcılar için süreli yanıt bağlantısı (`/takvim/davet/[token]`), `.ics` indirme, yeni zaman önerme ve oda/yönetici onay kuralları.
- **Müsaitlik Asistanı & Şablonlar:** Katılımcı ve kaynakların ortak boş saatlerini otomatik önerme; `{müşteri}`/`{tarih}` değişkenli toplantı şablonlarından tek tıkla etkinlik açma.
- **Gündem, Tutanak & Zaman Kaydı:** Sıralı süreli gündem maddeleri, tek tıkla aksiyonu göreve çevirme, Notlar modülüne bağlı tutanak oluşturma ve mevcut `TaskTimeEntry` altyapısıyla saat fişi kaydı.
- **Modül Senkronu & Kayıt Panelleri:** Görev, sipariş, finans vadesi, filo belge/bakım, sevkiyat, satın alma ve iade tarihlerinin otomatik takvime yansıması; 8 ERP modül sayfasında bağlı etkinlikler paneli (`RecordEventsPanel`).
- **Çevrimdışı, Saha & Analiz:** Çevrimdışı yerel önbellek ve kuyruk eşitleme, mobilde "Bugünkü Programım" ve harita kısayolu, Excel/PDF dışa aktarmalı "Analiz" sekmesi.

---

## 2. Görünümler, Zaman Dilimi ve Sürükle-Bırak
- **Görünümler:** Üst araç çubuğundan `Gün`, `Hafta`, `Ay`, `Gündem`, `Kaynak/Kişi` veya (yetkiliyseniz) `Analiz` seçilebilir; seçiminiz `CalendarWorkingHours` tercihine kaydedilir.
- **Hızlı Oluşturma & Kısayollar:** Saat ızgarasında boş alana tıklayarak hızlı etkinlik açabilir, `+ Etkinlik` düğmesini veya ayarlanabilir `Alt+<tuş>` kısayolunu kullanabilirsiniz.
- **Sürükle-Bırak & Çakışma:** Etkinlik sürüklenirken çalışma saati dışı, tatil/izin ve kaynak çakışmaları anlık gösterilir. Kaynak rezervasyonları sunucuda atomik kilit ile doğrulanır; çakışma varsa alternatif saat önerilir.
- **Zaman Dilimi ve Tüm Gün:** Tarihler veritabanında UTC saklanır, etkinliğin ve kullanıcının IANA zaman dilimine göre (tarayıcı `Intl`) yerel saatte yorumlanır. Tüm gün etkinlikleri saat bilgisi olmadan tarih bazlı (`YYYY-MM-DD`) işlenir.

---

## 3. Tekrar Kuralları, Davet (RSVP) ve Onay Akışı
- **Tekrar (RRULE):** Günlük, haftalık (seçili günler), aylık (ayın günü veya N. haftanın günü — 31. gün kuralı dahil) ve yıllık tekrar desteklenir; gün ışığı tasarrufu geçişlerinde yerel saat korunur. Tekrarlı bir etkinliği düzenlerken veya taşırken *"Yalnızca bu"*, *"Bu ve sonrakiler"* (seriyi böler) veya *"Tümü"* seçilebilir.
- **Davet ve Yanıt:** Katılımcı olarak iç kullanıcı veya dış e-posta eklenebilir. Her katılımcıya tahmin edilemez ve süreli yanıt bağlantısı üretilir; dış katılımcı giriş yapmadan **Kabul / Belki / Reddet** seçebilir, alternatif zaman önerebilir ve `.ics` dosyasını indirebilir.
- **Onay Mekanizması:** Yönetici ayarlarından kaynak (ör. Yönetim Kurulu Salonu), yönetici takvimine asistan dışı kayıt veya kategori bazlı onay kuralı tanımlanabilir. Onay bekleyen kayıtlar karar verilene kadar *"Onay bekliyor"* etiketi taşır ve seçilen kaynağı bloklar. Onay/ret işlemleri `Paylaşım & Onay` penceresinden yürütülür.

---

## 4. Delegasyon, Gizlilik ve Müsaitlik Asistanı
- **Paylaşım Seviyeleri (`CalendarShare`):** (1) *Yalnızca Meşgul/Müsait*, (2) *Etkinlik Detaylarını Gör*, (3) *Düzenle (Editör)*, (4) *Delege (Asistan)*. Özel (`private`) etkinlikleri görme izni ayrıca açılıp kapatılır.
- **Sıfır Sızıntı Gizlilik:** Yetkisiz kullanıcıya özel etkinliklerin başlığı, açıklaması, katılımcısı ve ilişkili kaydı API, arama, ICS dışa aktarma, abonelik akışı ve hata mesajlarında gösterilmez; yalnızca *"Meşgul"* bloğu döner.
- **Müsaitlik Asistanı:** Etkinlik oluşturma/düzenleme ekranındaki yan panelde katılımcı ve kaynakların 08:00–20:00 doluluk çubukları ile çalışma saatleri, tatil ve izinleri gözeten ortak boş slot önerileri tek tıkla uygulanır.

---

## 5. Otomatik Modül Etkinlikleri ve Kayıt Entegrasyonu
- **Kaynaktan Takvime:** Yapılacaklar, Sipariş, Finans/Fatura, Satın Alma, Sevkiyat, Filo Belge/Bakım, İade (RMA), Personel İzin ve Turizm (Kiralama/Otel/Tur) modüllerindeki tarihler yönetici ayarından modül bazlı açılıp kapatılarak `sourceType = "auto_<modül>"` ile idempotent yansıtılır. Kaynak rozetiyle görünür, elle silinemez, kaynak kapandığında otomatik kalkar.
- **Takvimden Kaynağa (Geri Yazma):** Varsayılan olarak **salt okunurdur**. Yalnızca yönetici tarafından açıkça etkinleştirilen beyaz listedeki güvenli türlerde (`todo` bitiş tarihi ve `order` teslimat tarihi) sürükleme sonrası onay penceresi ve ilgili modül yetkisiyle hedef kayıt güncellenir; yetki yoksa veya hata olursa etkinlik eski konumuna döner.
- **Kayıt Panelleri:** Müşteri, Teklif/Hesaplama, Sipariş, Finans, Görev, Sevkiyat, Satın Alma ve Filo sayfalarında `RecordEventsPanel` üzerinden o kayda bağlı takvim etkinlikleri listelenir ve yeni etkinlik açılır.

---

## 6. ICS Uyumu, Harici Sağlayıcı Adaptörleri ve Webhooklar
- **ICS Tek Yönlü Uyum vs. Harici Senkron:** `.ics` dışa aktarma, `.ics` içe aktarma sihirbazı (UID ile çift kayıt önleme) ve iptal edilebilir kişisel abonelik bağlantısı (`/api/calendar/feed/[token]`) Google Calendar, Outlook ve Apple Takvim ile **tek yönlü** uyumu bugün doğrudan sağlar. Google/Outlook/CalDAV çift yönlü senkronu, Zoom/Teams/Meet otomatik toplantı linki ve SMS hatırlatıcıları için sağlayıcı adaptör arayüzleri hazırdır; ilgili ortam anahtarları tanımlanmadıkça bağlan düğmeleri (demo dahil) gizlenir. Video bağlantısı alanı her zaman serbest metin URL olarak çalışır.
- **Olay Yayıncısı & Webhooklar:** Etkinlik oluşturma, güncelleme, iptal, yanıt ve hatırlatıcı olayları sistem olay yayıncısına (`ActivityEvent`) yazılır ve yalnızca yönetici yetkisiyle tanımlanan **HMAC-SHA256** imzalı dış webhook aboneliklerine teslimat günlüğü ve yeniden deneme desteğiyle iletilir.

---

## 7. Çevrimdışı Kullanım, Analitik ve Zamanlanmış İşler
- **Çevrimdışı & Mobil:** Seçili aralık etkinlikleri tarayıcı önbelleğinde tutulur; bağlantı yokken oluşturulan taslak/düzenlemeler `clientSyncId` ile kuyruğa alınır ve bağlantı dönünce eşitlenir (sürüm çakışmasında kullanıcı seçimi, kaynak çakışmasında sunucu kararı geçerlidir). Mobilde varsayılan Gün/Gündem görünümü, kaydırarak gün değiştirme ve saha kullanıcıları için harita bağlantılı *"Bugünkü Programım"* kartı sunulur.
- **Analiz & Raporlar:** `Analiz` sekmesi kişi/ekip toplantı yükü, kategori ve modül dağılımı, mesai dışı etkinlikler, kaynak doluluğu, yanıt/iptal/erteleme oranları ve yoğun gün/saat ısı grafiğini gerçek verilerden hesaplayarak Excel (`.xlsx`) ve PDF (`.pdf`) olarak dışa aktarır.
- **Vercel & Cron Yapılandırması:** `vercel.json` içinde günlük `/api/cron/takvim` (`0 6 * * *`) işi tanımlıdır; ayrıca dahili `cronService` her 5 dakikada bir idempotent hatırlatıcıları (`CalendarReminderLog.idempotencyKey`), günlük *"yarın programın"* özetini, otomatik modül senkronunu ve eski teslimat/hatırlatıcı kayıt temizliğini yürütür. Demo veritabanı (`storage/ajans-kutuphanesi/.local-db.json`) `next.config.js` `outputFileTracingIncludes` içinde, yüklenen dosyalar `public/uploads` altında pakete dahildir.

### Ortam Değişkenleri (Yalnızca İsim ve Görev)
| Değişken Adı | Görevi | Zorunluluk |
|---|---|---|
| `CRON_SECRET` | `/api/cron/takvim` Bearer yetkilendirme doğrulaması | Üretimde önerilir |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web Push hatırlatıcı bildirimleri | İsteğe bağlı |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` veya `RESEND_API_KEY` | Davet `.ics`, güncelleme/iptal, hatırlatıcı ve günlük özet e-postaları | İsteğe bağlı |
| `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET` | Google Takvim iki yönlü sağlayıcı adaptörü | İsteğe bağlı |
| `MICROSOFT_GRAPH_CLIENT_ID`, `MICROSOFT_GRAPH_CLIENT_SECRET` | Outlook / Microsoft Graph adaptörü | İsteğe bağlı |
| `CALDAV_SERVER_URL` | CalDAV sağlayıcı adaptörü | İsteğe bağlı |
| `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` (veya `TEAMS_*` / `GOOGLE_MEET_*`) | Video konferans sağlayıcı adaptörü | İsteğe bağlı |
| `SMS_PROVIDER_ENDPOINT`, `SMS_PROVIDER_API_KEY` | SMS hatırlatıcı sağlayıcı adaptörü | İsteğe bağlı |

## 8. Bilinen Sınırlamalar
- E-posta/SMTP, SMS ve harici takvim/video sağlayıcı anahtarları ortamda tanımlı değilse bu kanallar yalnızca durum ekranında *"Yapılandırılmadı"* olarak görünür; yerel/demo ortamda uygulama içi bildirim ve ICS bağlantıları aktiftir.
- Ayrı bir Prisma personel izin tablosu bulunmadığından izin günü işaretleri `mockDatabase.getHRRequests()` kaynağından sınırlı entegrasyonla okunur.
- Vercel Hobby planında `vercel.json` cron işleri en sık günlük tetiklenebilir; dakika hassasiyetinde hatırlatıcılar için dahili sunucu cron servisi veya harici zamanlayıcı ile `/api/cron/takvim` çağrısı önerilir.
