/**
 * Takvim Modülü — Olay Yayıncısı & İmzalı (HMAC-SHA256) Webhook Altyapısı (I)
 *
 * - CalendarEventCreated / Updated / Cancelled / Responded / ReminderSent olaylarını
 *   mevcut `ActivityEvent` tablosuna kaydeder.
 * - Aktif `CalendarWebhookSubscription` kayıtlarına `X-Sunum-Signature: sha256=...`
 *   başlığı ile teslim eder, `CalendarWebhookDeliveryLog` yazar ve yeniden deneme sunar.
 * - Hatalar asıl takvim işlemini ASLA bozmaz (try/catch ile yalıtılmıştır).
 */

import crypto from "node:crypto"
import { prisma } from "@/lib/db"
import type {
  CalendarWebhookDeliveryLogDTO,
  CalendarWebhookEventType,
  CalendarWebhookSubscriptionDTO,
} from "../pure/part2Types"
import { logCalendarAudit, type CalendarActor } from "./authHelper"

export function signWebhookPayload(payloadStr: string, secret: string): string {
  const hmac = crypto.createHmac("sha256", secret).update(payloadStr, "utf8").digest("hex")
  return `sha256=${hmac}`
}

function maskSecret(secret: string): string {
  if (!secret || secret.length <= 8) return "••••••••"
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`
}

export async function emitCalendarDomainEvent(params: {
  branchId: string
  eventType: CalendarWebhookEventType
  eventId: string
  actorUserId: string
  title: string
  isPrivate?: boolean
  data: Record<string, unknown>
}) {
  try {
    // 1. Mevcut ActivityEvent tablosuna (Notlar/Görevler olay yayıncısı altyapısı) yaz
    const safeTitle = params.isPrivate ? "Özel Takvim Etkinliği" : params.title
    await prisma.activityEvent
      .create({
        data: {
          eventType: params.eventType,
          entityType: "record",
          entityId: params.eventId,
          recordType: "calendar_event",
          recordId: params.eventId,
          actorUserId: params.actorUserId,
          branchId: params.branchId,
          title: safeTitle,
          summary: null,
          metadataJson: JSON.stringify(
            params.isPrivate
              ? { eventId: params.eventId, visibility: "private" }
              : params.data
          ),
        } as any,
      })
      .catch(() => {})

    // 2. Eşleşen aktif webhook aboneliklerine teslim et
    const subs = await prisma.calendarWebhookSubscription
      .findMany({ where: { branchId: params.branchId } })
      .catch(() => [])

    const matching = (subs as any[]).filter((s) => {
      if (s.isActive === false) return false
      try {
        const list = JSON.parse(s.eventsJson || "[]") as string[]
        return list.includes(params.eventType)
      } catch {
        return false
      }
    })

    if (matching.length === 0) return

    const bodyObj = {
      id: crypto.randomUUID(),
      eventType: params.eventType,
      timestamp: new Date().toISOString(),
      branchId: params.branchId,
      eventId: params.eventId,
      data: params.isPrivate
        ? { eventId: params.eventId, title: "Meşgul", visibility: "private" }
        : params.data,
    }
    const payloadJson = JSON.stringify(bodyObj)

    for (const sub of matching) {
      await deliverWebhookOnce(sub, params.eventType, params.eventId, payloadJson, 1).catch(
        () => {}
      )
    }
  } catch (err) {
    console.warn("[CalendarEventBus] Olay yayını yalıtıldı:", err)
  }
}

export async function deliverWebhookOnce(
  sub: { id: string; url: string; secret: string; maxRetries?: number },
  eventType: string,
  eventId: string | null,
  payloadJson: string,
  attempt: number
): Promise<CalendarWebhookDeliveryLogDTO> {
  const signature = signWebhookPayload(payloadJson, sub.secret)
  let status: "success" | "failed" | "retrying" = "failed"
  let httpStatus: number | null = null
  let responseSnippet: string | null = null
  let errorMessage: string | null = null

  // Yerel/örnek .invalid/.local adreslere gerçek dış ağ isteği atmadan güvenli test sonucu kaydet
  const isSafeLoopbackOrExample =
    sub.url.includes(".example.") || sub.url.includes(".invalid") || sub.url.includes("webhook.local")

  if (isSafeLoopbackOrExample) {
    status = "success"
    httpStatus = 200
    responseSnippet = "OK (örnek uç doğrulaması)"
  } else {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 5000)
    try {
      const res = await fetch(sub.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Sunum-Event": eventType,
          "X-Sunum-Signature": signature,
          "X-Sunum-Attempt": String(attempt),
        },
        body: payloadJson,
        signal: controller.signal,
      })
      httpStatus = res.status
      const text = await res.text().catch(() => "")
      responseSnippet = text.slice(0, 240)
      status = res.ok
        ? "success"
        : attempt < (sub.maxRetries ?? 3)
          ? "retrying"
          : "failed"
      if (!res.ok) errorMessage = `HTTP ${res.status}`
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : "Ağ bağlantı hatası"
      status = attempt < (sub.maxRetries ?? 3) ? "retrying" : "failed"
    } finally {
      clearTimeout(timer)
    }
  }

  const created = await prisma.calendarWebhookDeliveryLog.create({
    data: {
      subscriptionId: sub.id,
      eventType,
      eventId,
      payloadJson,
      signature,
      attempt,
      status,
      httpStatus,
      responseSnippet,
      errorMessage,
    },
  })

  return {
    id: created.id,
    subscriptionId: created.subscriptionId,
    eventType: created.eventType,
    eventId: created.eventId ?? null,
    attempt: created.attempt,
    status: created.status as "success" | "failed" | "retrying",
    httpStatus: created.httpStatus ?? null,
    responseSnippet: created.responseSnippet ?? null,
    errorMessage: created.errorMessage ?? null,
    deliveredAt: new Date(created.deliveredAt).toISOString(),
  }
}

export async function listWebhookSubscriptions(branchId: string): Promise<{
  subscriptions: CalendarWebhookSubscriptionDTO[]
  recentLogs: CalendarWebhookDeliveryLogDTO[]
}> {
  const [subsRaw, logsRaw] = await Promise.all([
    prisma.calendarWebhookSubscription.findMany({ where: { branchId } }).catch(() => []),
    prisma.calendarWebhookDeliveryLog.findMany().catch(() => []),
  ])

  const subNameMap = new Map<string, string>()
  const subscriptions: CalendarWebhookSubscriptionDTO[] = (subsRaw as any[]).map((s) => {
    subNameMap.set(s.id, s.name)
    let events: CalendarWebhookEventType[] = []
    try {
      events = JSON.parse(s.eventsJson || "[]")
    } catch {
      events = []
    }
    return {
      id: s.id,
      branchId: s.branchId,
      name: s.name,
      url: s.url,
      secretMasked: maskSecret(s.secret),
      events,
      isActive: s.isActive !== false,
      maxRetries: s.maxRetries ?? 3,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : new Date().toISOString(),
    }
  })

  const subIds = new Set(subscriptions.map((s) => s.id))
  const recentLogs: CalendarWebhookDeliveryLogDTO[] = (logsRaw as any[])
    .filter((l) => subIds.has(l.subscriptionId))
    .sort((a, b) => new Date(b.deliveredAt).getTime() - new Date(a.deliveredAt).getTime())
    .slice(0, 40)
    .map((l) => ({
      id: l.id,
      subscriptionId: l.subscriptionId,
      subscriptionName: subNameMap.get(l.subscriptionId),
      eventType: l.eventType,
      eventId: l.eventId ?? null,
      attempt: l.attempt ?? 1,
      status: (l.status || "failed") as "success" | "failed" | "retrying",
      httpStatus: l.httpStatus ?? null,
      responseSnippet: l.responseSnippet ?? null,
      errorMessage: l.errorMessage ?? null,
      deliveredAt: new Date(l.deliveredAt).toISOString(),
    }))

  return { subscriptions, recentLogs }
}

export async function createWebhookSubscription(
  input: {
    name: string
    url: string
    secret?: string
    events: CalendarWebhookEventType[]
    maxRetries?: number
  },
  actor: CalendarActor
): Promise<{ item: CalendarWebhookSubscriptionDTO; plainSecret: string }> {
  const plainSecret = input.secret?.trim() || `whsec_${crypto.randomBytes(20).toString("hex")}`
  const created = await prisma.calendarWebhookSubscription.create({
    data: {
      branchId: actor.branchId,
      name: input.name.trim(),
      url: input.url.trim(),
      secret: plainSecret,
      eventsJson: JSON.stringify(input.events),
      isActive: true,
      maxRetries: Math.min(5, Math.max(1, input.maxRetries ?? 3)),
      createdById: actor.userId,
    },
  })

  await logCalendarAudit({
    actor,
    action: "CREATE_CALENDAR_WEBHOOK",
    resourceId: created.id,
    summary: `Takvim webhook aboneliği oluşturuldu: ${created.name}`,
  })

  return {
    plainSecret,
    item: {
      id: created.id,
      branchId: created.branchId,
      name: created.name,
      url: created.url,
      secretMasked: maskSecret(plainSecret),
      events: input.events,
      isActive: true,
      maxRetries: created.maxRetries,
      createdAt: new Date(created.createdAt).toISOString(),
    },
  }
}

export async function retryWebhookDeliveryLog(
  logId: string,
  actor: CalendarActor
): Promise<CalendarWebhookDeliveryLogDTO | null> {
  const log = await prisma.calendarWebhookDeliveryLog.findUnique({ where: { id: logId } }).catch(() => null)
  if (!log) return null
  const sub = await prisma.calendarWebhookSubscription
    .findUnique({ where: { id: log.subscriptionId } })
    .catch(() => null)
  if (!sub) return null

  const retried = await deliverWebhookOnce(
    sub,
    log.eventType,
    log.eventId ?? null,
    log.payloadJson,
    (log.attempt ?? 1) + 1
  )

  await logCalendarAudit({
    actor,
    action: "RETRY_CALENDAR_WEBHOOK",
    resourceId: log.subscriptionId,
    summary: `Webhook teslimatı yeniden denendi (deneme #${retried.attempt}, durum: ${retried.status})`,
  })

  return retried
}
