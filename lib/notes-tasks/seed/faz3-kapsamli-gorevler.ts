/**
 * Yapılacaklar — Faz 3 Kapsamlı Demo Seed Modülü (78 Görev + Alt Görevler + Kontrol Listeleri
 * + Bağımlılık Zincirleri + Tekrarlayan Seriler + Yorumlar + Kayıtlı Görünümler)
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; mevcut hiçbir kayda (eski görevler, Faz 1 ve Faz 2) dokunmaz.
 * - Tüm ID'ler `ntf3-*` öneki taşır ve tek komutla geri alınabilir.
 * - Mevcut demo müşteri, araç, rezervasyon, sefer, finans, tedarikçi, satın alma, RMA,
 *   Faz 2 notları ve kullanıcı kayıtlarına bağlanır; kopya üretmez.
 * - Tarihler Aralık 2026 dönemine göre kurgulanmıştır (gecikmiş, bugün, yaklaşan, tamamlanmış, çakışmalı).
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

const STATUS_TO_CONFIG: Record<string, string> = {
  pending: "ntf1-st-pending",
  planned: "ntf1-st-planned",
  in_progress: "ntf1-st-in-progress",
  waiting: "ntf1-st-waiting",
  in_review: "ntf1-st-in-review",
  completed: "ntf1-st-completed",
}

type RecordCol =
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

type RecordTypeKey =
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

interface TaskBlueprint {
  idx: number
  title: string
  description: string
  priority: "urgent" | "high" | "medium" | "low"
  status: "pending" | "planned" | "in_progress" | "waiting" | "in_review" | "completed"
  startDay: number // 1..29 Aralık 2026
  dueDay: number // 1..30 Aralık 2026
  dueHour?: number
  creatorSlot: number
  assigneeSlot: number
  department: string
  recordCol: RecordCol
  recordType: RecordTypeKey
  recordIndex: number
  parentIdx?: number // ntf3-todo-XX alt görev bağı
  sourceNoteId?: string | null
  estimatedMinutes: number
  reminderOffsetHours?: number
  dailyUrgentReminder?: boolean
  isWaiting?: boolean
  waitingReason?: string
  recurrence?: {
    seriesKey: string
    frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom"
    interval: number
    byWeekDays?: number[]
    endType: "never" | "until" | "count"
    endDate?: string | null
    maxCount?: number | null
    index?: number
  }
  tagIds: string[]
  visibility?: "private" | "shared" | "role" | "department" | "branch" | "workspace"
}

const TASK_BLUEPRINTS: readonly TaskBlueprint[] = [
  // ══ A. FİLO, ARAÇ SİGORTA, MUAYENE & BAKIM (12 görev: 01..12) ══════════════
  {
    idx: 1,
    title: "34 SNR 808 Kasko ve Trafik Sigortası Poliçe Yenileme",
    description:
      "<p>Aralık ayında süresi dolacak filo aracının kasko ve zorunlu trafik sigortası tekliflerinin karşılaştırılıp poliçe onayının tamamlanması.</p><ul><li>Hasarsızlık indirimi teyit edilecek</li><li>Yeni poliçe PDF olarak araç dosyasına yüklenecek</li></ul>",
    priority: "urgent",
    status: "in_progress",
    startDay: 3,
    dueDay: 6, // GECİKMİŞ
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-11",
    estimatedMinutes: 90,
    reminderOffsetHours: 24,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-04", "ntf1-tag-08"],
  },
  {
    idx: 2,
    title: "34 SNR 808 Sigorta Teklif Karşılaştırma Tablosu Hazırlığı",
    description: "<p>Üç ayrı sigorta acentesinden teminat kapsamı ve muafiyet tutarlarının toplanması.</p>",
    priority: "high",
    status: "completed",
    startDay: 2,
    dueDay: 4,
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 0,
    parentIdx: 1,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-04"],
  },
  {
    idx: 3,
    title: "34 SNR 808 Poliçe Ödeme Talimatı ve Makbuz Arşivleme",
    description: "<p>Seçilen acenteye EFT talimatının finans birimine iletilmesi ve poliçe nüshasının yüklenmesi.</p>",
    priority: "urgent",
    status: "pending",
    startDay: 5,
    dueDay: 7, // GECİKMİŞ
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 0,
    parentIdx: 1,
    estimatedMinutes: 30,
    tagIds: ["ntf1-tag-04", "ntf1-tag-08"],
  },
  {
    idx: 4,
    title: "Filo Kış Bakımı — TÜVTÜRK Periyodik Muayene Randevuları",
    description:
      "<p>Aralık 2026 döneminde muayenesi yaklaşan 4 aracın randevu, egzoz ölçümü ve evrak ön hazırlıklarının planlanması.</p>",
    priority: "high",
    status: "planned",
    startDay: 8,
    dueDay: 14,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-12",
    estimatedMinutes: 120,
    reminderOffsetHours: 12,
    tagIds: ["ntf1-tag-04", "ntf1-tag-03"],
  },
  {
    idx: 5,
    title: "Araç Muayene Öncesi Fren, Far ve İlk Yardım Seti Kontrolü",
    description: "<p>Servis girişinden önce tüm araçlarda zorunlu ekipman ve ışıklandırma kontrolü.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 8,
    dueDay: 11,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 1,
    parentIdx: 4,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-04"],
  },
  {
    idx: 6,
    title: "Egzoz Emisyon Ölçümü ve Borçsuzluk Sorgusu",
    description: "<p>HGS/OGS ve trafik cezası borç kontrolünün tamamlanarak egzoz ölçümünün alınması.</p>",
    priority: "medium",
    status: "completed",
    startDay: 7,
    dueDay: 9,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 1,
    parentIdx: 4,
    estimatedMinutes: 40,
    tagIds: ["ntf1-tag-04"],
  },
  {
    idx: 7,
    title: "Soğuk Zincir Frigo Araç Sensör Kalibrasyon Sertifikası",
    description:
      "<p>Gıda ve çiçek sevkiyatlarında kullanılan frigo aracın sıcaklık sensör doğrulama raporu alınacak.</p>",
    priority: "high",
    status: "waiting",
    startDay: 10,
    dueDay: 15,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 2,
    estimatedMinutes: 75,
    isWaiting: true,
    waitingReason: "Yetkili kalibrasyon servisi test cihazı randevusu bekleniyor",
    tagIds: ["ntf1-tag-04", "ntf1-tag-03"],
  },
  {
    idx: 8,
    title: "Haftalık Filo Yakıt Tüketimi ve Kilometre Denetimi",
    description:
      "<p>Her Cuma akaryakıt istasyon fişleri ile GPS kilometre kayıtlarının çapraz kontrolü yapılır.</p>",
    priority: "medium",
    status: "planned",
    startDay: 11,
    dueDay: 11,
    dueHour: 16,
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 3,
    estimatedMinutes: 60,
    reminderOffsetHours: 3,
    recurrence: {
      seriesKey: "filo-haftalik-yakit",
      frequency: "weekly",
      interval: 1,
      byWeekDays: [5],
      endType: "until",
      endDate: "2027-03-31",
      index: 3,
    },
    tagIds: ["ntf1-tag-04", "ntf1-tag-08"],
  },
  {
    idx: 9,
    title: "Kış Lastiği ve Kar Zinciri Envanter Sayımı",
    description: "<p>Depodaki yedek kış lastikleri ile zincir setlerinin plakaya göre eşleştirilmesi.</p>",
    priority: "medium",
    status: "completed",
    startDay: 1,
    dueDay: 3,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 4,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-04"],
  },
  {
    idx: 10,
    title: "Araç GPS Takip Cihazı Sinyal Kesintisi İncelemesi",
    description: "<p>Son 48 saatte kesik sinyal veren aracın SIM kart ve anten bağlantısının kontrol edilmesi.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 6,
    dueDay: 8, // BUGÜN
    dueHour: 17,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 5,
    estimatedMinutes: 60,
    reminderOffsetHours: 2,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-04", "ntf1-tag-07"],
  },
  {
    idx: 11,
    title: "Aylık Filo Sigorta ve Muayene Bitiş Tarihi Taraması",
    description:
      "<p>Her ayın 15'inde önümüzdeki 45 gün içinde poliçe veya muayenesi dolacak tüm araçlar raporlanır.</p>",
    priority: "high",
    status: "planned",
    startDay: 15,
    dueDay: 15,
    dueHour: 14,
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Filo & Operasyon",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 6,
    estimatedMinutes: 45,
    reminderOffsetHours: 24,
    recurrence: {
      seriesKey: "filo-aylik-police-tarama",
      frequency: "monthly",
      interval: 1,
      endType: "never",
      index: 12,
    },
    tagIds: ["ntf1-tag-04", "ntf1-tag-05"],
  },
  {
    idx: 12,
    title: "Yıllık Filo Trafik & Kasko Çerçeve Anlaşması Yenileme",
    description: "<p>Tüm filo araçları için yıllık toplu sigorta çerçeve tekliflerinin yönetime sunulması.</p>",
    priority: "high",
    status: "planned",
    startDay: 21,
    dueDay: 28,
    creatorSlot: 0,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "lojistikVehicle",
    recordType: "vehicle",
    recordIndex: 7,
    estimatedMinutes: 180,
    recurrence: {
      seriesKey: "filo-yillik-cerceve",
      frequency: "yearly",
      interval: 1,
      endType: "count",
      maxCount: 5,
      index: 1,
    },
    tagIds: ["ntf1-tag-04", "ntf1-tag-05", "ntf1-tag-08"],
  },

  // ══ B. FATURA, TAHSİLAT & FİNANS MUTABAKATI (10 görev: 13..22) ══════════════
  {
    idx: 13,
    title: "Vadesi Geçen Kurumsal Fatura Tahsilat Araması — 1. Grup",
    description:
      "<p>Kasım sonu vadesi dolan 4 kurumsal fatura için cari hesap ekstrelerinin gönderilmesi ve ödeme tarihi teyidi.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 2,
    dueDay: 5, // GECİKMİŞ
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-25",
    estimatedMinutes: 90,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-08"],
  },
  {
    idx: 14,
    title: "Aralık Dönemi BA/BS ve Cari Hesap Mutabakat Mektupları",
    description: "<p>Aktif müşteri ve tedarikçilerle yıl sonu bakiye mutabakatlarının toplanması.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 7,
    dueDay: 18,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-26",
    estimatedMinutes: 240,
    reminderOffsetHours: 24,
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 15,
    title: "Müşteri Mutabakat Formlarının E-Posta Gönderimi",
    description: "<p>Top 25 müşteri için cari ekstre ve mutabakat mektuplarının toplu gönderimi.</p>",
    priority: "medium",
    status: "completed",
    startDay: 7,
    dueDay: 9,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 1,
    parentIdx: 14,
    estimatedMinutes: 60,
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 16,
    title: "Tedarikçi Mutabakat Farklarının İncelenmesi",
    description: "<p>Fatura tarih farkı oluşan 3 tedarikçi kaleminin muhasebe fişleriyle eşleştirilmesi.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 10,
    dueDay: 15,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 1,
    parentIdx: 14,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-08", "ntf1-tag-09"],
  },
  {
    idx: 17,
    title: "Dövizli Turizm Faturaları Kur Farkı Kontrolü",
    description: "<p>EUR ve USD bazlı otel/tur faturalarının TCMB kapanış kuruyla kontrol edilip kur farkı faturası hazırlanması.</p>",
    priority: "high",
    status: "in_review",
    startDay: 5,
    dueDay: 9,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 2,
    estimatedMinutes: 75,
    tagIds: ["ntf1-tag-08", "ntf1-tag-10"],
  },
  {
    idx: 18,
    title: "Salı & Cuma Tahsilat Takip ve Banka Eşleştirme",
    description: "<p>Haftada iki kez gelen havale/EFT hareketlerinin açık faturalarla kapatılması.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 8,
    dueDay: 8, // BUGÜN
    dueHour: 15,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 3,
    estimatedMinutes: 45,
    reminderOffsetHours: 2,
    recurrence: {
      seriesKey: "finans-tahsilat-sali-cuma",
      frequency: "custom",
      interval: 1,
      byWeekDays: [2, 5],
      endType: "never",
      index: 9,
    },
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 19,
    title: "POS Komisyon ve Sanal POS Bloke Çözüm Kontrolü",
    description: "<p>Kasım ayı kredi kartı tahsilat komisyon oranlarının banka sözleşmesiyle karşılaştırılması.</p>",
    priority: "low",
    status: "completed",
    startDay: 2,
    dueDay: 4,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 4,
    estimatedMinutes: 50,
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 20,
    title: "Aralık Ayı Personel Masraf Fişleri ve Avans Kapama",
    description: "<p>Saha ve satış ekiplerinin seyahat/yakıt fişlerinin toplanıp onay akışından geçirilmesi.</p>",
    priority: "medium",
    status: "planned",
    startDay: 18,
    dueDay: 24,
    creatorSlot: 5,
    assigneeSlot: 4,
    department: "İnsan Kaynakları",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 5,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 21,
    title: "Aylık Bordro, SGK ve Muhtasar Ön Kontrol Listesi",
    description: "<p>Her ayın 25'inde İK puantaj verilerinin muhasebe bordro taslağıyla eşleştirilmesi.</p>",
    priority: "high",
    status: "planned",
    startDay: 25,
    dueDay: 28,
    creatorSlot: 4,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 6,
    estimatedMinutes: 150,
    reminderOffsetHours: 24,
    recurrence: {
      seriesKey: "finans-aylik-bordro",
      frequency: "monthly",
      interval: 1,
      endType: "never",
      index: 12,
    },
    tagIds: ["ntf1-tag-08"],
  },
  {
    idx: 22,
    title: "Yıl Sonu Nakit Akış Projeksiyonu — Yönetim Onayı",
    description: "<p>Aralık–Ocak dönemine ait kesinleşmiş tahsilat ve tedarikçi ödeme planının genel müdür onayına sunulması.</p>",
    priority: "urgent",
    status: "waiting",
    startDay: 14,
    dueDay: 19,
    creatorSlot: 5,
    assigneeSlot: 0,
    department: "Mali İşler & Finans",
    recordCol: "finance",
    recordType: "finance",
    recordIndex: 7,
    estimatedMinutes: 90,
    isWaiting: true,
    waitingReason: "Cari hesap mutabakatı (ntf3-todo-14) tamamlanmadan kesin bakiye raporu kilitlenemiyor",
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-08", "ntf1-tag-12"],
  },

  // ══ C. OTEL & KONAKLAMA OPERASYONU (9 görev: 23..31) ════════════════════════
  {
    idx: 23,
    title: "VIP Otel Rezervasyonu — Erken Giriş ve Oda Hazırlık Teyidi",
    description:
      "<p>Misafir uçuş saati öne alındığı için otel ön bürosu ile 11:00 erken check-in ve karşılama ikramı teyidi.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 6,
    dueDay: 7, // GECİKMİŞ
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-17",
    estimatedMinutes: 45,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-10", "ntf1-tag-02"],
  },
  {
    idx: 24,
    title: "Grup Konaklama Oda Listesi (Rooming List) Kesinleştirme",
    description: "<p>32 kişilik kurumsal toplantı grubunun tek/çift kişilik oda dağılımının otele gönderilmesi.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 7,
    dueDay: 11,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-18",
    estimatedMinutes: 90,
    reminderOffsetHours: 12,
    tagIds: ["ntf1-tag-10", "ntf1-tag-02"],
  },
  {
    idx: 25,
    title: "Otel Check-Out ve Ekstra Harcama Fatura Kontrolü",
    description: "<p>Çıkış yapan kurumsal grubun minibar ve toplantı salonu ekstra hesaplarının voucher ile karşılaştırılması.</p>",
    priority: "medium",
    status: "pending",
    startDay: 12,
    dueDay: 13,
    creatorSlot: 1,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 1,
    estimatedMinutes: 60,
    isWaiting: true,
    waitingReason: "Oda listesi ve giriş teyidi (ntf3-todo-24) tamamlandıktan sonra check-out mutabakatı açılacak",
    tagIds: ["ntf1-tag-10", "ntf1-tag-08"],
  },
  {
    idx: 26,
    title: "Yılbaşı Otel Kontenjan ve İptal Politikası Teyidi",
    description: "<p>28 Aralık – 3 Ocak dönemindeki blok odaların son isim bildirim tarihinin otel satış müdürlüğü ile netleştirilmesi.</p>",
    priority: "high",
    status: "planned",
    startDay: 10,
    dueDay: 15,
    creatorSlot: 0,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 2,
    estimatedMinutes: 60,
    reminderOffsetHours: 24,
    tagIds: ["ntf1-tag-10", "ntf1-tag-05"],
  },
  {
    idx: 27,
    title: "Havalimanı–Otel VIP Transfer Aracı Eşleştirme",
    description: "<p>Özel karşılama isteyen misafirler için şoför iletişim bilgisi ve uçuş takip kodunun iletilmesi.</p>",
    priority: "high",
    status: "in_review",
    startDay: 8,
    dueDay: 9,
    creatorSlot: 1,
    assigneeSlot: 2,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 3,
    estimatedMinutes: 40,
    tagIds: ["ntf1-tag-10", "ntf1-tag-03"],
  },
  {
    idx: 28,
    title: "Balayı Paketi Oda Süsleme ve Restoran Rezervasyonu",
    description: "<p>Deniz manzaralı oda yükseltme talebi ve ilk akşam a la carte rezervasyonunun teyit edilmesi.</p>",
    priority: "medium",
    status: "completed",
    startDay: 3,
    dueDay: 5,
    creatorSlot: 1,
    assigneeSlot: 6,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 4,
    estimatedMinutes: 35,
    tagIds: ["ntf1-tag-10", "ntf1-tag-02"],
  },
  {
    idx: 29,
    title: "Geç Çıkış (Late Check-Out) Talebi Otel Onayı",
    description: "<p>Akşam uçuşu olan misafir için saat 16:00 çıkış izni ve ek ücret muafiyeti görüşmesi.</p>",
    priority: "medium",
    status: "pending",
    startDay: 14,
    dueDay: 16,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 5,
    estimatedMinutes: 30,
    tagIds: ["ntf1-tag-10"],
  },
  {
    idx: 30,
    title: "Otel Misafir Memnuniyet Şikayeti — Oda Değişim Takibi",
    description: "<p>Isıtma sorunu bildiren misafirin üst kategori odaya geçişinin ve telafi ikramının kontrolü.</p>",
    priority: "urgent",
    status: "completed",
    startDay: 4,
    dueDay: 4,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 6,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-07", "ntf1-tag-10"],
  },
  {
    idx: 31,
    title: "Aralık İkinci Yarı Otel Voucher Belgelerinin Misafirlere Gönderimi",
    description: "<p>15–31 Aralık girişli tüm onaylı rezervasyonların PDF voucher belgelerinin kontrol edilip paylaşılması.</p>",
    priority: "medium",
    status: "planned",
    startDay: 11,
    dueDay: 14,
    creatorSlot: 1,
    assigneeSlot: 6,
    department: "Turizm Operasyon",
    recordCol: "turizmHotelReservation",
    recordType: "hotel_reservation",
    recordIndex: 7,
    estimatedMinutes: 75,
    tagIds: ["ntf1-tag-10"],
  },

  // ══ D. ARAÇ KİRALAMA (RENT-A-CAR — 9 görev: 32..40) ════════════════════════
  {
    idx: 32,
    title: "İstanbul Havalimanı Rent-a-Car Sabah Teslimat Hazırlığı",
    description: "<p>Saat 08:30 uçuşuyla gelecek müşteri için araç temizlik, yakıt ve sözleşme evrakı hazırlığı.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 7,
    dueDay: 8, // BUGÜN
    dueHour: 11,
    creatorSlot: 1,
    assigneeSlot: 2,
    department: "Turizm Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-15",
    estimatedMinutes: 60,
    reminderOffsetHours: 2,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-10", "ntf1-tag-04"],
  },
  {
    idx: 33,
    title: "Kiralama İade Aracı Hasar Fotoğraf Raporu Doğrulaması",
    description: "<p>İade alınan aracın ön tampon çizik tespit tutanağı ile teslim öncesi fotoğraflarının karşılaştırılması.</p>",
    priority: "high",
    status: "in_review",
    startDay: 5,
    dueDay: 6, // GECİKMİŞ
    creatorSlot: 2,
    assigneeSlot: 0,
    department: "Filo & Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-16",
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-04", "ntf1-tag-07"],
  },
  {
    idx: 34,
    title: "Kiralama Provizyon ve Depozito İade Onayı",
    description: "<p>Hasarsız iade doğrulandıktan sonra kredi kartı bloke çözüm talebinin bankaya iletilmesi.</p>",
    priority: "high",
    status: "waiting",
    startDay: 6,
    dueDay: 10,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 1,
    estimatedMinutes: 30,
    isWaiting: true,
    waitingReason: "Hasar fotoğraf raporu doğrulaması (ntf3-todo-33) onaylanmadan depozito çözülemez",
    tagIds: ["ntf1-tag-08", "ntf1-tag-10"],
  },
  {
    idx: 35,
    title: "Kurumsal Uzun Dönem Araç Kiralama Uzatma Sözleşmesi",
    description: "<p>6 aylık sözleşmesi Aralık sonunda bitecek 3 araç için yeni dönem fiyat teklifi ve ek protokol.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 9,
    dueDay: 16,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Satış & İş Geliştirme",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 2,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-05", "ntf1-tag-10"],
  },
  {
    idx: 36,
    title: "Çocuk Koltuğu, Kış Ekipmanı ve HGS Bakiye Kontrolü",
    description: "<p>Hafta sonu kiralama çıkışları için talep edilen ek ekipmanların araç bagajlarına yerleştirilmesi.</p>",
    priority: "medium",
    status: "planned",
    startDay: 11,
    dueDay: 12,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 3,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-04", "ntf1-tag-10"],
  },
  {
    idx: 37,
    title: "Günlük Kiralama Teslim/İade Çizelgesi Sabah Kontrolü",
    description: "<p>Her sabah 08:30'da gün içi tüm kiralama çıkış ve dönüş saatlerinin ofis ekibiyle teyidi.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 8,
    dueDay: 8, // BUGÜN
    dueHour: 10,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Turizm Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 4,
    estimatedMinutes: 30,
    reminderOffsetHours: 1,
    recurrence: {
      seriesKey: "rent-gunluk-sabah-kontrol",
      frequency: "daily",
      interval: 1,
      endType: "until",
      endDate: "2027-01-31",
      index: 8,
    },
    tagIds: ["ntf1-tag-03", "ntf1-tag-10"],
  },
  {
    idx: 38,
    title: "Kiralama Sözleşmesi Ehliyet ve Ek Sürücü Evrak Doğrulaması",
    description: "<p>Yabancı uyruklu müşterinin uluslararası sürücü belgesi ve pasaport görsellerinin dosyalanması.</p>",
    priority: "medium",
    status: "completed",
    startDay: 2,
    dueDay: 3,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 5,
    estimatedMinutes: 25,
    tagIds: ["ntf1-tag-10", "ntf1-tag-05"],
  },
  {
    idx: 39,
    title: "HGS Geçiş Ücretlerinin Kapanan Kiralamalara Yansıtılması",
    description: "<p>Karayolları geçiş kayıtlarının iade edilen sözleşmelere faturalandırılması.</p>",
    priority: "low",
    status: "pending",
    startDay: 15,
    dueDay: 19,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 6,
    estimatedMinutes: 60,
    tagIds: ["ntf1-tag-08", "ntf1-tag-10"],
  },
  {
    idx: 40,
    title: "Yılbaşı Haftası Rent-a-Car Filo Doluluk ve Yedek Araç Planı",
    description: "<p>24–31 Aralık tarihlerindeki yüksek talep için şubeler arası araç kaydırma planı hazırlanması.</p>",
    priority: "high",
    status: "planned",
    startDay: 15,
    dueDay: 21,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Filo & Operasyon",
    recordCol: "turizmRentReservation",
    recordType: "rent_reservation",
    recordIndex: 7,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-04", "ntf1-tag-10"],
  },

  // ══ E. TUR OPERASYONU (8 görev: 41..48) ════════════════════════════════════
  {
    idx: 41,
    title: "Kapadokya Kültür Turu — Rehber, Otobüs ve Otel Koordinasyonu",
    description:
      "<p>18 Aralık hareketli 24 kişilik kültür turunun tüm saha hazırlıklarının uçtan uca tamamlanması.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 8,
    dueDay: 17,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-19",
    estimatedMinutes: 150,
    reminderOffsetHours: 24,
    tagIds: ["ntf1-tag-10", "ntf1-tag-03"],
  },
  {
    idx: 42,
    title: "Kapadokya Turu Kokartlı Rehber Görevlendirme Onayı",
    description: "<p>İngilizce/Türkçe kokartlı rehber sözleşmesi ve günlük harcırah teyidi.</p>",
    priority: "high",
    status: "completed",
    startDay: 8,
    dueDay: 10,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 0,
    parentIdx: 41,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-10"],
  },
  {
    idx: 43,
    title: "Müze Giriş Biletleri ve Balon Uçuş Ön Rezervasyonu",
    description: "<p>Göreme Açık Hava Müzesi grup bileti ve hava durumuna bağlı balon uçuş listesi teyidi.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 10,
    dueDay: 14,
    creatorSlot: 1,
    assigneeSlot: 6,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 0,
    parentIdx: 41,
    estimatedMinutes: 60,
    tagIds: ["ntf1-tag-10"],
  },
  {
    idx: 44,
    title: "Yolcu Sağlık, Alerji ve Diyet Listesinin Restoranlara İletimi",
    description: "<p>Grup içindeki özel menü taleplerinin öğle/akşam restoranlarıyla paylaşılması.</p>",
    priority: "medium",
    status: "pending",
    startDay: 13,
    dueDay: 16,
    creatorSlot: 1,
    assigneeSlot: 6,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 0,
    parentIdx: 41,
    estimatedMinutes: 35,
    tagIds: ["ntf1-tag-10", "ntf1-tag-02"],
  },
  {
    idx: 45,
    title: "İstanbul Boğaz & Tarihi Yarımada Günübirlik Tur Hareket Kontrolü",
    description: "<p>Sabah toplanma noktası, araç plakası ve katılımcı SMS bilgilendirmesinin tamamlanması.</p>",
    priority: "high",
    status: "in_review",
    startDay: 7,
    dueDay: 8, // BUGÜN
    dueHour: 16,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 1,
    estimatedMinutes: 50,
    tagIds: ["ntf1-tag-10", "ntf1-tag-03"],
  },
  {
    idx: 46,
    title: "Tamamlanan Pamukkale Turu Sonrası Memnuniyet Anketi Değerlendirmesi",
    description: "<p>Dönüş anketlerinin incelenip rehber ve otel değerlendirme puanlarının arşive işlenmesi.</p>",
    priority: "low",
    status: "completed",
    startDay: 3,
    dueDay: 6,
    creatorSlot: 6,
    assigneeSlot: 6,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 2,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-10", "ntf1-tag-02"],
  },
  {
    idx: 47,
    title: "Uludağ Kış Turu Kar Lastiği ve Kayak Ekipmanı Tedarik Anlaşması",
    description: "<p>Aralık son hafta kayak turları için partner ekipman kiralama mağazası ile indirim protokolü.</p>",
    priority: "medium",
    status: "planned",
    startDay: 14,
    dueDay: 22,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Turizm Operasyon",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 3,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-10", "ntf1-tag-05"],
  },
  {
    idx: 48,
    title: "Tur Broşür ve Dijital Afiş Revizyonu (Aralık Kampanyası)",
    description: "<p>Güncel yılbaşı tur fiyat listesi ve erken rezervasyon görsellerinin kreatif ekipten alınması.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 6,
    dueDay: 10,
    creatorSlot: 1,
    assigneeSlot: 3,
    department: "Kreatif & Tasarım",
    recordCol: "turizmTourBooking",
    recordType: "tour_booking",
    recordIndex: 4,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-10"],
  },

  // ══ F. TEDARİKÇİ, SATIN ALMA & SEVKİYAT (12 görev: 49..60) ═════════════════
  {
    idx: 49,
    title: "Tedarikçi Satın Alma Siparişi (PO) Teslim Tarihi Teyidi",
    description: "<p>Hollanda çiçek ithalat siparişinin gümrük varış ve soğuk depo teslim saatlerinin netleştirilmesi.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 4,
    dueDay: 6, // GECİKMİŞ
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-29",
    estimatedMinutes: 60,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-09", "ntf1-tag-03"],
  },
  {
    idx: 50,
    title: "Soğuk Depo Mal Kabul ve Kalite Kontrol Tutanak Girişi",
    description: "<p>Tedarikçiden inen partinin sıcaklık, adet ve kırık/fire oranının ölçülerek sisteme işlenmesi.</p>",
    priority: "high",
    status: "waiting",
    startDay: 7,
    dueDay: 11,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 0,
    estimatedMinutes: 90,
    isWaiting: true,
    waitingReason: "PO teslim tarihi ve gümrük çıkış teyidi (ntf3-todo-49) bekleniyor",
    tagIds: ["ntf1-tag-09", "ntf1-tag-03"],
  },
  {
    idx: 51,
    title: "Ambalaj Tedarikçisi Yılbaşı Ek Sipariş Fiyat Karşılaştırması",
    description: "<p>Özel kutu ve kurdele stokları için 2 tedarikçiden teslim süresi ve birim fiyat güncellemesi alınması.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 7,
    dueDay: 10,
    creatorSlot: 0,
    assigneeSlot: 1,
    department: "Satın Alma & Lojistik",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 3,
    sourceNoteId: "ntf2-note-31",
    estimatedMinutes: 75,
    tagIds: ["ntf1-tag-09"],
  },
  {
    idx: 52,
    title: "Yalova Çiçek Üreticisi Haftalık Taze Ürün Sevkiyat Teyidi",
    description: "<p>Her Pazartesi ve Perşembe sabahı üretici depo çıkış listesinin kontrol edilmesi.</p>",
    priority: "medium",
    status: "planned",
    startDay: 10,
    dueDay: 10,
    dueHour: 12,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 1,
    estimatedMinutes: 40,
    reminderOffsetHours: 3,
    recurrence: {
      seriesKey: "lojistik-yalova-pzt-per",
      frequency: "custom",
      interval: 1,
      byWeekDays: [1, 4],
      endType: "until",
      endDate: "2027-02-28",
      index: 6,
    },
    tagIds: ["ntf1-tag-09", "ntf1-tag-03"],
  },
  {
    idx: 53,
    title: "Cam Vazo ve Aksesuar Tedarikçisi Kırık Parti Tazmin Talebi",
    description: "<p>Son sevkiyatta hasarlı gelen 18 adet ürünün fotoğraf ve tutanakla tedarikçiye bildirilmesi.</p>",
    priority: "high",
    status: "in_review",
    startDay: 3,
    dueDay: 7, // GECİKMİŞ
    creatorSlot: 2,
    assigneeSlot: 5,
    department: "Satın Alma & Lojistik",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 2,
    estimatedMinutes: 60,
    tagIds: ["ntf1-tag-07", "ntf1-tag-09"],
  },
  {
    idx: 54,
    title: "Ankara Şube Sevkiyat Seferi Rota ve İrsaliye Hazırlığı",
    description: "<p>Sefer öncesi sevk irsaliyelerinin, soğutucu derece ayarının ve teslimat sırasının kontrolü.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 8,
    dueDay: 9,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-21",
    estimatedMinutes: 80,
    reminderOffsetHours: 4,
    tagIds: ["ntf1-tag-03", "ntf1-tag-04"],
  },
  {
    idx: 55,
    title: "İzmir Şube Seferi Teslimat Tutanaklarının Sisteme Yüklenmesi",
    description: "<p>Şoförden gelen imzalı teslim irsaliyelerinin taranıp ilgili sefer kaydına eklenmesi.</p>",
    priority: "low",
    status: "completed",
    startDay: 2,
    dueDay: 4,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 2,
    estimatedMinutes: 35,
    tagIds: ["ntf1-tag-03"],
  },
  {
    idx: 56,
    title: "Bursa Seferi Gece Yükleme Vardiya Çizelgesi Onayı",
    description: "<p>Depo yükleme personeli ve sürücü dinlenme sürelerinin mevzuata uygun planlanması.</p>",
    priority: "medium",
    status: "planned",
    startDay: 15,
    dueDay: 18,
    creatorSlot: 0,
    assigneeSlot: 4,
    department: "Operasyon",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 3,
    estimatedMinutes: 60,
    tagIds: ["ntf1-tag-03"],
  },
  {
    idx: 57,
    title: "2027 Tedarikçi Performans Değerlendirme ve Sözleşme Yenileme",
    description: "<p>Zamanında teslimat ve kalite göstergelerine göre ana tedarikçilerin yıllık değerlendirme toplantısı.</p>",
    priority: "medium",
    status: "planned",
    startDay: 18,
    dueDay: 27,
    creatorSlot: 0,
    assigneeSlot: 0,
    department: "Satın Alma & Lojistik",
    recordCol: "supplier",
    recordType: "supplier",
    recordIndex: 0,
    estimatedMinutes: 180,
    tagIds: ["ntf1-tag-05", "ntf1-tag-09"],
  },
  {
    idx: 58,
    title: "PO-02 Fatura ve Mal Kabul Miktar Uyuşmazlığı Düzeltmesi",
    description: "<p>İrsaliyede eksik gözüken 40 koli ambalaj için tedarikçiden iade/fark faturası alınması.</p>",
    priority: "high",
    status: "pending",
    startDay: 9,
    dueDay: 12,
    creatorSlot: 5,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 1,
    estimatedMinutes: 50,
    tagIds: ["ntf1-tag-08", "ntf1-tag-09"],
  },
  {
    idx: 59,
    title: "Soğuk Depo Sıcaklık Alarm Eşik Testi ve Yedek Jeneratör Kontrolü",
    description: "<p>Kış fırtınalarına karşı jeneratör yakıt seviyesi ve otomatik devreye girme testi.</p>",
    priority: "high",
    status: "completed",
    startDay: 1,
    dueDay: 3,
    creatorSlot: 2,
    assigneeSlot: 2,
    department: "Operasyon",
    recordCol: "lojistikPurchaseOrder",
    recordType: "purchase_order",
    recordIndex: 2,
    estimatedMinutes: 70,
    tagIds: ["ntf1-tag-03"],
  },
  {
    idx: 60,
    title: "Yılbaşı Öncesi Ekspres Kurye ve Ek Araç Tedarik Planı",
    description: "<p>28–31 Aralık yoğunluğu için ek kiralık panelvan ve bölge dağıtım sürücülerinin netleştirilmesi.</p>",
    priority: "urgent",
    status: "planned",
    startDay: 16,
    dueDay: 22,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Satın Alma & Lojistik",
    recordCol: "lojistikShipmentTrip",
    recordType: "shipment",
    recordIndex: 0,
    estimatedMinutes: 120,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-03", "ntf1-tag-04"],
  },

  // ══ G. MÜŞTERİ İLİŞKİLERİ, SİPARİŞ & İADE/RMA (10 görev: 61..70) ═══════════
  {
    idx: 61,
    title: "Ziraat Bankası 2027 Dijital Kampanya Görsel Seti Teslimi",
    description:
      "<p>Görüşme notunda belirlenen ana kampanya konsepti ve mobil banner setlerinin müşteri onayına sunulması.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 8,
    dueDay: 14,
    creatorSlot: 1,
    assigneeSlot: 3,
    department: "Kreatif & Tasarım",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-01",
    estimatedMinutes: 240,
    reminderOffsetHours: 24,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-02"],
  },
  {
    idx: 62,
    title: "Ana Kampanya Konsept Sunumu Taslak Hazırlığı",
    description: "<p>3 alternatif yaratıcı yönün marka kılavuzuna göre hazırlanması.</p>",
    priority: "high",
    status: "completed",
    startDay: 8,
    dueDay: 10,
    creatorSlot: 3,
    assigneeSlot: 3,
    department: "Kreatif & Tasarım",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 0,
    parentIdx: 61,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-02"],
  },
  {
    idx: 63,
    title: "Mobil Arayüz Banner Seti ve Metin Uyarlaması",
    description: "<p>iOS/Android ekran ölçülerine uygun banner varyantları ve onaylı metinlerin yerleştirilmesi.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 10,
    dueDay: 13,
    creatorSlot: 3,
    assigneeSlot: 6,
    department: "Kreatif & Tasarım",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 0,
    parentIdx: 61,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-02"],
  },
  {
    idx: 64,
    title: "Müşteri Hukuk Onayı ve Final Dosya Paketleme",
    description: "<p>Onay sonrası baskı/dijital master dosyaların müşteri portalına yüklenmesi.</p>",
    priority: "medium",
    status: "pending",
    startDay: 13,
    dueDay: 14,
    creatorSlot: 1,
    assigneeSlot: 3,
    department: "Kreatif & Tasarım",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 0,
    parentIdx: 61,
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-02", "ntf1-tag-05"],
  },
  {
    idx: 65,
    title: "Çiçek Sepeti Yılbaşı Webhook Kuyruk ve Vardiya Hazırlık Testi",
    description: "<p>Aralık son haftası sipariş artışına karşı entegrasyon kuyruk izleme ve paketleme masası testi.</p>",
    priority: "high",
    status: "in_progress",
    startDay: 7,
    dueDay: 12,
    creatorSlot: 1,
    assigneeSlot: 2,
    department: "Bilgi Teknolojileri",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 1,
    sourceNoteId: "ntf2-note-02",
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-02", "ntf1-tag-03"],
  },
  {
    idx: 66,
    title: "RMA-001 İade Ürünü Teknik İnceleme ve Kalite Raporu",
    description: "<p>Müşteriden iade gelen ürünün hasar nedeninin belirlenip değişim/iade kararının yazılması.</p>",
    priority: "urgent",
    status: "in_progress",
    startDay: 4,
    dueDay: 6, // GECİKMİŞ
    creatorSlot: 1,
    assigneeSlot: 2,
    department: "Operasyon",
    recordCol: "returnRmaRecord",
    recordType: "rma",
    recordIndex: 0,
    sourceNoteId: "ntf2-note-33",
    estimatedMinutes: 60,
    dailyUrgentReminder: true,
    tagIds: ["ntf1-tag-01", "ntf1-tag-07"],
  },
  {
    idx: 67,
    title: "RMA-001 Müşteri Değişim Sevkiyatı ve Kredi Notu Onayı",
    description: "<p>Teknik inceleme raporu tamamlandıktan sonra yeni ürün sevkiyatı veya cari mahsup işlemi.</p>",
    priority: "high",
    status: "waiting",
    startDay: 7,
    dueDay: 11,
    creatorSlot: 1,
    assigneeSlot: 5,
    department: "Mali İşler & Finans",
    recordCol: "returnRmaRecord",
    recordType: "rma",
    recordIndex: 0,
    estimatedMinutes: 45,
    isWaiting: true,
    waitingReason: "Teknik inceleme raporu (ntf3-todo-66) tamamlanmadan değişim/mahsup onaylanamaz",
    tagIds: ["ntf1-tag-07", "ntf1-tag-08"],
  },
  {
    idx: 68,
    title: "RMA-002 Eksik Aksesuar Tamamlama ve Müşteri Geri Dönüşü",
    description: "<p>Eksik parça nedeniyle açılan iade talebinde yedek aksesuarın kargolanıp takip kodunun paylaşılması.</p>",
    priority: "medium",
    status: "completed",
    startDay: 2,
    dueDay: 5,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Satış & İş Geliştirme",
    recordCol: "returnRmaRecord",
    recordType: "rma",
    recordIndex: 1,
    estimatedMinutes: 40,
    tagIds: ["ntf1-tag-07", "ntf1-tag-02"],
  },
  {
    idx: 69,
    title: "Kurumsal Sipariş Teslimat Teyidi ve Memnuniyet Araması",
    description: "<p>Büyük hacimli siparişin şubelere sorunsuz ulaştığının müşteri yetkilisi ile teyidi.</p>",
    priority: "medium",
    status: "in_review",
    startDay: 8,
    dueDay: 10,
    creatorSlot: 1,
    assigneeSlot: 1,
    department: "Satış & İş Geliştirme",
    recordCol: "order",
    recordType: "order",
    recordIndex: 0,
    estimatedMinutes: 35,
    tagIds: ["ntf1-tag-02", "ntf1-tag-03"],
  },
  {
    idx: 70,
    title: "2027 Yıllık Hizmet Sözleşmesi Yenileme Teklifi Hazırlığı",
    description: "<p>Aralık sonunda süresi bitecek kurumsal hesap için yeni dönem kapsam ve fiyat teklifinin hazırlanması.</p>",
    priority: "high",
    status: "planned",
    startDay: 15,
    dueDay: 23,
    creatorSlot: 0,
    assigneeSlot: 1,
    department: "Satış & İş Geliştirme",
    recordCol: "customer",
    recordType: "customer",
    recordIndex: 2,
    sourceNoteId: "ntf2-note-03",
    estimatedMinutes: 150,
    tagIds: ["ntf1-tag-02", "ntf1-tag-05"],
  },

  // ══ H. İÇ YÖNETİM, İK, BT & WİKİ KAYNAKLI GÖREVLER (8 görev: 71..78) ═══════
  {
    idx: 71,
    title: "Haftalık Yönetim Kurulu Durum Raporu Derlemesi",
    description: "<p>Her Pazartesi sabahı departman yöneticilerinin özet notlarının tek yönetim sunumunda toplanması.</p>",
    priority: "high",
    status: "planned",
    startDay: 14,
    dueDay: 14,
    dueHour: 11,
    creatorSlot: 0,
    assigneeSlot: 0,
    department: "Yönetim",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    sourceNoteId: "ntf2-note-40",
    estimatedMinutes: 60,
    reminderOffsetHours: 3,
    recurrence: {
      seriesKey: "yonetim-haftalik-rapor",
      frequency: "weekly",
      interval: 1,
      byWeekDays: [1],
      endType: "never",
      index: 48,
    },
    tagIds: ["ntf1-tag-06"],
  },
  {
    idx: 72,
    title: "Yeni Başlayan Operasyon Personeli Oryantasyon Planı",
    description: "<p>Aralık ayında ekibe katılan iki çalışma arkadaşının ERP yetki, ekipman ve eğitim planının tamamlanması.</p>",
    priority: "medium",
    status: "in_progress",
    startDay: 6,
    dueDay: 12,
    creatorSlot: 4,
    assigneeSlot: 4,
    department: "İnsan Kaynakları",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-11"],
  },
  {
    idx: 73,
    title: "ERP Kullanıcı Hesabı, Rol ve E-Posta Aktivasyonu",
    description: "<p>Yeni personel için şube yetkilerinin tanımlanması ve giriş bilgilerinin teslimi.</p>",
    priority: "medium",
    status: "completed",
    startDay: 6,
    dueDay: 7,
    creatorSlot: 4,
    assigneeSlot: 2,
    department: "Bilgi Teknolojileri",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    parentIdx: 72,
    estimatedMinutes: 30,
    tagIds: ["ntf1-tag-11"],
  },
  {
    idx: 74,
    title: "KVKK Aydınlatma Metni ve Gizlilik Taahhütname İmzaları",
    description: "<p>Özlük dosyası zorunlu belgelerinin imzalatılıp İK arşivine eklenmesi.</p>",
    priority: "medium",
    status: "pending",
    startDay: 8,
    dueDay: 11,
    creatorSlot: 4,
    assigneeSlot: 4,
    department: "İnsan Kaynakları",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    parentIdx: 72,
    estimatedMinutes: 30,
    tagIds: ["ntf1-tag-11", "ntf1-tag-05"],
  },
  {
    idx: 75,
    title: "Aylık Veritabanı Yedekleme ve Geri Dönüş Doğrulama Testi",
    description: "<p>Otomatik yedeklerin bütünlük kontrolü ve test ortamında açılış doğrulaması.</p>",
    priority: "high",
    status: "planned",
    startDay: 20,
    dueDay: 20,
    dueHour: 15,
    creatorSlot: 0,
    assigneeSlot: 2,
    department: "Bilgi Teknolojileri",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    estimatedMinutes: 90,
    reminderOffsetHours: 12,
    recurrence: {
      seriesKey: "bt-aylik-yedek-test",
      frequency: "monthly",
      interval: 1,
      endType: "count",
      maxCount: 12,
      index: 12,
    },
    tagIds: ["ntf1-tag-03", "ntf1-tag-11"],
  },
  {
    idx: 76,
    title: "2027 Yıllık İzin ve Nöbet Çizelgesi Departman Onayları",
    description: "<p>Tüm şube yöneticilerinden Q1 izin taleplerinin toplanıp çakışmaların giderilmesi.</p>",
    priority: "low",
    status: "pending",
    startDay: 16,
    dueDay: 26,
    creatorSlot: 4,
    assigneeSlot: 4,
    department: "İnsan Kaynakları",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    estimatedMinutes: 90,
    tagIds: ["ntf1-tag-06"],
  },
  {
    idx: 77,
    title: "Şube Vardiya Devir Prosedürü Wiki Güncellemesi",
    description: "<p>Kış dönemi acil durum iletişim numaraları ve depo kilit prosedürünün wiki belgesine eklenmesi.</p>",
    priority: "low",
    status: "completed",
    startDay: 1,
    dueDay: 4,
    creatorSlot: 0,
    assigneeSlot: 6,
    department: "Operasyon",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    sourceNoteId: "ntf2-note-36",
    estimatedMinutes: 45,
    tagIds: ["ntf1-tag-11"],
  },
  {
    idx: 78,
    title: "Yıl Sonu Arşiv ve Fiziksel Evrak İmha/Saklama Kontrolü",
    description: "<p>Saklama süresi dolan eski kargo fişlerinin ayrılması ve kritik sözleşmelerin taranması.</p>",
    priority: "medium",
    status: "planned",
    startDay: 22,
    dueDay: 29,
    creatorSlot: 0,
    assigneeSlot: 4,
    department: "Yönetim",
    recordCol: null,
    recordType: null,
    recordIndex: 0,
    estimatedMinutes: 120,
    tagIds: ["ntf1-tag-05", "ntf1-tag-11"],
  },
]

interface ChecklistSeedSpec {
  todoIdx: number
  title: string
  items: Array<{ title: string; done: boolean }>
}

const CHECKLIST_SPECS: readonly ChecklistSeedSpec[] = [
  {
    todoIdx: 1,
    title: "Poliçe Yenileme Evrakları",
    items: [
      { title: "Mevcut poliçe hasarsızlık belgesi indirildi", done: true },
      { title: "3 acenteden karşılaştırmalı teklif toplandı", done: true },
      { title: "Yönetim teminat onayı alındı", done: false },
      { title: "Yeni poliçe araç dosyasına yüklendi", done: false },
    ],
  },
  {
    todoIdx: 4,
    title: "Muayene Öncesi Araç Hazırlığı",
    items: [
      { title: "TÜVTÜRK istasyon randevuları alındı", done: true },
      { title: "Trafik seti ve yangın tüpü son kullanma tarihleri kontrol edildi", done: true },
      { title: "Far ayarı ve fren testi tamamlandı", done: false },
      { title: "Ruhsat ve sigorta belgeleri torpidoya konuldu", done: false },
    ],
  },
  {
    todoIdx: 10,
    title: "GPS Arıza Kontrol Adımları",
    items: [
      { title: "SIM kart veri paketi aktifliği doğrulandı", done: true },
      { title: "Araç içi anten bağlantısı fiziksel kontrol edilecek", done: false },
      { title: "15 dakikalık sürüşte canlı konum testi yapılacak", done: false },
    ],
  },
  {
    todoIdx: 13,
    title: "Tahsilat Arama Takibi",
    items: [
      { title: "Güncel cari ekstreler PDF olarak hazırlandı", done: true },
      { title: "Finans sorumluları telefonla arandı", done: true },
      { title: "Ödeme taahhüt tarihleri nota işlendi", done: false },
    ],
  },
  {
    todoIdx: 14,
    title: "Yıl Sonu Mutabakat Adımları",
    items: [
      { title: "Müşteri bakiye listesi çıkarıldı", done: true },
      { title: "Tedarikçi bakiye listesi çıkarıldı", done: true },
      { title: "İmzalı/e-postalı onaylar arşivlendi", done: false },
      { title: "Fark bulunan kalemler düzeltme fişine alındı", done: false },
    ],
  },
  {
    todoIdx: 23,
    title: "VIP Otel Karşılama Kontrolü",
    items: [
      { title: "Erken giriş onayı ön bürodan yazılı alındı", done: true },
      { title: "Oda içi karşılama notu ve ikram siparişi verildi", done: false },
      { title: "Misafir iletişim bilgisi transfer şoförüne iletildi", done: false },
    ],
  },
  {
    todoIdx: 24,
    title: "Grup Oda Listesi Kontrolü",
    items: [
      { title: "Katılımcı pasaport/kimlik isim eşleşmesi yapıldı", done: true },
      { title: "Sigara içilmeyen ve yan yana oda istekleri işaretlendi", done: true },
      { title: "Otel satış ekibinden son konfirmasyon bekleniyor", done: false },
    ],
  },
  {
    todoIdx: 32,
    title: "Havalimanı Teslimat Hazırlığı",
    items: [
      { title: "Araç iç-dış detaylı temizlik tamamlandı", done: true },
      { title: "Yakıt deposu tam dolum fişi alındı", done: true },
      { title: "Kiralama sözleşmesi ve teslim fotoğrafları hazırlandı", done: false },
    ],
  },
  {
    todoIdx: 32,
    title: "Müşteri Evrak Kontrolü",
    items: [
      { title: "Sürücü belgesi geçerlilik tarihi kontrol edildi", done: true },
      { title: "Kredi kartı provizyon limiti doğrulandı", done: false },
    ],
  },
  {
    todoIdx: 41,
    title: "Kapadokya Turu Hareket Paketi",
    items: [
      { title: "Tur aracı D2 yetki belgesi ve şoför evrakları tamam", done: true },
      { title: "Rehber kokart ve acenta tabelası teslim edildi", done: true },
      { title: "Yolcu koltuk planı ve iletişim listesi basıldı", done: false },
      { title: "Otel oda blokajı son kez teyit edildi", done: false },
    ],
  },
  {
    todoIdx: 49,
    title: "İthalat PO Gümrük & Teslimat Kontrolü",
    items: [
      { title: "Konşimento ve fatura gümrük müşavirine iletildi", done: true },
      { title: "Bitki sağlık sertifikası doğrulandı", done: true },
      { title: "Soğuk depo iniş rampası saat rezervasyonu yapıldı", done: false },
    ],
  },
  {
    todoIdx: 54,
    title: "Sevkiyat Çıkış Kontrol Listesi",
    items: [
      { title: "e-İrsaliye belgeleri oluşturuldu", done: true },
      { title: "Frigo kasa ön soğutma +4°C seviyesine getirildi", done: true },
      { title: "Koli barkod okutma ve yükleme tamamlandı", done: false },
    ],
  },
  {
    todoIdx: 61,
    title: "Kampanya Teslimat Paketi",
    items: [
      { title: "Ana görsel PSD ve baskı PDF hazır", done: true },
      { title: "Mobil banner 6 farklı ölçüye uyarlandı", done: false },
      { title: "Müşteri marka ekibi final onayı alındı", done: false },
    ],
  },
  {
    todoIdx: 65,
    title: "Yılbaşı Entegrasyon Yük Testi",
    items: [
      { title: "Webhook yeniden deneme kuyruğu doğrulandı", done: true },
      { title: "Barkod yazıcı yedek cihazları bağlandı", done: true },
      { title: "Ek paketleme masası vardiya listesi onaylandı", done: false },
    ],
  },
  {
    todoIdx: 66,
    title: "RMA Teknik İnceleme Adımları",
    items: [
      { title: "Kargo kutusu açılış videosu kaydedildi", done: true },
      { title: "Seri numarası ve garanti süresi doğrulandı", done: true },
      { title: "Teknik rapor müdür onayına sunuldu", done: false },
    ],
  },
  {
    todoIdx: 72,
    title: "Oryantasyon İlk Hafta",
    items: [
      { title: "Bilgisayar ve telefon zimmet tutanağı imzalandı", done: true },
      { title: "ERP temel ekran eğitimi tamamlandı", done: true },
      { title: "Departman çalışma prosedürleri okundu", done: false },
    ],
  },
]

interface DependencySeedSpec {
  predecessorIdx: number
  successorIdx: number
  type: "finish_to_start" | "start_to_start" | "finish_to_finish" | "start_to_finish"
  lagMinutes: number
}

const DEPENDENCY_SPECS: readonly DependencySeedSpec[] = [
  // 5 adet açık öncül → engelli (blocked) ardıl FS zinciri (canlı engelleme & otomatik engel kaldırma testi için)
  { predecessorIdx: 14, successorIdx: 22, type: "finish_to_start", lagMinutes: 60 },
  { predecessorIdx: 24, successorIdx: 25, type: "finish_to_start", lagMinutes: 120 },
  { predecessorIdx: 33, successorIdx: 34, type: "finish_to_start", lagMinutes: 30 },
  { predecessorIdx: 49, successorIdx: 50, type: "finish_to_start", lagMinutes: 60 },
  { predecessorIdx: 66, successorIdx: 67, type: "finish_to_start", lagMinutes: 0 },
  // Diğer bağımlılık türleri (SS, FF, SF + tamamlanmış FS)
  { predecessorIdx: 2, successorIdx: 3, type: "finish_to_start", lagMinutes: 0 },
  { predecessorIdx: 4, successorIdx: 7, type: "start_to_start", lagMinutes: 120 },
  { predecessorIdx: 62, successorIdx: 63, type: "finish_to_start", lagMinutes: 0 },
  { predecessorIdx: 63, successorIdx: 64, type: "finish_to_finish", lagMinutes: 60 },
  { predecessorIdx: 42, successorIdx: 43, type: "start_to_finish", lagMinutes: 0 },
]

interface CommentSeedSpec {
  todoIdx: number
  authorSlot: number
  content: string
  day: number
  hour: number
  replyToPrev?: boolean
  mentionHandle?: string
}

const COMMENT_SPECS: readonly CommentSeedSpec[] = [
  { todoIdx: 1, authorSlot: 5, content: "Üç acenteden teklifler geldi, hasarsızlık kademesinde en uygun teminatı A acentesi sundu. @admin onayınıza sunuyorum.", day: 5, hour: 11, mentionHandle: "admin" },
  { todoIdx: 1, authorSlot: 0, content: "Teminat kapsamı uygun görünüyor, ödeme talimatını bugün çıkaralım.", day: 5, hour: 14, replyToPrev: true },
  { todoIdx: 4, authorSlot: 2, content: "34 SNR 808 ve 34 ERT 412 için 12 Aralık sabah randevusu kesinleştirildi.", day: 8, hour: 9 },
  { todoIdx: 7, authorSlot: 2, content: "Kalibrasyon firması perşembe sabahı mobil ekip göndereceğini bildirdi.", day: 7, hour: 16 },
  { todoIdx: 10, authorSlot: 2, content: "SIM kart aktif, sorun büyük olasılıkla torpido altı anten kablosunda. Akşam araç garaja dönünce bakacağım.", day: 8, hour: 10 },
  { todoIdx: 13, authorSlot: 5, content: "İki müşteri cuma günü ödeme sözü verdi; diğer ikisi için @burak.celik satış temsilcisi desteği rica ediyorum.", day: 5, hour: 15, mentionHandle: "burak.celik" },
  { todoIdx: 13, authorSlot: 1, content: "Müşteri mali işler sorumlusuyla görüştüm, pazartesi sabahı dekont paylaşacaklar.", day: 6, hour: 10, replyToPrev: true },
  { todoIdx: 14, authorSlot: 5, content: "25 müşteriden 19'u mutabakat onayını döndü, 3 tedarikçi fark kaydı inceleniyor.", day: 8, hour: 11 },
  { todoIdx: 22, authorSlot: 0, content: "Mutabakat görevi kapandığında nakit akış tablosunu yönetim toplantısına alalım.", day: 8, hour: 12 },
  { todoIdx: 23, authorSlot: 1, content: "Otel ön büro müdürü erken girişi onayladı, karşılama sepeti için yazılı teyit bekleniyor.", day: 7, hour: 14 },
  { todoIdx: 24, authorSlot: 1, content: "Son 2 katılımcının pasaport bilgisi geldi, güncel listeyi birazdan yüklüyorum.", day: 8, hour: 9 },
  { todoIdx: 32, authorSlot: 2, content: "Araç yıkamadan çıktı, kış lastiği basınçları ve HGS bakiyesi kontrol edildi.", day: 8, hour: 8 },
  { todoIdx: 33, authorSlot: 2, content: "Teslim öncesi fotoğraflarda tamponda iz görünmüyor; ekspertiz notu eklendi. @admin incelemenize hazır.", day: 6, hour: 13, mentionHandle: "admin" },
  { todoIdx: 34, authorSlot: 5, content: "Hasar incelemesi sonuçlanır sonuçlanmaz provizyon iptalini göndereceğim.", day: 7, hour: 10 },
  { todoIdx: 41, authorSlot: 1, content: "Rehber ataması tamamlandı, müze biletleri için @selin.kaya gruptan TC listesini derliyor.", day: 8, hour: 10, mentionHandle: "selin.kaya" },
  { todoIdx: 41, authorSlot: 6, content: "Liste tamamlandı, bugün öğleden sonra toplu bilet alımını yapıyorum.", day: 8, hour: 11, replyToPrev: true },
  { todoIdx: 49, authorSlot: 2, content: "Gümrük müşaviri akşam 19:00 çıkış öngörüyor; depo ekibini bilgilendirdim.", day: 6, hour: 15 },
  { todoIdx: 50, authorSlot: 2, content: "Parti depoya iner inmez kalite kontrol listesini tamamlayıp sisteme işleyeceğiz.", day: 7, hour: 9 },
  { todoIdx: 54, authorSlot: 2, content: "Ankara irsaliyeleri kesildi, araç saat 06:00 yükleme rampasında olacak.", day: 8, hour: 13 },
  { todoIdx: 61, authorSlot: 3, content: "Ana konsept onaylandı, şimdi mobil banner uyarlamalarına geçiyoruz. @selin.kaya metinleri kontrol edebilir misin?", day: 8, hour: 10, mentionHandle: "selin.kaya" },
  { todoIdx: 61, authorSlot: 6, content: "Kısa başlık varyantlarını ekledim, hukuk uyarısı alt satırda yer alıyor.", day: 8, hour: 12, replyToPrev: true },
  { todoIdx: 65, authorSlot: 2, content: "Webhook kuyruğu 500 eşzamanlı istek altında gecikmesiz çalıştı.", day: 8, hour: 11 },
  { todoIdx: 66, authorSlot: 2, content: "Cihaz kutu açılışında taşıma kaynaklı kırık tespit edildi, rapor taslağı hazır.", day: 6, hour: 16 },
  { todoIdx: 67, authorSlot: 5, content: "Teknik rapor onaylanınca aynı gün yeni sevkiyat irsaliyesi açılacak.", day: 7, hour: 11 },
  { todoIdx: 72, authorSlot: 4, content: "ERP hesapları açıldı, yarın sabah operasyon standartları eğitimi yapılacak.", day: 8, hour: 9 },
]

export const faz3ComprehensiveTasksSeedModule: LogisticsSeedModule = {
  moduleKey: "gorevler_faz3_kapsamli_demo_gorevleri",
  phase: 3,
  seededIdPrefixes: ["ntf3-"],
  seededIdsByCollection: {
    todo: [],
    taskChecklist: [],
    checklistItem: [],
    taskDependency: [],
    taskComment: [],
    tagLink: [],
    follow: [],
    mention: [],
    activityEvent: [],
    taskSavedView: [],
  },
  rollback(db) {
    const cols = [
      "todo",
      "taskChecklist",
      "checklistItem",
      "taskDependency",
      "taskComment",
      "tagLink",
      "follow",
      "mention",
      "activityEvent",
      "taskSavedView",
    ]
    const removed: Record<string, number> = {}
    for (const col of cols) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith("ntf3-"))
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
    const existingNoteIds = new Set(
      (Array.isArray(db.note) ? db.note : []).map((n: any) => String(n?.id ?? ""))
    )

    const findUser = (preferredId: string, fallbackIdx = 0) =>
      users.find((u) => u.id === preferredId)?.id ??
      users[fallbackIdx % Math.max(1, users.length)]?.id ??
      "user-admin"

    // 0:admin, 1:sales, 2:developer/ops, 3:art-director, 4:hr, 5:accountant, 6:copywriter
    const userPool = [
      findUser("user-admin", 0),
      findUser("user-sales", 1),
      findUser("user-developer", 2),
      findUser("user-art-director", 3),
      findUser("user-hr", 4),
      findUser("user-accountant", 5),
      findUser("user-copywriter", 6),
    ]
    const adminId = userPool[0]
    const debugUserId = users.find((u) => u.id === "local-debug-user")?.id ?? null

    const pad2 = (n: number) => String(n).padStart(2, "0")
    const pad3 = (n: number) => String(n).padStart(3, "0")
    const todoIdOf = (idx: number) => `ntf3-todo-${pad2(idx)}`

    let tlSeq = 1
    let flwSeq = 1
    let actSeq = 1

    const sortByStatusCounter: Record<string, number> = {}

    // 1. 78 adet Görev (Todo)
    for (const bp of TASK_BLUEPRINTS) {
      const id = todoIdOf(bp.idx)
      const creatorId = userPool[bp.creatorSlot % userPool.length]
      const assigneeId = userPool[bp.assigneeSlot % userPool.length]

      const targetRecord = bp.recordCol ? pickFrom(db, bp.recordCol, bp.recordIndex) : null
      const recordType = targetRecord ? bp.recordType : null
      const recordId = targetRecord ? targetRecord.id : null

      const startDay = Math.max(1, Math.min(28, bp.startDay))
      const dueDay = Math.max(startDay, Math.min(30, bp.dueDay))
      const dueHour = bp.dueHour ?? 17

      const startDate = `2026-12-${pad2(startDay)}T09:00:00.000Z`
      const dueDate = `2026-12-${pad2(dueDay)}T${pad2(dueHour)}:00:00.000Z`
      const createdDay = Math.max(1, Math.min(8, startDay))
      const createdAt = `2026-12-${pad2(createdDay)}T08:${pad2((bp.idx * 5) % 55)}:00.000Z`
      const updatedAt = `2026-12-${pad2(Math.min(8, Math.max(createdDay, dueDay <= 8 ? dueDay : 8)))}T${pad2(10 + (bp.idx % 7))}:${pad2((bp.idx * 7) % 55)}:00.000Z`

      const completedAt =
        bp.status === "completed"
          ? `2026-12-${pad2(Math.min(8, dueDay))}T${pad2(Math.max(11, dueHour - 1))}:20:00.000Z`
          : null

      const reminderAt = bp.reminderOffsetHours
        ? new Date(new Date(dueDate).getTime() - bp.reminderOffsetHours * 3600 * 1000).toISOString()
        : null

      const recurrenceRule = bp.recurrence
        ? JSON.stringify({
            frequency: bp.recurrence.frequency,
            interval: bp.recurrence.interval,
            ...(bp.recurrence.byWeekDays ? { byWeekDays: bp.recurrence.byWeekDays } : {}),
            endType: bp.recurrence.endType,
            ...(bp.recurrence.endDate ? { endDate: bp.recurrence.endDate } : {}),
            ...(bp.recurrence.maxCount ? { maxCount: bp.recurrence.maxCount } : {}),
          })
        : null

      const validSourceNoteId =
        bp.sourceNoteId && existingNoteIds.has(bp.sourceNoteId) ? bp.sourceNoteId : null

      const statusSortOrder = (sortByStatusCounter[bp.status] ?? 0) + 10
      sortByStatusCounter[bp.status] = statusSortOrder + 1

      add("todo", {
        id,
        userId: creatorId,
        branchId,
        assigneeId,
        title: bp.title,
        description: bp.description,
        priority: bp.priority,
        status: bp.status,
        statusConfigId: STATUS_TO_CONFIG[bp.status] ?? "ntf1-st-pending",
        sortOrder: statusSortOrder,
        startDate,
        dueDate,
        reminderAt,
        reminderSentAt: null,
        recurrenceRule,
        recurrenceSeriesId: bp.recurrence ? `ntf3-series-${bp.recurrence.seriesKey}` : null,
        recurrenceEndDate: bp.recurrence?.endDate ? `${bp.recurrence.endDate}T23:59:59.000Z` : null,
        recurrenceMaxCount: bp.recurrence?.maxCount ?? null,
        recurrenceIndex: bp.recurrence?.index ?? 0,
        recurrenceSpawnedNextId: null,
        dailyUrgentReminder: Boolean(bp.dailyUrgentReminder),
        lastUrgentRemindedAt: null,
        estimatedMinutes: bp.estimatedMinutes,
        recordType,
        recordId,
        parentId: bp.parentIdx ? todoIdOf(bp.parentIdx) : null,
        sourceNoteId: validSourceNoteId,
        isWaiting: Boolean(bp.isWaiting),
        waitingReason: bp.waitingReason ?? null,
        waitingSince: bp.isWaiting ? createdAt : null,
        visibility: bp.visibility ?? "workspace",
        department: bp.department,
        attachments: "[]",
        completedAt,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt,
        updatedAt,
      })

      // Etiket bağlantıları
      for (const tagId of bp.tagIds) {
        add("tagLink", {
          id: `ntf3-tl-${pad3(tlSeq++)}`,
          tagId,
          entityType: "todo",
          entityId: id,
          createdById: creatorId,
          createdAt,
        })
      }

      // Takipçiler (sorumlu + kritik görevlerde yönetici/oluşturan)
      const followerIds = new Set<string>([assigneeId])
      if (bp.priority === "urgent" || bp.priority === "high") {
        followerIds.add(creatorId)
        if (bp.idx % 3 === 0) followerIds.add(adminId)
      }
      for (const uid of followerIds) {
        add("follow", {
          id: `ntf3-flw-${pad3(flwSeq++)}`,
          entityType: "todo",
          entityId: id,
          userId: uid,
          notifyOnUpdate: true,
          notifyOnComment: true,
          notifyOnStatus: true,
          createdAt,
        })
      }

      // Öne çıkan 14 görev için aktivite kaydı
      if (bp.idx <= 14) {
        const actorName = users.find((u) => u.id === creatorId)?.fullName ?? "Kullanıcı"
        add("activityEvent", {
          id: `ntf3-act-${pad3(actSeq++)}`,
          eventType: bp.status === "completed" ? "TaskCompleted" : "TaskCreated",
          entityType: "todo",
          entityId: id,
          recordType,
          recordId,
          actorUserId: creatorId,
          actorName,
          branchId,
          title: `${bp.status === "completed" ? "Görev tamamlandı" : "Yeni görev oluşturuldu"}: ${bp.title}`,
          summary: bp.waitingReason || `${bp.department} — öncelik: ${bp.priority}`,
          metadataJson: JSON.stringify({
            status: bp.status,
            priority: bp.priority,
            sourceNoteId: validSourceNoteId,
          }),
          visibility: bp.visibility ?? "workspace",
          isConfidential: false,
          createdAt: updatedAt,
        })
      }
    }

    // 2. Kontrol Listeleri ve Maddeleri (16 TaskChecklist + 52 ChecklistItem)
    let clSeq = 1
    let cliSeq = 1
    const todoMap = new Map(TASK_BLUEPRINTS.map((b) => [b.idx, b]))
    for (const spec of CHECKLIST_SPECS) {
      const parentBp = todoMap.get(spec.todoIdx)
      if (!parentBp) continue
      const clId = `ntf3-cl-${pad2(clSeq++)}`
      const ownerId = userPool[parentBp.creatorSlot % userPool.length]
      const assigneeId = userPool[parentBp.assigneeSlot % userPool.length]
      const baseTime = `2026-12-${pad2(Math.min(8, parentBp.startDay))}T09:30:00.000Z`

      add("taskChecklist", {
        id: clId,
        todoId: todoIdOf(spec.todoIdx),
        title: spec.title,
        sortOrder: clSeq - 2,
        createdById: ownerId,
        createdAt: baseTime,
        updatedAt: baseTime,
      })

      spec.items.forEach((item, iIdx) => {
        add("checklistItem", {
          id: `ntf3-cli-${pad3(cliSeq++)}`,
          checklistId: clId,
          title: item.title,
          isCompleted: item.done,
          assigneeId,
          dueDate: `2026-12-${pad2(Math.min(28, parentBp.dueDay))}T16:00:00.000Z`,
          sortOrder: iIdx,
          completedAt: item.done ? "2026-12-07T15:00:00.000Z" : null,
          completedById: item.done ? assigneeId : null,
          createdAt: baseTime,
          updatedAt: baseTime,
        })
      })
    }

    // 3. Bağımlılık Zincirleri (10 TaskDependency — 4 türün tamamı + 5 engellenmiş ardıl)
    let depSeq = 1
    for (const dep of DEPENDENCY_SPECS) {
      add("taskDependency", {
        id: `ntf3-dep-${pad2(depSeq++)}`,
        predecessorTaskId: todoIdOf(dep.predecessorIdx),
        successorTaskId: todoIdOf(dep.successorIdx),
        dependencyType: dep.type,
        lagMinutes: dep.lagMinutes,
        createdById: adminId,
        createdAt: "2026-12-06T10:00:00.000Z",
      })
    }

    // 4. Görev Yorumları ve @Bahsetmeler (25 TaskComment + Mention)
    let cmtSeq = 1
    let mntSeq = 1
    let lastCmtId: string | null = null
    for (const cm of COMMENT_SPECS) {
      const cmtId = `ntf3-cmt-${pad3(cmtSeq++)}`
      const authorId = userPool[cm.authorSlot % userPool.length]
      const ts = `2026-12-${pad2(cm.day)}T${pad2(cm.hour)}:15:00.000Z`

      add("taskComment", {
        id: cmtId,
        todoId: todoIdOf(cm.todoIdx),
        userId: authorId,
        parentCommentId: cm.replyToPrev ? lastCmtId : null,
        content: cm.content,
        contentFormat: "rich_text",
        attachmentsJson: "[]",
        isEdited: false,
        isDeleted: false,
        createdAt: ts,
        updatedAt: ts,
      })

      if (cm.mentionHandle) {
        const mentioned = users.find(
          (u) => String(u.username || "").toLowerCase() === cm.mentionHandle!.toLowerCase()
        )
        if (mentioned && mentioned.id !== authorId) {
          add("mention", {
            id: `ntf3-mnt-${pad3(mntSeq++)}`,
            sourceType: "task_comment",
            sourceId: cmtId,
            mentionedUserId: mentioned.id,
            authorUserId: authorId,
            excerpt: cm.content,
            isRead: cm.day < 7,
            readAt: cm.day < 7 ? ts : null,
            createdAt: ts,
          })
        }
      }

      lastCmtId = cmtId
    }

    // 5. Kayıtlı Kişisel Görünümler (TaskSavedView — admin ve local-debug-user için)
    const viewOwnerIds = Array.from(new Set([adminId, ...(debugUserId ? [debugUserId] : [])]))
    let viewSeq = 1
    for (const ownerId of viewOwnerIds) {
      const savedViews = [
        {
          name: "Acil ve Geciken İşler",
          viewMode: "list",
          filters: { overdueOnly: true },
          groupBy: "priority",
          sortBy: "dueDate",
          sortDir: "asc",
          isDefault: false,
        },
        {
          name: "Filo & Operasyon Panosu",
          viewMode: "kanban",
          filters: { tagId: "ntf1-tag-04" },
          groupBy: "status",
          sortBy: "priority",
          sortDir: "desc",
          isDefault: false,
        },
        {
          name: "Aralık Takvim Planı",
          viewMode: "calendar",
          filters: {},
          groupBy: "none",
          sortBy: "dueDate",
          sortDir: "asc",
          isDefault: false,
        },
      ]
      for (const sv of savedViews) {
        add("taskSavedView", {
          id: `ntf3-view-${pad2(viewSeq++)}`,
          userId: ownerId,
          name: sv.name,
          viewMode: sv.viewMode,
          filtersJson: JSON.stringify(sv.filters),
          groupBy: sv.groupBy,
          sortBy: sv.sortBy,
          sortDir: sv.sortDir,
          isDefault: sv.isDefault,
          isPersonal: true,
          createdAt: "2026-12-01T08:30:00.000Z",
          updatedAt: "2026-12-01T08:30:00.000Z",
        })
      }
    }

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: [
        "78 adet Faz 3 demo görevi (toplam 86 görev), 14 alt görev, 16 kontrol listesi, 10 bağımlılık (5 engelli zincir), 10 tekrarlayan seri, 25 yorum ve kayıtlı görünümler işlendi.",
      ],
    }
  },
}
