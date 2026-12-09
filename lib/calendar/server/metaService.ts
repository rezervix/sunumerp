/**
 * Takvim Modülü — Meta, Ayarlar, Kaynaklar, Kategoriler, Tatiller, Feed Token & Kayıtlı Filtreler
 */

import crypto from "node:crypto"
import { prisma } from "@/lib/db"
import type {
  CalendarCategoryDTO,
  CalendarColorKey,
  CalendarFeedTokenDTO,
  CalendarHolidayDTO,
  CalendarIconKey,
  CalendarResourceDTO,
  CalendarResourceType,
  CalendarSavedFilterDTO,
  CalendarSavedFilterPayload,
  CalendarUserSummary,
  CalendarViewMode,
  CalendarWorkingHoursDTO,
  WeeklySchedule,
} from "../pure/types"
import { DEFAULT_WEEKLY_SCHEDULE } from "../pure/palette"
import { safeTimezone } from "../pure/timezone"
import { getExternalCalendarCapabilities } from "../providers/adapters"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import {
  exportCalendarToIcs,
  loadPersonnelLeaveBlocks,
  resolveWorkingHoursForUser,
} from "./calendarService"
import { loadBranchShares } from "./accessControl"
import { isEmailTransportConfigured, listPendingApprovalRequests } from "./inviteApprovalService"
import { listMeetingTemplates } from "./templateService"
import { listUserReminders } from "./reminderAndCronService"
import { listCalendarSyncConfigs } from "./autoSyncService"

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (!raw) return fallback
  if (typeof raw === "object") return raw as T
  if (typeof raw !== "string") return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export async function listCalendarCategories(
  branchId: string,
  userId: string
): Promise<CalendarCategoryDTO[]> {
  const rows = await prisma.calendarCategory.findMany().catch(() => [])
  return (rows as any[])
    .filter(
      (c) =>
        c.isActive !== false &&
        (c.scope === "system"
          ? !c.branchId || c.branchId === branchId
          : c.ownerId === userId)
    )
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((c) => ({
      id: c.id,
      branchId: c.branchId ?? null,
      ownerId: c.ownerId ?? null,
      name: c.name,
      slug: c.slug ?? null,
      colorKey: (c.colorKey || "brand") as CalendarColorKey,
      icon: (c.icon || "calendar") as CalendarIconKey,
      scope: c.scope === "personal" ? "personal" : "system",
      isDefault: Boolean(c.isDefault),
      isActive: c.isActive !== false,
      sortOrder: typeof c.sortOrder === "number" ? c.sortOrder : 0,
    }))
}

export async function listCalendarResources(
  branchId: string,
  includeInactive = false
): Promise<CalendarResourceDTO[]> {
  const rows = await prisma.calendarResource.findMany({ where: { branchId } }).catch(() => [])
  return (rows as any[])
    .filter((r) => includeInactive || r.isActive !== false)
    .map((r) => ({
      id: r.id,
      branchId: r.branchId,
      name: r.name,
      type: r.type as CalendarResourceType,
      capacity: r.capacity ?? null,
      location: r.location ?? null,
      description: r.description ?? null,
      colorKey: (r.colorKey || "sky") as CalendarColorKey,
      isActive: r.isActive !== false,
      sourceModel: r.sourceModel ?? null,
      sourceRecordId: r.sourceRecordId ?? null,
    }))
}

/** Mevcut ERP araç/oda kayıtlarını yeni Takvim kaynağı bağlamak için aday olarak listeler */
export async function listErpResourceCandidates(): Promise<
  Array<{ sourceModel: string; sourceRecordId: string; name: string; type: CalendarResourceType; location?: string }>
> {
  const [vehicles, rooms, shared] = await Promise.all([
    prisma.lojistikVehicle.findMany({ take: 25 }).catch(() => []),
    prisma.turizmHotelRoom.findMany({ take: 20 }).catch(() => []),
    prisma.turizmSharedResource.findMany({ take: 15 }).catch(() => []),
  ])

  const out: Array<{
    sourceModel: string
    sourceRecordId: string
    name: string
    type: CalendarResourceType
    location?: string
  }> = []

  for (const v of vehicles as any[]) {
    out.push({
      sourceModel: "LojistikVehicle",
      sourceRecordId: v.id,
      name: [v.plate, v.brand, v.model].filter(Boolean).join(" — ") || `Araç ${v.id}`,
      type: "vehicle",
      location: v.currentLocation || "Filo Garajı",
    })
  }
  for (const r of rooms as any[]) {
    out.push({
      sourceModel: "TurizmHotelRoom",
      sourceRecordId: r.id,
      name: r.roomNumber ? `Oda ${r.roomNumber}` : `Otel Odası (${String(r.id).slice(-4)})`,
      type: "room",
      location: r.floor ? `Kat ${r.floor}` : "Tesis",
    })
  }
  for (const s of shared as any[]) {
    out.push({
      sourceModel: "TurizmSharedResource",
      sourceRecordId: s.id,
      name: s.title || s.code || `Ortak Kaynak (${String(s.id).slice(-4)})`,
      type: "equipment",
    })
  }
  return out
}

export async function listCalendarHolidays(branchId: string): Promise<CalendarHolidayDTO[]> {
  const rows = await prisma.calendarHoliday.findMany().catch(() => [])
  return (rows as any[])
    .filter((h) => !h.branchId || h.branchId === branchId)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map((h) => ({
      id: h.id,
      branchId: h.branchId ?? null,
      date: h.date,
      endDate: h.endDate ?? null,
      title: h.title,
      countryCode: h.countryCode || "TR",
      isRecurringYearly: Boolean(h.isRecurringYearly),
      isWorkingDay: Boolean(h.isWorkingDay),
      isSample: Boolean(h.isSample),
      note: h.note ?? null,
    }))
}

export async function listCalendarWorkingHours(branchId: string): Promise<CalendarWorkingHoursDTO[]> {
  const rows = await prisma.calendarWorkingHours.findMany({ where: { branchId } }).catch(() => [])
  return (rows as any[]).map((row) => ({
    id: row.id,
    branchId: row.branchId,
    scopeType: row.scopeType,
    userId: row.userId ?? null,
    department: row.department ?? null,
    timezone: safeTimezone(row.timezone || "Europe/Istanbul"),
    weekStartDay: row.weekStartDay === 0 ? 0 : 1,
    schedule: safeJsonParse<WeeklySchedule>(row.scheduleJson, DEFAULT_WEEKLY_SCHEDULE),
    defaultView: (row.defaultView || null) as CalendarViewMode | null,
    shortcutKey: row.shortcutKey ?? null,
  }))
}

export async function upsertCalendarWorkingHours(
  input: {
    scopeType: "default" | "team" | "user"
    userId?: string | null
    department?: string | null
    timezone: string
    weekStartDay: 0 | 1
    schedule: WeeklySchedule
    defaultView?: CalendarViewMode | null
    shortcutKey?: string | null
    defaultReminderMinutes?: number
    dailyDigestEnabled?: boolean
    dailyDigestTime?: string
  },
  actor: CalendarActor
): Promise<CalendarWorkingHoursDTO> {
  const tz = safeTimezone(input.timezone)
  const targetUserId = input.scopeType === "user" ? input.userId || actor.userId : null
  const targetDept = input.scopeType === "team" ? input.department || null : null

  const existingAll = await prisma.calendarWorkingHours
    .findMany({ where: { branchId: actor.branchId } })
    .catch(() => [])
  const match = (existingAll as any[]).find(
    (r) =>
      r.scopeType === input.scopeType &&
      (input.scopeType === "default" ||
        (input.scopeType === "user" && r.userId === targetUserId) ||
        (input.scopeType === "team" && r.department === targetDept))
  )

  const payload = {
    branchId: actor.branchId,
    scopeType: input.scopeType,
    userId: targetUserId,
    department: targetDept,
    timezone: tz,
    weekStartDay: input.weekStartDay === 0 ? 0 : 1,
    scheduleJson: JSON.stringify(input.schedule || DEFAULT_WEEKLY_SCHEDULE),
    defaultView: input.defaultView ?? null,
    shortcutKey: input.shortcutKey ?? null,
    ...(input.defaultReminderMinutes !== undefined ? { defaultReminderMinutes: input.defaultReminderMinutes } : {}),
    ...(input.dailyDigestEnabled !== undefined ? { dailyDigestEnabled: input.dailyDigestEnabled } : {}),
    ...(input.dailyDigestTime !== undefined ? { dailyDigestTime: input.dailyDigestTime } : {}),
  }

  const saved = match
    ? await prisma.calendarWorkingHours.update({ where: { id: match.id }, data: payload })
    : await prisma.calendarWorkingHours.create({ data: payload })

  await logCalendarAudit({
    actor,
    action: "UPSERT_CALENDAR_WORKING_HOURS",
    resourceId: saved.id,
    ownerId: targetUserId,
    summary: `Takvim çalışma saatleri / tercihleri güncellendi (${input.scopeType})`,
    details: { timezone: tz, weekStartDay: payload.weekStartDay },
  })

  return {
    id: saved.id,
    branchId: saved.branchId,
    scopeType: saved.scopeType as "default" | "team" | "user",
    userId: saved.userId ?? null,
    department: saved.department ?? null,
    timezone: tz,
    weekStartDay: saved.weekStartDay === 0 ? 0 : 1,
    schedule: safeJsonParse<WeeklySchedule>(saved.scheduleJson, DEFAULT_WEEKLY_SCHEDULE),
    defaultView: (saved.defaultView || null) as CalendarViewMode | null,
    shortcutKey: saved.shortcutKey ?? null,
  }
}

export async function listUserFeedTokens(
  branchId: string,
  userId: string
): Promise<CalendarFeedTokenDTO[]> {
  const rows = await prisma.calendarFeedToken
    .findMany({ where: { branchId, userId } })
    .catch(() => [])
  return (rows as any[])
    .filter((t) => !t.revokedAt)
    .map((t) => ({
      id: t.id,
      branchId: t.branchId,
      userId: t.userId,
      label: t.label,
      token: t.token,
      feedUrl: `/api/calendar/feed/${t.token}`,
      includePrivateAsBusy: t.includePrivateAsBusy !== false,
      filterJson: t.filterJson ?? null,
      expiresAt: t.expiresAt ? new Date(t.expiresAt).toISOString() : null,
      revokedAt: t.revokedAt ? new Date(t.revokedAt).toISOString() : null,
      lastAccessedAt: t.lastAccessedAt ? new Date(t.lastAccessedAt).toISOString() : null,
      createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString(),
    }))
}

export async function createOrRegenerateFeedToken(
  input: { label?: string; expiresInDays?: number | null; revokeExistingId?: string | null },
  actor: CalendarActor
): Promise<CalendarFeedTokenDTO> {
  if (input.revokeExistingId) {
    const existing = await prisma.calendarFeedToken
      .findUnique({ where: { id: input.revokeExistingId } })
      .catch(() => null)
    if (existing && (existing.userId === actor.userId || actor.isAdmin)) {
      await prisma.calendarFeedToken.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      })
    }
  }

  const rawToken = crypto.randomBytes(24).toString("base64url")
  const expiresAt =
    input.expiresInDays && input.expiresInDays > 0
      ? new Date(Date.now() + input.expiresInDays * 86400000)
      : null

  const created = await prisma.calendarFeedToken.create({
    data: {
      branchId: actor.branchId,
      userId: actor.userId,
      label: (input.label || "Kişisel ICS Aboneliği").trim(),
      token: rawToken,
      includePrivateAsBusy: true,
      expiresAt,
    },
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_CALENDAR_FEED_TOKEN",
    resourceId: created.id,
    summary: `ICS abonelik bağlantısı oluşturuldu (${created.label})`,
  })

  return {
    id: created.id,
    branchId: created.branchId,
    userId: created.userId,
    label: created.label,
    token: created.token,
    feedUrl: `/api/calendar/feed/${created.token}`,
    includePrivateAsBusy: true,
    filterJson: created.filterJson ?? null,
    expiresAt: created.expiresAt ? new Date(created.expiresAt).toISOString() : null,
    revokedAt: null,
    lastAccessedAt: null,
    createdAt: new Date(created.createdAt).toISOString(),
  }
}

export async function revokeFeedToken(id: string, actor: CalendarActor): Promise<boolean> {
  const existing = await prisma.calendarFeedToken.findUnique({ where: { id } }).catch(() => null)
  if (!existing) return false
  if (existing.userId !== actor.userId && !actor.isAdmin) return false

  await prisma.calendarFeedToken.update({
    where: { id },
    data: { revokedAt: new Date() },
  })
  await logCalendarAudit({
    actor,
    action: "REVOKE_CALENDAR_FEED_TOKEN",
    resourceId: id,
    summary: `ICS abonelik bağlantısı iptal edildi (${existing.label})`,
  })
  return true
}

/** Salt-okunur ICS abonelik beslemesi — özel etkinlikler HER ZAMAN "Meşgul" olarak yazılır */
export async function servePublicCalendarFeed(
  token: string
): Promise<{ status: number; ics?: string; error?: string }> {
  if (!token || token.length < 16) {
    return { status: 404, error: "Geçersiz abonelik bağlantısı." }
  }
  const record = await prisma.calendarFeedToken
    .findUnique({ where: { token } })
    .catch(() => null)
  if (!record || record.revokedAt) {
    return { status: 404, error: "Abonelik bağlantısı bulunamadı veya iptal edildi." }
  }
  if (record.expiresAt && new Date(record.expiresAt).getTime() < Date.now()) {
    return { status: 410, error: "Abonelik bağlantısının süresi doldu." }
  }

  await prisma.calendarFeedToken
    .update({ where: { id: record.id }, data: { lastAccessedAt: new Date() } })
    .catch(() => {})

  const now = new Date()
  const from = new Date(now.getTime() - 90 * 86400000)
  const to = new Date(now.getTime() + 180 * 86400000)
  const ics = await exportCalendarToIcs({
    branchId: record.branchId,
    viewerUserId: null, // Feed anonim okunur -> özel etkinlikler DAİMA "Meşgul" olarak maskelenir
    from,
    to,
    calendarName: record.label || "Sunum ERP Takvim",
    maskAllPrivate: true,
  })
  return { status: 200, ics }
}

export async function listSavedFilters(
  branchId: string,
  userId: string
): Promise<CalendarSavedFilterDTO[]> {
  const rows = await prisma.calendarSavedFilter.findMany({ where: { branchId } }).catch(() => [])
  return (rows as any[])
    .filter((f) => f.userId === userId || f.isShared)
    .map((f) => ({
      id: f.id,
      branchId: f.branchId,
      userId: f.userId,
      name: f.name,
      isShared: Boolean(f.isShared),
      isDefault: Boolean(f.isDefault),
      filter: safeJsonParse<CalendarSavedFilterPayload>(f.filterJson, {}),
    }))
}

export async function getCalendarBootstrapData(actor: CalendarActor) {
  const [
    categories,
    resources,
    holidays,
    allWorkingHours,
    resolvedWorkingHours,
    leaveBlocks,
    savedFilters,
    feedTokens,
    usersRaw,
    shares,
    approvalData,
    templateData,
    reminders,
    syncConfigs,
  ] = await Promise.all([
    listCalendarCategories(actor.branchId, actor.userId),
    listCalendarResources(actor.branchId, false),
    listCalendarHolidays(actor.branchId),
    listCalendarWorkingHours(actor.branchId),
    resolveWorkingHoursForUser(actor.branchId, actor.userId, actor.department),
    loadPersonnelLeaveBlocks(),
    listSavedFilters(actor.branchId, actor.userId),
    listUserFeedTokens(actor.branchId, actor.userId),
    prisma.user.findMany().catch(() => []),
    loadBranchShares(actor.branchId),
    listPendingApprovalRequests(actor),
    listMeetingTemplates(actor.branchId, actor.userId),
    listUserReminders(actor.branchId, actor.userId),
    listCalendarSyncConfigs(actor.branchId),
  ])

  const users: CalendarUserSummary[] = (usersRaw as any[]).map((u) => ({
    id: u.id,
    fullName: u.fullName || u.name || u.username || "Kullanıcı",
    email: u.email || "",
    department: u.department ?? null,
    position: u.position ?? null,
  }))

  return {
    actor: {
      userId: actor.userId,
      fullName: actor.fullName,
      branchId: actor.branchId,
      isAdmin: actor.isAdmin,
      department: actor.department,
    },
    categories,
    resources,
    holidays,
    workingHours: resolvedWorkingHours,
    allWorkingHours,
    leaveBlocks,
    savedFilters,
    feedTokens,
    users,
    externalCapabilities: getExternalCalendarCapabilities(),
    emailConfigured: isEmailTransportConfigured(),
    shares,
    pendingApprovalsCount: approvalData.pending.length,
    templates: templateData.items,
    noteTemplates: templateData.noteTemplates,
    reminders,
    syncConfigs,
  }
}
