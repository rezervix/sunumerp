/**
 * Görevler — Kural Tabanlı Otomasyon Motoru (Workflow Engine)
 *
 * - Tetikleyiciler: kayıt olayları, zaman olayları (cron), görev olayları (tamamlandı/gecikti)
 * - Koşul değerlendirici: equals, not_equals, contains, gt, gte, lt, lte, exists
 * - Aksiyonlar: create_task, add_note, send_notification, change_status, add_tag
 * - İdempotency kilidi: aynı (ruleId + triggerType + eventKey) için asla çift görev üretilmez
 * - Sonsuz döngü koruması: otomasyonun ürettiği görev aynı kuralı (veya depth >= 2 zinciri) tekrar tetikleyemez
 * - Kanca yalıtımı: `emitDomainAutomationEvent` tüm hataları try/catch + log ile izole eder
 */

import crypto from "crypto"
import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { dispatchFilteredNotesTasksNotifications } from "./preferencesService"
import { getTriggerCatalogItem, renderAutomationTemplate } from "./automationCatalog"
import { maskSensitiveInlineText, safeJsonParse, toIsoString, toIsoStringOrNull } from "./constants"
import { NotesTasksDomainError } from "./errors"
import { publishActivityEvent } from "./eventPublisher"
import type { UserAccessContext } from "./accessControl"
import type {
  AutomationAction,
  AutomationCondition,
  AutomationDryRunResultDTO,
  AutomationTriggerConfig,
  AutomationTriggerType,
  LinkableRecordType,
  TaskAutomationRuleDTO,
  TaskAutomationRunLogDTO,
  TaskPriority,
} from "./types"

export interface DomainAutomationEventInput {
  triggerType: AutomationTriggerType
  /** İdempotency için olayı tekilleştiren anahtar (ör. rma-123:ONAYLANDI veya fin-01:2026-12) */
  eventKey: string
  entityType?: "note" | "todo" | "record" | "system"
  entityId?: string | null
  recordType?: LinkableRecordType | null
  recordId?: string | null
  recordOwnerUserId?: string | null
  branchId?: string | null
  actorUserId?: string | null
  /** Sonsuz döngü koruması: olayı tetikleyen kaynak görev bir otomasyondan doğduysa kural ID'si */
  originAutomationRuleId?: string | null
  automationDepth?: number
  payload: Record<string, unknown>
  /** Cron taramalarında koşula uymayan kayıtlar için log şişmesini önler */
  silentOnConditionMiss?: boolean
}

function readDotValue(obj: Record<string, unknown>, path: string): unknown {
  if (!path) return undefined
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key]
    }
    return undefined
  }, obj)
}

export function evaluateAutomationCondition(
  cond: AutomationCondition,
  payload: Record<string, unknown>
): { passed: boolean; actual: unknown } {
  const actual = readDotValue(payload, cond.field)
  const expected = cond.value

  switch (cond.operator) {
    case "exists":
      return { passed: actual !== undefined && actual !== null && actual !== "", actual }
    case "equals": {
      if (typeof actual === "boolean") {
        const expBool = String(expected).toLowerCase() === "true" || expected === true
        return { passed: actual === expBool, actual }
      }
      return {
        passed: String(actual ?? "").trim().toLowerCase() === String(expected ?? "").trim().toLowerCase(),
        actual,
      }
    }
    case "not_equals":
      return {
        passed: String(actual ?? "").trim().toLowerCase() !== String(expected ?? "").trim().toLowerCase(),
        actual,
      }
    case "contains":
      return {
        passed: String(actual ?? "")
          .toLowerCase()
          .includes(String(expected ?? "").toLowerCase()),
        actual,
      }
    case "gt":
      return { passed: Number(actual) > Number(expected), actual }
    case "gte":
      return { passed: Number(actual) >= Number(expected), actual }
    case "lt":
      return { passed: Number(actual) < Number(expected), actual }
    case "lte":
      return { passed: Number(actual) <= Number(expected), actual }
    default:
      return { passed: false, actual }
  }
}

async function resolveAssigneeForAction(
  action: AutomationAction,
  input: { recordOwnerUserId?: string | null; actorUserId?: string | null }
): Promise<{ userId: string | null; fullName: string | null }> {
  const mode = action.assigneeMode || "user"

  if (mode === "user" && action.assigneeUserId) {
    const u = await prisma.user.findUnique({ where: { id: action.assigneeUserId } }).catch(() => null)
    return u ? { userId: u.id, fullName: u.fullName || u.username } : { userId: action.assigneeUserId, fullName: null }
  }

  if (mode === "record_owner") {
    const candidateId = input.recordOwnerUserId || input.actorUserId || null
    if (candidateId && candidateId !== "system") {
      const u = await prisma.user.findUnique({ where: { id: candidateId } }).catch(() => null)
      if (u) return { userId: u.id, fullName: u.fullName || u.username }
    }
  }

  if (mode === "role" && action.assigneeRole) {
    const targetRole = action.assigneeRole.trim().toLowerCase()
    const [roles, users] = await Promise.all([
      prisma.role.findMany().catch(() => []),
      prisma.user.findMany({ where: { isActive: true } }).catch(() => []),
    ])
    const matchedRoleIds = new Set(
      roles
        .filter((r: any) => String(r.name || "").toLowerCase().includes(targetRole))
        .map((r: any) => r.id)
    )
    const matchedUser = users.find(
      (u: any) =>
        (u.roleId && matchedRoleIds.has(u.roleId)) ||
        String(u.department || "").toLowerCase().includes(targetRole) ||
        String(u.position || "").toLowerCase().includes(targetRole)
    )
    if (matchedUser) {
      return { userId: matchedUser.id, fullName: matchedUser.fullName || matchedUser.username }
    }
  }

  // Fallback: ilk aktif yönetici
  const fallback = await prisma.user
    .findFirst({ where: { isActive: true } })
    .catch(() => null)
  return fallback ? { userId: fallback.id, fullName: fallback.fullName || fallback.username } : { userId: null, fullName: null }
}

function mapRuleToDTO(row: any): TaskAutomationRuleDTO {
  return {
    id: row.id,
    branchId: row.branchId ?? null,
    code: row.code ?? null,
    name: row.name,
    description: row.description ?? null,
    isActive: Boolean(row.isActive),
    isTemplate: Boolean(row.isTemplate),
    triggerType: row.triggerType as AutomationTriggerType,
    triggerConfig: safeJsonParse<AutomationTriggerConfig>(row.triggerConfigJson, {}),
    conditions: safeJsonParse<AutomationCondition[]>(row.conditionsJson, []),
    actions: safeJsonParse<AutomationAction[]>(row.actionsJson, []),
    runCount: Number(row.runCount ?? 0),
    lastRunAt: toIsoStringOrNull(row.lastRunAt),
    createdById: row.createdById ?? null,
    createdAt: toIsoString(row.createdAt),
    updatedAt: toIsoString(row.updatedAt),
  }
}

function mapLogToDTO(row: any): TaskAutomationRunLogDTO {
  return {
    id: row.id,
    ruleId: row.ruleId,
    ruleName: row.ruleName ?? null,
    triggerType: row.triggerType,
    idempotencyKey: row.idempotencyKey,
    eventEntityType: row.eventEntityType ?? null,
    eventEntityId: row.eventEntityId ?? null,
    recordType: row.recordType ?? null,
    recordId: row.recordId ?? null,
    status: row.status,
    isDryRun: Boolean(row.isDryRun),
    createdTodoId: row.createdTodoId ?? null,
    createdNoteId: row.createdNoteId ?? null,
    resultSummary: row.resultSummary ?? null,
    errorMessage: row.errorMessage ?? null,
    actorUserId: row.actorUserId ?? null,
    executedAt: toIsoString(row.executedAt),
  }
}

/**
 * Mevcut modüllerin tek satırla çağıracağı yalıtılmış domain olay kancası.
 * Hata durumunda asla dışa exception fırlatmaz — asıl ERP işlemini korur.
 */
export async function emitDomainAutomationEvent(
  input: DomainAutomationEventInput
): Promise<{ triggered: number; createdTodoIds: string[] }> {
  const createdTodoIds: string[] = []
  let triggered = 0

  try {
    const dbAny = prisma as any
    const rules: any[] = await dbAny.taskAutomationRule.findMany({
      where: {
        triggerType: input.triggerType,
        isActive: true,
        isTemplate: false,
      },
    })

    if (!rules || rules.length === 0) {
      return { triggered: 0, createdTodoIds: [] }
    }

    const defaultStatus = await prisma.taskStatusConfig.findFirst({ where: { isDefault: true } }).catch(() => null)
    const fallbackStatusKey = defaultStatus?.key || "pending"
    const depth = Number(input.automationDepth ?? 0)

    for (const rule of rules) {
      const idempotencyKey = `${rule.id}:${input.triggerType}:${input.eventKey}`

      // 1. İdempotency kilidi kontrolü
      const existingLog = await dbAny.taskAutomationRunLog.findFirst({
        where: { idempotencyKey },
      })
      if (existingLog) {
        continue
      }

      // 2. Sonsuz döngü koruması
      if ((input.originAutomationRuleId && input.originAutomationRuleId === rule.id) || depth >= 2) {
        await dbAny.taskAutomationRunLog
          .create({
            data: {
              id: `arun-${crypto.randomBytes(5).toString("hex")}`,
              ruleId: rule.id,
              ruleName: rule.name,
              triggerType: input.triggerType,
              idempotencyKey,
              eventEntityType: input.entityType ?? null,
              eventEntityId: input.entityId ?? null,
              recordType: input.recordType ?? null,
              recordId: input.recordId ?? null,
              status: "skipped_loop",
              isDryRun: false,
              resultSummary: "Sonsuz döngü koruması nedeniyle atlandı (otomasyon kaynaklı görev aynı kuralı tetikleyemez).",
              actorUserId: input.actorUserId ?? "system",
              executedAt: new Date(),
            },
          })
          .catch(() => null)
        continue
      }

      // 3. Koşulları değerlendir
      const conditions = safeJsonParse<AutomationCondition[]>(rule.conditionsJson, [])
      const evalResults = conditions.map((c) => ({
        condition: c,
        ...evaluateAutomationCondition(c, input.payload),
      }))
      const allPassed = evalResults.every((r) => r.passed)

      if (!allPassed) {
        if (!input.silentOnConditionMiss) {
          await dbAny.taskAutomationRunLog
            .create({
              data: {
                id: `arun-${crypto.randomBytes(5).toString("hex")}`,
                ruleId: rule.id,
                ruleName: rule.name,
                triggerType: input.triggerType,
                idempotencyKey,
                eventEntityType: input.entityType ?? null,
                eventEntityId: input.entityId ?? null,
                recordType: input.recordType ?? null,
                recordId: input.recordId ?? null,
                status: "skipped_condition",
                isDryRun: false,
                resultSummary: "Kural koşulları karşılanmadığı için aksiyon çalıştırılmadı.",
                actorUserId: input.actorUserId ?? "system",
                executedAt: new Date(),
              },
            })
            .catch(() => null)
        }
        continue
      }

      // 4. Aksiyonları uygula
      const actions = safeJsonParse<AutomationAction[]>(rule.actionsJson, [])
      const runLogId = `arun-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`
      let createdTodoId: string | null = null
      let createdNoteId: string | null = null
      const summaryParts: string[] = []
      const actorId = input.actorUserId || "system"

      try {
        for (const action of actions) {
          if (action.type === "create_task") {
            const title = maskSensitiveInlineText(
              renderAutomationTemplate(action.titleTemplate || `${rule.name} — Takip Görevi`, input.payload)
            ).slice(0, 220)
            const description = maskSensitiveInlineText(
              renderAutomationTemplate(action.descriptionTemplate || "", input.payload)
            )
            const assignee = await resolveAssigneeForAction(action, {
              recordOwnerUserId: input.recordOwnerUserId,
              actorUserId: input.actorUserId,
            })
            const creatorId =
              (input.actorUserId && input.actorUserId !== "system" ? input.actorUserId : null) ||
              assignee.userId ||
              rule.createdById ||
              "user-admin"

            const now = new Date()
            const dueInDays = Math.max(0, Number(action.dueInDays ?? 2))
            const dueDate = new Date(now.getTime() + dueInDays * 86_400_000)

            const created = await prisma.todo.create({
              data: {
                userId: creatorId,
                branchId: input.branchId ?? rule.branchId ?? "local-debug-branch",
                title,
                description: description ? `<p>${description}</p>` : null,
                priority: (action.priority as TaskPriority) || "high",
                status: fallbackStatusKey,
                statusConfigId: defaultStatus?.id ?? null,
                startDate: now,
                dueDate,
                estimatedMinutes: action.estimatedMinutes ?? 60,
                actualMinutes: 0,
                assigneeId: assignee.userId,
                recordType: input.recordType ?? null,
                recordId: input.recordId ?? null,
                automationRuleId: rule.id,
                automationRunId: runLogId,
                visibility: "workspace",
                attachments: "[]",
                isArchived: false,
                isDeleted: false,
              },
            })
            createdTodoId = created.id
            createdTodoIds.push(created.id)
            summaryParts.push(`Görev oluşturuldu: "${title}"`)

            await publishActivityEvent({
              eventType: "TaskCreated",
              entityType: "todo",
              entityId: created.id,
              recordType: input.recordType ?? null,
              recordId: input.recordId ?? null,
              actorUserId: creatorId,
              branchId: input.branchId ?? rule.branchId ?? null,
              title: `Otomasyon görevi oluşturuldu: ${title}`,
              summary: `Kural: ${rule.name}`,
              metadata: { automationRuleId: rule.id, automationRunId: runLogId, automationDepth: depth + 1 },
              notifyUserIds: assignee.userId ? [assignee.userId] : [],
              followerNotificationChannel: "none",
              link: `/dashboard/todos?id=${created.id}`,
              notificationType: "task",
              moduleType: "todos",
            })
          } else if (action.type === "add_note") {
            const title = maskSensitiveInlineText(
              renderAutomationTemplate(action.titleTemplate || `${rule.name} — Otomatik Not`, input.payload)
            ).slice(0, 220)
            const content = maskSensitiveInlineText(
              renderAutomationTemplate(action.descriptionTemplate || "", input.payload)
            )
            const creatorId =
              (input.actorUserId && input.actorUserId !== "system" ? input.actorUserId : null) ||
              rule.createdById ||
              "user-admin"

            const createdNote = await prisma.note.create({
              data: {
                userId: creatorId,
                branchId: input.branchId ?? rule.branchId ?? "local-debug-branch",
                title,
                content: content ? `<p>${content}</p>` : `<p>${title}</p>`,
                recordType: input.recordType ?? null,
                recordId: input.recordId ?? null,
                visibility: "workspace",
                contentFormat: "rich_text",
                version: 1,
                isDeleted: false,
              },
            })
            createdNoteId = createdNote.id
            summaryParts.push(`Not eklendi: "${title}"`)
          } else if (action.type === "send_notification") {
            const title = maskSensitiveInlineText(
              renderAutomationTemplate(action.titleTemplate || rule.name, input.payload)
            ).slice(0, 180)
            const message = maskSensitiveInlineText(
              renderAutomationTemplate(action.descriptionTemplate || "Otomasyon kuralı tetiklendi.", input.payload)
            ).slice(0, 400)

            const recipientIds = new Set<string>(action.notifyUserIds ?? [])
            if (action.notifyRole) {
              const assignee = await resolveAssigneeForAction(
                { type: "send_notification", assigneeMode: "role", assigneeRole: action.notifyRole },
                { recordOwnerUserId: input.recordOwnerUserId, actorUserId: input.actorUserId }
              )
              if (assignee.userId) recipientIds.add(assignee.userId)
            }
            if (recipientIds.size === 0 && input.recordOwnerUserId) {
              recipientIds.add(input.recordOwnerUserId)
            }
            if (recipientIds.size > 0) {
              await dispatchFilteredNotesTasksNotifications(
                Array.from(recipientIds).map((userId) => ({
                  userId,
                  title,
                  message,
                  type: "warning",
                  moduleType: "todos",
                  link: createdTodoId ? `/dashboard/todos?id=${createdTodoId}` : "/dashboard/todos",
                })),
                "automation_task"
              )
              summaryParts.push(`${recipientIds.size} kişiye bildirim gönderildi`)
            }
          } else if (action.type === "change_status" && action.targetStatus) {
            const targetId = createdTodoId || (input.entityType === "todo" ? input.entityId : null)
            if (targetId) {
              await prisma.todo.update({
                where: { id: targetId },
                data: { status: action.targetStatus },
              })
              summaryParts.push(`Görev durumu "${action.targetStatus}" yapıldı`)
            }
          } else if (action.type === "add_tag" && (action.tagId || action.tagSlug)) {
            const targetTodoId = createdTodoId || (input.entityType === "todo" ? input.entityId : null)
            if (targetTodoId) {
              let resolvedTagId = action.tagId || null
              if (!resolvedTagId && action.tagSlug) {
                const tag = await prisma.tag.findFirst({ where: { slug: action.tagSlug } })
                resolvedTagId = tag?.id ?? null
              }
              if (resolvedTagId) {
                const exists = await prisma.tagLink.findFirst({
                  where: { tagId: resolvedTagId, entityType: "todo", entityId: targetTodoId },
                })
                if (!exists) {
                  await prisma.tagLink.create({
                    data: {
                      tagId: resolvedTagId,
                      entityType: "todo",
                      entityId: targetTodoId,
                      createdById: actorId === "system" ? rule.createdById ?? null : actorId,
                    },
                  })
                  summaryParts.push("Etiket eklendi")
                }
              }
            }
          }
        }

        await dbAny.taskAutomationRunLog.create({
          data: {
            id: runLogId,
            ruleId: rule.id,
            ruleName: rule.name,
            triggerType: input.triggerType,
            idempotencyKey,
            eventEntityType: input.entityType ?? null,
            eventEntityId: input.entityId ?? null,
            recordType: input.recordType ?? null,
            recordId: input.recordId ?? null,
            status: "success",
            isDryRun: false,
            createdTodoId,
            createdNoteId,
            resultSummary: summaryParts.join(" · ") || "Kural çalıştırıldı.",
            payloadJson: JSON.stringify(input.payload).slice(0, 2000),
            actorUserId: actorId,
            executedAt: new Date(),
          },
        })

        await dbAny.taskAutomationRule.update({
          where: { id: rule.id },
          data: {
            runCount: Number(rule.runCount ?? 0) + 1,
            lastRunAt: new Date(),
          },
        })

        triggered++
      } catch (actionErr: any) {
        await dbAny.taskAutomationRunLog
          .create({
            data: {
              id: runLogId,
              ruleId: rule.id,
              ruleName: rule.name,
              triggerType: input.triggerType,
              idempotencyKey,
              eventEntityType: input.entityType ?? null,
              eventEntityId: input.entityId ?? null,
              recordType: input.recordType ?? null,
              recordId: input.recordId ?? null,
              status: "error",
              isDryRun: false,
              errorMessage: String(actionErr?.message || "Aksiyon hatası").slice(0, 400),
              actorUserId: actorId,
              executedAt: new Date(),
            },
          })
          .catch(() => null)
      }
    }
  } catch (err) {
    console.warn("[AutomationEngine] Olay değerlendirmesi hata verdi (asıl işlem korundu):", err)
  }

  return { triggered, createdTodoIds }
}

/**
 * Kuru Çalıştırma (Test Et): veritabanına görev/not/bildirim YAZMADAN kuralın
 * örnek olay verisiyle hangi koşullardan geçtiğini ve hangi aksiyonları üreteceğini gösterir.
 */
export async function dryRunAutomationRule(
  ctx: UserAccessContext,
  input: {
    ruleId?: string
    triggerType?: AutomationTriggerType
    conditions?: AutomationCondition[]
    actions?: AutomationAction[]
    samplePayload?: Record<string, unknown>
    recordLog?: boolean
  }
): Promise<AutomationDryRunResultDTO> {
  let triggerType = input.triggerType
  let conditions = input.conditions
  let actions = input.actions
  let ruleRow: any = null

  if (input.ruleId) {
    ruleRow = await (prisma as any).taskAutomationRule.findUnique({ where: { id: input.ruleId } })
    if (!ruleRow) throw new NotesTasksDomainError("Otomasyon kuralı bulunamadı.", 404, "NOT_FOUND")
    triggerType = triggerType || (ruleRow.triggerType as AutomationTriggerType)
    conditions = conditions ?? safeJsonParse<AutomationCondition[]>(ruleRow.conditionsJson, [])
    actions = actions ?? safeJsonParse<AutomationAction[]>(ruleRow.actionsJson, [])
  }

  if (!triggerType) {
    throw new NotesTasksDomainError("Test için tetikleyici türü zorunludur.", 400)
  }

  const catalog = getTriggerCatalogItem(triggerType)
  const samplePayload: Record<string, unknown> = {
    ...(catalog?.samplePayload ?? {}),
    ...(input.samplePayload ?? {}),
  }

  const conditionResults = (conditions ?? []).map((c) => {
    const res = evaluateAutomationCondition(c, samplePayload)
    return {
      field: c.field,
      operator: c.operator,
      expected: c.value ?? null,
      actual: res.actual ?? null,
      passed: res.passed,
    }
  })

  const matched = conditionResults.every((r) => r.passed)
  const plannedActions: AutomationDryRunResultDTO["plannedActions"] = []

  if (matched) {
    for (const act of actions ?? []) {
      const renderedTitle = renderAutomationTemplate(act.titleTemplate, samplePayload)
      const renderedDescription = renderAutomationTemplate(act.descriptionTemplate, samplePayload)
      const assignee =
        act.type === "create_task"
          ? await resolveAssigneeForAction(act, { actorUserId: ctx.userId })
          : { userId: null, fullName: null }
      const computedDueDate =
        act.type === "create_task"
          ? new Date(Date.now() + Math.max(0, Number(act.dueInDays ?? 2)) * 86_400_000).toISOString()
          : null

      let summary = ""
      if (act.type === "create_task") {
        summary = `Görev üretilecek: "${renderedTitle || "(Başlıksız)"}" → Sorumlu: ${assignee.fullName || "Belirlenmedi"}`
      } else if (act.type === "add_note") {
        summary = `Kayıt notu eklenecek: "${renderedTitle || "(Not)"}"`
      } else if (act.type === "send_notification") {
        summary = `Bildirim gönderilecek: "${renderedTitle || "(Bildirim)"}"`
      } else if (act.type === "change_status") {
        summary = `Durum "${act.targetStatus || "-"}" olarak güncellenecek`
      } else if (act.type === "add_tag") {
        summary = `Etiket eklenecek (${act.tagSlug || act.tagId || "-"})`
      }

      plannedActions.push({
        type: act.type,
        summary,
        renderedTitle: renderedTitle || undefined,
        renderedDescription: renderedDescription || undefined,
        resolvedAssigneeId: assignee.userId,
        resolvedAssigneeName: assignee.fullName,
        computedDueDate,
      })
    }
  }

  if (input.recordLog && ruleRow) {
    await (prisma as any).taskAutomationRunLog
      .create({
        data: {
          id: `arun-dry-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`,
          ruleId: ruleRow.id,
          ruleName: ruleRow.name,
          triggerType,
          idempotencyKey: `dry:${ruleRow.id}:${Date.now()}:${crypto.randomBytes(2).toString("hex")}`,
          status: "dry_run",
          isDryRun: true,
          resultSummary: matched
            ? `Kuru test başarılı: ${plannedActions.length} aksiyon planlandı.`
            : "Kuru test: koşullar eşleşmedi.",
          actorUserId: ctx.userId,
          executedAt: new Date(),
        },
      })
      .catch(() => null)
  }

  return {
    matched,
    conditionResults,
    plannedActions,
    samplePayload,
  }
}

// ── YÖNETİCİ CRUD VE GÜNLÜK SORGULARI ───────────────────────────────────────

export async function listAutomationRulesAndLogs(ctx: UserAccessContext): Promise<{
  rules: TaskAutomationRuleDTO[]
  templates: TaskAutomationRuleDTO[]
  logs: TaskAutomationRunLogDTO[]
}> {
  const dbAny = prisma as any
  const [allRules, logs] = await Promise.all([
    dbAny.taskAutomationRule.findMany({ orderBy: { createdAt: "desc" } }),
    dbAny.taskAutomationRunLog.findMany({ orderBy: { executedAt: "desc" }, take: 80 }),
  ])

  const dtos = allRules.map(mapRuleToDTO)
  return {
    rules: dtos.filter((r: TaskAutomationRuleDTO) => !r.isTemplate),
    templates: dtos.filter((r: TaskAutomationRuleDTO) => r.isTemplate),
    logs: logs.map(mapLogToDTO),
  }
}

export async function createAutomationRule(
  ctx: UserAccessContext,
  input: {
    name: string
    description?: string | null
    triggerType: AutomationTriggerType
    triggerConfig?: AutomationTriggerConfig
    conditions?: AutomationCondition[]
    actions: AutomationAction[]
    isActive?: boolean
    templateId?: string | null
  }
): Promise<TaskAutomationRuleDTO> {
  const dbAny = prisma as any

  // Şablondan tek tıkla kural oluşturma
  if (input.templateId) {
    const tpl = await dbAny.taskAutomationRule.findUnique({ where: { id: input.templateId } })
    if (!tpl) throw new NotesTasksDomainError("Otomasyon şablonu bulunamadı.", 404, "NOT_FOUND")
    const created = await dbAny.taskAutomationRule.create({
      data: {
        branchId: ctx.branchId ?? tpl.branchId ?? "local-debug-branch",
        code: tpl.code ? `${tpl.code}-${Date.now().toString().slice(-4)}` : null,
        name: (input.name || tpl.name).trim(),
        description: input.description ?? tpl.description ?? null,
        isActive: input.isActive !== false,
        isTemplate: false,
        triggerType: tpl.triggerType,
        triggerConfigJson: tpl.triggerConfigJson || "{}",
        conditionsJson: tpl.conditionsJson || "[]",
        actionsJson: tpl.actionsJson || "[]",
        runCount: 0,
        createdById: ctx.userId,
      },
    })
    await createAuditLog({
      userId: ctx.userId,
      action: "CREATE",
      resource: "todos",
      resourceId: created.id,
      details: { entity: "TaskAutomationRule", fromTemplateId: tpl.id, name: created.name },
    })
    return mapRuleToDTO(created)
  }

  const name = (input.name || "").trim()
  if (!name || name.length > 140) {
    throw new NotesTasksDomainError("Kural adı 1–140 karakter arasında olmalıdır.", 400)
  }
  if (!getTriggerCatalogItem(input.triggerType)) {
    throw new NotesTasksDomainError("Geçersiz tetikleyici türü.", 400)
  }
  if (!Array.isArray(input.actions) || input.actions.length === 0) {
    throw new NotesTasksDomainError("En az bir aksiyon tanımlanmalıdır.", 400)
  }

  const created = await dbAny.taskAutomationRule.create({
    data: {
      branchId: ctx.branchId ?? "local-debug-branch",
      name,
      description: input.description?.trim() || null,
      isActive: input.isActive !== false,
      isTemplate: false,
      triggerType: input.triggerType,
      triggerConfigJson: JSON.stringify(input.triggerConfig ?? {}),
      conditionsJson: JSON.stringify(input.conditions ?? []),
      actionsJson: JSON.stringify(input.actions),
      runCount: 0,
      createdById: ctx.userId,
    },
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "CREATE",
    resource: "todos",
    resourceId: created.id,
    details: { entity: "TaskAutomationRule", name: created.name, triggerType: created.triggerType },
  })

  return mapRuleToDTO(created)
}

export async function updateAutomationRule(
  ctx: UserAccessContext,
  ruleId: string,
  input: Partial<{
    name: string
    description: string | null
    triggerType: AutomationTriggerType
    triggerConfig: AutomationTriggerConfig
    conditions: AutomationCondition[]
    actions: AutomationAction[]
    isActive: boolean
  }>
): Promise<TaskAutomationRuleDTO> {
  const dbAny = prisma as any
  const existing = await dbAny.taskAutomationRule.findUnique({ where: { id: ruleId } })
  if (!existing || existing.isTemplate) {
    throw new NotesTasksDomainError("Otomasyon kuralı bulunamadı.", 404, "NOT_FOUND")
  }

  const data: Record<string, any> = {}
  if (input.name !== undefined) {
    const trimmed = input.name.trim()
    if (!trimmed || trimmed.length > 140) {
      throw new NotesTasksDomainError("Kural adı 1–140 karakter arasında olmalıdır.", 400)
    }
    data.name = trimmed
  }
  if (input.description !== undefined) data.description = input.description?.trim() || null
  if (input.triggerType !== undefined) {
    if (!getTriggerCatalogItem(input.triggerType)) {
      throw new NotesTasksDomainError("Geçersiz tetikleyici türü.", 400)
    }
    data.triggerType = input.triggerType
  }
  if (input.triggerConfig !== undefined) data.triggerConfigJson = JSON.stringify(input.triggerConfig)
  if (input.conditions !== undefined) data.conditionsJson = JSON.stringify(input.conditions)
  if (input.actions !== undefined) {
    if (!Array.isArray(input.actions) || input.actions.length === 0) {
      throw new NotesTasksDomainError("En az bir aksiyon tanımlanmalıdır.", 400)
    }
    data.actionsJson = JSON.stringify(input.actions)
  }
  if (input.isActive !== undefined) data.isActive = Boolean(input.isActive)

  const updated = await dbAny.taskAutomationRule.update({ where: { id: ruleId }, data })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "todos",
    resourceId: updated.id,
    details: { entity: "TaskAutomationRule", fields: Object.keys(data), isActive: updated.isActive },
  })

  return mapRuleToDTO(updated)
}

export async function deleteAutomationRule(ctx: UserAccessContext, ruleId: string): Promise<void> {
  const dbAny = prisma as any
  const existing = await dbAny.taskAutomationRule.findUnique({ where: { id: ruleId } })
  if (!existing || existing.isTemplate) {
    throw new NotesTasksDomainError("Otomasyon kuralı bulunamadı.", 404, "NOT_FOUND")
  }
  await dbAny.taskAutomationRule.delete({ where: { id: ruleId } })
  await createAuditLog({
    userId: ctx.userId,
    action: "DELETE",
    resource: "todos",
    resourceId: ruleId,
    details: { entity: "TaskAutomationRule", name: existing.name },
  })
}

/**
 * Cron tarafından periyodik çağrılan zaman ve kayıt-durumu taramaları:
 * - Vadesi geçen faturalar (`finance_overdue`)
 * - Teslimatı geciken satın alma siparişleri (`po_overdue`)
 * - Süresi yaklaşan araç belgeleri/sigortaları (`vehicle_document_expiring`)
 * - Check-out tarihi geçmiş açık otel rezervasyonları (`hotel_checkout_incomplete`)
 * - Periyodik cron kuralları (`cron_schedule`)
 */
export async function runScheduledAutomationScans(now = new Date()): Promise<{ triggered: number }> {
  let triggered = 0
  const dbAny = prisma as any
  const todayKey = now.toISOString().slice(0, 10)
  const monthKey = todayKey.slice(0, 7)

  try {
    const activeRules: any[] = await dbAny.taskAutomationRule.findMany({
      where: { isActive: true, isTemplate: false },
    })
    const activeTriggers = new Set(activeRules.map((r: any) => r.triggerType))

    // 1. Vadesi geçen fatura / finans kayıtları
    if (activeTriggers.has("finance_overdue")) {
      const finances: any[] = await dbAny.finance.findMany().catch(() => [])
      for (const f of finances) {
        const status = String(f.status || "").toLowerCase()
        if (status === "paid" || status === "odendi" || status === "cancelled") continue
        const due = f.dueDate ? new Date(f.dueDate) : null
        if (!due || due.getTime() >= now.getTime()) continue
        const daysOverdue = Math.max(1, Math.floor((now.getTime() - due.getTime()) / 86_400_000))
        const res = await emitDomainAutomationEvent({
          triggerType: "finance_overdue",
          eventKey: `fin:${f.id}:${monthKey}`,
          entityType: "record",
          entityId: f.id,
          recordType: "finance",
          recordId: f.id,
          actorUserId: "system",
          silentOnConditionMiss: true,
          payload: {
            recordCode: f.invoiceNo || f.id,
            recordTitle: f.description || f.category || "Fatura Kaydı",
            customerName: f.customerName || f.description || "Cari",
            amount: Number(f.amount || 0),
            daysOverdue,
            type: f.type || "income",
          },
        })
        triggered += res.triggered
      }
    }

    // 2. Teslimatı geciken PO siparişleri
    if (activeTriggers.has("po_overdue")) {
      const pos: any[] = await dbAny.lojistikPurchaseOrder.findMany().catch(() => [])
      for (const po of pos) {
        if (["TESLIM_ALINDI", "KAPANDI", "IPTAL"].includes(String(po.status || "").toUpperCase())) continue
        const exp = po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate) : null
        if (!exp || exp.getTime() >= now.getTime()) continue
        const daysOverdue = Math.max(1, Math.floor((now.getTime() - exp.getTime()) / 86_400_000))
        const res = await emitDomainAutomationEvent({
          triggerType: "po_overdue",
          eventKey: `po:${po.id}:${monthKey}`,
          entityType: "record",
          entityId: po.id,
          recordType: "purchase_order",
          recordId: po.id,
          actorUserId: "system",
          silentOnConditionMiss: true,
          payload: {
            poNumber: po.poNumber || po.id,
            recordCode: po.poNumber || po.id,
            recordTitle: `PO ${po.poNumber || po.id}`,
            supplierName: po.supplierName || "Tedarikçi",
            daysOverdue,
            agreedTotalAmount: Number(po.agreedTotalAmount || 0),
          },
        })
        triggered += res.triggered
      }
    }

    // 3. Süresi yaklaşan araç belgeleri (sigorta/muayene)
    if (activeTriggers.has("vehicle_document_expiring")) {
      const docs: any[] = await dbAny.lojistikVehicleDocument.findMany().catch(() => [])
      const vehicles: any[] = await dbAny.lojistikVehicle.findMany().catch(() => [])
      const plateMap = new Map(vehicles.map((v: any) => [v.id, v.plate || v.plateNumber || v.id]))
      for (const d of docs) {
        const exp = d.expiryDate ? new Date(d.expiryDate) : null
        if (!exp) continue
        const daysRemaining = Math.ceil((exp.getTime() - now.getTime()) / 86_400_000)
        if (daysRemaining > 30 || daysRemaining < -7) continue
        const plate = plateMap.get(d.vehicleId) || d.vehicleId
        const res = await emitDomainAutomationEvent({
          triggerType: "vehicle_document_expiring",
          eventKey: `vdoc:${d.id}:${monthKey}`,
          entityType: "record",
          entityId: d.vehicleId,
          recordType: "vehicle",
          recordId: d.vehicleId,
          actorUserId: "system",
          silentOnConditionMiss: true,
          payload: {
            vehiclePlate: plate,
            recordCode: plate,
            recordTitle: `Araç ${plate}`,
            documentType: d.documentType || d.title || "Araç Belgesi",
            daysRemaining,
            expiryDate: exp.toISOString().slice(0, 10),
          },
        })
        triggered += res.triggered
      }
    }

    // 4. Çıkış tarihi geçmiş ancak check-out yapılmamış otel rezervasyonları
    if (activeTriggers.has("hotel_checkout_incomplete")) {
      const reservations: any[] = await dbAny.turizmHotelReservation.findMany().catch(() => [])
      for (const r of reservations) {
        const st = String(r.status || "").toUpperCase()
        if (["CHECKED_OUT", "CANCELLED", "NO_SHOW"].includes(st)) continue
        const co = r.checkOutDate ? new Date(r.checkOutDate) : null
        if (!co || co.getTime() >= now.getTime()) continue
        const res = await emitDomainAutomationEvent({
          triggerType: "hotel_checkout_incomplete",
          eventKey: `hotelco:${r.id}:${todayKey}`,
          entityType: "record",
          entityId: r.id,
          recordType: "hotel_reservation",
          recordId: r.id,
          actorUserId: "system",
          silentOnConditionMiss: true,
          payload: {
            reservationNo: r.reservationNo || r.id,
            recordCode: r.reservationNo || r.id,
            recordTitle: `Otel ${r.reservationNo || r.id}`,
            roomNumber: r.roomNumber || "-",
            balanceDueTry: Number(r.balanceDueTry || 0),
            guestName: r.guestName || "Misafir",
            missingCheckout: true,
          },
        })
        triggered += res.triggered
      }
    }

    // 5. Periyodik cron kuralları
    if (activeTriggers.has("cron_schedule")) {
      const res = await emitDomainAutomationEvent({
        triggerType: "cron_schedule",
        eventKey: `cron:${todayKey}`,
        entityType: "system",
        entityId: todayKey,
        actorUserId: "system",
        silentOnConditionMiss: true,
        payload: {
          runDate: todayKey,
          periodLabel: monthKey,
          recordCode: `CRON-${todayKey}`,
          recordTitle: "Zamanlanmış Görev Kontrolü",
        },
      })
      triggered += res.triggered
    }
  } catch (err) {
    console.warn("[AutomationEngine] Periyodik tarama hatası:", err)
  }

  return { triggered }
}
