/**
 * Görevler — Zaman Takibi ve Zaman Çizelgesi (Timesheet) Servisi
 *
 * - Kullanıcı başına aynı anda EN FAZLA 1 aktif zamanlayıcı (running/paused) garantisi
 * - Başlat / Duraklat / Devam Et / Durdur akışı + elle süre girişi
 * - Yetkiye göre kayıt düzenleme / silme + audit log
 * - Tahmini süre vs gerçek süre karşılaştırması (`Todo.actualMinutes` otomatik senkronu)
 * - Günlük ve haftalık Timesheet + mevcut Excel (.xlsx) / PDF (.pdf) dışa aktarma kalıbı
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { checkPermission } from "@/lib/auth/server-permission"
import {
  exportLogisticsReportToExcelBuffer,
  exportLogisticsReportToPdfBuffer,
} from "@/lib/logistics/reports/exportReports"
import type { LogisticsReportPayload } from "@/lib/logistics/reports/constantsAndHelpers"
import { canAccess, type UserAccessContext } from "./accessControl"
import { toIsoString, toIsoStringOrNull } from "./constants"
import { NotesTasksDomainError } from "./errors"
import type {
  TaskTimeEntryDTO,
  TimeEntryStatus,
  TimeEntryType,
  TimesheetDayRowDTO,
  TimesheetSummaryDTO,
  UserSummaryDTO,
} from "./types"

function computeLiveSeconds(row: any, nowMs = Date.now()): number {
  const acc = Number(row.accumulatedSeconds ?? 0)
  if (row.status === "running" && row.startedAt) {
    const startMs = new Date(row.startedAt).getTime()
    if (!Number.isNaN(startMs) && nowMs > startMs) {
      return Math.max(0, acc + Math.floor((nowMs - startMs) / 1000))
    }
  }
  if (row.status === "paused") {
    return Math.max(0, acc)
  }
  if (acc > 0) return acc
  return Math.max(0, Number(row.durationMinutes ?? 0) * 60)
}

async function canManageOthersTimeEntries(ctx: UserAccessContext): Promise<boolean> {
  if (ctx.isSuperAdmin) return true
  const [canAssign, canAuto] = await Promise.all([
    checkPermission(ctx.userId, ctx.branchId ?? undefined, "todos", "assign").catch(() => false),
    checkPermission(ctx.userId, ctx.branchId ?? undefined, "todos", "manage_automation").catch(() => false),
  ])
  return Boolean(canAssign || canAuto)
}

async function syncTodoActualMinutes(todoId: string): Promise<number> {
  const dbAny = prisma as any
  const entries: any[] = await dbAny.taskTimeEntry.findMany({
    where: { todoId, isDeleted: false },
  })
  const totalMinutes = entries.reduce((sum, e) => {
    if (e.status === "stopped") return sum + Number(e.durationMinutes ?? 0)
    return sum + Math.round(computeLiveSeconds(e) / 60)
  }, 0)

  await prisma.todo
    .update({
      where: { id: todoId },
      data: { actualMinutes: totalMinutes },
    })
    .catch(() => null)

  return totalMinutes
}

function mapEntryToDTO(
  row: any,
  ctx: UserAccessContext,
  isManager: boolean,
  userMap: Map<string, UserSummaryDTO>,
  todoTitleMap: Map<string, string>
): TaskTimeEntryDTO {
  const liveSeconds = computeLiveSeconds(row)
  const isOwner = row.userId === ctx.userId
  return {
    id: row.id,
    todoId: row.todoId,
    todoTitle: todoTitleMap.get(row.todoId) ?? null,
    userId: row.userId,
    user: userMap.get(row.userId) ?? null,
    branchId: row.branchId ?? null,
    entryType: (row.entryType as TimeEntryType) || "timer",
    status: (row.status as TimeEntryStatus) || "stopped",
    startedAt: toIsoString(row.startedAt),
    pausedAt: toIsoStringOrNull(row.pausedAt),
    endedAt: toIsoStringOrNull(row.endedAt),
    accumulatedSeconds: Number(row.accumulatedSeconds ?? 0),
    durationMinutes: Number(row.durationMinutes ?? 0),
    liveSeconds,
    note: row.note ?? null,
    isBillable: Boolean(row.isBillable),
    canEdit: isOwner || isManager,
    canDelete: isOwner || isManager,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

async function buildUserAndTodoMaps(entries: any[]) {
  const userIds = Array.from(new Set(entries.map((e) => e.userId).filter(Boolean)))
  const todoIds = Array.from(new Set(entries.map((e) => e.todoId).filter(Boolean)))

  const [users, todos] = await Promise.all([
    userIds.length > 0 ? prisma.user.findMany({ where: { id: { in: userIds } } }) : [],
    todoIds.length > 0 ? prisma.todo.findMany({ where: { id: { in: todoIds } } }) : [],
  ])

  const userMap = new Map<string, UserSummaryDTO>(
    users.map((u: any) => [
      u.id,
      {
        id: u.id,
        fullName: u.fullName || u.username,
        username: u.username,
        email: u.email,
        department: u.department ?? null,
        avatarUrl: u.avatarUrl ?? null,
      },
    ])
  )
  const todoTitleMap = new Map<string, string>(todos.map((t: any) => [t.id, t.title]))
  return { userMap, todoTitleMap, todos }
}

export async function getActiveTimerForUser(ctx: UserAccessContext): Promise<TaskTimeEntryDTO | null> {
  const dbAny = prisma as any
  const entries: any[] = await dbAny.taskTimeEntry.findMany({
    where: { userId: ctx.userId, isDeleted: false },
  })
  const active = entries.find((e) => e.status === "running" || e.status === "paused")
  if (!active) return null
  const isManager = await canManageOthersTimeEntries(ctx)
  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([active])
  return mapEntryToDTO(active, ctx, isManager, userMap, todoTitleMap)
}

export async function listTodoTimeEntries(
  ctx: UserAccessContext,
  todoId: string
): Promise<{ entries: TaskTimeEntryDTO[]; totalMinutes: number; estimatedMinutes: number | null }> {
  const todo = await prisma.todo.findUnique({ where: { id: todoId } })
  if (!todo || todo.isDeleted) {
    throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
  }
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError(access.reason || "Bu göreve erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  const dbAny = prisma as any
  const rows: any[] = await dbAny.taskTimeEntry.findMany({
    where: { todoId, isDeleted: false },
    orderBy: { startedAt: "desc" },
  })
  const isManager = await canManageOthersTimeEntries(ctx)
  const { userMap, todoTitleMap } = await buildUserAndTodoMaps(rows)
  const entries = rows.map((r) => mapEntryToDTO(r, ctx, isManager, userMap, todoTitleMap))
  const totalMinutes = entries.reduce(
    (s, e) => s + (e.status === "stopped" ? e.durationMinutes : Math.round(e.liveSeconds / 60)),
    0
  )

  return {
    entries,
    totalMinutes,
    estimatedMinutes: todo.estimatedMinutes ?? null,
  }
}

export async function startTaskTimer(
  ctx: UserAccessContext,
  input: { todoId: string; note?: string | null; isBillable?: boolean; autoStopPrevious?: boolean }
): Promise<{ entry: TaskTimeEntryDTO; stoppedPreviousId: string | null }> {
  const todo = await prisma.todo.findUnique({ where: { id: input.todoId } })
  if (!todo || todo.isDeleted) {
    throw new NotesTasksDomainError("Zamanlayıcı başlatılacak görev bulunamadı.", 404, "NOT_FOUND")
  }
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Bu görevde zaman kaydı tutma yetkiniz yok.", 403, "FORBIDDEN")
  }

  const dbAny = prisma as any
  const userEntries: any[] = await dbAny.taskTimeEntry.findMany({
    where: { userId: ctx.userId, isDeleted: false },
  })
  const existingActive = userEntries.find((e) => e.status === "running" || e.status === "paused")
  let stoppedPreviousId: string | null = null

  if (existingActive) {
    if (existingActive.todoId === input.todoId) {
      if (existingActive.status === "paused") {
        const resumed = await resumeTaskTimer(ctx, existingActive.id)
        return { entry: resumed, stoppedPreviousId: null }
      }
      const isManager = await canManageOthersTimeEntries(ctx)
      const { userMap, todoTitleMap } = await buildUserAndTodoMaps([existingActive])
      return {
        entry: mapEntryToDTO(existingActive, ctx, isManager, userMap, todoTitleMap),
        stoppedPreviousId: null,
      }
    }

    if (!input.autoStopPrevious) {
      const otherTodo = await prisma.todo.findUnique({ where: { id: existingActive.todoId } })
      throw new NotesTasksDomainError(
        `Kullanıcı başına aynı anda tek aktif zamanlayıcı çalışabilir. Şu an "${otherTodo?.title || existingActive.todoId}" görevinde aktif zamanlayıcınız var.`,
        409,
        "ACTIVE_TIMER_EXISTS",
        {
          activeEntryId: existingActive.id,
          activeTodoId: existingActive.todoId,
          activeTodoTitle: otherTodo?.title ?? null,
        }
      )
    }

    await stopTaskTimer(ctx, existingActive.id)
    stoppedPreviousId = existingActive.id
  }

  const now = new Date()
  const created = await dbAny.taskTimeEntry.create({
    data: {
      todoId: input.todoId,
      userId: ctx.userId,
      branchId: todo.branchId ?? ctx.branchId ?? "local-debug-branch",
      entryType: "timer",
      status: "running",
      startedAt: now,
      pausedAt: null,
      endedAt: null,
      accumulatedSeconds: 0,
      durationMinutes: 0,
      note: input.note?.trim() || null,
      isBillable: Boolean(input.isBillable),
      isDeleted: false,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "todos",
    resourceId: created.id,
    details: { entity: "TaskTimeEntry", action: "start_timer", todoId: input.todoId },
  })

  const isManager = await canManageOthersTimeEntries(ctx)
  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([created])
  return {
    entry: mapEntryToDTO(created, ctx, isManager, userMap, todoTitleMap),
    stoppedPreviousId,
  }
}

export async function pauseTaskTimer(ctx: UserAccessContext, entryId: string): Promise<TaskTimeEntryDTO> {
  const dbAny = prisma as any
  const entry = await dbAny.taskTimeEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.isDeleted) {
    throw new NotesTasksDomainError("Zaman kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const isManager = await canManageOthersTimeEntries(ctx)
  if (entry.userId !== ctx.userId && !isManager) {
    throw new NotesTasksDomainError("Bu zamanlayıcıyı duraklatma yetkiniz yok.", 403, "FORBIDDEN")
  }
  if (entry.status !== "running") {
    throw new NotesTasksDomainError("Yalnızca çalışmakta olan zamanlayıcı duraklatılabilir.", 400)
  }

  const now = new Date()
  const totalSec = computeLiveSeconds(entry, now.getTime())
  const updated = await dbAny.taskTimeEntry.update({
    where: { id: entryId },
    data: {
      status: "paused",
      pausedAt: now,
      accumulatedSeconds: totalSec,
      durationMinutes: Math.max(0, Math.round(totalSec / 60)),
    },
  })

  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([updated])
  return mapEntryToDTO(updated, ctx, isManager, userMap, todoTitleMap)
}

export async function resumeTaskTimer(ctx: UserAccessContext, entryId: string): Promise<TaskTimeEntryDTO> {
  const dbAny = prisma as any
  const entry = await dbAny.taskTimeEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.isDeleted) {
    throw new NotesTasksDomainError("Zaman kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const isManager = await canManageOthersTimeEntries(ctx)
  if (entry.userId !== ctx.userId && !isManager) {
    throw new NotesTasksDomainError("Bu zamanlayıcıyı devam ettirme yetkiniz yok.", 403, "FORBIDDEN")
  }
  if (entry.status !== "paused") {
    throw new NotesTasksDomainError("Yalnızca duraklatılmış zamanlayıcı devam ettirilebilir.", 400)
  }

  const updated = await dbAny.taskTimeEntry.update({
    where: { id: entryId },
    data: {
      status: "running",
      startedAt: new Date(),
      pausedAt: null,
    },
  })

  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([updated])
  return mapEntryToDTO(updated, ctx, isManager, userMap, todoTitleMap)
}

export async function stopTaskTimer(
  ctx: UserAccessContext,
  entryId: string,
  note?: string | null
): Promise<TaskTimeEntryDTO> {
  const dbAny = prisma as any
  const entry = await dbAny.taskTimeEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.isDeleted) {
    throw new NotesTasksDomainError("Zaman kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const isManager = await canManageOthersTimeEntries(ctx)
  if (entry.userId !== ctx.userId && !isManager) {
    throw new NotesTasksDomainError("Bu zamanlayıcıyı durdurma yetkiniz yok.", 403, "FORBIDDEN")
  }
  if (entry.status === "stopped") {
    const { userMap, todoTitleMap } = await buildUserAndTodoMaps([entry])
    return mapEntryToDTO(entry, ctx, isManager, userMap, todoTitleMap)
  }

  const now = new Date()
  const totalSec = computeLiveSeconds(entry, now.getTime())
  const durationMinutes = Math.max(1, Math.round(totalSec / 60))

  const updated = await dbAny.taskTimeEntry.update({
    where: { id: entryId },
    data: {
      status: "stopped",
      endedAt: now,
      pausedAt: null,
      accumulatedSeconds: totalSec,
      durationMinutes,
      ...(note !== undefined ? { note: note?.trim() || null } : {}),
    },
  })

  await syncTodoActualMinutes(entry.todoId)
  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "todos",
    resourceId: entryId,
    details: { entity: "TaskTimeEntry", action: "stop_timer", durationMinutes, todoId: entry.todoId },
  })

  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([updated])
  return mapEntryToDTO(updated, ctx, isManager, userMap, todoTitleMap)
}

export async function createManualTimeEntry(
  ctx: UserAccessContext,
  input: {
    todoId: string
    durationMinutes: number
    startedAt?: string | null
    note?: string | null
    isBillable?: boolean
  }
): Promise<TaskTimeEntryDTO> {
  const todo = await prisma.todo.findUnique({ where: { id: input.todoId } })
  if (!todo || todo.isDeleted) {
    throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
  }
  const access = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Bu görev için süre girişi yetkiniz yok.", 403, "FORBIDDEN")
  }

  const mins = Math.round(Number(input.durationMinutes))
  if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
    throw new NotesTasksDomainError("Süre 1 ile 1440 dakika (24 saat) arasında olmalıdır.", 400)
  }

  const startedAt = input.startedAt ? new Date(input.startedAt) : new Date()
  if (Number.isNaN(startedAt.getTime())) {
    throw new NotesTasksDomainError("Geçersiz başlangıç tarihi.", 400)
  }
  const endedAt = new Date(startedAt.getTime() + mins * 60_000)

  const dbAny = prisma as any
  const created = await dbAny.taskTimeEntry.create({
    data: {
      todoId: input.todoId,
      userId: ctx.userId,
      branchId: todo.branchId ?? ctx.branchId ?? "local-debug-branch",
      entryType: "manual",
      status: "stopped",
      startedAt,
      pausedAt: null,
      endedAt,
      accumulatedSeconds: mins * 60,
      durationMinutes: mins,
      note: input.note?.trim() || null,
      isBillable: Boolean(input.isBillable),
      isDeleted: false,
    },
  })

  await syncTodoActualMinutes(input.todoId)
  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "todos",
    resourceId: created.id,
    details: { entity: "TaskTimeEntry", entryType: "manual", durationMinutes: mins, todoId: input.todoId },
  })

  const isManager = await canManageOthersTimeEntries(ctx)
  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([created])
  return mapEntryToDTO(created, ctx, isManager, userMap, todoTitleMap)
}

export async function updateTimeEntry(
  ctx: UserAccessContext,
  entryId: string,
  patch: { durationMinutes?: number; startedAt?: string; note?: string | null; isBillable?: boolean }
): Promise<TaskTimeEntryDTO> {
  const dbAny = prisma as any
  const entry = await dbAny.taskTimeEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.isDeleted) {
    throw new NotesTasksDomainError("Zaman kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const isManager = await canManageOthersTimeEntries(ctx)
  if (entry.userId !== ctx.userId && !isManager) {
    throw new NotesTasksDomainError("Bu zaman kaydını düzenleme yetkiniz yok.", 403, "FORBIDDEN")
  }

  const data: Record<string, any> = {}
  if (patch.durationMinutes !== undefined) {
    const mins = Math.round(Number(patch.durationMinutes))
    if (!Number.isFinite(mins) || mins < 1 || mins > 1440) {
      throw new NotesTasksDomainError("Süre 1 ile 1440 dakika arasında olmalıdır.", 400)
    }
    data.durationMinutes = mins
    data.accumulatedSeconds = mins * 60
  }
  if (patch.startedAt !== undefined) {
    const d = new Date(patch.startedAt)
    if (Number.isNaN(d.getTime())) throw new NotesTasksDomainError("Geçersiz tarih.", 400)
    data.startedAt = d
  }
  if (patch.note !== undefined) data.note = patch.note?.trim() || null
  if (patch.isBillable !== undefined) data.isBillable = Boolean(patch.isBillable)

  const updated = await dbAny.taskTimeEntry.update({ where: { id: entryId }, data })
  await syncTodoActualMinutes(entry.todoId)
  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "todos",
    resourceId: entryId,
    details: { entity: "TaskTimeEntry", fields: Object.keys(data) },
  })

  const { userMap, todoTitleMap } = await buildUserAndTodoMaps([updated])
  return mapEntryToDTO(updated, ctx, isManager, userMap, todoTitleMap)
}

export async function deleteTimeEntry(ctx: UserAccessContext, entryId: string): Promise<void> {
  const dbAny = prisma as any
  const entry = await dbAny.taskTimeEntry.findUnique({ where: { id: entryId } })
  if (!entry || entry.isDeleted) {
    throw new NotesTasksDomainError("Zaman kaydı bulunamadı.", 404, "NOT_FOUND")
  }
  const isManager = await canManageOthersTimeEntries(ctx)
  if (entry.userId !== ctx.userId && !isManager) {
    throw new NotesTasksDomainError("Bu zaman kaydını silme yetkiniz yok.", 403, "FORBIDDEN")
  }

  await dbAny.taskTimeEntry.update({ where: { id: entryId }, data: { isDeleted: true, status: "stopped" } })
  await syncTodoActualMinutes(entry.todoId)
  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "todos",
    resourceId: entryId,
    details: { entity: "TaskTimeEntry", todoId: entry.todoId },
  })
}

const TR_WEEKDAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"]

export async function getUserTimesheet(
  ctx: UserAccessContext,
  params: { userId?: string | null; period?: "daily" | "weekly"; anchorDate?: string | null }
): Promise<TimesheetSummaryDTO> {
  const isManager = await canManageOthersTimeEntries(ctx)
  const targetUserId = params.userId && isManager ? params.userId : ctx.userId
  const period = params.period === "daily" ? "daily" : "weekly"

  const anchor = params.anchorDate ? new Date(params.anchorDate) : new Date("2026-12-08T12:00:00.000Z")
  const baseDate = Number.isNaN(anchor.getTime()) ? new Date("2026-12-08T12:00:00.000Z") : anchor

  const startUtc = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()))
  if (period === "weekly") {
    const dow = startUtc.getUTCDay()
    const diffToMon = dow === 0 ? -6 : 1 - dow
    startUtc.setUTCDate(startUtc.getUTCDate() + diffToMon)
  }
  const dayCount = period === "daily" ? 1 : 7
  const endUtc = new Date(startUtc.getTime() + dayCount * 86_400_000 - 1)

  const dbAny = prisma as any
  const [allUserEntries, targetUser] = await Promise.all([
    dbAny.taskTimeEntry.findMany({
      where: { userId: targetUserId, isDeleted: false },
      orderBy: { startedAt: "asc" },
    }),
    prisma.user.findUnique({ where: { id: targetUserId } }),
  ])

  const filtered = allUserEntries.filter((e: any) => {
    const t = new Date(e.startedAt).getTime()
    return t >= startUtc.getTime() && t <= endUtc.getTime()
  })

  const { userMap, todoTitleMap, todos } = await buildUserAndTodoMaps(filtered)
  const todoEstMap = new Map<string, number | null>(todos.map((t: any) => [t.id, t.estimatedMinutes ?? null]))
  const dtos = filtered.map((r: any) => mapEntryToDTO(r, ctx, isManager, userMap, todoTitleMap))

  const days: TimesheetDayRowDTO[] = []
  for (let i = 0; i < dayCount; i++) {
    const d = new Date(startUtc.getTime() + i * 86_400_000)
    const iso = d.toISOString().slice(0, 10)
    const dayEntries = dtos.filter((e: TaskTimeEntryDTO) => e.startedAt.slice(0, 10) === iso)
    const dayTotal = dayEntries.reduce(
      (s: number, e: TaskTimeEntryDTO) =>
        s + (e.status === "stopped" ? e.durationMinutes : Math.round(e.liveSeconds / 60)),
      0
    )
    const dayBillable = dayEntries
      .filter((e: TaskTimeEntryDTO) => e.isBillable)
      .reduce(
        (s: number, e: TaskTimeEntryDTO) =>
          s + (e.status === "stopped" ? e.durationMinutes : Math.round(e.liveSeconds / 60)),
        0
      )
    days.push({
      date: iso,
      dayLabel: `${TR_WEEKDAYS[d.getUTCDay()]} ${iso.slice(8, 10)}.${iso.slice(5, 7)}`,
      totalMinutes: dayTotal,
      billableMinutes: dayBillable,
      entries: dayEntries,
    })
  }

  const byTaskMap = new Map<string, { todoId: string; todoTitle: string; loggedMinutes: number }>()
  for (const e of dtos) {
    const mins = e.status === "stopped" ? e.durationMinutes : Math.round(e.liveSeconds / 60)
    const cur = byTaskMap.get(e.todoId) ?? {
      todoId: e.todoId,
      todoTitle: e.todoTitle || e.todoId,
      loggedMinutes: 0,
    }
    cur.loggedMinutes += mins
    byTaskMap.set(e.todoId, cur)
  }

  const byTask = Array.from(byTaskMap.values()).map((row) => {
    const est = todoEstMap.get(row.todoId) ?? null
    return {
      ...row,
      estimatedMinutes: est,
      varianceMinutes: est !== null ? row.loggedMinutes - est : null,
    }
  })

  const totalMinutes = days.reduce((s, d) => s + d.totalMinutes, 0)
  const billableMinutes = days.reduce((s, d) => s + d.billableMinutes, 0)

  return {
    userId: targetUserId,
    userName: targetUser?.fullName || targetUser?.username || targetUserId,
    period,
    dateFrom: startUtc.toISOString().slice(0, 10),
    dateTo: endUtc.toISOString().slice(0, 10),
    totalMinutes,
    billableMinutes,
    entryCount: dtos.length,
    days,
    byTask,
  }
}

export async function exportTimesheetBuffer(
  ctx: UserAccessContext,
  params: { userId?: string | null; period?: "daily" | "weekly"; anchorDate?: string | null },
  format: "xlsx" | "pdf"
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const sheet = await getUserTimesheet(ctx, params)
  const rows: Array<Record<string, string | number | null>> = []
  for (const day of sheet.days) {
    for (const e of day.entries) {
      rows.push({
        date: day.date,
        task: e.todoTitle || e.todoId,
        type: e.entryType === "manual" ? "Manuel" : "Zamanlayıcı",
        minutes: e.durationMinutes,
        hours: Number((e.durationMinutes / 60).toFixed(2)),
        billable: e.isBillable ? "Evet" : "Hayır",
        note: e.note || "-",
      })
    }
  }

  const payload: LogisticsReportPayload = {
    moduleKey: "tasks_timesheet" as LogisticsReportPayload["moduleKey"],
    title: `Zaman Çizelgesi (${sheet.userName} · ${sheet.dateFrom} - ${sheet.dateTo})`,
    subtitle: `${sheet.period === "weekly" ? "Haftalık" : "Günlük"} · ${sheet.userName}`,
    generatedAt: new Date().toISOString(),
    filtersApplied: { dateFrom: sheet.dateFrom, dateTo: sheet.dateTo },
    filterOptions: {},
    summaryCards: [
      { label: "Kullanıcı", value: sheet.userName, hint: sheet.period === "weekly" ? "Haftalık" : "Günlük" },
      { label: "Toplam Süre", value: `${(sheet.totalMinutes / 60).toFixed(1)} saat`, hint: `${sheet.totalMinutes} dk` },
      { label: "Faturalanabilir", value: `${(sheet.billableMinutes / 60).toFixed(1)} saat`, hint: `${sheet.billableMinutes} dk` },
      { label: "Kayıt Adedi", value: String(sheet.entryCount), hint: `${sheet.dateFrom} / ${sheet.dateTo}` },
    ],
    columns: [
      { key: "date", label: "Tarih", format: "text" },
      { key: "task", label: "Görev", format: "text" },
      { key: "type", label: "Kaynak", format: "text" },
      { key: "minutes", label: "Süre (dk)", format: "number" },
      { key: "hours", label: "Saat", format: "number" },
      { key: "billable", label: "Faturalanabilir", format: "text" },
      { key: "note", label: "Açıklama", format: "text" },
    ],
    rows,
    chartTitle: "Günlük Çalışma Süresi (dk)",
    chartData: sheet.days.map((d) => ({
      name: d.dayLabel,
      primaryValue: d.totalMinutes,
      primaryLabel: "Dakika",
    })),
  }

  const dateTag = sheet.dateFrom
  if (format === "pdf") {
    return {
      buffer: exportLogisticsReportToPdfBuffer(payload),
      contentType: "application/pdf",
      filename: `SunumERP_ZamanCizelgesi_${dateTag}.pdf`,
    }
  }
  return {
    buffer: exportLogisticsReportToExcelBuffer(payload),
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `SunumERP_ZamanCizelgesi_${dateTag}.xlsx`,
  }
}
