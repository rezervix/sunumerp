/**
 * Sunum ERP — Takvim Modülü Parça 1 Demo Seed Modülü
 *
 * KURALLAR:
 * - Mevcut `lib/logistics/seed/framework.ts` demo kilidi, otomatik yedekleme,
 *   bütünlük doğrulaması ve geri alma (rollback) çerçevesini kullanır.
 * - Tamamen idempotenttir (2. çalıştırmada 0 kayıt ekler).
 * - Mevcut demo kullanıcı, müşteri, sipariş, finans, görev, araç, tedarikçi ve
 *   hesaplama kayıtlarına doğrudan bağlanır; kopya kayıt üretmez.
 * - Tarihler Aralık 2026 – Mart 2027 aralığında, 9 Aralık 2026 (bugün) etrafında yoğundur.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import { DEFAULT_WEEKLY_SCHEDULE } from "../pure/palette"
import { addDaysToYmd, allDayYmdToUtcBounds, zonedLocalToUtc } from "../pure/timezone"

const PREFIX = "tkv1-"
const BRANCH_ID = "local-debug-branch"
const BASE_TODAY_YMD = "2026-12-09"

function ensureCollection(db: Record<string, any[]>, key: string): any[] {
  if (!Array.isArray(db[key])) db[key] = []
  return db[key]
}

function insertIfMissing(
  db: Record<string, any[]>,
  collection: string,
  record: Record<string, any>,
  counters: Record<string, number>,
  skippedRef: { count: number }
) {
  const arr = ensureCollection(db, collection)
  if (arr.some((item) => item && item.id === record.id)) {
    skippedRef.count++
    return
  }
  arr.push(record)
  counters[collection] = (counters[collection] ?? 0) + 1
}

function isoAt(ymd: string, hour: number, minute: number, tz = "Europe/Istanbul"): string {
  const [y, m, d] = ymd.split("-").map((n) => parseInt(n, 10))
  return zonedLocalToUtc({ year: y, month: m, day: d, hour, minute, second: 0 }, tz).toISOString()
}

export const parca1TakvimDemoSeedModule: LogisticsSeedModule = {
  moduleKey: "takvim-parca1-demo",
  phase: 1,
  seededIdsByCollection: {},
  seededIdPrefixes: [PREFIX],

  seed(db: Record<string, any[]>) {
    const inserted: Record<string, number> = {}
    const skipped = { count: 0 }
    const nowIso = "2026-12-09T08:00:00.000Z"

    // Mevcut demo kayıtlarını oku (kopya üretme)
    const users = (db.user || []).filter((u) => u && u.id)
    const customers = (db.customer || []).filter((c) => c && c.id)
    const orders = (db.order || []).filter((o) => o && o.id)
    const finances = (db.finance || []).filter((f) => f && f.id)
    const todos = (db.todo || []).filter((t) => t && t.id && !t.isDeleted)
    const vehicles = (db.lojistikVehicle || []).filter((v) => v && v.id)
    const rooms = (db.turizmHotelRoom || []).filter((r) => r && r.id)
    const suppliers = (db.supplier || []).filter((s) => s && s.id)
    const calcs = (db.calculationHistory || []).filter((c) => c && c.id)

    const pick = <T,>(arr: T[], idx: number): T | undefined =>
      arr.length > 0 ? arr[idx % arr.length] : undefined

    const adminId = users.find((u) => u.id === "user-admin")?.id || users[0]?.id || "user-admin"
    const ceoId = users.find((u) => u.id === "local-debug-user")?.id || adminId
    const artId = users.find((u) => u.id === "user-art-director")?.id || pick(users, 2)?.id || adminId
    const copyId = users.find((u) => u.id === "user-copywriter")?.id || pick(users, 3)?.id || adminId
    const devId = users.find((u) => u.id === "user-developer")?.id || pick(users, 4)?.id || adminId
    const accId = users.find((u) => u.id === "user-accountant")?.id || pick(users, 5)?.id || adminId
    const ownerPool = [adminId, ceoId, artId, copyId, devId, accId]

    // ── 1. 10 Kategori (8 sistem + 2 kişisel) ──
    const categories = [
      { id: `${PREFIX}cat-musteri`, name: "Müşteri Toplantısı", slug: "musteri-toplantisi", colorKey: "brand", icon: "briefcase", scope: "system", isDefault: true, sortOrder: 1 },
      { id: `${PREFIX}cat-ekip`, name: "Ekip Toplantısı", slug: "ekip-toplantisi", colorKey: "sky", icon: "users", scope: "system", isDefault: false, sortOrder: 2 },
      { id: `${PREFIX}cat-teslimat`, name: "Teslimat & Sevkiyat", slug: "teslimat-sevkiyat", colorKey: "teal", icon: "truck", scope: "system", isDefault: false, sortOrder: 3 },
      { id: `${PREFIX}cat-egitim`, name: "Eğitim & Atölye", slug: "egitim-atolye", colorKey: "indigo", icon: "graduation-cap", scope: "system", isDefault: false, sortOrder: 4 },
      { id: `${PREFIX}cat-bakim`, name: "Bakım & Teknik Servis", slug: "bakim-teknik", colorKey: "warn", icon: "wrench", scope: "system", isDefault: false, sortOrder: 5 },
      { id: `${PREFIX}cat-tahsilat`, name: "Tahsilat & Finans", slug: "tahsilat-finans", colorKey: "ok", icon: "wallet", scope: "system", isDefault: false, sortOrder: 6 },
      { id: `${PREFIX}cat-acil`, name: "Kritik Operasyon", slug: "kritik-operasyon", colorKey: "bad", icon: "flag", scope: "system", isDefault: false, sortOrder: 7 },
      { id: `${PREFIX}cat-yonetim`, name: "Yönetim & Kurul", slug: "yonetim-kurul", colorKey: "navy", icon: "building", scope: "system", isDefault: false, sortOrder: 8 },
      { id: `${PREFIX}cat-odak`, name: "Kişisel Odak Bloğu", slug: "kisisel-odak", colorKey: "slate", icon: "lock", scope: "personal", ownerId: adminId, isDefault: false, sortOrder: 9 },
      { id: `${PREFIX}cat-vip`, name: "Özel Müşteri Takibi", slug: "ozel-musteri-takibi", colorKey: "rose", icon: "star", scope: "personal", ownerId: ceoId, isDefault: false, sortOrder: 10 },
    ]
    for (const c of categories) {
      insertIfMissing(
        db,
        "calendarCategory",
        {
          id: c.id,
          branchId: c.scope === "system" ? BRANCH_ID : null,
          ownerId: (c as any).ownerId ?? null,
          name: c.name,
          slug: c.slug,
          colorKey: c.colorKey,
          icon: c.icon,
          scope: c.scope,
          isDefault: c.isDefault,
          isActive: true,
          sortOrder: c.sortOrder,
          createdById: adminId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // ── 2. 8 Kaynak (3 toplantı odası, 3 mevcut demo filo aracı, 2 ekipman) ──
    const v0 = pick(vehicles, 0)
    const v1 = pick(vehicles, 1)
    const v2 = pick(vehicles, 2)
    const r0 = pick(rooms, 0)

    const resources = [
      { id: `${PREFIX}res-oda-a`, name: "Toplantı Odası A — Boğaziçi", type: "room", capacity: 12, location: "Levent Merkez Kat 3", description: "4K ekran, konferans mikrofonu ve akıllı tahta", colorKey: "brand", sourceModel: null, sourceRecordId: null },
      { id: `${PREFIX}res-oda-b`, name: "Toplantı Odası B — Haliç", type: "room", capacity: 6, location: "Levent Merkez Kat 2", description: "Hızlı müşteri ve tasarım gözden geçirme odası", colorKey: "sky", sourceModel: null, sourceRecordId: null },
      { id: `${PREFIX}res-salon`, name: "Yönetim Kurulu Salonu", type: "room", capacity: 18, location: "Levent Merkez Kat 5", description: "Yönetim kurulu ve büyük sunum salonu", colorKey: "navy", sourceModel: r0 ? "TurizmHotelRoom" : null, sourceRecordId: r0?.id ?? null },
      { id: `${PREFIX}res-arac-1`, name: v0 ? `${v0.plate || "34 LJS 401"} (${v0.brand || "Filo"} ${v0.model || "Araç"})` : "34 LJS 401 — Dağıtım Aracı", type: "vehicle", capacity: 3, location: "Merkez Garaj", description: "Mevcut filo kaydına bağlı araç", colorKey: "teal", sourceModel: v0 ? "LojistikVehicle" : null, sourceRecordId: v0?.id ?? null },
      { id: `${PREFIX}res-arac-2`, name: v1 ? `${v1.plate || "34 LJS 402"} (${v1.brand || "Iveco"} ${v1.model || "Daily"})` : "34 LJS 402 — Kamyonet", type: "vehicle", capacity: 3, location: "Merkez Garaj", description: "Saha teslimat ve kurulum aracı", colorKey: "ok", sourceModel: v1 ? "LojistikVehicle" : null, sourceRecordId: v1?.id ?? null },
      { id: `${PREFIX}res-arac-3`, name: v2 ? `${v2.plate || "34 SNR 720"} (${v2.brand || "Mercedes"} ${v2.model || "Sprinter"})` : "34 SNR 720 — Sprinter", type: "vehicle", capacity: 4, location: "Merkez Garaj", description: "Şehirlerarası teknik servis ve teslimat aracı", colorKey: "warn", sourceModel: v2 ? "LojistikVehicle" : null, sourceRecordId: v2?.id ?? null },
      { id: `${PREFIX}res-ekip-1`, name: "4K Lazer Projeksiyon Seti", type: "equipment", capacity: 1, location: "BT Ekipman Dolabı", description: "Sunum ve eğitimler için taşınabilir projeksiyon", colorKey: "indigo", sourceModel: null, sourceRecordId: null },
      { id: `${PREFIX}res-ekip-2`, name: "Taşınabilir Video Konferans Kiti", type: "equipment", capacity: 1, location: "BT Ekipman Dolabı", description: "360° kamera ve hoparlör toplantı kiti", colorKey: "rose", sourceModel: null, sourceRecordId: null },
    ]
    for (const r of resources) {
      insertIfMissing(
        db,
        "calendarResource",
        {
          ...r,
          branchId: BRANCH_ID,
          isActive: true,
          createdById: adminId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // ── 3. Çalışma Saatleri (Kurum varsayılan + 3 ekip + 4 kişi) ──
    const flexDevSchedule = {
      ...DEFAULT_WEEKLY_SCHEDULE,
      "1": { enabled: true, start: "10:00", end: "19:00", breakStart: "13:00", breakEnd: "14:00" },
      "2": { enabled: true, start: "10:00", end: "19:00", breakStart: "13:00", breakEnd: "14:00" },
      "3": { enabled: true, start: "10:00", end: "19:00", breakStart: "13:00", breakEnd: "14:00" },
      "4": { enabled: true, start: "10:00", end: "19:00", breakStart: "13:00", breakEnd: "14:00" },
      "5": { enabled: true, start: "10:00", end: "19:00", breakStart: "13:00", breakEnd: "14:00" },
    }
    const financeSchedule = {
      ...DEFAULT_WEEKLY_SCHEDULE,
      "1": { enabled: true, start: "08:30", end: "17:30", breakStart: "12:00", breakEnd: "13:00" },
      "2": { enabled: true, start: "08:30", end: "17:30", breakStart: "12:00", breakEnd: "13:00" },
      "3": { enabled: true, start: "08:30", end: "17:30", breakStart: "12:00", breakEnd: "13:00" },
      "4": { enabled: true, start: "08:30", end: "17:30", breakStart: "12:00", breakEnd: "13:00" },
      "5": { enabled: true, start: "08:30", end: "17:30", breakStart: "12:00", breakEnd: "13:00" },
    }

    const whRows = [
      { id: `${PREFIX}wh-default`, scopeType: "default", userId: null, department: null, timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE), defaultView: "week", shortcutKey: "e" },
      { id: `${PREFIX}wh-team-dev`, scopeType: "team", userId: null, department: "Yazılım & Ar-Ge", timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(flexDevSchedule), defaultView: "week", shortcutKey: "e" },
      { id: `${PREFIX}wh-team-fin`, scopeType: "team", userId: null, department: "Mali İşler & Finans", timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(financeSchedule), defaultView: "month", shortcutKey: "e" },
      { id: `${PREFIX}wh-team-kreatif`, scopeType: "team", userId: null, department: "Kreatif & Tasarım", timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE), defaultView: "week", shortcutKey: "e" },
      { id: `${PREFIX}wh-user-admin`, scopeType: "user", userId: adminId, department: null, timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE), defaultView: "week", shortcutKey: "e" },
      { id: `${PREFIX}wh-user-ceo`, scopeType: "user", userId: ceoId, department: null, timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(DEFAULT_WEEKLY_SCHEDULE), defaultView: "week", shortcutKey: "n" },
      { id: `${PREFIX}wh-user-dev`, scopeType: "user", userId: devId, department: null, timezone: "Europe/Berlin", weekStartDay: 1, scheduleJson: JSON.stringify(flexDevSchedule), defaultView: "week", shortcutKey: "e" },
      { id: `${PREFIX}wh-user-acc`, scopeType: "user", userId: accId, department: null, timezone: "Europe/Istanbul", weekStartDay: 1, scheduleJson: JSON.stringify(financeSchedule), defaultView: "agenda", shortcutKey: "e" },
    ]
    for (const wh of whRows) {
      insertIfMissing(
        db,
        "calendarWorkingHours",
        { ...wh, branchId: BRANCH_ID, createdAt: nowIso, updatedAt: nowIso },
        inserted,
        skipped
      )
    }

    // ── 4. 2027 Başına Kadar Örnek Tatil Günleri (yönetici doğrulamalı notuyla) ──
    const holidays = [
      { id: `${PREFIX}hol-2026-arife`, date: "2026-12-31", endDate: null, title: "Yılbaşı Arifesi (Öğleden Sonra)", isRecurringYearly: false, note: "Örnek tatil kaydı — yönetici doğrulamalı." },
      { id: `${PREFIX}hol-2027-yilbasi`, date: "2027-01-01", endDate: null, title: "Yılbaşı Resmi Tatili", isRecurringYearly: true, note: "Örnek tatil kaydı — yönetici doğrulamalı." },
      { id: `${PREFIX}hol-2027-ramazan`, date: "2027-03-09", endDate: "2027-03-11", title: "Ramazan Bayramı (Örnek Tarihler)", isRecurringYearly: false, note: "Örnek tatil kaydı — resmi takvime göre yönetici doğrulamalı." },
      { id: `${PREFIX}hol-2027-23nisan`, date: "2027-04-23", endDate: null, title: "Ulusal Egemenlik ve Çocuk Bayramı", isRecurringYearly: true, note: "Örnek tatil kaydı — yönetici doğrulamalı." },
      { id: `${PREFIX}hol-2027-1mayis`, date: "2027-05-01", endDate: null, title: "Emek ve Dayanışma Günü", isRecurringYearly: true, note: "Örnek tatil kaydı — yönetici doğrulamalı." },
    ]
    for (const h of holidays) {
      insertIfMissing(
        db,
        "calendarHoliday",
        {
          ...h,
          branchId: null,
          countryCode: "TR",
          isWorkingDay: false,
          isSample: true,
          createdById: adminId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // ── 5. 140 Zengin Demo Etkinlik (Aralık 2026 – Mart 2027, 9 Aralık çevresi yoğun) ──
    let bookingSeq = 1
    let attendeeSeq = 1
    const addEvent = (cfg: {
      id: string
      title: string
      description?: string
      ymd: string
      endYmd?: string
      startHour?: number
      startMin?: number
      durationMin?: number
      allDay?: boolean
      timezone?: string
      location?: string
      videoUrl?: string
      categoryId: string
      priority?: "low" | "normal" | "high" | "urgent"
      status?: "scheduled" | "completed" | "cancelled"
      visibility?: "public" | "team" | "private"
      busyStatus?: "busy" | "free" | "tentative" | "out_of_office"
      ownerId?: string
      createdById?: string
      relatedType?: string
      relatedId?: string
      customerId?: string
      customerName?: string
      recurrenceRule?: string
      resourceIds?: string[]
      attendeeUserIds?: string[]
      externalEmails?: string[]
    }) => {
      const tz = cfg.timezone || "Europe/Istanbul"
      let startDate: string
      let endDate: string
      let allDayStartDate: string | null = null
      let allDayEndDate: string | null = null

      if (cfg.allDay) {
        const b = allDayYmdToUtcBounds(cfg.ymd, cfg.endYmd || cfg.ymd)
        startDate = b.startUtc.toISOString()
        endDate = b.endUtc.toISOString()
        allDayStartDate = b.allDayStartDate
        allDayEndDate = b.allDayEndDate
      } else {
        startDate = isoAt(cfg.ymd, cfg.startHour ?? 10, cfg.startMin ?? 0, tz)
        endDate = new Date(new Date(startDate).getTime() + (cfg.durationMin ?? 60) * 60000).toISOString()
      }

      insertIfMissing(
        db,
        "appointment",
        {
          id: cfg.id,
          branchId: BRANCH_ID,
          title: cfg.title,
          description: cfg.description ?? null,
          userId: cfg.ownerId ?? adminId,
          ownerId: cfg.ownerId ?? adminId,
          createdById: cfg.createdById ?? adminId,
          customerId: cfg.customerId ?? (cfg.relatedType === "customer" ? cfg.relatedId ?? null : null),
          customerName: cfg.customerName ?? null,
          startDate,
          endDate,
          allDay: Boolean(cfg.allDay),
          allDayStartDate,
          allDayEndDate,
          timezone: tz,
          color: "var(--brand)",
          location: cfg.location ?? null,
          videoUrl: cfg.videoUrl ?? null,
          categoryId: cfg.categoryId,
          priority: cfg.priority ?? "normal",
          status: cfg.status ?? "scheduled",
          visibility: cfg.visibility ?? "team",
          busyStatus: cfg.busyStatus ?? "busy",
          relatedType: cfg.relatedType ?? null,
          relatedId: cfg.relatedId ?? null,
          recurrenceRule: cfg.recurrenceRule ?? null,
          recurrenceParentId: null,
          sourceType: "manual",
          sourceId: null,
          icsUid: `${cfg.id}@sunum-erp`,
          attachmentsJson: null,
          version: 1,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )

      for (const rid of cfg.resourceIds || []) {
        insertIfMissing(
          db,
          "calendarResourceBooking",
          {
            id: `${PREFIX}bk-${String(bookingSeq++).padStart(3, "0")}`,
            branchId: BRANCH_ID,
            eventId: cfg.id,
            resourceId: rid,
            startDate,
            endDate,
            status: cfg.status === "cancelled" ? "cancelled" : "confirmed",
            notes: null,
            createdById: cfg.createdById ?? adminId,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          inserted,
          skipped
        )
      }

      for (const uid of cfg.attendeeUserIds || []) {
        const u = users.find((x) => x.id === uid)
        insertIfMissing(
          db,
          "calendarAttendee",
          {
            id: `${PREFIX}att-${String(attendeeSeq++).padStart(3, "0")}`,
            eventId: cfg.id,
            userId: uid,
            email: u?.email ?? null,
            displayName: u?.fullName || u?.name || "Personel",
            role: "required",
            responseStatus: "accepted",
            comment: null,
            respondedAt: nowIso,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          inserted,
          skipped
        )
      }

      for (const mail of cfg.externalEmails || []) {
        insertIfMissing(
          db,
          "calendarAttendee",
          {
            id: `${PREFIX}att-${String(attendeeSeq++).padStart(3, "0")}`,
            eventId: cfg.id,
            userId: null,
            email: mail,
            displayName: mail.split("@")[0],
            role: "optional",
            responseStatus: "needs_action",
            comment: null,
            respondedAt: null,
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          inserted,
          skipped
        )
      }
    }

    // 5A. 10 Tekrarlı Seri (Haftalık, Aylık 2. Salı, Aylık 31. gün, Aylık son Cuma)
    addEvent({
      id: `${PREFIX}ev-rec-01`,
      title: "Haftalık Yönetim & Operasyon Senkronu",
      description: "Haftalık KPI, sevkiyat ve tahsilat hedeflerinin gözden geçirilmesi.",
      ymd: "2026-12-07",
      startHour: 9,
      startMin: 30,
      durationMin: 60,
      location: "Toplantı Odası A — Boğaziçi",
      videoUrl: "https://meet.jit.si/sunum-erp-haftalik-senkron",
      categoryId: `${PREFIX}cat-ekip`,
      priority: "high",
      ownerId: ceoId,
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=MO,WE;UNTIL=20270331T235959Z",
      resourceIds: [`${PREFIX}res-oda-a`],
      attendeeUserIds: [adminId, artId, devId, accId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-02`,
      title: "Yazılım & ERP Sprint Planlama",
      description: "Haftalık sprint görevlerinin değerlendirilmesi ve teknik blokaj çözümü.",
      ymd: "2026-12-08",
      startHour: 11,
      startMin: 0,
      durationMin: 60,
      location: "Toplantı Odası B — Haliç",
      categoryId: `${PREFIX}cat-ekip`,
      ownerId: devId,
      relatedType: todos[0] ? "todo" : undefined,
      relatedId: todos[0]?.id,
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=TU;COUNT=14",
      resourceIds: [`${PREFIX}res-oda-b`],
      attendeeUserIds: [adminId, devId, copyId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-03`,
      title: "Cuma Öğleden Sonra Müşteri Başarı Değerlendirmesi",
      description: "Aktif müşteri hesaplarının haftalık teslimat ve memnuniyet kontrolü.",
      ymd: "2026-12-11",
      startHour: 15,
      startMin: 0,
      durationMin: 60,
      location: "Toplantı Odası A — Boğaziçi",
      categoryId: `${PREFIX}cat-musteri`,
      ownerId: adminId,
      relatedType: customers[0] ? "customer" : undefined,
      relatedId: customers[0]?.id,
      customerName: customers[0]?.company || customers[0]?.name,
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=1;BYDAY=FR;COUNT=12",
      resourceIds: [`${PREFIX}res-oda-a`],
      attendeeUserIds: [ceoId, artId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-04`,
      title: "Aylık Finansal Kapanış ve Tahsilat Komitesi",
      description: "Ayın 2. Salısı düzenlenen cari hesap, vadesi geçen fatura ve nakit akış toplantısı.",
      ymd: "2026-12-08",
      startHour: 14,
      startMin: 0,
      durationMin: 90,
      location: "Yönetim Kurulu Salonu",
      categoryId: `${PREFIX}cat-tahsilat`,
      priority: "urgent",
      ownerId: accId,
      relatedType: finances[0] ? "finance" : undefined,
      relatedId: finances[0]?.id,
      recurrenceRule: "FREQ=MONTHLY;BYDAY=2TU;COUNT=4",
      resourceIds: [`${PREFIX}res-salon`],
      attendeeUserIds: [ceoId, adminId, accId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-05`,
      title: "Ay Sonu Fatura Kesim & Mutabakat Kontrolü",
      description: "Ay sonu 31. gün kuralıyla (Şubat 28, Mart 31) otomatik mutabakat hatırlatması.",
      ymd: "2026-12-31",
      startHour: 10,
      startMin: 0,
      durationMin: 60,
      categoryId: `${PREFIX}cat-tahsilat`,
      priority: "high",
      ownerId: accId,
      recurrenceRule: "FREQ=MONTHLY;BYMONTHDAY=31;COUNT=4",
      attendeeUserIds: [adminId, accId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-06`,
      title: "Aylık Filo Periyodik Güvenlik & Lastik Kontrolü",
      description: "Her ayın son Cuması tüm aktif araçların servis ve evrak denetimi.",
      ymd: "2026-12-25",
      startHour: 9,
      startMin: 0,
      durationMin: 120,
      location: "Merkez Garaj Bakım İstasyonu",
      categoryId: `${PREFIX}cat-bakim`,
      ownerId: adminId,
      relatedType: v0 ? "vehicle" : undefined,
      relatedId: v0?.id,
      recurrenceRule: "FREQ=MONTHLY;BYDAY=-1FR;COUNT=4",
      resourceIds: [`${PREFIX}res-arac-1`],
    })
    addEvent({
      id: `${PREFIX}ev-rec-07`,
      title: "Berlin Partner Ürün Senkronu (Avrupa Saati)",
      description: "Almanya B2B çözüm ortağıyla iki haftada bir entegrasyon toplantısı.",
      ymd: "2026-12-10",
      startHour: 10,
      startMin: 0,
      durationMin: 60,
      timezone: "Europe/Berlin",
      videoUrl: "https://meet.jit.si/sunum-berlin-partner-sync",
      categoryId: `${PREFIX}cat-musteri`,
      ownerId: devId,
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=TH;COUNT=8",
      attendeeUserIds: [adminId, devId],
      externalEmails: ["klaus.weber@berlin-partner.de"],
    })
    addEvent({
      id: `${PREFIX}ev-rec-08`,
      title: "Kreatif Stüdyo Tasarım İncelemesi",
      description: "Haftalık kampanya görselleri ve müşteri sunumlarının ön onayı.",
      ymd: "2026-12-09",
      startHour: 14,
      startMin: 0,
      durationMin: 60,
      location: "Toplantı Odası B — Haliç",
      categoryId: `${PREFIX}cat-ekip`,
      ownerId: artId,
      recurrenceRule: "FREQ=WEEKLY;BYDAY=WE;COUNT=12",
      resourceIds: [`${PREFIX}res-oda-b`],
      attendeeUserIds: [artId, copyId],
    })
    addEvent({
      id: `${PREFIX}ev-rec-09`,
      title: "Yeni Personel ERP Oryantasyon Eğitimi",
      description: "İki haftada bir düzenlenen modül kullanım ve güvenlik eğitimi.",
      ymd: "2026-12-14",
      startHour: 13,
      startMin: 30,
      durationMin: 90,
      location: "Toplantı Odası A — Boğaziçi",
      categoryId: `${PREFIX}cat-egitim`,
      ownerId: adminId,
      recurrenceRule: "FREQ=WEEKLY;INTERVAL=2;BYDAY=MO;COUNT=6",
      resourceIds: [`${PREFIX}res-oda-a`, `${PREFIX}res-ekip-1`],
    })
    addEvent({
      id: `${PREFIX}ev-rec-10`,
      title: "Haftalık Tedarik & Stok İkmal Değerlendirmesi",
      description: "Kritik stok seviyeleri ve bekleyen satın alma siparişlerinin takibi.",
      ymd: "2026-12-10",
      startHour: 15,
      startMin: 30,
      durationMin: 45,
      location: "Toplantı Odası B — Haliç",
      categoryId: `${PREFIX}cat-teslimat`,
      ownerId: adminId,
      relatedType: suppliers[0] ? "supplier" : undefined,
      relatedId: suppliers[0]?.id,
      recurrenceRule: "FREQ=WEEKLY;BYDAY=TH;COUNT=10",
      resourceIds: [`${PREFIX}res-oda-b`],
    })

    // 5B. Tekrarlı Seri İstisnaları (4 atlanmış EXDATE + 4 değiştirilmiş override)
    const exceptions = [
      { id: `${PREFIX}ex-01`, eventId: `${PREFIX}ev-rec-01`, occurrenceDate: "2026-12-30", exceptionType: "skip" },
      { id: `${PREFIX}ex-02`, eventId: `${PREFIX}ev-rec-03`, occurrenceDate: "2027-01-01", exceptionType: "skip" },
      { id: `${PREFIX}ex-03`, eventId: `${PREFIX}ev-rec-08`, occurrenceDate: "2026-12-30", exceptionType: "skip" },
      { id: `${PREFIX}ex-04`, eventId: `${PREFIX}ev-rec-02`, occurrenceDate: "2027-03-09", exceptionType: "skip" },
      {
        id: `${PREFIX}ex-05`,
        eventId: `${PREFIX}ev-rec-01`,
        occurrenceDate: "2026-12-16",
        exceptionType: "override",
        overrideStartDate: isoAt("2026-12-16", 11, 0),
        overrideEndDate: isoAt("2026-12-16", 12, 30),
        overrideTitle: "Yıl Sonu Özel Yönetim & Operasyon Senkronu",
        overrideLocation: "Yönetim Kurulu Salonu",
      },
      {
        id: `${PREFIX}ex-06`,
        eventId: `${PREFIX}ev-rec-02`,
        occurrenceDate: "2026-12-15",
        exceptionType: "override",
        overrideStartDate: isoAt("2026-12-15", 13, 30),
        overrideEndDate: isoAt("2026-12-15", 14, 30),
        overrideTitle: "Sprint Planlama — Takvim Modülü Canlı Geçişi",
      },
      {
        id: `${PREFIX}ex-07`,
        eventId: `${PREFIX}ev-rec-08`,
        occurrenceDate: "2026-12-23",
        exceptionType: "override",
        overrideStartDate: isoAt("2026-12-23", 16, 0),
        overrideEndDate: isoAt("2026-12-23", 17, 0),
        overrideLocation: "Online (Video Konferans)",
      },
      {
        id: `${PREFIX}ex-08`,
        eventId: `${PREFIX}ev-rec-03`,
        occurrenceDate: "2026-12-18",
        exceptionType: "override",
        overrideStartDate: isoAt("2026-12-18", 14, 0),
        overrideEndDate: isoAt("2026-12-18", 15, 30),
        overrideTitle: "Q4 Müşteri Başarı & Sözleşme Yenileme Toplantısı",
      },
    ]
    for (const ex of exceptions) {
      insertIfMissing(
        db,
        "calendarRecurrenceException",
        {
          overrideStartDate: null,
          overrideEndDate: null,
          overrideTitle: null,
          overrideLocation: null,
          overrideDescription: null,
          overrideStatus: null,
          overrideVideoUrl: null,
          overrideCategoryId: null,
          overrideBusyStatus: null,
          ...ex,
          createdById: adminId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // 5C. BUGÜN (2026-12-09), YARIN (2026-12-10) ve BU HAFTA (7–13 Aralık) Yoğun Etkinlikler (26 kayıt)
    const thisWeekSpecials: Array<Parameters<typeof addEvent>[0]> = [
      // BUGÜN — 9 Aralık 2026 (çakışan yan yana kartlar + kaynaklar + farklı zaman dilimi + özel etkinlik)
      {
        id: `${PREFIX}ev-today-01`,
        title: `${customers[0]?.company || "Ziraat Bankası A.Ş."} — 2027 Dijital Bütçe Sunumu`,
        description: "Teklif revizyonu ve yıllık kampanya takvimi sunumu.",
        ymd: BASE_TODAY_YMD,
        startHour: 10,
        startMin: 30,
        durationMin: 90,
        location: "Yönetim Kurulu Salonu",
        videoUrl: "https://meet.jit.si/ziraat-2027-butce",
        categoryId: `${PREFIX}cat-musteri`,
        priority: "urgent",
        ownerId: adminId,
        relatedType: customers[0] ? "customer" : undefined,
        relatedId: customers[0]?.id,
        customerName: customers[0]?.company || customers[0]?.name,
        resourceIds: [`${PREFIX}res-salon`, `${PREFIX}res-ekip-1`],
        attendeeUserIds: [ceoId, artId],
        externalEmails: ["ahmet.yilmaz@ziraat.example.com"],
      },
      {
        id: `${PREFIX}ev-today-02`,
        title: `${orders[0]?.orderNumber || "ORD-2026-0101"} Saha Teslimat & Kurulum`,
        description: "Levent deposundan müşteri lokasyonuna materyal sevkiyatı.",
        ymd: BASE_TODAY_YMD,
        startHour: 10,
        startMin: 30,
        durationMin: 120,
        location: "Ümraniye Müşteri Depo",
        categoryId: `${PREFIX}cat-teslimat`,
        priority: "high",
        ownerId: copyId,
        relatedType: orders[0] ? "order" : undefined,
        relatedId: orders[0]?.id,
        resourceIds: [`${PREFIX}res-arac-1`],
      },
      {
        id: `${PREFIX}ev-today-03`,
        title: "Londra Yatırımcı & Kurumsal İş Birliği Görüşmesi",
        description: "Birleşik Krallık dağıtım partnerliği ön değerlendirmesi (Londra yerel saatiyle 10:00).",
        ymd: BASE_TODAY_YMD,
        startHour: 10,
        startMin: 0,
        durationMin: 60,
        timezone: "Europe/London", // İstanbul'da 13:00!
        videoUrl: "https://meet.jit.si/london-partnership-q4",
        categoryId: `${PREFIX}cat-yonetim`,
        priority: "high",
        ownerId: ceoId,
        createdById: adminId, // "X adına Y" örneği!
        resourceIds: [`${PREFIX}res-ekip-2`],
        attendeeUserIds: [ceoId, adminId],
        externalEmails: ["emily.clark@uk-holdings.co.uk"],
      },
      {
        id: `${PREFIX}ev-today-04`,
        title: "Gizli — Ücret ve Prim Değerlendirme Görüşmesi",
        description: "Yalnızca yetkili kullanıcılar tarafından görülebilen gizli İK görüşmesi.",
        ymd: BASE_TODAY_YMD,
        startHour: 15,
        startMin: 0,
        durationMin: 60,
        location: "Yönetim Katı 5",
        categoryId: `${PREFIX}cat-yonetim`,
        visibility: "private",
        ownerId: artId, // user-admin dışındaki kullanıcı sahibi -> yetkisize "Meşgul" görünür!
        createdById: artId,
      },
      {
        id: `${PREFIX}ev-today-05`,
        title: "Kişisel Odak Bloğu — Q1 Sunum Hazırlığı",
        description: "Kesintisiz dokümantasyon ve fiyat teklifi doğrulaması.",
        ymd: BASE_TODAY_YMD,
        startHour: 16,
        startMin: 30,
        durationMin: 75,
        categoryId: `${PREFIX}cat-odak`,
        visibility: "private",
        ownerId: adminId, // user-admin kendi özel etkinliğini tam görür!
        relatedType: calcs[0] ? "calculation" : undefined,
        relatedId: calcs[0]?.id,
      },
      {
        id: `${PREFIX}ev-today-06`,
        title: `${customers[1]?.company || "Çiçek Sepeti A.Ş."} Vade Mutabakatı & Tahsilat`,
        description: "Aralık ayı hakediş faturası ödeme teyidi.",
        ymd: BASE_TODAY_YMD,
        startHour: 11,
        startMin: 30,
        durationMin: 45,
        categoryId: `${PREFIX}cat-tahsilat`,
        ownerId: accId,
        relatedType: finances[1] ? "finance" : undefined,
        relatedId: finances[1]?.id,
        attendeeUserIds: [accId],
      },
      // YARIN — 10 Aralık 2026
      {
        id: `${PREFIX}ev-tom-01`,
        title: `${customers[2]?.company || "Vodafone Türkiye"} 5G Kampanya Lansman Toplantısı`,
        description: "Kreatif teslimatların ve medya takviminin onaylanması.",
        ymd: "2026-12-10",
        startHour: 9,
        startMin: 30,
        durationMin: 90,
        location: "Toplantı Odası A — Boğaziçi",
        categoryId: `${PREFIX}cat-musteri`,
        priority: "urgent",
        ownerId: adminId,
        relatedType: customers[2] ? "customer" : undefined,
        relatedId: customers[2]?.id,
        customerName: customers[2]?.company || customers[2]?.name,
        resourceIds: [`${PREFIX}res-oda-a`, `${PREFIX}res-ekip-1`],
        attendeeUserIds: [artId, copyId],
      },
      {
        id: `${PREFIX}ev-tom-02`,
        title: "New York Teknoloji Tedarikçisi API Demo (EST)",
        description: "ABD doğu yakası saatiyle 09:00 teknik entegrasyon sunumu.",
        ymd: "2026-12-10",
        startHour: 9,
        startMin: 0,
        durationMin: 60,
        timezone: "America/New_York", // İstanbul'da 17:00!
        videoUrl: "https://meet.jit.si/ny-tech-api-demo",
        categoryId: `${PREFIX}cat-egitim`,
        ownerId: devId,
        attendeeUserIds: [adminId, devId],
        externalEmails: ["alex.chen@us-cloud.io"],
      },
      {
        id: `${PREFIX}ev-tom-03`,
        title: `${v1?.plate || "34 LJS 402"} Kış Lastiği ve Fren Bakımı`,
        description: "Yetkili serviste periyodik kış bakımı.",
        ymd: "2026-12-10",
        startHour: 11,
        startMin: 0,
        durationMin: 120,
        location: "Maslak Yetkili Servis",
        categoryId: `${PREFIX}cat-bakim`,
        priority: "high",
        ownerId: adminId,
        relatedType: v1 ? "vehicle" : undefined,
        relatedId: v1?.id,
        resourceIds: [`${PREFIX}res-arac-2`],
      },
      {
        id: `${PREFIX}ev-tom-04`,
        title: "Çözülmüş Çakışma Örneği — Oda A Alternatif Saate Taşındı",
        description: "İlk talep 09:30'da Vodafone toplantısıyla çakıştığı için iptal edilip 13:30'a yeniden planlandı.",
        ymd: "2026-12-10",
        startHour: 9,
        startMin: 30,
        durationMin: 60,
        location: "Toplantı Odası A — Boğaziçi",
        categoryId: `${PREFIX}cat-ekip`,
        status: "cancelled",
        ownerId: copyId,
        resourceIds: [`${PREFIX}res-oda-a`],
      },
      {
        id: `${PREFIX}ev-tom-05`,
        title: "İçerik Stratejisi & SEO Planlama (Yeniden Planlandı)",
        description: "Çakışma sonrası önerilen boş slot (13:30) seçilerek onaylandı.",
        ymd: "2026-12-10",
        startHour: 13,
        startMin: 30,
        durationMin: 60,
        location: "Toplantı Odası A — Boğaziçi",
        categoryId: `${PREFIX}cat-ekip`,
        ownerId: copyId,
        resourceIds: [`${PREFIX}res-oda-a`],
        attendeeUserIds: [artId, copyId],
      },
      // 11 Aralık 2026 (Cuma)
      {
        id: `${PREFIX}ev-fri-01`,
        title: `${customers[3]?.company || "Garanti BBVA"} Mobil Arayüz Kabul Testi`,
        description: "Revizyon maddelerinin canlı test ortamında onaylanması.",
        ymd: "2026-12-11",
        startHour: 10,
        startMin: 0,
        durationMin: 90,
        location: "Toplantı Odası B — Haliç",
        videoUrl: "https://meet.jit.si/garanti-uat-kabul",
        categoryId: `${PREFIX}cat-musteri`,
        priority: "high",
        ownerId: devId,
        relatedType: orders[3] ? "order" : undefined,
        relatedId: orders[3]?.id,
        resourceIds: [`${PREFIX}res-oda-b`, `${PREFIX}res-ekip-2`],
        attendeeUserIds: [devId, artId, adminId],
      },
      {
        id: `${PREFIX}ev-fri-02`,
        title: "Dubai Bölge Distribütörü Sözleşme Görüşmesi",
        description: "Körfez bölgesi satış ortaklığı fiyat listesi mutabakatı.",
        ymd: "2026-12-11",
        startHour: 14,
        startMin: 0,
        durationMin: 60,
        timezone: "Asia/Dubai", // İstanbul'da 13:00!
        videoUrl: "https://meet.jit.si/dubai-dist-2027",
        categoryId: `${PREFIX}cat-musteri`,
        ownerId: ceoId,
        relatedType: calcs[1] ? "calculation" : undefined,
        relatedId: calcs[1]?.id,
        externalEmails: ["tariq.mansoor@gulftrade.ae"],
      },
      {
        id: `${PREFIX}ev-fri-03`,
        title: "Ankara Şube Malzeme Sevkiyat Çıkışı",
        description: "Ankara Çankaya şubesi için ekipman ve sarf malzeme teslimatı.",
        ymd: "2026-12-11",
        startHour: 8,
        startMin: 30,
        durationMin: 180,
        location: "Merkez Depo → Ankara Çankaya",
        categoryId: `${PREFIX}cat-teslimat`,
        ownerId: adminId,
        resourceIds: [`${PREFIX}res-arac-3`],
      },
      // 7 & 8 Aralık 2026 (Bu haftanın başı — tamamlanmış & planlı)
      {
        id: `${PREFIX}ev-mon-01`,
        title: "Aralık Ayı Hedef Açılış Toplantısı",
        description: "Tüm departman yöneticileriyle yıl sonu kapanış hedefleri belirlendi.",
        ymd: "2026-12-07",
        startHour: 13,
        startMin: 30,
        durationMin: 90,
        location: "Yönetim Kurulu Salonu",
        categoryId: `${PREFIX}cat-yonetim`,
        status: "completed",
        ownerId: ceoId,
        resourceIds: [`${PREFIX}res-salon`],
        attendeeUserIds: [adminId, artId, devId, accId],
      },
      {
        id: `${PREFIX}ev-tue-01`,
        title: "Özel — Danışmanlık Sözleşme İncelemesi",
        description: "Gizli hukuki değerlendirme.",
        ymd: "2026-12-08",
        startHour: 16,
        startMin: 0,
        durationMin: 60,
        categoryId: `${PREFIX}cat-yonetim`,
        visibility: "private",
        ownerId: accId,
        createdById: accId,
      },
      // 5D. Çok Günlü ve Tüm Gün Etkinlikler (Aralık 2026 – Mart 2027)
      {
        id: `${PREFIX}ev-multi-01`,
        title: "İstanbul B2B Teknoloji ve ERP Fuarı Standı",
        description: "3 günlük fuar süresince canlı ürün sunumları ve potansiyel müşteri görüşmeleri.",
        ymd: "2026-12-14",
        endYmd: "2026-12-16",
        allDay: true,
        location: "İstanbul Fuar Merkezi Salon 4",
        categoryId: `${PREFIX}cat-musteri`,
        priority: "high",
        ownerId: ceoId,
        resourceIds: [`${PREFIX}res-arac-1`, `${PREFIX}res-ekip-1`],
        attendeeUserIds: [adminId, ceoId, artId],
      },
      {
        id: `${PREFIX}ev-multi-02`,
        title: "2026 Yıl Sonu Depo & Demirbaş Sayım Haftası",
        description: "Merkez ve şube stoklarının fiziki sayım ve sistem mutabakatı.",
        ymd: "2026-12-28",
        endYmd: "2026-12-30",
        allDay: true,
        location: "Merkez Depo & Şubeler",
        categoryId: `${PREFIX}cat-acil`,
        priority: "urgent",
        ownerId: accId,
      },
      {
        id: `${PREFIX}ev-multi-03`,
        title: "2027 Yıllık Strateji Çalıştayı (Offsite)",
        description: "Tüm ekip liderleriyle 2027 ürün ve satış yol haritası kampı.",
        ymd: "2027-01-14",
        endYmd: "2027-01-16",
        allDay: true,
        location: "Sapanca Konferans Merkezi",
        categoryId: `${PREFIX}cat-yonetim`,
        priority: "high",
        ownerId: ceoId,
        attendeeUserIds: [adminId, ceoId, artId, devId, accId],
      },
      {
        id: `${PREFIX}ev-multi-04`,
        title: "ISO 27001 Bilgi Güvenliği İç Denetim Süreci",
        description: "Sunucu, yetkilendirme ve denetim günlüğü uygunluk kontrolleri.",
        ymd: "2027-02-08",
        endYmd: "2027-02-10",
        allDay: true,
        location: "Levent Merkez Ofis",
        categoryId: `${PREFIX}cat-acil`,
        priority: "urgent",
        ownerId: adminId,
      },
      {
        id: `${PREFIX}ev-multi-05`,
        title: "Q1 Müşteri Başarı Zirvesi ve Eğitim Günleri",
        description: "Kurumsal müşteriler için 2 günlük ileri seviye ERP raporlama atölyesi.",
        ymd: "2027-02-24",
        endYmd: "2027-02-25",
        allDay: true,
        location: "Yönetim Kurulu Salonu",
        categoryId: `${PREFIX}cat-egitim`,
        ownerId: adminId,
        resourceIds: [`${PREFIX}res-salon`, `${PREFIX}res-ekip-1`],
      },
      {
        id: `${PREFIX}ev-multi-06`,
        title: "Bahar Sezonu Filo Yenileme ve Bakım Kampanyası",
        description: "Tüm ticari araçların sezonluk bakım ve muayene programı.",
        ymd: "2027-03-17",
        endYmd: "2027-03-19",
        allDay: true,
        location: "Merkez Garaj",
        categoryId: `${PREFIX}cat-bakim`,
        ownerId: adminId,
        resourceIds: [`${PREFIX}res-arac-2`],
      },
      // Tek günlük tüm gün etkinlikler
      {
        id: `${PREFIX}ev-allday-01`,
        title: "KDV ve Muhtasar Beyanname Son Günü",
        description: "Mali müşavirlik onayı ve e-Beyanname gönderim kontrolü.",
        ymd: "2026-12-26",
        allDay: true,
        categoryId: `${PREFIX}cat-tahsilat`,
        priority: "urgent",
        ownerId: accId,
      },
      {
        id: `${PREFIX}ev-allday-02`,
        title: "Yeni Yıl Fiyat Listesi ve Katalog Aktivasyonu",
        description: "2027 tarifelerinin hesaplama motorunda devreye alınması.",
        ymd: "2027-01-04",
        allDay: true,
        categoryId: `${PREFIX}cat-yonetim`,
        priority: "high",
        ownerId: adminId,
        relatedType: calcs[0] ? "calculation" : undefined,
        relatedId: calcs[0]?.id,
      },
      {
        id: `${PREFIX}ev-allday-03`,
        title: "İzmir Şube Saha Ziyareti",
        description: "İzmir Alsancak şubesi operasyon ve müşteri portföyü incelemesi.",
        ymd: "2027-01-22",
        allDay: true,
        location: "İzmir Alsancak Şubesi",
        categoryId: `${PREFIX}cat-musteri`,
        ownerId: ceoId,
      },
      {
        id: `${PREFIX}ev-allday-04`,
        title: "Q1 Sonu Gelir & Tahsilat Kapanışı",
        description: "İlk çeyrek bilanço ve nakit akış kapanış günü.",
        ymd: "2027-03-31",
        allDay: true,
        categoryId: `${PREFIX}cat-tahsilat`,
        priority: "urgent",
        ownerId: accId,
      },
    ]

    for (const item of thisWeekSpecials) {
      addEvent(item)
    }

    // 5E. Aralık 2026 – Mart 2027 Arasına Dağıtılmış 104 Gerçekçi Operasyonel Etkinlik (Toplam 140!)
    const templates = [
      {
        cat: `${PREFIX}cat-musteri`,
        titleFn: (c: any) => `${c?.company || c?.name || "Kurumsal Müşteri"} — Teklif ve Proje Değerlendirmesi`,
        desc: "Müşteri ihtiyaç analizi, kapsam netleştirme ve teslimat planlaması.",
        loc: "Toplantı Odası A — Boğaziçi",
        res: [`${PREFIX}res-oda-a`],
        prio: "high" as const,
        dur: 60,
      },
      {
        cat: `${PREFIX}cat-teslimat`,
        titleFn: (o: any) => `${o?.orderNumber || "Sipariş"} Sevkiyat ve Saha Teslimatı`,
        desc: "İrsaliye kontrolü, araç yüklemesi ve müşteri teslim tutanağı.",
        loc: "İstanbul Anadolu Yakası Dağıtım Rotası",
        res: [`${PREFIX}res-arac-1`],
        prio: "normal" as const,
        dur: 90,
      },
      {
        cat: `${PREFIX}cat-tahsilat`,
        titleFn: (f: any) => `Tahsilat Takibi — ${f?.category || "Cari Hesap"} Mutabakatı`,
        desc: "Fatura vadesi yaklaşan müşteri ile ödeme planı teyidi.",
        loc: "Finans Birimi",
        res: [] as string[],
        prio: "high" as const,
        dur: 45,
      },
      {
        cat: `${PREFIX}cat-egitim`,
        titleFn: () => "ERP Modülleri İleri Kullanım Atölyesi",
        desc: "Raporlama, filtreleme, şablon ve otomasyon senaryoları eğitimi.",
        loc: "Toplantı Odası B — Haliç",
        res: [`${PREFIX}res-oda-b`, `${PREFIX}res-ekip-1`],
        prio: "normal" as const,
        dur: 90,
      },
      {
        cat: `${PREFIX}cat-bakim`,
        titleFn: (v: any) => `${v?.plate || "Filo Aracı"} Periyodik Bakım & Kontrol`,
        desc: "Yağ, filtre, fren ve telematik sensör kontrolü.",
        loc: "Maslak Teknik Servis",
        res: [`${PREFIX}res-arac-2`],
        prio: "normal" as const,
        dur: 120,
      },
      {
        cat: `${PREFIX}cat-ekip`,
        titleFn: () => "Departmanlar Arası Proje Koordinasyon Toplantısı",
        desc: "Aktif görevlerin durum güncellemesi ve risk değerlendirmesi.",
        loc: "Toplantı Odası B — Haliç",
        res: [`${PREFIX}res-oda-b`],
        prio: "normal" as const,
        dur: 60,
      },
      {
        cat: `${PREFIX}cat-acil`,
        titleFn: (s: any) => `${s?.name || "Tedarikçi"} Acil İkmal & Termin Görüşmesi`,
        desc: "Kritik stok kalemleri için teslimat tarihinin öne çekilmesi.",
        loc: "Online (Video Görüşme)",
        res: [] as string[],
        prio: "urgent" as const,
        dur: 45,
      },
      {
        cat: `${PREFIX}cat-yonetim`,
        titleFn: () => "Bütçe, Kârlılık ve Kaynak Kapasite Değerlendirmesi",
        desc: "Şube bazlı gelir-gider performansı ve yatırım öncelikleri.",
        loc: "Yönetim Kurulu Salonu",
        res: [`${PREFIX}res-salon`],
        prio: "high" as const,
        dur: 90,
      },
    ]

    const tzRotation = ["Europe/Istanbul", "Europe/Istanbul", "Europe/Istanbul", "Europe/Istanbul", "Europe/Berlin", "Europe/London", "Asia/Dubai", "America/New_York"]
    const slotHours = [9, 10, 11, 13, 14, 15, 16]

    // 2026-12-03 .. 2027-03-30 arasında iş günlerine deterministik 104 etkinlik yerleştir
    let createdBulk = 0
    for (let dayOffset = -6; createdBulk < 104 && dayOffset <= 115; dayOffset++) {
      const ymd = addDaysToYmd(BASE_TODAY_YMD, dayOffset)
      const dow = new Date(ymd + "T12:00:00Z").getUTCDay()
      if (dow === 0 || dow === 6) continue // Hafta sonlarını sakin bırak (çalışma saatlerine uygun)
      if (ymd === "2027-01-01" || ymd === "2027-03-09") continue

      // Aralık 2026'da günde 2, Ocak-Mart'ta günde 1-2 etkinlik
      const perDay = Math.abs(dayOffset) <= 14 ? 2 : createdBulk % 3 === 0 ? 2 : 1
      for (let slotIdx = 0; slotIdx < perDay && createdBulk < 104; slotIdx++) {
        const idx = createdBulk
        const tpl = templates[idx % templates.length]
        const owner = ownerPool[idx % ownerPool.length]
        const hour = slotHours[(idx * 2 + slotIdx * 3) % slotHours.length]
        const tz = idx % 17 === 0 ? tzRotation[idx % tzRotation.length] : "Europe/Istanbul"

        let relatedType: string | undefined
        let relatedId: string | undefined
        let customerName: string | undefined
        let targetObj: any

        if (tpl.cat === `${PREFIX}cat-musteri` && customers.length > 0) {
          targetObj = pick(customers, idx)
          relatedType = "customer"
          relatedId = targetObj?.id
          customerName = targetObj?.company || targetObj?.name
        } else if (tpl.cat === `${PREFIX}cat-teslimat` && orders.length > 0) {
          targetObj = pick(orders, idx)
          relatedType = "order"
          relatedId = targetObj?.id
        } else if (tpl.cat === `${PREFIX}cat-tahsilat` && finances.length > 0) {
          targetObj = pick(finances, idx)
          relatedType = "finance"
          relatedId = targetObj?.id
        } else if (tpl.cat === `${PREFIX}cat-bakim` && vehicles.length > 0) {
          targetObj = pick(vehicles, idx)
          relatedType = "vehicle"
          relatedId = targetObj?.id
        } else if (tpl.cat === `${PREFIX}cat-acil` && suppliers.length > 0) {
          targetObj = pick(suppliers, idx)
          relatedType = "supplier"
          relatedId = targetObj?.id
        } else if (todos.length > 0 && idx % 5 === 0) {
          targetObj = pick(todos, idx)
          relatedType = "todo"
          relatedId = targetObj?.id
        } else if (calcs.length > 0 && idx % 7 === 0) {
          targetObj = pick(calcs, idx)
          relatedType = "calculation"
          relatedId = targetObj?.id
        }

        const isPrivateSample = idx === 12 || idx === 37 || idx === 68
        const isPast = ymd < BASE_TODAY_YMD
        const isCancelledSample = idx === 23 || idx === 55

        // Kaynak çakışması oluşmasın diye her 3 etkinlikten 1'ine kaynak bağla
        const useResource = idx % 3 === 0 && tpl.res.length > 0 ? tpl.res : []

        addEvent({
          id: `${PREFIX}ev-bulk-${String(idx + 1).padStart(3, "0")}`,
          title: isPrivateSample
            ? `Özel Yönetici Görüşmesi #${idx + 1}`
            : tpl.titleFn(targetObj),
          description: tpl.desc,
          ymd,
          startHour: hour,
          startMin: slotIdx === 1 ? 30 : 0,
          durationMin: tpl.dur,
          timezone: tz,
          location: tpl.loc,
          videoUrl: idx % 4 === 0 ? `https://meet.jit.si/sunum-erp-mtg-${idx + 1}` : undefined,
          categoryId: tpl.cat,
          priority: tpl.prio,
          status: isCancelledSample ? "cancelled" : isPast ? "completed" : "scheduled",
          visibility: isPrivateSample ? "private" : idx % 5 === 0 ? "public" : "team",
          busyStatus: idx % 19 === 0 ? "tentative" : "busy",
          ownerId: owner,
          createdById: idx % 9 === 0 ? adminId : owner,
          relatedType,
          relatedId,
          customerName,
          resourceIds: useResource,
          attendeeUserIds: [ownerPool[(idx + 1) % ownerPool.length]],
          externalEmails: idx % 6 === 0 ? [`iletisim${idx + 1}@musteri-ornek.com.tr`] : [],
        })
        createdBulk++
      }
    }

    // ── 6. 1 ICS Abonelik Bağlantısı + 3 Kayıtlı Filtre ──
    insertIfMissing(
      db,
      "calendarFeedToken",
      {
        id: `${PREFIX}feed-01`,
        branchId: BRANCH_ID,
        userId: adminId,
        label: "Yönetici Kişisel ICS Aboneliği (Demo)",
        token: "tkv1_demo_feed_a9f4c2e8b1d70365f2a8c4e1b9d6023a",
        includePrivateAsBusy: true,
        filterJson: null,
        expiresAt: null,
        revokedAt: null,
        lastAccessedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      inserted,
      skipped
    )

    const savedFilters = [
      {
        id: `${PREFIX}flt-01`,
        name: "Müşteri Toplantıları & Sunumlar",
        isShared: true,
        isDefault: false,
        filterJson: JSON.stringify({ categoryIds: [`${PREFIX}cat-musteri`], viewMode: "week" }),
      },
      {
        id: `${PREFIX}flt-02`,
        name: "Kritik & Yüksek Öncelikli İşler",
        isShared: true,
        isDefault: false,
        filterJson: JSON.stringify({ priorities: ["high", "urgent"], viewMode: "agenda" }),
      },
      {
        id: `${PREFIX}flt-03`,
        name: "Oda ve Filo Araç Planı",
        isShared: true,
        isDefault: false,
        filterJson: JSON.stringify({
          resourceIds: [`${PREFIX}res-oda-a`, `${PREFIX}res-arac-1`, `${PREFIX}res-arac-2`],
          viewMode: "resource",
        }),
      },
    ]
    for (const flt of savedFilters) {
      insertIfMissing(
        db,
        "calendarSavedFilter",
        {
          ...flt,
          branchId: BRANCH_ID,
          userId: adminId,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    return {
      moduleKey: "takvim-parca1-demo",
      inserted,
      skippedExisting: skipped.count,
      repairedAnomalies: 0,
    }
  },
}
