/**
 * Yapılacaklar — Faz 4 Kapsamlı Demo Seed Modülü
 *
 * İçerik:
 * 1. DB KPI Eşiği ve Kapasite Yapılandırması (`TaskAnalyticsConfig`, eşik altı Aralık 2026 dönemi)
 * 2. 8 Hazır Otomasyon Kural Şablonu (`isTemplate: true`) + 6 Kural (4 aktif, 2 pasif)
 * 3. 14 Geçmiş Otomasyon Çalışma Günlüğü (`TaskAutomationRunLog`) + 6 otomasyon üretimi görev
 * 4. Kritik yolu olan 10 görevli + 10 bağımlılıklı Gantt projesi ("2027 Kış Filo & Turizm Lansmanı")
 * 5. İş yükü dengesiz ekip görev dağılımı (aşırı yüklü ve boşta/düşük yüklü kullanıcılar)
 * 6. 3 Aylık Zaman Takibi Kayıtları (Ekim, Kasım, Aralık 2026 — 58 `TaskTimeEntry` kaydı)
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; `ntf4-*` önekiyle tek komutla geri alınabilir.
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

export const faz4GanttAutomationTimeReportSeedModule: LogisticsSeedModule = {
  moduleKey: "gorevler_faz4_gantt_otomasyon_zaman_rapor",
  phase: 4,
  seededIdPrefixes: ["ntf4-"],
  seededIdsByCollection: {
    taskAnalyticsConfig: [],
    taskAutomationRule: [],
    taskAutomationRunLog: [],
    todo: [],
    taskDependency: [],
    taskTimeEntry: [],
    tagLink: [],
    activityEvent: [],
  },
  rollback(db) {
    const cols = [
      "taskAnalyticsConfig",
      "taskAutomationRule",
      "taskAutomationRunLog",
      "todo",
      "taskDependency",
      "taskTimeEntry",
      "tagLink",
      "activityEvent",
    ]
    const removed: Record<string, number> = {}
    for (const col of cols) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith("ntf4-"))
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
    const artId = findUser("user-art-director", 3)
    const hrId = findUser("user-hr", 4)
    const accId = findUser("user-accountant", 5)
    const copyId = findUser("user-copywriter", 6)

    const cust01 = pickFrom(db, "customer", 0)?.id ?? null
    const veh01 = pickFrom(db, "lojistikVehicle", 0)?.id ?? null
    const veh02 = pickFrom(db, "lojistikVehicle", 1)?.id ?? null
    const rent01 = pickFrom(db, "turizmRentReservation", 0)?.id ?? null
    const hotel01 = pickFrom(db, "turizmHotelReservation", 0)?.id ?? null
    const tour01 = pickFrom(db, "turizmTourBooking", 0)?.id ?? null
    const fin01 = pickFrom(db, "finance", 0)?.id ?? null
    const po01 = pickFrom(db, "lojistikPurchaseOrder", 0)?.id ?? null
    const rma01 = pickFrom(db, "returnRmaRecord", 0)?.id ?? null
    const trip01 = pickFrom(db, "lojistikShipmentTrip", 0)?.id ?? null

    // ── 1. DB Tabanlı KPI Eşiği ve İş Yükü Kapasite Yapılandırması ──────────
    // Aralık 2026 döneminde eşik altı uyarıyı gerçek verilerle tetikleyecek dengeli hedefler
    add("taskAnalyticsConfig", {
      id: "ntf4-kpi-cfg-01",
      branchId,
      minCompletionRatePct: 55,
      minOnTimeRatePct: 80,
      maxOverdueTasksCount: 10,
      defaultWeeklyCapacityHours: 40,
      overloadThresholdPct: 90,
      userCapacitiesJson: JSON.stringify({
        [devId]: 36,
        [salesId]: 36,
        [accId]: 40,
        [artId]: 40,
        [hrId]: 40,
        [copyId]: 40,
      }),
      alertManagerUserIdsJson: JSON.stringify([adminId]),
      lastAlertSentAt: "2026-12-07T09:00:00.000Z",
      updatedById: adminId,
      createdAt: "2026-10-01T08:00:00.000Z",
      updatedAt: "2026-12-07T09:00:00.000Z",
    })

    // ── 2. 8 Hazır Otomasyon Kural Şablonu (DB'de, isTemplate: true) ────────
    const ruleTemplates = [
      {
        id: "ntf4-tpl-01",
        code: "tpl-rent-hasar",
        name: "Araç İade Hasarında Ekspertiz ve Servis Görevi",
        description: "Rent-a-Car iade formunda yeni hasar işaretlendiğinde operasyon ekibine acil ekspertiz görevi açar.",
        triggerType: "rent_handover_damage",
        conditions: [{ field: "hasNewDamage", operator: "equals", value: "true" }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Hasar Ekspertiz & Servis Takibi — {vehiclePlate} ({reservationNo})",
            descriptionTemplate: "{customerName} iade formunda ({formNo}) tahmini {damageCostTry} TRY hasar tespit edildi.",
            priority: "urgent",
            assigneeMode: "role",
            assigneeRole: "Operasyon",
            dueInDays: 1,
            estimatedMinutes: 120,
          },
          { type: "add_tag", tagId: "ntf1-tag-07", tagSlug: "ariza-sikayet" },
          {
            type: "send_notification",
            titleTemplate: "Hasarlı Araç İadesi: {vehiclePlate}",
            descriptionTemplate: "{reservationNo} numaralı kiralamada hasar kaydı açıldı.",
            notifyRole: "Operasyon",
          },
        ],
      },
      {
        id: "ntf4-tpl-02",
        code: "tpl-fatura-gecikme",
        name: "Vadesi Geçen Fatura Tahsilat Takip Görevi",
        description: "Vadesi 3 günden fazla geçen ödenmemiş faturalar için finans birimine tahsilat arama görevi üretir.",
        triggerType: "finance_overdue",
        conditions: [{ field: "daysOverdue", operator: "gte", value: 3 }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Vadesi Geçen Fatura Tahsilat — {customerName} ({recordCode})",
            descriptionTemplate: "{amount} TRY tutarındaki fatura {daysOverdue} gündür vadesini aşmış durumda.",
            priority: "high",
            assigneeMode: "role",
            assigneeRole: "Finans",
            dueInDays: 2,
            estimatedMinutes: 45,
          },
          { type: "add_tag", tagId: "ntf1-tag-08", tagSlug: "finans-onayi" },
        ],
      },
      {
        id: "ntf4-tpl-03",
        code: "tpl-otel-checkout",
        name: "Otel Check-Out Eksik / Açık Bakiye Takibi",
        description: "Açık folyo bakiyesi kalan veya çıkışı tamamlanmayan rezervasyonlar için ön büro görevi açar.",
        triggerType: "hotel_checkout_incomplete",
        conditions: [{ field: "balanceDueTry", operator: "gt", value: 0 }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Otel Check-Out Bakiye Kapama — Oda {roomNumber} ({reservationNo})",
            descriptionTemplate: "{guestName} için {balanceDueTry} TRY açık bakiye ve çıkış kontrolü tamamlanacak.",
            priority: "high",
            assigneeMode: "role",
            assigneeRole: "Satış",
            dueInDays: 1,
            estimatedMinutes: 45,
          },
          { type: "add_tag", tagId: "ntf1-tag-10", tagSlug: "turizm-operasyon" },
        ],
      },
      {
        id: "ntf4-tpl-04",
        code: "tpl-rma-onay",
        name: "Onaylanan İade (RMA) İçin Mahsup ve Stok Görevi",
        description: "RMA kaydı ONAYLANDI aşamasına geçtiğinde iade kredi notu ve depo kabul görevini üretir.",
        triggerType: "rma_approved",
        conditions: [],
        actions: [
          {
            type: "create_task",
            titleTemplate: "RMA İade İşlemi ve Kredi Notu — {rmaNumber}",
            descriptionTemplate: "{customerName} müşterisine ait {rmaNumber} onaylandı ({totalRefundAmount} TRY).",
            priority: "high",
            assigneeMode: "role",
            assigneeRole: "Finans",
            dueInDays: 2,
            estimatedMinutes: 60,
          },
          {
            type: "add_note",
            titleTemplate: "RMA Onay Notu — {rmaNumber}",
            descriptionTemplate: "{rmaNumber} iade talebi onaylandı, mahsup görevi otomatik oluşturuldu.",
          },
        ],
      },
      {
        id: "ntf4-tpl-05",
        code: "tpl-po-gecikme",
        name: "Geciken Tedarikçi Siparişi (PO) Eskalasyonu",
        description: "Beklenen teslim tarihini aşan satın alma siparişlerinde tedarikçi teyit görevi oluşturur.",
        triggerType: "po_overdue",
        conditions: [{ field: "daysOverdue", operator: "gte", value: 1 }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Geciken PO Tedarikçi Takibi — {poNumber} ({supplierName})",
            descriptionTemplate: "{poNumber} siparişi {daysOverdue} gündür gecikmeli; yeni teslim tarihi teyit edilecek.",
            priority: "urgent",
            assigneeMode: "role",
            assigneeRole: "Operasyon",
            dueInDays: 1,
            estimatedMinutes: 60,
          },
          { type: "add_tag", tagId: "ntf1-tag-09", tagSlug: "satinalma" },
        ],
      },
      {
        id: "ntf4-tpl-06",
        code: "tpl-arac-belge-sure",
        name: "Araç Sigorta / Muayene Bitiş Hatırlatma Görevi",
        description: "Bitişine 30 günden az kalan filo belgeleri için yenileme teklifi ve randevu görevi açar.",
        triggerType: "vehicle_document_expiring",
        conditions: [{ field: "daysRemaining", operator: "lte", value: 30 }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "{vehiclePlate} — {documentType} Yenileme ({expiryDate})",
            descriptionTemplate: "Belge bitişine {daysRemaining} gün kaldı; teklif toplanıp poliçe/muayene yenilenecek.",
            priority: "high",
            assigneeMode: "role",
            assigneeRole: "Finans",
            dueInDays: 5,
            estimatedMinutes: 90,
          },
          { type: "add_tag", tagId: "ntf1-tag-04", tagSlug: "filo-bakim" },
        ],
      },
      {
        id: "ntf4-tpl-07",
        code: "tpl-filo-bakim-is-emri",
        name: "Arıza Bakım İş Emri Açıldığında Yedek Araç Planlama",
        description: "Filoda BREAKDOWN (arıza) iş emri açıldığında sevkiyat ve yedek araç kontrol görevi oluşturur.",
        triggerType: "fleet_maintenance_opened",
        conditions: [{ field: "orderType", operator: "equals", value: "BREAKDOWN" }],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Arıza Etkisi & Yedek Araç Planı — {vehiclePlate} ({workOrderNumber})",
            descriptionTemplate: "Arıza başlığı: {title}. Planlı seferler için yedek araç ataması kontrol edilecek.",
            priority: "urgent",
            assigneeMode: "role",
            assigneeRole: "Operasyon",
            dueInDays: 1,
            estimatedMinutes: 90,
          },
        ],
      },
      {
        id: "ntf4-tpl-08",
        code: "tpl-gorev-gecikme-etiket",
        name: "Acil Görev Geciktiğinde Yönetici Bildirimi ve Etiket",
        description: "Acil öncelikli bir görev vadesini geçtiğinde yöneticiye eskalasyon bildirimi gönderir.",
        triggerType: "task_overdue",
        conditions: [{ field: "priority", operator: "equals", value: "urgent" }],
        actions: [
          { type: "add_tag", tagId: "ntf1-tag-01", tagSlug: "acil" },
          {
            type: "send_notification",
            titleTemplate: "Acil Görev Eskalasyonu: {taskTitle}",
            descriptionTemplate: "Görev {daysOverdue} gündür gecikmeli durumda.",
            notifyUserIds: [adminId],
          },
        ],
      },
    ]

    for (const tpl of ruleTemplates) {
      add("taskAutomationRule", {
        id: tpl.id,
        branchId,
        code: tpl.code,
        name: tpl.name,
        description: tpl.description,
        isActive: true,
        isTemplate: true,
        triggerType: tpl.triggerType,
        triggerConfigJson: "{}",
        conditionsJson: JSON.stringify(tpl.conditions),
        actionsJson: JSON.stringify(tpl.actions),
        runCount: 0,
        lastRunAt: null,
        createdById: adminId,
        createdAt: "2026-10-01T08:30:00.000Z",
        updatedAt: "2026-10-01T08:30:00.000Z",
      })
    }

    // ── 3. 6 Aktif/Pasif Otomasyon Kuralı (4 açık, 2 kapalı) ────────────────
    const activeAndInactiveRules = [
      {
        id: "ntf4-rule-01",
        code: "rule-rent-damage",
        name: "Araç İade Hasarında Otomatik Ekspertiz Görevi",
        description: "İade kontrolünde hasar tespit edildiğinde operasyon sorumlusuna 1 gün vadeli acil görev açar.",
        isActive: true,
        triggerType: "rent_handover_damage",
        conditions: [{ field: "hasNewDamage", operator: "equals", value: "true" }],
        actions: ruleTemplates[0].actions,
        runCount: 4,
        lastRunAt: "2026-12-06T14:20:00.000Z",
      },
      {
        id: "ntf4-rule-02",
        code: "rule-finance-overdue",
        name: "Vadesi 3 Günü Aşan Faturalar İçin Tahsilat Görevi",
        description: "Açık alacak faturaları 3 günü aştığında finans ekibine otomatik takip görevi oluşturur.",
        isActive: true,
        triggerType: "finance_overdue",
        conditions: [{ field: "daysOverdue", operator: "gte", value: 3 }],
        actions: ruleTemplates[1].actions,
        runCount: 5,
        lastRunAt: "2026-12-07T08:15:00.000Z",
      },
      {
        id: "ntf4-rule-03",
        code: "rule-rma-approved",
        name: "Onaylanan RMA İadelerinde Otomatik Mahsup & Not",
        description: "İade talebi onaylandığında muhasebe görevi açar ve kayıt notu ekler.",
        isActive: true,
        triggerType: "rma_approved",
        conditions: [],
        actions: ruleTemplates[3].actions,
        runCount: 3,
        lastRunAt: "2026-12-05T16:40:00.000Z",
      },
      {
        id: "ntf4-rule-04",
        code: "rule-fleet-wo",
        name: "Filo Arıza İş Emrinde Yedek Araç Kontrol Görevi",
        description: "BREAKDOWN tipi iş emri açıldığında sevkiyat etkisini denetleyen acil görev üretir.",
        isActive: true,
        triggerType: "fleet_maintenance_opened",
        conditions: [{ field: "orderType", operator: "equals", value: "BREAKDOWN" }],
        actions: ruleTemplates[6].actions,
        runCount: 2,
        lastRunAt: "2026-12-04T11:10:00.000Z",
      },
      {
        id: "ntf4-rule-05",
        code: "rule-po-overdue-paused",
        name: "Geciken PO Tedarikçi Uyarı Kuralı (Bakım İçin Duraklatıldı)",
        description: "Yılbaşı yoğun dönem tedarik esnekliği nedeniyle geçici olarak pasife alındı.",
        isActive: false,
        triggerType: "po_overdue",
        conditions: [{ field: "daysOverdue", operator: "gte", value: 2 }],
        actions: ruleTemplates[4].actions,
        runCount: 1,
        lastRunAt: "2026-11-24T09:00:00.000Z",
      },
      {
        id: "ntf4-rule-06",
        code: "rule-task-completed-qa-paused",
        name: "Acil Operasyon Görevi Bitince Kalite Kontrol Aç (Pasif)",
        description: "Döngü korumalı görev tamamlama tetikleyicisi; pilot sonrası aktifleştirilecek.",
        isActive: false,
        triggerType: "task_completed",
        conditions: [
          { field: "priority", operator: "equals", value: "urgent" },
          { field: "department", operator: "contains", value: "Operasyon" },
        ],
        actions: [
          {
            type: "create_task",
            titleTemplate: "Kalite Kontrol Onayı — {taskTitle}",
            descriptionTemplate: "{actorName} tarafından tamamlanan acil görev için son kontrol.",
            priority: "medium",
            assigneeMode: "user",
            assigneeUserId: adminId,
            dueInDays: 1,
            estimatedMinutes: 30,
          },
        ],
        runCount: 1,
        lastRunAt: "2026-12-02T15:30:00.000Z",
      },
    ]

    for (const r of activeAndInactiveRules) {
      add("taskAutomationRule", {
        id: r.id,
        branchId,
        code: r.code,
        name: r.name,
        description: r.description,
        isActive: r.isActive,
        isTemplate: false,
        triggerType: r.triggerType,
        triggerConfigJson: "{}",
        conditionsJson: JSON.stringify(r.conditions),
        actionsJson: JSON.stringify(r.actions),
        runCount: r.runCount,
        lastRunAt: r.lastRunAt,
        createdById: adminId,
        createdAt: "2026-10-05T09:00:00.000Z",
        updatedAt: r.lastRunAt || "2026-10-05T09:00:00.000Z",
      })
    }

    // ── 4. Otomasyon Üretimi 6 Görev + 14 Çalışma Günlüğü ───────────────────
    const automationSpawnedTodos = [
      {
        id: "ntf4-todo-auto-01",
        ruleId: "ntf4-rule-01",
        runId: "ntf4-arun-01",
        title: "Hasar Ekspertiz & Servis Takibi — 34 SNR 808 (RNT-2026-1002)",
        description: "<p>İade formunda ön tampon ve far hasarı tespit edildi; ekspertiz dosyası hazırlanacak.</p>",
        priority: "urgent",
        status: "in_progress",
        assigneeId: devId,
        department: "Filo & Operasyon",
        recordType: rent01 ? "rent_reservation" : null,
        recordId: rent01,
        startDate: "2026-12-06T14:20:00.000Z",
        dueDate: "2026-12-07T17:00:00.000Z", // gecikmiş
        estimatedMinutes: 180,
        actualMinutes: 150,
      },
      {
        id: "ntf4-todo-auto-02",
        ruleId: "ntf4-rule-02",
        runId: "ntf4-arun-02",
        title: "Vadesi Geçen Fatura Tahsilat — Kurumsal Cari (FIN-01)",
        description: "<p>Otomasyon kuralı tarafından vadesi 5 günü aşan fatura için üretildi.</p>",
        priority: "high",
        status: "in_progress",
        assigneeId: accId,
        department: "Mali İşler & Finans",
        recordType: fin01 ? "finance" : null,
        recordId: fin01,
        startDate: "2026-12-07T08:15:00.000Z",
        dueDate: "2026-12-09T17:00:00.000Z",
        estimatedMinutes: 60,
        actualMinutes: 45,
      },
      {
        id: "ntf4-todo-auto-03",
        ruleId: "ntf4-rule-03",
        runId: "ntf4-arun-03",
        title: "RMA İade İşlemi ve Kredi Notu — RMA-SEED-001",
        description: "<p>RMA onayı sonrası cari mahsup ve stok iade girişi yapılacak.</p>",
        priority: "high",
        status: "completed",
        assigneeId: accId,
        department: "Mali İşler & Finans",
        recordType: rma01 ? "rma" : null,
        recordId: rma01,
        startDate: "2026-12-03T10:00:00.000Z",
        dueDate: "2026-12-05T17:00:00.000Z",
        completedAt: "2026-12-05T15:10:00.000Z",
        estimatedMinutes: 90,
        actualMinutes: 75,
      },
      {
        id: "ntf4-todo-auto-04",
        ruleId: "ntf4-rule-04",
        runId: "ntf4-arun-04",
        title: "Arıza Etkisi & Yedek Araç Planı — 34 ERT 412 (FBKM-204118)",
        description: "<p>Soğutucu arızası iş emri nedeniyle ertesi gün sevkiyatı için yedek araç doğrulaması.</p>",
        priority: "urgent",
        status: "completed",
        assigneeId: devId,
        department: "Filo & Operasyon",
        recordType: veh02 ? "vehicle" : null,
        recordId: veh02,
        startDate: "2026-12-04T11:10:00.000Z",
        dueDate: "2026-12-05T14:00:00.000Z",
        completedAt: "2026-12-04T16:45:00.000Z",
        estimatedMinutes: 120,
        actualMinutes: 135,
      },
      {
        id: "ntf4-todo-auto-05",
        ruleId: "ntf4-rule-02",
        runId: "ntf4-arun-05",
        title: "Vadesi Geçen Fatura Tahsilat — Otel B2B Cari (FIN-02)",
        description: "<p>Kasım ayı konaklama faturası vadesi geçtiği için otomatik oluşturuldu.</p>",
        priority: "high",
        status: "pending",
        assigneeId: salesId,
        department: "Satış & İş Geliştirme",
        recordType: hotel01 ? "hotel_reservation" : null,
        recordId: hotel01,
        startDate: "2026-12-05T08:15:00.000Z",
        dueDate: "2026-12-07T17:00:00.000Z", // gecikmiş
        estimatedMinutes: 90,
        actualMinutes: 30,
      },
      {
        id: "ntf4-todo-auto-06",
        ruleId: "ntf4-rule-05",
        runId: "ntf4-arun-06",
        title: "Geciken PO Tedarikçi Takibi — PO-2026-0911 (Royal Flora)",
        description: "<p>Geciken ithalat siparişi için tedarikçiden yeni ETA alınması.</p>",
        priority: "urgent",
        status: "completed",
        assigneeId: devId,
        department: "Satın Alma & Lojistik",
        recordType: po01 ? "purchase_order" : null,
        recordId: po01,
        startDate: "2026-11-24T09:00:00.000Z",
        dueDate: "2026-11-25T17:00:00.000Z",
        completedAt: "2026-11-25T13:20:00.000Z",
        estimatedMinutes: 60,
        actualMinutes: 55,
      },
    ]

    for (const t of automationSpawnedTodos) {
      add("todo", {
        id: t.id,
        userId: adminId,
        branchId,
        assigneeId: t.assigneeId,
        title: t.title,
        description: t.description,
        priority: t.priority,
        status: t.status,
        statusConfigId: STATUS_TO_CONFIG[t.status] ?? "ntf1-st-pending",
        sortOrder: 5,
        startDate: t.startDate,
        dueDate: t.dueDate,
        reminderAt: null,
        reminderSentAt: null,
        recurrenceRule: null,
        recurrenceSeriesId: null,
        recurrenceEndDate: null,
        recurrenceMaxCount: null,
        recurrenceIndex: 0,
        recurrenceSpawnedNextId: null,
        dailyUrgentReminder: t.priority === "urgent",
        lastUrgentRemindedAt: null,
        estimatedMinutes: t.estimatedMinutes,
        actualMinutes: t.actualMinutes,
        automationRuleId: t.ruleId,
        automationRunId: t.runId,
        recordType: t.recordType,
        recordId: t.recordId,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: t.department,
        attachments: "[]",
        completedAt: (t as any).completedAt ?? null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: t.startDate,
        updatedAt: (t as any).completedAt ?? t.startDate,
      })
    }

    const runLogs = [
      { id: "ntf4-arun-01", ruleId: "ntf4-rule-01", ruleName: "Araç İade Hasarında Otomatik Ekspertiz Görevi", triggerType: "rent_handover_damage", key: "ntf4-rule-01:rent:rnt-01", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-01", summary: "Hasar ekspertiz görevi oluşturuldu ve Operasyon ekibi bilgilendirildi.", at: "2026-12-06T14:20:00.000Z" },
      { id: "ntf4-arun-02", ruleId: "ntf4-rule-02", ruleName: "Vadesi 3 Günü Aşan Faturalar İçin Tahsilat Görevi", triggerType: "finance_overdue", key: "ntf4-rule-02:fin:fin-01:2026-12", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-02", summary: "Finans birimine tahsilat takip görevi açıldı.", at: "2026-12-07T08:15:00.000Z" },
      { id: "ntf4-arun-03", ruleId: "ntf4-rule-03", ruleName: "Onaylanan RMA İadelerinde Otomatik Mahsup & Not", triggerType: "rma_approved", key: "ntf4-rule-03:rma:rma-01", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-03", summary: "RMA mahsup görevi ve kayıt notu oluşturuldu.", at: "2026-12-03T10:00:00.000Z" },
      { id: "ntf4-arun-04", ruleId: "ntf4-rule-04", ruleName: "Filo Arıza İş Emrinde Yedek Araç Kontrol Görevi", triggerType: "fleet_maintenance_opened", key: "ntf4-rule-04:wo:fwo-02", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-04", summary: "Yedek araç planlama görevi oluşturuldu.", at: "2026-12-04T11:10:00.000Z" },
      { id: "ntf4-arun-05", ruleId: "ntf4-rule-02", ruleName: "Vadesi 3 Günü Aşan Faturalar İçin Tahsilat Görevi", triggerType: "finance_overdue", key: "ntf4-rule-02:fin:fin-02:2026-12", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-05", summary: "Otel B2B cari için tahsilat görevi üretildi.", at: "2026-12-05T08:15:00.000Z" },
      { id: "ntf4-arun-06", ruleId: "ntf4-rule-05", ruleName: "Geciken PO Tedarikçi Uyarı Kuralı (Bakım İçin Duraklatıldı)", triggerType: "po_overdue", key: "ntf4-rule-05:po:po-01:2026-11", status: "success", isDryRun: false, createdTodoId: "ntf4-todo-auto-06", summary: "Tedarikçi ETA teyit görevi oluşturuldu.", at: "2026-11-24T09:00:00.000Z" },
      { id: "ntf4-arun-07", ruleId: "ntf4-rule-06", ruleName: "Acil Operasyon Görevi Bitince Kalite Kontrol Aç (Pasif)", triggerType: "task_completed", key: "ntf4-rule-06:loop:auto-04", status: "skipped_loop", isDryRun: false, createdTodoId: null, summary: "Sonsuz döngü koruması nedeniyle atlandı (otomasyon kaynaklı görev aynı kuralı tetikleyemez).", at: "2026-12-04T16:46:00.000Z" },
      { id: "ntf4-arun-08", ruleId: "ntf4-rule-01", ruleName: "Araç İade Hasarında Otomatik Ekspertiz Görevi", triggerType: "rent_handover_damage", key: "ntf4-rule-01:rent:rnt-clean-03", status: "skipped_condition", isDryRun: false, createdTodoId: null, summary: "Koşul eşleşmedi (hasNewDamage=false).", at: "2026-12-05T11:30:00.000Z" },
      { id: "ntf4-arun-09", ruleId: "ntf4-rule-02", ruleName: "Vadesi 3 Günü Aşan Faturalar İçin Tahsilat Görevi", triggerType: "finance_overdue", key: "ntf4-rule-02:dup:fin-01", status: "skipped_duplicate", isDryRun: false, createdTodoId: null, summary: "Aynı dönem ve fatura için zaten görev üretildi (idempotency kilidi).", at: "2026-12-08T07:00:00.000Z" },
      { id: "ntf4-arun-10", ruleId: "ntf4-rule-01", ruleName: "Araç İade Hasarında Otomatik Ekspertiz Görevi", triggerType: "rent_handover_damage", key: "ntf4-rule-01:dry:01", status: "dry_run", isDryRun: true, createdTodoId: null, summary: "Kuru test başarılı: 3 aksiyon planlandı.", at: "2026-12-07T14:00:00.000Z" },
      { id: "ntf4-arun-11", ruleId: "ntf4-rule-04", ruleName: "Filo Arıza İş Emrinde Yedek Araç Kontrol Görevi", triggerType: "fleet_maintenance_opened", key: "ntf4-rule-04:cond:preventive-01", status: "skipped_condition", isDryRun: false, createdTodoId: null, summary: "Periyodik bakım iş emri (PREVENTIVE) koşulla eşleşmedi.", at: "2026-12-06T09:15:00.000Z" },
      { id: "ntf4-arun-12", ruleId: "ntf4-rule-03", ruleName: "Onaylanan RMA İadelerinde Otomatik Mahsup & Not", triggerType: "rma_approved", key: "ntf4-rule-03:dry:02", status: "dry_run", isDryRun: true, createdTodoId: null, summary: "Kuru test başarılı: 2 aksiyon planlandı.", at: "2026-12-06T16:10:00.000Z" },
      { id: "ntf4-arun-13", ruleId: "ntf4-rule-02", ruleName: "Vadesi 3 Günü Aşan Faturalar İçin Tahsilat Görevi", triggerType: "finance_overdue", key: "ntf4-rule-02:fin:nov-08", status: "success", isDryRun: false, createdTodoId: null, summary: "Kasım dönemi geciken fatura takibi tamamlandı.", at: "2026-11-18T08:15:00.000Z" },
      { id: "ntf4-arun-14", ruleId: "ntf4-rule-03", ruleName: "Onaylanan RMA İadelerinde Otomatik Mahsup & Not", triggerType: "rma_approved", key: "ntf4-rule-03:rma:nov-02", status: "success", isDryRun: false, createdTodoId: null, summary: "Kasım ayı RMA mahsup kaydı oluşturuldu.", at: "2026-11-12T13:40:00.000Z" },
    ]

    for (const lg of runLogs) {
      add("taskAutomationRunLog", {
        id: lg.id,
        ruleId: lg.ruleId,
        ruleName: lg.ruleName,
        triggerType: lg.triggerType,
        idempotencyKey: lg.key,
        eventEntityType: "record",
        eventEntityId: null,
        recordType: null,
        recordId: null,
        status: lg.status,
        isDryRun: lg.isDryRun,
        createdTodoId: lg.createdTodoId,
        createdNoteId: null,
        resultSummary: lg.summary,
        payloadJson: "{}",
        errorMessage: null,
        actorUserId: adminId,
        executedAt: lg.at,
      })
    }

    // ── 5. Kritik Yolu Olan 10 Görevli Gantt Projesi (Aralık 2026) ──────────
    // Ana Kritik Zincir (FS, bolluk = 0 gün):
    //   gantt-01 (01-04 Ara) → gantt-02 (05-09 Ara) → gantt-03 (10-14 Ara) → gantt-04 (15-19 Ara) → gantt-05 (20-24 Ara) → gantt-06 (25-28 Ara)
    // Paralel Bolluklu (Non-Critical) Görevler:
    //   gantt-07 (05-08 Ara, SS from 02, FS to 04 -> 6 gün bolluk)
    //   gantt-08 (10-13 Ara, FS from 02, FS to 05 -> 6 gün bolluk)
    //   gantt-09 (15-18 Ara, SS from 04, FF to 05 -> 6 gün bolluk)
    //   gantt-10 (06-11 Ara, bağımsız destek görevi -> 01'den başlar, 06'dan önce biter)
    const ganttProjectTasks = [
      { id: "ntf4-todo-gantt-01", title: "[Lansman 1/6] 2027 Kış Filo & Turizm Kapsam Onayı", status: "completed", priority: "high", assigneeId: adminId, dept: "Yönetim", s: "2026-12-01", e: "2026-12-04", est: 480, act: 450, recType: cust01 ? "customer" : null, recId: cust01 },
      { id: "ntf4-todo-gantt-02", title: "[Lansman 2/6] Filo Kış Araç Hazırlık & Sigorta Paketi", status: "in_progress", priority: "urgent", assigneeId: devId, dept: "Filo & Operasyon", s: "2026-12-05", e: "2026-12-09", est: 720, act: 480, recType: veh01 ? "vehicle" : null, recId: veh01 },
      { id: "ntf4-todo-gantt-03", title: "[Lansman 3/6] Otel & Tur Kontenjan Blokaj Sözleşmeleri", status: "in_progress", priority: "urgent", assigneeId: salesId, dept: "Satış & İş Geliştirme", s: "2026-12-10", e: "2026-12-14", est: 660, act: 240, recType: hotel01 ? "hotel_reservation" : null, recId: hotel01 },
      { id: "ntf4-todo-gantt-04", title: "[Lansman 4/6] B2B Fiyat Tarife & Online Rezervasyon Testi", status: "planned", priority: "high", assigneeId: devId, dept: "Bilgi Teknolojileri", s: "2026-12-15", e: "2026-12-19", est: 600, act: 0, recType: rent01 ? "rent_reservation" : null, recId: rent01 },
      { id: "ntf4-todo-gantt-05", title: "[Lansman 5/6] Pilot Kurumsal Müşteri Saha Provası", status: "planned", priority: "high", assigneeId: salesId, dept: "Satış & İş Geliştirme", s: "2026-12-20", e: "2026-12-24", est: 540, act: 0, recType: tour01 ? "tour_booking" : null, recId: tour01 },
      { id: "ntf4-todo-gantt-06", title: "[Lansman 6/6] Kış Sezonu Canlı Açılış ve Devir Onayı", status: "pending", priority: "urgent", assigneeId: adminId, dept: "Yönetim", s: "2026-12-25", e: "2026-12-28", est: 360, act: 0, recType: cust01 ? "customer" : null, recId: cust01 },
      // Paralel bolluklu görevler
      { id: "ntf4-todo-gantt-07", title: "[Lansman Paralel] Kış Kampanya Broşür & Görsel Tasarımı", status: "completed", priority: "medium", assigneeId: artId, dept: "Kreatif & Tasarım", s: "2026-12-05", e: "2026-12-08", est: 300, act: 270, recType: cust01 ? "customer" : null, recId: cust01 },
      { id: "ntf4-todo-gantt-08", title: "[Lansman Paralel] Şoför ve Rehber Kış Güvenlik Bilgilendirmesi", status: "in_progress", priority: "medium", assigneeId: hrId, dept: "İnsan Kaynakları", s: "2026-12-10", e: "2026-12-13", est: 180, act: 90, recType: trip01 ? "shipment" : null, recId: trip01 },
      { id: "ntf4-todo-gantt-09", title: "[Lansman Paralel] Sezonluk Ödeme & POS Taksit Kurgusu", status: "planned", priority: "medium", assigneeId: accId, dept: "Mali İşler & Finans", s: "2026-12-15", e: "2026-12-18", est: 240, act: 0, recType: fin01 ? "finance" : null, recId: fin01 },
      { id: "ntf4-todo-gantt-10", title: "[Lansman Paralel] E-Posta & SMS Duyuru Metin Hazırlığı", status: "in_review", priority: "low", assigneeId: copyId, dept: "Kreatif & Tasarım", s: "2026-12-06", e: "2026-12-11", est: 150, act: 120, recType: cust01 ? "customer" : null, recId: cust01 },
    ]

    for (const gt of ganttProjectTasks) {
      add("todo", {
        id: gt.id,
        userId: adminId,
        branchId,
        assigneeId: gt.assigneeId,
        title: gt.title,
        description: `<p>2027 Kış Sezonu Kurumsal Filo &amp; Turizm Lansmanı ana proje adımı.</p>`,
        priority: gt.priority,
        status: gt.status,
        statusConfigId: STATUS_TO_CONFIG[gt.status] ?? "ntf1-st-pending",
        sortOrder: 1,
        startDate: `${gt.s}T09:00:00.000Z`,
        dueDate: `${gt.e}T17:00:00.000Z`,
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
        estimatedMinutes: gt.est,
        actualMinutes: gt.act,
        automationRuleId: null,
        automationRunId: null,
        recordType: gt.recType,
        recordId: gt.recId,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: gt.dept,
        attachments: "[]",
        completedAt: gt.status === "completed" ? `${gt.e}T16:00:00.000Z` : null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: "2026-12-01T08:00:00.000Z",
        updatedAt: "2026-12-08T09:00:00.000Z",
      })
      add("tagLink", {
        id: `ntf4-tl-${gt.id.slice(-2)}`,
        tagId: "ntf1-tag-03",
        entityType: "todo",
        entityId: gt.id,
        createdById: adminId,
        createdAt: "2026-12-01T08:00:00.000Z",
      })
    }

    const ganttDependencies = [
      // Kritik Yol Zinciri (FS)
      { id: "ntf4-dep-01", pred: "ntf4-todo-gantt-01", succ: "ntf4-todo-gantt-02", type: "finish_to_start" },
      { id: "ntf4-dep-02", pred: "ntf4-todo-gantt-02", succ: "ntf4-todo-gantt-03", type: "finish_to_start" },
      { id: "ntf4-dep-03", pred: "ntf4-todo-gantt-03", succ: "ntf4-todo-gantt-04", type: "finish_to_start" },
      { id: "ntf4-dep-04", pred: "ntf4-todo-gantt-04", succ: "ntf4-todo-gantt-05", type: "finish_to_start" },
      { id: "ntf4-dep-05", pred: "ntf4-todo-gantt-05", succ: "ntf4-todo-gantt-06", type: "finish_to_start" },
      // Paralel dallar (bolluklu)
      { id: "ntf4-dep-06", pred: "ntf4-todo-gantt-02", succ: "ntf4-todo-gantt-07", type: "start_to_start" },
      { id: "ntf4-dep-07", pred: "ntf4-todo-gantt-07", succ: "ntf4-todo-gantt-04", type: "finish_to_start" },
      { id: "ntf4-dep-08", pred: "ntf4-todo-gantt-02", succ: "ntf4-todo-gantt-08", type: "finish_to_start" },
      { id: "ntf4-dep-09", pred: "ntf4-todo-gantt-08", succ: "ntf4-todo-gantt-05", type: "finish_to_start" },
      { id: "ntf4-dep-10", pred: "ntf4-todo-gantt-04", succ: "ntf4-todo-gantt-09", type: "start_to_start" },
    ]
    for (const d of ganttDependencies) {
      add("taskDependency", {
        id: d.id,
        predecessorTaskId: d.pred,
        successorTaskId: d.succ,
        dependencyType: d.type,
        lagMinutes: 0,
        createdById: adminId,
        createdAt: "2026-12-01T08:15:00.000Z",
      })
    }

    // ── 6. İş Yükü Dengesizliğini Netleştiren Ek Aşırı Yük Görevleri ────────
    // devId ve salesId >%100 aşırı yüklü, copyId ve hrId <%25 düşük yüklü kalacak şekilde
    const overloadTasks = [
      { id: "ntf4-todo-load-01", title: "ERP API Entegrasyon Performans İyileştirme Paketi", assigneeId: devId, dept: "Bilgi Teknolojileri", est: 720, s: "2026-12-07", e: "2026-12-16" },
      { id: "ntf4-todo-load-02", title: "Depo Barkod Okuyucu Senkronizasyon Yükseltmesi", assigneeId: devId, dept: "Bilgi Teknolojileri", est: 600, s: "2026-12-08", e: "2026-12-19" },
      { id: "ntf4-todo-load-03", title: "2027 Q1 Kurumsal Müşteri Portföy Yenileme Dosyaları", assigneeId: salesId, dept: "Satış & İş Geliştirme", est: 780, s: "2026-12-08", e: "2026-12-20" },
      { id: "ntf4-todo-load-04", title: "Yılbaşı Kurumsal Hediye ve Acenta İndirim Protokolleri", assigneeId: salesId, dept: "Satış & İş Geliştirme", est: 540, s: "2026-12-09", e: "2026-12-21" },
    ]
    for (const ot of overloadTasks) {
      add("todo", {
        id: ot.id,
        userId: adminId,
        branchId,
        assigneeId: ot.assigneeId,
        title: ot.title,
        description: "<p>Aralık yoğun dönemi yüksek eforlu açık iş paketi.</p>",
        priority: "high",
        status: "in_progress",
        statusConfigId: "ntf1-st-in-progress",
        sortOrder: 8,
        startDate: `${ot.s}T09:00:00.000Z`,
        dueDate: `${ot.e}T17:00:00.000Z`,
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
        estimatedMinutes: ot.est,
        actualMinutes: 120,
        automationRuleId: null,
        automationRunId: null,
        recordType: null,
        recordId: null,
        parentId: null,
        sourceNoteId: null,
        isWaiting: false,
        waitingReason: null,
        waitingSince: null,
        visibility: "workspace",
        department: ot.dept,
        attachments: "[]",
        completedAt: null,
        isArchived: false,
        isDeleted: false,
        deletedAt: null,
        createdAt: `${ot.s}T08:00:00.000Z`,
        updatedAt: "2026-12-08T09:00:00.000Z",
      })
    }

    // ── 7. 3 Aylık Zaman Takibi Kayıtları (Ekim, Kasım, Aralık 2026 — 58 kayıt) ─
    const existingTodoIds = (Array.isArray(db.todo) ? db.todo : [])
      .filter((t: any) => !t.isDeleted)
      .map((t: any) => t.id)
    const safeTodo = (preferred: string, fallbackIdx: number) =>
      existingTodoIds.includes(preferred)
        ? preferred
        : existingTodoIds[fallbackIdx % Math.max(1, existingTodoIds.length)] || "ntf4-todo-gantt-01"

    const timeSeeds: Array<{
      todoId: string
      userId: string
      date: string
      minutes: number
      type: "timer" | "manual"
      billable: boolean
      note: string
    }> = [
      // EKİM 2026 (16 kayıt)
      { todoId: safeTodo("ntf4-todo-gantt-01", 0), userId: adminId, date: "2026-10-05", minutes: 150, type: "timer", billable: false, note: "Q4 planlama ve kapsam toplantısı" },
      { todoId: safeTodo("ntf3-todo-01", 1), userId: accId, date: "2026-10-07", minutes: 90, type: "manual", billable: true, note: "Sigorta teklif ön çalışması" },
      { todoId: safeTodo("ntf3-todo-04", 2), userId: devId, date: "2026-10-09", minutes: 180, type: "timer", billable: true, note: "Filo bakım takvimi derlemesi" },
      { todoId: safeTodo("ntf3-todo-14", 3), userId: accId, date: "2026-10-12", minutes: 120, type: "timer", billable: true, note: "Ekim dönemi cari ekstre kontrolü" },
      { todoId: safeTodo("ntf3-todo-24", 4), userId: salesId, date: "2026-10-14", minutes: 110, type: "timer", billable: true, note: "Otel grup kontenjan görüşmesi" },
      { todoId: safeTodo("ntf3-todo-41", 5), userId: salesId, date: "2026-10-16", minutes: 140, type: "manual", billable: true, note: "Kapadokya tur tedarikçi fiyat çalışması" },
      { todoId: safeTodo("ntf3-todo-61", 6), userId: artId, date: "2026-10-19", minutes: 210, type: "timer", billable: true, note: "Kampanya konsept eskizleri" },
      { todoId: safeTodo("ntf3-todo-65", 7), userId: devId, date: "2026-10-21", minutes: 165, type: "timer", billable: true, note: "Webhook kuyruk ön testi" },
      { todoId: safeTodo("ntf3-todo-72", 8), userId: hrId, date: "2026-10-22", minutes: 75, type: "manual", billable: false, note: "Oryantasyon dokümanı güncellemesi" },
      { todoId: safeTodo("ntf3-todo-48", 9), userId: artId, date: "2026-10-24", minutes: 120, type: "timer", billable: true, note: "Tur broşür şablon tasarımı" },
      { todoId: safeTodo("ntf3-todo-51", 10), userId: salesId, date: "2026-10-26", minutes: 95, type: "manual", billable: true, note: "Ambalaj tedarikçi numune incelemesi" },
      { todoId: safeTodo("ntf3-todo-13", 11), userId: accId, date: "2026-10-27", minutes: 80, type: "timer", billable: false, note: "Tahsilat raporlama ve arama" },
      { todoId: safeTodo("ntf4-todo-load-01", 12), userId: devId, date: "2026-10-28", minutes: 240, type: "timer", billable: true, note: "API profil analizi" },
      { todoId: safeTodo("ntf3-todo-63", 13), userId: copyId, date: "2026-10-29", minutes: 90, type: "manual", billable: true, note: "Kampanya slogan alternatifleri" },
      { todoId: safeTodo("ntf4-todo-gantt-01", 14), userId: adminId, date: "2026-10-30", minutes: 120, type: "timer", billable: false, note: "Ekim kapanış değerlendirmesi" },
      { todoId: safeTodo("ntf3-todo-35", 15), userId: salesId, date: "2026-10-31", minutes: 105, type: "timer", billable: true, note: "Uzun dönem kiralama sözleşme taslağı" },

      // KASIM 2026 (20 kayıt)
      { todoId: safeTodo("ntf3-todo-01", 1), userId: accId, date: "2026-11-03", minutes: 135, type: "timer", billable: true, note: "Kasko acente teminat kıyaslaması" },
      { todoId: safeTodo("ntf4-todo-load-01", 2), userId: devId, date: "2026-11-04", minutes: 210, type: "timer", billable: true, note: "Veritabanı sorgu iyileştirmesi" },
      { todoId: safeTodo("ntf3-todo-24", 3), userId: salesId, date: "2026-11-06", minutes: 125, type: "timer", billable: true, note: "Kurumsal grup oda listesi ön onayı" },
      { todoId: safeTodo("ntf3-todo-61", 4), userId: artId, date: "2026-11-09", minutes: 195, type: "timer", billable: true, note: "Ana görsel seti v2 düzenleme" },
      { todoId: safeTodo("ntf3-todo-66", 5), userId: devId, date: "2026-11-11", minutes: 110, type: "manual", billable: true, note: "RMA teknik test protokolü" },
      { todoId: safeTodo("ntf3-todo-14", 6), userId: accId, date: "2026-11-12", minutes: 150, type: "timer", billable: true, note: "Kasım BA/BS mutabakat hazırlığı" },
      { todoId: safeTodo("ntf3-todo-41", 7), userId: salesId, date: "2026-11-13", minutes: 160, type: "timer", billable: true, note: "Rehber ve transfer araç planlaması" },
      { todoId: safeTodo("ntf3-todo-72", 8), userId: hrId, date: "2026-11-16", minutes: 90, type: "manual", billable: false, note: "Yeni personel eğitim programı" },
      { todoId: safeTodo("ntf4-todo-load-02", 9), userId: devId, date: "2026-11-17", minutes: 180, type: "timer", billable: true, note: "Barkod okuyucu firmware testi" },
      { todoId: safeTodo("ntf3-todo-49", 10), userId: devId, date: "2026-11-19", minutes: 100, type: "timer", billable: true, note: "İthalat PO gümrük evrak kontrolü" },
      { todoId: safeTodo("ntf4-todo-gantt-07", 11), userId: artId, date: "2026-11-20", minutes: 150, type: "timer", billable: true, note: "Kış broşürü baskı mizanpajı" },
      { todoId: safeTodo("ntf3-todo-17", 12), userId: accId, date: "2026-11-23", minutes: 95, type: "manual", billable: true, note: "Kur farkı faturalama hesaplaması" },
      { todoId: safeTodo("ntf4-todo-auto-06", 13), userId: devId, date: "2026-11-24", minutes: 55, type: "timer", billable: true, note: "Geciken PO tedarikçi görüşmesi" },
      { todoId: safeTodo("ntf4-todo-load-03", 14), userId: salesId, date: "2026-11-25", minutes: 190, type: "timer", billable: true, note: "Kurumsal portföy yenileme analizi" },
      { todoId: safeTodo("ntf3-todo-63", 15), userId: copyId, date: "2026-11-26", minutes: 110, type: "manual", billable: true, note: "Mobil banner kısa metin uyarlamaları" },
      { todoId: safeTodo("ntf4-todo-gantt-01", 16), userId: adminId, date: "2026-11-27", minutes: 130, type: "timer", billable: false, note: "Yönetim bütçe ve lansman ön onayı" },
      { todoId: safeTodo("ntf3-todo-54", 17), userId: devId, date: "2026-11-28", minutes: 120, type: "timer", billable: true, note: "Ankara şube sevkiyat rota testi" },
      { todoId: safeTodo("ntf3-todo-21", 18), userId: accId, date: "2026-11-28", minutes: 140, type: "manual", billable: false, note: "Kasım bordro ve SGK kontrolü" },
      { todoId: safeTodo("ntf3-todo-32", 19), userId: devId, date: "2026-11-29", minutes: 85, type: "timer", billable: true, note: "Havalimanı teslimat kontrol listesi" },
      { todoId: safeTodo("ntf3-todo-70", 20), userId: salesId, date: "2026-11-30", minutes: 135, type: "timer", billable: true, note: "2027 sözleşme fiyat revizyonu" },

      // ARALIK 2026 (22 kayıt — 1..8 Aralık haftası dahil, Timesheet hemen dolu açılır!)
      { todoId: "ntf4-todo-gantt-01", userId: adminId, date: "2026-12-01", minutes: 180, type: "timer", billable: false, note: "Lansman kapsam belgesi revizyonu" },
      { todoId: "ntf4-todo-gantt-01", userId: adminId, date: "2026-12-03", minutes: 150, type: "timer", billable: false, note: "Departman yöneticileri onay toplantısı" },
      { todoId: "ntf4-todo-auto-03", userId: accId, date: "2026-12-04", minutes: 75, type: "timer", billable: true, note: "RMA-001 kredi notu ve mahsup kaydı" },
      { todoId: "ntf4-todo-auto-04", userId: devId, date: "2026-12-04", minutes: 135, type: "timer", billable: true, note: "34 ERT 412 yedek araç planlaması" },
      { todoId: "ntf4-todo-gantt-02", userId: devId, date: "2026-12-05", minutes: 210, type: "timer", billable: true, note: "Filo kış bakımı servis koordinasyonu" },
      { todoId: "ntf4-todo-gantt-07", userId: artId, date: "2026-12-05", minutes: 150, type: "timer", billable: true, note: "Kış kampanya afiş final düzenlemesi" },
      { todoId: "ntf4-todo-auto-01", userId: devId, date: "2026-12-06", minutes: 150, type: "timer", billable: true, note: "34 SNR 808 hasar ekspertiz fotoğraf dosyası" },
      { todoId: "ntf4-todo-gantt-10", userId: copyId, date: "2026-12-06", minutes: 120, type: "manual", billable: true, note: "SMS ve e-posta lansman duyuru metinleri" },
      // Haftalık Timesheet (07 Aralık Pazartesi — 08 Aralık Salı — adminId, devId, salesId, accId, artId)
      { todoId: "ntf4-todo-gantt-01", userId: adminId, date: "2026-12-07", minutes: 120, type: "timer", billable: false, note: "Haftalık yönetim kurulu durum değerlendirmesi" },
      { todoId: safeTodo("ntf3-todo-71", 0), userId: adminId, date: "2026-12-07", minutes: 75, type: "manual", billable: false, note: "Departman KPI özetlerinin derlenmesi" },
      { todoId: "ntf4-todo-gantt-02", userId: devId, date: "2026-12-07", minutes: 270, type: "timer", billable: true, note: "Kış lastiği ve sigorta evrak tamamlama" },
      { todoId: "ntf4-todo-auto-02", userId: accId, date: "2026-12-07", minutes: 45, type: "timer", billable: true, note: "Vadesi geçen kurumsal fatura tahsilat araması" },
      { todoId: safeTodo("ntf3-todo-14", 1), userId: accId, date: "2026-12-07", minutes: 165, type: "timer", billable: true, note: "BA/BS mutabakat fark kalemleri incelemesi" },
      { todoId: "ntf4-todo-gantt-03", userId: salesId, date: "2026-12-07", minutes: 180, type: "timer", billable: true, note: "Otel kontenjan sözleşme revizyonu" },
      { todoId: "ntf4-todo-gantt-07", userId: artId, date: "2026-12-07", minutes: 120, type: "timer", billable: true, note: "Baskı onaylı PDF teslimatı" },
      { todoId: safeTodo("ntf3-todo-72", 2), userId: hrId, date: "2026-12-07", minutes: 90, type: "manual", billable: false, note: "Yeni personel KVKK evrak kontrolü" },
      // 08 Aralık Salı (BUGÜN)
      { todoId: "ntf4-todo-gantt-06", userId: adminId, date: "2026-12-08", minutes: 95, type: "timer", billable: false, note: "Kritik yol ve kaynak dengeleme incelemesi" },
      { todoId: safeTodo("ntf3-todo-01", 3), userId: adminId, date: "2026-12-08", minutes: 60, type: "manual", billable: true, note: "34 SNR 808 kasko poliçe teminat onayı" },
      { todoId: "ntf4-todo-load-01", userId: devId, date: "2026-12-08", minutes: 120, type: "timer", billable: true, note: "Entegrasyon performans yama testi" },
      { todoId: "ntf4-todo-gantt-03", userId: salesId, date: "2026-12-08", minutes: 150, type: "timer", billable: true, note: "Tur paket tedarikçi teyit toplantısı" },
      { todoId: "ntf4-todo-auto-05", userId: salesId, date: "2026-12-08", minutes: 30, type: "manual", billable: true, note: "Otel B2B fatura ödeme tarihi teyidi" },
      { todoId: safeTodo("ntf3-todo-18", 4), userId: accId, date: "2026-12-08", minutes: 90, type: "timer", billable: true, note: "Salı banka havale/EFT eşleştirmesi" },
    ]

    let teSeq = 1
    for (const ts of timeSeeds) {
      const id = `ntf4-te-${String(teSeq++).padStart(3, "0")}`
      const startedAt = `${ts.date}T09:00:00.000Z`
      const endedAt = new Date(new Date(startedAt).getTime() + ts.minutes * 60_000).toISOString()
      add("taskTimeEntry", {
        id,
        todoId: ts.todoId,
        userId: ts.userId,
        branchId,
        entryType: ts.type,
        status: "stopped",
        startedAt,
        pausedAt: null,
        endedAt,
        accumulatedSeconds: ts.minutes * 60,
        durationMinutes: ts.minutes,
        note: ts.note,
        isBillable: ts.billable,
        isDeleted: false,
        createdAt: startedAt,
        updatedAt: endedAt,
      })
    }

    // Aktivite akışı özet kaydı
    add("activityEvent", {
      id: "ntf4-act-001",
      eventType: "TaskCreated",
      entityType: "todo",
      entityId: "ntf4-todo-auto-01",
      recordType: rent01 ? "rent_reservation" : null,
      recordId: rent01,
      actorUserId: adminId,
      actorName: "Otomasyon Motoru",
      branchId,
      title: "Otomasyon görevi oluşturuldu: Hasar Ekspertiz & Servis Takibi — 34 SNR 808",
      summary: "Kural: Araç İade Hasarında Otomatik Ekspertiz Görevi",
      metadataJson: JSON.stringify({ automationRuleId: "ntf4-rule-01" }),
      visibility: "workspace",
      isConfidential: false,
      createdAt: "2026-12-06T14:20:00.000Z",
    })

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: [
        "Faz 4: 1 KPI/kapasite ayarı, 8 şablon + 6 otomasyon kuralı, 14 çalışma günlüğü, 20 görev (6 otomasyon + 10 kritik yollu Gantt + 4 iş yükü dengesi), 10 Gantt bağımlılığı ve 3 aylık 58 zaman kaydı işlendi.",
      ],
    }
  },
}
