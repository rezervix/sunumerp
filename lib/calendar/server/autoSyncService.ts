/**
 * Takvim Modülü — Modüllerle Çift Yönlü Senkron ve Otomatik Etkinlik Motoru (G)
 *
 * 1. KAYNAKTAN TAKVİME:
 *    Yalnızca Sunum ERP'de gerçekte VAR olan modüllerden (Görev, Sipariş, Finans/Fatura,
 *    Satın Alma, Sevkiyat, Araç Belge & Bakım, RMA, İzin, Araç Kiralama, Otel, Tur)
 *    `sourceType = "auto_<module>"` + `sourceId` ile idempotent etkinlik üretir/günceller;
 *    kaynak kapandığında otomatik kaldırır. Yönetici ayarından modül bazında aç/kapa.
 *
 * 2. TAKVİMDEN KAYNAĞA (GERİ YAZMA):
 *    Varsayılan SALT OKUNUR. Yalnızca yönetici tarafından açıkça etkinleştirilen beyaz
 *    listedeki güvenli türlerde (`todo` dueDate, `order` deliveryDate) kullanıcı onayı
 *    ve modül yetkisiyle geri yazma yapılır; başarısızsa hata döner ve eski konuma döner.
 */

import { prisma } from "@/lib/db"
import { checkPermission } from "@/lib/auth/server-permission"
import {
  AUTO_SYNC_MODULES_CATALOG,
  type CalendarSyncConfigDTO,
  type CalendarSyncModuleKey,
} from "../pure/part2Types"
import { allDayYmdToUtcBounds, getYmdInTimezone } from "../pure/timezone"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import { loadPersonnelLeaveBlocks } from "./calendarService"

const WRITEBACK_WHITELIST = new Set<CalendarSyncModuleKey>(["todo", "order"])

export async function listCalendarSyncConfigs(branchId: string): Promise<CalendarSyncConfigDTO[]> {
  const rows = await prisma.calendarSyncConfig.findMany({ where: { branchId } }).catch(() => [])
  const rowMap = new Map<string, any>()
  for (const r of rows as any[]) rowMap.set(r.sourceModule, r)

  return AUTO_SYNC_MODULES_CATALOG.map((meta) => {
    const existing = rowMap.get(meta.key)
    return {
      id: existing?.id,
      branchId,
      sourceModule: meta.key,
      enabled: existing ? Boolean(existing.enabled) : true,
      allowWriteBack:
        meta.supportsWriteBack && existing ? Boolean(existing.allowWriteBack) : false,
      categoryId: existing?.categoryId ?? null,
    }
  })
}

export async function upsertCalendarSyncConfig(
  input: {
    sourceModule: CalendarSyncModuleKey
    enabled: boolean
    allowWriteBack: boolean
    categoryId?: string | null
  },
  actor: CalendarActor
): Promise<CalendarSyncConfigDTO> {
  const meta = AUTO_SYNC_MODULES_CATALOG.find((m) => m.key === input.sourceModule)
  const safeWriteBack = Boolean(meta?.supportsWriteBack && input.allowWriteBack)

  const all = await prisma.calendarSyncConfig.findMany({ where: { branchId: actor.branchId } }).catch(() => [])
  const existing = (all as any[]).find((r) => r.sourceModule === input.sourceModule)

  const saved = existing
    ? await prisma.calendarSyncConfig.update({
        where: { id: existing.id },
        data: {
          enabled: input.enabled,
          allowWriteBack: safeWriteBack,
          categoryId: input.categoryId ?? null,
          updatedById: actor.userId,
        },
      })
    : await prisma.calendarSyncConfig.create({
        data: {
          branchId: actor.branchId,
          sourceModule: input.sourceModule,
          enabled: input.enabled,
          allowWriteBack: safeWriteBack,
          categoryId: input.categoryId ?? null,
          updatedById: actor.userId,
        },
      })

  await logCalendarAudit({
    actor,
    action: "UPDATE_CALENDAR_SYNC_CONFIG",
    resourceId: saved.id,
    summary: `Otomatik takvim senkron ayarı güncellendi (${input.sourceModule}: ${input.enabled ? "açık" : "kapalı"}, geri-yazma: ${safeWriteBack ? "açık" : "salt okunur"})`,
  })

  return {
    id: saved.id,
    branchId: saved.branchId,
    sourceModule: saved.sourceModule as CalendarSyncModuleKey,
    enabled: saved.enabled,
    allowWriteBack: saved.allowWriteBack,
    categoryId: saved.categoryId ?? null,
  }
}

interface CandidateAutoEvent {
  sourceModule: CalendarSyncModuleKey
  sourceId: string
  title: string
  description: string | null
  ymd: string
  endYmd?: string
  relatedType: string
  relatedId: string
  ownerId?: string | null
  priority?: "low" | "normal" | "high" | "urgent"
}

/**
 * Mevcut modüllerden aktif tarih kayıtlarını okuyup Takvim'deki `auto_*` etkinlikleriyle
 * idempotent olarak eşitler (oluşturur, günceller, kapanan kaynakları kaldırır).
 */
export async function syncAutoModuleEvents(
  branchId: string,
  onlyModules?: CalendarSyncModuleKey[]
): Promise<{ created: number; updated: number; removed: number }> {
  let created = 0
  let updated = 0
  let removed = 0

  try {
    const configs = await listCalendarSyncConfigs(branchId)
    const configMap = new Map(configs.map((c) => [c.sourceModule, c]))
    const activeModules = configs
      .filter((c) => c.enabled && (!onlyModules || onlyModules.includes(c.sourceModule)))
      .map((c) => c.sourceModule)

    const candidates: CandidateAutoEvent[] = []

    const pushIfValidDate = (
      dateVal: unknown,
      builder: (ymd: string) => CandidateAutoEvent
    ) => {
      if (!dateVal) return
      const dt = new Date(dateVal as any)
      if (Number.isNaN(dt.getTime())) return
      const ymd = getYmdInTimezone(dt, "UTC")
      candidates.push(builder(ymd))
    }

    // 1. Görevler (Todo)
    if (activeModules.includes("todo")) {
      const todos = await prisma.todo.findMany({ take: 80 }).catch(() => [])
      for (const t of todos as any[]) {
        if (t.isDeleted || t.status === "completed" || t.status === "done") continue
        pushIfValidDate(t.dueDate, (ymd) => ({
          sourceModule: "todo",
          sourceId: t.id,
          title: `[Görev] ${t.title}`,
          description: t.description ?? null,
          ymd,
          relatedType: "todo",
          relatedId: t.id,
          ownerId: t.assigneeId || t.userId || null,
          priority: t.priority === "urgent" ? "urgent" : t.priority === "high" ? "high" : "normal",
        }))
      }
    }

    // 2. Sipariş Teslimatları (Order)
    if (activeModules.includes("order")) {
      const orders = await prisma.order.findMany({ where: { branchId }, take: 60 }).catch(() => [])
      for (const o of orders as any[]) {
        if (["cancelled", "completed", "delivered"].includes(String(o.status || "").toLowerCase())) continue
        pushIfValidDate(o.deliveryDate || o.dueDate, (ymd) => ({
          sourceModule: "order",
          sourceId: o.id,
          title: `[Teslimat] ${o.orderNumber || ""} ${o.title || "Sipariş"}`.trim(),
          description: o.description ?? null,
          ymd,
          relatedType: "order",
          relatedId: o.id,
          priority: "high",
        }))
      }
    }

    // 3. Fatura / Finans Vadeleri (Finance + Kurumsal Fatura, Çek/Senet, Kredi Taksitleri)
    if (activeModules.includes("finance")) {
      const finances = await prisma.finance.findMany({ where: { branchId }, take: 60 }).catch(() => [])
      for (const f of finances as any[]) {
        if (String(f.status || "").toLowerCase() === "paid") continue
        if (!["EXPECTED_PAYMENT", "DEBT", "INCOME", "EXPENSE"].includes(String(f.type || ""))) continue
        pushIfValidDate(f.dueDate || f.date, (ymd) => ({
          sourceModule: "finance",
          sourceId: f.id,
          title: `[Vade] ${f.category || "Finans"} (${Number(f.amount || 0).toLocaleString("tr-TR")} TL)`,
          description: f.description ?? null,
          ymd,
          relatedType: "finance",
          relatedId: f.id,
          priority: f.type === "DEBT" || f.type === "EXPENSE" ? "high" : "normal",
        }))
      }

      const finInvoices = await (prisma as any).finInvoice?.findMany({ take: 60 }).catch(() => []) || []
      for (const inv of finInvoices as any[]) {
        if (["PAID", "CANCELLED"].includes(String(inv.status || ""))) continue
        pushIfValidDate(inv.dueDate, (ymd) => ({
          sourceModule: "finance",
          sourceId: `fin_inv:${inv.id}`,
          title: `[Fatura Vadesi] ${inv.invoiceNo} (${Number(inv.remainingAmount || 0).toLocaleString("tr-TR")} ${inv.currency || "TRY"})`,
          description: inv.notes ?? `${inv.invoiceType} Fatura Vadesi`,
          ymd,
          relatedType: "finance",
          relatedId: inv.id,
          priority: inv.invoiceType === "PURCHASE" ? "high" : "normal",
        }))
      }

      const finChecks = await (prisma as any).finCheckNote?.findMany({ take: 60 }).catch(() => []) || []
      for (const chk of finChecks as any[]) {
        if (["COLLECTED", "PAID", "CANCELLED", "RETURNED"].includes(String(chk.status || ""))) continue
        pushIfValidDate(chk.dueDate, (ymd) => ({
          sourceModule: "finance",
          sourceId: `fin_chk:${chk.id}`,
          title: `[Çek/Senet] ${chk.instrumentNo} (${Number(chk.amount || 0).toLocaleString("tr-TR")} ${chk.currency || "TRY"})`,
          description: `${chk.drawerName || ""} · ${chk.status}`,
          ymd,
          relatedType: "finance",
          relatedId: chk.id,
          priority: "high",
        }))
      }

      const finInstallments = await (prisma as any).finLoanInstallment?.findMany({ take: 60 }).catch(() => []) || []
      for (const inst of finInstallments as any[]) {
        if (["PAID", "EARLY_SETTLED"].includes(String(inst.status || ""))) continue
        pushIfValidDate(inst.dueDate, (ymd) => ({
          sourceModule: "finance",
          sourceId: `fin_loan_inst:${inst.id}`,
          title: `[Kredi Taksiti] #${inst.installmentNo} (${Number(inst.totalAmount || 0).toLocaleString("tr-TR")} TL)`,
          description: `Anapara: ${inst.principalAmount} · Faiz: ${inst.interestAmount}`,
          ymd,
          relatedType: "finance",
          relatedId: inst.loanId || inst.id,
          priority: "high",
        }))
      }
    }

    // 4. Satın Alma (PurchaseOrder)
    if (activeModules.includes("purchase_order")) {
      const pos = await (prisma as any).purchaseOrder?.findMany({ take: 40 }).catch(() => []) || []
      for (const po of pos) {
        if (["RECEIVED", "CANCELLED", "CLOSED"].includes(String(po.status || "").toUpperCase())) continue
        pushIfValidDate(po.expectedDeliveryDate || po.deliveryDate, (ymd) => ({
          sourceModule: "purchase_order",
          sourceId: po.id,
          title: `[Satın Alma Teslimi] ${po.poNumber || po.code || po.id}`,
          description: po.notes ?? null,
          ymd,
          relatedType: "purchase_order",
          relatedId: po.id,
          priority: "normal",
        }))
      }
    }

    // 5. Sevkiyat / Sefer (LojistikTrip)
    if (activeModules.includes("shipment")) {
      const trips = await (prisma as any).lojistikTrip?.findMany({ take: 40 }).catch(() => []) || []
      for (const tr of trips) {
        if (["COMPLETED", "CANCELLED", "DELIVERED"].includes(String(tr.status || "").toUpperCase())) continue
        pushIfValidDate(tr.plannedDepartureAt || tr.departureDate, (ymd) => ({
          sourceModule: "shipment",
          sourceId: tr.id,
          title: `[Sevkiyat] ${tr.tripNo || tr.code || "Sefer"} ${tr.routeName || ""}`.trim(),
          description: tr.notes ?? null,
          ymd,
          relatedType: "shipment",
          relatedId: tr.id,
          priority: "high",
        }))
      }
    }

    // 6. Araç Belge / Sigorta Vadesi (LojistikVehicleDocument)
    if (activeModules.includes("vehicle_doc")) {
      const docs = await prisma.lojistikVehicleDocument.findMany({ take: 40 }).catch(() => [])
      for (const d of docs as any[]) {
        pushIfValidDate(d.expiryDate || d.validUntil, (ymd) => ({
          sourceModule: "vehicle_doc",
          sourceId: d.id,
          title: `[Araç Belge Vadesi] ${d.documentType || d.title || "Belge"}`,
          description: d.documentNo ? `Belge No: ${d.documentNo}` : null,
          ymd,
          relatedType: "vehicle",
          relatedId: d.vehicleId || d.id,
          priority: "urgent",
        }))
      }
    }

    // 7. Araç Bakım Planı (LojistikVehicleMaintenancePlan)
    if (activeModules.includes("vehicle_maintenance")) {
      const plans = await prisma.lojistikVehicleMaintenancePlan.findMany({ take: 40 }).catch(() => [])
      for (const mp of plans as any[]) {
        if (mp.isActive === false) continue
        pushIfValidDate(mp.nextDueDate || mp.nextServiceDate, (ymd) => ({
          sourceModule: "vehicle_maintenance",
          sourceId: mp.id,
          title: `[Araç Bakım] ${mp.title || mp.maintenanceType || "Periyodik Bakım"}`,
          description: mp.notes ?? null,
          ymd,
          relatedType: "vehicle",
          relatedId: mp.vehicleId || mp.id,
          priority: "high",
        }))
      }
    }

    // 8. İade / RMA Süresi (LojistikRmaRequest)
    if (activeModules.includes("rma")) {
      const rmas = await (prisma as any).lojistikRmaRequest?.findMany({ take: 30 }).catch(() => []) || []
      for (const rma of rmas) {
        if (["CLOSED", "COMPLETED", "REJECTED"].includes(String(rma.status || "").toUpperCase())) continue
        pushIfValidDate(rma.slaDueAt || rma.returnDeadline, (ymd) => ({
          sourceModule: "rma",
          sourceId: rma.id,
          title: `[İade SLA] ${rma.rmaNo || rma.id}`,
          description: rma.reason ?? null,
          ymd,
          relatedType: "rma",
          relatedId: rma.id,
          priority: "high",
        }))
      }
    }

    // 9. Personel İzinleri
    if (activeModules.includes("leave")) {
      const leaves = await loadPersonnelLeaveBlocks()
      for (const lv of leaves) {
        candidates.push({
          sourceModule: "leave",
          sourceId: lv.id,
          title: `[İzin] ${lv.userName} (${lv.leaveType})`,
          description: `Durum: ${lv.status}`,
          ymd: lv.startDate,
          endYmd: lv.endDate,
          relatedType: "user",
          relatedId: lv.userId || lv.id,
          ownerId: lv.userId,
          priority: "normal",
        })
      }
    }

    // 10. Turizm (Araç Kiralama, Otel, Tur)
    if (activeModules.includes("rent_reservation")) {
      const rents = await prisma.turizmRentReservation.findMany({ take: 25 }).catch(() => [])
      for (const rr of rents as any[]) {
        if (["CANCELLED", "COMPLETED"].includes(String(rr.status || "").toUpperCase())) continue
        pushIfValidDate(rr.pickupAt || rr.startDate, (ymd) => ({
          sourceModule: "rent_reservation",
          sourceId: rr.id,
          title: `[Kiralama] ${rr.reservationNo || rr.customerName || "Araç Kiralama"}`,
          description: rr.pickupLocation ?? null,
          ymd,
          relatedType: "rent_reservation",
          relatedId: rr.id,
        }))
      }
    }

    if (activeModules.includes("hotel_reservation")) {
      const stays = await prisma.turizmHotelReservation.findMany({ take: 25 }).catch(() => [])
      for (const hr of stays as any[]) {
        if (["CANCELLED", "CHECKED_OUT"].includes(String(hr.status || "").toUpperCase())) continue
        pushIfValidDate(hr.checkInDate, (ymd) => ({
          sourceModule: "hotel_reservation",
          sourceId: hr.id,
          title: `[Otel Giriş] ${hr.reservationNo || hr.guestName || "Konaklama"}`,
          description: null,
          ymd,
          endYmd: hr.checkOutDate ? getYmdInTimezone(hr.checkOutDate, "UTC") : ymd,
          relatedType: "hotel_reservation",
          relatedId: hr.id,
        }))
      }
    }

    if (activeModules.includes("tour_booking")) {
      const tours = await (prisma as any).turizmTourBooking?.findMany({ take: 25 }).catch(() => []) || []
      for (const tb of tours) {
        if (["CANCELLED", "COMPLETED"].includes(String(tb.status || "").toUpperCase())) continue
        pushIfValidDate(tb.departureDate || tb.tourDate, (ymd) => ({
          sourceModule: "tour_booking",
          sourceId: tb.id,
          title: `[Tur Kalkışı] ${tb.bookingNo || tb.tourName || "Tur"}`,
          description: null,
          ymd,
          relatedType: "tour_booking",
          relatedId: tb.id,
        }))
      }
    }

    // Mevcut otomatik etkinlikleri getir ve diff uygula
    const existingAll = await prisma.appointment.findMany({ where: { branchId } }).catch(() => [])
    const existingAuto = (existingAll as any[]).filter(
      (a) =>
        typeof a.sourceType === "string" &&
        a.sourceType.startsWith("auto_") &&
        (!onlyModules || onlyModules.includes(a.sourceType.replace("auto_", "") as CalendarSyncModuleKey))
    )

    const existingByKey = new Map<string, any>()
    for (const row of existingAuto) {
      existingByKey.set(`${row.sourceType}:${row.sourceId}`, row)
    }

    const activeKeys = new Set<string>()
    for (const cand of candidates) {
      const sourceType = `auto_${cand.sourceModule}`
      const key = `${sourceType}:${cand.sourceId}`
      activeKeys.add(key)

      const bounds = allDayYmdToUtcBounds(cand.ymd, cand.endYmd || cand.ymd)
      const cfg = configMap.get(cand.sourceModule)
      const prev = existingByKey.get(key)

      if (!prev) {
        await prisma.appointment
          .create({
            data: {
              branchId,
              title: cand.title,
              description: cand.description,
              userId: cand.ownerId ?? "user-admin",
              ownerId: cand.ownerId ?? "user-admin",
              createdById: "system",
              startDate: bounds.startUtc,
              endDate: bounds.endUtc,
              allDay: true,
              allDayStartDate: bounds.allDayStartDate,
              allDayEndDate: bounds.allDayEndDate,
              timezone: "Europe/Istanbul",
              color: "var(--brand)",
              categoryId: cfg?.categoryId ?? null,
              priority: cand.priority || "normal",
              status: "scheduled",
              visibility: "team",
              busyStatus: "free",
              relatedType: cand.relatedType,
              relatedId: cand.relatedId,
              sourceType,
              sourceId: cand.sourceId,
              icsUid: `auto-${cand.sourceModule}-${cand.sourceId}@sunum-erp`,
              version: 1,
            } as any,
          })
          .catch(() => {})
        created++
      } else if (
        prev.title !== cand.title ||
        prev.allDayStartDate !== bounds.allDayStartDate ||
        prev.allDayEndDate !== bounds.allDayEndDate
      ) {
        await prisma.appointment
          .update({
            where: { id: prev.id },
            data: {
              title: cand.title,
              description: cand.description,
              startDate: bounds.startUtc,
              endDate: bounds.endUtc,
              allDayStartDate: bounds.allDayStartDate,
              allDayEndDate: bounds.allDayEndDate,
              version: (prev.version ?? 1) + 1,
            } as any,
          })
          .catch(() => {})
        updated++
      }
    }

    // Kapanmış veya devre dışı bırakılmış kaynakların otomatik etkinliklerini temizle
    for (const [key, row] of existingByKey.entries()) {
      if (!activeKeys.has(key)) {
        await prisma.appointment.delete({ where: { id: row.id } }).catch(() => {})
        removed++
      }
    }
  } catch (err) {
    console.warn("[CalendarAutoSync] Senkron hatası yalıtıldı:", err)
  }

  return { created, updated, removed }
}

/**
 * Mevcut modül servislerinden tek satırla çağrılan, asla ana işlemi bozmayan (try/catch yalıtımlı)
 * olay kancası.
 */
export async function hookNotifyModuleDateChanged(
  sourceModule: CalendarSyncModuleKey,
  branchId = "local-debug-branch"
) {
  try {
    await syncAutoModuleEvents(branchId, [sourceModule])
  } catch (err) {
    console.warn(`[CalendarHook:${sourceModule}] Otomatik yansıtma hatası (ana işlem korundu):`, err)
  }
}

/**
 * TAKVİMDEN KAYNAĞA GERİ YAZMA (Yalnızca beyaz liste + yönetici ayarı + kullanıcı onayı + modül yetkisi)
 */
export async function executeCalendarWriteBackToSource(params: {
  event: {
    id: string
    branchId: string
    sourceType: string | null
    sourceId: string | null
    title: string
  }
  newStartIso: string
  confirmedWriteBack?: boolean
  actor: CalendarActor
}): Promise<{ ok: true } | { ok: false; status: number; error: string; requiresConfirmation?: boolean; confirmMessage?: string }> {
  const { event, newStartIso, confirmedWriteBack, actor } = params
  if (!event.sourceType || !event.sourceType.startsWith("auto_") || !event.sourceId) {
    return { ok: true }
  }

  const modKey = event.sourceType.replace("auto_", "") as CalendarSyncModuleKey
  const meta = AUTO_SYNC_MODULES_CATALOG.find((m) => m.key === modKey)

  if (!WRITEBACK_WHITELIST.has(modKey) || !meta?.supportsWriteBack) {
    return {
      ok: false,
      status: 403,
      error: `Bu otomatik etkinlik (${meta?.label || modKey}) salt okunurdur; tarihini kaynak modülden değiştirebilirsiniz.`,
    }
  }

  const configs = await listCalendarSyncConfigs(event.branchId)
  const cfg = configs.find((c) => c.sourceModule === modKey)
  if (!cfg?.allowWriteBack) {
    return {
      ok: false,
      status: 403,
      error: `${meta.label} için Takvim'den kaynağa geri yazma yönetici ayarında kapalı (salt okunur).`,
    }
  }

  if (!confirmedWriteBack) {
    return {
      ok: false,
      status: 428,
      requiresConfirmation: true,
      confirmMessage: `${meta.writeBackWarning || "Kaynak kaydın tarihi değişecek."} Onaylıyor musunuz?`,
      error: "Kaynak güncellemesi için onay gerekiyor.",
    }
  }

  const nextDate = new Date(newStartIso)
  if (modKey === "todo") {
    const canUpd =
      actor.isAdmin ||
      (await checkPermission(actor.userId, event.branchId, "todos", "update").catch(() => false))
    if (!canUpd) {
      return { ok: false, status: 403, error: "Görev bitiş tarihini değiştirme yetkiniz yok." }
    }
    await prisma.todo.update({
      where: { id: event.sourceId },
      data: { dueDate: nextDate },
    })
  } else if (modKey === "order") {
    const canUpd =
      actor.isAdmin ||
      (await checkPermission(actor.userId, event.branchId, "orders", "update").catch(() => false))
    if (!canUpd) {
      return { ok: false, status: 403, error: "Sipariş teslimat tarihini değiştirme yetkiniz yok." }
    }
    await prisma.order.update({
      where: { id: event.sourceId },
      data: { deliveryDate: nextDate } as any,
    })
  }

  await logCalendarAudit({
    actor,
    action: "CALENDAR_WRITEBACK_TO_SOURCE",
    resourceId: event.id,
    summary: `Takvimden kaynağa tarih geri yazıldı (${modKey}:${event.sourceId} -> ${nextDate.toISOString().slice(0, 10)})`,
  })

  return { ok: true }
}
