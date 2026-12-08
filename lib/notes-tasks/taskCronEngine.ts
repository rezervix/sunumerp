/**
 * Görevler — Zamanlanmış İş Motoru (Hatırlatıcı, Acil Günlük Hatırlatma, Gecikme ve Tekrarlayan Görevler)
 *
 * Mevcut `lib/services/cronService.ts` içerisinden periyodik çağrılır.
 * Tüm işlemler idempotenttir — asla çift bildirim veya çift tekrarlayan görev üretmez.
 */

import crypto from "crypto"
import { prisma } from "@/lib/db"
import { dispatchFilteredNotesTasksNotifications } from "./preferencesService"
import { publishActivityEvent, scanAndEmitOverdueTodos } from "./eventPublisher"
import { computeNextOccurrenceDates, parseRecurrenceRule } from "./recurrenceHelper"
import type { LinkableRecordType } from "./types"

async function getClosedStatusKeys(): Promise<Set<string>> {
  const configs = await prisma.taskStatusConfig.findMany({ where: { isClosed: true } })
  return new Set<string>([
    "completed",
    "done",
    "tamamlandi",
    "cancelled",
    ...configs.map((c: any) => c.key),
  ])
}

/**
 * Tekrarlayan bir görev tamamlandığında veya zamanı geldiğinde sonraki oluşumu
 * idempotent olarak üretir. Zaten üretilmişse (`recurrenceSpawnedNextId` veya
 * aynı seriesId+nextIndex varsa) null döner.
 */
export async function spawnNextRecurringTodoIfNeeded(
  todo: any,
  actorUserId = "system"
): Promise<any | null> {
  if (!todo || !todo.recurrenceRule || todo.isDeleted || todo.recurrenceSpawnedNextId) {
    return null
  }
  const cfg = parseRecurrenceRule(todo.recurrenceRule)
  if (!cfg) return null

  const seriesId = todo.recurrenceSeriesId || `ser-${todo.id}`
  const currentIndex = Number(todo.recurrenceIndex ?? 0)
  const nextDates = computeNextOccurrenceDates({
    startDate: todo.startDate,
    dueDate: todo.dueDate,
    reminderAt: todo.reminderAt,
    recurrenceRule: todo.recurrenceRule,
    recurrenceEndDate: todo.recurrenceEndDate,
    recurrenceMaxCount: todo.recurrenceMaxCount,
    currentIndex,
  })
  if (!nextDates) return null

  // Çift üretim koruması: aynı seride nextIndex zaten varsa yeniden oluşturma
  const existingSibling = await prisma.todo.findFirst({
    where: {
      recurrenceSeriesId: seriesId,
      recurrenceIndex: nextDates.nextIndex,
      isDeleted: false,
    },
  })
  if (existingSibling) {
    await prisma.todo.update({
      where: { id: todo.id },
      data: { recurrenceSeriesId: seriesId, recurrenceSpawnedNextId: existingSibling.id },
    })
    return null
  }

  const defaultStatus = await prisma.taskStatusConfig.findFirst({ where: { isDefault: true } })
  const nextStatus = defaultStatus?.key || "pending"

  const nextTodo = await prisma.todo.create({
    data: {
      userId: todo.userId,
      branchId: todo.branchId ?? null,
      title: todo.title,
      description: todo.description ?? null,
      priority: todo.priority || "medium",
      status: nextStatus,
      statusConfigId: defaultStatus?.id ?? null,
      sortOrder: Number(todo.sortOrder ?? 0),
      startDate: nextDates.startDate,
      dueDate: nextDates.dueDate,
      reminderAt: nextDates.reminderAt,
      reminderSentAt: null,
      recurrenceRule: todo.recurrenceRule,
      recurrenceSeriesId: seriesId,
      recurrenceEndDate: todo.recurrenceEndDate ? new Date(todo.recurrenceEndDate) : null,
      recurrenceMaxCount: todo.recurrenceMaxCount ?? cfg.maxCount ?? null,
      recurrenceIndex: nextDates.nextIndex,
      recurrenceSpawnedNextId: null,
      dailyUrgentReminder: Boolean(todo.dailyUrgentReminder),
      lastUrgentRemindedAt: null,
      estimatedMinutes: todo.estimatedMinutes ?? null,
      assigneeId: todo.assigneeId ?? null,
      recordType: todo.recordType ?? null,
      recordId: todo.recordId ?? null,
      parentId: todo.parentId ?? null,
      sourceNoteId: todo.sourceNoteId ?? null,
      isWaiting: false,
      waitingReason: null,
      waitingSince: null,
      visibility: todo.visibility || "workspace",
      department: todo.department ?? null,
      attachments: todo.attachments ?? "[]",
      completedAt: null,
      isArchived: false,
      isDeleted: false,
    },
  })

  // Kaynak göreve üretilen sonraki ID'yi işaretle (idempotency kilidi)
  await prisma.todo.update({
    where: { id: todo.id },
    data: {
      recurrenceSeriesId: seriesId,
      recurrenceSpawnedNextId: nextTodo.id,
    },
  })

  // Etiketleri ve kontrol listelerini (işaretsiz) yeni oluşuma kopyala
  try {
    const [links, checklists] = await Promise.all([
      prisma.tagLink.findMany({ where: { entityType: "todo", entityId: todo.id } }),
      prisma.taskChecklist.findMany({ where: { todoId: todo.id }, orderBy: { sortOrder: "asc" } }),
    ])
    for (const l of links) {
      await prisma.tagLink.create({
        data: { tagId: l.tagId, entityType: "todo", entityId: nextTodo.id, createdById: actorUserId },
      })
    }
    for (const cl of checklists) {
      const newCl = await prisma.taskChecklist.create({
        data: {
          todoId: nextTodo.id,
          title: cl.title,
          sortOrder: Number(cl.sortOrder ?? 0),
          createdById: actorUserId,
        },
      })
      const items = await prisma.checklistItem.findMany({
        where: { checklistId: cl.id },
        orderBy: { sortOrder: "asc" },
      })
      for (const it of items) {
        await prisma.checklistItem.create({
          data: {
            checklistId: newCl.id,
            title: it.title,
            isCompleted: false,
            assigneeId: it.assigneeId ?? null,
            sortOrder: Number(it.sortOrder ?? 0),
          },
        })
      }
    }
  } catch {
    // Yardımcı kopyalama hatası ana üretimi bozmaz
  }

  const notifyIds = Array.from(new Set([nextTodo.assigneeId, nextTodo.userId].filter(Boolean) as string[]))
  await publishActivityEvent({
    eventType: "TaskRecurrenceSpawned",
    entityType: "todo",
    entityId: nextTodo.id,
    recordType: (nextTodo.recordType as LinkableRecordType) ?? null,
    recordId: nextTodo.recordId ?? null,
    actorUserId,
    branchId: nextTodo.branchId ?? null,
    title: `Tekrarlayan yeni görev oluşturuldu: ${nextTodo.title}`,
    summary: `Serinin #${nextDates.nextIndex + 1} numaralı oluşumu otomatik oluşturuldu.`,
    metadata: { seriesId, previousTaskId: todo.id, recurrenceIndex: nextDates.nextIndex },
    visibility: nextTodo.visibility || "workspace",
    notifyUserIds: notifyIds,
    followerNotificationChannel: "none",
    link: `/dashboard/todos?id=${nextTodo.id}`,
    notificationType: "task",
    moduleType: "todos",
  })

  return nextTodo
}

/**
 * Zamanlanmış görev kontrolleri:
 * 1. Saatli hatırlatıcı bildirimleri
 * 2. Acil öncelikli görevler için günlük hatırlatma
 * 3. Geciken görevler (`TaskOverdue`)
 * 4. Zamanı gelen tekrarlayan görevlerin otomatik üretimi
 */
export async function runTaskScheduledChecks(): Promise<{
  remindersSent: number
  urgentDailySent: number
  overdueEmitted: number
  recurringSpawned: number
}> {
  let remindersSent = 0
  let urgentDailySent = 0
  let recurringSpawned = 0
  const now = new Date()
  const nowMs = now.getTime()

  try {
    const [todos, closedKeys] = await Promise.all([
      prisma.todo.findMany({ where: { isDeleted: false } }),
      getClosedStatusKeys(),
    ])

    for (const todo of todos) {
      if (todo.isArchived) continue
      const isClosed = closedKeys.has(todo.status)

      // 1. Saatli hatırlatıcı bildirimi (idempotent: reminderSentAt)
      if (!isClosed && todo.reminderAt && !todo.reminderSentAt) {
        const remMs = new Date(todo.reminderAt).getTime()
        if (!Number.isNaN(remMs) && remMs <= nowMs) {
          const recipients = Array.from(
            new Set([todo.assigneeId, todo.userId].filter(Boolean) as string[])
          )
          await prisma.todo.update({
            where: { id: todo.id },
            data: { reminderSentAt: now },
          })
          if (recipients.length > 0) {
            await dispatchFilteredNotesTasksNotifications(
              recipients.map((userId) => ({
                userId,
                title: "Görev Hatırlatıcısı",
                message: `"${todo.title}" görevi için planlanan hatırlatma zamanı geldi.`,
                type: "reminder",
                moduleType: "todos",
                link: `/dashboard/todos?id=${todo.id}`,
              })),
              "reminder"
            )
          }
          await publishActivityEvent({
            eventType: "TaskReminderSent",
            entityType: "todo",
            entityId: todo.id,
            recordType: (todo.recordType as LinkableRecordType) ?? null,
            recordId: todo.recordId ?? null,
            actorUserId: "system",
            actorName: "Sistem",
            title: `Hatırlatıcı gönderildi: ${todo.title}`,
            followerNotificationChannel: "none",
            moduleType: "todos",
          })
          remindersSent++
        }
      }

      // 2. Acil öncelikli görev için günlük hatırlatma
      if (!isClosed && todo.priority === "urgent" && todo.dailyUrgentReminder) {
        const lastMs = todo.lastUrgentRemindedAt ? new Date(todo.lastUrgentRemindedAt).getTime() : 0
        const dayMs = 24 * 60 * 60 * 1000
        if (!lastMs || nowMs - lastMs >= dayMs) {
          const recipients = Array.from(
            new Set([todo.assigneeId, todo.userId].filter(Boolean) as string[])
          )
          await prisma.todo.update({
            where: { id: todo.id },
            data: { lastUrgentRemindedAt: now },
          })
          if (recipients.length > 0) {
            await dispatchFilteredNotesTasksNotifications(
              recipients.map((userId) => ({
                userId,
                title: "Günlük Acil Görev Hatırlatması",
                message: `Acil öncelikli "${todo.title}" görevi hâlâ açık durumda.`,
                type: "warning",
                moduleType: "todos",
                link: `/dashboard/todos?id=${todo.id}`,
              })),
              "reminder"
            )
          }
          urgentDailySent++
        }
      }

      // 3. Zamanı gelen tekrarlayan görevlerin otomatik üretimi
      if (todo.recurrenceRule && !todo.recurrenceSpawnedNextId && todo.dueDate) {
        const dueMs = new Date(todo.dueDate).getTime()
        if (!Number.isNaN(dueMs) && dueMs <= nowMs) {
          const spawned = await spawnNextRecurringTodoIfNeeded(todo, "system")
          if (spawned) recurringSpawned++
        }
      }
    }
  } catch (err) {
    console.error("[TaskCronEngine] Zamanlanmış görev tarama hatası:", err)
  }

  const overdueRes = await scanAndEmitOverdueTodos()

  // Faz 4: Zamanlanmış otomasyon kural taramaları + KPI eşik kontrolü (hata yalıtımlı)
  try {
    const { runScheduledAutomationScans } = await import("./automationEngine")
    await runScheduledAutomationScans(now)
  } catch (err) {
    console.warn("[TaskCronEngine] Otomasyon tarama hatası:", err)
  }
  try {
    const { evaluateKpiThresholdsAndAlert } = await import("./analyticsReportService")
    await evaluateKpiThresholdsAndAlert()
  } catch (err) {
    console.warn("[TaskCronEngine] KPI eşik bildirim hatası:", err)
  }

  return {
    remindersSent,
    urgentDailySent,
    overdueEmitted: overdueRes.emitted,
    recurringSpawned,
  }
}

export function generateRecurrenceSeriesId(): string {
  return `ser-${crypto.randomUUID().slice(0, 12)}`
}
