/**
 * Notlar ve Yapılacaklar — Sunucu İçi Olay Yayıncısı (Event Publisher)
 *
 * Görevleri:
 * 1. Olayları `ActivityEvent` tablosuna yazar.
 * 2. Takipçileri (`Follow`) ve açık alıcıları çözüp mevcut bildirim servisine
 *    (`lib/services/notificationService.ts` -> `createNotificationMany`) iletir.
 * 3. @mention eşleşmelerini `Mention` tablosuna yazar ve bahsedilenlere bildirim gönderir.
 * 4. Görev tamamlandığında bağımlılıkları kontrol edip `DependencyUnblocked` olayı yayınlar.
 *
 * GÜVENCE: Yayın veya bildirim hatası asıl iş akışını ASLA bozmaz (tüm yayın yolları
 * try/catch ile yalıtılmıştır).
 */

import { prisma } from "@/lib/db"
import { dispatchFilteredNotesTasksNotifications } from "./preferencesService"
import type { NotesTasksNotificationCategory } from "./shortcutConfig"
import { extractMentionUsernames, maskSensitiveInlineText, slugifyTr } from "./constants"
import type {
  ActivityEntityType,
  ActivityEventType,
  LinkableRecordType,
  MentionSourceType,
} from "./types"

export interface PublishEventInput {
  eventType: ActivityEventType
  entityType: ActivityEntityType
  entityId: string
  recordType?: LinkableRecordType | null
  recordId?: string | null
  actorUserId: string
  actorName?: string | null
  branchId?: string | null
  title: string
  summary?: string | null
  metadata?: Record<string, unknown> | null
  visibility?: string
  isConfidential?: boolean
  /** Açıkça bildirim alacak kullanıcı ID'leri (ör. atanan kişi, paylaşılan kişi) */
  notifyUserIds?: string[]
  /** Takipçilere bildirim gitmeli mi ve hangi tercih alanı kontrol edilsin */
  followerNotificationChannel?: "update" | "comment" | "status" | "none"
  /** Bildirim tıklama hedefi */
  link?: string
  /** Bildirim tipi (info, success, warning, task, reminder) */
  notificationType?: string
  /** Bildirim modül etiketi */
  moduleType?: "notes" | "todos"
  /** Gizli/özel kayıtlarda yalnızca bu kullanıcı ID'lerine bildirim izni verilir */
  allowedRecipientIds?: string[]
}

async function resolveActorName(actorUserId: string, providedName?: string | null): Promise<string> {
  if (providedName && providedName.trim()) return providedName.trim()
  if (actorUserId === "system") return "Sistem"
  try {
    const user = await prisma.user.findUnique({ where: { id: actorUserId } })
    return user?.fullName || user?.username || "Kullanıcı"
  } catch {
    return "Kullanıcı"
  }
}

/**
 * Bir domain olayını ActivityEvent'e yazar ve uygun alıcılara bildirim gönderir.
 * Hata durumunda yalnızca uyarı loglar; çağıran işlemi asla kırmaz.
 */
export async function publishActivityEvent(input: PublishEventInput): Promise<void> {
  try {
    const actorName = await resolveActorName(input.actorUserId, input.actorName)
    const safeSummary = input.summary ? maskSensitiveInlineText(input.summary).slice(0, 500) : null
    const safeTitle = maskSensitiveInlineText(input.title).slice(0, 240)

    await prisma.activityEvent.create({
      data: {
        eventType: input.eventType,
        entityType: input.entityType,
        entityId: input.entityId,
        recordType: input.recordType ?? null,
        recordId: input.recordId ?? null,
        actorUserId: input.actorUserId,
        actorName,
        branchId: input.branchId ?? null,
        title: safeTitle,
        summary: safeSummary,
        metadataJson: input.metadata ? JSON.stringify(input.metadata) : null,
        visibility: input.visibility ?? "workspace",
        isConfidential: Boolean(input.isConfidential),
      },
    })

    // Bildirim alıcılarını topla
    const recipientSet = new Set<string>()
    for (const uid of input.notifyUserIds ?? []) {
      if (uid && uid !== input.actorUserId) {
        recipientSet.add(uid)
      }
    }

    const channel = input.followerNotificationChannel ?? "update"
    if (channel !== "none" && !input.isConfidential && input.visibility !== "private") {
      try {
        const entityFollows = await prisma.follow.findMany({
          where: {
            entityType: input.entityType,
            entityId: input.entityId,
          },
        })
        const recordFollows =
          input.recordType && input.recordId
            ? await prisma.follow.findMany({
                where: {
                  entityType: "record",
                  entityId: `${input.recordType}:${input.recordId}`,
                },
              })
            : []

        for (const f of [...entityFollows, ...recordFollows]) {
          if (!f.userId || f.userId === input.actorUserId) continue
          const wantsChannel =
            (channel === "update" && f.notifyOnUpdate !== false) ||
            (channel === "comment" && f.notifyOnComment !== false) ||
            (channel === "status" && f.notifyOnStatus !== false)
          if (wantsChannel) {
            recipientSet.add(f.userId)
          }
        }
      } catch (followErr) {
        console.warn("[EventPublisher] Takipçi listesi okunamadı:", followErr)
      }
    }

    // Gizli veya özel kayıtlarda yalnızca açık izinli alıcılara bildirim gitmesini garantile
    if ((input.isConfidential || input.visibility === "private") && input.allowedRecipientIds) {
      const allowedSet = new Set(input.allowedRecipientIds)
      for (const uid of Array.from(recipientSet)) {
        if (!allowedSet.has(uid)) {
          recipientSet.delete(uid)
        }
      }
    }

    if (recipientSet.size === 0) return

    const link =
      input.link ??
      (input.entityType === "note"
        ? `/dashboard/notes?id=${input.entityId}`
        : `/dashboard/todos?id=${input.entityId}`)

    const moduleType = input.moduleType ?? (input.entityType === "note" ? "notes" : "todos")
    const message = safeSummary
      ? `${actorName}: ${safeSummary}`
      : `${actorName} — ${safeTitle}`

    const evTypeStr = String(input.eventType)
    const category: NotesTasksNotificationCategory =
      evTypeStr.includes("Mention")
        ? "mention"
        : input.eventType === "TaskOverdue"
          ? "overdue"
          : input.eventType === "DependencyUnblocked"
            ? "dependency_unblocked"
            : input.eventType === "TaskReminderSent"
              ? "reminder"
              : input.metadata && "automationRuleId" in input.metadata
                ? "automation_task"
                : "assignment"

    await dispatchFilteredNotesTasksNotifications(
      Array.from(recipientSet).map((userId) => ({
        userId,
        title: safeTitle,
        message,
        type: input.notificationType ?? (moduleType === "todos" ? "task" : "info"),
        moduleType,
        link,
      })),
      category
    )

    // Takvim Parça 2 — Kaynaktan Takvime olay kancası (try/catch yalıtımlı, ana işlemi asla bozmaz)
    try {
      const modMap: Record<string, string> = {
        todo: "todo",
        order: "order",
        finance: "finance",
        purchase_order: "purchase_order",
        shipment: "shipment",
        vehicle: "vehicle_maintenance",
        rma: "rma",
        rent_reservation: "rent_reservation",
        hotel_reservation: "hotel_reservation",
        tour_booking: "tour_booking",
      }
      const syncMod =
        input.entityType === "todo"
          ? "todo"
          : input.recordType
            ? modMap[input.recordType]
            : undefined
      if (syncMod) {
        const { hookNotifyModuleDateChanged } = await import("@/lib/calendar/server/autoSyncService")
        void hookNotifyModuleDateChanged(syncMod as any, input.branchId || "local-debug-branch")
      }
    } catch {
      // Kanca hatası ana işlemi etkilemez
    }
  } catch (error) {
    console.error("[EventPublisher] Olay yayınlanırken hata oluştu (ana işlem korundu):", error)
  }
}

/**
 * İçerik içindeki @kullanici_adi etiketlerini çıkarır, `Mention` kayıtlarını oluşturur
 * ve yeni bahsedilen kullanıcılara bildirim gönderir. Hata ana işlemi bozmaz.
 */
export async function syncMentionsAndNotify(params: {
  sourceType: MentionSourceType
  sourceId: string
  content: string
  authorUserId: string
  authorName?: string | null
  entityTitle: string
  recordType?: LinkableRecordType | null
  recordId?: string | null
  branchId?: string | null
  isConfidential?: boolean
  allowedUserIds?: string[]
  link?: string
}): Promise<string[]> {
  try {
    const usernames = extractMentionUsernames(params.content)
    if (usernames.length === 0) return []

    const allUsers = await prisma.user.findMany({ where: { isActive: true } })
    const matchedMap = new Map<string, any>()

    for (const u of allUsers) {
      if (u.id === params.authorUserId) continue
      const uName = typeof u.username === "string" ? u.username.toLowerCase() : ""
      if (uName && usernames.includes(uName)) {
        matchedMap.set(u.id, u)
        continue
      }
      // @ekip / @departman etiketi çözümleme (ör. @ekip-operasyon veya @operasyon)
      if (typeof u.department === "string" && u.department.trim()) {
        const deptSlug = slugifyTr(u.department)
        const deptTeamSlug = `ekip-${deptSlug}`
        if (
          deptSlug &&
          (usernames.includes(deptSlug) ||
            usernames.includes(deptTeamSlug) ||
            usernames.includes("ekip"))
        ) {
          matchedMap.set(u.id, u)
        }
      }
    }

    const matchedUsers = Array.from(matchedMap.values())
    if (matchedUsers.length === 0) return []

    const allowedSet = params.allowedUserIds ? new Set(params.allowedUserIds) : null
    const existingMentions = await prisma.mention.findMany({
      where: {
        sourceType: params.sourceType,
        sourceId: params.sourceId,
      },
    })
    const existingUserIds = new Set(existingMentions.map((m: any) => m.mentionedUserId))

    const plainExcerpt = maskSensitiveInlineText(
      params.content.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    ).slice(0, 200)

    const newlyMentionedIds: string[] = []
    for (const target of matchedUsers) {
      if (params.isConfidential && allowedSet && !allowedSet.has(target.id)) {
        continue
      }
      if (existingUserIds.has(target.id)) continue

      await prisma.mention.create({
        data: {
          sourceType: params.sourceType,
          sourceId: params.sourceId,
          mentionedUserId: target.id,
          authorUserId: params.authorUserId,
          excerpt: plainExcerpt || null,
          isRead: false,
        },
      })
      newlyMentionedIds.push(target.id)

      // Etiketlenen kullanıcıyı ilgili not/göreve otomatik takipçi ekle (idempotent)
      if (params.sourceType === "note" || params.sourceType === "todo") {
        try {
          const existingFollow = await prisma.follow.findFirst({
            where: {
              entityType: params.sourceType,
              entityId: params.sourceId,
              userId: target.id,
            },
          })
          if (!existingFollow) {
            await prisma.follow.create({
              data: {
                entityType: params.sourceType,
                entityId: params.sourceId,
                userId: target.id,
                notifyOnUpdate: true,
                notifyOnComment: true,
                notifyOnStatus: true,
              },
            })
          }
        } catch {
          // Otomatik takipçi hatası mention akışını kesmez
        }
      }
    }

    if (newlyMentionedIds.length > 0) {
      const isNote = params.sourceType === "note"
      await publishActivityEvent({
        eventType: isNote ? "NoteMentioned" : "TaskMentioned",
        entityType: isNote ? "note" : "todo",
        entityId: params.sourceId,
        recordType: params.recordType ?? null,
        recordId: params.recordId ?? null,
        actorUserId: params.authorUserId,
        actorName: params.authorName,
        branchId: params.branchId ?? null,
        title: isNote
          ? `Bir notta sizden bahsedildi: ${params.entityTitle}`
          : `Bir görevde sizden bahsedildi: ${params.entityTitle}`,
        summary: plainExcerpt || params.entityTitle,
        metadata: { mentionedUserIds: newlyMentionedIds, sourceType: params.sourceType },
        visibility: params.isConfidential ? "private" : "workspace",
        isConfidential: Boolean(params.isConfidential),
        notifyUserIds: newlyMentionedIds,
        allowedRecipientIds: newlyMentionedIds,
        followerNotificationChannel: "none",
        link: params.link,
        notificationType: "info",
        moduleType: isNote ? "notes" : "todos",
      })
    }

    return newlyMentionedIds
  } catch (error) {
    console.error("[EventPublisher] Mention senkronizasyonu hatası (ana işlem korundu):", error)
    return []
  }
}

/**
 * Bir görev tamamlandığında (kapalı duruma geçtiğinde), bu göreve bağımlı
 * sonraki görevlerin engelinin kalkıp kalkmadığını kontrol eder ve
 * `DependencyUnblocked` olayı yayınlar.
 */
export async function checkAndEmitDependencyUnblocked(
  completedTaskId: string,
  actorUserId: string,
  actorName?: string | null
): Promise<void> {
  try {
    const outgoingDeps = await prisma.taskDependency.findMany({
      where: { predecessorTaskId: completedTaskId },
    })
    if (outgoingDeps.length === 0) return

    const closedStatusConfigs = await prisma.taskStatusConfig.findMany({
      where: { isClosed: true },
    })
    const closedStatusKeys = new Set<string>([
      "completed",
      "done",
      "tamamlandi",
      ...closedStatusConfigs.map((s: any) => s.key),
    ])

    for (const dep of outgoingDeps) {
      const successor = await prisma.todo.findUnique({ where: { id: dep.successorTaskId } })
      if (!successor || successor.isDeleted || closedStatusKeys.has(successor.status)) {
        continue
      }

      // Bu sonraki görevin başka açık öncül bağımlılığı kalmış mı?
      const allPredDeps = await prisma.taskDependency.findMany({
        where: { successorTaskId: successor.id },
      })
      let stillBlocked = false
      for (const predDep of allPredDeps) {
        if (predDep.predecessorTaskId === completedTaskId) continue
        if (predDep.dependencyType !== "finish_to_start" && predDep.dependencyType !== "finish_to_finish") {
          continue
        }
        const predTask = await prisma.todo.findUnique({ where: { id: predDep.predecessorTaskId } })
        if (predTask && !predTask.isDeleted && !closedStatusKeys.has(predTask.status)) {
          stillBlocked = true
          break
        }
      }

      if (!stillBlocked) {
        // Bekleme durumundaki bağımlı görevi otomatik aktifleştir
        const updatePayload: Record<string, any> = {
          isWaiting: false,
          waitingReason: null,
          waitingSince: null,
        }
        if (successor.status === "waiting") {
          updatePayload.status = "pending"
        }
        await prisma.todo.update({
          where: { id: successor.id },
          data: updatePayload,
        })

        const recipients = [successor.assigneeId, successor.userId].filter(Boolean) as string[]
        await publishActivityEvent({
          eventType: "DependencyUnblocked",
          entityType: "todo",
          entityId: successor.id,
          recordType: (successor.recordType as LinkableRecordType) ?? null,
          recordId: successor.recordId ?? null,
          actorUserId,
          actorName,
          branchId: successor.branchId ?? null,
          title: `Görev engeli kalktı ve aktifleştirildi: ${successor.title}`,
          summary: `Öncül görev tamamlandığı için "${successor.title}" görevi otomatik olarak aktif hâle geldi.`,
          metadata: {
            unblockedByTaskId: completedTaskId,
            dependencyType: dep.dependencyType,
            autoActivated: true,
          },
          visibility: successor.visibility ?? "workspace",
          notifyUserIds: recipients,
          followerNotificationChannel: "status",
          link: `/dashboard/todos?id=${successor.id}`,
          notificationType: "success",
          moduleType: "todos",
        })
      }
    }
  } catch (error) {
    console.error("[EventPublisher] DependencyUnblocked kontrol hatası (ana işlem korundu):", error)
  }
}

/**
 * Vadesi geçmiş açık görevleri tarar ve henüz bildirim üretilmemiş olanlar için
 * `TaskOverdue` olayı yayınlar (idempotent: Notification.taskId + moduleType="todos" dedup).
 */
export async function scanAndEmitOverdueTodos(): Promise<{ emitted: number }> {
  let emitted = 0
  try {
    const now = new Date()
    const [todos, closedConfigs] = await Promise.all([
      prisma.todo.findMany({ where: { isDeleted: false } }),
      prisma.taskStatusConfig.findMany({ where: { isClosed: true } }),
    ])
    const closedKeys = new Set<string>([
      "completed",
      "done",
      "tamamlandi",
      "cancelled",
      ...closedConfigs.map((c: any) => c.key),
    ])

    for (const todo of todos) {
      if (todo.isArchived || closedKeys.has(todo.status) || !todo.dueDate) continue
      const dueMs = new Date(todo.dueDate).getTime()
      if (Number.isNaN(dueMs) || dueMs >= now.getTime()) continue

      const alreadyEmitted = await prisma.activityEvent.findFirst({
        where: {
          eventType: "TaskOverdue",
          entityType: "todo",
          entityId: todo.id,
        },
      })
      if (alreadyEmitted) continue

      const recipients = Array.from(new Set([todo.assigneeId, todo.userId].filter(Boolean) as string[]))
      await publishActivityEvent({
        eventType: "TaskOverdue",
        entityType: "todo",
        entityId: todo.id,
        recordType: (todo.recordType as LinkableRecordType) ?? null,
        recordId: todo.recordId ?? null,
        actorUserId: "system",
        actorName: "Sistem",
        branchId: todo.branchId ?? null,
        title: "Görev Süresi Geçti",
        summary: `"${todo.title}" görevinin bitiş tarihi geçti.`,
        metadata: { dueDate: todo.dueDate },
        visibility: todo.visibility || "workspace",
        notifyUserIds: recipients,
        followerNotificationChannel: "status",
        link: `/dashboard/todos?id=${todo.id}`,
        notificationType: "warning",
        moduleType: "todos",
      })

      // Faz 4 otomasyon kancası: geciken görev olayı
      try {
        const { emitDomainAutomationEvent } = await import("./automationEngine")
        const daysOverdue = Math.max(1, Math.floor((now.getTime() - dueMs) / 86_400_000))
        await emitDomainAutomationEvent({
          triggerType: "task_overdue",
          eventKey: `todo:${todo.id}:overdue:${now.toISOString().slice(0, 7)}`,
          entityType: "todo",
          entityId: todo.id,
          recordType: (todo.recordType as LinkableRecordType) ?? null,
          recordId: todo.recordId ?? null,
          recordOwnerUserId: todo.assigneeId ?? todo.userId,
          branchId: todo.branchId ?? null,
          actorUserId: "system",
          originAutomationRuleId: (todo as any).automationRuleId ?? null,
          silentOnConditionMiss: true,
          payload: {
            taskTitle: todo.title,
            priority: todo.priority,
            daysOverdue,
            assigneeName: todo.assigneeId || "",
            recordCode: todo.recordId || todo.id,
            recordTitle: todo.title,
          },
        })
      } catch (hookErr) {
        console.warn("[EventPublisher] task_overdue otomasyon kancası hatası:", hookErr)
      }

      emitted++
    }
  } catch (error) {
    console.error("[EventPublisher] TaskOverdue tarama hatası (ana işlem korundu):", error)
  }
  return { emitted }
}
