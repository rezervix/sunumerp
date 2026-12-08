/**
 * Hesaplama ve Teklif Motoru v2 (Parça 2) — Zamanlanmış Hatırlatıcı & Süre Dolum Motoru
 *
 * Mevcut `lib/services/cronService.ts` ve `/api/cron/hesaplama-teklif` tarafından çağrılır.
 * Tamamen idempotenttir: her teklif için süre dolum uyarısı (`expiryWarningSentAt`),
 * süre dolumu (`expiredAt`) ve takip hatırlatıcısı (`reminderSentAt`) yalnızca 1 kez üretilir.
 */

import { prisma } from "@/lib/db"
import { createNotification } from "@/lib/services/notificationService"
import { normalizeQuoteStatus } from "../engine"
import { getPart2EnginePolicy, logQuoteActivity } from "./quoteLifecycleService"

const dbAny = prisma as any

export interface QuoteCronReport {
  checkedCount: number
  expiredMarked: number
  expiryWarningsSent: number
  followUpRemindersSent: number
  executedAt: string
}

export async function runQuoteScheduledChecks(nowDate?: Date): Promise<QuoteCronReport> {
  const now = nowDate ?? new Date()
  const nowMs = now.getTime()
  const policy = await getPart2EnginePolicy(null)

  const calcs: any[] = (await dbAny.calculationHistory.findMany({}).catch(() => [])) || []
  const openQuotes = calcs.filter((c) => {
    if (c.isLatestVersion === false) return false
    const st = normalizeQuoteStatus(c.status)
    return st === "sent" || st === "customer_pending" || st === "pending_approval"
  })

  let expiredMarked = 0
  let expiryWarningsSent = 0
  let followUpRemindersSent = 0

  for (const q of openQuotes) {
    const label = `${q.quoteNumber || q.code || q.id.slice(0, 8)} v${q.versionNo || 1}`
    const st = normalizeQuoteStatus(q.status)

    // 1. Geçerlilik süresi dolan teklifleri otomatik "expired" yap
    if (q.validUntil) {
      const validMs = new Date(q.validUntil).getTime()
      if (Number.isFinite(validMs) && validMs < nowMs && !q.expiredAt) {
        await dbAny.calculationHistory
          .update({
            where: { id: q.id },
            data: { status: "expired", expiredAt: now, updatedAt: now },
          })
          .catch(() => null)

        await createNotification({
          userId: q.userId,
          title: `Teklif Süresi Doldu: ${label}`,
          message: `"${q.title || label}" teklifinin geçerlilik tarihi dolduğu için durumu "Süresi Doldu" olarak güncellendi.`,
          type: "warning",
          moduleType: "hesaplama",
          link: `/dashboard/hesaplama-araci?calcId=${q.id}`,
        }).catch(() => null)

        await logQuoteActivity({
          calculationId: q.id,
          quoteGroupId: q.quoteGroupId,
          versionNo: Number(q.versionNo || 1),
          eventType: "quote_expired",
          actorType: "system_cron",
          actorName: "Zamanlanmış Görev",
          summary: "Geçerlilik tarihi dolduğu için otomatik süresi doldu olarak işaretlendi.",
        })
        expiredMarked++
        continue
      }

      // 2. Süresi yaklaşan teklifler için ön uyarı (idempotent)
      const daysLeft = Math.ceil((validMs - nowMs) / 86400000)
      if (
        Number.isFinite(daysLeft) &&
        daysLeft >= 0 &&
        daysLeft <= policy.expiryWarningDaysBefore &&
        !q.expiryWarningSentAt
      ) {
        await dbAny.calculationHistory
          .update({
            where: { id: q.id },
            data: { expiryWarningSentAt: now },
          })
          .catch(() => null)

        await createNotification({
          userId: q.userId,
          title: `Teklif Geçerlilik Uyarısı (${daysLeft} gün): ${label}`,
          message: `"${q.title || label}" teklifinin geçerlilik süresinin dolmasına ${daysLeft} gün kaldı.`,
          type: "warning",
          moduleType: "hesaplama",
          link: `/dashboard/hesaplama-araci?calcId=${q.id}`,
        }).catch(() => null)

        await logQuoteActivity({
          calculationId: q.id,
          quoteGroupId: q.quoteGroupId,
          versionNo: Number(q.versionNo || 1),
          eventType: "expiry_warning_sent",
          actorType: "system_cron",
          actorName: "Zamanlanmış Görev",
          summary: `Geçerlilik bitimine ${daysLeft} gün kala hatırlatma bildirimi gönderildi.`,
        })
        expiryWarningsSent++
      }
    }

    // 3. Gönderilip yanıt alınmayan tekliflerde takip hatırlatıcısı (idempotent)
    if ((st === "sent" || st === "customer_pending") && q.sentAt && !q.reminderSentAt) {
      const sentMs = new Date(q.sentAt).getTime()
      const elapsedDays = (nowMs - sentMs) / 86400000
      if (Number.isFinite(elapsedDays) && elapsedDays >= policy.followUpReminderDays) {
        await dbAny.calculationHistory
          .update({
            where: { id: q.id },
            data: { reminderSentAt: now },
          })
          .catch(() => null)

        await createNotification({
          userId: q.userId,
          title: `Teklif Takip Hatırlatıcısı: ${label}`,
          message: `"${q.title || label}" teklifi ${Math.floor(elapsedDays)} gündür müşteride yanıt bekliyor.`,
          type: "info",
          moduleType: "hesaplama",
          link: `/dashboard/hesaplama-araci?calcId=${q.id}`,
        }).catch(() => null)

        await logQuoteActivity({
          calculationId: q.id,
          quoteGroupId: q.quoteGroupId,
          versionNo: Number(q.versionNo || 1),
          eventType: "follow_up_reminder",
          actorType: "system_cron",
          actorName: "Zamanlanmış Görev",
          summary: `${Math.floor(elapsedDays)} günlük yanıt bekleme sonrası takip hatırlatıcısı gönderildi.`,
        })
        followUpRemindersSent++
      }
    }
  }

  return {
    checkedCount: openQuotes.length,
    expiredMarked,
    expiryWarningsSent,
    followUpRemindersSent,
    executedAt: now.toISOString(),
  }
}
