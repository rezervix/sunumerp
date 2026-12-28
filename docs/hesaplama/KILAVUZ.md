# Sunum ERP — Hesaplama ve Teklif Motoru Kullanım Kılavuzu

## 1. Modül Özeti
Hesaplama ve Teklif Motoru, `/dashboard/hesaplama-araci` ekranı üzerinde çalışan, sektörden bağımsız bir maliyet, fiyatlandırma ve teklif yönetim modülüdür. Eski `v1` kayıtları (`Kayıtlar & v1` sekmesi) korunur ve mevcut ERP kataloglarıyla (Ürünler, Stok Kalemleri, Üretim BOM Reçeteleri, Müşteriler, Fırsatlar, Siparişler ve E-Belge/Finans) doğrudan bütünleşik çalışır.

### Desteklenen 7 Fiyat Modeli (+ Karma)
1. **Sabit Birim Fiyat:** Miktar × birim fiyat.
2. **Adet / Kademeli:** Tüm miktara kademe fiyatı (`volume`) veya dilimli (`graduated`) fiyat/indirim kademeleri.
3. **Zaman Bazlı:** Saatlik, günlük ve adam-gün tarifeleri; ekip sayısı, minimum süre, fazla mesai, hafta sonu ve ayarlanabilir süre aşımı kuralı.
4. **Alan / Hacim / Ağırlık:** En/boy/yükseklik girişi, ölçü birimi dönüşümü, fire/artık katsayısı ve minimum miktar tabanı.
5. **Paket / Bundle:** Sabit paket fiyatı veya kalem toplamından indirim, seçmeli kalemler ve kuruş-kesin indirim dağıtımı.
6. **Abonelik / Tekrarlayan:** Aylık/yıllık/özel periyot, kurulum bedeli, ek kullanıcı, MRR, ARR ve varsayımları ekranda açıkça gösterilen LTV hesabı.
7. **Maliyet + Katsayı:** Güncel stok veya üretim BOM maliyetini sunucudan çekerek tanımlı katsayıyla fiyatlama.

Tüm tutarlar kuruş (tamsayı en küçük birim) aritmetiğiyle hesaplanır; istemci önizlemesi ve sunucu kaydı aynı saf hesap motorunu kullanır, ancak sunucu hesabı tek gerçek kaynaktır.

---

## 2. Şablonlar, Soru Formları, Değişkenler ve Formüller
- **Şablon Kütüphanesi:** Kategorize sektör şablonlarını tek tıkla hesaplayıcıya uygulayabilir, kopyalayabilir veya mevcut hesabınızı kendi şablonunuz olarak kaydedebilirsiniz. Yöneticiler şablonları ortak kütüphanede yayınlayabilir.
- **Dikey Soru Formu (Anket):** Şablona bağlı adım adım keşif soruları (sayı, seçim, çoklu seçim, evet/hayır, ölçü) koşullu gösterim kurallarıyla çalışır; yanıtlar değişkenlere eşlenerek hesap kalemlerini otomatik üretir. Yöneticiler *Soru Formu Tasarımcısı* üzerinden yeni sorular ekleyebilir.
- **Değişkenler:** Genel, şablon veya hesap kapsamında geçerlilik tarihli sabit veya formüllü değişkenler tanımlanabilir. *Nerede Kullanılıyor?* görünümü, bir değişkenin hangi şablon, maliyet kalemi, soru veya satırda referans verildiğini listeler.
- **Güvenli Formül Motoru:** Dinamik kod çalıştırma (`eval` / `new Function`) kullanılmaz. Yalnızca beyaz listeli fonksiyonlar (`EĞER`, `MIN`, `MAX`, `YUVARLA`, `TAVAN`, `TABAN`, `MUTLAK`, `TOPLA`, `ORTALAMA`, `VE`, `VEYA`, `DEĞİL`) desteklenir; uzunluk, derinlik, işlem adedi, sıfıra bölme ve döngüsel değişken denetimleri hem editörde hem sunucuda uygulanır.
- **Fiyat Kuralları:** Müşteri segmenti, kampanya kodu, ilk sipariş ve miktar/tutar eşiklerine göre öncelikli ve çakışma çözümlü (`stack`, `best_for_customer`, `highest_priority`, `exclusive`) indirim, ek ücret veya ücretsiz kargo uygulanır.

---

## 3. Sürümleme, Senaryolar, İç Onay, Müşteri Onayı ve Dönüşüm
- **Değiştirilemez Sürümleme ve Fark Ekranı:** Her kayıt/revizyon yeni sürüm (`v1`, `v2`, `v3`…) üretir; önceki sürümler salt okunur kilitlenir ve *En Son Onaylı Sürüm* açıkça işaretlenir. İki sürüm arasındaki eklenen, çıkarılan ve değişen kalemler ile tutar/marj farkları *Fark Ekranı*nda incelenebilir.
- **Alternatif Senaryolar (A/B/C):** Tek bir teklif altında Standart / Gold / Platinum gibi seçenekler yan yana karşılaştırılır (maliyet/marj sütunları yalnızca yetkili rollere görünür) ve müşteriye seçenekli teklif olarak sunulabilir.
- **İç Onay Akışı:** Ayarlar sekmesinde tanımlanan alt marj eşiği veya üst iskonto eşiği aşıldığında teklif `Onay Bekliyor` durumuna düşer, tanımlı onaycı rollere bildirim gider ve onaylanmadan müşteriye gönderilemez.
- **PDF ve Müşteri Onayı Kaydı:** `Teklif_<No>_v<Sürüm>.pdf` çıktısında ve herkese açık süreli müşteri onay sayfasında (`/teklif-onay/[token]`) maliyet, kâr, marj ve şirket içi notlar asla yer almaz. Müşteri senaryo seçip *Kabul / Revize İste / Reddet* kararını ve isteğe bağlı çizimli onay imzasını bırakabilir. Bu kayıt ticari bir **müşteri onayı kaydıdır**; 5070 sayılı kanun kapsamındaki nitelikli elektronik imza yerine geçmez.
- **Satış Akışına Dönüşüm ve CRM:** Yalnızca onaylı sürümler tek tıkla (çift dönüşüm korumalı) Satış Siparişi, Fatura/E-Belge Taslağı, Proje, Abonelik Fatura Planı veya (onaylı üretim BOM/Rota varsa) Üretim İş Emrine dönüştürülebilir. Müşteri ve Fırsat ekranlarından doğrudan teklif açılabilir; teklif tutarı ve durumu ilgili CRM fırsatına geri yazılır.
- **Mobil Hızlı Teklif ve Çevrimdışı Eşitleme:** *Hızlı Teklif & Çevrimdışı* sekmesi sahada 3 adımda teklif oluşturmayı sağlar. İnternet kesildiğinde taslaklar benzersiz istemci kimliğiyle (`clientSyncId`) yerel depolamada saklanır, bağlantı geldiğinde sunucu yeniden hesaplayarak eşitler ve sürüm çakışması varsa kullanıcıya çözüm seçeneği sunar.

---

## 4. Vergi/Şartlar, Sınırlamalar ve Vercel Dağıtım Notları
- **Vergi ve Hukuki Not:** KDV ve tevkifat oranları koda gömülü değildir; örnek oranları **mali müşavirinizle doğrulayın**. Şart ve koşul şablonlarını kullanım öncesinde **hukuk danışmanınızla gözden geçirin**.
- **Harici Servis Adaptörleri:** Döviz kuru varsayılan olarak tarihli yerel kur tablosuyla (`manual_table`) çalışır; harici API anahtarı olmadan tüm özellikler aktiftir. E-posta sunucusu tanımlı değilse gönderim kayıtları demo günlüğüne yazılır.
- **Zamanlanmış İşler (Vercel Cron):** `vercel.json` içinde günlük `0 7 * * *` zamanlamasıyla `/api/cron/hesaplama-teklif` tanımlıdır (süre dolumu işaretleme, geçerlilik ön uyarısı ve müşteri takip hatırlatıcısı, idempotent).
- **Ortam Değişkenleri (Ad ve Görevler):**
  - `DATABASE_URL`: PostgreSQL veritabanı bağlantı adresi (demo/yerel ortamda boşsa JSON DB fallback kullanılır).
  - `JWT_SECRET`: Sunucu oturum belirteci imzalama gizli anahtarı.
  - `CRON_SECRET`: `/api/cron/hesaplama-teklif` Vercel Cron çağrılarını doğrulayan gizli belirteç.
  - `ENABLE_DEMO_MODE` / `DISABLE_DEMO_MODE`: Demo ortamı güvenlik kilidi (demo seed yalnızca demo ortamında çalışır).
  - `SUNUM_DISABLE_CRON`: CLI/seed betiklerinde arka plan cron başlatmasını devre dışı bırakmak için (`1`).
  - `SMTP_HOST` veya `RESEND_API_KEY` *(opsiyonel)*: Gerçek e-posta gönderim sağlayıcısı bağlanacaksa kullanılır; tanımsızsa yerel demo gönderim günlüğü kullanılır.
