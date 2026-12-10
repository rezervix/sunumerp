/**
 * Takvim Modülü — Analitik ve Excel/PDF Rapor Servisi (K)
 *
 * Tüm metrikler gerçek veritabanı kayıtlarından hesaplanır.
 * Excel (.xlsx) ve PDF (.pdf) çıktıları mevcut `lib/logistics/reports/exportReports.ts`
 * oluşturucusunu yeniden kullanır (yeni paket yok).
 */

import { prisma } from "@/lib/db"
import {
  exportLogisticsReportToExcelBuffer,
  exportLogisticsReportToPdfBuffer,
} from "@/lib/logistics/reports/exportReports"
import type { LogisticsReportPayload } from "@/lib/logistics/reports/constantsAndHelpers"
import type { CalendarColorKey, CalendarResourceType } from "../pure/types"
import type { CalendarAnalyticsDTO } from "../pure/part2Types"
import { TURKISH_WEEKDAYS_FULL } from "../pure/palette"
import { checkWorkingHoursWarning } from "../pure/conflicts"
import { getZonedParts } from "../pure/timezone"
import { listCalendarEvents, resolveWorkingHoursForUser } from "./calendarService"

const MODULE_LABELS: Record<string, string> = {
  customer: "Müşteri / CRM",
  order: "Sipariş",
  finance: "Finans / Fatura",
  todo: "Görev / Yapılacak",
  calculation: "Teklif / Hesaplama",
  vehicle: "Filo / Araç",
  shipment: "Sevkiyat",
  supplier: "Tedarikçi",
  purchase_order: "Satın Alma",
  rma: "İade (RMA)",
  rent_reservation: "Araç Kiralama",
  hotel_reservation: "Otel",
  tour_booking: "Tur",
  none: "Bağlantısız",
}

export async function computeCalendarAnalytics(params: {
  branchId: string
  viewerUserId: string
  viewerIsAdmin: boolean
  from: Date
  to: Date
  ownerId?: string | null
  department?: string | null
  categoryId?: string | null
}): Promise<CalendarAnalyticsDTO> {
  const [listed, usersRaw, categoriesRaw, resourcesRaw, rawAppointments, attendeesRaw] =
    await Promise.all([
      listCalendarEvents({
        branchId: params.branchId,
        viewerUserId: params.viewerUserId,
        viewerIsAdmin: params.viewerIsAdmin,
        from: params.from,
        to: params.to,
        ownerIds: params.ownerId ? [params.ownerId] : undefined,
        categoryIds: params.categoryId ? [params.categoryId] : undefined,
        includeAllLegacy: false,
        limit: 1000,
      }),
      prisma.user.findMany().catch(() => []),
      prisma.calendarCategory.findMany().catch(() => []),
      prisma.calendarResource.findMany({ where: { branchId: params.branchId } }).catch(() => []),
      prisma.appointment.findMany({ where: { branchId: params.branchId } }).catch(() => []),
      prisma.calendarAttendee.findMany().catch(() => []),
    ])

  const defaultWh = await resolveWorkingHoursForUser(params.branchId, null, null)

  const userMap = new Map<string, { id: string; fullName: string; department: string | null }>()
  for (const u of usersRaw as any[]) {
    userMap.set(u.id, {
      id: u.id,
      fullName: u.fullName || u.name || u.username || "Kullanıcı",
      department: u.department ?? null,
    })
  }

  const catMap = new Map<string, { id: string; name: string; colorKey: CalendarColorKey }>()
  for (const c of categoriesRaw as any[]) {
    catMap.set(c.id, { id: c.id, name: c.name, colorKey: (c.colorKey || "brand") as CalendarColorKey })
  }

  const rawById = new Map<string, any>()
  for (const a of rawAppointments as any[]) rawById.set(a.id, a)

  // Departman filtresi varsa uygula
  const occs = listed.items.filter((o) => {
    if (!params.department) return true
    const u = o.ownerId ? userMap.get(o.ownerId) : null
    return u?.department === params.department
  })

  const workloadMap = new Map<
    string,
    { userId: string; fullName: string; department: string | null; eventCount: number; totalHours: number; outsideHoursCount: number }
  >()
  const catDistMap = new Map<
    string,
    { categoryId: string; categoryName: string; colorKey: CalendarColorKey; count: number; hours: number }
  >()
  const resUtilMap = new Map<
    string,
    { resourceId: string; resourceName: string; type: CalendarResourceType; bookingCount: number; bookedHours: number }
  >()
  for (const r of resourcesRaw as any[]) {
    if (r.isActive === false) continue
    resUtilMap.set(r.id, {
      resourceId: r.id,
      resourceName: r.name,
      type: r.type as CalendarResourceType,
      bookingCount: 0,
      bookedHours: 0,
    })
  }

  const weekdayBuckets = Array.from({ length: 7 }, (_, i) => ({
    weekday: i,
    label: TURKISH_WEEKDAYS_FULL[i],
    count: 0,
    hours: 0,
  }))
  const hourBuckets = Array.from({ length: 24 }, (_, h) => ({
    hour: h,
    label: `${String(h).padStart(2, "0")}:00`,
    count: 0,
  }))
  const modDistMap = new Map<string, number>()

  let totalHours = 0
  let outsideWorkingHoursCount = 0
  let cancelledCount = 0
  let autoSyncedCount = 0
  let pendingApprovalCount = 0
  const countedMasterIds = new Set<string>()
  let rescheduledCount = 0

  for (const ev of occs) {
    const startMs = new Date(ev.date).getTime()
    const endMs = ev.endDate ? new Date(ev.endDate).getTime() : startMs + 3600000
    const durHours = ev.allDay ? 8 : Math.max(0.25, Math.min(24, (endMs - startMs) / 3600000))
    totalHours += durHours

    if (ev.status === "cancelled") cancelledCount++
    if (ev.sourceType && ev.sourceType.startsWith("auto_")) autoSyncedCount++

    const masterId = ev.masterEventId || ev.id.replace(/^appointment-/, "")
    if (!countedMasterIds.has(masterId)) {
      countedMasterIds.add(masterId)
      const raw = rawById.get(masterId)
      if (raw?.rescheduleCount) rescheduledCount += Number(raw.rescheduleCount)
      if (raw?.approvalStatus === "pending_approval") pendingApprovalCount++
    }

    const whWarn = checkWorkingHoursWarning(
      ev.date,
      ev.endDate || new Date(endMs).toISOString(),
      Boolean(ev.allDay),
      defaultWh
    )
    const isOutside = Boolean(whWarn)
    if (isOutside) outsideWorkingHoursCount++

    // Kişi yükü
    if (ev.ownerId) {
      const u = userMap.get(ev.ownerId)
      const cur = workloadMap.get(ev.ownerId) || {
        userId: ev.ownerId,
        fullName: u?.fullName || ev.ownerName || "Kullanıcı",
        department: u?.department || null,
        eventCount: 0,
        totalHours: 0,
        outsideHoursCount: 0,
      }
      cur.eventCount++
      cur.totalHours += durHours
      if (isOutside) cur.outsideHoursCount++
      workloadMap.set(ev.ownerId, cur)
    }

    // Kategori dağılımı
    const cid = ev.categoryId || "uncategorized"
    const catMeta = ev.categoryId ? catMap.get(ev.categoryId) : null
    const catCur = catDistMap.get(cid) || {
      categoryId: cid,
      categoryName: catMeta?.name || ev.categoryName || "Kategorisiz",
      colorKey: catMeta?.colorKey || ev.colorKey || "slate",
      count: 0,
      hours: 0,
    }
    catCur.count++
    catCur.hours += durHours
    catDistMap.set(cid, catCur)

    // Kaynak doluluğu
    for (const rid of ev.resourceIds || []) {
      const rCur = resUtilMap.get(rid)
      if (rCur && ev.status !== "cancelled") {
        rCur.bookingCount++
        rCur.bookedHours += durHours
      }
    }

    // Yoğun gün & saat
    const zp = getZonedParts(ev.date, defaultWh.timezone)
    weekdayBuckets[zp.weekday].count++
    weekdayBuckets[zp.weekday].hours += durHours
    if (!ev.allDay) hourBuckets[zp.hour].count++

    // İlişkili modül
    const mk = ev.relatedType || "none"
    modDistMap.set(mk, (modDistMap.get(mk) || 0) + 1)
  }

  // RSVP oranları (aralıktaki ana etkinliklere ait davetler)
  const rsvpStats = { totalInvites: 0, accepted: 0, declined: 0, tentative: 0, needsAction: 0 }
  for (const att of attendeesRaw as any[]) {
    if (!countedMasterIds.has(att.eventId)) continue
    rsvpStats.totalInvites++
    if (att.responseStatus === "accepted") rsvpStats.accepted++
    else if (att.responseStatus === "declined") rsvpStats.declined++
    else if (att.responseStatus === "tentative") rsvpStats.tentative++
    else rsvpStats.needsAction++
  }

  // Aralıktaki iş günü sayısı × 8 saat (kaynak kapasitesi paydası)
  const rangeDays = Math.max(1, Math.round((params.to.getTime() - params.from.getTime()) / 86400000))
  const approxWorkHours = Math.max(8, Math.round((rangeDays * 5) / 7) * 8)

  const resourceUtilization = Array.from(resUtilMap.values())
    .map((r) => ({
      ...r,
      bookedHours: Number(r.bookedHours.toFixed(1)),
      utilizationPct: Math.min(100, Number(((r.bookedHours / approxWorkHours) * 100).toFixed(1))),
    }))
    .sort((a, b) => b.bookedHours - a.bookedHours)

  const avgResponseAcceptPct =
    rsvpStats.totalInvites > 0
      ? Number(((rsvpStats.accepted / rsvpStats.totalInvites) * 100).toFixed(1))
      : 0

  return {
    range: { from: params.from.toISOString().slice(0, 10), to: params.to.toISOString().slice(0, 10) },
    summary: {
      totalEvents: occs.length,
      totalHours: Number(totalHours.toFixed(1)),
      outsideWorkingHoursCount,
      cancelledCount,
      rescheduledCount,
      pendingApprovalCount,
      avgResponseAcceptPct,
      autoSyncedCount,
    },
    workloadByUser: Array.from(workloadMap.values())
      .map((w) => ({ ...w, totalHours: Number(w.totalHours.toFixed(1)) }))
      .sort((a, b) => b.totalHours - a.totalHours),
    categoryDistribution: Array.from(catDistMap.values())
      .map((c) => ({ ...c, hours: Number(c.hours.toFixed(1)) }))
      .sort((a, b) => b.count - a.count),
    resourceUtilization,
    rsvpStats,
    busiestDays: weekdayBuckets.map((d) => ({ ...d, hours: Number(d.hours.toFixed(1)) })),
    busiestHours: hourBuckets.filter((h) => h.hour >= 7 && h.hour <= 20),
    relatedModuleDistribution: Array.from(modDistMap.entries())
      .map(([module, count]) => ({ module, label: MODULE_LABELS[module] || module, count }))
      .sort((a, b) => b.count - a.count),
  }
}

export function exportCalendarAnalyticsBuffer(
  analytics: CalendarAnalyticsDTO,
  format: "xlsx" | "pdf"
): Buffer {
  const payload: LogisticsReportPayload = {
    reportKey: "calendar-analytics" as any,
    title: `Takvim Analiz Raporu (${analytics.range.from} - ${analytics.range.to})`,
    subtitle: "Kişi/ekip toplantı yükü, kategori dağılımı ve kaynak doluluğu",
    generatedAt: new Date().toISOString(),
    filters: { from: analytics.range.from, to: analytics.range.to },
    summaryCards: [
      { label: "Toplam Etkinlik", value: String(analytics.summary.totalEvents) },
      { label: "Toplam Süre (Saat)", value: String(analytics.summary.totalHours) },
      { label: "Mesai Dışı Etkinlik", value: String(analytics.summary.outsideWorkingHoursCount) },
      { label: "İptal / Yeniden Planlama", value: `${analytics.summary.cancelledCount} / ${analytics.summary.rescheduledCount}` },
      { label: "Davet Kabul Oranı (%)", value: `%${analytics.summary.avgResponseAcceptPct}` },
      { label: "Otomatik Modül Etkinliği", value: String(analytics.summary.autoSyncedCount) },
    ],
    columns: [
      { key: "person", label: "Personel", format: "text" },
      { key: "department", label: "Departman", format: "text" },
      { key: "eventCount", label: "Etkinlik Sayısı", format: "number" },
      { key: "totalHours", label: "Toplam Saat", format: "number" },
      { key: "outsideHours", label: "Mesai Dışı", format: "number" },
    ],
    rows: analytics.workloadByUser.map((w) => ({
      person: w.fullName,
      department: w.department || "-",
      eventCount: w.eventCount,
      totalHours: w.totalHours,
      outsideHours: w.outsideHoursCount,
    })),
  }

  return format === "pdf"
    ? exportLogisticsReportToPdfBuffer(payload)
    : exportLogisticsReportToExcelBuffer(payload)
}
