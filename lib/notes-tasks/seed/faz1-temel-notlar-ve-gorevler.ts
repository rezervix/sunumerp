/**
 * Notlar ve Yapılacaklar — Faz 1 Demo Seed Modülü
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; mevcut hiçbir kaydı silmez veya değiştirmez.
 * - Tüm ID'ler sabit `ntf1-*` öneki taşır; tek komutla geri alınabilir.
 * - Mevcut demo müşteri, araç, rezervasyon, finans, tedarikçi, satın alma ve kullanıcı
 *   kayıtlarına bağlanır; kopya kayıt üretmez.
 * - Tarihler Aralık 2026 dönemine göre kurgulanmıştır.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"

export const SEED_TAG_IDS = [
  "ntf1-tag-01",
  "ntf1-tag-02",
  "ntf1-tag-03",
  "ntf1-tag-04",
  "ntf1-tag-05",
  "ntf1-tag-06",
  "ntf1-tag-07",
  "ntf1-tag-08",
  "ntf1-tag-09",
  "ntf1-tag-10",
  "ntf1-tag-11",
  "ntf1-tag-12",
] as const

export const SEED_FOLDER_IDS = [
  "ntf1-fld-01",
  "ntf1-fld-02",
  "ntf1-fld-03",
  "ntf1-fld-04",
  "ntf1-fld-05",
  "ntf1-fld-06",
  "ntf1-fld-07",
  "ntf1-fld-08",
  "ntf1-fld-09",
  "ntf1-fld-10",
] as const

export const SEED_TEMPLATE_IDS = [
  "ntf1-tpl-01",
  "ntf1-tpl-02",
  "ntf1-tpl-03",
  "ntf1-tpl-04",
  "ntf1-tpl-05",
  "ntf1-tpl-06",
  "ntf1-tpl-07",
  "ntf1-tpl-08",
] as const

export const SEED_STATUS_IDS = [
  "ntf1-st-pending",
  "ntf1-st-planned",
  "ntf1-st-in-progress",
  "ntf1-st-waiting",
  "ntf1-st-in-review",
  "ntf1-st-completed",
] as const

export const SEED_NOTE_IDS = [
  "ntf1-note-01",
  "ntf1-note-02",
  "ntf1-note-03",
  "ntf1-note-04",
  "ntf1-note-05",
  "ntf1-note-06",
] as const

export const SEED_NOTE_VERSION_IDS = [
  "ntf1-nv-01",
  "ntf1-nv-02",
  "ntf1-nv-03",
  "ntf1-nv-04",
  "ntf1-nv-05",
  "ntf1-nv-06",
  "ntf1-nv-07",
  "ntf1-nv-08",
] as const

export const SEED_NOTE_SHARE_IDS = [
  "ntf1-ns-01",
  "ntf1-ns-02",
  "ntf1-ns-03",
  "ntf1-ns-04",
] as const

export const SEED_NOTE_ATTACHMENT_IDS = [
  "ntf1-na-01",
  "ntf1-na-02",
] as const

export const SEED_TODO_IDS = [
  "ntf1-todo-01",
  "ntf1-todo-02",
  "ntf1-todo-03",
  "ntf1-todo-04",
  "ntf1-todo-05",
  "ntf1-todo-06",
  "ntf1-todo-07",
  "ntf1-todo-08",
] as const

export const SEED_CHECKLIST_IDS = ["ntf1-cl-01", "ntf1-cl-02"] as const

export const SEED_CHECKLIST_ITEM_IDS = [
  "ntf1-cli-01",
  "ntf1-cli-02",
  "ntf1-cli-03",
  "ntf1-cli-04",
  "ntf1-cli-05",
  "ntf1-cli-06",
] as const

export const SEED_DEPENDENCY_IDS = ["ntf1-dep-01", "ntf1-dep-02"] as const

export const SEED_COMMENT_IDS = ["ntf1-cmt-01", "ntf1-cmt-02", "ntf1-cmt-03"] as const

export const SEED_TAG_LINK_IDS = [
  "ntf1-tl-01",
  "ntf1-tl-02",
  "ntf1-tl-03",
  "ntf1-tl-04",
  "ntf1-tl-05",
  "ntf1-tl-06",
  "ntf1-tl-07",
  "ntf1-tl-08",
  "ntf1-tl-09",
  "ntf1-tl-10",
  "ntf1-tl-11",
  "ntf1-tl-12",
] as const

export const SEED_FOLLOW_IDS = [
  "ntf1-flw-01",
  "ntf1-flw-02",
  "ntf1-flw-03",
  "ntf1-flw-04",
  "ntf1-flw-05",
  "ntf1-flw-06",
] as const

export const SEED_MENTION_IDS = ["ntf1-mnt-01", "ntf1-mnt-02"] as const

export const SEED_ACTIVITY_IDS = [
  "ntf1-act-01",
  "ntf1-act-02",
  "ntf1-act-03",
  "ntf1-act-04",
  "ntf1-act-05",
  "ntf1-act-06",
] as const

function pushIfMissing(db: Record<string, any[]>, col: string, rec: any): number {
  if (!Array.isArray(db[col])) db[col] = []
  if (db[col].some((r) => String(r?.id) === String(rec.id))) return 0
  db[col].push(rec)
  return 1
}

function existingIdOrFallback(
  db: Record<string, any[]>,
  col: string,
  preferredId: string
): string | null {
  const list = Array.isArray(db[col]) ? db[col] : []
  if (list.some((r) => r?.id === preferredId)) return preferredId
  return list[0]?.id ?? null
}

export const faz1NotesTasksFoundationSeedModule: LogisticsSeedModule = {
  moduleKey: "notlar_gorevler_faz1_ortak_temel",
  phase: 1,
  seededIdPrefixes: ["ntf1-"],
  seededIdsByCollection: {
    tag: SEED_TAG_IDS,
    noteFolder: SEED_FOLDER_IDS,
    noteTemplate: SEED_TEMPLATE_IDS,
    taskStatusConfig: SEED_STATUS_IDS,
    note: SEED_NOTE_IDS,
    noteVersion: SEED_NOTE_VERSION_IDS,
    noteShare: SEED_NOTE_SHARE_IDS,
    noteAttachment: SEED_NOTE_ATTACHMENT_IDS,
    todo: SEED_TODO_IDS,
    taskChecklist: SEED_CHECKLIST_IDS,
    checklistItem: SEED_CHECKLIST_ITEM_IDS,
    taskDependency: SEED_DEPENDENCY_IDS,
    taskComment: SEED_COMMENT_IDS,
    tagLink: SEED_TAG_LINK_IDS,
    follow: SEED_FOLLOW_IDS,
    mention: SEED_MENTION_IDS,
    activityEvent: SEED_ACTIVITY_IDS,
  },
  seed(db) {
    const inserted: Record<string, number> = {}
    let skippedExisting = 0
    const notesLog: string[] = []

    const add = (col: string, rec: any) => {
      const count = pushIfMissing(db, col, rec)
      if (count > 0) {
        inserted[col] = (inserted[col] || 0) + count
      } else {
        skippedExisting++
      }
    }

    const baseDate = "2026-12-01T08:30:00.000Z"
    const branchId = existingIdOrFallback(db, "branch", "local-debug-branch") ?? "local-debug-branch"
    const adminUser = existingIdOrFallback(db, "user", "user-admin") ?? "local-debug-user"
    const salesUser = existingIdOrFallback(db, "user", "user-sales") ?? adminUser
    const devUser = existingIdOrFallback(db, "user", "user-developer") ?? adminUser
    const accUser = existingIdOrFallback(db, "user", "user-accountant") ?? adminUser
    const hrUser = existingIdOrFallback(db, "user", "user-hr") ?? adminUser
    const artUser = existingIdOrFallback(db, "user", "user-art-director") ?? adminUser

    const cust01 = existingIdOrFallback(db, "customer", "cust-01")
    const veh01 = existingIdOrFallback(db, "lojistikVehicle", "f5-veh-01")
    const rent01 = existingIdOrFallback(db, "turizmRentReservation", "trzm-rnt-res-01")
    const hotel01 = existingIdOrFallback(db, "turizmHotelReservation", "trzm-otl-res-01")
    const tour01 = existingIdOrFallback(db, "turizmTourBooking", "trzm-tur-bkg-01")
    const fin01 = existingIdOrFallback(db, "finance", "fin-01")
    const po01 = existingIdOrFallback(db, "lojistikPurchaseOrder", "f3-po-hist-01")
    const trip01 = existingIdOrFallback(db, "lojistikShipmentTrip", "f6-trip-01")

    // 1. Etiketler (Tag — 12 ortak etiket, tema tokenlarıyla)
    const tags = [
      { id: "ntf1-tag-01", name: "Acil", slug: "acil", colorToken: "destructive", category: "oncelik", description: "Aynı gün müdahale gerektiren kayıtlar" },
      { id: "ntf1-tag-02", name: "Müşteri Takip", slug: "musteri-takip", colorToken: "primary", category: "crm", description: "Müşteri geri dönüş ve görüşme takibi" },
      { id: "ntf1-tag-03", name: "Operasyon", slug: "operasyon", colorToken: "info", category: "departman", description: "Günlük saha ve şube operasyon süreçleri" },
      { id: "ntf1-tag-04", name: "Filo & Bakım", slug: "filo-bakim", colorToken: "warning", category: "lojistik", description: "Araç bakım, teslim ve kontrol kayıtları" },
      { id: "ntf1-tag-05", name: "Sözleşme", slug: "sozlesme", colorToken: "secondary", category: "genel", description: "Sözleşme, teklif ve imza süreçleri" },
      { id: "ntf1-tag-06", name: "Toplantı", slug: "toplanti", colorToken: "accent", category: "genel", description: "İç ekip ve müşteri toplantı tutanakları" },
      { id: "ntf1-tag-07", name: "Arıza / Şikayet", slug: "ariza-sikayet", colorToken: "destructive", category: "destek", description: "Müşteri şikayeti veya teknik arıza bildirimi" },
      { id: "ntf1-tag-08", name: "Finans Onayı", slug: "finans-onayi", colorToken: "success", category: "finans", description: "Ödeme, tahsilat ve mutabakat incelemeleri" },
      { id: "ntf1-tag-09", name: "Satın Alma", slug: "satinalma", colorToken: "info", category: "lojistik", description: "Tedarikçi teklifi ve sipariş takibi" },
      { id: "ntf1-tag-10", name: "Turizm Operasyon", slug: "turizm-operasyon", colorToken: "primary", category: "turizm", description: "Araç kiralama, otel ve tur koordinasyonu" },
      { id: "ntf1-tag-11", name: "Wiki Prosedür", slug: "wiki-prosedur", colorToken: "muted", category: "wiki", description: "Kurumsal standart çalışma talimatları" },
      { id: "ntf1-tag-12", name: "Yönetim Gizli", slug: "yonetim-gizli", colorToken: "destructive", category: "guvenlik", description: "Sadece yetkili kişilerle paylaşılan notlar" },
    ]
    for (const t of tags) {
      add("tag", {
        ...t,
        branchId,
        createdById: adminUser,
        isActive: true,
        createdAt: baseDate,
        updatedAt: baseDate,
      })
    }

    // 2. Hiyerarşik Klasörler / Wiki (NoteFolder — 4 ana + 6 alt klasör)
    const folders = [
      { id: "ntf1-fld-01", name: "Prosedürler & Wiki", slug: "prosedurler-wiki", description: "Kurumsal çalışma standartları ve rehberler", icon: "book-open", colorToken: "primary", parentId: null, visibility: "workspace", department: null, sortOrder: 1, isWiki: true },
      { id: "ntf1-fld-02", name: "Müşteri Görüşmeleri", slug: "musteri-gorusmeleri", description: "Müşteri toplantı özetleri ve talep kayıtları", icon: "users", colorToken: "info", parentId: null, visibility: "workspace", department: null, sortOrder: 2, isWiki: true },
      { id: "ntf1-fld-03", name: "Operasyon", slug: "operasyon", description: "Saha, filo, sevkiyat ve turizm operasyon notları", icon: "briefcase", colorToken: "warning", parentId: null, visibility: "workspace", department: null, sortOrder: 3, isWiki: true },
      { id: "ntf1-fld-04", name: "Toplantı Tutanakları", slug: "toplanti-tutanaklari", description: "Haftalık yönetim ve departman toplantı kararları", icon: "file-text", colorToken: "accent", parentId: null, visibility: "workspace", department: null, sortOrder: 4, isWiki: true },
      // Alt klasörler
      { id: "ntf1-fld-05", name: "Operasyon Standartları", slug: "operasyon-standartlari", description: "Depo, sevkiyat ve vardiya devir kuralları", icon: "clipboard-check", colorToken: "primary", parentId: "ntf1-fld-01", visibility: "workspace", department: null, sortOrder: 1, isWiki: true },
      { id: "ntf1-fld-06", name: "İnsan Kaynakları Rehberi", slug: "insan-kaynaklari-rehberi", description: "İşe alım, oryantasyon ve izin prosedürleri", icon: "shield", colorToken: "secondary", parentId: "ntf1-fld-01", visibility: "department", department: "İnsan Kaynakları", sortOrder: 2, isWiki: true },
      { id: "ntf1-fld-07", name: "Kurumsal Hesaplar", slug: "kurumsal-hesaplar", description: "Stratejik müşteri görüşme kayıtları", icon: "building", colorToken: "info", parentId: "ntf1-fld-02", visibility: "workspace", department: null, sortOrder: 1, isWiki: false },
      { id: "ntf1-fld-08", name: "Şikayet & Çözüm Kayıtları", slug: "sikayet-cozum-kayitlari", description: "Müşteri şikayet takibi ve çözüm aksiyonları", icon: "alert-triangle", colorToken: "destructive", parentId: "ntf1-fld-02", visibility: "workspace", department: null, sortOrder: 2, isWiki: false },
      { id: "ntf1-fld-09", name: "Filo & Araç Teslim", slug: "filo-arac-teslim", description: "Araç teslim, iade ve bakım notları", icon: "truck", colorToken: "warning", parentId: "ntf1-fld-03", visibility: "workspace", department: null, sortOrder: 1, isWiki: false },
      { id: "ntf1-fld-10", name: "Turizm & Rezervasyon", slug: "turizm-rezervasyon", description: "Kiralama, otel ve tur saha koordinasyon notları", icon: "compass", colorToken: "success", parentId: "ntf1-fld-03", visibility: "workspace", department: null, sortOrder: 2, isWiki: false },
    ]
    for (const f of folders) {
      add("noteFolder", {
        ...f,
        branchId,
        createdById: adminUser,
        isDeleted: false,
        createdAt: baseDate,
        updatedAt: baseDate,
      })
    }

    // 3. 8 Hazır Parametreli Not Şablonu (NoteTemplate)
    const templates = [
      {
        id: "ntf1-tpl-01",
        code: "toplanti-tutanagi",
        name: "Toplantı Tutanağı",
        description: "Katılımcı, gündem, alınan kararlar ve aksiyon maddelerini standart biçimde kaydeder.",
        category: "toplanti",
        titleTemplate: "Toplantı Tutanağı — {{konu}} ({{tarih}})",
        contentTemplate:
          "<h2>Toplantı Bilgileri</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Hazırlayan:</strong> {{hazirlayan}}<br/><strong>İlgili Kayıt No:</strong> {{kayit_no}}<br/><strong>Müşteri / Birim:</strong> {{musteri_adi}}</p><h3>Gündem Maddeleri</h3><ul><li>Gündem maddesi 1</li><li>Gündem maddesi 2</li></ul><h3>Alınan Kararlar</h3><ol><li>Karar 1</li></ol><h3>Aksiyon Maddeleri ve Sorumlular</h3><ul><li>[ ] Aksiyon açıklaması — Sorumlu: @kullanici — Termin: {{tarih}}</li></ul>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "konu", label: "Toplantı Konusu", required: true, placeholder: "Haftalık Operasyon Değerlendirmesi" },
          { key: "kayit_no", label: "Kayıt No", required: false, source: "record_code" },
          { key: "musteri_adi", label: "Müşteri Adı", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-04",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["toplanti"]),
        usageCount: 14,
      },
      {
        id: "ntf1-tpl-02",
        code: "devir-teslim-raporu",
        name: "Devir Teslim Raporu",
        description: "Vardiya, görev veya proje devir teslimlerinde açık işleri ve kritik uyarıları listeler.",
        category: "operasyon",
        titleTemplate: "Devir Teslim Raporu — {{departman}} ({{tarih}})",
        contentTemplate:
          "<h2>Devir Teslim Özeti</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Teslim Eden / Hazırlayan:</strong> {{hazirlayan}}<br/><strong>Departman:</strong> {{departman}}<br/><strong>Referans Kayıt No:</strong> {{kayit_no}}</p><h3>Tamamlanan İşler</h3><ul><li>Madde 1</li></ul><h3>Devam Eden ve Takip Gerektiren İşler</h3><ul><li>Açık iş ve öncelik bilgisi</li></ul><h3>Kritik Notlar ve Teslim Edilen Ekipmanlar</h3><p>Anahtar, cihaz veya belge teslim detaylarını buraya ekleyin.</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "departman", label: "Departman", required: true, source: "department" },
          { key: "kayit_no", label: "Kayıt No", required: false, source: "record_code" },
          { key: "musteri_adi", label: "Müşteri Adı", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-05",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["operasyon"]),
        usageCount: 9,
      },
      {
        id: "ntf1-tpl-03",
        code: "musteri-gorusme-ozeti",
        name: "Müşteri Görüşme Özeti",
        description: "Müşteri ziyaret, telefon veya çevrimiçi görüşmelerinin talep ve sonraki adımlarını kaydeder.",
        category: "musteri",
        titleTemplate: "Müşteri Görüşme Özeti — {{musteri_adi}} ({{tarih}})",
        contentTemplate:
          "<h2>Görüşme Kaydı</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Müşteri:</strong> {{musteri_adi}}<br/><strong>Kayıt / Sipariş No:</strong> {{kayit_no}}<br/><strong>Görüşmeyi Yapan:</strong> {{hazirlayan}}</p><h3>Görüşme Özeti</h3><p>Müşterinin aktardığı ihtiyaçlar ve değerlendirmeler...</p><h3>Talep Edilen Teklif / Değişiklikler</h3><ul><li>Talep 1</li></ul><h3>Sonraki Adım</h3><p>Geri dönüş tarihi ve sorumlu personel bilgisi.</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "musteri_adi", label: "Müşteri Adı", required: true, source: "customer_name" },
          { key: "kayit_no", label: "Kayıt No", required: false, source: "record_code" },
        ]),
        defaultFolderId: "ntf1-fld-07",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["musteri-takip"]),
        usageCount: 21,
      },
      {
        id: "ntf1-tpl-04",
        code: "ariza-sikayet-notu",
        name: "Arıza / Şikayet Notu",
        description: "Saha arızası, iade (RMA) veya müşteri şikayetini kök neden ve çözüm planıyla belgelemek için.",
        category: "destek",
        titleTemplate: "Arıza / Şikayet Kaydı — {{kayit_no}} ({{musteri_adi}})",
        contentTemplate:
          "<h2>Bildirim Bilgileri</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Bildirimi Alan:</strong> {{hazirlayan}}<br/><strong>Kayıt / RMA No:</strong> {{kayit_no}}<br/><strong>Müşteri / Birim:</strong> {{musteri_adi}}</p><h3>Sorun Tanımı</h3><p>Gözlemlenen arıza veya şikayet detayı...</p><h3>İlk Müdahale ve Geçici Çözüm</h3><p>Alınan anlık aksiyon...</p><h3>Kalıcı Çözüm ve Sorumlu</h3><p>Takip görevi ve hedef çözüm tarihi.</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "kayit_no", label: "Kayıt No", required: true, source: "record_code" },
          { key: "musteri_adi", label: "Müşteri Adı", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-08",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["ariza-sikayet", "acil"]),
        usageCount: 11,
      },
      {
        id: "ntf1-tpl-05",
        code: "haftalik-degerlendirme",
        name: "Haftalık Değerlendirme Raporu",
        description: "Departman veya şube haftalık iş durumu, tıkanıklıklar ve gelecek hafta öncelikleri.",
        category: "rapor",
        titleTemplate: "Haftalık Değerlendirme — {{departman}} ({{tarih}})",
        contentTemplate:
          "<h2>Haftalık Özet</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Hazırlayan:</strong> {{hazirlayan}}<br/><strong>Departman:</strong> {{departman}}<br/><strong>Dönem Kodu:</strong> {{kayit_no}}</p><h3>Bu Hafta Tamamlananlar</h3><ul><li>Tamamlanan iş 1</li></ul><h3>Geciken / Bekleyen Konular</h3><ul><li>Bekleme sebebi ve çözüm önerisi</li></ul><h3>Gelecek Hafta Öncelikleri</h3><ol><li>Öncelik 1</li></ol>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "departman", label: "Departman", required: true, source: "department" },
          { key: "kayit_no", label: "Kayıt / Dönem No", required: false, placeholder: "2026-W50" },
          { key: "musteri_adi", label: "Öne Çıkan Müşteri", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-04",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["toplanti", "operasyon"]),
        usageCount: 16,
      },
      {
        id: "ntf1-tpl-06",
        code: "arac-teslim-notu",
        name: "Araç Teslim / İade Notu",
        description: "Filo veya araç kiralama teslim/iade anındaki km, yakıt, hasar ve evrak kontrol notu.",
        category: "filo",
        titleTemplate: "Araç Teslim Notu — {{plaka}} ({{kayit_no}})",
        contentTemplate:
          "<h2>Araç Teslim / İade Kontrolü</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Teslim Sorumlusu:</strong> {{hazirlayan}}<br/><strong>Plaka:</strong> {{plaka}}<br/><strong>Rezervasyon / Sefer No:</strong> {{kayit_no}}<br/><strong>Müşteri / Sürücü:</strong> {{musteri_adi}}</p><h3>Kontrol Listesi</h3><ul><li>Kilometre ve yakıt seviyesi doğrulandı</li><li>Ruhsat, sigorta ve yedek ekipman tam</li><li>Dış kaporta ve kabin görsel kontrolü yapıldı</li></ul><h3>Ek Gözlemler</h3><p>Çizik, uyarı lambası veya bakım ihtiyacı notları...</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "plaka", label: "Araç Plakası", required: true, placeholder: "34 SNR 808" },
          { key: "kayit_no", label: "Kayıt / Rezervasyon No", required: false, source: "record_code" },
          { key: "musteri_adi", label: "Müşteri / Sürücü Adı", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-09",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["filo-bakim", "operasyon"]),
        usageCount: 19,
      },
      {
        id: "ntf1-tpl-07",
        code: "tedarikci-degerlendirme",
        name: "Tedarikçi & Satın Alma Notu",
        description: "Tedarikçi görüşmesi, teslimat kalitesi ve satın alma siparişi mutabakat özeti.",
        category: "satinalma",
        titleTemplate: "Tedarikçi Notu — {{musteri_adi}} ({{kayit_no}})",
        contentTemplate:
          "<h2>Tedarikçi Değerlendirme Kaydı</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Hazırlayan:</strong> {{hazirlayan}}<br/><strong>Sipariş / PO No:</strong> {{kayit_no}}<br/><strong>Tedarikçi:</strong> {{musteri_adi}}</p><h3>Teslimat ve Kalite Gözlemleri</h3><p>Termin uyumu, ambalaj ve irsaliye kontrol özeti...</p><h3>Fiyat / Koşul Notları</h3><p>Bir sonraki sipariş için dikkat edilecek noktalar.</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "kayit_no", label: "PO / Kayıt No", required: false, source: "record_code" },
          { key: "musteri_adi", label: "Tedarikçi Adı", required: true, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-03",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["satinalma"]),
        usageCount: 7,
      },
      {
        id: "ntf1-tpl-08",
        code: "turizm-operasyon-brifingi",
        name: "Otel / Tur Operasyon Brifingi",
        description: "Grup giriş-çıkış, transfer saatleri, rehber ve misafir özel istekleri brifing şablonu.",
        category: "turizm",
        titleTemplate: "Turizm Operasyon Brifingi — {{kayit_no}} ({{tarih}})",
        contentTemplate:
          "<h2>Operasyon Brifingi</h2><p><strong>Tarih:</strong> {{tarih}}<br/><strong>Operasyon Sorumlusu:</strong> {{hazirlayan}}<br/><strong>Rezervasyon / Tur No:</strong> {{kayit_no}}<br/><strong>Misafir / Grup:</strong> {{musteri_adi}}</p><h3>Program ve Transfer Detayları</h3><ul><li>Karşılama saati ve lokasyon</li><li>Oda / araç yerleşim notları</li></ul><h3>Özel İstekler ve Acil İletişim</h3><p>Hassasiyet ve koordinasyon bilgileri...</p>",
        variablesJson: JSON.stringify([
          { key: "tarih", label: "Tarih", required: true, source: "date" },
          { key: "hazirlayan", label: "Hazırlayan", required: true, source: "user" },
          { key: "kayit_no", label: "Rezervasyon / Tur No", required: true, source: "record_code" },
          { key: "musteri_adi", label: "Misafir / Grup Adı", required: false, source: "customer_name" },
        ]),
        defaultFolderId: "ntf1-fld-10",
        defaultVisibility: "workspace",
        defaultTagsJson: JSON.stringify(["turizm-operasyon"]),
        usageCount: 12,
      },
    ]
    for (const tpl of templates) {
      add("noteTemplate", {
        ...tpl,
        contentFormat: "rich_text",
        isSystem: true,
        isActive: true,
        createdById: adminUser,
        createdAt: baseDate,
        updatedAt: baseDate,
      })
    }

    // 4. Varsayılan Kanban Durum Sütunları (TaskStatusConfig — 6 sütun)
    const statusConfigs = [
      { id: "ntf1-st-pending", key: "pending", label: "Yapılacak", description: "Başlanmayı bekleyen yeni görevler", colorToken: "muted", category: "todo", sortOrder: 0, wipLimit: null, isDefault: true, isClosed: false, isSystem: true },
      { id: "ntf1-st-planned", key: "planned", label: "Planlandı", description: "Takvime ve sorumluya yerleştirilmiş görevler", colorToken: "secondary", category: "todo", sortOrder: 1, wipLimit: null, isDefault: false, isClosed: false, isSystem: false },
      { id: "ntf1-st-in-progress", key: "in_progress", label: "Devam Ediyor", description: "Aktif olarak üzerinde çalışılan görevler", colorToken: "info", category: "in_progress", sortOrder: 2, wipLimit: 6, isDefault: false, isClosed: false, isSystem: true },
      { id: "ntf1-st-waiting", key: "waiting", label: "Beklemede", description: "Dış onay, müşteri veya tedarikçi dönüşü bekleyen işler", colorToken: "warning", category: "waiting", sortOrder: 3, wipLimit: null, isDefault: false, isClosed: false, isSystem: false },
      { id: "ntf1-st-in-review", key: "in_review", label: "İncelemede", description: "Kalite veya yönetici kontrolü aşamasındaki görevler", colorToken: "accent", category: "in_progress", sortOrder: 4, wipLimit: 4, isDefault: false, isClosed: false, isSystem: false },
      { id: "ntf1-st-completed", key: "completed", label: "Tamamlandı", description: "Bitirilip kapatılan görevler", colorToken: "success", category: "done", sortOrder: 5, wipLimit: null, isDefault: false, isClosed: true, isSystem: true },
    ]
    for (const st of statusConfigs) {
      add("taskStatusConfig", {
        ...st,
        isActive: true,
        branchId,
        createdAt: baseDate,
        updatedAt: baseDate,
      })
    }

    // 5. Örnek Notlar (mevcut demo kayıtlarına bağlı, Aralık 2026, çeşitli görünürlük & sürüm)
    const demoNotes = [
      {
        id: "ntf1-note-01",
        userId: adminUser,
        branchId,
        title: "Şube Vardiya ve Evrak Devir Teslim Prosedürü",
        content:
          "<h2>Standart Devir Teslim Akışı</h2><p>Her vardiya sonunda açık müşteri talepleri, kiralama/otel rezervasyon teslimleri ve filo araç anahtarları dijital teslim formuna işlenir.</p><ol><li>Açık destek ve şikayet kayıtları gözden geçirilir.</li><li>Ertesi gün ilk sevkiyat ve araç teslim listesi onaylanır.</li><li>Kritik bekleyen işler için ilgili sorumluya @burak.celik veya @emre.yildirim etiketiyle bilgi verilir.</li></ol>",
        isDeleted: false,
        recordType: null,
        recordId: null,
        folderId: "ntf1-fld-05",
        visibility: "workspace",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: true,
        templateId: "ntf1-tpl-02",
        isTemplate: false,
        version: 2,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: adminUser,
        createdAt: "2026-12-01T09:15:00.000Z",
        updatedAt: "2026-12-04T14:20:00.000Z",
      },
      {
        id: "ntf1-note-02",
        userId: salesUser,
        branchId,
        title: "Ziraat Bankası A.Ş. — Aralık 2026 Dönem Değerlendirme Görüşmesi",
        content:
          "<h2>Görüşme Özeti</h2><p><strong>Tarih:</strong> 03.12.2026<br/><strong>Müşteri:</strong> Ziraat Bankası A.Ş.</p><p>2027 ilk çeyrek kampanya teslim takvimi ve aylık raporlama şablonları masaya yatırıldı. @melis.sen tarafından revize edilecek yaratıcı brifing 10 Aralık tarihine kadar paylaşılacak.</p>",
        isDeleted: false,
        recordType: cust01 ? "customer" : null,
        recordId: cust01,
        folderId: "ntf1-fld-07",
        visibility: "workspace",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: true,
        templateId: "ntf1-tpl-03",
        isTemplate: false,
        version: 2,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: salesUser,
        createdAt: "2026-12-03T11:00:00.000Z",
        updatedAt: "2026-12-05T10:30:00.000Z",
      },
      {
        id: "ntf1-note-03",
        userId: devUser,
        branchId,
        title: "Araç Teslim & Kış Bakım Kontrol Notu — 34 SNR 808",
        content:
          "<h2>Araç Kontrol Özeti</h2><p><strong>Plaka:</strong> 34 SNR 808 (Ford Transit Custom Frigo)</p><ul><li>Soğutucu ünite sıcaklık kalibrasyonu kontrol edildi.</li><li>Kış lastiği diş derinliği ölçümü yapıldı, ön sol lastik değişim listesine alındı.</li><li>Sefer öncesi evrak çantası eksiksiz teslim edildi.</li></ul>",
        isDeleted: false,
        recordType: veh01 ? "vehicle" : null,
        recordId: veh01,
        folderId: "ntf1-fld-09",
        visibility: "workspace",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: false,
        templateId: "ntf1-tpl-06",
        isTemplate: false,
        version: 1,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: devUser,
        createdAt: "2026-12-04T08:45:00.000Z",
        updatedAt: "2026-12-04T08:45:00.000Z",
      },
      {
        id: "ntf1-note-04",
        userId: adminUser,
        branchId,
        title: "Yıl Sonu Bütçe & Personel Planlama Notu (Gizli)",
        content:
          "<h2>Gizli Yönetim Değerlendirmesi</h2><p>2027 yılı şube personel dağılımı ve operasyon ekipman yatırım kalemleri taslak olarak değerlendirildi. Bu not yalnızca finans ve insan kaynakları yetkilileriyle paylaşılmıştır.</p>",
        isDeleted: false,
        recordType: fin01 ? "finance" : null,
        recordId: fin01,
        folderId: "ntf1-fld-04",
        visibility: "shared",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: true,
        contentFormat: "rich_text",
        isPinned: false,
        templateId: "ntf1-tpl-01",
        isTemplate: false,
        version: 1,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: adminUser,
        createdAt: "2026-12-06T16:00:00.000Z",
        updatedAt: "2026-12-06T16:00:00.000Z",
      },
      {
        id: "ntf1-note-05",
        userId: salesUser,
        branchId,
        title: "Kiralama Rezervasyonu Teslim Brifingi — RNT-2026-0501",
        content:
          "<h2>Teslim Koordinasyonu</h2><p>Havalimanı karşılama ekibi ile uçuş iniş saati teyit edildi. Bebek koltuğu ve ek sürücü sözleşme eki hazırlandı.</p>",
        isDeleted: false,
        recordType: rent01 ? "rent_reservation" : null,
        recordId: rent01,
        folderId: "ntf1-fld-10",
        visibility: "workspace",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: false,
        templateId: "ntf1-tpl-08",
        isTemplate: false,
        version: 1,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: salesUser,
        createdAt: "2026-12-07T10:15:00.000Z",
        updatedAt: "2026-12-07T10:15:00.000Z",
      },
      {
        id: "ntf1-note-06",
        userId: hrUser,
        branchId,
        title: "Kasım 2026 Şube Oryantasyon Kapanış Özeti",
        content:
          "<h2>Oryantasyon Tamamlama Notu</h2><p>Kasım dönemi yeni başlayan ekip üyelerinin sistem eğitimleri ve güvenlik bilgilendirmeleri tamamlandı.</p>",
        isDeleted: false,
        recordType: null,
        recordId: null,
        folderId: "ntf1-fld-06",
        visibility: "department",
        visibilityRole: null,
        visibilityDept: "İnsan Kaynakları",
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: false,
        templateId: "ntf1-tpl-05",
        isTemplate: false,
        version: 1,
        isArchived: true,
        archivedAt: "2026-12-02T17:00:00.000Z",
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: hrUser,
        createdAt: "2026-11-30T15:00:00.000Z",
        updatedAt: "2026-12-02T17:00:00.000Z",
      },
    ]
    for (const n of demoNotes) {
      add("note", n)
    }

    // 6. Sürüm Geçmişi (NoteVersion)
    const versions = [
      { id: "ntf1-nv-01", noteId: "ntf1-note-01", version: 1, title: "Şube Vardiya Devir Teslim Taslağı", content: "<p>İlk taslak vardiya kontrol maddeleri eklendi.</p>", contentFormat: "rich_text", changeSummary: "İlk sürüm oluşturuldu", createdById: adminUser, createdAt: "2026-12-01T09:15:00.000Z" },
      { id: "ntf1-nv-02", noteId: "ntf1-note-01", version: 2, title: demoNotes[0].title, content: demoNotes[0].content, contentFormat: "rich_text", changeSummary: "Turizm ve filo kontrol adımları eklendi", createdById: adminUser, createdAt: "2026-12-04T14:20:00.000Z" },
      { id: "ntf1-nv-03", noteId: "ntf1-note-02", version: 1, title: "Ziraat Bankası A.Ş. Görüşme Taslağı", content: "<p>Toplantı ham notları alındı.</p>", contentFormat: "rich_text", changeSummary: "İlk sürüm oluşturuldu", createdById: salesUser, createdAt: "2026-12-03T11:00:00.000Z" },
      { id: "ntf1-nv-04", noteId: "ntf1-note-02", version: 2, title: demoNotes[1].title, content: demoNotes[1].content, contentFormat: "rich_text", changeSummary: "Aksiyon maddeleri ve tarih eklendi", createdById: salesUser, createdAt: "2026-12-05T10:30:00.000Z" },
      { id: "ntf1-nv-05", noteId: "ntf1-note-03", version: 1, title: demoNotes[2].title, content: demoNotes[2].content, contentFormat: "rich_text", changeSummary: "İlk sürüm oluşturuldu", createdById: devUser, createdAt: "2026-12-04T08:45:00.000Z" },
      { id: "ntf1-nv-06", noteId: "ntf1-note-04", version: 1, title: demoNotes[3].title, content: demoNotes[3].content, contentFormat: "rich_text", changeSummary: "Gizli taslak oluşturuldu", createdById: adminUser, createdAt: "2026-12-06T16:00:00.000Z" },
      { id: "ntf1-nv-07", noteId: "ntf1-note-05", version: 1, title: demoNotes[4].title, content: demoNotes[4].content, contentFormat: "rich_text", changeSummary: "İlk sürüm oluşturuldu", createdById: salesUser, createdAt: "2026-12-07T10:15:00.000Z" },
      { id: "ntf1-nv-08", noteId: "ntf1-note-06", version: 1, title: demoNotes[5].title, content: demoNotes[5].content, contentFormat: "rich_text", changeSummary: "İlk sürüm oluşturuldu", createdById: hrUser, createdAt: "2026-11-30T15:00:00.000Z" },
    ]
    for (const v of versions) add("noteVersion", v)

    // 7. Not Paylaşımları (NoteShare) ve Ekleri (NoteAttachment)
    const shares = [
      { id: "ntf1-ns-01", noteId: "ntf1-note-04", targetType: "user", targetId: accUser, permission: "edit", sharedById: adminUser, expiresAt: null, createdAt: "2026-12-06T16:05:00.000Z", updatedAt: "2026-12-06T16:05:00.000Z" },
      { id: "ntf1-ns-02", noteId: "ntf1-note-04", targetType: "user", targetId: hrUser, permission: "view", sharedById: adminUser, expiresAt: null, createdAt: "2026-12-06T16:05:00.000Z", updatedAt: "2026-12-06T16:05:00.000Z" },
      { id: "ntf1-ns-03", noteId: "ntf1-note-04", targetType: "user", targetId: "local-debug-user", permission: "manage", sharedById: adminUser, expiresAt: null, createdAt: "2026-12-06T16:05:00.000Z", updatedAt: "2026-12-06T16:05:00.000Z" },
      { id: "ntf1-ns-04", noteId: "ntf1-note-02", targetType: "department", targetId: "Kreatif & Tasarım", permission: "comment", sharedById: salesUser, expiresAt: null, createdAt: "2026-12-05T10:35:00.000Z", updatedAt: "2026-12-05T10:35:00.000Z" },
    ]
    for (const s of shares) add("noteShare", s)

    const attachments = [
      { id: "ntf1-na-01", noteId: "ntf1-note-02", fileName: "ziraat-2027-q1-brifing-taslak.pdf", fileUrl: "/uploads/ziraat_rapor_taslak.pdf", fileId: null, mimeType: "application/pdf", fileSize: 428512, uploadedById: salesUser, createdAt: "2026-12-05T10:32:00.000Z" },
      { id: "ntf1-na-02", noteId: "ntf1-note-03", fileName: "34SNR808-kis-bakim-formu.pdf", fileUrl: "/uploads/sony_kamera_proforma.pdf", fileId: null, mimeType: "application/pdf", fileSize: 196420, uploadedById: devUser, createdAt: "2026-12-04T08:50:00.000Z" },
    ]
    for (const a of attachments) add("noteAttachment", a)

    // 8. Örnek Görevler (Todo — Aralık 2026: gecikmiş, devam eden, bekleyen, bağımlı/çakışmalı, tamamlanmış, tekrarlı, alt görev)
    const demoTodos = [
      {
        id: "ntf1-todo-01",
        userId: salesUser,
        branchId,
        assigneeId: artUser,
        title: "Ziraat Bankası 2027 Q1 Kampanya Brifing Revizyonu",
        description: "Müşteri görüşmesinde talep edilen görsel revizyonların ve takvim güncellemesinin tamamlanması.",
        priority: "urgent",
        status: "in_progress",
        statusConfigId: "ntf1-st-in-progress",
        sortOrder: 0,
        startDate: "2026-12-02T09:00:00.000Z",
        dueDate: "2026-12-05T17:00:00.000Z", // GECİKMİŞ (Aralık 2026)
        reminderAt: "2026-12-05T12:00:00.000Z",
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 240,
        recordType: cust01 ? "customer" : null,
        recordId: cust01,
        parentId: null,
        sourceNoteId: "ntf1-note-02",
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Kreatif & Tasarım",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-03T11:30:00.000Z",
        updatedAt: "2026-12-07T09:15:00.000Z",
      },
      {
        id: "ntf1-todo-02",
        userId: adminUser,
        branchId,
        assigneeId: devUser,
        title: "34 SNR 808 Kış Lastiği Değişimi ve Soğutucu Kalibrasyonu",
        description: "Sefer öncesi ön sol lastik değişimi ve frigo ünite servis onayı.",
        priority: "high",
        status: "in_progress",
        statusConfigId: "ntf1-st-in-progress",
        sortOrder: 1,
        startDate: "2026-12-08T08:00:00.000Z",
        dueDate: "2026-12-11T16:00:00.000Z",
        reminderAt: "2026-12-10T09:00:00.000Z",
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 180,
        recordType: veh01 ? "vehicle" : null,
        recordId: veh01,
        parentId: null,
        sourceNoteId: "ntf1-note-03",
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Operasyon",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-04T09:00:00.000Z",
        updatedAt: "2026-12-08T07:30:00.000Z",
      },
      {
        id: "ntf1-todo-03",
        userId: adminUser,
        branchId,
        assigneeId: devUser,
        title: "Lastik Tedarikçisinden Montaj Randevusu Onaylama",
        description: "34 SNR 808 için yetkili lastik servisinden sabah randevusu alınması.",
        priority: "medium",
        status: "completed",
        statusConfigId: "ntf1-st-completed",
        sortOrder: 0,
        startDate: "2026-12-07T09:00:00.000Z",
        dueDate: "2026-12-08T12:00:00.000Z",
        reminderAt: null,
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 30,
        recordType: veh01 ? "vehicle" : null,
        recordId: veh01,
        parentId: "ntf1-todo-02", // ALT GÖREV
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Operasyon",
        attachments: "[]",
        completedAt: "2026-12-07T14:15:00.000Z",
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-06T10:00:00.000Z",
        updatedAt: "2026-12-07T14:15:00.000Z",
      },
      {
        id: "ntf1-todo-04",
        userId: adminUser,
        branchId,
        assigneeId: salesUser,
        title: "SFR-2026-601 Sevkiyat Çıkış Onayı ve İrsaliye Kontrolü",
        description: "Araç bakım görevi (ntf1-todo-02) tamamlandığında sevkiyat çıkışı onaylanacak.",
        priority: "high",
        status: "pending",
        statusConfigId: "ntf1-st-pending",
        sortOrder: 0,
        startDate: "2026-12-11T17:00:00.000Z",
        dueDate: "2026-12-13T11:00:00.000Z",
        reminderAt: "2026-12-12T08:30:00.000Z",
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 90,
        recordType: trip01 ? "shipment" : null,
        recordId: trip01,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Operasyon",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-05T13:00:00.000Z",
        updatedAt: "2026-12-07T11:00:00.000Z",
      },
      {
        id: "ntf1-todo-05",
        userId: accUser,
        branchId,
        assigneeId: accUser,
        title: "PO-2026-0911 Tedarikçi Proforma ve İrsaliye Mutabakatı",
        description: "Tedarikçiden güncellenmiş proforma faturası bekleniyor.",
        priority: "medium",
        status: "waiting",
        statusConfigId: "ntf1-st-waiting",
        sortOrder: 0,
        startDate: "2026-12-06T09:00:00.000Z",
        dueDate: "2026-12-14T17:00:00.000Z",
        reminderAt: "2026-12-13T10:00:00.000Z",
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 60,
        recordType: po01 ? "purchase_order" : null,
        recordId: po01,
        parentId: null,
        sourceNoteId: null,
        isWaiting: true,
        waitingReason: "Tedarikçiden revize proforma belge dönüşü bekleniyor",
        waitingSince: "2026-12-06T14:00:00.000Z",
        visibility: "workspace",
        department: "Mali İşler & Finans",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-06T09:00:00.000Z",
        updatedAt: "2026-12-07T16:20:00.000Z",
      },
      {
        id: "ntf1-todo-06",
        userId: salesUser,
        branchId,
        assigneeId: salesUser,
        title: "Otel Rezervasyonu OTL-2026-1001 VIP Karşılama & Oda Kontrolü",
        description: "Aynı sorumlu (Satış) üzerinde sevkiyat göreviyle tarih çakışması bulunan rezervasyon hazırlığı.",
        priority: "high",
        status: "in_review",
        statusConfigId: "ntf1-st-in-review",
        sortOrder: 0,
        startDate: "2026-12-11T10:00:00.000Z", // ÇAKIŞMALI (ntf1-todo-04 ile aynı gün/sorumlu)
        dueDate: "2026-12-12T18:00:00.000Z",
        reminderAt: "2026-12-11T08:00:00.000Z",
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 120,
        recordType: hotel01 ? "hotel_reservation" : null,
        recordId: hotel01,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Satış & İş Geliştirme",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-06T12:00:00.000Z",
        updatedAt: "2026-12-08T08:00:00.000Z",
      },
      {
        id: "ntf1-todo-07",
        userId: accUser,
        branchId,
        assigneeId: accUser,
        title: "Aralık İlk Hafta Hizmet Geliri Tahsilat Kontrolü",
        description: "fin-01 kaydına ait banka hareketi eşleştirmesi ve muhasebe onayı tamamlandı.",
        priority: "medium",
        status: "completed",
        statusConfigId: "ntf1-st-completed",
        sortOrder: 1,
        startDate: "2026-12-01T09:00:00.000Z",
        dueDate: "2026-12-04T17:00:00.000Z",
        reminderAt: null,
        reminderSentAt: null,
        recurrenceRule: null,
        estimatedMinutes: 45,
        recordType: fin01 ? "finance" : null,
        recordId: fin01,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Mali İşler & Finans",
        attachments: "[]",
        completedAt: "2026-12-04T15:10:00.000Z",
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-01T09:00:00.000Z",
        updatedAt: "2026-12-04T15:10:00.000Z",
      },
      {
        id: "ntf1-todo-08",
        userId: adminUser,
        branchId,
        assigneeId: salesUser,
        title: "Haftalık Tur Operasyonu ve Rehber Dağılım Kontrolü",
        description: "Her Pazartesi yaklaşan tur gruplarının araç, rehber ve yolcu listelerinin kontrolü.",
        priority: "medium",
        status: "planned",
        statusConfigId: "ntf1-st-planned",
        sortOrder: 0,
        startDate: "2026-12-14T09:00:00.000Z",
        dueDate: "2026-12-14T15:00:00.000Z",
        reminderAt: "2026-12-14T08:15:00.000Z",
        reminderSentAt: null,
        recurrenceRule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO",
        estimatedMinutes: 60,
        recordType: tour01 ? "tour_booking" : null,
        recordId: tour01,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: "Satış & İş Geliştirme",
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-07T09:00:00.000Z",
        updatedAt: "2026-12-07T09:00:00.000Z",
      },
    ]
    for (const td of demoTodos) add("todo", td)

    // 9. Kontrol Listeleri ve Maddeleri (TaskChecklist + ChecklistItem)
    add("taskChecklist", {
      id: "ntf1-cl-01",
      todoId: "ntf1-todo-02",
      title: "Araç Kış Bakım Kontrol Adımları",
      sortOrder: 0,
      createdById: adminUser,
      createdAt: "2026-12-04T09:05:00.000Z",
      updatedAt: "2026-12-07T14:00:00.000Z",
    })
    add("taskChecklist", {
      id: "ntf1-cl-02",
      todoId: "ntf1-todo-01",
      title: "Müşteri Teslim Kontrol Listesi",
      sortOrder: 0,
      createdById: salesUser,
      createdAt: "2026-12-03T11:35:00.000Z",
      updatedAt: "2026-12-06T10:00:00.000Z",
    })

    const checklistItems = [
      { id: "ntf1-cli-01", checklistId: "ntf1-cl-01", title: "Ön sol kış lastiği siparişi ve randevusu", isCompleted: true, assigneeId: devUser, dueDate: "2026-12-08T12:00:00.000Z", sortOrder: 0, completedAt: "2026-12-07T14:00:00.000Z", completedById: devUser },
      { id: "ntf1-cli-02", checklistId: "ntf1-cl-01", title: "Frigo soğutucu derece kalibrasyon testi", isCompleted: true, assigneeId: devUser, dueDate: "2026-12-09T15:00:00.000Z", sortOrder: 1, completedAt: "2026-12-07T16:10:00.000Z", completedById: devUser },
      { id: "ntf1-cli-03", checklistId: "ntf1-cl-01", title: "Servis teslim tutanağının sisteme yüklenmesi", isCompleted: false, assigneeId: devUser, dueDate: "2026-12-11T15:00:00.000Z", sortOrder: 2, completedAt: null, completedById: null },
      { id: "ntf1-cli-04", checklistId: "ntf1-cl-02", title: "Kampanya ana görsel revizyonu", isCompleted: true, assigneeId: artUser, dueDate: "2026-12-04T15:00:00.000Z", sortOrder: 0, completedAt: "2026-12-04T14:40:00.000Z", completedById: artUser },
      { id: "ntf1-cli-05", checklistId: "ntf1-cl-02", title: "Sosyal medya yayın takvimi güncellemesi", isCompleted: false, assigneeId: artUser, dueDate: "2026-12-05T15:00:00.000Z", sortOrder: 1, completedAt: null, completedById: null },
      { id: "ntf1-cli-06", checklistId: "ntf1-cl-02", title: "Müşteri onay e-postasının gönderilmesi", isCompleted: false, assigneeId: salesUser, dueDate: "2026-12-05T17:00:00.000Z", sortOrder: 2, completedAt: null, completedById: null },
    ]
    for (const cli of checklistItems) {
      add("checklistItem", { ...cli, createdAt: "2026-12-04T09:10:00.000Z", updatedAt: "2026-12-07T14:00:00.000Z" })
    }

    // 10. Görev Bağımlılıkları (TaskDependency)
    add("taskDependency", {
      id: "ntf1-dep-01",
      predecessorTaskId: "ntf1-todo-02",
      successorTaskId: "ntf1-todo-04",
      dependencyType: "finish_to_start",
      lagMinutes: 60,
      createdById: adminUser,
      createdAt: "2026-12-05T13:05:00.000Z",
    })
    add("taskDependency", {
      id: "ntf1-dep-02",
      predecessorTaskId: "ntf1-todo-03",
      successorTaskId: "ntf1-todo-02",
      dependencyType: "start_to_start",
      lagMinutes: 0,
      createdById: adminUser,
      createdAt: "2026-12-06T10:05:00.000Z",
    })

    // 11. Görev Yorumları (TaskComment)
    const comments = [
      { id: "ntf1-cmt-01", todoId: "ntf1-todo-01", userId: salesUser, parentCommentId: null, content: "@melis.sen müşteri tarafı özellikle mobil banner ölçülerini önceliklendirmemizi istedi.", contentFormat: "rich_text", attachmentsJson: "[]", isEdited: false, isDeleted: false, createdAt: "2026-12-05T09:15:00.000Z", updatedAt: "2026-12-05T09:15:00.000Z" },
      { id: "ntf1-cmt-02", todoId: "ntf1-todo-01", userId: artUser, parentCommentId: "ntf1-cmt-01", content: "Revize dosyalar bugün öğleden sonra paylaşım klasörüne yüklenecek.", contentFormat: "rich_text", attachmentsJson: "[]", isEdited: false, isDeleted: false, createdAt: "2026-12-05T10:40:00.000Z", updatedAt: "2026-12-05T10:40:00.000Z" },
      { id: "ntf1-cmt-03", todoId: "ntf1-todo-02", userId: devUser, parentCommentId: null, content: "Soğutucu kalibrasyon raporu temiz çıktı, sadece lastik montajı kaldı.", contentFormat: "rich_text", attachmentsJson: "[]", isEdited: false, isDeleted: false, createdAt: "2026-12-07T16:20:00.000Z", updatedAt: "2026-12-07T16:20:00.000Z" },
    ]
    for (const c of comments) add("taskComment", c)

    // 12. Etiket Bağlantıları (TagLink)
    const tagLinks = [
      { id: "ntf1-tl-01", tagId: "ntf1-tag-11", entityType: "note", entityId: "ntf1-note-01" },
      { id: "ntf1-tl-02", tagId: "ntf1-tag-03", entityType: "note", entityId: "ntf1-note-01" },
      { id: "ntf1-tl-03", tagId: "ntf1-tag-02", entityType: "note", entityId: "ntf1-note-02" },
      { id: "ntf1-tl-04", tagId: "ntf1-tag-06", entityType: "note", entityId: "ntf1-note-02" },
      { id: "ntf1-tl-05", tagId: "ntf1-tag-04", entityType: "note", entityId: "ntf1-note-03" },
      { id: "ntf1-tl-06", tagId: "ntf1-tag-12", entityType: "note", entityId: "ntf1-note-04" },
      { id: "ntf1-tl-07", tagId: "ntf1-tag-10", entityType: "note", entityId: "ntf1-note-05" },
      { id: "ntf1-tl-08", tagId: "ntf1-tag-01", entityType: "todo", entityId: "ntf1-todo-01" },
      { id: "ntf1-tl-09", tagId: "ntf1-tag-02", entityType: "todo", entityId: "ntf1-todo-01" },
      { id: "ntf1-tl-10", tagId: "ntf1-tag-04", entityType: "todo", entityId: "ntf1-todo-02" },
      { id: "ntf1-tl-11", tagId: "ntf1-tag-09", entityType: "todo", entityId: "ntf1-todo-05" },
      { id: "ntf1-tl-12", tagId: "ntf1-tag-10", entityType: "todo", entityId: "ntf1-todo-06" },
    ]
    for (const tl of tagLinks) {
      add("tagLink", { ...tl, createdById: adminUser, createdAt: baseDate })
    }

    // 13. Takipçiler (Follow) & Bahsetmeler (Mention)
    const follows = [
      { id: "ntf1-flw-01", entityType: "note", entityId: "ntf1-note-01", userId: adminUser },
      { id: "ntf1-flw-02", entityType: "note", entityId: "ntf1-note-02", userId: salesUser },
      { id: "ntf1-flw-03", entityType: "note", entityId: "ntf1-note-02", userId: artUser },
      { id: "ntf1-flw-04", entityType: "todo", entityId: "ntf1-todo-01", userId: salesUser },
      { id: "ntf1-flw-05", entityType: "todo", entityId: "ntf1-todo-02", userId: adminUser },
      { id: "ntf1-flw-06", entityType: "todo", entityId: "ntf1-todo-04", userId: salesUser },
    ]
    for (const fl of follows) {
      add("follow", {
        ...fl,
        notifyOnUpdate: true,
        notifyOnComment: true,
        notifyOnStatus: true,
        createdAt: baseDate,
      })
    }

    add("mention", {
      id: "ntf1-mnt-01",
      sourceType: "note",
      sourceId: "ntf1-note-02",
      mentionedUserId: artUser,
      authorUserId: salesUser,
      excerpt: "@melis.sen tarafından revize edilecek yaratıcı brifing 10 Aralık tarihine kadar paylaşılacak.",
      isRead: false,
      readAt: null,
      createdAt: "2026-12-05T10:30:00.000Z",
    })
    add("mention", {
      id: "ntf1-mnt-02",
      sourceType: "task_comment",
      sourceId: "ntf1-cmt-01",
      mentionedUserId: artUser,
      authorUserId: salesUser,
      excerpt: "@melis.sen müşteri tarafı özellikle mobil banner ölçülerini önceliklendirmemizi istedi.",
      isRead: true,
      readAt: "2026-12-05T10:35:00.000Z",
      createdAt: "2026-12-05T09:15:00.000Z",
    })

    // 14. Aktivite Akışı (ActivityEvent)
    const events = [
      { id: "ntf1-act-01", eventType: "NoteCreated", entityType: "note", entityId: "ntf1-note-01", recordType: null, recordId: null, actorUserId: adminUser, actorName: "Sistem Yöneticisi", branchId, title: "Yeni not oluşturuldu: Şube Vardiya ve Evrak Devir Teslim Prosedürü", summary: "Operasyon Standartları klasörüne eklendi.", metadataJson: JSON.stringify({ version: 1 }), visibility: "workspace", isConfidential: false, createdAt: "2026-12-01T09:15:00.000Z" },
      { id: "ntf1-act-02", eventType: "NoteUpdated", entityType: "note", entityId: "ntf1-note-02", recordType: cust01 ? "customer" : null, recordId: cust01, actorUserId: salesUser, actorName: "Burak Çelik", branchId, title: "Not güncellendi (v2): Ziraat Bankası A.Ş. — Aralık 2026 Dönem Değerlendirme Görüşmesi", summary: "Aksiyon maddeleri ve tarih eklendi.", metadataJson: JSON.stringify({ version: 2 }), visibility: "workspace", isConfidential: false, createdAt: "2026-12-05T10:30:00.000Z" },
      { id: "ntf1-act-03", eventType: "TaskCreated", entityType: "todo", entityId: "ntf1-todo-01", recordType: cust01 ? "customer" : null, recordId: cust01, actorUserId: salesUser, actorName: "Burak Çelik", branchId, title: "Yeni görev oluşturuldu: Ziraat Bankası 2027 Q1 Kampanya Brifing Revizyonu", summary: "Görüşme notundan türetildi.", metadataJson: JSON.stringify({ sourceNoteId: "ntf1-note-02" }), visibility: "workspace", isConfidential: false, createdAt: "2026-12-03T11:30:00.000Z" },
      { id: "ntf1-act-04", eventType: "TaskCompleted", entityType: "todo", entityId: "ntf1-todo-07", recordType: fin01 ? "finance" : null, recordId: fin01, actorUserId: accUser, actorName: "Kemal Öztürk", branchId, title: "Görev tamamlandı: Aralık İlk Hafta Hizmet Geliri Tahsilat Kontrolü", summary: "Tahsilat ve muhasebe mutabakatı onaylandı.", metadataJson: JSON.stringify({ status: "completed" }), visibility: "workspace", isConfidential: false, createdAt: "2026-12-04T15:10:00.000Z" },
      { id: "ntf1-act-05", eventType: "TaskDependencyAdded", entityType: "todo", entityId: "ntf1-todo-04", recordType: trip01 ? "shipment" : null, recordId: trip01, actorUserId: adminUser, actorName: "Sistem Yöneticisi", branchId, title: "Görev bağımlılığı eklendi: 34 SNR 808 Kış Bakımı → SFR-2026-601 Sevkiyat Çıkışı", summary: "Bitişte Başla (FS) bağımlılığı tanımlandı.", metadataJson: JSON.stringify({ dependencyType: "finish_to_start" }), visibility: "workspace", isConfidential: false, createdAt: "2026-12-05T13:05:00.000Z" },
      { id: "ntf1-act-06", eventType: "NoteShared", entityType: "note", entityId: "ntf1-note-04", recordType: fin01 ? "finance" : null, recordId: fin01, actorUserId: adminUser, actorName: "Sistem Yöneticisi", branchId, title: "Gizli not paylaşıldı: Yıl Sonu Bütçe & Personel Planlama Notu (Gizli)", summary: "Finans ve İK yetkilileri ile paylaşıldı.", metadataJson: JSON.stringify({ shareCount: 3 }), visibility: "shared", isConfidential: true, createdAt: "2026-12-06T16:05:00.000Z" },
    ]
    for (const ev of events) add("activityEvent", ev)

    notesLog.push("Faz 1 etiket, wiki klasörleri, 8 şablon, 6 kanban durumu ve Aralık 2026 örnek kayıtları işlendi.")

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: notesLog,
    }
  },
}
