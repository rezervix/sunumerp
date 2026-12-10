/**
 * Sunum ERP — Takvim Modülü Parça 2 Demo Seed Modülü (İş Birliği, Otomasyon & Analitik)
 *
 * KURALLAR:
 * - Mevcut `lib/logistics/seed/framework.ts` demo kilidi, otomatik yedekleme,
 *   bütünlük doğrulaması ve geri alma (rollback) çerçevesini kullanır.
 * - Tamamen idempotenttir (2. çalıştırmada 0 kayıt ekler).
 * - Tüm kayıtlar `tkv2-` ön eki taşır; mevcut demo kullanıcı, müşteri, sipariş,
 *   finans, görev, araç, tedarikçi, sevkiyat, iade ve not şablonu kayıtlarına
 *   doğrudan bağlanır, kopya üretmez.
 */

import crypto from "crypto"
import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"
import { addDaysToYmd, allDayYmdToUtcBounds, zonedLocalToUtc } from "../pure/timezone"
import { AUTO_SYNC_MODULES_CATALOG } from "../pure/part2Types"

const PREFIX = "tkv2-"
const P1 = "tkv1-"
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

function makeEventBase(params: {
  id: string
  title: string
  description?: string | null
  startYmd: string
  startHour?: number
  startMinute?: number
  durationMinutes?: number
  allDay?: boolean
  allDayEndYmd?: string
  timezone?: string
  ownerId: string
  createdById?: string
  categoryId: string
  color?: string
  priority?: "low" | "normal" | "high" | "urgent"
  status?: "scheduled" | "completed" | "cancelled"
  visibility?: "public" | "team" | "private"
  busyStatus?: "busy" | "free" | "tentative" | "out_of_office"
  location?: string | null
  videoUrl?: string | null
  customerId?: string | null
  customerName?: string | null
  relatedType?: string | null
  relatedId?: string | null
  sourceType?: string
  sourceId?: string | null
  approvalStatus?: "approved" | "pending_approval" | "rejected"
  approvalRequestedAt?: string | null
  approvedById?: string | null
  approvedAt?: string | null
  approvalNote?: string | null
  prepNote?: string | null
  minutesNoteId?: string | null
  minutesText?: string | null
  templateId?: string | null
  actualMinutes?: number | null
  loggedTimeEntryId?: string | null
  rescheduleCount?: number
  cancelledAt?: string | null
  cancelReason?: string | null
  nowIso: string
}): Record<string, any> {
  const tz = params.timezone || "Europe/Istanbul"
  let startDate: string
  let endDate: string
  let allDayStartDate: string | null = null
  let allDayEndDate: string | null = null

  if (params.allDay) {
    const endYmd = params.allDayEndYmd || params.startYmd
    const bounds = allDayYmdToUtcBounds(params.startYmd, endYmd)
    startDate = bounds.startUtc.toISOString()
    endDate = bounds.endUtc.toISOString()
    allDayStartDate = params.startYmd
    allDayEndDate = endYmd
  } else {
    const sh = params.startHour ?? 10
    const sm = params.startMinute ?? 0
    const dur = params.durationMinutes ?? 60
    const startUtc = new Date(isoAt(params.startYmd, sh, sm, tz))
    const endUtc = new Date(startUtc.getTime() + dur * 60000)
    startDate = startUtc.toISOString()
    endDate = endUtc.toISOString()
  }

  return {
    id: params.id,
    branchId: BRANCH_ID,
    title: params.title,
    description: params.description ?? null,
    userId: params.ownerId,
    ownerId: params.ownerId,
    createdById: params.createdById ?? params.ownerId,
    customerId: params.customerId ?? null,
    customerName: params.customerName ?? null,
    startDate,
    endDate,
    allDay: Boolean(params.allDay),
    allDayStartDate,
    allDayEndDate,
    timezone: tz,
    color: params.color || "#3B82F6",
    location: params.location ?? null,
    videoUrl: params.videoUrl ?? null,
    categoryId: params.categoryId,
    priority: params.priority ?? "normal",
    status: params.status ?? "scheduled",
    visibility: params.visibility ?? "team",
    busyStatus: params.busyStatus ?? "busy",
    relatedType: params.relatedType ?? null,
    relatedId: params.relatedId ?? null,
    recurrenceRule: null,
    recurrenceParentId: null,
    sourceType: params.sourceType ?? "manual",
    sourceId: params.sourceId ?? null,
    icsUid: `${params.id}@takvim.sunumerp.local`,
    attachmentsJson: null,
    version: 1 + (params.rescheduleCount ?? 0),
    approvalStatus: params.approvalStatus ?? "approved",
    approvalRequestedAt: params.approvalRequestedAt ?? null,
    approvedById: params.approvedById ?? null,
    approvedAt: params.approvedAt ?? null,
    approvalNote: params.approvalNote ?? null,
    prepNote: params.prepNote ?? null,
    minutesNoteId: params.minutesNoteId ?? null,
    minutesText: params.minutesText ?? null,
    templateId: params.templateId ?? null,
    clientSyncId: null,
    actualMinutes: params.actualMinutes ?? null,
    loggedTimeEntryId: params.loggedTimeEntryId ?? null,
    rescheduleCount: params.rescheduleCount ?? 0,
    cancelledAt: params.cancelledAt ?? null,
    cancelReason: params.cancelReason ?? null,
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  }
}

export const parca2TakvimIsbirligiSeedModule: LogisticsSeedModule = {
  moduleKey: "takvim-parca2-isbirligi",
  phase: 2,
  seededIdsByCollection: {},
  seededIdPrefixes: [PREFIX],

  seed(db: Record<string, any[]>) {
    const inserted: Record<string, number> = {}
    const skipped = { count: 0 }
    const nowIso = "2026-12-09T08:15:00.000Z"

    // Mevcut demo kayıtlarına referans (kopya üretilmez)
    const users = (db.user || []).filter((u) => u && u.id)
    const customers = (db.customer || []).filter((c) => c && c.id)
    const orders = (db.order || []).filter((o) => o && o.id)
    const finances = (db.finance || []).filter((f) => f && f.id)
    const todos = (db.todo || []).filter((t) => t && t.id && !t.isDeleted && !String(t.id).startsWith(PREFIX))
    const vehicles = (db.lojistikVehicle || []).filter((v) => v && v.id)
    const vehicleDocs = (db.lojistikVehicleDocument || []).filter((d) => d && d.id)
    const vehicleMaint = (db.lojistikVehicleMaintenancePlan || []).filter((m) => m && m.id)
    const rmas = (db.returnRmaRecord || []).filter((r) => r && r.id)
    const shipments = (db.lojistikShipmentTrip || []).filter((s) => s && s.id)
    const pos = (db.lojistikPurchaseOrder || []).filter((p) => p && p.id)
    const suppliers = (db.supplier || []).filter((s) => s && s.id)
    const noteTemplates = (db.noteTemplate || []).filter((t) => t && t.id)
    const rentRes = (db.turizmRentReservation || []).filter((r) => r && r.id)
    const hotelRes = (db.turizmHotelReservation || []).filter((r) => r && r.id)
    const tourBookings = (db.turizmTourBooking || []).filter((r) => r && r.id)

    const pick = <T,>(arr: T[], idx: number): T | undefined =>
      arr.length > 0 ? arr[idx % arr.length] : undefined

    const ceoId = users.find((u) => u.id === "local-debug-user")?.id || users[0]?.id || "local-debug-user"
    const adminId = users.find((u) => u.id === "user-admin")?.id || users[1]?.id || ceoId
    const artId = users.find((u) => u.id === "user-art-director")?.id || pick(users, 2)?.id || adminId
    const copyId = users.find((u) => u.id === "user-copywriter")?.id || pick(users, 3)?.id || adminId
    const devId = users.find((u) => u.id === "user-developer")?.id || pick(users, 4)?.id || adminId
    const accId = users.find((u) => u.id === "user-accountant")?.id || pick(users, 5)?.id || adminId
    const salesId = users.find((u) => u.id === "user-sales")?.id || pick(users, 7)?.id || adminId
    const hrId = users.find((u) => u.id === "user-hr")?.id || pick(users, 6)?.id || adminId
    const ownerPool = [ceoId, adminId, artId, copyId, devId, accId, salesId, hrId]

    const userById = (id: string) => users.find((u) => u.id === id)
    const meetingNoteTplId =
      noteTemplates.find((t) => String(t.title || t.name || "").toLowerCase().includes("toplant"))?.id ||
      noteTemplates[0]?.id ||
      null

    const catMusteri = `${P1}cat-musteri`
    const catEkip = `${P1}cat-ekip`
    const catTeslimat = `${P1}cat-teslimat`
    const catEgitim = `${P1}cat-egitim`
    const catBakim = `${P1}cat-bakim`
    const catTahsilat = `${P1}cat-tahsilat`
    const catAcil = `${P1}cat-acil`
    const catYonetim = `${P1}cat-yonetim`
    const allCats = [catMusteri, catEkip, catTeslimat, catEgitim, catBakim, catTahsilat, catAcil, catYonetim]

    const resOdaA = `${P1}res-oda-a`
    const resOdaB = `${P1}res-oda-b`
    const resSalon = `${P1}res-salon`
    const resArac1 = `${P1}res-arac-1`
    const resArac2 = `${P1}res-arac-2`
    const allResources = [resOdaA, resOdaB, resSalon, resArac1, resArac2]

    // ── 1. YETKİ & DELEGASYON (5 CalendarShare kaydı: yönetici-asistan, editör, serbest/meşgul, ekip takvimi) ──
    const shares = [
      {
        id: `${PREFIX}share-01`,
        branchId: BRANCH_ID,
        ownerUserId: ceoId,
        targetType: "user",
        targetUserId: adminId,
        targetRoleName: null,
        targetDepartment: null,
        level: "delegate",
        canViewPrivate: true,
        isAssistant: true,
        displayColorKey: "navy",
        isVisibleInSidebar: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}share-02`,
        branchId: BRANCH_ID,
        ownerUserId: adminId,
        targetType: "user",
        targetUserId: artId,
        targetRoleName: null,
        targetDepartment: null,
        level: "edit",
        canViewPrivate: false,
        isAssistant: false,
        displayColorKey: "indigo",
        isVisibleInSidebar: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}share-03`,
        branchId: BRANCH_ID,
        ownerUserId: ceoId,
        targetType: "user",
        targetUserId: salesId,
        targetRoleName: null,
        targetDepartment: null,
        level: "free_busy",
        canViewPrivate: false,
        isAssistant: false,
        displayColorKey: "sky",
        isVisibleInSidebar: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}share-04`,
        branchId: BRANCH_ID,
        ownerUserId: ceoId,
        targetType: "department",
        targetUserId: null,
        targetRoleName: null,
        targetDepartment: "Kreatif & Tasarım",
        level: "view_details",
        canViewPrivate: false,
        isAssistant: false,
        displayColorKey: "teal",
        isVisibleInSidebar: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}share-05`,
        branchId: BRANCH_ID,
        ownerUserId: artId,
        targetType: "user",
        targetUserId: ceoId,
        targetRoleName: null,
        targetDepartment: null,
        level: "view_details",
        canViewPrivate: false,
        isAssistant: false,
        displayColorKey: "rose",
        isVisibleInSidebar: true,
        createdById: artId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]
    for (const s of shares) insertIfMissing(db, "calendarShare", s, inserted, skipped)

    // ── 2. ONAY KURALLARI & ONAY BEKLEYEN TALEPLER ──
    const approvalRules = [
      {
        id: `${PREFIX}apr-rule-01`,
        branchId: BRANCH_ID,
        name: "Yönetim Kurulu Salonu Rezervasyon Onayı",
        ruleType: "resource",
        targetOwnerId: null,
        targetResourceId: resSalon,
        targetCategoryId: null,
        approverUserId: ceoId,
        approverRoleName: "ADMIN",
        isActive: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}apr-rule-02`,
        branchId: BRANCH_ID,
        name: "Genel Müdür Takvimine Asistan Dışı Davet Onayı",
        ruleType: "owner_non_delegate",
        targetOwnerId: ceoId,
        targetResourceId: null,
        targetCategoryId: null,
        approverUserId: adminId,
        approverRoleName: null,
        isActive: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]
    for (const r of approvalRules) insertIfMissing(db, "calendarApprovalRule", r, inserted, skipped)

    const c0 = pick(customers, 0)
    const c1 = pick(customers, 1)
    const c2 = pick(customers, 2)
    const o0 = pick(orders, 0)

    const pendingEvents = [
      makeEventBase({
        id: `${PREFIX}ev-pend-01`,
        title: "2027 Q1 Ajans Yatırım & Bütçe Sunumu (Salon Onay Talebi)",
        description: "Yönetim Kurulu Salonu 18 kişilik düzen ve projeksiyon kurulumu talep edildi.",
        startYmd: addDaysToYmd(BASE_TODAY_YMD, 1), // 2026-12-10
        startHour: 14,
        startMinute: 0,
        durationMinutes: 90,
        ownerId: artId,
        createdById: artId,
        categoryId: catYonetim,
        priority: "high",
        location: "Levent Merkez Kat 5 — Yönetim Kurulu Salonu",
        approvalStatus: "pending_approval",
        approvalRequestedAt: nowIso,
        nowIso,
      }),
      makeEventBase({
        id: `${PREFIX}ev-pend-02`,
        title: "Yeni Kurumsal Tedarikçi Değerlendirme Toplantısı",
        description: "Satış ekibinden Genel Müdür takvimine açılan ön tanışma talebi (asistan dışı).",
        startYmd: addDaysToYmd(BASE_TODAY_YMD, 2), // 2026-12-11
        startHour: 10,
        startMinute: 0,
        durationMinutes: 60,
        ownerId: ceoId,
        createdById: salesId,
        categoryId: catMusteri,
        priority: "normal",
        customerId: c1?.id ?? null,
        customerName: c1?.company || c1?.name || null,
        relatedType: c1 ? "customer" : null,
        relatedId: c1?.id ?? null,
        location: "Toplantı Odası A — Boğaziçi",
        approvalStatus: "pending_approval",
        approvalRequestedAt: nowIso,
        nowIso,
      }),
      makeEventBase({
        id: `${PREFIX}ev-pend-03`,
        title: "VIP Müşteri Yıl Sonu Gala Brifingi (Salon Talebi)",
        description: "Müşteri lansman provası için büyük salon talebi; onaylanana kadar kaynak bloklu.",
        startYmd: addDaysToYmd(BASE_TODAY_YMD, 5), // 2026-12-14
        startHour: 15,
        startMinute: 0,
        durationMinutes: 120,
        ownerId: copyId,
        createdById: copyId,
        categoryId: catMusteri,
        priority: "high",
        customerId: c2?.id ?? null,
        customerName: c2?.company || c2?.name || null,
        relatedType: c2 ? "customer" : null,
        relatedId: c2?.id ?? null,
        location: "Levent Merkez Kat 5 — Yönetim Kurulu Salonu",
        approvalStatus: "pending_approval",
        approvalRequestedAt: nowIso,
        nowIso,
      }),
    ]
    for (const ev of pendingEvents) insertIfMissing(db, "appointment", ev, inserted, skipped)

    // Onay bekleyen salon rezervasyonları (kaynağı bloklar)
    for (const [idx, ev] of [pendingEvents[0], pendingEvents[2]].entries()) {
      insertIfMissing(
        db,
        "calendarResourceBooking",
        {
          id: `${PREFIX}rb-pend-0${idx + 1}`,
          branchId: BRANCH_ID,
          eventId: ev.id,
          resourceId: resSalon,
          startDate: ev.startDate,
          endDate: ev.endDate,
          status: "confirmed",
          notes: "Onay bekleyen talep — karar verilene kadar bloklu",
          createdById: ev.createdById,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // ── 3. TOPLANTI ŞABLONLARI (7 Şablon: 4 Ortak + 3 Kişisel) ──
    const templates = [
      {
        id: `${PREFIX}tpl-01`,
        branchId: BRANCH_ID,
        ownerId: null,
        scope: "shared",
        name: "Müşteri Keşif & Teklif Görüşmesi",
        defaultTitle: "{müşteri} — Keşif ve Teklif Sunumu ({tarih})",
        durationMinutes: 60,
        categoryId: catMusteri,
        defaultResourceIdsJson: JSON.stringify([resOdaA]),
        defaultAttendeesJson: JSON.stringify([
          { userId: salesId, role: "required" },
          { userId: artId, role: "optional" },
        ]),
        defaultRemindersJson: JSON.stringify([
          { minutesBefore: 30, channels: ["in_app", "web_push"] },
          { minutesBefore: 1440, channels: ["in_app"] },
        ]),
        agendaItemsJson: JSON.stringify([
          { title: "Müşteri ihtiyaç ve kapsam özeti", durationMinutes: 15, isActionItem: false },
          { title: "Fiyatlandırma senaryoları ve teslim takvimi", durationMinutes: 25, isActionItem: false },
          { title: "Revize teklif dokümanının paylaşılması", durationMinutes: 10, isActionItem: true },
          { title: "Sonraki adımlar ve onay tarihi", durationMinutes: 10, isActionItem: true },
        ]),
        relatedType: "customer",
        descriptionTemplate: "{müşteri} için {tarih} tarihli keşif ve teklif sunumu görüşmesi.",
        linkedNoteTemplateId: meetingNoteTplId,
        isActive: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-02`,
        branchId: BRANCH_ID,
        ownerId: null,
        scope: "shared",
        name: "Haftalık Ekip Sprint Senkronu",
        defaultTitle: "Haftalık Sprint Planlama & Engel Kontrolü ({tarih})",
        durationMinutes: 45,
        categoryId: catEkip,
        defaultResourceIdsJson: JSON.stringify([resOdaB]),
        defaultAttendeesJson: JSON.stringify([
          { userId: devId, role: "required" },
          { userId: artId, role: "required" },
          { userId: copyId, role: "required" },
        ]),
        defaultRemindersJson: JSON.stringify([{ minutesBefore: 15, channels: ["in_app"] }]),
        agendaItemsJson: JSON.stringify([
          { title: "Geçen hafta tamamlanan işler", durationMinutes: 10, isActionItem: false },
          { title: "Bu haftanın öncelikli teslimatları", durationMinutes: 20, isActionItem: false },
          { title: "Engeller ve bağımlılık kararları", durationMinutes: 15, isActionItem: true },
        ]),
        relatedType: "todo",
        descriptionTemplate: "{tarih} haftalık sprint planlama toplantısı.",
        linkedNoteTemplateId: meetingNoteTplId,
        isActive: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-03`,
        branchId: BRANCH_ID,
        ownerId: null,
        scope: "shared",
        name: "Yönetim Kurulu Değerlendirme",
        defaultTitle: "Yönetim Kurulu Finans & Operasyon Özeti ({tarih})",
        durationMinutes: 90,
        categoryId: catYonetim,
        defaultResourceIdsJson: JSON.stringify([resSalon]),
        defaultAttendeesJson: JSON.stringify([
          { userId: ceoId, role: "required" },
          { userId: adminId, role: "required" },
          { userId: accId, role: "required" },
        ]),
        defaultRemindersJson: JSON.stringify([
          { minutesBefore: 60, channels: ["in_app", "web_push"] },
          { minutesBefore: 1440, channels: ["in_app"] },
        ]),
        agendaItemsJson: JSON.stringify([
          { title: "Gelir-gider, nakit akışı ve tahsilat raporu", durationMinutes: 30, isActionItem: false },
          { title: "Müşteri portföyü ve büyük fırsatlar", durationMinutes: 30, isActionItem: false },
          { title: "Yatırım, filo ve personel kararları", durationMinutes: 30, isActionItem: true },
        ]),
        relatedType: "finance",
        descriptionTemplate: "{tarih} dönem sonu yönetim kurulu toplantısı.",
        linkedNoteTemplateId: meetingNoteTplId,
        isActive: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-04`,
        branchId: BRANCH_ID,
        ownerId: null,
        scope: "shared",
        name: "Saha Teslimat & Sevkiyat Brifingi",
        defaultTitle: "{müşteri} — Saha Sevkiyat & Kurulum Brifingi",
        durationMinutes: 30,
        categoryId: catTeslimat,
        defaultResourceIdsJson: JSON.stringify([resArac1]),
        defaultAttendeesJson: JSON.stringify([{ userId: adminId, role: "required" }]),
        defaultRemindersJson: JSON.stringify([{ minutesBefore: 30, channels: ["in_app", "web_push"] }]),
        agendaItemsJson: JSON.stringify([
          { title: "Araç yükleme, evrak ve irsaliye kontrolü", durationMinutes: 15, isActionItem: false },
          { title: "Müşteri teslimat penceresi ve iletişim teyidi", durationMinutes: 15, isActionItem: true },
        ]),
        relatedType: "order",
        descriptionTemplate: "{müşteri} teslimatı için araç ve saha ekibi brifingi ({tarih}).",
        linkedNoteTemplateId: null,
        isActive: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-05`,
        branchId: BRANCH_ID,
        ownerId: adminId,
        scope: "personal",
        name: "1:1 Birebir Ekip Görüşmesi",
        defaultTitle: "Birebir Performans & Geri Bildirim ({tarih})",
        durationMinutes: 30,
        categoryId: catEkip,
        defaultResourceIdsJson: JSON.stringify([resOdaB]),
        defaultAttendeesJson: JSON.stringify([]),
        defaultRemindersJson: JSON.stringify([{ minutesBefore: 10, channels: ["in_app"] }]),
        agendaItemsJson: JSON.stringify([
          { title: "Haftalık ilerleme ve motivasyon", durationMinutes: 15, isActionItem: false },
          { title: "Destek gereken alanlar ve aksiyonlar", durationMinutes: 15, isActionItem: true },
        ]),
        relatedType: null,
        descriptionTemplate: "Kişisel birebir görüşme şablonu ({tarih}).",
        linkedNoteTemplateId: null,
        isActive: true,
        createdById: adminId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-06`,
        branchId: BRANCH_ID,
        ownerId: ceoId,
        scope: "personal",
        name: "VIP Müşteri Yönetici Ziyareti",
        defaultTitle: "{müşteri} — Üst Yönetim Ziyareti ({tarih})",
        durationMinutes: 60,
        categoryId: catMusteri,
        defaultResourceIdsJson: JSON.stringify([resOdaA]),
        defaultAttendeesJson: JSON.stringify([
          { userId: ceoId, role: "required" },
          { userId: adminId, role: "optional" },
        ]),
        defaultRemindersJson: JSON.stringify([{ minutesBefore: 60, channels: ["in_app", "web_push"] }]),
        agendaItemsJson: JSON.stringify([
          { title: "Stratejik iş birliği değerlendirmesi", durationMinutes: 30, isActionItem: false },
          { title: "2027 yıllık sözleşme yenileme şartları", durationMinutes: 30, isActionItem: true },
        ]),
        relatedType: "customer",
        descriptionTemplate: "{müşteri} üst yönetimiyle {tarih} tarihli değerlendirme.",
        linkedNoteTemplateId: meetingNoteTplId,
        isActive: true,
        createdById: ceoId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}tpl-07`,
        branchId: BRANCH_ID,
        ownerId: devId,
        scope: "personal",
        name: "Teknik Mimari & Kod İnceleme",
        defaultTitle: "Teknik Tasarım İncelemesi ({tarih})",
        durationMinutes: 45,
        categoryId: catEgitim,
        defaultResourceIdsJson: JSON.stringify([]),
        defaultAttendeesJson: JSON.stringify([{ userId: devId, role: "required" }]),
        defaultRemindersJson: JSON.stringify([{ minutesBefore: 15, channels: ["in_app"] }]),
        agendaItemsJson: JSON.stringify([
          { title: "Veri modeli ve API sözleşmesi incelemesi", durationMinutes: 25, isActionItem: false },
          { title: "Performans ve güvenlik kontrol maddeleri", durationMinutes: 20, isActionItem: true },
        ]),
        relatedType: "todo",
        descriptionTemplate: "Teknik tasarım inceleme oturumu.",
        linkedNoteTemplateId: null,
        isActive: true,
        createdById: devId,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]
    for (const t of templates) insertIfMissing(db, "calendarMeetingTemplate", t, inserted, skipped)

    // ── 4. DAVET & YANIT ÖRNEKLERİ (İç + Dış E-posta, Kabul/Red/Belki/Yanıt Yok + Yeni Zaman Önerisi) ──
    const rsvpEv1 = makeEventBase({
      id: `${PREFIX}ev-rsvp-01`,
      title: "Ziraat Bankası 2027 Dijital Kampanya Başlangıç Toplantısı",
      description: "2027 Q1 dijital medya ve kreatif lansman planı, teslim takvimi ve bütçe mutabakatı.",
      startYmd: addDaysToYmd(BASE_TODAY_YMD, 1), // 2026-12-10
      startHour: 10,
      startMinute: 30,
      durationMinutes: 60,
      ownerId: ceoId,
      createdById: adminId, // Asistan (adminId) tarafından Yönetici (ceoId) adına oluşturuldu!
      categoryId: catMusteri,
      priority: "high",
      location: "Levent Merkez Kat 3 — Toplantı Odası A",
      videoUrl: "https://meet.sunumerp.example.com/ziraat-2027-kickoff",
      customerId: c0?.id ?? null,
      customerName: c0?.company || c0?.name || "Ziraat Bankası",
      relatedType: o0 ? "order" : c0 ? "customer" : null,
      relatedId: o0?.id ?? c0?.id ?? null,
      templateId: `${PREFIX}tpl-01`,
      prepNote: "Sunum öncesi güncel medya planı PDF dosyasını ve Q4 performans metriklerini kontrol edelim.",
      nowIso,
    })

    const rsvpEv2 = makeEventBase({
      id: `${PREFIX}ev-rsvp-02`,
      title: "Lojistik & Filo Kış Operasyon Hazırlık Toplantısı",
      description: "Kış lastiği geçişi, soğuk zincir rota süreleri ve saha teslimat SLA hedefleri.",
      startYmd: BASE_TODAY_YMD, // BUGÜN 2026-12-09
      startHour: 15,
      startMinute: 30,
      durationMinutes: 60,
      ownerId: adminId,
      createdById: adminId,
      categoryId: catTeslimat,
      priority: "high",
      location: "Levent Merkez Kat 2 — Toplantı Odası B",
      relatedType: vehicles[0] ? "vehicle" : null,
      relatedId: vehicles[0]?.id ?? null,
      prepNote: "Araç bakım planı ve şoför vardiya listesini masada hazır bulunduralım.",
      nowIso,
    })

    insertIfMissing(db, "appointment", rsvpEv1, inserted, skipped)
    insertIfMissing(db, "appointment", rsvpEv2, inserted, skipped)

    const rsvpAttendees = [
      {
        id: `${PREFIX}att-01`,
        eventId: rsvpEv1.id,
        userId: ceoId,
        email: userById(ceoId)?.email || "murat@cicekana.com",
        name: userById(ceoId)?.fullName || "Murat Çiçek",
        role: "required",
        responseStatus: "accepted",
        comment: "Asistan üzerinden onaylandı.",
        respondedAt: "2026-12-08T14:20:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_int_ceo",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T11:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-02`,
        eventId: rsvpEv1.id,
        userId: artId,
        email: userById(artId)?.email || "melis.sen@cicekana.com",
        name: userById(artId)?.fullName || "Melis Şen",
        role: "required",
        responseStatus: "accepted",
        comment: "Kreatif taslaklarla katılıyorum.",
        respondedAt: "2026-12-08T15:05:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_int_art",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T11:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-03`,
        eventId: rsvpEv1.id,
        userId: devId,
        email: userById(devId)?.email || "emre.yildirim@cicekana.com",
        name: userById(devId)?.fullName || "Emre Yıldırım",
        role: "required",
        responseStatus: "tentative",
        comment: "Sabah teknik sürüm toplantısıyla kesişiyor, öğleden sonra öneriyorum.",
        respondedAt: "2026-12-08T16:10:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_int_dev",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 1), 13, 30),
        proposedEndDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 1), 14, 30),
        proposedNote: "13:30–14:30 aralığında tüm teknik ekip tam kadro katılabilir.",
        invitedAt: "2026-12-08T11:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-04`,
        eventId: rsvpEv1.id,
        userId: accId,
        email: userById(accId)?.email || "kemal.ozturk@cicekana.com",
        name: userById(accId)?.fullName || "Kemal Öztürk",
        role: "optional",
        responseStatus: "declined",
        comment: "Finans mutabakat komitesiyle çakışıyor; bütçe tablosunu önceden paylaştım.",
        respondedAt: "2026-12-08T16:40:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_int_acc",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T11:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-05`,
        eventId: rsvpEv1.id,
        userId: copyId,
        email: userById(copyId)?.email || "cem.aslan@cicekana.com",
        name: userById(copyId)?.fullName || "Cem Aslan",
        role: "required",
        responseStatus: "needs_action",
        comment: null,
        respondedAt: null,
        rsvpToken: "tkv2_rsvp_demo_int_copy",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T11:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-06`,
        eventId: rsvpEv1.id,
        userId: null,
        email: "selin.aydin@ziraat-partner.example.com",
        name: "Selin Aydın (Dış Katılımcı — Marka Müdürü)",
        role: "required",
        responseStatus: "needs_action",
        comment: null,
        respondedAt: null,
        rsvpToken: "tkv2_rsvp_demo_ext_ziraat_2026",
        rsvpTokenExpiresAt: "2027-01-31T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T11:05:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-07`,
        eventId: rsvpEv2.id,
        userId: adminId,
        email: userById(adminId)?.email || "admin@cicekana.com",
        name: userById(adminId)?.fullName || "Sistem Yöneticisi",
        role: "required",
        responseStatus: "accepted",
        comment: null,
        respondedAt: "2026-12-09T07:30:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_int_admin2",
        rsvpTokenExpiresAt: "2027-01-15T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T17:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: `${PREFIX}att-08`,
        eventId: rsvpEv2.id,
        userId: null,
        email: "hakan.karaca@marmaralojistik.example.com",
        name: "Hakan Karaca (Dış Saha Koordinatörü)",
        role: "required",
        responseStatus: "accepted",
        comment: "Kış lastiği stok raporu ile katılacağım.",
        respondedAt: "2026-12-09T07:50:00.000Z",
        rsvpToken: "tkv2_rsvp_demo_ext_lojistik_2026",
        rsvpTokenExpiresAt: "2027-01-31T23:59:59.000Z",
        proposedStartDate: null,
        proposedEndDate: null,
        proposedNote: null,
        invitedAt: "2026-12-08T17:00:00.000Z",
        lastNotifiedVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
    ]
    for (const a of rsvpAttendees) insertIfMissing(db, "calendarAttendee", a, inserted, skipped)

    // ── 5. GÜNDEMLİ TOPLANTILAR + TUTANAK NOTLARI + AKSİYON GÖREVLERİ + ZAMAN KAYITLARI ──
    const minutesNote1Id = `${PREFIX}note-01`
    const minutesNote2Id = `${PREFIX}note-02`
    const todoAct1Id = `${PREFIX}todo-01`
    const todoAct2Id = `${PREFIX}todo-02`
    const todoAct3Id = `${PREFIX}todo-03`
    const te1Id = `${PREFIX}te-01`
    const te2Id = `${PREFIX}te-02`
    const te3Id = `${PREFIX}te-03`

    const agEv1 = makeEventBase({
      id: `${PREFIX}ev-ag-01`,
      title: "Haftalık Ürün, Satış & Lojistik Koordinasyon Toplantısı",
      description: "Aralık ayı teslimat kapasitesi, yeni teklif hattı ve müşteri geri bildirimlerinin gözden geçirilmesi.",
      startYmd: BASE_TODAY_YMD, // BUGÜN 2026-12-09 10:00-11:00
      startHour: 10,
      startMinute: 0,
      durationMinutes: 60,
      ownerId: ceoId,
      createdById: ceoId,
      categoryId: catEkip,
      priority: "high",
      status: "completed",
      location: "Levent Merkez Kat 3 — Toplantı Odası A",
      templateId: `${PREFIX}tpl-02`,
      prepNote: "Her ekip lideri bekleyen kritik sipariş ve araç kapasite özetini 2 slayt halinde paylaşsın.",
      minutesNoteId: minutesNote1Id,
      minutesText: "Karar 1: Soğuk zincir teslimat slotları 08:00–13:00 arasına yoğunlaştırılacak. Karar 2: Ziraat Bankası revize teklifi 11 Aralık'ta iletilecek.",
      actualMinutes: 65,
      loggedTimeEntryId: te1Id,
      nowIso,
    })

    const agEv2 = makeEventBase({
      id: `${PREFIX}ev-ag-02`,
      title: "2027 Tedarikçi Çerçeve Sözleşme & Fiyat Gözden Geçirmesi",
      description: "Ana tedarikçilerle 2027 dönem fiyat sabitleme, ödeme vadesi ve teslim SLA görüşmesi.",
      startYmd: addDaysToYmd(BASE_TODAY_YMD, -1), // DÜN 2026-12-08 14:00-15:30
      startHour: 14,
      startMinute: 0,
      durationMinutes: 90,
      ownerId: adminId,
      createdById: adminId,
      categoryId: catYonetim,
      priority: "high",
      status: "completed",
      location: "Levent Merkez Kat 5 — Yönetim Kurulu Salonu",
      relatedType: suppliers[0] ? "supplier" : null,
      relatedId: suppliers[0]?.id ?? null,
      prepNote: "2026 yıllık alım hacmi ve tedarikçi performans puanları masada hazır olsun.",
      minutesNoteId: minutesNote2Id,
      minutesText: "Tedarikçi teslim süresi 5 iş gününe sabitlendi; 45 gün vade üzerinde mutabık kalındı.",
      actualMinutes: 85,
      loggedTimeEntryId: te2Id,
      nowIso,
    })

    const agEv3 = makeEventBase({
      id: `${PREFIX}ev-ag-03`,
      title: "Aralık Tahsilat & Nakit Akışı Değerlendirmesi",
      description: "Vadesi yaklaşan alacakların müşteri bazlı takibi ve ödeme planı güncellemesi.",
      startYmd: addDaysToYmd(BASE_TODAY_YMD, -2), // 2026-12-07 11:00-12:00
      startHour: 11,
      startMinute: 0,
      durationMinutes: 60,
      ownerId: accId,
      createdById: accId,
      categoryId: catTahsilat,
      priority: "normal",
      status: "completed",
      location: "Levent Merkez Kat 2 — Toplantı Odası B",
      relatedType: finances[0] ? "finance" : null,
      relatedId: finances[0]?.id ?? null,
      actualMinutes: 55,
      loggedTimeEntryId: te3Id,
      nowIso,
    })

    for (const ev of [agEv1, agEv2, agEv3]) insertIfMissing(db, "appointment", ev, inserted, skipped)

    // Tutanak Notları (Notlar modülüyle bağlı)
    const minutesNotes = [
      {
        id: minutesNote1Id,
        branchId: BRANCH_ID,
        userId: ceoId,
        title: `Tutanak: ${agEv1.title}`,
        content:
          "## Toplantı Özeti\n- Tarih: 9 Aralık 2026 10:00\n- Katılımcılar: Murat Çiçek, Sistem Yöneticisi, Melis Şen, Burak Çelik\n\n## Alınan Kararlar\n1. Soğuk zincir sevkiyatları sabah slotuna alındı.\n2. Ziraat Bankası 2027 teklifi revize edilerek 11 Aralık'a kadar sunulacak.\n3. Yeni yıl tatil günleri takvim yöneticisi tarafından doğrulandı.",
        tags: JSON.stringify(["tutanak", "takvim", "koordinasyon"]),
        relatedType: "appointment",
        relatedId: agEv1.id,
        templateId: meetingNoteTplId,
        visibility: "team",
        isPinned: false,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: minutesNote2Id,
        branchId: BRANCH_ID,
        userId: adminId,
        title: `Tutanak: ${agEv2.title}`,
        content:
          "## Toplantı Özeti\n- Tarih: 8 Aralık 2026 14:00\n- Konu: 2027 Tedarikçi Çerçeve Sözleşmesi\n\n## Mutabakat Maddeleri\n- 45 gün ödeme vadesi korundu.\n- Sipariş teslim süresi en fazla 5 iş günü olarak tanımlandı.",
        tags: JSON.stringify(["tutanak", "tedarik", "sözleşme"]),
        relatedType: "appointment",
        relatedId: agEv2.id,
        templateId: meetingNoteTplId,
        visibility: "team",
        isPinned: false,
        isDeleted: false,
        createdAt: "2026-12-08T13:00:00.000Z",
        updatedAt: "2026-12-08T13:00:00.000Z",
      },
    ]
    for (const n of minutesNotes) insertIfMissing(db, "note", n, inserted, skipped)

    // Toplantı aksiyon maddelerinden üretilmiş görevler (Todo)
    const actionTodos = [
      {
        id: todoAct1Id,
        branchId: BRANCH_ID,
        userId: salesId,
        assigneeId: salesId,
        createdById: ceoId,
        title: "Ziraat Bankası 2027 revize medya teklifini hazırla ve gönder",
        description: `Toplantı aksiyonu (${agEv1.title}) — 11 Aralık mesai sonuna kadar müşteri onayına sunulacak.`,
        priority: "HIGH",
        status: "IN_PROGRESS",
        dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 2), 17, 0),
        relatedType: "appointment",
        relatedId: agEv1.id,
        attachments: null,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: todoAct2Id,
        branchId: BRANCH_ID,
        userId: adminId,
        assigneeId: adminId,
        createdById: ceoId,
        title: "Soğuk zincir sabah sevkiyat vardiya listesini güncelle",
        description: `Toplantı aksiyonu (${agEv1.title}) — Tuzla depo çıkışları 08:00'e çekilecek.`,
        priority: "MEDIUM",
        status: "TODO",
        dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 1), 16, 0),
        relatedType: "appointment",
        relatedId: agEv1.id,
        attachments: null,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: todoAct3Id,
        branchId: BRANCH_ID,
        userId: accId,
        assigneeId: accId,
        createdById: adminId,
        title: "2027 çerçeve tedarikçi sözleşme taslağını hukuk incelemesine ilet",
        description: `Toplantı aksiyonu (${agEv2.title}) — 45 gün vade ve 5 iş günü SLA maddesiyle.`,
        priority: "HIGH",
        status: "TODO",
        dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 3), 15, 0),
        relatedType: "appointment",
        relatedId: agEv2.id,
        attachments: null,
        isDeleted: false,
        createdAt: "2026-12-08T13:15:00.000Z",
        updatedAt: "2026-12-08T13:15:00.000Z",
      },
    ]
    for (const td of actionTodos) insertIfMissing(db, "todo", td, inserted, skipped)

    // 12 Gündem Maddesi (3 toplantıya dağılmış)
    const agendaItems = [
      { id: `${PREFIX}ag-01`, eventId: agEv1.id, sortOrder: 0, title: "Aralık ayı teslimat kapasite özeti", durationMinutes: 15, notes: "Tuzla ve Ankara depoları %84 dolulukta.", isActionItem: false, assigneeUserId: adminId, dueDate: null, linkedTodoId: null, isCompleted: true },
      { id: `${PREFIX}ag-02`, eventId: agEv1.id, sortOrder: 1, title: "Ziraat Bankası 2027 revize teklif onayı", durationMinutes: 20, notes: "Medya planı %5 hacim iskontosuyla güncellenecek.", isActionItem: true, assigneeUserId: salesId, dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 2), 17, 0), linkedTodoId: todoAct1Id, isCompleted: false },
      { id: `${PREFIX}ag-03`, eventId: agEv1.id, sortOrder: 2, title: "Soğuk zincir sabah sevkiyat vardiya düzenlemesi", durationMinutes: 15, notes: "Araç çıkış saatleri 08:00'e çekiliyor.", isActionItem: true, assigneeUserId: adminId, dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 1), 16, 0), linkedTodoId: todoAct2Id, isCompleted: false },
      { id: `${PREFIX}ag-04`, eventId: agEv1.id, sortOrder: 3, title: "Yıl sonu tatil nöbet dağılımı", durationMinutes: 10, notes: "İK ile teyit edildi.", isActionItem: false, assigneeUserId: hrId, dueDate: null, linkedTodoId: null, isCompleted: true },
      { id: `${PREFIX}ag-05`, eventId: agEv2.id, sortOrder: 0, title: "2026 tedarikçi performans karnesi incelemesi", durationMinutes: 25, notes: "Zamanında teslim oranı %93,4.", isActionItem: false, assigneeUserId: adminId, dueDate: null, linkedTodoId: null, isCompleted: true },
      { id: `${PREFIX}ag-06`, eventId: agEv2.id, sortOrder: 1, title: "2027 birim fiyat ve kur farkı maddeleri", durationMinutes: 35, notes: "Üç aylık revizyon bandı üzerinde uzlaşıldı.", isActionItem: false, assigneeUserId: accId, dueDate: null, linkedTodoId: null, isCompleted: true },
      { id: `${PREFIX}ag-07`, eventId: agEv2.id, sortOrder: 2, title: "Çerçeve sözleşme taslağının hukuk incelemesine iletilmesi", durationMinutes: 15, notes: "Ek protokol ile birlikte.", isActionItem: true, assigneeUserId: accId, dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 3), 15, 0), linkedTodoId: todoAct3Id, isCompleted: false },
      { id: `${PREFIX}ag-08`, eventId: agEv2.id, sortOrder: 3, title: "İmza ve yürürlük takvimi kapanışı", durationMinutes: 15, notes: "1 Ocak 2027 yürürlük.", isActionItem: false, assigneeUserId: ceoId, dueDate: null, linkedTodoId: null, isCompleted: true },
      { id: `${PREFIX}ag-09`, eventId: rsvpEv1.id, sortOrder: 0, title: "Kampanya hedefleri ve ana mesaj mimarisi", durationMinutes: 15, notes: null, isActionItem: false, assigneeUserId: copyId, dueDate: null, linkedTodoId: null, isCompleted: false },
      { id: `${PREFIX}ag-10`, eventId: rsvpEv1.id, sortOrder: 1, title: "Kreatif görsel yönelim ve video storyboard", durationMinutes: 20, notes: null, isActionItem: false, assigneeUserId: artId, dueDate: null, linkedTodoId: null, isCompleted: false },
      { id: `${PREFIX}ag-11`, eventId: rsvpEv1.id, sortOrder: 2, title: "Dijital yayın kanalları ve ölçüm etiketleri", durationMinutes: 15, notes: null, isActionItem: true, assigneeUserId: devId, dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 4), 17, 0), linkedTodoId: null, isCompleted: false },
      { id: `${PREFIX}ag-12`, eventId: rsvpEv1.id, sortOrder: 3, title: "Müşteri onay takvimi ve bütçe teyidi", durationMinutes: 10, notes: null, isActionItem: true, assigneeUserId: ceoId, dueDate: isoAt(addDaysToYmd(BASE_TODAY_YMD, 5), 17, 0), linkedTodoId: null, isCompleted: false },
    ]
    for (const ag of agendaItems) {
      insertIfMissing(db, "calendarAgendaItem", { ...ag, createdAt: nowIso, updatedAt: nowIso }, inserted, skipped)
    }

    // Zaman Kayıtları (Mevcut TaskTimeEntry tablosu yeniden kullanılır)
    const timeEntries = [
      {
        id: te1Id,
        todoId: todoAct1Id,
        userId: ceoId,
        branchId: BRANCH_ID,
        entryType: "manual",
        status: "stopped",
        startedAt: agEv1.startDate,
        pausedAt: null,
        endedAt: new Date(new Date(agEv1.startDate).getTime() + 65 * 60000).toISOString(),
        accumulatedSeconds: 65 * 60,
        durationMinutes: 65,
        note: `Takvim etkinliği: ${agEv1.title}`,
        isBillable: false,
        isDeleted: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      },
      {
        id: te2Id,
        todoId: todoAct3Id,
        userId: adminId,
        branchId: BRANCH_ID,
        entryType: "manual",
        status: "stopped",
        startedAt: agEv2.startDate,
        pausedAt: null,
        endedAt: new Date(new Date(agEv2.startDate).getTime() + 85 * 60000).toISOString(),
        accumulatedSeconds: 85 * 60,
        durationMinutes: 85,
        note: `Takvim etkinliği: ${agEv2.title}`,
        isBillable: true,
        isDeleted: false,
        createdAt: "2026-12-08T13:30:00.000Z",
        updatedAt: "2026-12-08T13:30:00.000Z",
      },
      {
        id: te3Id,
        todoId: todos[0]?.id || todoAct2Id,
        userId: accId,
        branchId: BRANCH_ID,
        entryType: "manual",
        status: "stopped",
        startedAt: agEv3.startDate,
        pausedAt: null,
        endedAt: new Date(new Date(agEv3.startDate).getTime() + 55 * 60000).toISOString(),
        accumulatedSeconds: 55 * 60,
        durationMinutes: 55,
        note: `Takvim etkinliği: ${agEv3.title}`,
        isBillable: false,
        isDeleted: false,
        createdAt: "2026-12-07T09:15:00.000Z",
        updatedAt: "2026-12-07T09:15:00.000Z",
      },
    ]
    for (const te of timeEntries) insertIfMissing(db, "taskTimeEntry", te, inserted, skipped)

    // ── 6. HATIRLATICILAR & GÖNDERİM GÜNLÜĞÜ (8 Hatırlatıcı: 3 Gönderilmiş + 4 Bekleyen + 1 Ertelenmiş) ──
    const reminders = [
      { id: `${PREFIX}rem-01`, eventId: agEv1.id, userId: ceoId, minutesBefore: 15, channelsJson: JSON.stringify(["in_app", "web_push"]), status: "sent", snoozeUntil: null, lastSentOccurrenceDate: BASE_TODAY_YMD, sentAt: "2026-12-09T06:45:00.000Z" },
      { id: `${PREFIX}rem-02`, eventId: agEv2.id, userId: adminId, minutesBefore: 30, channelsJson: JSON.stringify(["in_app"]), status: "sent", snoozeUntil: null, lastSentOccurrenceDate: addDaysToYmd(BASE_TODAY_YMD, -1), sentAt: "2026-12-08T10:30:00.000Z" },
      { id: `${PREFIX}rem-03`, eventId: agEv3.id, userId: accId, minutesBefore: 15, channelsJson: JSON.stringify(["in_app"]), status: "sent", snoozeUntil: null, lastSentOccurrenceDate: addDaysToYmd(BASE_TODAY_YMD, -2), sentAt: "2026-12-07T07:45:00.000Z" },
      { id: `${PREFIX}rem-04`, eventId: rsvpEv2.id, userId: adminId, minutesBefore: 30, channelsJson: JSON.stringify(["in_app", "web_push"]), status: "pending", snoozeUntil: null, lastSentOccurrenceDate: null, sentAt: null },
      { id: `${PREFIX}rem-05`, eventId: rsvpEv1.id, userId: ceoId, minutesBefore: 15, channelsJson: JSON.stringify(["in_app", "web_push"]), status: "pending", snoozeUntil: null, lastSentOccurrenceDate: null, sentAt: null },
      { id: `${PREFIX}rem-06`, eventId: rsvpEv1.id, userId: artId, minutesBefore: 60, channelsJson: JSON.stringify(["in_app"]), status: "pending", snoozeUntil: null, lastSentOccurrenceDate: null, sentAt: null },
      { id: `${PREFIX}rem-07`, eventId: pendingEvents[0].id, userId: artId, minutesBefore: 1440, channelsJson: JSON.stringify(["in_app"]), status: "pending", snoozeUntil: null, lastSentOccurrenceDate: null, sentAt: null },
      { id: `${PREFIX}rem-08`, eventId: rsvpEv2.id, userId: ceoId, minutesBefore: 15, channelsJson: JSON.stringify(["in_app"]), status: "snoozed", snoozeUntil: "2026-12-09T11:30:00.000Z", lastSentOccurrenceDate: null, sentAt: null },
    ]
    for (const r of reminders) {
      insertIfMissing(db, "calendarReminder", { ...r, branchId: BRANCH_ID, createdAt: nowIso, updatedAt: nowIso }, inserted, skipped)
    }

    const reminderLogs = [
      { id: `${PREFIX}remlog-01`, reminderId: `${PREFIX}rem-01`, eventId: agEv1.id, occurrenceDate: BASE_TODAY_YMD, userId: ceoId, channel: "in_app", idempotencyKey: `${PREFIX}rem-01:${BASE_TODAY_YMD}:in_app`, status: "sent", detail: "Uygulama içi bildirim iletildi", sentAt: "2026-12-09T06:45:00.000Z" },
      { id: `${PREFIX}remlog-02`, reminderId: `${PREFIX}rem-01`, eventId: agEv1.id, occurrenceDate: BASE_TODAY_YMD, userId: ceoId, channel: "web_push", idempotencyKey: `${PREFIX}rem-01:${BASE_TODAY_YMD}:web_push`, status: "sent", detail: "Web push bildirimi tetiklendi", sentAt: "2026-12-09T06:45:02.000Z" },
      { id: `${PREFIX}remlog-03`, reminderId: `${PREFIX}rem-02`, eventId: agEv2.id, occurrenceDate: addDaysToYmd(BASE_TODAY_YMD, -1), userId: adminId, channel: "in_app", idempotencyKey: `${PREFIX}rem-02:${addDaysToYmd(BASE_TODAY_YMD, -1)}:in_app`, status: "sent", detail: "Uygulama içi bildirim iletildi", sentAt: "2026-12-08T10:30:00.000Z" },
    ]
    for (const rl of reminderLogs) insertIfMissing(db, "calendarReminderLog", rl, inserted, skipped)

    // ── 7. OTOMATİK SENKRON AYARLARI & KAYNAKTAN ÜRETİLMİŞ ETKİNLİKLER ──
    const moduleCatMap: Record<string, string> = {
      todo: catEkip,
      order: catTeslimat,
      finance: catTahsilat,
      purchase_order: catTeslimat,
      shipment: catTeslimat,
      vehicle_doc: catBakim,
      vehicle_maintenance: catBakim,
      rma: catAcil,
      leave: catEkip,
      rent_reservation: catMusteri,
      hotel_reservation: catMusteri,
      tour_booking: catMusteri,
    }
    for (const mod of AUTO_SYNC_MODULES_CATALOG) {
      insertIfMissing(
        db,
        "calendarSyncConfig",
        {
          id: `${PREFIX}synccfg-${mod.key}`,
          branchId: BRANCH_ID,
          sourceModule: mod.key,
          enabled: true,
          allowWriteBack: mod.key === "todo" || mod.key === "order",
          categoryId: moduleCatMap[mod.key] || catEkip,
          updatedById: adminId,
          updatedAt: nowIso,
        },
        inserted,
        skipped
      )
    }

    // Mevcut kayıtlardan eşleşen otomatik etkinlikler (sourceType="auto_*", sourceId=gerçek kayıt ID)
    const autoSeeds: Array<Record<string, any>> = []

    // 3 Görev bitişi (auto_todo)
    for (let i = 0; i < Math.min(3, todos.length); i++) {
      const td = todos[i]
      const ymd = addDaysToYmd(BASE_TODAY_YMD, i + 1)
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-todo-${i + 1}`,
          title: `Görev Bitişi: ${td.title || "Görev"}`,
          description: "Yapılacaklar modülünden otomatik yansıtılan görev bitiş tarihi.",
          startYmd: ymd,
          allDay: true,
          ownerId: td.assigneeId || td.userId || adminId,
          createdById: adminId,
          categoryId: catEkip,
          priority: td.priority === "URGENT" ? "urgent" : td.priority === "HIGH" ? "high" : "normal",
          relatedType: "todo",
          relatedId: td.id,
          sourceType: "auto_todo",
          sourceId: td.id,
          nowIso,
        })
      )
    }

    // 3 Sipariş teslimat tarihi (auto_order)
    for (let i = 0; i < Math.min(3, orders.length); i++) {
      const ord = orders[i]
      const ymd = addDaysToYmd(BASE_TODAY_YMD, i + 2)
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-order-${i + 1}`,
          title: `Sipariş Teslimatı: ${ord.title || ord.orderNumber || ord.id}`,
          description: "Sipariş modülünden otomatik oluşturulan teslimat tarihi.",
          startYmd: ymd,
          allDay: true,
          ownerId: salesId,
          createdById: adminId,
          categoryId: catTeslimat,
          priority: "high",
          customerId: ord.customerId ?? null,
          relatedType: "order",
          relatedId: ord.id,
          sourceType: "auto_order",
          sourceId: ord.id,
          nowIso,
        })
      )
    }

    // 4 Fatura / Finans vade tarihi (auto_finance)
    for (let i = 0; i < Math.min(4, finances.length); i++) {
      const fin = finances[i]
      const ymd = addDaysToYmd(BASE_TODAY_YMD, i * 3 + 1)
      const isIncome = String(fin.type || "").toUpperCase() === "INCOME"
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-fin-${i + 1}`,
          title: `${isIncome ? "Tahsilat Vadesi" : "Ödeme Vadesi"}: ${fin.description || fin.category || fin.id}`,
          description: `Finans kaydı tutarı: ${typeof fin.amount === "number" ? fin.amount.toLocaleString("tr-TR") : "-"} TL.`,
          startYmd: ymd,
          allDay: true,
          ownerId: accId,
          createdById: adminId,
          categoryId: catTahsilat,
          priority: "high",
          customerId: fin.customerId ?? null,
          relatedType: "finance",
          relatedId: fin.id,
          sourceType: "auto_finance",
          sourceId: fin.id,
          nowIso,
        })
      )
    }

    // 3 Araç belge vadesi (auto_vehicle_doc)
    for (let i = 0; i < Math.min(3, vehicleDocs.length); i++) {
      const vd = vehicleDocs[i]
      const veh = vehicles.find((v) => v.id === vd.vehicleId)
      const ymd = addDaysToYmd(BASE_TODAY_YMD, 4 + i * 5)
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-vdoc-${i + 1}`,
          title: `Araç Belge Vadesi (${vd.docType || "Sigorta/Muayene"}): ${veh?.plate || vd.vehicleId}`,
          description: "Filo Yönetimi belge takip kaydından otomatik yansıtıldı.",
          startYmd: ymd,
          allDay: true,
          ownerId: adminId,
          createdById: adminId,
          categoryId: catBakim,
          priority: "high",
          relatedType: "vehicle",
          relatedId: vd.vehicleId || vehicles[0]?.id || null,
          sourceType: "auto_vehicle_doc",
          sourceId: vd.id,
          nowIso,
        })
      )
    }

    // 3 Araç periyodik bakım vadesi (auto_vehicle_maintenance)
    for (let i = 0; i < Math.min(3, vehicleMaint.length); i++) {
      const vm = vehicleMaint[i]
      const veh = vehicles.find((v) => v.id === vm.vehicleId)
      const ymd = addDaysToYmd(BASE_TODAY_YMD, 6 + i * 7)
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-vmaint-${i + 1}`,
          title: `Araç Bakımı: ${veh?.plate || "Filo"} — ${vm.title || "Periyodik Bakım"}`,
          description: "Filo bakım planından otomatik yansıtıldı.",
          startYmd: ymd,
          allDay: true,
          ownerId: adminId,
          createdById: adminId,
          categoryId: catBakim,
          priority: "normal",
          relatedType: "vehicle",
          relatedId: vm.vehicleId || vehicles[0]?.id || null,
          sourceType: "auto_vehicle_maintenance",
          sourceId: vm.id,
          nowIso,
        })
      )
    }

    // 3 İade / RMA süresi (auto_rma)
    for (let i = 0; i < Math.min(3, rmas.length); i++) {
      const rma = rmas[i]
      const ymd = addDaysToYmd(BASE_TODAY_YMD, 2 + i * 4)
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-rma-${i + 1}`,
          title: `İade (RMA) Süresi: ${rma.rmaNumber || rma.id} — ${rma.customerName || "Müşteri"}`,
          description: "İade Yönetimi SLA son tarihi otomatik yansıtıldı.",
          startYmd: ymd,
          allDay: true,
          ownerId: salesId,
          createdById: adminId,
          categoryId: catAcil,
          priority: "high",
          relatedType: "rma",
          relatedId: rma.id,
          sourceType: "auto_rma",
          sourceId: rma.id,
          nowIso,
        })
      )
    }

    // 2 Sevkiyat seferi (auto_shipment) + 2 Satın alma teslimi (auto_purchase_order)
    for (let i = 0; i < Math.min(2, shipments.length); i++) {
      const sh = shipments[i]
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-ship-${i + 1}`,
          title: `Sevkiyat Seferi: ${sh.tripNumber || sh.id} — ${sh.title || "Dağıtım"}`,
          description: "Sevkiyat modülünden otomatik yansıtıldı.",
          startYmd: addDaysToYmd(BASE_TODAY_YMD, i),
          allDay: true,
          ownerId: adminId,
          createdById: adminId,
          categoryId: catTeslimat,
          priority: "normal",
          relatedType: "shipment",
          relatedId: sh.id,
          sourceType: "auto_shipment",
          sourceId: sh.id,
          nowIso,
        })
      )
    }
    for (let i = 0; i < Math.min(2, pos.length); i++) {
      const po = pos[i]
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-po-${i + 1}`,
          title: `Satın Alma Teslimi: ${po.poNumber || po.id}`,
          description: "Satın Alma modülünden beklenen tedarikçi teslim tarihi.",
          startYmd: addDaysToYmd(BASE_TODAY_YMD, 5 + i * 6),
          allDay: true,
          ownerId: adminId,
          createdById: adminId,
          categoryId: catTeslimat,
          priority: "normal",
          relatedType: "purchase_order",
          relatedId: po.id,
          sourceType: "auto_purchase_order",
          sourceId: po.id,
          nowIso,
        })
      )
    }

    // Turizm modülü varsa 1'er otomatik örnek (kiralama / otel / tur)
    if (rentRes[0]) {
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-rent-1`,
          title: `Araç Kiralama Teslimi: ${rentRes[0].reservationCode || rentRes[0].id}`,
          description: "Rent-a-Car modülünden otomatik yansıtılan kiralama rezervasyonu.",
          startYmd: addDaysToYmd(BASE_TODAY_YMD, 3),
          allDay: true,
          ownerId: salesId,
          createdById: adminId,
          categoryId: catMusteri,
          relatedType: "rent_reservation",
          relatedId: rentRes[0].id,
          sourceType: "auto_rent_reservation",
          sourceId: rentRes[0].id,
          nowIso,
        })
      )
    }
    if (hotelRes[0]) {
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-hotel-1`,
          title: `Otel Giriş (Check-in): ${hotelRes[0].reservationCode || hotelRes[0].id}`,
          description: "Otel yönetimi rezervasyon takviminden otomatik yansıtıldı.",
          startYmd: addDaysToYmd(BASE_TODAY_YMD, 4),
          allDay: true,
          ownerId: salesId,
          createdById: adminId,
          categoryId: catMusteri,
          relatedType: "hotel_reservation",
          relatedId: hotelRes[0].id,
          sourceType: "auto_hotel_reservation",
          sourceId: hotelRes[0].id,
          nowIso,
        })
      )
    }
    if (tourBookings[0]) {
      autoSeeds.push(
        makeEventBase({
          id: `${PREFIX}auto-tour-1`,
          title: `Tur Hareketi: ${tourBookings[0].bookingCode || tourBookings[0].id}`,
          description: "Tur operasyonları modülünden otomatik yansıtıldı.",
          startYmd: addDaysToYmd(BASE_TODAY_YMD, 6),
          allDay: true,
          ownerId: salesId,
          createdById: adminId,
          categoryId: catMusteri,
          relatedType: "tour_booking",
          relatedId: tourBookings[0].id,
          sourceType: "auto_tour_booking",
          sourceId: tourBookings[0].id,
          nowIso,
        })
      )
    }

    for (const ev of autoSeeds) insertIfMissing(db, "appointment", ev, inserted, skipped)

    // ── 8. WEBHOOK ABONELİĞİ & DENEME GÜNLÜĞÜ (HMAC-SHA256) ──
    const webhookSecret = "whsec_tkv2_demo_hmac_signing_key_2026"
    const whSubId = `${PREFIX}wh-01`
    insertIfMissing(
      db,
      "calendarWebhookSubscription",
      {
        id: whSubId,
        branchId: BRANCH_ID,
        name: "Kurumsal Bildirim & Raporlama Webhook Hattı",
        url: "https://hooks.erp-demo.example.com/v1/calendar/events",
        secret: webhookSecret,
        eventsJson: JSON.stringify([
          "CalendarEventCreated",
          "CalendarEventUpdated",
          "CalendarEventCancelled",
          "CalendarEventResponded",
          "CalendarReminderSent",
        ]),
        isActive: true,
        maxRetries: 3,
        createdById: adminId,
        createdAt: "2026-11-15T09:00:00.000Z",
        updatedAt: nowIso,
      },
      inserted,
      skipped
    )

    const whLogsRaw = [
      { id: `${PREFIX}whlog-01`, eventType: "CalendarEventCreated", eventId: rsvpEv1.id, status: "success", httpStatus: 200, responseSnippet: "{\"ok\":true,\"queued\":true}", errorMessage: null, attempt: 1, deliveredAt: "2026-12-08T11:01:00.000Z" },
      { id: `${PREFIX}whlog-02`, eventType: "CalendarEventResponded", eventId: rsvpEv1.id, status: "success", httpStatus: 200, responseSnippet: "{\"ok\":true}", errorMessage: null, attempt: 1, deliveredAt: "2026-12-08T15:06:00.000Z" },
      { id: `${PREFIX}whlog-03`, eventType: "CalendarReminderSent", eventId: agEv1.id, status: "success", httpStatus: 200, responseSnippet: "{\"ok\":true}", errorMessage: null, attempt: 1, deliveredAt: "2026-12-09T06:45:05.000Z" },
      { id: `${PREFIX}whlog-04`, eventType: "CalendarEventUpdated", eventId: rsvpEv2.id, status: "failed", httpStatus: 503, responseSnippet: "Service Temporarily Unavailable", errorMessage: "Hedef uç 503 döndürdü — yeniden deneme için hazır", attempt: 2, deliveredAt: "2026-12-09T07:55:00.000Z" },
    ]
    for (const wl of whLogsRaw) {
      const payloadJson = JSON.stringify({
        event: wl.eventType,
        timestamp: wl.deliveredAt,
        branchId: BRANCH_ID,
        eventId: wl.eventId,
      })
      const sig = crypto.createHmac("sha256", webhookSecret).update(payloadJson).digest("hex")
      insertIfMissing(
        db,
        "calendarWebhookDeliveryLog",
        {
          ...wl,
          subscriptionId: whSubId,
          payloadJson,
          signature: `sha256=${sig}`,
        },
        inserted,
        skipped
      )
    }

    // ── 9. SON 3 AYIN ETKİNLİK GEÇMİŞİ (Eylül–Kasım 2026 — 45 Etkinlik: Analitik sekmesi için) ──
    // Yoğun haftalar (Ekim ortası, Kasım sonu) + sakin dönemler (Eylül sonu), iptaller, ertelemeler, mesai dışı
    const histDayOffsets = [
      // Eylül 2026 (-90..-70) — görece sakin
      -88, -86, -83, -81, -78, -75, -73, -71,
      // Ekim 2026 (-68..-39) — yoğun kampanya ve ihale dönemi
      -67, -66, -65, -63, -62, -60, -59, -58, -56, -55, -53, -52, -50, -49, -47, -45, -43, -41, -40,
      // Kasım 2026 (-37..-10) — bütçe ve yıl sonu hazırlığı (çok yoğun)
      -36, -35, -33, -32, -30, -29, -27, -26, -24, -22, -21, -19, -18, -16, -15, -13, -12, -10,
    ]
    const histTitles = [
      "Müşteri Aylık Performans Değerlendirmesi",
      "Teklif Revizyonu & Fiyatlandırma Oturumu",
      "Haftalık Operasyon ve Sevkiyat Planlama",
      "Finansal Mutabakat ve Tahsilat Kontrolü",
      "Kreatif Tasarım Sunumu",
      "Filo Bakım ve Güvenlik Gözden Geçirmesi",
      "Tedarikçi Teklif Kıyaslama Komitesi",
      "ERP Kullanıcı Eğitimi ve Soru-Cevap",
      "Yönetim Kurulu Ara Değerlendirme",
      "Saha Müşteri Ziyareti",
    ]
    const histModules = ["customer", "order", "finance", "todo", "vehicle", "supplier", "calculation", null]

    for (let i = 0; i < histDayOffsets.length; i++) {
      const ymd = addDaysToYmd(BASE_TODAY_YMD, histDayOffsets[i])
      const ownerId = ownerPool[i % ownerPool.length]
      const catId = allCats[i % allCats.length]
      const isCancelled = i % 7 === 3 // ~6 iptal
      const isOffHours = i % 9 === 2 // ~5 çalışma saati dışı (07:30 veya 19:30)
      const startHour = isOffHours ? (i % 2 === 0 ? 7 : 19) : 9 + (i % 8)
      const startMin = isOffHours ? 30 : i % 2 === 0 ? 0 : 30
      const duration = [30, 45, 60, 90, 120][i % 5]
      const rescheduleCount = i % 5 === 0 ? 2 : i % 4 === 1 ? 1 : 0
      const mod = histModules[i % histModules.length]
      let relId: string | null = null
      let custId: string | null = null
      let custName: string | null = null
      if (mod === "customer" && customers.length > 0) {
        const c = pick(customers, i)
        relId = c?.id ?? null
        custId = c?.id ?? null
        custName = c?.company || c?.name || null
      } else if (mod === "order" && orders.length > 0) {
        relId = pick(orders, i)?.id ?? null
      } else if (mod === "finance" && finances.length > 0) {
        relId = pick(finances, i)?.id ?? null
      } else if (mod === "todo" && todos.length > 0) {
        relId = pick(todos, i)?.id ?? null
      } else if (mod === "vehicle" && vehicles.length > 0) {
        relId = pick(vehicles, i)?.id ?? null
      } else if (mod === "supplier" && suppliers.length > 0) {
        relId = pick(suppliers, i)?.id ?? null
      }

      const evId = `${PREFIX}hist-${String(i + 1).padStart(2, "0")}`
      const ev = makeEventBase({
        id: evId,
        title: `${histTitles[i % histTitles.length]} #${i + 1}`,
        description: isCancelled
          ? "Katılımcı programı nedeniyle iptal edildi."
          : isOffHours
            ? "Uluslararası iş ortağı saat farkı nedeniyle mesai dışı gerçekleştirildi."
            : "Geçmiş dönem planlı takvim etkinliği (analitik raporu).",
        startYmd: ymd,
        startHour,
        startMinute: startMin,
        durationMinutes: duration,
        ownerId,
        createdById: ownerId,
        categoryId: catId,
        priority: i % 6 === 0 ? "high" : "normal",
        status: isCancelled ? "cancelled" : "completed",
        customerId: custId,
        customerName: custName,
        relatedType: relId ? mod : null,
        relatedId: relId,
        rescheduleCount,
        actualMinutes: isCancelled ? null : duration,
        cancelledAt: isCancelled ? isoAt(ymd, Math.max(8, startHour - 1), 0) : null,
        cancelReason: isCancelled ? "Müşteri takvim değişikliği" : null,
        nowIso: isoAt(ymd, 8, 0),
      })
      insertIfMissing(db, "appointment", ev, inserted, skipped)

      // Kaynak kullanımı (oda/araç doluluk analitiği için %60'ına kaynak bağla)
      if (!isCancelled && i % 5 !== 4) {
        const resId = allResources[i % allResources.length]
        insertIfMissing(
          db,
          "calendarResourceBooking",
          {
            id: `${PREFIX}rb-hist-${String(i + 1).padStart(2, "0")}`,
            branchId: BRANCH_ID,
            eventId: evId,
            resourceId: resId,
            startDate: ev.startDate,
            endDate: ev.endDate,
            status: "confirmed",
            notes: null,
            createdById: ownerId,
            createdAt: ev.createdAt,
            updatedAt: ev.updatedAt,
          },
          inserted,
          skipped
        )
      }

      // Katılımcı yanıt dağılımı (analitik katılım oranı için her 2. geçmiş etkinliğe 2 katılımcı)
      if (i % 2 === 0) {
        const uA = ownerPool[(i + 1) % ownerPool.length]
        const uB = ownerPool[(i + 2) % ownerPool.length]
        const respA = isCancelled ? "declined" : "accepted"
        const respB = i % 6 === 0 ? "declined" : i % 4 === 0 ? "tentative" : "accepted"
        for (const [k, uid, resp] of [
          ["a", uA, respA],
          ["b", uB, respB],
        ] as const) {
          insertIfMissing(
            db,
            "calendarAttendee",
            {
              id: `${PREFIX}att-hist-${String(i + 1).padStart(2, "0")}-${k}`,
              eventId: evId,
              userId: uid,
              email: userById(uid)?.email || `${uid}@cicekana.com`,
              name: userById(uid)?.fullName || uid,
              role: k === "a" ? "required" : "optional",
              responseStatus: resp,
              comment: null,
              respondedAt: ev.createdAt,
              rsvpToken: null,
              rsvpTokenExpiresAt: null,
              proposedStartDate: null,
              proposedEndDate: null,
              proposedNote: null,
              invitedAt: ev.createdAt,
              lastNotifiedVersion: 1,
              createdAt: ev.createdAt,
              updatedAt: ev.updatedAt,
            },
            inserted,
            skipped
          )
        }
      }
    }

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting: skipped.count,
      notes: [
        "5 paylaşım/delegasyon (yönetici-asistan, editör, serbest/meşgul, ekip), 2 onay kuralı + 3 onay bekleyen talep.",
        "7 toplantı şablonu (4 ortak, 3 kişisel), 8 hatırlatıcı + 3 gönderim günlüğü, 12 gündem maddesi + 2 tutanak notu + 3 aksiyon görevi + 3 zaman kaydı.",
        "İç + dış e-posta davet/yanıt örnekleri (token: tkv2_rsvp_demo_ext_ziraat_2026), 12 modül senkron ayarı + mevcut kayıtlara bağlı otomatik etkinlikler.",
        "1 HMAC webhook aboneliği + 4 teslimat günlüğü (1 başarısız — yeniden deneme testi) ve Analiz sekmesi için 3 aylık 45 etkinlik geçmişi.",
      ],
    }
  },
}
