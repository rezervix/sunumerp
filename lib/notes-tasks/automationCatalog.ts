/**
 * Otomasyon Motoru — Saf (İstemci + Sunucu) Tetikleyici, Koşul, Değişken ve Aksiyon Kataloğu
 *
 * Sihirbaz arayüzünün elle JSON yazmadan kural oluşturabilmesi ve sunucu tarafının
 * aynı şablon değişkenlerini / doğrulamaları paylaşması için tek kaynak.
 */

import type {
  AutomationActionType,
  AutomationConditionOperator,
  AutomationTriggerType,
} from "./types"

export interface TriggerCatalogItem {
  type: AutomationTriggerType
  category: "record" | "time" | "task"
  categoryLabel: string
  label: string
  description: string
  recordType: string | null
  variables: Array<{ key: string; label: string; sample: string }>
  conditionFields: Array<{
    field: string
    label: string
    valueType: "string" | "number" | "boolean"
    hint?: string
  }>
  samplePayload: Record<string, unknown>
}

export const AUTOMATION_TRIGGER_CATALOG: readonly TriggerCatalogItem[] = [
  {
    type: "rent_handover_damage",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Araç Teslim/İade Formunda Hasar İşaretlendi",
    description: "Rent-a-Car iade kontrolünde yeni hasar tespit edildiğinde tetiklenir.",
    recordType: "rent_reservation",
    variables: [
      { key: "reservationNo", label: "Rezervasyon No", sample: "RNT-2026-1002" },
      { key: "vehiclePlate", label: "Araç Plakası", sample: "34 SNR 808" },
      { key: "customerName", label: "Müşteri Adı", sample: "Ahmet Yılmaz" },
      { key: "damageCostTry", label: "Tahmini Hasar (TRY)", sample: "14500" },
      { key: "formNo", label: "Form No", sample: "TRF-2026-0412" },
    ],
    conditionFields: [
      { field: "hasNewDamage", label: "Yeni Hasar Var", valueType: "boolean", hint: "true" },
      { field: "damageCostTry", label: "Tahmini Hasar Tutarı (TRY)", valueType: "number", hint: "5000" },
      { field: "sendToMaintenance", label: "Servise Yönlendirildi", valueType: "boolean", hint: "true" },
    ],
    samplePayload: {
      reservationNo: "RNT-2026-1002",
      vehiclePlate: "34 SNR 808",
      customerName: "Ahmet Yılmaz",
      hasNewDamage: true,
      damageCostTry: 14500,
      sendToMaintenance: true,
      formNo: "TRF-2026-0412",
      recordCode: "RNT-2026-1002",
      recordTitle: "Araç Kiralama RNT-2026-1002",
    },
  },
  {
    type: "finance_overdue",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Fatura / Tahsilat Vadesi Geçti",
    description: "Ödenmemiş gelir/fatura kaydının vadesi geçtiğinde zamanlayıcı taramasıyla tetiklenir.",
    recordType: "finance",
    variables: [
      { key: "recordCode", label: "Fatura / Kayıt Kodu", sample: "FIN-2026-0041" },
      { key: "customerName", label: "Cari / Müşteri", sample: "Ziraat Bankası A.Ş." },
      { key: "amount", label: "Tutar (TRY)", sample: "84500" },
      { key: "daysOverdue", label: "Gecikme (Gün)", sample: "7" },
    ],
    conditionFields: [
      { field: "amount", label: "Fatura Tutarı (TRY)", valueType: "number", hint: "10000" },
      { field: "daysOverdue", label: "Gecikme Günü", valueType: "number", hint: "3" },
      { field: "type", label: "Kayıt Tipi", valueType: "string", hint: "income" },
    ],
    samplePayload: {
      recordCode: "FIN-2026-0041",
      recordTitle: "Kurumsal Hizmet Faturası #0041",
      customerName: "Ziraat Bankası A.Ş.",
      amount: 84500,
      daysOverdue: 7,
      type: "income",
    },
  },
  {
    type: "hotel_checkout_incomplete",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Otel Rezervasyonu Check-Out Eksik / Açık Bakiye",
    description: "Çıkış tarihi geçen veya açık bakiyeyle/eksik temizlikle check-out yapılan rezervasyonlarda tetiklenir.",
    recordType: "hotel_reservation",
    variables: [
      { key: "reservationNo", label: "Rezervasyon No", sample: "OTL-2026-1004" },
      { key: "roomNumber", label: "Oda No", sample: "402" },
      { key: "balanceDueTry", label: "Açık Bakiye (TRY)", sample: "4200" },
      { key: "guestName", label: "Misafir Adı", sample: "Mehmet Kaya" },
    ],
    conditionFields: [
      { field: "balanceDueTry", label: "Açık Bakiye (TRY)", valueType: "number", hint: "0" },
      { field: "missingCheckout", label: "Check-Out Yapılmamış", valueType: "boolean", hint: "true" },
    ],
    samplePayload: {
      reservationNo: "OTL-2026-1004",
      recordCode: "OTL-2026-1004",
      recordTitle: "Otel Rezervasyonu OTL-2026-1004",
      roomNumber: "402",
      balanceDueTry: 4200,
      guestName: "Mehmet Kaya",
      missingCheckout: true,
    },
  },
  {
    type: "rma_approved",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "İade Talebi (RMA) Onaylandı",
    description: "Bir müşteri iade (RMA) kaydı ONAYLANDI durumuna geçtiğinde tetiklenir.",
    recordType: "rma",
    variables: [
      { key: "rmaNumber", label: "RMA Numarası", sample: "RMA-2026-0091" },
      { key: "customerName", label: "Müşteri Adı", sample: "Çiçek Sepeti A.Ş." },
      { key: "channelCode", label: "Kanal", sample: "ERP" },
      { key: "totalRefundAmount", label: "İade Tutarı (TRY)", sample: "6800" },
    ],
    conditionFields: [
      { field: "totalRefundAmount", label: "İade Tutarı (TRY)", valueType: "number", hint: "1000" },
      { field: "channelCode", label: "Satış Kanalı", valueType: "string", hint: "ERP" },
    ],
    samplePayload: {
      rmaNumber: "RMA-2026-0091",
      recordCode: "RMA-2026-0091",
      recordTitle: "İade Kaydı RMA-2026-0091",
      customerName: "Çiçek Sepeti A.Ş.",
      channelCode: "ERP",
      totalRefundAmount: 6800,
    },
  },
  {
    type: "po_overdue",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Tedarikçi Siparişi (PO) Teslimatı Gecikti",
    description: "Beklenen teslim tarihini aşan açık satın alma siparişlerinde tetiklenir.",
    recordType: "purchase_order",
    variables: [
      { key: "poNumber", label: "PO Numarası", sample: "PO-2026-1008" },
      { key: "supplierName", label: "Tedarikçi Adı", sample: "Royal Flora Holland" },
      { key: "daysOverdue", label: "Gecikme (Gün)", sample: "4" },
      { key: "agreedTotalAmount", label: "Sipariş Tutarı (TRY)", sample: "125000" },
    ],
    conditionFields: [
      { field: "daysOverdue", label: "Gecikme Günü", valueType: "number", hint: "1" },
      { field: "agreedTotalAmount", label: "Tutar (TRY)", valueType: "number", hint: "20000" },
    ],
    samplePayload: {
      poNumber: "PO-2026-1008",
      recordCode: "PO-2026-1008",
      recordTitle: "Satın Alma PO-2026-1008",
      supplierName: "Royal Flora Holland",
      daysOverdue: 4,
      agreedTotalAmount: 125000,
    },
  },
  {
    type: "po_created",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Yeni Tedarikçi Siparişi (PO) Oluşturuldu",
    description: "Yüksek tutarlı veya acil yeni bir satın alma siparişi açıldığında tetiklenir.",
    recordType: "purchase_order",
    variables: [
      { key: "poNumber", label: "PO Numarası", sample: "PO-2026-1015" },
      { key: "supplierName", label: "Tedarikçi Adı", sample: "Yalova Çiçekçilik" },
      { key: "agreedTotalAmount", label: "Sipariş Tutarı (TRY)", sample: "95000" },
      { key: "priority", label: "Öncelik", sample: "HIGH" },
    ],
    conditionFields: [
      { field: "agreedTotalAmount", label: "Sipariş Tutarı (TRY)", valueType: "number", hint: "50000" },
      { field: "priority", label: "Öncelik", valueType: "string", hint: "HIGH" },
    ],
    samplePayload: {
      poNumber: "PO-2026-1015",
      recordCode: "PO-2026-1015",
      recordTitle: "Satın Alma PO-2026-1015",
      supplierName: "Yalova Çiçekçilik",
      agreedTotalAmount: 95000,
      priority: "HIGH",
    },
  },
  {
    type: "vehicle_document_expiring",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Araç Belge / Sigorta / Muayene Süresi Yaklaşıyor",
    description: "Filo aracının kasko, trafik sigortası veya muayene bitiş tarihi yaklaştığında tetiklenir.",
    recordType: "vehicle",
    variables: [
      { key: "vehiclePlate", label: "Araç Plakası", sample: "34 SNR 808" },
      { key: "documentType", label: "Belge Türü", sample: "Kasko Poliçesi" },
      { key: "daysRemaining", label: "Kalan Gün", sample: "14" },
      { key: "expiryDate", label: "Bitiş Tarihi", sample: "2026-12-22" },
    ],
    conditionFields: [
      { field: "daysRemaining", label: "Kalan Gün", valueType: "number", hint: "30" },
      { field: "documentType", label: "Belge Türü", valueType: "string", hint: "Kasko" },
    ],
    samplePayload: {
      vehiclePlate: "34 SNR 808",
      recordCode: "34 SNR 808",
      recordTitle: "Araç 34 SNR 808",
      documentType: "Kasko Poliçesi",
      daysRemaining: 14,
      expiryDate: "2026-12-22",
    },
  },
  {
    type: "fleet_maintenance_opened",
    category: "record",
    categoryLabel: "Kayıt Olayı",
    label: "Filo Bakım / Arıza İş Emri Açıldı",
    description: "Araç için yeni bir periyodik bakım veya arıza iş emri oluşturulduğunda tetiklenir.",
    recordType: "vehicle",
    variables: [
      { key: "workOrderNumber", label: "İş Emri No", sample: "FBKM-204911" },
      { key: "vehiclePlate", label: "Araç Plakası", sample: "34 ERT 412" },
      { key: "orderType", label: "İş Emri Tipi", sample: "BREAKDOWN" },
      { key: "title", label: "Arıza / Bakım Başlığı", sample: "Soğutucu Kompresör Arızası" },
    ],
    conditionFields: [
      { field: "orderType", label: "İş Emri Tipi", valueType: "string", hint: "BREAKDOWN" },
      { field: "priority", label: "Öncelik", valueType: "string", hint: "HIGH" },
    ],
    samplePayload: {
      workOrderNumber: "FBKM-204911",
      recordCode: "34 ERT 412",
      recordTitle: "Araç 34 ERT 412",
      vehiclePlate: "34 ERT 412",
      orderType: "BREAKDOWN",
      priority: "HIGH",
      title: "Soğutucu Kompresör Arızası",
    },
  },
  {
    type: "cron_schedule",
    category: "time",
    categoryLabel: "Zaman Olayı (Cron)",
    label: "Zamanlanmış Periyodik Kontrol (Cron)",
    description: "Belirli saat/gün aralığında otomatik olarak standart görev veya kontrol hatırlatması üretir.",
    recordType: null,
    variables: [
      { key: "runDate", label: "Çalışma Tarihi", sample: "2026-12-08" },
      { key: "periodLabel", label: "Dönem Etiketi", sample: "Aralık 2026" },
    ],
    conditionFields: [],
    samplePayload: {
      runDate: "2026-12-08",
      periodLabel: "Aralık 2026",
      recordCode: "CRON-2026-12-08",
      recordTitle: "Periyodik Kontrol",
    },
  },
  {
    type: "task_completed",
    category: "task",
    categoryLabel: "Görev Olayı",
    label: "Bir Görev Tamamlandı",
    description: "Koşullara uyan bir görev tamamlandığında takip görevi veya bildirim tetikler (döngü korumalı).",
    recordType: null,
    variables: [
      { key: "taskTitle", label: "Tamamlanan Görev Başlığı", sample: "RMA-001 Teknik İnceleme" },
      { key: "priority", label: "Öncelik", sample: "urgent" },
      { key: "department", label: "Departman", sample: "Operasyon" },
      { key: "actorName", label: "Tamamlayan Kişi", sample: "Emre Yıldırım" },
    ],
    conditionFields: [
      { field: "priority", label: "Öncelik", valueType: "string", hint: "urgent" },
      { field: "department", label: "Departman", valueType: "string", hint: "Operasyon" },
      { field: "taskTitle", label: "Görev Başlığı", valueType: "string", hint: "İnceleme" },
    ],
    samplePayload: {
      taskTitle: "RMA-001 Teknik İnceleme",
      priority: "urgent",
      department: "Operasyon",
      actorName: "Emre Yıldırım",
      recordCode: "RMA-001",
      recordTitle: "RMA-001 Teknik İnceleme",
    },
  },
  {
    type: "task_overdue",
    category: "task",
    categoryLabel: "Görev Olayı",
    label: "Bir Görev Gecikti",
    description: "Vadesi geçen ve hâlâ kapanmamış görevler tespit edildiğinde eskalasyon/etiket uygular.",
    recordType: null,
    variables: [
      { key: "taskTitle", label: "Geciken Görev Başlığı", sample: "34 SNR 808 Kasko Yenileme" },
      { key: "priority", label: "Öncelik", sample: "urgent" },
      { key: "daysOverdue", label: "Gecikme (Gün)", sample: "2" },
      { key: "assigneeName", label: "Sorumlu Kişi", sample: "Kemal Öztürk" },
    ],
    conditionFields: [
      { field: "priority", label: "Öncelik", valueType: "string", hint: "urgent" },
      { field: "daysOverdue", label: "Gecikme Günü", valueType: "number", hint: "1" },
    ],
    samplePayload: {
      taskTitle: "34 SNR 808 Kasko Yenileme",
      priority: "urgent",
      daysOverdue: 2,
      assigneeName: "Kemal Öztürk",
      recordCode: "34 SNR 808",
      recordTitle: "34 SNR 808 Kasko Yenileme",
    },
  },
]

export const CONDITION_OPERATOR_LABELS: Record<AutomationConditionOperator, string> = {
  equals: "Eşittir (=)",
  not_equals: "Eşit Değildir (≠)",
  contains: "İçerir",
  gt: "Büyüktür (>)",
  gte: "Büyük veya Eşit (≥)",
  lt: "Küçüktür (<)",
  lte: "Küçük veya Eşit (≤)",
  exists: "Değer Mevcut",
}

export const ACTION_TYPE_LABELS: Record<AutomationActionType, string> = {
  create_task: "Görev Oluştur",
  add_note: "Kayıt Notu Ekle",
  send_notification: "Bildirim Gönder",
  change_status: "Görev Durumunu Değiştir",
  add_tag: "Etiket Ekle",
}

export function getTriggerCatalogItem(type: string): TriggerCatalogItem | undefined {
  return AUTOMATION_TRIGGER_CATALOG.find((t) => t.type === type)
}

/**
 * `{degisken}` yer tutucularını olay verisinden güvenli biçimde doldurur.
 */
export function renderAutomationTemplate(
  template: string | null | undefined,
  payload: Record<string, unknown>
): string {
  if (!template) return ""
  return template.replace(/\{([a-zA-Z0-9_.]+)\}/g, (_, key: string) => {
    const val = key.split(".").reduce<unknown>((acc, part) => {
      if (acc && typeof acc === "object" && part in (acc as Record<string, unknown>)) {
        return (acc as Record<string, unknown>)[part]
      }
      return undefined
    }, payload)
    if (val === null || val === undefined || val === "") return "-"
    return String(val)
  })
}
