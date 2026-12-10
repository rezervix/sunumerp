/**
 * Görevler — Performans, İş Yükü (Workload) ve Ayarlanabilir KPI Eşiği Raporlama Servisi
 *
 * - Tüm KPI eşikleri ve haftalık kapasite ayarları veritabanındaki `TaskAnalyticsConfig`
 *   tablosundan okunur (kod içinde sabit eşik tutulmaz).
 * - Eşik altına düşüldüğünde mevcut `notificationService` ile yöneticilere bildirim gönderilir.
 * - Excel (.xlsx) ve PDF (.pdf) dışa aktarma mevcut `lib/logistics/reports/exportReports.ts`
 *   altyapısını yeniden kullanır.
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { dispatchFilteredNotesTasksNotifications } from "./preferencesService"
import {
  exportLogisticsReportToExcelBuffer,
  exportLogisticsReportToPdfBuffer,
} from "@/lib/logistics/reports/exportReports"
import type { LogisticsReportPayload } from "@/lib/logistics/reports/constantsAndHelpers"
import { safeJsonParse, toIsoString, toIsoStringOrNull } from "./constants"
import { NotesTasksDomainError } from "./errors"
import { canAccess, type UserAccessContext } from "./accessControl"
import type {
  KpiBreachDTO,
  TaskAnalyticsConfigDTO,
  TaskPerformanceReportDTO,
  WorkloadDepartmentRowDTO,
  WorkloadUserRowDTO,
} from "./types"

function mapConfigToDTO(row: any): TaskAnalyticsConfigDTO {
  return {
    id: row.id,
    branchId: row.branchId ?? null,
    minCompletionRatePct: Number(row.minCompletionRatePct ?? 75),
    minOnTimeRatePct: Number(row.minOnTimeRatePct ?? 70),
    maxOverdueTasksCount: Number(row.maxOverdueTasksCount ?? 10),
    defaultWeeklyCapacityHours: Number(row.defaultWeeklyCapacityHours ?? 40),
    overloadThresholdPct: Number(row.overloadThresholdPct ?? 90),
    userCapacities: safeJsonParse<Record<string, number>>(row.userCapacitiesJson, {}),
    alertManagerUserIds: safeJsonParse<string[]>(row.alertManagerUserIdsJson, []),
    lastAlertSentAt: toIsoStringOrNull(row.lastAlertSentAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export async function getOrInitTaskAnalyticsConfig(
  branchId?: string | null
): Promise<TaskAnalyticsConfigDTO> {
  const dbAny = prisma as any
  const all: any[] = await dbAny.taskAnalyticsConfig.findMany()
  const existing =
    (branchId ? all.find((c) => c.branchId === branchId) : null) ??
    all[0] ??
    null

  if (existing) return mapConfigToDTO(existing)

  const created = await dbAny.taskAnalyticsConfig.create({
    data: {
      branchId: branchId ?? "local-debug-branch",
      minCompletionRatePct: 75,
      minOnTimeRatePct: 70,
      maxOverdueTasksCount: 10,
      defaultWeeklyCapacityHours: 40,
      overloadThresholdPct: 90,
      userCapacitiesJson: "{}",
      alertManagerUserIdsJson: "[]",
    },
  })
  return mapConfigToDTO(created)
}

export async function updateTaskAnalyticsConfig(
  ctx: UserAccessContext,
  patch: Partial<{
    minCompletionRatePct: number
    minOnTimeRatePct: number
    maxOverdueTasksCount: number
    defaultWeeklyCapacityHours: number
    overloadThresholdPct: number
    userCapacities: Record<string, number>
    alertManagerUserIds: string[]
  }>
): Promise<TaskAnalyticsConfigDTO> {
  const current = await getOrInitTaskAnalyticsConfig(ctx.branchId)
  const data: Record<string, any> = { updatedById: ctx.userId }

  if (patch.minCompletionRatePct !== undefined) {
    const v = Number(patch.minCompletionRatePct)
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      throw new NotesTasksDomainError("Tamamlanma oranı eşiği 0–100 arasında olmalıdır.", 400)
    }
    data.minCompletionRatePct = v
  }
  if (patch.minOnTimeRatePct !== undefined) {
    const v = Number(patch.minOnTimeRatePct)
    if (!Number.isFinite(v) || v < 0 || v > 100) {
      throw new NotesTasksDomainError("Zamanında tamamlama eşiği 0–100 arasında olmalıdır.", 400)
    }
    data.minOnTimeRatePct = v
  }
  if (patch.maxOverdueTasksCount !== undefined) {
    const v = Math.round(Number(patch.maxOverdueTasksCount))
    if (!Number.isFinite(v) || v < 0 || v > 1000) {
      throw new NotesTasksDomainError("Maksimum geciken görev eşiği 0–1000 arasında olmalıdır.", 400)
    }
    data.maxOverdueTasksCount = v
  }
  if (patch.defaultWeeklyCapacityHours !== undefined) {
    const v = Number(patch.defaultWeeklyCapacityHours)
    if (!Number.isFinite(v) || v < 5 || v > 80) {
      throw new NotesTasksDomainError("Haftalık kapasite 5–80 saat arasında olmalıdır.", 400)
    }
    data.defaultWeeklyCapacityHours = v
  }
  if (patch.overloadThresholdPct !== undefined) {
    const v = Number(patch.overloadThresholdPct)
    if (!Number.isFinite(v) || v < 50 || v > 150) {
      throw new NotesTasksDomainError("Aşırı yük eşiği %50–%150 arasında olmalıdır.", 400)
    }
    data.overloadThresholdPct = v
  }
  if (patch.userCapacities !== undefined) {
    data.userCapacitiesJson = JSON.stringify(patch.userCapacities)
  }
  if (patch.alertManagerUserIds !== undefined) {
    data.alertManagerUserIdsJson = JSON.stringify(patch.alertManagerUserIds)
  }

  const updated = await (prisma as any).taskAnalyticsConfig.update({
    where: { id: current.id },
    data,
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "todos",
    resourceId: current.id,
    details: { entity: "TaskAnalyticsConfig", fields: Object.keys(data) },
  })

  return mapConfigToDTO(updated)
}

export interface TaskReportFilterInput {
  dateFrom?: string | null
  dateTo?: string | null
  userId?: string | null
  department?: string | null
}

function evaluateBreaches(
  kpis: { completionRatePct: number; onTimeRatePct: number; overdueTasks: number; totalTasks: number; completedTasks: number },
  config: TaskAnalyticsConfigDTO
): KpiBreachDTO[] {
  const breaches: KpiBreachDTO[] = []
  if (kpis.totalTasks > 0 && kpis.completionRatePct < config.minCompletionRatePct) {
    breaches.push({
      metric: "completion_rate",
      label: "Tamamlanma Oranı Eşik Altında",
      currentValue: kpis.completionRatePct,
      thresholdValue: config.minCompletionRatePct,
      unit: "%",
      message: `Mevcut tamamlanma oranı (%${kpis.completionRatePct}), tanımlı alt sınırın (%${config.minCompletionRatePct}) altındadır.`,
    })
  }
  if (kpis.completedTasks > 0 && kpis.onTimeRatePct < config.minOnTimeRatePct) {
    breaches.push({
      metric: "on_time_rate",
      label: "Zamanında Tamamlama Eşik Altında",
      currentValue: kpis.onTimeRatePct,
      thresholdValue: config.minOnTimeRatePct,
      unit: "%",
      message: `Zamanında tamamlama oranı (%${kpis.onTimeRatePct}), tanımlı alt sınırın (%${config.minOnTimeRatePct}) altındadır.`,
    })
  }
  if (kpis.overdueTasks > config.maxOverdueTasksCount) {
    breaches.push({
      metric: "overdue_count",
      label: "Geciken Görev Sayısı Eşiği Aştı",
      currentValue: kpis.overdueTasks,
      thresholdValue: config.maxOverdueTasksCount,
      unit: "adet",
      message: `Geciken açık görev sayısı (${kpis.overdueTasks}), tanımlı üst sınırın (${config.maxOverdueTasksCount}) üzerindedir.`,
    })
  }
  return breaches
}

export async function buildTaskPerformanceReport(
  ctx: UserAccessContext | null,
  filters: TaskReportFilterInput = {}
): Promise<TaskPerformanceReportDTO> {
  const dbAny = prisma as any
  const config = await getOrInitTaskAnalyticsConfig(ctx?.branchId ?? null)

  // Varsayılan dönem: son 90 gün (Aralık 2026 demo verisini kapsayacak biçimde)
  const defaultTo = "2026-12-31"
  const defaultFrom = "2026-10-01"
  const dateFrom = filters.dateFrom && filters.dateFrom.trim() ? filters.dateFrom.trim() : defaultFrom
  const dateTo = filters.dateTo && filters.dateTo.trim() ? filters.dateTo.trim() : defaultTo
  const fromMs = new Date(`${dateFrom}T00:00:00.000Z`).getTime()
  const toMs = new Date(`${dateTo}T23:59:59.999Z`).getTime()
  const nowMs = Date.now()

  const [
    allTodos,
    allNotes,
    allTimeEntries,
    allComments,
    allChecklistItems,
    allRules,
    allRunLogs,
    allUsers,
    allRoles,
    closedConfigs,
  ] = await Promise.all([
    prisma.todo.findMany({ where: { isDeleted: false } }),
    prisma.note.findMany({ where: { isDeleted: false } }),
    dbAny.taskTimeEntry.findMany({ where: { isDeleted: false } }).catch(() => []),
    prisma.taskComment.findMany({ where: { isDeleted: false } }).catch(() => []),
    prisma.checklistItem.findMany().catch(() => []),
    dbAny.taskAutomationRule.findMany({ where: { isTemplate: false } }).catch(() => []),
    dbAny.taskAutomationRunLog.findMany().catch(() => []),
    prisma.user.findMany({ where: { isActive: true } }).catch(() => []),
    prisma.role.findMany().catch(() => []),
    prisma.taskStatusConfig.findMany({ where: { isClosed: true } }).catch(() => []),
  ])

  const closedKeys = new Set<string>([
    "completed",
    "done",
    "tamamlandi",
    "cancelled",
    ...closedConfigs.map((c: any) => c.key),
  ])
  const roleMap = new Map<string, string>(allRoles.map((r: any) => [r.id, r.name]))
  const userById = new Map<string, any>(allUsers.map((u: any) => [u.id, u]))

  // Rol/departman görünürlüğü: yönetici olmayan kullanıcılar için canAccess süzgeci uygula
  let scopedTodos = allTodos
  let scopedNotes = allNotes
  if (ctx && !ctx.isSuperAdmin) {
    const todoChecks = await Promise.all(
      allTodos.map((t: any) => canAccess({ ctx, entityType: "todo", entity: t, action: "read" }))
    )
    scopedTodos = allTodos.filter((_: any, i: number) => todoChecks[i]?.allowed)

    const allShares = await prisma.noteShare.findMany().catch(() => [])
    const sharesByNote = new Map<string, any[]>()
    for (const s of allShares) {
      const arr = sharesByNote.get(s.noteId) ?? []
      arr.push(s)
      sharesByNote.set(s.noteId, arr)
    }
    const noteChecks = await Promise.all(
      allNotes.map((n: any) =>
        canAccess({
          ctx,
          entityType: "note",
          entity: n,
          action: "read",
          preloadedShares: sharesByNote.get(n.id) ?? [],
        })
      )
    )
    scopedNotes = allNotes.filter((_: any, i: number) => noteChecks[i]?.allowed)
  }

  // Tarih / kişi / departman filtreleri
  const todos = scopedTodos.filter((t: any) => {
    if (t.isArchived) return false
    const refDate = t.dueDate || t.createdAt
    const ms = refDate ? new Date(refDate).getTime() : fromMs
    if (ms < fromMs || ms > toMs) return false
    if (filters.userId && t.assigneeId !== filters.userId && t.userId !== filters.userId) return false
    if (filters.department) {
      const ownerDept = t.department || (t.assigneeId ? userById.get(t.assigneeId)?.department : null) || ""
      if (ownerDept !== filters.department) return false
    }
    return true
  })

  const timeEntries = allTimeEntries.filter((e: any) => {
    const ms = new Date(e.startedAt).getTime()
    if (ms < fromMs || ms > toMs) return false
    if (filters.userId && e.userId !== filters.userId) return false
    if (filters.department) {
      const uDept = userById.get(e.userId)?.department || ""
      if (uDept !== filters.department) return false
    }
    return true
  })

  const totalTasks = todos.length
  const completedList = todos.filter((t: any) => closedKeys.has(t.status))
  const openList = todos.filter((t: any) => !closedKeys.has(t.status))
  const overdueList = openList.filter((t: any) => t.dueDate && new Date(t.dueDate).getTime() < nowMs)

  const completedWithDue = completedList.filter((t: any) => t.dueDate)
  const onTimeCompletedList = completedWithDue.filter((t: any) => {
    const doneMs = t.completedAt ? new Date(t.completedAt).getTime() : new Date(t.updatedAt).getTime()
    return doneMs <= new Date(t.dueDate).getTime() + 86_400_000 // aynı gün bitiş toleransı
  })

  const completionDurationsHours = completedList
    .map((t: any) => {
      const start = new Date(t.startDate || t.createdAt).getTime()
      const end = new Date(t.completedAt || t.updatedAt).getTime()
      return end > start ? (end - start) / 3_600_000 : 0
    })
    .filter((h: number) => h > 0)

  const avgCompletionHours =
    completionDurationsHours.length > 0
      ? Number(
          (
            completionDurationsHours.reduce((a: number, b: number) => a + b, 0) /
            completionDurationsHours.length
          ).toFixed(1)
        )
      : 0

  const automatedTasksCount = todos.filter((t: any) => Boolean(t.automationRuleId)).length
  const completionRatePct = totalTasks > 0 ? Number(((completedList.length / totalTasks) * 100).toFixed(1)) : 0
  const onTimeRatePct =
    completedWithDue.length > 0
      ? Number(((onTimeCompletedList.length / completedWithDue.length) * 100).toFixed(1))
      : completedList.length > 0
        ? 100
        : 0
  const automatedTasksRatePct =
    totalTasks > 0 ? Number(((automatedTasksCount / totalTasks) * 100).toFixed(1)) : 0

  const totalLoggedMinutes = timeEntries.reduce((s: number, e: any) => s + Number(e.durationMinutes ?? 0), 0)
  const totalEstimatedMinutes = todos.reduce((s: number, t: any) => s + Number(t.estimatedMinutes ?? 0), 0)

  // Kullanım istatistikleri
  const convertedNoteIds = new Set(allTodos.map((t: any) => t.sourceNoteId).filter(Boolean))
  const runLogsInPeriod = allRunLogs.filter((l: any) => {
    const ms = new Date(l.executedAt).getTime()
    return !l.isDryRun && ms >= fromMs && ms <= toMs
  })

  const usageStats = {
    totalNotes: scopedNotes.length,
    notesWithRecord: scopedNotes.filter((n: any) => Boolean(n.recordType && n.recordId)).length,
    notesConvertedToTask: convertedNoteIds.size,
    tasksLinkedToRecord: todos.filter((t: any) => Boolean(t.recordType && t.recordId)).length,
    totalComments: allComments.length,
    totalChecklistItems: allChecklistItems.length,
    completedChecklistItems: allChecklistItems.filter((c: any) => Boolean(c.isCompleted)).length,
    activeAutomationRules: allRules.filter((r: any) => Boolean(r.isActive)).length,
    automationRunsInPeriod: runLogsInPeriod.length,
  }

  // Kişi bazlı iş yükü (Workload)
  const scopedUsers = allUsers.filter((u: any) => {
    if (u.id === "local-debug-user") return false
    if (filters.userId && u.id !== filters.userId) return false
    if (filters.department && (u.department || "Genel") !== filters.department) return false
    return true
  })

  const workloadByUser: WorkloadUserRowDTO[] = scopedUsers
    .map((u: any) => {
      const userTodos = todos.filter((t: any) => t.assigneeId === u.id)
      const uOpen = userTodos.filter((t: any) => !closedKeys.has(t.status))
      const uOverdue = uOpen.filter((t: any) => t.dueDate && new Date(t.dueDate).getTime() < nowMs)
      const uCompleted = userTodos.filter((t: any) => closedKeys.has(t.status))

      const estOpenHours = Number(
        (uOpen.reduce((s: number, t: any) => s + Number(t.estimatedMinutes ?? 60), 0) / 60).toFixed(1)
      )
      const loggedHours = Number(
        (
          timeEntries
            .filter((e: any) => e.userId === u.id)
            .reduce((s: number, e: any) => s + Number(e.durationMinutes ?? 0), 0) / 60
        ).toFixed(1)
      )
      const weeklyCap = Number(config.userCapacities[u.id] ?? config.defaultWeeklyCapacityHours)
      const utilizationPct = weeklyCap > 0 ? Math.round((estOpenHours / weeklyCap) * 100) : 0
      const loadStatus: "overloaded" | "balanced" | "idle" =
        utilizationPct >= config.overloadThresholdPct
          ? "overloaded"
          : utilizationPct < 25
            ? "idle"
            : "balanced"

      return {
        userId: u.id,
        fullName: u.fullName || u.username,
        department: u.department || "Genel",
        roleName: (u.roleId ? roleMap.get(u.roleId) : null) || u.position || "Personel",
        openTaskCount: uOpen.length,
        overdueTaskCount: uOverdue.length,
        completedTaskCount: uCompleted.length,
        estimatedOpenHours: estOpenHours,
        loggedHoursInPeriod: loggedHours,
        weeklyCapacityHours: weeklyCap,
        utilizationPct,
        loadStatus,
      }
    })
    .sort((a: WorkloadUserRowDTO, b: WorkloadUserRowDTO) => b.utilizationPct - a.utilizationPct)

  // Departman bazlı iş yükü
  const deptAgg = new Map<string, WorkloadDepartmentRowDTO>()
  for (const row of workloadByUser) {
    const cur = deptAgg.get(row.department) ?? {
      department: row.department,
      memberCount: 0,
      openTaskCount: 0,
      overdueTaskCount: 0,
      completedTaskCount: 0,
      estimatedOpenHours: 0,
      loggedHoursInPeriod: 0,
      totalWeeklyCapacityHours: 0,
      utilizationPct: 0,
    }
    cur.memberCount += 1
    cur.openTaskCount += row.openTaskCount
    cur.overdueTaskCount += row.overdueTaskCount
    cur.completedTaskCount += row.completedTaskCount
    cur.estimatedOpenHours = Number((cur.estimatedOpenHours + row.estimatedOpenHours).toFixed(1))
    cur.loggedHoursInPeriod = Number((cur.loggedHoursInPeriod + row.loggedHoursInPeriod).toFixed(1))
    cur.totalWeeklyCapacityHours = Number((cur.totalWeeklyCapacityHours + row.weeklyCapacityHours).toFixed(1))
    deptAgg.set(row.department, cur)
  }
  const workloadByDepartment: WorkloadDepartmentRowDTO[] = Array.from(deptAgg.values())
    .map((d) => ({
      ...d,
      utilizationPct:
        d.totalWeeklyCapacityHours > 0
          ? Math.round((d.estimatedOpenHours / d.totalWeeklyCapacityHours) * 100)
          : 0,
    }))
    .sort((a, b) => b.utilizationPct - a.utilizationPct)

  // Aylık trend (Ekim, Kasım, Aralık 2026 veya dönemdeki aylar)
  const monthLabels: Record<string, string> = {
    "01": "Oca",
    "02": "Şub",
    "03": "Mar",
    "04": "Nis",
    "05": "May",
    "06": "Haz",
    "07": "Tem",
    "08": "Ağu",
    "09": "Eyl",
    "10": "Eki",
    "11": "Kas",
    "12": "Ara",
  }
  const monthKeys = new Set<string>(["2026-10", "2026-11", "2026-12"])
  for (const e of timeEntries) {
    const mk = new Date(e.startedAt).toISOString().slice(0, 7)
    if (mk) monthKeys.add(mk)
  }
  const monthlyTrend = Array.from(monthKeys)
    .sort()
    .slice(-6)
    .map((mk) => {
      const created = todos.filter((t: any) => new Date(t.createdAt).toISOString().slice(0, 7) === mk).length
      const completed = completedList.filter(
        (t: any) => new Date(t.completedAt || t.updatedAt).toISOString().slice(0, 7) === mk
      ).length
      const loggedHours = Number(
        (
          timeEntries
            .filter((e: any) => new Date(e.startedAt).toISOString().slice(0, 7) === mk)
            .reduce((s: number, e: any) => s + Number(e.durationMinutes ?? 0), 0) / 60
        ).toFixed(1)
      )
      return {
        month: mk,
        label: `${monthLabels[mk.slice(5, 7)] || mk.slice(5, 7)} ${mk.slice(0, 4)}`,
        created,
        completed,
        loggedHours,
      }
    })

  const kpis = {
    totalTasks,
    completedTasks: completedList.length,
    openTasks: openList.length,
    overdueTasks: overdueList.length,
    completionRatePct,
    onTimeCompletedTasks: onTimeCompletedList.length,
    onTimeRatePct,
    avgCompletionHours,
    automatedTasksCount,
    automatedTasksRatePct,
    totalLoggedHours: Number((totalLoggedMinutes / 60).toFixed(1)),
    totalEstimatedHours: Number((totalEstimatedMinutes / 60).toFixed(1)),
  }

  const kpiBreaches = evaluateBreaches(kpis, config)

  return {
    generatedAt: new Date().toISOString(),
    dateFrom,
    dateTo,
    filters: {
      userId: filters.userId || null,
      department: filters.department || null,
    },
    config,
    kpis,
    usageStats,
    kpiBreaches,
    workloadByUser,
    workloadByDepartment,
    monthlyTrend,
  }
}

/**
 * Cron tarafından çağrılır: performans eşikleri altına düşüldüyse yöneticilere günde en fazla
 * 1 kez bildirim gönderir.
 */
export async function evaluateKpiThresholdsAndAlert(branchId?: string | null): Promise<{ alerted: boolean }> {
  const report = await buildTaskPerformanceReport(null)
  if (report.kpiBreaches.length === 0) return { alerted: false }

  const lastSentMs = report.config.lastAlertSentAt ? new Date(report.config.lastAlertSentAt).getTime() : 0
  if (lastSentMs && Date.now() - lastSentMs < 24 * 60 * 60 * 1000) {
    return { alerted: false }
  }

  let recipients = [...report.config.alertManagerUserIds]
  if (recipients.length === 0) {
    const admin = await prisma.user.findFirst({ where: { id: "user-admin" } }).catch(() => null)
    if (admin) recipients = [admin.id]
  }
  if (recipients.length === 0) return { alerted: false }

  const summary = report.kpiBreaches.map((b) => `${b.label}: ${b.currentValue}${b.unit}`).join(" · ")
  await dispatchFilteredNotesTasksNotifications(
    recipients.map((userId) => ({
      userId,
      title: "Görev Performans KPI Eşiği Uyarısı",
      message: summary,
      type: "warning",
      moduleType: "todos",
      link: "/dashboard/todos?tab=reports",
    })),
    "kpi_alert"
  )

  await (prisma as any).taskAnalyticsConfig
    .update({
      where: { id: report.config.id },
      data: { lastAlertSentAt: new Date() },
    })
    .catch(() => null)

  return { alerted: true }
}

export async function exportTaskReportBuffer(
  ctx: UserAccessContext,
  filters: TaskReportFilterInput,
  format: "xlsx" | "pdf"
): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
  const report = await buildTaskPerformanceReport(ctx, filters)

  const payload: LogisticsReportPayload = {
    moduleKey: "tasks_performance_workload" as LogisticsReportPayload["moduleKey"],
    title: `Görev Performans ve İş Yükü Raporu (${report.dateFrom} - ${report.dateTo})`,
    subtitle: `Dönem: ${report.dateFrom} — ${report.dateTo}`,
    generatedAt: report.generatedAt,
    filtersApplied: { dateFrom: report.dateFrom, dateTo: report.dateTo },
    filterOptions: {},
    summaryCards: [
      { label: "Tamamlanma Oranı", value: `%${report.kpis.completionRatePct}`, hint: `Eşik: %${report.config.minCompletionRatePct}` },
      { label: "Zamanında Tamamlama", value: `%${report.kpis.onTimeRatePct}`, hint: `Eşik: %${report.config.minOnTimeRatePct}` },
      { label: "Geciken Açık Görev", value: String(report.kpis.overdueTasks), hint: `Üst Sınır: ${report.config.maxOverdueTasksCount}` },
      { label: "Ort. Tamamlanma", value: `${report.kpis.avgCompletionHours} saat`, hint: `${report.kpis.completedTasks}/${report.kpis.totalTasks} görev` },
      { label: "Otomatik Görev Oranı", value: `%${report.kpis.automatedTasksRatePct}`, hint: `${report.kpis.automatedTasksCount} görev` },
      { label: "Gerçek / Tahmini Süre", value: `${report.kpis.totalLoggedHours}s / ${report.kpis.totalEstimatedHours}s`, hint: "Kayıtlı saat" },
    ],
    columns: [
      { key: "fullName", label: "Personel", format: "text" },
      { key: "department", label: "Departman", format: "text" },
      { key: "openTaskCount", label: "Açık Görev", format: "number" },
      { key: "overdueTaskCount", label: "Geciken", format: "number" },
      { key: "completedTaskCount", label: "Tamamlanan", format: "number" },
      { key: "estimatedOpenHours", label: "Açık Tahmini (saat)", format: "number" },
      { key: "loggedHoursInPeriod", label: "Kaydedilen (saat)", format: "number" },
      { key: "weeklyCapacityHours", label: "Haftalık Kapasite (saat)", format: "number" },
      { key: "utilizationPct", label: "Doluluk (%)", format: "percent" },
      { key: "loadStatusLabel", label: "Yük Durumu", format: "text" },
    ],
    rows: report.workloadByUser.map((u) => ({
      fullName: u.fullName,
      department: u.department,
      openTaskCount: u.openTaskCount,
      overdueTaskCount: u.overdueTaskCount,
      completedTaskCount: u.completedTaskCount,
      estimatedOpenHours: u.estimatedOpenHours,
      loggedHoursInPeriod: u.loggedHoursInPeriod,
      weeklyCapacityHours: u.weeklyCapacityHours,
      utilizationPct: u.utilizationPct,
      loadStatusLabel:
        u.loadStatus === "overloaded" ? "Aşırı Yüklü" : u.loadStatus === "idle" ? "Düşük Yük" : "Dengeli",
    })),
    chartTitle: "Personel İş Yükü Doluluk Oranı (%)",
    chartData: report.workloadByUser.map((u) => ({
      name: u.fullName,
      primaryValue: u.utilizationPct,
      primaryLabel: "Doluluk (%)",
    })),
  }

  const dateTag = new Date().toISOString().slice(0, 10)
  if (format === "pdf") {
    return {
      buffer: exportLogisticsReportToPdfBuffer(payload),
      contentType: "application/pdf",
      filename: `SunumERP_GorevPerformans_${dateTag}.pdf`,
    }
  }
  return {
    buffer: exportLogisticsReportToExcelBuffer(payload),
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename: `SunumERP_GorevPerformans_${dateTag}.xlsx`,
  }
}
