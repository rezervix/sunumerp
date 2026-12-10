/**
 * Sunum ERP — Evrensel ERP Bağlantı ve Çift Yönlü Senkronizasyon Servisi
 *
 * - 17 gerçek ERP varlık türünü destekler (sistemde olmayan modül uydurmaz)
 * - Her erişimde Sunum ERP rol/şube/kiracı yetki kontrolü uygular
 * - Silinmiş veya yetkisiz ERP kayıtlarını uygulamayı çökertmeden güvenli gösterir
 * - Sonsuz döngü korumalı (hash tabanlı) çift yönlü senkronizasyon (Pano ↔ ERP) sağlar
 * - Finans/Teklif oluştururken mevcut onay kurallarına uyar (onaysız kesinleştirme yapmaz)
 */

import crypto from "crypto"
import { prisma, runLocalDbBatch } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import type { UserAccessContext } from "@/lib/notes-tasks/accessControl"
import { ALL_ERP_ENTITY_TYPES, ERP_ENTITY_REGISTRY } from "./constants"
import { canUserAccessErpResource } from "./permissions"
import { broadcastBoardEvent } from "./collaboration"
import type {
  BoardErpLink,
  BoardObject,
  ErpEntityType,
  ErpLiveSnapshot,
} from "./types"

export interface ErpSearchResultItem {
  entityType: ErpEntityType
  entityLabel: string
  moduleLabel: string
  recordId: string
  title: string
  subtitle: string | null
  status: string | null
  url: string
}

export function computeSyncHash(fields: {
  title?: string | null
  description?: string | null
  status?: string | null
  priority?: string | null
  assigneeId?: string | null
  dueDate?: string | null
}): string {
  const canonical = JSON.stringify({
    t: String(fields.title ?? "").trim(),
    d: String(fields.description ?? "").trim(),
    s: String(fields.status ?? "").trim().toLowerCase(),
    p: String(fields.priority ?? "").trim().toLowerCase(),
    a: String(fields.assigneeId ?? "").trim(),
    u: fields.dueDate ? String(fields.dueDate).slice(0, 16) : "",
  })
  return crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 24)
}

function includesQ(val: unknown, q: string): boolean {
  if (!q) return true
  if (val === null || val === undefined) return false
  return String(val).toLowerCase().includes(q)
}

async function fetchRawErpRecord(entityType: ErpEntityType, recordId: string): Promise<any | null> {
  try {
    switch (entityType) {
      case "task":
        return await prisma.internalTask.findUnique({ where: { id: recordId } })
      case "todo":
        return await prisma.todo.findUnique({ where: { id: recordId } })
      case "note":
        return await prisma.note.findUnique({ where: { id: recordId } })
      case "calendar_event":
        return await prisma.appointment.findUnique({ where: { id: recordId } })
      case "customer":
        return await prisma.customer.findUnique({ where: { id: recordId } })
      case "project":
        return await prisma.project.findUnique({ where: { id: recordId } })
      case "operation": {
        const wms = await prisma.wmsTask.findUnique({ where: { id: recordId } }).catch(() => null)
        if (wms) return { ...wms, _opKind: "wms" }
        const ord = await prisma.order.findUnique({ where: { id: recordId } }).catch(() => null)
        if (ord) return { ...ord, _opKind: "order" }
        return null
      }
      case "quote":
      case "calculation":
        return await prisma.calculationHistory.findUnique({ where: { id: recordId } })
      case "finance": {
        const fin = await prisma.finance.findUnique({ where: { id: recordId } }).catch(() => null)
        if (fin) return { ...fin, _finKind: "finance" }
        const bdg = await (prisma as any).finBudget?.findUnique({ where: { id: recordId } }).catch(() => null)
        if (bdg) return { ...bdg, _finKind: "budget" }
        const inv = await (prisma as any).finInvoice?.findUnique({ where: { id: recordId } }).catch(() => null)
        if (inv) return { ...inv, _finKind: "invoice" }
        return null
      }
      case "income_expense":
        return await prisma.finance.findUnique({ where: { id: recordId } })
      case "inventory":
        return await prisma.inventoryItem.findUnique({ where: { id: recordId } })
      case "product":
        return await prisma.product.findUnique({ where: { id: recordId } })
      case "department": {
        const br = await prisma.branch.findUnique({ where: { id: recordId } }).catch(() => null)
        if (br) return { ...br, _deptKind: "branch" }
        return { id: recordId, name: recordId, _deptKind: "department" }
      }
      case "personnel":
        return await prisma.user.findUnique({ where: { id: recordId } })
      case "support_ticket":
        return await prisma.supportTicket.findUnique({ where: { id: recordId } })
      case "file":
        return await prisma.libraryFile.findUnique({ where: { id: recordId } })
      default:
        return null
    }
  } catch {
    return null
  }
}

function rawToSnapshot(
  entityType: ErpEntityType,
  raw: any,
  userNameMap: Map<string, string>,
  syncStatus: BoardErpLink["syncStatus"] = "synced",
  lastSyncedAt?: string | null
): ErpLiveSnapshot {
  const meta = ERP_ENTITY_REGISTRY[entityType]
  const base = {
    entityType,
    entityLabel: meta.label,
    moduleLabel: meta.moduleLabel,
    recordId: String(raw.id),
    exists: true,
    authorized: true,
    syncStatus,
    lastSyncedAt: lastSyncedAt ?? null,
  }

  switch (entityType) {
    case "task":
      return {
        ...base,
        title: raw.title || "Dahili Görev",
        subtitle: raw.description || null,
        status: raw.status || "PENDING",
        priority: raw.priority || "MEDIUM",
        assigneeId: raw.assigneeId ?? null,
        assigneeName: raw.assigneeId ? (userNameMap.get(raw.assigneeId) ?? null) : null,
        dueDate: raw.dueDate ?? null,
        url: `/dashboard/tasks?id=${encodeURIComponent(raw.id)}`,
      }
    case "todo":
      return {
        ...base,
        title: raw.title || "Yapılacak Görev",
        subtitle: raw.description || null,
        status: raw.status || "pending",
        priority: raw.priority || "medium",
        assigneeId: raw.assigneeId ?? raw.userId ?? null,
        assigneeName: (raw.assigneeId || raw.userId)
          ? (userNameMap.get(raw.assigneeId || raw.userId) ?? null)
          : null,
        startDate: raw.startDate ?? null,
        dueDate: raw.dueDate ?? null,
        url: `/dashboard/todos?id=${encodeURIComponent(raw.id)}`,
      }
    case "note":
      return {
        ...base,
        title: raw.title || "Not",
        subtitle: raw.content ? String(raw.content).replace(/<[^>]+>/g, " ").slice(0, 120) : null,
        status: raw.isArchived ? "archived" : "active",
        assigneeId: raw.userId ?? null,
        assigneeName: raw.userId ? (userNameMap.get(raw.userId) ?? null) : null,
        url: `/dashboard/notes?id=${encodeURIComponent(raw.id)}`,
      }
    case "calendar_event":
      return {
        ...base,
        title: raw.title || "Takvim Etkinliği",
        subtitle: [raw.location, raw.clientName || raw.customerName].filter(Boolean).join(" · ") || raw.notes || null,
        status: raw.status || "scheduled",
        startDate: raw.startTime || raw.startDate || null,
        dueDate: raw.endTime || raw.endDate || null,
        url: `/dashboard/takvim?eventId=${encodeURIComponent(raw.id)}`,
      }
    case "customer":
      return {
        ...base,
        title: raw.company ? `${raw.company} (${raw.name})` : raw.name || "Müşteri",
        subtitle: [raw.segment ? `Segment ${raw.segment}` : null, raw.scoreTemp].filter(Boolean).join(" · ") || null,
        status: raw.status || "active",
        url: `/dashboard/customers?id=${encodeURIComponent(raw.id)}`,
      }
    case "project":
      return {
        ...base,
        title: raw.name || "Proje",
        subtitle: [
          typeof raw.progress === "number" ? `İlerleme %${raw.progress}` : null,
          raw.description ? String(raw.description).slice(0, 80) : null,
        ]
          .filter(Boolean)
          .join(" · "),
        status: raw.status || "active",
        startDate: raw.startDate ?? null,
        dueDate: raw.endDate ?? null,
        url: `/dashboard/projects?id=${encodeURIComponent(raw.id)}`,
      }
    case "operation":
      if (raw._opKind === "wms") {
        return {
          ...base,
          title: `${raw.taskNumber || "WMS"} — ${raw.workflowStage || "Operasyon"}`,
          subtitle: raw.notes || raw.partnerName || null,
          status: raw.status || "PENDING",
          priority: raw.priority || "MEDIUM",
          assigneeName: raw.assignedOperator || null,
          url: `/dashboard/wms?taskId=${encodeURIComponent(raw.id)}`,
        }
      }
      return {
        ...base,
        title: raw.orderNumber ? `${raw.orderNumber} — ${raw.title || "Sipariş"}` : raw.title || "Sipariş",
        subtitle: raw.companyName || raw.customerName || raw.orderType || null,
        status: raw.status || "pending",
        priority: raw.priority || "medium",
        amount: typeof raw.totalAmount === "number" ? raw.totalAmount : null,
        currency: "TRY",
        url: `/dashboard/orders?id=${encodeURIComponent(raw.id)}`,
      }
    case "quote":
    case "calculation":
      return {
        ...base,
        title: raw.title || raw.quoteNumber || raw.code || `Hesaplama #${String(raw.id).slice(0, 8)}`,
        subtitle: [
          raw.quoteNumber || raw.code,
          typeof raw.marginPercent === "number" ? `Marj %${raw.marginPercent}` : null,
        ]
          .filter(Boolean)
          .join(" · ") || null,
        status: raw.status || "draft",
        amount: Number(raw.grandTotal ?? raw.finalPrice ?? raw.totalPrice ?? 0),
        currency: raw.currency || "TRY",
        dueDate: raw.validUntil ?? null,
        url: `/dashboard/hesaplama-araci?id=${encodeURIComponent(raw.id)}`,
      }
    case "finance":
      if (raw._finKind === "budget") {
        return {
          ...base,
          title: `${raw.code || "BTC"} — ${raw.name || "Bütçe"}`,
          subtitle: `Plan Gelir: ${Number(raw.totalPlannedIncome || 0).toLocaleString("tr-TR")} ₺`,
          status: raw.status || "APPROVED",
          amount: Number(raw.totalPlannedIncome || 0),
          currency: "TRY",
          url: `/dashboard/finance/butce-maliyet?id=${encodeURIComponent(raw.id)}`,
        }
      }
      if (raw._finKind === "invoice") {
        return {
          ...base,
          title: `Fatura ${raw.invoiceNo || raw.id}`,
          subtitle: raw.invoiceType || null,
          status: raw.status || "DRAFT",
          amount: Number(raw.grandTotal || 0),
          currency: raw.currency || "TRY",
          url: `/dashboard/finance/faturalar?id=${encodeURIComponent(raw.id)}`,
        }
      }
      return {
        ...base,
        title: raw.description || raw.category || "Finans Kaydı",
        subtitle: `${raw.type === "EXPENSE" ? "Gider" : "Gelir"} · ${raw.category || "Genel"}`,
        status: raw.status || "pending",
        amount: Number(raw.amount || 0),
        currency: "TRY",
        dueDate: raw.date ?? null,
        url: `/dashboard/finance?id=${encodeURIComponent(raw.id)}`,
      }
    case "income_expense":
      return {
        ...base,
        title: raw.description || raw.category || "Gelir-Gider Kaydı",
        subtitle: `${raw.type === "EXPENSE" ? "Gider" : "Gelir"} · ${raw.category || "Genel"}`,
        status: raw.status || "pending",
        amount: Number(raw.amount || 0),
        currency: "TRY",
        dueDate: raw.date ?? null,
        url: `/dashboard/finance?id=${encodeURIComponent(raw.id)}`,
      }
    case "inventory":
      return {
        ...base,
        title: raw.sku ? `${raw.sku} — ${raw.name}` : raw.name || "Stok Kartı",
        subtitle: raw.barcode ? `Barkod: ${raw.barcode}` : null,
        status: raw.isActive === false ? "PASSIVE" : "ACTIVE",
        url: `/dashboard/stok?itemId=${encodeURIComponent(raw.id)}`,
      }
    case "product":
      return {
        ...base,
        title: raw.name || "Ürün",
        subtitle: raw.unit ? `Birim: ${raw.unit}` : raw.description || null,
        status: raw.isActive === false ? "PASSIVE" : "ACTIVE",
        url: `/dashboard/b2b?productId=${encodeURIComponent(raw.id)}`,
      }
    case "department":
      return {
        ...base,
        title: raw.name || raw.id,
        subtitle: raw.code ? `Şube Kodu: ${raw.code}` : "Departman",
        status: "ACTIVE",
        url: `/dashboard/branches`,
      }
    case "personnel":
      return {
        ...base,
        title: raw.fullName || raw.username || "Personel",
        subtitle: [raw.department, raw.position].filter(Boolean).join(" · ") || null,
        status: raw.isActive === false ? "PASSIVE" : "ACTIVE",
        assigneeId: raw.id,
        assigneeName: raw.fullName || raw.username,
        url: `/dashboard/users?id=${encodeURIComponent(raw.id)}`,
      }
    case "support_ticket":
      return {
        ...base,
        title: raw.title || "Destek Talebi",
        subtitle: [raw.category, raw.moduleName].filter(Boolean).join(" · ") || null,
        status: raw.status || "open",
        priority: raw.priority || "medium",
        assigneeId: raw.assignedTo ?? null,
        assigneeName: raw.assignedTo ? (userNameMap.get(raw.assignedTo) ?? null) : null,
        url: `/dashboard/support-tickets?id=${encodeURIComponent(raw.id)}`,
      }
    case "file":
      return {
        ...base,
        title: raw.originalName || raw.name || "Doküman",
        subtitle: raw.mimeType ? `${raw.mimeType} · ${Math.round((raw.sizeBytes || 0) / 1024)} KB` : null,
        status: raw.isTrashed ? "trashed" : "active",
        url: `/dashboard/ajans-kutuphanesi?fileId=${encodeURIComponent(raw.id)}`,
      }
  }
}

/**
 * Bir panodaki tüm ERP bağlantılarını kullanıcının yetkilerine göre çözer.
 * Kullanıcının erişemediği ERP kayıtlarının detaylarını kesinlikle sızdırmaz.
 */
export async function resolveErpLinksForUser(
  ctx: UserAccessContext,
  links: BoardErpLink[]
): Promise<BoardErpLink[]> {
  if (links.length === 0) return []
  const users = await prisma.user.findMany({ take: 200 }).catch(() => [])
  const userNameMap = new Map<string, string>(
    (users as any[]).map((u) => [u.id, u.fullName || u.username || u.id])
  )

  const permCache = new Map<string, boolean>()
  const checkRes = async (resource: string) => {
    if (permCache.has(resource)) return permCache.get(resource)!
    const ok = await canUserAccessErpResource(ctx, resource, "read")
    permCache.set(resource, ok)
    return ok
  }

  return Promise.all(
    links.map(async (link) => {
      const meta = ERP_ENTITY_REGISTRY[link.erpEntityType]
      if (!meta) {
        return {
          ...link,
          syncStatus: "missing_record" as const,
          liveSnapshot: null,
        }
      }

      const canRead = await checkRes(meta.permissionResource)
      if (!canRead) {
        return {
          ...link,
          erpRecordTitle: "Yetkisiz ERP Kaydı",
          syncStatus: "unauthorized" as const,
          liveSnapshot: {
            entityType: link.erpEntityType,
            entityLabel: meta.label,
            moduleLabel: meta.moduleLabel,
            recordId: link.erpRecordId,
            title: "Yetkisiz ERP Kaydı (Erişim Kısıtlı)",
            subtitle: "Bu ERP kaydını görüntülemek için ilgili modül yetkisi gereklidir.",
            status: null,
            url: meta.baseUrl,
            exists: true,
            authorized: false,
            syncStatus: "unauthorized",
            lastSyncedAt: link.lastSyncedAt,
          },
        }
      }

      const raw = await fetchRawErpRecord(link.erpEntityType, link.erpRecordId)
      if (!raw || raw.isDeleted) {
        return {
          ...link,
          syncStatus: "missing_record" as const,
          liveSnapshot: {
            entityType: link.erpEntityType,
            entityLabel: meta.label,
            moduleLabel: meta.moduleLabel,
            recordId: link.erpRecordId,
            title: `${link.erpRecordTitle || meta.label} (Kayıt Silinmiş)`,
            subtitle: "Bağlı ERP kaydı sistemde bulunamadı veya silindi.",
            status: "missing",
            url: meta.baseUrl,
            exists: false,
            authorized: true,
            syncStatus: "missing_record",
            lastSyncedAt: link.lastSyncedAt,
          },
        }
      }

      // Şube izolasyonu kontrolü
      if (!ctx.isSuperAdmin && raw.branchId && ctx.branchIds.size > 0 && !ctx.branchIds.has(raw.branchId)) {
        return {
          ...link,
          erpRecordTitle: "Başka Şube ERP Kaydı",
          syncStatus: "unauthorized" as const,
          liveSnapshot: {
            entityType: link.erpEntityType,
            entityLabel: meta.label,
            moduleLabel: meta.moduleLabel,
            recordId: link.erpRecordId,
            title: "Yetkisiz Şube Kaydı",
            subtitle: "Bu kayıt farklı bir şubeye aittir.",
            status: null,
            url: meta.baseUrl,
            exists: true,
            authorized: false,
            syncStatus: "unauthorized",
            lastSyncedAt: link.lastSyncedAt,
          },
        }
      }

      const snap = rawToSnapshot(link.erpEntityType, raw, userNameMap, "synced", link.lastSyncedAt)
      return {
        ...link,
        erpRecordTitle: snap.title,
        erpModuleUrl: snap.url,
        syncStatus: "synced" as const,
        liveSnapshot: snap,
      }
    })
  )
}

/**
 * Kullanıcının erişebildiği ERP kayıtları içinde arama yapar (Evrensel ERP Picker).
 */
export async function searchAccessibleErpRecords(params: {
  ctx: UserAccessContext
  entityType?: ErpEntityType | "all"
  query?: string
  limit?: number
}): Promise<ErpSearchResultItem[]> {
  const q = (params.query || "").trim().toLowerCase()
  const limit = Math.max(1, Math.min(params.limit ?? 35, 100))
  const targetTypes: ErpEntityType[] =
    params.entityType && params.entityType !== "all"
      ? [params.entityType]
      : ALL_ERP_ENTITY_TYPES

  const users = await prisma.user.findMany({ take: 200 }).catch(() => [])
  const userNameMap = new Map<string, string>(
    (users as any[]).map((u) => [u.id, u.fullName || u.username || u.id])
  )

  const results: ErpSearchResultItem[] = []
  const perTypeCap = targetTypes.length === 1 ? limit : 6

  for (const type of targetTypes) {
    if (results.length >= limit) break
    const meta = ERP_ENTITY_REGISTRY[type]
    if (!meta) continue
    const allowed = await canUserAccessErpResource(params.ctx, meta.permissionResource, "read")
    if (!allowed) continue

    let rows: any[] = []
    try {
      switch (type) {
        case "task":
          rows = await prisma.internalTask.findMany({ take: 60 })
          break
        case "todo":
          rows = (await prisma.todo.findMany({ take: 80 })).filter((r: any) => !r.isDeleted)
          break
        case "note":
          rows = (await prisma.note.findMany({ take: 60 })).filter((r: any) => !r.isDeleted)
          break
        case "calendar_event":
          rows = await prisma.appointment.findMany({ take: 60 })
          break
        case "customer":
          rows = await prisma.customer.findMany({ take: 60 })
          break
        case "project":
          rows = await prisma.project.findMany({ take: 60 })
          break
        case "operation": {
          const [wms, ords] = await Promise.all([
            prisma.wmsTask.findMany({ take: 30 }).catch(() => []),
            prisma.order.findMany({ take: 30 }).catch(() => []),
          ])
          rows = [
            ...(wms as any[]).map((x) => ({ ...x, _opKind: "wms" })),
            ...(ords as any[]).map((x) => ({ ...x, _opKind: "order" })),
          ]
          break
        }
        case "quote":
          rows = (await prisma.calculationHistory.findMany({ take: 60 })).filter(
            (r: any) => r.schemaVersion === 2 || r.quoteNumber
          )
          break
        case "calculation":
          rows = await prisma.calculationHistory.findMany({ take: 60 })
          break
        case "finance": {
          const [fins, bdgs, invs] = await Promise.all([
            prisma.finance.findMany({ take: 30 }).catch(() => []),
            (prisma as any).finBudget?.findMany({ take: 20 }).catch(() => []) ?? [],
            (prisma as any).finInvoice?.findMany({ take: 20 }).catch(() => []) ?? [],
          ])
          rows = [
            ...(fins as any[]).map((x) => ({ ...x, _finKind: "finance" })),
            ...(bdgs as any[]).map((x) => ({ ...x, _finKind: "budget" })),
            ...(invs as any[]).map((x) => ({ ...x, _finKind: "invoice" })),
          ]
          break
        }
        case "income_expense":
          rows = await prisma.finance.findMany({ take: 50 })
          break
        case "inventory":
          rows = await prisma.inventoryItem.findMany({ take: 50 })
          break
        case "product":
          rows = await prisma.product.findMany({ take: 50 })
          break
        case "department": {
          const branches = await prisma.branch.findMany({ take: 20 }).catch(() => [])
          const deptNames = Array.from(
            new Set((users as any[]).map((u) => u.department).filter(Boolean))
          )
          rows = [
            ...(branches as any[]).map((b) => ({ ...b, _deptKind: "branch" })),
            ...deptNames.map((name) => ({ id: String(name), name: String(name), _deptKind: "department" })),
          ]
          break
        }
        case "personnel":
          rows = (users as any[]).filter((u) => u.isActive !== false)
          break
        case "support_ticket":
          rows = (await prisma.supportTicket.findMany({ take: 40 })).filter((t: any) => !t.isDeleted)
          break
        case "file":
          rows = (await prisma.libraryFile.findMany({ take: 40 })).filter((f: any) => !f.isTrashed)
          break
      }
    } catch {
      rows = []
    }

    let added = 0
    for (const raw of rows) {
      if (results.length >= limit || added >= perTypeCap) break
      if (!params.ctx.isSuperAdmin && raw.branchId && params.ctx.branchIds.size > 0 && !params.ctx.branchIds.has(raw.branchId)) {
        continue
      }
      const snap = rawToSnapshot(type, raw, userNameMap)
      if (q && !includesQ(snap.title, q) && !includesQ(snap.subtitle, q) && !includesQ(snap.recordId, q)) {
        continue
      }
      results.push({
        entityType: type,
        entityLabel: meta.label,
        moduleLabel: meta.moduleLabel,
        recordId: snap.recordId,
        title: snap.title,
        subtitle: snap.subtitle ?? null,
        status: snap.status ?? null,
        url: snap.url,
      })
      added++
    }
  }

  return results
}

export interface CreateErpFromObjectInput {
  entityType: "todo" | "task" | "note" | "calendar_event" | "quote" | "calculation" | "finance" | "income_expense"
  title: string
  description?: string
  assigneeId?: string | null
  department?: string | null
  priority?: "low" | "medium" | "high" | "urgent"
  status?: string
  startDate?: string | null
  dueDate?: string | null
  startTime?: string | null
  endTime?: string | null
  location?: string | null
  participants?: string[]
  reminderMinutes?: number
  projectId?: string | null
  customerId?: string | null
  amount?: number
  financeType?: "INCOME" | "EXPENSE"
  category?: string
  productCost?: number
  profitRate?: number
  approveConfirmed?: boolean
}

/**
 * Bir beyaz tahta nesnesinden doğrudan gerçek Sunum ERP kaydı oluşturur ve
 * çift yönlü `BoardErpLink` kaydını kurar.
 */
export async function createErpRecordFromBoardObject(params: {
  ctx: UserAccessContext
  boardId: string
  objectId: string
  branchId: string
  input: CreateErpFromObjectInput
}): Promise<{ link: BoardErpLink; createdRecord: any }> {
  const { ctx, boardId, objectId, branchId, input } = params
  const meta = ERP_ENTITY_REGISTRY[input.entityType]
  if (!meta) throw new Error("Desteklenmeyen ERP kayıt türü.")

  const canCreate = await canUserAccessErpResource(ctx, meta.permissionResource, "create")
  if (!canCreate) {
    throw new Error(`'${meta.label}' oluşturmak için ilgili ERP modül yetkiniz bulunmamaktadır.`)
  }

  const now = new Date().toISOString()
  let createdRecord: any = null
  let erpModuleUrl = meta.baseUrl

  if (input.entityType === "todo") {
    const linkedType = input.projectId ? "project" : input.customerId ? "customer" : null
    const linkedId = input.projectId || input.customerId || null
    createdRecord = await prisma.todo.create({
      data: {
        userId: ctx.userId,
        branchId,
        assigneeId: input.assigneeId || ctx.userId,
        title: input.title,
        description: input.description || "",
        priority: input.priority || "medium",
        status: input.status || "pending",
        startDate: input.startDate || null,
        dueDate: input.dueDate || null,
        department: input.department || ctx.department || null,
        recordType: linkedType,
        recordId: linkedId,
        sourceBoardId: boardId,
        sourceObjectId: objectId,
        visibility: "workspace",
        isArchived: false,
        isDeleted: false,
      } as any,
    })
    erpModuleUrl = `/dashboard/todos?id=${encodeURIComponent(createdRecord.id)}`
  } else if (input.entityType === "task") {
    const prioUpper = (input.priority || "medium").toUpperCase()
    const statusUpper =
      input.status === "completed" || input.status === "DONE"
        ? "DONE"
        : input.status === "in_progress" || input.status === "IN_PROGRESS"
        ? "IN_PROGRESS"
        : "PENDING"
    createdRecord = await prisma.internalTask.create({
      data: {
        title: input.title,
        description: input.description || "",
        status: statusUpper,
        priority: prioUpper,
        dueDate: input.dueDate || null,
        attachments: "[]",
        assignerId: ctx.userId,
        assigneeId: input.assigneeId || ctx.userId,
        branchId,
      } as any,
    })
    erpModuleUrl = `/dashboard/tasks?id=${encodeURIComponent(createdRecord.id)}`
  } else if (input.entityType === "note") {
    createdRecord = await prisma.note.create({
      data: {
        userId: ctx.userId,
        branchId,
        title: input.title,
        content: input.description || input.title,
        visibility: "workspace",
        recordType: input.projectId ? "project" : input.customerId ? "customer" : null,
        recordId: input.projectId || input.customerId || null,
        isDeleted: false,
      } as any,
    })
    erpModuleUrl = `/dashboard/notes?id=${encodeURIComponent(createdRecord.id)}`
  } else if (input.entityType === "calendar_event") {
    const startIso = input.startTime || input.startDate || now
    const endIso =
      input.endTime ||
      new Date(new Date(startIso).getTime() + 60 * 60 * 1000).toISOString()
    createdRecord = await prisma.appointment.create({
      data: {
        branchId,
        title: input.title,
        notes: [
          input.description || "",
          input.participants && input.participants.length > 0
            ? `Katılımcılar: ${input.participants.join(", ")}`
            : "",
          input.reminderMinutes ? `Hatırlatma: ${input.reminderMinutes} dk önce` : "",
        ]
          .filter(Boolean)
          .join("\n"),
        startTime: startIso,
        endTime: endIso,
        startDate: startIso,
        endDate: endIso,
        status: "scheduled",
        location: input.location || "Ofis / Online",
        clientName: input.customerId || "",
      } as any,
    })
    erpModuleUrl = `/dashboard/takvim?eventId=${encodeURIComponent(createdRecord.id)}`
  } else if (input.entityType === "quote" || input.entityType === "calculation") {
    const cost = Math.max(0, Number(input.productCost ?? input.amount ?? 10000))
    const profitRate = Math.max(0, Number(input.profitRate ?? 35))
    const profitAmount = Math.round((cost * profitRate) / 100)
    const subtotal = cost + profitAmount
    const taxAmount = Math.round(subtotal * 0.2)
    const grandTotal = subtotal + taxAmount
    const code = `TKL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`
    // Güvenlik & Onay Kuralı (Bölüm 5.6): Teklifler daima "draft" olarak oluşturulur, onaysız onaylı/sipariş yapılmaz!
    createdRecord = await prisma.calculationHistory.create({
      data: {
        userId: ctx.userId,
        branchId,
        schemaVersion: 2,
        code: `${code}-v1`,
        quoteNumber: code,
        title: input.title,
        status: "draft",
        versionNo: 1,
        isLatestVersion: true,
        isLocked: false,
        customerId: input.customerId || null,
        productCost: cost,
        totalCost: cost,
        appliedProfitRate: profitRate,
        profitAmount,
        subtotalAmount: subtotal,
        taxAmount,
        grandTotal,
        totalPrice: grandTotal,
        finalPrice: grandTotal,
        currency: "TRY",
        notes: input.description || "Beyaz Tahta üzerinden oluşturulan taslak teklif",
      } as any,
    })
    erpModuleUrl = `/dashboard/hesaplama-araci?id=${encodeURIComponent(createdRecord.id)}`
  } else if (input.entityType === "finance" || input.entityType === "income_expense") {
    // Güvenlik & Onay Kuralı (Bölüm 5.6): Finansal kayıtlar onaysız "approved" yapılamaz.
    // Kullanıcının açık onayı + yetkisi yoksa "pending" (Onay Bekliyor) statüsünde açılır.
    const canApproveFin =
      input.approveConfirmed === true &&
      (ctx.isSuperAdmin || (await canUserAccessErpResource(ctx, "financial", "approve")))
    createdRecord = await prisma.finance.create({
      data: {
        branchId,
        type: input.financeType || "INCOME",
        amount: Math.max(0, Number(input.amount ?? 0)),
        category: input.category || "Proje / Operasyon",
        description: input.title + (input.description ? ` — ${input.description}` : ""),
        status: canApproveFin ? "approved" : "pending",
        approvedBy: canApproveFin ? ctx.userId : null,
        date: input.dueDate || now,
      } as any,
    })
    erpModuleUrl = `/dashboard/finance?id=${encodeURIComponent(createdRecord.id)}`
  }

  const hash = computeSyncHash({
    title: input.title,
    description: input.description,
    status: createdRecord?.status ?? input.status,
    priority: createdRecord?.priority ?? input.priority,
    assigneeId: createdRecord?.assigneeId ?? input.assigneeId,
    dueDate: createdRecord?.dueDate ?? input.dueDate,
  })

  const linkId = `wb-link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const linkRecord: BoardErpLink = {
    id: linkId,
    boardId,
    objectId,
    erpEntityType: input.entityType,
    erpRecordId: createdRecord.id,
    erpRecordTitle: input.title,
    erpModuleUrl,
    syncDirection: meta.supportsBidirectionalSync ? "bidirectional" : "reference",
    syncStatus: "synced",
    lastSyncHash: hash,
    lastSyncedAt: now,
    metadata: {
      createdFromBoard: true,
      requiresApproval: Boolean(meta.requiresApprovalForCreate && createdRecord?.status !== "approved"),
    },
    createdById: ctx.userId,
    createdAt: now,
    updatedAt: now,
  }

  runLocalDbBatch((db) => {
    if (!Array.isArray(db.boardErpLink)) db.boardErpLink = []
    // Aynı nesnenin eski linkini değiştir
    db.boardErpLink = db.boardErpLink.filter(
      (l: any) => !(l.boardId === boardId && l.objectId === objectId)
    )
    db.boardErpLink.push(linkRecord)

    // Nesneye erpLinkId ve güncel metadata işle
    if (Array.isArray(db.boardObject)) {
      db.boardObject = db.boardObject.map((o: any) => {
        if (o.id !== objectId) return o
        return {
          ...o,
          content: {
            ...o.content,
            title: input.title,
            description: input.description ?? o.content?.description,
            status: createdRecord?.status ?? o.content?.status,
            priority: createdRecord?.priority ?? input.priority ?? o.content?.priority,
            assigneeId: createdRecord?.assigneeId ?? input.assigneeId ?? o.content?.assigneeId,
            dueDate: createdRecord?.dueDate ?? input.dueDate ?? o.content?.dueDate,
            erpLinkId: linkId,
          },
          version: (o.version || 1) + 1,
          updatedById: ctx.userId,
          updatedAt: now,
        }
      })
    }

    if (!Array.isArray(db.boardHistory)) db.boardHistory = []
    db.boardHistory.push({
      id: `wb-h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      boardId,
      actionType: "erp.created_and_linked",
      summary: `Panodan yeni ${meta.label} oluşturuldu: ${input.title}`,
      entityType: "erp_link",
      entityId: linkId,
      actorId: ctx.userId,
      actorName: ctx.fullName,
      createdAt: now,
    })

    return { result: true, dirty: true }
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "WHITEBOARD_CREATE_ERP_RECORD",
    resource: input.entityType,
    resourceId: createdRecord.id,
    details: { boardId, objectId, title: input.title, branchId },
  }).catch(() => {})

  const [hydratedLink] = await resolveErpLinksForUser(ctx, [linkRecord])
  broadcastBoardEvent({
    boardId,
    event: "erp_synced",
    payload: { boardId, link: hydratedLink, objectId },
  })

  return { link: hydratedLink, createdRecord }
}

/**
 * Pano nesnesindeki değişiklikleri bağlı ERP kaydına çift yönlü olarak yansıtır (Board → ERP).
 * Hash kontrolü ile sonsuz döngüyü önler.
 */
export async function syncBoardObjectToErp(params: {
  ctx: UserAccessContext
  link: BoardErpLink
  obj: BoardObject
}): Promise<{ synced: boolean; skipped?: boolean; reason?: string }> {
  const { ctx, link, obj } = params
  const meta = ERP_ENTITY_REGISTRY[link.erpEntityType]
  if (!meta || !meta.supportsBidirectionalSync || link.syncDirection === "reference") {
    return { synced: false, skipped: true, reason: "Salt referans bağlantısı" }
  }

  const canUpdate = await canUserAccessErpResource(ctx, meta.permissionResource, "update")
  if (!canUpdate) {
    return { synced: false, skipped: true, reason: "ERP güncelleme yetkisi yok" }
  }

  const nextHash = computeSyncHash({
    title: obj.content.title || obj.content.text,
    description: obj.content.description,
    status: obj.content.status,
    priority: obj.content.priority,
    assigneeId: obj.content.assigneeId,
    dueDate: obj.content.dueDate,
  })

  if (link.lastSyncHash && link.lastSyncHash === nextHash) {
    return { synced: false, skipped: true, reason: "Değişiklik yok (döngü koruması)" }
  }

  const now = new Date().toISOString()
  try {
    if (link.erpEntityType === "todo") {
      await prisma.todo.update({
        where: { id: link.erpRecordId },
        data: {
          ...(obj.content.title ? { title: obj.content.title } : {}),
          ...(obj.content.description !== undefined ? { description: obj.content.description } : {}),
          ...(obj.content.status ? { status: obj.content.status } : {}),
          ...(obj.content.priority ? { priority: obj.content.priority } : {}),
          ...(obj.content.assigneeId !== undefined ? { assigneeId: obj.content.assigneeId } : {}),
          ...(obj.content.dueDate !== undefined ? { dueDate: obj.content.dueDate } : {}),
        } as any,
      })
    } else if (link.erpEntityType === "task") {
      await prisma.internalTask.update({
        where: { id: link.erpRecordId },
        data: {
          ...(obj.content.title ? { title: obj.content.title } : {}),
          ...(obj.content.description !== undefined ? { description: obj.content.description } : {}),
          ...(obj.content.status ? { status: obj.content.status } : {}),
          ...(obj.content.priority ? { priority: String(obj.content.priority).toUpperCase() } : {}),
          ...(obj.content.assigneeId ? { assigneeId: obj.content.assigneeId } : {}),
          ...(obj.content.dueDate !== undefined ? { dueDate: obj.content.dueDate } : {}),
        } as any,
      })
    } else if (link.erpEntityType === "note") {
      await prisma.note.update({
        where: { id: link.erpRecordId },
        data: {
          ...(obj.content.title ? { title: obj.content.title } : {}),
          ...(obj.content.description !== undefined ? { content: obj.content.description } : {}),
        } as any,
      })
    } else if (link.erpEntityType === "calendar_event") {
      await prisma.appointment.update({
        where: { id: link.erpRecordId },
        data: {
          ...(obj.content.title ? { title: obj.content.title } : {}),
          ...(obj.content.description !== undefined ? { notes: obj.content.description } : {}),
          ...(obj.content.status ? { status: obj.content.status } : {}),
          ...(obj.content.startDate ? { startTime: obj.content.startDate, startDate: obj.content.startDate } : {}),
          ...(obj.content.dueDate ? { endTime: obj.content.dueDate, endDate: obj.content.dueDate } : {}),
        } as any,
      })
    } else if (link.erpEntityType === "project") {
      await prisma.project.update({
        where: { id: link.erpRecordId },
        data: {
          ...(obj.content.title ? { name: obj.content.title } : {}),
          ...(obj.content.description !== undefined ? { description: obj.content.description } : {}),
          ...(obj.content.status ? { status: obj.content.status } : {}),
          ...(obj.content.dueDate !== undefined ? { endDate: obj.content.dueDate } : {}),
        } as any,
      })
    } else {
      return { synced: false, skipped: true, reason: "Bu varlık türü yalnızca ERP'den okunur" }
    }

    runLocalDbBatch((db) => {
      if (Array.isArray(db.boardErpLink)) {
        db.boardErpLink = db.boardErpLink.map((l: any) =>
          l.id === link.id
            ? { ...l, lastSyncHash: nextHash, lastSyncedAt: now, syncStatus: "synced", updatedAt: now }
            : l
        )
      }
      return { result: true, dirty: true }
    })

    return { synced: true }
  } catch (err) {
    console.warn("[Whiteboard ERP Sync] Board→ERP hata:", err)
    return { synced: false, reason: "ERP kaydı güncellenemedi" }
  }
}

/**
 * ERP kaydı güncellendiğinde (ör. Görevler veya Takvim ekranında) ilgili tüm
 * beyaz tahta nesnelerini otomatik ve döngüsüz günceller (ERP → Board).
 */
export async function syncErpRecordToBoards(
  entityType: ErpEntityType,
  recordId: string,
  updatedFields?: {
    title?: string | null
    description?: string | null
    status?: string | null
    priority?: string | null
    assigneeId?: string | null
    dueDate?: string | null
    startDate?: string | null
  }
): Promise<{ updatedBoards: string[]; updatedObjects: number }> {
  const raw = updatedFields ?? (await fetchRawErpRecord(entityType, recordId))
  if (!raw) return { updatedBoards: [], updatedObjects: 0 }

  const title = raw.title ?? raw.name ?? undefined
  const description = raw.description ?? raw.notes ?? undefined
  const status = raw.status ?? undefined
  const priority = raw.priority ?? undefined
  const assigneeId = raw.assigneeId ?? undefined
  const dueDate = raw.dueDate ?? raw.endDate ?? raw.endTime ?? undefined
  const startDate = raw.startDate ?? raw.startTime ?? undefined

  const nextHash = computeSyncHash({ title, description, status, priority, assigneeId, dueDate })
  const now = new Date().toISOString()

  const affectedBoards = new Set<string>()
  let updatedObjects = 0

  runLocalDbBatch((db) => {
    const links: BoardErpLink[] = (db.boardErpLink || []).filter(
      (l: any) =>
        l.erpEntityType === entityType &&
        l.erpRecordId === recordId &&
        l.syncDirection !== "board_to_erp"
    )
    if (links.length === 0) return { result: null, dirty: false }

    let dirty = false
    for (const link of links) {
      if (link.lastSyncHash === nextHash) continue // Sonsuz döngü koruması

      const objIdx = (db.boardObject || []).findIndex((o: any) => o.id === link.objectId)
      if (objIdx >= 0) {
        const obj = db.boardObject![objIdx]
        db.boardObject![objIdx] = {
          ...obj,
          content: {
            ...obj.content,
            ...(title ? { title } : {}),
            ...(description !== undefined ? { description } : {}),
            ...(status ? { status } : {}),
            ...(priority ? { priority } : {}),
            ...(assigneeId !== undefined ? { assigneeId } : {}),
            ...(dueDate !== undefined ? { dueDate } : {}),
            ...(startDate !== undefined ? { startDate } : {}),
          },
          version: (obj.version || 1) + 1,
          updatedAt: now,
        }
        updatedObjects++
        affectedBoards.add(link.boardId)
        dirty = true
      }

      const lIdx = (db.boardErpLink || []).findIndex((l: any) => l.id === link.id)
      if (lIdx >= 0) {
        db.boardErpLink![lIdx] = {
          ...db.boardErpLink![lIdx],
          ...(title ? { erpRecordTitle: title } : {}),
          lastSyncHash: nextHash,
          lastSyncedAt: now,
          syncStatus: "synced",
          updatedAt: now,
        }
        dirty = true
      }
    }

    return { result: null, dirty }
  })

  for (const boardId of affectedBoards) {
    broadcastBoardEvent({
      boardId,
      event: "erp_synced",
      payload: { boardId, entityType, recordId, status, title },
    })
  }

  return { updatedBoards: Array.from(affectedBoards), updatedObjects }
}
