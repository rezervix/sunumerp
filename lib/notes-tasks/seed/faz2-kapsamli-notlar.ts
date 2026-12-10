/**
 * Notlar — Faz 2 Kapsamlı Demo Seed Modülü (54 Zengin Not + Sürüm Geçmişi + Paylaşımlar + Ekler)
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; mevcut hiçbir kayda (eski notlar ve Faz 1 dahil) dokunmaz.
 * - Tüm ID'ler `ntf2-*` öneki taşır ve tek komutla geri alınabilir.
 * - Mevcut demo müşteri, araç, rezervasyon, sefer, finans, tedarikçi, satın alma, RMA ve
 *   kullanıcı kayıtlarına bağlanır; kopya üretmez. Tarihler Aralık 2026 dönemine göredir.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"

function pushIfMissing(db: Record<string, any[]>, col: string, rec: any): number {
  if (!Array.isArray(db[col])) db[col] = []
  if (db[col].some((r) => String(r?.id) === String(rec.id))) return 0
  db[col].push(rec)
  return 1
}

function pickFrom(db: Record<string, any[]>, col: string, index: number): any | null {
  const list = Array.isArray(db[col]) ? db[col] : []
  if (list.length === 0) return null
  return list[index % list.length]
}

interface NoteBlueprint {
  idx: number
  title: string
  summaryLine: string
  bodyHtml: string
  folderId: string | null
  templateId: string | null
  recordCol:
    | "customer"
    | "lojistikVehicle"
    | "turizmRentReservation"
    | "turizmHotelReservation"
    | "turizmTourBooking"
    | "lojistikShipmentTrip"
    | "finance"
    | "supplier"
    | "lojistikPurchaseOrder"
    | "returnRmaRecord"
    | "order"
    | null
  recordType:
    | "customer"
    | "vehicle"
    | "rent_reservation"
    | "hotel_reservation"
    | "tour_booking"
    | "shipment"
    | "finance"
    | "supplier"
    | "purchase_order"
    | "rma"
    | "order"
    | null
  recordIndex: number
  visibility: "private" | "shared" | "role" | "department" | "branch" | "workspace"
  visibilityRole?: string | null
  visibilityDept?: string | null
  isConfidential?: boolean
  isPinned?: boolean
  isArchived?: boolean
  isDeleted?: boolean
  deletedDaysAgo?: number
  versionCount: number
  tagIds: string[]
  attachment?: { fileName: string; mimeType: string; fileSize: number }
  mentionHandles?: string[]
  dayOfMonth: number // 1..8 Aralık 2026 (veya negatif ise Kasım sonu)
  authorSlot: number
  sharePreset?: "confidential_fin" | "role_mgr" | "dept_ops" | "dept_sales" | "user_pair"
}

const BLUEPRINTS: readonly NoteBlueprint[] = [
  // ── A. Müşteri Görüşmeleri & Hesap Notları (10 adet) ──────────────────────
  {
    idx: 1,
    title: "Ziraat Bankası — 2027 Dijital Kampanya Kapsam ve Teslim Takvimi",
    summaryLine: "Q1 dijital banner setleri, onay süreci ve haftalık durum toplantısı kararları.",
    bodyHtml:
      "<h2>Görüşme Özeti</h2><p><strong>Müşteri:</strong> Kurumsal İletişim Ekibi — @melis.sen ve @burak.celik katılımıyla kapsam netleştirildi.</p><table><thead><tr><th>Teslimat</th><th>Sorumlu</th><th>Hedef Tarih</th></tr></thead><tbody><tr><td>Ana Kampanya Konsepti</td><td>Kreatif Ekip</td><td>14.12.2026</td></tr><tr><td>Mobil Arayüz Banner Seti</td><td>Tasarım</td><td>18.12.2026</td></tr></tbody></table><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Marka kılavuzu revizyonu alındı</li><li data-checked=\"false\"><input type=\"checkbox\" /> Müşteri hukuk onayı bekleniyor</li></ul>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-03",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 0,
    visibility: "workspace",
    isPinned: true,
    versionCount: 5,
    tagIds: ["ntf1-tag-02", "ntf1-tag-05", "ntf1-tag-06"],
    attachment: { fileName: "ziraat-2027-kampanya-brifingi-v5.pdf", mimeType: "application/pdf", fileSize: 612400 },
    mentionHandles: ["melis.sen", "burak.celik"],
    dayOfMonth: 8,
    authorSlot: 1,
  },
  {
    idx: 2,
    title: "Çiçek Sepeti — Yılbaşı Yoğun Dönem Operasyon Hazırlık Notu",
    summaryLine: "Aralık son haftası sipariş artışına karşı vardiya ve paketleme planı.",
    bodyHtml:
      "<h2>Yılbaşı Dönemi Hazırlıkları</h2><p>20–31 Aralık tarihleri arasında beklenen yoğunluk için ek paketleme masaları ve kurye rota planı konuşuldu. @emre.yildirim entegrasyon webhook kuyruk izlemesini kontrol edecek.</p><blockquote>Öncelikli kural: Aynı gün teslim siparişlerde saat 14:00 kesim saati korunacaktır.</blockquote>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-03",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 1,
    visibility: "workspace",
    isPinned: true,
    versionCount: 4,
    tagIds: ["ntf1-tag-01", "ntf1-tag-02", "ntf1-tag-03"],
    attachment: { fileName: "ciceksepeti-aralik-vardiya-plani.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 148200 },
    mentionHandles: ["emre.yildirim"],
    dayOfMonth: 7,
    authorSlot: 1,
  },
  {
    idx: 3,
    title: "Vodafone Türkiye — Kurumsal İçerik ve SEO Aylık Değerlendirme",
    summaryLine: "Kasım ayı yayın performansı ve Aralık içerik takvimi revizyonları.",
    bodyHtml:
      "<h2>Aylık Görüşme Notu</h2><p>Teknik blog dizisinin yeni başlıkları onaylandı. @cem.aslan tarafından hazırlanacak 4 teknik makale 16 Aralık'a kadar ön onaya sunulacak.</p><ul><li>Kurumsal bulut geçiş rehberi</li><li>Saha operasyonlarında mobil veri güvenliği</li></ul>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-03",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 2,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-02", "ntf1-tag-06"],
    mentionHandles: ["cem.aslan"],
    dayOfMonth: 6,
    authorSlot: 2,
  },
  {
    idx: 4,
    title: "Garanti BBVA — Arayüz Revizyon Geri Bildirimi ve Şikayet Takibi",
    summaryLine: "Sunum dosyasında tespit edilen tipografi uyuşmazlığının giderilmesi.",
    bodyHtml:
      "<h2>Müşteri Geri Bildirimi</h2><p>Müşteri tasarım ekibi mobil kart başlıklarında hizalama revizyonu talep etti. Düzeltilmiş prototip aynı gün içinde paylaşıldı.</p><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Revizyon listesi çıkarıldı</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Güncel Figma bağlantısı iletildi</li></ul>",
    folderId: "ntf1-fld-08",
    templateId: "ntf1-tpl-04",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 3,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-02", "ntf1-tag-07"],
    attachment: { fileName: "garanti-ui-revizyon-notlari.pdf", mimeType: "application/pdf", fileSize: 325100 },
    dayOfMonth: 5,
    authorSlot: 3,
  },
  {
    idx: 5,
    title: "Kurumsal Müşteri Sözleşme Yenileme Ön Görüşmesi (Aralık)",
    summaryLine: "2027 hizmet seviyesi ve destek saatleri uzlaşma maddeleri.",
    bodyHtml:
      "<h2>Sözleşme Yenileme Özeti</h2><p>Hafta içi destek penceresi 08:30–19:00 olarak teyit edildi. Hukuk ve finans ekibi nihai metni inceleyecek.</p>",
    folderId: "ntf1-fld-02",
    templateId: "ntf1-tpl-03",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 4,
    visibility: "department",
    visibilityDept: "Satış & İş Geliştirme",
    versionCount: 2,
    tagIds: ["ntf1-tag-02", "ntf1-tag-05"],
    sharePreset: "dept_sales",
    dayOfMonth: 4,
    authorSlot: 1,
  },
  {
    idx: 6,
    title: "Sipariş ORD-2026-0101 — Müşteri Revizyon ve Teslim Mutabakatı",
    summaryLine: "Baskı öncesi son renk kontrolü ve şube teslimat onayı.",
    bodyHtml:
      "<h2>Sipariş Takip Notu</h2><p>Baskı provası müşteri yetkilisi tarafından onaylandı. Teslimat Merkez Şube üzerinden yapılacaktır.</p>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-03",
    recordCol: "order",
    recordType: "order",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-02", "ntf1-tag-03"],
    dayOfMonth: 6,
    authorSlot: 2,
  },
  {
    idx: 7,
    title: "Sipariş ORD-2026-0102 — Banner Paket Teslim Kontrol Listesi",
    summaryLine: "HTML5 ve statik görsel boyutlarının eksiksiz doğrulaması.",
    bodyHtml:
      "<h2>Teslim Kontrolü</h2><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Masaüstü 970x250 ve 300x250 hazır</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Mobil 320x100 sıkıştırıldı</li><li data-checked=\"false\"><input type=\"checkbox\" /> Müşteri medya ajansı yükleme teyidi</li></ul>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-02",
    recordCol: "order",
    recordType: "order",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-02"],
    dayOfMonth: 5,
    authorSlot: 3,
  },
  {
    idx: 8,
    title: "Müşteri Şikayet Kapanış Raporu — Geciken Teslimat Telafisi",
    summaryLine: "Kargo aktarım gecikmesi sonrası müşteri bilgilendirmesi ve süreç iyileştirmesi.",
    bodyHtml:
      "<h2>Şikayet Çözüm Özeti</h2><p>Müşteriyle telefon görüşmesi yapıldı, alternatif ekspres gönderim aynı gün ulaştırıldı ve süreç kapatıldı.</p>",
    folderId: "ntf1-fld-08",
    templateId: "ntf1-tpl-04",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 5,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-07", "ntf1-tag-02"],
    dayOfMonth: 3,
    authorSlot: 1,
  },
  {
    idx: 9,
    title: "Kurumsal Müşteri Yıl Sonu Memnuniyet Anketi Hazırlık Notları",
    summaryLine: "Soru seti taslağı ve dağıtım takvimi.",
    bodyHtml:
      "<h2>Anket Hazırlığı</h2><p>Kısa 6 soruluk geri bildirim formu 15 Aralık'ta aktif hesap yetkililerine gönderilecek.</p>",
    folderId: "ntf1-fld-02",
    templateId: "ntf1-tpl-05",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 6,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-02", "ntf1-tag-06"],
    dayOfMonth: 2,
    authorSlot: 4,
  },
  {
    idx: 10,
    title: "Müşteri Portalı Eğitim Talebi ve Demo Senaryo Notu",
    summaryLine: "Yeni şube yetkilileri için 45 dakikalık canlı ekran kullanım rehberi.",
    bodyHtml:
      "<h2>Eğitim Akışı</h2><ol><li>Sipariş ve belge takibi</li><li>Destek talebi açma ve not paylaşımı</li><li>Rapor dışa aktarım adımları</li></ol>",
    folderId: "ntf1-fld-02",
    templateId: "ntf1-tpl-01",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 7,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-02"],
    dayOfMonth: 1,
    authorSlot: 1,
  },

  // ── B. Filo & Araç Teslim / Bakım Notları (9 adet) ────────────────────────
  {
    idx: 11,
    title: "34 SNR 808 — Periyodik Bakım ve Soğutucu Ünite Servis Kaydı",
    summaryLine: "60.000 km bakım faturası, sensör kalibrasyonu ve lastik durumu.",
    bodyHtml:
      "<h2>Araç Servis Raporu</h2><p>Frigo ünite +4°C testinde kararlı çalıştı. Ön sol lastik diş derinliği 3.2 mm ölçüldü, değişim planlandı. @emre.yildirim telematik sensör akışını doğruladı.</p><table><thead><tr><th>Kontrol Kalemi</th><th>Sonuç</th></tr></thead><tbody><tr><td>Motor Yağı & Filtre</td><td>Değiştirildi</td></tr><tr><td>Fren Balataları</td><td>%75 İyi</td></tr><tr><td>Soğutucu Kompresör</td><td>Kalibre Edildi</td></tr></tbody></table>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-06",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 4,
    tagIds: ["ntf1-tag-04", "ntf1-tag-03"],
    attachment: { fileName: "34SNR808-servis-kalibrasyon-raporu.pdf", mimeType: "application/pdf", fileSize: 512000 },
    mentionHandles: ["emre.yildirim"],
    dayOfMonth: 7,
    authorSlot: 0,
  },
  {
    idx: 12,
    title: "34 LJS 402 — İstanbul → Bursa Sefer Öncesi Teslim Formu",
    summaryLine: "Kilometre 112.450, yakıt %90, rampa kapağı ve evrak çantası eksiksiz.",
    bodyHtml:
      "<h2>Teslim Kontrolü</h2><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Ruhsat ve zorunlu sigorta poliçesi araçta</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Yangın tüpü ve ilk yardım çantası güncel</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Kasa kilit mührü takıldı</li></ul>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-06",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-04"],
    dayOfMonth: 6,
    authorSlot: 0,
  },
  {
    idx: 13,
    title: "34 SNR 720 — Gösterge Uyarı Lambası Arıza Bildirimi",
    summaryLine: "Egzoz partikül filtresi uyarısı nedeniyle yetkili servise yönlendirildi.",
    bodyHtml:
      "<h2>Arıza Gözlemi</h2><p>Sürücü sabah çıkışında DPF uyarı lambası bildirdi. Araç yedek araçla değiştirilerek servis randevusuna alındı.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-04",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 2,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-04", "ntf1-tag-07", "ntf1-tag-01"],
    attachment: { fileName: "34SNR720-ariza-tespit-karti.pdf", mimeType: "application/pdf", fileSize: 215400 },
    dayOfMonth: 8,
    authorSlot: 2,
  },
  {
    idx: 14,
    title: "34 SNR 412 — Kış Lastiği Montaj ve Balans Teslim Notu",
    summaryLine: "4 adet kış lastiği takıldı, yaz lastikleri Merkez depoya etiketlendi.",
    bodyHtml:
      "<h2>Lastik Değişim Özeti</h2><p>Tüm tekerleklerde balans ayarı tamamlandı. Yaz seti raf B-14 konumuna alındı.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-06",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 3,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-04"],
    dayOfMonth: 5,
    authorSlot: 0,
  },
  {
    idx: 15,
    title: "Filo Araç Muayene ve Trafik Sigortası Aralık Takip Listesi",
    summaryLine: "Aralık ayı içinde muayene ve sigorta yenilemesi gelen 4 aracın durumu.",
    bodyHtml:
      "<h2>Aralık Takip Özeti</h2><p>Randevu tarihleri filo sorumlusuna atandı; evrak eksikliği bulunan araç yoktur.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-05",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 4,
    visibility: "workspace",
    isPinned: true,
    versionCount: 3,
    tagIds: ["ntf1-tag-04", "ntf1-tag-03"],
    attachment: { fileName: "aralik-2026-filo-muayene-takvimi.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 94300 },
    dayOfMonth: 4,
    authorSlot: 0,
  },
  {
    idx: 16,
    title: "Kiralama Filosu — Havalimanı Teslim Araç Temizlik ve Ekspertiz Notu",
    summaryLine: "İç-dış yıkama, ozon dezenfeksiyon ve çizik haritası güncellemesi.",
    bodyHtml:
      "<h2>Ekspertiz Özeti</h2><p>Sağ arka tamponda 3 cm yüzeysel çizik teslim formuna işlendi ve fotoğraf eklendi.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-06",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 5,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-04", "ntf1-tag-10"],
    dayOfMonth: 3,
    authorSlot: 1,
  },
  {
    idx: 17,
    title: "Telematik Yakıt Tüketim Sapma İnceleme Notu",
    summaryLine: "Rölanti süresi yüksek tespit edilen güzergâh için sürücü bilgilendirmesi.",
    bodyHtml:
      "<h2>İnceleme Özeti</h2><p>Şehir içi dur-kalk yoğunluğu sebebiyle oluşan fark sürücü ile gözden geçirildi.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-05",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 6,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-04"],
    dayOfMonth: 2,
    authorSlot: 2,
  },
  {
    idx: 18,
    title: "Araç İade Sonrası HGS / OGS Geçiş Kontrol Notu",
    summaryLine: "Haftalık köprü ve otoyol geçiş kayıtlarının sözleşmelerle eşleştirilmesi.",
    bodyHtml:
      "<h2>Geçiş Mutabakatı</h2><p>Son 7 güne ait geçiş dökümleri kiralama dosyalarına işlendi.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-02",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 7,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-04", "ntf1-tag-08"],
    dayOfMonth: 1,
    authorSlot: 5,
  },
  {
    idx: 19,
    title: "Sürücü Vardiya ve Araç Anahtar Teslim Tutanağı",
    summaryLine: "Gece vardiyasından sabah ekibine devredilen araç anahtar listesi.",
    bodyHtml:
      "<h2>Anahtar Teslim Listesi</h2><p>Toplam 6 araç anahtarı ve yakıt kartı eksiksiz devredildi.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-02",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 8,
    visibility: "department",
    visibilityDept: "Yazılım & Ar-Ge",
    versionCount: 1,
    tagIds: ["ntf1-tag-04", "ntf1-tag-03"],
    sharePreset: "dept_ops",
    dayOfMonth: 6,
    authorSlot: 2,
  },

  // ── C. Rezervasyon (Kiralama / Otel / Tur) ve Sevkiyat/Sefer Notları (10 adet)
  {
    idx: 20,
    title: "RNT-2026-0501 — Havalimanı Teslimat ve Ek Sürücü Evrak Notu",
    summaryLine: "Ek sürücü ehliyet kontrolü ve çocuk koltuğu kurulum onayı.",
    bodyHtml:
      "<h2>Kiralama Teslim Brifingi</h2><p>Misafir uçuş inişi 11:20 olarak doğrulandı. Bebek koltuğu ve tam kasko ek paketi sözleşmeye işlendi.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-10", "ntf1-tag-05"],
    attachment: { fileName: "RNT-2026-0501-teslim-formu.pdf", mimeType: "application/pdf", fileSize: 284900 },
    dayOfMonth: 8,
    authorSlot: 1,
  },
  {
    idx: 21,
    title: "RNT-2026-0602 — Uzatma Talebi ve Depozito Güncelleme Notu",
    summaryLine: "Müşteri kiralama süresini 2 gün uzatma talebinde bulundu; araç müsaitliği onaylandı.",
    bodyHtml:
      "<h2>Süre Uzatma Kaydı</h2><p>Sonraki rezervasyonla çakışma olmadığı doğrulandı. @kemal.ozturk ek gün tahsilat kaydını güncelleyecek.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-10", "ntf1-tag-08"],
    mentionHandles: ["kemal.ozturk"],
    dayOfMonth: 7,
    authorSlot: 1,
  },
  {
    idx: 22,
    title: "RNT-2026-0703 — İade Anı Hasarsızlık ve Depozito İade Onayı",
    summaryLine: "Araç temiz ve hasarsız teslim alındı, provizyon çözümü başlatıldı.",
    bodyHtml:
      "<h2>İade Kontrolü</h2><p>Yakıt seviyesi alış anındaki gibi tam depo doğrulandı; depozito iadesi onaylandı.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-06",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 2,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-10"],
    dayOfMonth: 5,
    authorSlot: 1,
  },
  {
    idx: 23,
    title: "OTL-2026-1001 — VIP Misafir Erken Giriş ve Oda Hazırlık Notu",
    summaryLine: "Saat 11:00 erken giriş, alerjensiz yastık ve karşılama ikramı planlandı.",
    bodyHtml:
      "<h2>Otel Ön Büro Brifingi</h2><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Kat hizmetleri öncelikli temizlik atandı</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Karşılama kartı ve meyve sepeti hazırlandı</li><li data-checked=\"false\"><input type=\"checkbox\" /> Transfer aracı plaka teyidi</li></ul>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 0,
    visibility: "workspace",
    isPinned: false,
    versionCount: 4,
    tagIds: ["ntf1-tag-10", "ntf1-tag-01"],
    attachment: { fileName: "OTL-2026-1001-vip-hazirlik.pdf", mimeType: "application/pdf", fileSize: 175600 },
    dayOfMonth: 8,
    authorSlot: 4,
  },
  {
    idx: 24,
    title: "OTL-2026-1002 — Kurumsal Grup Blokaj ve Toplantı Salonu Düzeni",
    summaryLine: "12 oda yan yana blokaj + U düzeni projeksiyon kurulumu.",
    bodyHtml:
      "<h2>Grup Koordinasyonu</h2><p>Check-in listesi tek seferde hazırlanacak, öğle arası kahve ikramı saat 10:30 ve 15:00'te servis edilecek.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-10", "ntf1-tag-06"],
    dayOfMonth: 6,
    authorSlot: 1,
  },
  {
    idx: 25,
    title: "OTL-2026-1003 — Folyo İnceleme ve Geç Çıkış Onayı",
    summaryLine: "Saat 15:00 geç çıkış talebi oda doluluğuna göre onaylandı.",
    bodyHtml:
      "<h2>Folyo ve Çıkış Notu</h2><p>Mini bar ve restoran harcamaları misafir tarafından kontrol edilerek onaylandı.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 2,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-10", "ntf1-tag-08"],
    dayOfMonth: 4,
    authorSlot: 5,
  },
  {
    idx: 26,
    title: "TRZ-2026-4001 — Kapadokya Kış Turu Rehber ve Alış Noktası Brifingi",
    summaryLine: "06:30 hareket, 3 alış durağı, rehber iletişim ve yolcu diyet notları.",
    bodyHtml:
      "<h2>Tur Operasyon Brifingi</h2><p>Toplam 24 yolcu için koltuk yerleşimi kesinleşti. 2 yolcu vejetaryen menü talep etti; restoran bilgilendirildi.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-10", "ntf1-tag-03"],
    attachment: { fileName: "TRZ-2026-4001-yolcu-manifestosu.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 82400 },
    dayOfMonth: 7,
    authorSlot: 1,
  },
  {
    idx: 27,
    title: "TRZ-2026-4002 — Acente Kontenjan Güncelleme ve Müze Bilet Planı",
    summaryLine: "Partner acenteden gelen 4 ek yolcu kaydı ve müze giriş koordinasyonu.",
    bodyHtml:
      "<h2>Acente Güncellemesi</h2><p>Otobüs kapasitesi dahilinde 4 ek koltuk onaylandı, rehbere güncel liste iletildi.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-08",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-10"],
    dayOfMonth: 5,
    authorSlot: 1,
  },
  {
    idx: 28,
    title: "SFR-2026-601 — Marmara Soğuk Zincir Sevkiyat Rota ve Durak Notu",
    summaryLine: "4 teslimat durağı, sıcaklık log kontrolü ve teslimat kanıtı talimatı.",
    bodyHtml:
      "<h2>Sefer Talimatı</h2><p>Her durakta teslimat fotoğrafı ve alıcı imzası mobil ekrandan yüklenecektir. Hava koşulları sebebiyle 30 dk güvenlik payı eklendi.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-02",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-03", "ntf1-tag-04"],
    attachment: { fileName: "SFR-2026-601-durak-plani.pdf", mimeType: "application/pdf", fileSize: 241000 },
    dayOfMonth: 8,
    authorSlot: 0,
  },
  {
    idx: 29,
    title: "SFR-2026-602 — Ankara Aktarım Seferi Gecikme ve Bilgi Notu",
    summaryLine: "Bolu Dağı yoğun sis nedeniyle 45 dk gecikme müşterilere bildirildi.",
    bodyHtml:
      "<h2>Sefer Güncellemesi</h2><p>Teslimat saatleri güncellendi, alıcı şube kabul saati 18:30'a kadar uzatıldı.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-04",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-03", "ntf1-tag-01"],
    dayOfMonth: 6,
    authorSlot: 2,
  },

  // ── D. Finans / Fatura / Gizli Yönetim Notları (8 adet) ───────────────────
  {
    idx: 30,
    title: "Aralık 2026 Fatura Tahsilat ve Banka Mutabakat Özeti",
    summaryLine: "İlk hafta kurumsal fatura tahsilatları ve bekleyen havalelerin kontrolü.",
    bodyHtml:
      "<h2>Tahsilat Özeti</h2><p>Hizmet geliri kalemlerinin banka ekstreleriyle eşleştirmesi tamamlandı. @kemal.ozturk açık vade listesini paylaştı.</p>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-05",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 0,
    visibility: "role",
    visibilityRole: "Muhasebe & Finans",
    versionCount: 3,
    tagIds: ["ntf1-tag-08"],
    attachment: { fileName: "aralik-2026-tahsilat-mutabakati.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileSize: 132000 },
    mentionHandles: ["kemal.ozturk"],
    sharePreset: "role_mgr",
    dayOfMonth: 7,
    authorSlot: 5,
  },
  {
    idx: 31,
    title: "Prodüksiyon Geliri — Ekipman Kiralama Fatura Onay Notu (Gizli)",
    summaryLine: "Proje kapanış faturası ve alt yüklenici hakediş kontrolü (gizli yönetim).",
    bodyHtml:
      "<h2>Gizli Mali İnceleme</h2><p>Sözleşme ek protokolü doğrultusunda fatura kesim tarihi 15 Aralık olarak planlandı. Yalnızca yetkili finans ve yönetim paylaşımına açıktır.</p>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-01",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 1,
    visibility: "shared",
    isConfidential: true,
    versionCount: 2,
    tagIds: ["ntf1-tag-08", "ntf1-tag-12"],
    sharePreset: "confidential_fin",
    dayOfMonth: 6,
    authorSlot: 0,
  },
  {
    idx: 32,
    title: "Yazılım Geliştirme Hakediş Faturası — Faz Kapanış Mutabakatı",
    summaryLine: "Müşteri kabul tutanağı sonrası fatura kesim onayı.",
    bodyHtml:
      "<h2>Fatura Onay Notu</h2><p>Teslim tutanağı imzalandı, muhasebe sistemine kayıt girildi.</p>",
    folderId: "ntf1-fld-07",
    templateId: "ntf1-tpl-03",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 2,
    visibility: "department",
    visibilityDept: "Mali İşler & Finans",
    versionCount: 2,
    tagIds: ["ntf1-tag-08", "ntf1-tag-05"],
    dayOfMonth: 5,
    authorSlot: 5,
  },
  {
    idx: 33,
    title: "Şube Kira ve Sabit Gider Aralık Ödeme Takvimi",
    summaryLine: "İstanbul, Ankara, İzmir ve Bursa şube sabit ödemelerinin takvim kontrolü.",
    bodyHtml:
      "<h2>Ödeme Planı</h2><p>Tüm şube kira ve abonelik ödemeleri 10 Aralık öncesi otomatik ödeme talimatına bağlandı.</p>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-05",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 3,
    visibility: "role",
    visibilityRole: "Şube Müdürü",
    versionCount: 1,
    tagIds: ["ntf1-tag-08"],
    sharePreset: "role_mgr",
    dayOfMonth: 4,
    authorSlot: 5,
  },
  {
    idx: 34,
    title: "B2B Partner Komisyon Mahsuplaşma Kontrol Notu (Gizli)",
    summaryLine: "Kasım–Aralık çapraz rezervasyon partner hesaplaşma taslağı.",
    bodyHtml:
      "<h2>Partner Hesaplaşma Notu</h2><p>Ege Rota ve Anadolu Keşif cari ekstreleri karşılaştırıldı; küçük kur farkı düzeltmesi uygulandı.</p>",
    folderId: "ntf1-fld-10",
    templateId: "ntf1-tpl-07",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 4,
    visibility: "shared",
    isConfidential: true,
    versionCount: 2,
    tagIds: ["ntf1-tag-08", "ntf1-tag-10", "ntf1-tag-12"],
    sharePreset: "confidential_fin",
    dayOfMonth: 7,
    authorSlot: 0,
  },
  {
    idx: 35,
    title: "Yıl Sonu Envanter Sayım ve Değerleme Hazırlık Notu",
    summaryLine: "28 Aralık depo sayımı öncesi sayım ekipleri ve kapanış kuralları.",
    bodyHtml:
      "<h2>Sayım Hazırlığı</h2><p>Sayım günü saat 15:00 sonrası stok hareketleri durdurulacak ve çift kontrol yapılacaktır.</p>",
    folderId: "ntf1-fld-05",
    templateId: "ntf1-tpl-02",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 5,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-08", "ntf1-tag-03"],
    dayOfMonth: 3,
    authorSlot: 5,
  },
  {
    idx: 36,
    title: "Personel Prim ve Yan Hak Taslak Çalışması (Özel)",
    summaryLine: "2027 İK bütçesi için kişisel taslak notlar.",
    bodyHtml:
      "<h2>Kişisel Taslak</h2><p>Departman yöneticilerinden toplanacak değerlendirme kriterlerinin ön taslağı.</p>",
    folderId: "ntf1-fld-06",
    templateId: null,
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "private",
    isConfidential: true,
    versionCount: 2,
    tagIds: ["ntf1-tag-12"],
    sharePreset: "user_pair",
    dayOfMonth: 6,
    authorSlot: 0,
  },
  {
    idx: 37,
    title: "Filo Yakıt Kartı Aylık Limit ve Harcama Denetim Notu",
    summaryLine: "Şube bazlı yakıt kartı limit güncellemeleri ve fatura kontrolü.",
    bodyHtml:
      "<h2>Yakıt Denetim Özeti</h2><p>Kış sezonu uzun yol seferleri için 3 soğutuculu aracın haftalık yakıt limiti güncellendi.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-05",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 6,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-04", "ntf1-tag-08"],
    dayOfMonth: 2,
    authorSlot: 5,
  },

  // ── E. Tedarikçi, Satın Alma & İade (RMA) Notları (7 adet) ───────────────
  {
    idx: 38,
    title: "Royal Flora Holland — Kış Sezonu Tedarik ve Soğuk Taşıma Görüşmesi",
    summaryLine: "Aralık ithalat partilerinin paketleme standardı ve gümrük evrak zamanlaması.",
    bodyHtml:
      "<h2>Tedarikçi Görüşme Notu</h2><p>Hava kargo sıcaklık kayıt cihazlarının her palete yerleştirilmesi teyit edildi. İrsaliye ve bitki sağlık sertifikası 24 saat önceden iletilecek.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-07",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-09", "ntf1-tag-03"],
    attachment: { fileName: "royal-flora-kislik-teslimat-kosullari.pdf", mimeType: "application/pdf", fileSize: 389000 },
    dayOfMonth: 7,
    authorSlot: 0,
  },
  {
    idx: 39,
    title: "Yalova Kooperatifi — Haftalık Kesme Çiçek Kalite Değerlendirmesi",
    summaryLine: "Son 3 teslimatta sap uzunluğu ve tazelik puanları beklenti dahilinde.",
    bodyHtml:
      "<h2>Kalite Gözlemi</h2><p>Kutu içi nem dengesi iyi durumda; yalnızca 1 partide etiket barkodu silik çıktığı için tedarikçi uyarıldı.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-07",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-09"],
    dayOfMonth: 5,
    authorSlot: 1,
  },
  {
    idx: 40,
    title: "Paşabahçe Cam — Kırılabilir Ürün Ambalaj Standardı Notu",
    summaryLine: "Çift oluklu koli ve köşe koruyucu kullanım mutabakatı.",
    bodyHtml:
      "<h2>Ambalaj Mutabakatı</h2><p>Vazo sevkiyatlarında yeni bölmeli separatör tasarımına geçildi; kırık oranı izleniyor.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-07",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 2,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-09", "ntf1-tag-03"],
    dayOfMonth: 3,
    authorSlot: 2,
  },
  {
    idx: 41,
    title: "PO-2026-0911 — Satın Alma Teslimat Kabul ve Fark Tutanağı",
    summaryLine: "Eksik gelen 2 koli için tedarikçi ek sevkiyat taahhüdü alındı.",
    bodyHtml:
      "<h2>Mal Kabul Notu</h2><p>İrsaliyede 40 koli görünürken fiziksel sayımda 38 koli teslim alındı. Eksik 2 koli 11 Aralık sevkiyatına eklendi.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-07",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-09", "ntf1-tag-01"],
    attachment: { fileName: "PO-2026-0911-kabul-fark-tutanagi.pdf", mimeType: "application/pdf", fileSize: 164200 },
    dayOfMonth: 6,
    authorSlot: 0,
  },
  {
    idx: 42,
    title: "PO-2026-0984 — Acil Ambalaj Siparişi Onay ve Termin Takibi",
    summaryLine: "Yılbaşı kraft koli siparişi için üretim hattı önceliği onaylandı.",
    bodyHtml:
      "<h2>Termin Takibi</h2><p>Tedarikçi 12 Aralık sabahı Merkez depoya teslimat sözü verdi.</p>",
    folderId: "ntf1-fld-03",
    templateId: "ntf1-tpl-07",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-09", "ntf1-tag-01"],
    dayOfMonth: 8,
    authorSlot: 1,
  },
  {
    idx: 43,
    title: "RMA-2026-001 — Kargo Hasarlı İade İnceleme ve Yeniden Gönderim",
    summaryLine: "Hasarlı ambalaj fotoğrafları doğrulandı, yeni ürün aynı gün çıkarıldı.",
    bodyHtml:
      "<h2>İade İnceleme Kaydı</h2><p>Taşıma kaynaklı kırık tespit edildi. Müşteriye yenisi sevk edilerek kargo firmasına tazmin başvurusu açıldı.</p>",
    folderId: "ntf1-fld-08",
    templateId: "ntf1-tpl-04",
    recordCol: "returnRmaRecord",
    recordType: "rma",
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-07", "ntf1-tag-03"],
    attachment: { fileName: "RMA-2026-001-hasar-inceleme.pdf", mimeType: "application/pdf", fileSize: 310500 },
    dayOfMonth: 6,
    authorSlot: 2,
  },
  {
    idx: 44,
    title: "RMA-2026-002 — Yanlış Ürün Kodu İadesi Kök Neden Notu",
    summaryLine: "Depo raf barkodu yenilendi, toplama kontrol adımı güncellendi.",
    bodyHtml:
      "<h2>Kök Neden ve Önlem</h2><p>Yan yana iki SKU raf etiketi karıştığı için el terminali barkod doğrulaması zorunlu hâle getirildi.</p>",
    folderId: "ntf1-fld-08",
    templateId: "ntf1-tpl-04",
    recordCol: "returnRmaRecord",
    recordType: "rma",
    recordIndex: 1,
    visibility: "workspace",
    versionCount: 2,
    tagIds: ["ntf1-tag-07", "ntf1-tag-11"],
    dayOfMonth: 4,
    authorSlot: 2,
  },

  // ── F. Kurumsal Wiki Prosedürleri & Toplantı Tutanakları (6 adet) ─────────
  {
    idx: 45,
    title: "Kurumsal Bilgi Güvenliği ve Gizli Not Paylaşım Prosedürü",
    summaryLine: "Hangi verilerin gizli işaretleneceği, KVKK maskeleme ve paylaşım süresi kuralları.",
    bodyHtml:
      "<h1>Bilgi Güvenliği Rehberi</h1><p>Müşteri kimlik, telefon ve mali mutabakat detaylarını içeren notlarda <strong>Gizli Not</strong> işareti kullanılmalıdır.</p><ol><li>Kişisel telefon veya kimlik numarası zorunlu olmadıkça serbest metne yazılmaz.</li><li>Süreli paylaşımlarda bitiş tarihi belirlenir.</li><li>Yetkisiz erişim girişimleri denetim günlüğüne kaydedilir.</li></ol><pre><code># Örnek standart etiket kullanımı\n#wiki-prosedur #yonetim-gizli</code></pre>",
    folderId: "ntf1-fld-01",
    templateId: "ntf1-tpl-02",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    isPinned: true,
    versionCount: 5,
    tagIds: ["ntf1-tag-11", "ntf1-tag-12"],
    attachment: { fileName: "bilgi-guvenligi-el-kitabi-2026.pdf", mimeType: "application/pdf", fileSize: 890000 },
    dayOfMonth: 7,
    authorSlot: 0,
  },
  {
    idx: 46,
    title: "Yeni Başlayan Personel İlk Hafta Oryantasyon Wiki Rehberi",
    summaryLine: "Hesap açılışı, şube yetkileri, ERP temel ekranları ve iletişim kanalları.",
    bodyHtml:
      "<h2>İlk Hafta Kontrol Listesi</h2><ul data-type=\"checklist\"><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Kurumsal e-posta ve ERP oturum açma</li><li data-checked=\"true\"><input type=\"checkbox\" checked=\"checked\" /> Şube ve departman rol tanımı doğrulama</li><li data-checked=\"false\"><input type=\"checkbox\" /> Notlar & Yapılacaklar çalışma alanı tanıtımı</li></ul>",
    folderId: "ntf1-fld-06",
    templateId: "ntf1-tpl-02",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    isPinned: true,
    versionCount: 4,
    tagIds: ["ntf1-tag-11"],
    dayOfMonth: 5,
    authorSlot: 4,
  },
  {
    idx: 47,
    title: "Aralık 1. Hafta Yönetim & Operasyon Koordinasyon Tutanağı",
    summaryLine: "Şubeler arası araç dağılımı, turizm kış talebi ve yılbaşı stok hazırlığı.",
    bodyHtml:
      "<h2>Toplantı Kararları</h2><p>Katılımcılar: @burak.celik, @kemal.ozturk, @zeynep.demir, @emre.yildirim</p><ol><li>İzmir ve Ankara şubeleri için araç kiralama kontenjanı gözden geçirilecek.</li><li>Yılbaşı haftası nöbetçi destek listesi 14 Aralık'ta yayınlanacak.</li></ol>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-01",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 3,
    tagIds: ["ntf1-tag-06", "ntf1-tag-03"],
    attachment: { fileName: "aralik-hafta1-yonetim-tutanagi.pdf", mimeType: "application/pdf", fileSize: 218000 },
    mentionHandles: ["burak.celik", "kemal.ozturk", "zeynep.demir"],
    dayOfMonth: 7,
    authorSlot: 0,
  },
  {
    idx: 48,
    title: "Depo Mal Kabul ve İade (RMA) Standart Çalışma Talimatı",
    summaryLine: "Barkod okutma, hasar fotoğraflama ve karantina rafı yerleştirme adımları.",
    bodyHtml:
      "<h2>Standart Akış</h2><p>Gelen her iade paketi açılmadan önce dış ambalaj fotoğrafı çekilir, ardından RMA kaydına bağlanır.</p>",
    folderId: "ntf1-fld-05",
    templateId: "ntf1-tpl-02",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 4,
    tagIds: ["ntf1-tag-11", "ntf1-tag-03"],
    dayOfMonth: 4,
    authorSlot: 2,
  },
  {
    idx: 49,
    title: "Klasörsüz Hızlı Not — 2027 Fuar Katılım Fikirleri",
    summaryLine: "Genel klasörde duran hızlı beyin fırtınası notu.",
    bodyHtml:
      "<h2>Fuar Fikirleri</h2><p>Turizm ve lojistik teknoloji fuarları için canlı ERP demo standı kurgusu ve basılı broşür ihtiyaçları.</p>",
    folderId: null, // "Genel" klasöründe görünür
    templateId: null,
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    versionCount: 1,
    tagIds: ["ntf1-tag-06"],
    dayOfMonth: 6,
    authorSlot: 3,
  },
  {
    idx: 50,
    title: "Kasım 2026 Aylık Operasyon Kapanış Özeti (Arşiv)",
    summaryLine: "Kasım ayı tamamlanan sefer, rezervasyon ve bakım kapanış arşivi.",
    bodyHtml:
      "<h2>Kasım Kapanışı</h2><p>Kasım dönemi tüm operasyon dosyaları kontrol edilerek arşive kaldırıldı.</p>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-05",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    isArchived: true,
    versionCount: 2,
    tagIds: ["ntf1-tag-03", "ntf1-tag-06"],
    dayOfMonth: 1,
    authorSlot: 0,
  },

  // ── G. Çöp Kutusunda Notlar (4 adet — geri yükleme & kalıcı silme demosu) ──
  {
    idx: 51,
    title: "Taslak: İptal Edilen Şube Tanıtım Toplantısı Notu",
    summaryLine: "Toplantı ertelendiği için çöp kutusuna taşınan taslak.",
    bodyHtml: "<p>Ertelenen tanıtım toplantısının ham gündem taslağı. Gerekirse geri yüklenebilir.</p>",
    folderId: "ntf1-fld-04",
    templateId: "ntf1-tpl-01",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    isDeleted: true,
    deletedDaysAgo: 2,
    versionCount: 1,
    tagIds: ["ntf1-tag-06"],
    dayOfMonth: 5,
    authorSlot: 1,
  },
  {
    idx: 52,
    title: "Eski Fiyat Listesi Taslağı (Mükerrer Kayıt)",
    summaryLine: "Güncel versiyon oluşturulduğu için silinen mükerrer not.",
    bodyHtml: "<p>Güncel tarife dosyası şablondan yeniden oluşturulduğundan bu kopya çöp kutusuna alındı.</p>",
    folderId: "ntf1-fld-03",
    templateId: null,
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    visibility: "workspace",
    isDeleted: true,
    deletedDaysAgo: 5,
    versionCount: 1,
    tagIds: ["ntf1-tag-03"],
    dayOfMonth: 3,
    authorSlot: 0,
  },
  {
    idx: 53,
    title: "Ekim 2026 Geçici Araç Teslim Karalaması (Süresi Dolmuş)",
    summaryLine: "30 günlük saklama süresini aşmış, kalıcı temizliğe hazır çöp kutusu kaydı.",
    bodyHtml: "<p>Geçici saha karalaması; saklama süresi dolduğu için kalıcı silme işlemine uygundur.</p>",
    folderId: "ntf1-fld-09",
    templateId: "ntf1-tpl-06",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 1,
    visibility: "workspace",
    isDeleted: true,
    deletedDaysAgo: 35,
    versionCount: 1,
    tagIds: ["ntf1-tag-04"],
    dayOfMonth: 1,
    authorSlot: 0,
  },
  {
    idx: 54,
    title: "Test Amaçlı Eski Görüşme Taslağı",
    summaryLine: "Geri yükleme denemesi için çöp kutusunda bekleyen müşteri görüşme taslağı.",
    bodyHtml: "<p>Müşteri görüşmesi öncesi alınan kısa başlık notları.</p>",
    folderId: "ntf1-fld-02",
    templateId: "ntf1-tpl-03",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 2,
    visibility: "workspace",
    isDeleted: true,
    deletedDaysAgo: 1,
    versionCount: 1,
    tagIds: ["ntf1-tag-02"],
    dayOfMonth: 7,
    authorSlot: 1,
  },
] as const

export const SEED_FAZ2_NOTE_IDS = BLUEPRINTS.map((b) => `ntf2-note-${String(b.idx).padStart(2, "0")}`)

export const faz2ComprehensiveNotesSeedModule: LogisticsSeedModule = {
  moduleKey: "notlar_faz2_kapsamli_demo_notlari",
  phase: 2,
  seededIdPrefixes: ["ntf2-"],
  seededIdsByCollection: {
    noteWorkspaceConfig: ["ntf2-cfg-trash-01"],
    note: SEED_FAZ2_NOTE_IDS,
    noteVersion: [],
    noteShare: [],
    noteAttachment: [],
    tagLink: [],
    follow: [],
    mention: [],
    activityEvent: [],
  },
  rollback(db) {
    const cols = [
      "noteWorkspaceConfig",
      "note",
      "noteVersion",
      "noteShare",
      "noteAttachment",
      "tagLink",
      "follow",
      "mention",
      "activityEvent",
    ]
    const removed: Record<string, number> = {}
    for (const col of cols) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith("ntf2-"))
      const diff = before - db[col].length
      if (diff > 0) removed[col] = diff
    }
    return removed
  },
  seed(db) {
    const inserted: Record<string, number> = {}
    let skippedExisting = 0

    const add = (col: string, rec: any) => {
      const count = pushIfMissing(db, col, rec)
      if (count > 0) {
        inserted[col] = (inserted[col] || 0) + count
      } else {
        skippedExisting++
      }
    }

    const branchId = pickFrom(db, "branch", 0)?.id ?? "local-debug-branch"
    const users = Array.isArray(db.user) ? db.user : []
    const findUser = (preferredId: string, fallbackIdx = 0) =>
      users.find((u) => u.id === preferredId)?.id ?? users[fallbackIdx % Math.max(1, users.length)]?.id ?? "user-admin"

    const authorPool = [
      findUser("user-admin", 0),
      findUser("user-sales", 1),
      findUser("user-developer", 2),
      findUser("user-art-director", 3),
      findUser("user-hr", 4),
      findUser("user-accountant", 5),
    ]
    const adminId = authorPool[0]
    const accId = authorPool[5]
    const hrId = authorPool[4]

    // 1. Çöp Kutusu Saklama Süresi Varsayılan Yapılandırması (30 gün)
    add("noteWorkspaceConfig", {
      id: "ntf2-cfg-trash-01",
      branchId,
      trashRetentionDays: 30,
      updatedById: adminId,
      createdAt: "2026-12-01T08:00:00.000Z",
      updatedAt: "2026-12-01T08:00:00.000Z",
    })

    const refNow = new Date("2026-12-08T09:00:00.000Z").getTime()
    let verSeq = 1
    let shareSeq = 1
    let attSeq = 1
    let tlSeq = 1
    let flwSeq = 1
    let mntSeq = 1
    let actSeq = 1

    const versionSummarySteps = [
      "İlk taslak oluşturuldu",
      "Operasyon ve kontrol maddeleri eklendi",
      "İlgili ekip geri bildirimleri işlendi",
      "Tablo ve teslimat tarihleri güncellendi",
      "Son onay ve yayına hazır hâle getirildi",
    ]

    for (const bp of BLUEPRINTS) {
      const noteId = `ntf2-note-${String(bp.idx).padStart(2, "0")}`
      const authorId = authorPool[bp.authorSlot % authorPool.length]
      const targetRecord = bp.recordCol ? pickFrom(db, bp.recordCol, bp.recordIndex) : null
      const recordType = targetRecord ? bp.recordType : null
      const recordId = targetRecord ? targetRecord.id : null

      const dayStr = String(Math.max(1, Math.min(8, bp.dayOfMonth))).padStart(2, "0")
      const createdAt = `2026-12-${dayStr}T09:${String((bp.idx * 7) % 55).padStart(2, "0")}:00.000Z`
      const updatedAt = `2026-12-${dayStr}T${String(10 + (bp.idx % 8)).padStart(2, "0")}:${String((bp.idx * 11) % 55).padStart(2, "0")}:00.000Z`

      const deletedAt = bp.isDeleted
        ? new Date(refNow - (bp.deletedDaysAgo ?? 2) * 24 * 60 * 60 * 1000).toISOString()
        : null

      add("note", {
        id: noteId,
        userId: authorId,
        branchId,
        title: bp.title,
        content: bp.bodyHtml,
        isDeleted: Boolean(bp.isDeleted),
        recordType,
        recordId,
        folderId: bp.folderId,
        visibility: bp.visibility,
        visibilityRole: bp.visibilityRole ?? null,
        visibilityDept: bp.visibilityDept ?? null,
        isConfidential: Boolean(bp.isConfidential),
        contentFormat: "rich_text",
        isPinned: Boolean(bp.isPinned),
        templateId: bp.templateId,
        isTemplate: false,
        version: bp.versionCount,
        isArchived: Boolean(bp.isArchived),
        archivedAt: bp.isArchived ? "2026-12-02T17:30:00.000Z" : null,
        deletedAt,
        deletedBy: bp.isDeleted ? authorId : null,
        lastEditedBy: authorId,
        createdAt,
        updatedAt,
      })

      // Sürüm geçmişi (1..versionCount) — çok sürümlü notlarda anlamlı satır farkları
      for (let v = 1; v <= bp.versionCount; v++) {
        const isLast = v === bp.versionCount
        const vContent = isLast
          ? bp.bodyHtml
          : `<h2>${bp.title} (Taslak v${v})</h2><p>${bp.summaryLine}</p><p>Revizyon adımı ${v}: ${versionSummarySteps[(v - 1) % versionSummarySteps.length]}.</p>`
        const vTime = new Date(
          new Date(createdAt).getTime() + (v - 1) * 3 * 60 * 60 * 1000
        ).toISOString()
        add("noteVersion", {
          id: `ntf2-nv-${String(verSeq++).padStart(3, "0")}`,
          noteId,
          version: v,
          title: v === 1 && bp.versionCount > 2 ? `${bp.title} (İlk Taslak)` : bp.title,
          content: vContent,
          contentFormat: "rich_text",
          changeSummary: versionSummarySteps[(v - 1) % versionSummarySteps.length],
          createdById: v % 2 === 0 ? adminId : authorId,
          createdAt: vTime,
        })
      }

      // Paylaşımlar (kişi / rol / departman)
      if (bp.sharePreset === "confidential_fin") {
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "user",
          targetId: accId,
          permission: "edit",
          sharedById: authorId,
          expiresAt: null,
          createdAt,
          updatedAt,
        })
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "user",
          targetId: "local-debug-user",
          permission: "manage",
          sharedById: authorId,
          expiresAt: null,
          createdAt,
          updatedAt,
        })
      } else if (bp.sharePreset === "role_mgr") {
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "role",
          targetId: "Şube Müdürü",
          permission: "view",
          sharedById: authorId,
          expiresAt: null,
          createdAt,
          updatedAt,
        })
      } else if (bp.sharePreset === "dept_sales") {
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "department",
          targetId: "Satış & İş Geliştirme",
          permission: "edit",
          sharedById: authorId,
          expiresAt: null,
          createdAt,
          updatedAt,
        })
      } else if (bp.sharePreset === "dept_ops") {
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "department",
          targetId: "Yazılım & Ar-Ge",
          permission: "comment",
          sharedById: authorId,
          expiresAt: null,
          createdAt,
          updatedAt,
        })
      } else if (bp.sharePreset === "user_pair") {
        add("noteShare", {
          id: `ntf2-ns-${String(shareSeq++).padStart(3, "0")}`,
          noteId,
          targetType: "user",
          targetId: hrId,
          permission: "view",
          sharedById: authorId,
          expiresAt: "2026-12-31T23:59:59.000Z",
          createdAt,
          updatedAt,
        })
      }

      // Ek dosyalar
      if (bp.attachment) {
        add("noteAttachment", {
          id: `ntf2-na-${String(attSeq++).padStart(3, "0")}`,
          noteId,
          fileName: bp.attachment.fileName,
          fileUrl: "/uploads/ziraat_rapor_taslak.pdf",
          fileId: null,
          mimeType: bp.attachment.mimeType,
          fileSize: bp.attachment.fileSize,
          uploadedById: authorId,
          createdAt: updatedAt,
        })
      }

      // Etiket bağlantıları
      for (const tagId of bp.tagIds) {
        add("tagLink", {
          id: `ntf2-tl-${String(tlSeq++).padStart(3, "0")}`,
          tagId,
          entityType: "note",
          entityId: noteId,
          createdById: authorId,
          createdAt,
        })
      }

      // Takipçiler (yazar + varsa bahsedilenler)
      if (!bp.isDeleted && (bp.idx <= 25 || bp.isPinned || bp.mentionHandles)) {
        add("follow", {
          id: `ntf2-flw-${String(flwSeq++).padStart(3, "0")}`,
          entityType: "note",
          entityId: noteId,
          userId: authorId,
          notifyOnUpdate: true,
          notifyOnComment: true,
          notifyOnStatus: true,
          createdAt,
        })
      }

      // @mention kayıtları ve otomatik takipçi ekleme
      if (bp.mentionHandles && bp.mentionHandles.length > 0) {
        for (const handle of bp.mentionHandles) {
          const mentioned = users.find((u) => String(u.username || "").toLowerCase() === handle.toLowerCase())
          if (!mentioned || mentioned.id === authorId) continue
          add("mention", {
            id: `ntf2-mnt-${String(mntSeq++).padStart(3, "0")}`,
            sourceType: "note",
            sourceId: noteId,
            mentionedUserId: mentioned.id,
            authorUserId: authorId,
            excerpt: bp.summaryLine,
            isRead: bp.idx % 2 === 0,
            readAt: bp.idx % 2 === 0 ? updatedAt : null,
            createdAt: updatedAt,
          })
          add("follow", {
            id: `ntf2-flw-${String(flwSeq++).padStart(3, "0")}`,
            entityType: "note",
            entityId: noteId,
            userId: mentioned.id,
            notifyOnUpdate: true,
            notifyOnComment: true,
            notifyOnStatus: true,
            createdAt: updatedAt,
          })
        }
      }

      // Öne çıkan 10 not için aktivite olayları
      if (bp.idx <= 10) {
        add("activityEvent", {
          id: `ntf2-act-${String(actSeq++).padStart(3, "0")}`,
          eventType: bp.versionCount > 1 ? "NoteUpdated" : "NoteCreated",
          entityType: "note",
          entityId: noteId,
          recordType,
          recordId,
          actorUserId: authorId,
          actorName: users.find((u) => u.id === authorId)?.fullName ?? "Kullanıcı",
          branchId,
          title: `${bp.versionCount > 1 ? `Not güncellendi (v${bp.versionCount})` : "Yeni not oluşturuldu"}: ${bp.title}`,
          summary: bp.summaryLine,
          metadataJson: JSON.stringify({ version: bp.versionCount }),
          visibility: bp.visibility,
          isConfidential: Boolean(bp.isConfidential),
          createdAt: updatedAt,
        })
      }
    }

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: [
        "54 adet Faz 2 demo notu (müşteri, araç, rezervasyon, sefer, finans, tedarikçi, PO, RMA, wiki, çöp kutusu), sürüm geçmişleri, paylaşımlar, ekler ve etiketler işlendi.",
      ],
    }
  },
}
