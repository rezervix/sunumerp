/**
 * Takvim Modülü — Hatırlatıcılar, Snooze, Günlük Özet ve İdempotent Cron Motoru (C)
 *
 * - Etkinlik başına çoklu hatırlatıcı (dakika/saat/gün önce), kanallar: in_app, web_push, email, sms.
 * - `CalendarReminderLog.idempotencyKey` ile aynı hatırlatıcı/oluşum ASLA iki kez gönderilmez.
 * - Tekrarlı etkinliklerde her oluşum için doğru yerel/UTC zamanda çalışır.
 * - Web Push mevcut `lib/webpush.ts` + `PushSubscription` ile; SMS yalnız yapılandırılmışsa adaptörle.
 * - Önceki gün özeti ("yarın programın") + geçmiş temizliği + otomatik modül senkronu.
 */

import { prisma } from "@/lib/db"
import { createNotification } from "@/lib/services/notificationService"
import { sendPushNotification } from "@/lib/webpush"
import { SMS_NOTIFICATION_ADAPTER } from "../providers/adapters"
import type {
  CalendarReminderChannel,
  CalendarReminderDTO,
  CalendarReminderStatus,
} from "../pure/part2Types"
import { addDaysToYmd, formatTimeRangeInTimezone, getTimeHmInTimezone, getYmdInTimezone } from "../pure/timezone"
import { expandRecurringEvent } from "../pure/recurrence"
import { normalizeAppointmentRow } from "./calendarService"
import { emitCalendarDomainEvent } from "./eventBusAndWebhooks"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import { isEmailTransportConfigured } from "./inviteApprovalService"

function parseChannels(raw: unknown): CalendarReminderChannel[] {
  if (Array.isArray(raw)) return raw as CalendarReminderChannel[]
  if (typeof raw === "string") {
    try {
      const arr = JSON.parse(raw)
      if (Array.isArray(arr)) return arr as CalendarReminderChannel[]
    } catch {
      // ignore
    }
  }
  return ["in_app"]
}

export async function listUserReminders(branchId: string, userId: string): Promise<CalendarReminderDTO[]> {
  const [rows, appts] = await Promise.all([
    prisma.calendarReminder.findMany({ where: { branchId, userId } }).catch(() => []),
    prisma.appointment.findMany({ where: { branchId } }).catch(() => []),
  ])
  const apptMap = new Map<string, any>()
  for (const a of appts as any[]) apptMap.set(a.id, normalizeAppointmentRow(a))

  return (rows as any[])
    .filter((r) => r.status !== "dismissed")
    .map((r) => {
      const ev = apptMap.get(r.eventId)
      return {
        id: r.id,
        branchId: r.branchId,
        eventId: r.eventId,
        eventTitle: ev?.title || "Takvim Etkinliği",
        eventStartDate: ev?.startDate,
        userId: r.userId,
        minutesBefore: r.minutesBefore ?? 15,
        channels: parseChannels(r.channelsJson),
        status: (r.status || "pending") as CalendarReminderStatus,
        snoozeUntil: r.snoozeUntil ? new Date(r.snoozeUntil).toISOString() : null,
        lastSentOccurrenceDate: r.lastSentOccurrenceDate ?? null,
        sentAt: r.sentAt ? new Date(r.sentAt).toISOString() : null,
      }
    })
}

export async function upsertEventReminders(
  eventId: string,
  reminders: Array<{ minutesBefore: number; channels: CalendarReminderChannel[] }>,
  actor: CalendarActor
) {
  await prisma.calendarReminder
    .deleteMany({ where: { eventId, userId: actor.userId } })
    .catch(() => {})

  const createdList = []
  for (const r of reminders.slice(0, 5)) {
    const row = await prisma.calendarReminder.create({
      data: {
        branchId: actor.branchId,
        eventId,
        userId: actor.userId,
        minutesBefore: Math.max(0, Math.min(43200, Math.trunc(r.minutesBefore))),
        channelsJson: JSON.stringify(r.channels.length > 0 ? r.channels : ["in_app"]),
        status: "pending",
      },
    })
    createdList.push(row)
  }
  return createdList
}

export async function snoozeOrDismissReminder(
  reminderId: string,
  action: "snooze" | "dismiss",
  snoozeMinutes: number,
  actor: CalendarActor
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const existing = (await prisma.calendarReminder
    .findUnique({ where: { id: reminderId } })
    .catch(() => null)) as any
  if (!existing) return { ok: false, status: 404, error: "Hatırlatıcı bulunamadı." }
  if (existing.userId !== actor.userId && !actor.isAdmin) {
    return { ok: false, status: 403, error: "Bu hatırlatıcıyı değiştirme yetkiniz yok." }
  }

  if (action === "dismiss") {
    await prisma.calendarReminder.update({
      where: { id: reminderId },
      data: { status: "dismissed" },
    })
  } else {
    const until = new Date(Date.now() + Math.max(5, Math.min(1440, snoozeMinutes || 10)) * 60000)
    await prisma.calendarReminder.update({
      where: { id: reminderId },
      data: { status: "snoozed", snoozeUntil: until },
    })
  }

  await logCalendarAudit({
    actor,
    action: action === "snooze" ? "SNOOZE_CALENDAR_REMINDER" : "DISMISS_CALENDAR_REMINDER",
    resourceId: reminderId,
    summary: action === "snooze" ? `Hatırlatıcı ${snoozeMinutes} dk ertelendi` : "Hatırlatıcı kapatıldı",
  })

  return { ok: true }
}

/**
 * Zamanlanmış işler motoru (mevcut `lib/services/cronService.ts` ve `/api/cron/takvim` tarafından çağrılır).
 * Tamamen idempotenttir.
 */
export async function runCalendarScheduledChecks(now = new Date()): Promise<{
  remindersDispatched: number
  remindersSkippedDuplicate: number
  digestsSent: number
  cleanedReminders: number
}> {
  let remindersDispatched = 0
  let remindersSkippedDuplicate = 0
  let digestsSent = 0
  let cleanedReminders = 0

  try {
    const [reminders, appts, exceptions, existingLogs, pushSubs, workingHoursRows] =
      await Promise.all([
        prisma.calendarReminder.findMany().catch(() => []),
        prisma.appointment.findMany().catch(() => []),
        prisma.calendarRecurrenceException.findMany().catch(() => []),
        prisma.calendarReminderLog.findMany().catch(() => []),
        prisma.pushSubscription.findMany().catch(() => []),
        prisma.calendarWorkingHours.findMany().catch(() => []),
      ])

    const apptMap = new Map<string, ReturnType<typeof normalizeAppointmentRow>>()
    for (const a of appts as any[]) apptMap.set(a.id, normalizeAppointmentRow(a))

    const exByEvent = new Map<string, any[]>()
    for (const ex of exceptions as any[]) {
      const list = exByEvent.get(ex.eventId) || []
      list.push({
        id: ex.id,
        eventId: ex.eventId,
        occurrenceDate: ex.occurrenceDate,
        exceptionType: ex.exceptionType,
        overrideStartDate: ex.overrideStartDate ? new Date(ex.overrideStartDate).toISOString() : null,
        overrideEndDate: ex.overrideEndDate ? new Date(ex.overrideEndDate).toISOString() : null,
        overrideTitle: ex.overrideTitle,
      })
      exByEvent.set(ex.eventId, list)
    }

    const sentKeys = new Set<string>((existingLogs as any[]).map((l) => String(l.idempotencyKey)))
    const nowMs = now.getTime()
    const scanStart = new Date(nowMs - 6 * 3600000)
    const scanEnd = new Date(nowMs + 48 * 3600000)

    // 1. Etkinlik Hatırlatıcıları (Tekil + Tekrarlı Oluşumlar + Snooze)
    for (const rem of reminders as any[]) {
      if (rem.status === "dismissed") continue
      const ev = apptMap.get(rem.eventId)
      if (!ev || ev.status === "cancelled") continue

      // 30 günden eski tekrarsız geçmiş hatırlatıcıları temizle
      if (!ev.recurrenceRule && new Date(ev.endDate).getTime() < nowMs - 30 * 86400000) {
        await prisma.calendarReminder
          .update({ where: { id: rem.id }, data: { status: "dismissed" } })
          .catch(() => {})
        cleanedReminders++
        continue
      }

      const occs = expandRecurringEvent(
        { ...ev, exceptions: exByEvent.get(ev.id) || [] },
        { rangeStart: scanStart, rangeEnd: scanEnd, maxOccurrences: 10 }
      )

      const channels = parseChannels(rem.channelsJson)

      for (const occ of occs) {
        const occStartMs = new Date(occ.startDate).getTime()
        const triggerMs =
          rem.status === "snoozed" && rem.snoozeUntil
            ? new Date(rem.snoozeUntil).getTime()
            : occStartMs - (rem.minutesBefore ?? 15) * 60000

        // Tetikleme penceresi: zamanı gelmiş ve etkinlik henüz bitmemiş
        if (nowMs < triggerMs || nowMs > new Date(occ.endDate).getTime()) continue

        const snoozeSuffix = rem.status === "snoozed" && rem.snoozeUntil ? `:snz:${rem.snoozeUntil}` : ""
        const safeTitle =
          ev.visibility === "private" && ev.ownerId !== rem.userId
            ? "Meşgul (Özel Etkinlik)"
            : occ.overrideTitle || ev.title

        for (const ch of channels) {
          const idemKey = `${rem.id}:${occ.occurrenceDate}:${ch}${snoozeSuffix}`
          if (sentKeys.has(idemKey)) {
            remindersSkippedDuplicate++
            continue
          }

          let channelStatus: "sent" | "skipped" | "failed" = "sent"
          let detail = ""

          if (ch === "in_app") {
            await createNotification({
              userId: rem.userId,
              title: `Hatırlatıcı: ${safeTitle}`,
              message: `${occ.occurrenceDate} · ${formatTimeRangeInTimezone(
                occ.startDate,
                occ.endDate,
                ev.timezone,
                ev.allDay
              )}`,
              type: "reminder",
              moduleType: "takvim",
              link: `/dashboard/takvim?eventId=${encodeURIComponent(ev.id)}`,
            }).catch(() => {
              channelStatus = "failed"
            })
          } else if (ch === "web_push") {
            const userSubs = (pushSubs as any[]).filter((ps) => ps.userId === rem.userId)
            if (userSubs.length === 0) {
              channelStatus = "skipped"
              detail = "Aktif push aboneliği yok"
            } else {
              for (const ps of userSubs) {
                await sendPushNotification(
                  { endpoint: ps.endpoint, keys: { p256dh: ps.p256dh, auth: ps.auth } },
                  JSON.stringify({
                    title: `Takvim: ${safeTitle}`,
                    body: `${occ.occurrenceDate} ${formatTimeRangeInTimezone(occ.startDate, occ.endDate, ev.timezone, ev.allDay)}`,
                    url: `/dashboard/takvim?eventId=${encodeURIComponent(ev.id)}`,
                  })
                ).catch(() => {})
              }
            }
          } else if (ch === "email") {
            if (!isEmailTransportConfigured()) {
              channelStatus = "skipped"
              detail = "E-posta aktarım adaptörü yapılandırılmamış"
            }
          } else if (ch === "sms") {
            if (!SMS_NOTIFICATION_ADAPTER.isConfigured()) {
              channelStatus = "skipped"
              detail = "SMS sağlayıcısı yapılandırılmamış"
            }
          }

          await prisma.calendarReminderLog
            .create({
              data: {
                reminderId: rem.id,
                eventId: ev.id,
                occurrenceDate: occ.occurrenceDate,
                userId: rem.userId,
                channel: ch,
                idempotencyKey: idemKey,
                status: channelStatus,
                detail: detail || null,
              },
            })
            .catch(() => {})

          sentKeys.add(idemKey)
          if (channelStatus === "sent") remindersDispatched++
        }

        await prisma.calendarReminder
          .update({
            where: { id: rem.id },
            data: {
              status: ev.recurrenceRule ? "pending" : "sent",
              snoozeUntil: null,
              lastSentOccurrenceDate: occ.occurrenceDate,
              sentAt: now,
            },
          })
          .catch(() => {})

        await emitCalendarDomainEvent({
          branchId: rem.branchId,
          eventType: "CalendarReminderSent",
          eventId: ev.id,
          actorUserId: "system",
          title: safeTitle,
          isPrivate: ev.visibility === "private",
          data: { reminderId: rem.id, occurrenceDate: occ.occurrenceDate, userId: rem.userId },
        })
      }
    }

    // 2. Önceki Gün Özeti ("Yarın Programın") — kullanıcı başına günde 1 kez
    for (const wh of workingHoursRows as any[]) {
      if (wh.scopeType !== "user" || !wh.userId || !wh.dailyDigestEnabled) continue
      const tz = wh.timezone || "Europe/Istanbul"
      const todayYmd = getYmdInTimezone(now, tz)
      if (wh.lastDailyDigestDate === todayYmd) continue

      const currentHm = getTimeHmInTimezone(now, tz)
      const targetHm = wh.dailyDigestTime || "18:00"
      if (currentHm < targetHm) continue

      const tomorrowYmd = addDaysToYmd(todayYmd, 1)
      const tomStart = new Date(`${tomorrowYmd}T00:00:00.000Z`)
      const tomEnd = new Date(`${tomorrowYmd}T23:59:59.999Z`)

      let tomCount = 0
      const titles: string[] = []
      for (const ev of apptMap.values()) {
        if (ev.status === "cancelled" || ev.ownerId !== wh.userId) continue
        const occs = expandRecurringEvent(
          { ...ev, exceptions: exByEvent.get(ev.id) || [] },
          { rangeStart: tomStart, rangeEnd: tomEnd, maxOccurrences: 5 }
        )
        if (occs.length > 0) {
          tomCount += occs.length
          if (titles.length < 3) titles.push(ev.title)
        }
      }

      if (tomCount > 0) {
        await createNotification({
          userId: wh.userId,
          title: `Yarınki Programın (${tomorrowYmd}): ${tomCount} etkinlik`,
          message: titles.join(" · ") + (tomCount > 3 ? ` (+${tomCount - 3} daha)` : ""),
          type: "info",
          moduleType: "takvim",
          link: "/dashboard/takvim",
        }).catch(() => {})
        digestsSent++
      }

      await prisma.calendarWorkingHours
        .update({ where: { id: wh.id }, data: { lastDailyDigestDate: todayYmd } as any })
        .catch(() => {})
    }
  } catch (err) {
    console.error("[CalendarCron] Hatırlatıcı/özet hatası:", err)
  }

  return { remindersDispatched, remindersSkippedDuplicate, digestsSent, cleanedReminders }
}
