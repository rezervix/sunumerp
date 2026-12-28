/**
 * Notlar & Görevler — Faz 5 Demo Seed Modülü
 *
 * İçerik:
 * 1. Eksik kalan kayıt sayfaları için bağlı not/görevler (üretim iş emri `work_order`, sipariş `order`, tedarikçi `supplier`)
 * 2. 11 ERP kayıt türünün tamamı için zengin `ActivityEvent` kronolojisi (Etkinlik sekmesi açıldığında dolu)
 * 3. Ortak bildirim merkezinde tüm 7 not/görev kategorisini gösteren gerçekçi `Notification` örnekleri
 * 4. Kullanıcı bazlı bildirim ve Alt-tabanlı kısayol tercihleri (`UserNotesTasksPrefs`)
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; `ntf5-*` önekiyle tek komutla geri alınabilir.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import {
  DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS,
  DEFAULT_NOTES_TASKS_SHORTCUTS,
} from "../shortcutConfig"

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

export const faz5ContextNotificationsPrefsSeedModule: LogisticsSeedModule = {
  moduleKey: "notlar_gorevler_faz5_baglam_bildirim_tercih",
  phase: 5,
  seededIdPrefixes: ["ntf5-"],
  seededIdsByCollection: {
    note: [],
    noteVersion: [],
    todo: [],
    activityEvent: [],
    notification: [],
    userNotesTasksPrefs: [],
  },
  rollback(db) {
    const cols = [
      "note",
      "noteVersion",
      "todo",
      "activityEvent",
      "notification",
      "userNotesTasksPrefs",
    ]
    const removed: Record<string, number> = {}
    for (const col of cols) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith("ntf5-"))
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
      users.find((u) => u.id === preferredId)?.id ??
      users[fallbackIdx % Math.max(1, users.length)]?.id ??
      "user-admin"

    const adminId = findUser("user-admin", 0)
    const salesId = findUser("user-sales", 1)
    const devId = findUser("user-developer", 2)
    const accId = findUser("user-accountant", 5)
    const debugUserId = users.find((u) => u.id === "local-debug-user")?.id ?? null

    // Mevcut ERP demo kayıt ID'leri (kopya üretmez, mevcutlara bağlar)
    const cust01 = pickFrom(db, "customer", 0)?.id ?? null
    const ord01 = pickFrom(db, "order", 0)?.id ?? null
    const ord02 = pickFrom(db, "order", 1)?.id ?? null
    const fin01 = pickFrom(db, "finance", 0)?.id ?? null
    const veh01 = pickFrom(db, "lojistikVehicle", 0)?.id ?? null
    const trip01 = pickFrom(db, "lojistikShipmentTrip", 0)?.id ?? null
    const po01 = pickFrom(db, "lojistikPurchaseOrder", 0)?.id ?? null
    const sup01 = pickFrom(db, "supplier", 0)?.id ?? null
    const rma01 = pickFrom(db, "returnRmaRecord", 0)?.id ?? null
    const rent01 = pickFrom(db, "turizmRentReservation", 0)?.id ?? null
    const hotel01 = pickFrom(db, "turizmHotelReservation", 0)?.id ?? null
    const tour01 = pickFrom(db, "turizmTourBooking", 0)?.id ?? null
    const wo01 = pickFrom(db, "uretimWorkOrder", 0)?.id ?? null
    const wo02 = pickFrom(db, "uretimWorkOrder", 1)?.id ?? null

    // ── 1. Eksik Kalan Kayıt Sayfaları İçin Bağlı Notlar (Üretim İş Emri + Sipariş) ──
    const extraNotes = [
      {
        id: "ntf5-note-01",
        title: "Üretim İş Emri — Vardiya Kalite ve Hammadde Teslim Notu",
        content:
          "<h2>Üretim Hattı Notu</h2><p>İş emri öncesi malzeme çekme fişleri doğrulandı; ilk numune kalite kontrolü sonrası seri üretime geçilecek.</p>",
        recordType: wo01 ? "work_order" : null,
        recordId: wo01,
        authorId: devId,
        createdAt: "2026-12-06T09:30:00.000Z",
      },
      {
        id: "ntf5-note-02",
        title: "Üretim İş Emri — Kalıp Ayarı ve Bakım Devir Kontrolü",
        content:
          "<p>Gece vardiyası öncesi basınç ve sıcaklık toleransları kontrol edildi, herhangi bir sapma gözlenmedi.</p>",
        recordType: wo02 ? "work_order" : wo01 ? "work_order" : null,
        recordId: wo02 ?? wo01,
        authorId: adminId,
        createdAt: "2026-12-07T14:00:00.000Z",
      },
      {
        id: "ntf5-note-03",
        title: "Sipariş Paketleme ve Özel Teslimat Talimatı",
        content:
          "<p>Müşteri şube teslimatında saat 10:00 öncesi kabul talep etmektedir; sevkiyat irsaliyesine soğuk zincir etiketi eklenecek.</p>",
        recordType: ord01 ? "order" : null,
        recordId: ord01,
        authorId: salesId,
        createdAt: "2026-12-07T10:15:00.000Z",
      },
      {
        id: "ntf5-note-04",
        title: "Sipariş #2 — Kısmi Teslimat ve Ek Fatura Mutabakatı",
        content:
          "<p>İlk parti teslim edildi; kalan kalemler için 11 Aralık sevkiyat planına eklendi.</p>",
        recordType: ord02 ? "order" : ord01 ? "order" : null,
        recordId: ord02 ?? ord01,
        authorId: accId,
        createdAt: "2026-12-08T08:40:00.000Z",
      },
    ]

    for (const n of extraNotes) {
      add("note", {
        id: n.id,
        userId: n.authorId,
        branchId,
        title: n.title,
        content: n.content,
        isDeleted: false,
        recordType: n.recordType,
        recordId: n.recordId,
        folderId: "ntf1-fld-03",
        visibility: "workspace",
        visibilityRole: null,
        visibilityDept: null,
        isConfidential: false,
        contentFormat: "rich_text",
        isPinned: false,
        templateId: null,
        isTemplate: false,
        version: 1,
        isArchived: false,
        archivedAt: null,
        deletedAt: null,
        deletedBy: null,
        lastEditedBy: n.authorId,
        createdAt: n.createdAt,
        updatedAt: n.createdAt,
      })
      add("noteVersion", {
        id: `${n.id}-v1`,
        noteId: n.id,
        version: 1,
        title: n.title,
        content: n.content,
        editedById: n.authorId,
        changeSummary: "İlk kayıt",
        createdAt: n.createdAt,
      })
    }

    // ── 2. Eksik Kalan Kayıt Sayfaları İçin Bağlı Görevler (Üretim İş Emri + Sipariş) ──
    const extraTodos = [
      {
        id: "ntf5-todo-01",
        title: "İş Emri İlk Ürün Kalite Ölçüm Onayı",
        description: "<p>Üretim hattı başlangıcında 3 numune ölçüm raporu sisteme eklenecek.</p>",
        priority: "high",
        status: "in_progress",
        assigneeId: devId,
        recordType: wo01 ? "work_order" : null,
        recordId: wo01,
        startDate: "2026-12-07T08:00:00.000Z",
        dueDate: "2026-12-09T17:00:00.000Z",
      },
      {
        id: "ntf5-todo-02",
        title: "İş Emri Hammadde Tüketim ve Fire Mutabakatı",
        description: "<p>Vardiya kapanışında depo stok düşümlerinin iş emriyle eşleştirilmesi.</p>",
        priority: "medium",
        status: "planned",
        assigneeId: accId,
        recordType: wo01 ? "work_order" : null,
        recordId: wo01,
        startDate: "2026-12-09T09:00:00.000Z",
        dueDate: "2026-12-12T17:00:00.000Z",
      },
      {
        id: "ntf5-todo-03",
        title: "Sipariş Özel Ambalaj ve Teslim Saati Teyidi",
        description: "<p>Alıcı şube sorumlusuyla 10:00 öncesi araç rampa randevusu alınacak.</p>",
        priority: "high",
        status: "in_progress",
        assigneeId: salesId,
        recordType: ord01 ? "order" : null,
        recordId: ord01,
        startDate: "2026-12-07T10:30:00.000Z",
        dueDate: "2026-12-08T16:00:00.000Z",
      },
    ]

    for (const td of extraTodos) {
      add("todo", {
        id: td.id,
        userId: adminId,
        branchId,
        assigneeId: td.assigneeId,
        title: td.title,
        description: td.description,
        priority: td.priority,
        status: td.status,
        statusConfigId: td.status === "in_progress" ? "ntf1-st-in-progress" : "ntf1-st-planned",
        sortOrder: 12,
        startDate: td.startDate,
        dueDate: td.dueDate,
        reminderAt: null,
        reminderSentAt: null,
        recurrenceRule: null,
        recurrenceSeriesId: null,
        recurrenceEndDate: null,
        recurrenceMaxCount: null,
        recurrenceIndex: 0,
        recurrenceSpawnedNextId: null,
        dailyUrgentReminder: false,
        lastUrgentRemindedAt: null,
        estimatedMinutes: 60,
        actualMinutes: 25,
        automationRuleId: null,
        automationRunId: null,
        recordType: td.recordType,
        recordId: td.recordId,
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
        createdAt: td.startDate,
        updatedAt: td.startDate,
      })
    }

    // ── 3. Tüm ERP Kayıt Panelleri İçin Zengin ActivityEvent Kronolojisi ────
    const activitySeeds = [
      { id: "ntf5-act-01", eventType: "NoteCreated", entityType: "note", entityId: "ntf5-note-01", recordType: wo01 ? "work_order" : null, recordId: wo01, actorId: devId, actorName: "Emre Yıldırım", title: "İş emrine vardiya kalite notu eklendi", summary: "İlk numune kontrol adımları not edildi.", at: "2026-12-06T09:30:00.000Z" },
      { id: "ntf5-act-02", eventType: "TaskCreated", entityType: "todo", entityId: "ntf5-todo-01", recordType: wo01 ? "work_order" : null, recordId: wo01, actorId: adminId, actorName: "Sistem Yöneticisi", title: "İş Emri İlk Ürün Kalite Ölçüm Onayı görevi açıldı", summary: "Emre Yıldırım üzerine atandı.", at: "2026-12-07T08:00:00.000Z" },
      { id: "ntf5-act-03", eventType: "NoteCreated", entityType: "note", entityId: "ntf5-note-03", recordType: ord01 ? "order" : null, recordId: ord01, actorId: salesId, actorName: "Burak Çelik", title: "Sipariş paketleme talimatı notu eklendi", summary: "Soğuk zincir etiketi ve sabah teslim saati işlendi.", at: "2026-12-07T10:15:00.000Z" },
      { id: "ntf5-act-04", eventType: "TaskAssigned", entityType: "todo", entityId: "ntf5-todo-03", recordType: ord01 ? "order" : null, recordId: ord01, actorId: adminId, actorName: "Sistem Yöneticisi", title: "Sipariş teslim teyidi görevi atandı", summary: "Bugün 16:00 terminli takip görevi.", at: "2026-12-07T10:30:00.000Z" },
      { id: "ntf5-act-05", eventType: "TaskStatusChanged", entityType: "todo", entityId: "ntf3-todo-01", recordType: veh01 ? "vehicle" : null, recordId: veh01, actorId: accId, actorName: "Kemal Öztürk", title: "34 SNR 808 Kasko Yenileme işlemi devam ediyor", summary: "3 acente teklifi karşılaştırıldı.", at: "2026-12-07T11:20:00.000Z" },
      { id: "ntf5-act-06", eventType: "TaskCreated", entityType: "todo", entityId: "ntf4-todo-auto-01", recordType: rent01 ? "rent_reservation" : null, recordId: rent01, actorId: adminId, actorName: "Otomasyon Motoru", title: "Hasar ekspertiz görevi otomatik üretildi", summary: "Kural: Araç İade Hasarında Otomatik Ekspertiz Görevi", at: "2026-12-06T14:20:00.000Z" },
      { id: "ntf5-act-07", eventType: "TaskCommented", entityType: "todo", entityId: "ntf3-todo-23", recordType: hotel01 ? "hotel_reservation" : null, recordId: hotel01, actorId: salesId, actorName: "Burak Çelik", title: "VIP erken giriş teyidi yorumlandı", summary: "Otel ön büro müdürü 11:00 girişini onayladı.", at: "2026-12-07T14:15:00.000Z" },
      { id: "ntf5-act-08", eventType: "TaskCompleted", entityType: "todo", entityId: "ntf3-todo-42", recordType: tour01 ? "tour_booking" : null, recordId: tour01, actorId: salesId, actorName: "Burak Çelik", title: "Kapadokya turu rehber görevlendirmesi tamamlandı", summary: "Kokartlı rehber onayı alındı.", at: "2026-12-07T15:00:00.000Z" },
      { id: "ntf5-act-09", eventType: "TaskCompleted", entityType: "todo", entityId: "ntf4-todo-auto-03", recordType: rma01 ? "rma" : null, recordId: rma01, actorId: accId, actorName: "Kemal Öztürk", title: "RMA-001 kredi notu ve mahsup görevi tamamlandı", summary: "Cari mahsup işlendi.", at: "2026-12-05T15:10:00.000Z" },
      { id: "ntf5-act-10", eventType: "TaskStatusChanged", entityType: "todo", entityId: "ntf3-todo-49", recordType: po01 ? "purchase_order" : null, recordId: po01, actorId: devId, actorName: "Emre Yıldırım", title: "İthalat PO gümrük çıkış saati güncellendi", summary: "Depo iniş rampası rezerve edildi.", at: "2026-12-06T15:30:00.000Z" },
      { id: "ntf5-act-11", eventType: "NoteUpdated", entityType: "note", entityId: "ntf2-note-31", recordType: sup01 ? "supplier" : null, recordId: sup01, actorId: salesId, actorName: "Burak Çelik", title: "Tedarikçi yılbaşı fiyat değerlendirme notu güncellendi", summary: "Teslim süresi garantisi eklendi.", at: "2026-12-07T16:00:00.000Z" },
      { id: "ntf5-act-12", eventType: "TaskOverdue", entityType: "todo", entityId: "ntf3-todo-13", recordType: fin01 ? "finance" : null, recordId: fin01, actorId: "system", actorName: "Sistem", title: "Vadesi geçen kurumsal fatura tahsilat görevi gecikti", summary: "Yönetici ve finans birimine uyarı gönderildi.", at: "2026-12-08T08:00:00.000Z" },
      { id: "ntf5-act-13", eventType: "DependencyUnblocked", entityType: "todo", entityId: "ntf4-todo-gantt-02", recordType: cust01 ? "customer" : null, recordId: cust01, actorId: adminId, actorName: "Sistem Yöneticisi", title: "Öncül görev tamamlandı, Filo Kış Hazırlık görevi açıldı", summary: "[Lansman 1/6] tamamlandığı için [Lansman 2/6] engeli kalktı.", at: "2026-12-04T16:05:00.000Z" },
      { id: "ntf5-act-14", eventType: "RecordOpened", entityType: "record", entityId: trip01 || "f6-trip-01", recordType: trip01 ? "shipment" : null, recordId: trip01, actorId: devId, actorName: "Emre Yıldırım", title: "Sevkiyat seferi irsaliye kontrolü incelendi", summary: "Rota ve soğutucu derece raporu doğrulandı.", at: "2026-12-08T09:10:00.000Z" },
    ]

    for (const ev of activitySeeds) {
      add("activityEvent", {
        id: ev.id,
        eventType: ev.eventType,
        entityType: ev.entityType,
        entityId: ev.entityId,
        recordType: ev.recordType,
        recordId: ev.recordId,
        actorUserId: ev.actorId,
        actorName: ev.actorName,
        branchId,
        title: ev.title,
        summary: ev.summary,
        metadataJson: "{}",
        visibility: "workspace",
        isConfidential: false,
        createdAt: ev.at,
      })
    }

    // ── 4. Ortak Bildirim Merkezi Örnekleri (7 kategorinin tamamı) ──────────
    const notifRecipients = Array.from(new Set([adminId, ...(debugUserId ? [debugUserId] : [])]))
    const notifTemplates = [
      { code: "mention", title: "@Bahsetme: 34 SNR 808 Kasko Yenileme", message: "Kemal Öztürk bir görev yorumunda sizden bahsetti: '@admin onayınıza sunuyorum.'", type: "info", moduleType: "todos", link: "/dashboard/todos?id=ntf3-todo-01", isRead: false, at: "2026-12-08T09:15:00.000Z" },
      { code: "assignment", title: "Yeni Görev Atandı: [Lansman 6/6] Canlı Açılış", message: "Kış Sezonu Canlı Açılış ve Devir Onayı görevi sorumluluğunuza atandı.", type: "task", moduleType: "todos", link: "/dashboard/todos?id=ntf4-todo-gantt-06", isRead: false, at: "2026-12-08T08:45:00.000Z" },
      { code: "reminder", title: "Günlük Acil Görev Hatırlatması", message: "Acil öncelikli '34 SNR 808 Kasko ve Trafik Sigortası Poliçe Yenileme' görevi hâlâ açık.", type: "reminder", moduleType: "todos", link: "/dashboard/todos?id=ntf3-todo-01", isRead: false, at: "2026-12-08T08:30:00.000Z" },
      { code: "overdue", title: "Görev Süresi Geçti", message: "'Vadesi Geçen Kurumsal Fatura Tahsilat Araması — 1. Grup' görevinin bitiş tarihi geçti.", type: "warning", moduleType: "todos", link: "/dashboard/todos?id=ntf3-todo-13", isRead: false, at: "2026-12-08T08:05:00.000Z" },
      { code: "unblocked", title: "Bağımlılık Engeli Kalktı", message: "'[Lansman 1/6]' tamamlandı; '[Lansman 2/6] Filo Kış Araç Hazırlık' görevi artık başlatılabilir.", type: "success", moduleType: "todos", link: "/dashboard/todos?id=ntf4-todo-gantt-02", isRead: true, at: "2026-12-07T16:10:00.000Z" },
      { code: "automation", title: "Otomasyon Görevi Üretildi", message: "Araç İade Hasarında Otomatik Ekspertiz kuralı 34 SNR 808 için acil görev açtı.", type: "task", moduleType: "todos", link: "/dashboard/todos?id=ntf4-todo-auto-01", isRead: false, at: "2026-12-07T14:25:00.000Z" },
      { code: "kpi", title: "Görev Performans KPI Eşiği Uyarısı", message: "Tamamlanma oranı (%31) tanımlı alt sınırın (%55) altında; geciken görev sayısı eşiği aştı.", type: "warning", moduleType: "todos", link: "/dashboard/todos?tab=reports", isRead: false, at: "2026-12-07T09:05:00.000Z" },
      { code: "note_share", title: "Gizli Not Sizinle Paylaşıldı", message: "Ziraat Bankası — 2027 Dijital Kampanya Kapsam ve Teslim Takvimi notu güncellendi.", type: "info", moduleType: "notes", link: "/dashboard/notes?id=ntf2-note-01", isRead: true, at: "2026-12-06T17:20:00.000Z" },
    ]

    let nSeq = 1
    for (const uid of notifRecipients) {
      for (const nt of notifTemplates) {
        add("notification", {
          id: `ntf5-ntf-${String(nSeq++).padStart(3, "0")}`,
          userId: uid,
          title: nt.title,
          message: nt.message,
          type: nt.type,
          moduleType: nt.moduleType,
          link: nt.link,
          isRead: nt.isRead,
          createdAt: nt.at,
        })
      }
    }

    // ── 5. Kullanıcı Bazlı Bildirim ve Klavye Kısayol Tercihleri ───────────
    const prefSeeds = [
      {
        id: "ntf5-pref-admin",
        userId: adminId,
        notificationPrefs: { ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS },
        shortcuts: { ...DEFAULT_NOTES_TASKS_SHORTCUTS },
      },
      ...(debugUserId
        ? [
            {
              id: "ntf5-pref-debug",
              userId: debugUserId,
              notificationPrefs: { ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS },
              shortcuts: { ...DEFAULT_NOTES_TASKS_SHORTCUTS },
            },
          ]
        : []),
      {
        id: "ntf5-pref-sales",
        userId: salesId,
        notificationPrefs: {
          ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS,
          kpi_alert: false,
        },
        shortcuts: { ...DEFAULT_NOTES_TASKS_SHORTCUTS },
      },
      {
        id: "ntf5-pref-dev",
        userId: devId,
        notificationPrefs: {
          ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS,
          kpi_alert: false,
        },
        shortcuts: {
          ...DEFAULT_NOTES_TASKS_SHORTCUTS,
          toggle_drawer: "Alt+K",
        },
      },
      {
        id: "ntf5-pref-acc",
        userId: accId,
        notificationPrefs: {
          ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS,
          dependency_unblocked: true,
        },
        shortcuts: { ...DEFAULT_NOTES_TASKS_SHORTCUTS },
      },
    ]

    for (const p of prefSeeds) {
      add("userNotesTasksPrefs", {
        id: p.id,
        userId: p.userId,
        notificationPrefsJson: JSON.stringify(p.notificationPrefs),
        shortcutsJson: JSON.stringify(p.shortcuts),
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-08T08:00:00.000Z",
      })
    }

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: [
        "Faz 5: eksik kayıt sayfaları için 4 not + 3 görev, 14 kayıt etkinlik akışı, 7 kategorili bildirim örnekleri ve kullanıcı bildirim/kısayol tercihleri işlendi.",
      ],
    }
  },
}
