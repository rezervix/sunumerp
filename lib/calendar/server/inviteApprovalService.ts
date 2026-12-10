/**
 * Takvim Modülü — Davet (RSVP), Dış Token Yanıtı, Yeni Zaman Önerisi ve Onay Akışı Servisi (B)
 */

import crypto from "node:crypto"
import { prisma } from "@/lib/db"
import { createNotification } from "@/lib/services/notificationService"
import type { CalendarAttendeeResponse } from "../pure/types"
import type {
  CalendarApprovalRuleDTO,
  CalendarApprovalRuleType,
  CalendarApprovalStatus,
  CalendarShareDTO,
} from "../pure/part2Types"
import { generateIcsCalendar } from "../pure/ics"
import { formatTimeRangeInTimezone, getYmdInTimezone } from "../pure/timezone"
import { logCalendarAudit, type CalendarActor } from "./authHelper"
import { canRespondOnBehalf, resolveEffectiveShare } from "./accessControl"
import { emitCalendarDomainEvent } from "./eventBusAndWebhooks"

export function isEmailTransportConfigured(): boolean {
  return Boolean(
    (process.env.SMTP_HOST && process.env.SMTP_USER) || process.env.RESEND_API_KEY
  )
}

/**
 * Katılımcılara tahmin edilemez 256-bit süreli RSVP token'ı üretir ve bildirim/ICS hazırlar.
 */
export async function issueAttendeeInvitesAndNotify(params: {
  eventId: string
  branchId: string
  title: string
  startDate: string
  endDate: string
  timezone: string
  location?: string | null
  description?: string | null
  version: number
  isPrivate: boolean
  mode: "invite" | "update" | "cancel"
  actor: CalendarActor
  cancelReason?: string | null
}) {
  const attendees = await prisma.calendarAttendee
    .findMany({ where: { eventId: params.eventId } })
    .catch(() => [])
  if (!attendees || attendees.length === 0) return

  const expiresAt = new Date(Date.now() + 30 * 86400000)
  const ymd = getYmdInTimezone(params.startDate, params.timezone)
  const rangeLabel = formatTimeRangeInTimezone(params.startDate, params.endDate, params.timezone)
  const titleLabel = params.isPrivate ? "Özel Toplantı" : params.title

  const notifTitle =
    params.mode === "cancel"
      ? `Toplantı İptal Edildi: ${titleLabel}`
      : params.mode === "update"
        ? `Toplantı Güncellendi (v${params.version}): ${titleLabel}`
        : `Takvim Daveti: ${titleLabel}`

  const notifMsg =
    params.mode === "cancel"
      ? `${ymd} ${rangeLabel} tarihli etkinlik iptal edildi.${params.cancelReason ? ` Neden: ${params.cancelReason}` : ""}`
      : `${ymd} ${rangeLabel}${params.location && !params.isPrivate ? ` · ${params.location}` : ""}`

  for (const att of attendees as any[]) {
    let token = att.rsvpToken
    if (!token) {
      token = crypto.randomBytes(24).toString("base64url")
      await prisma.calendarAttendee
        .update({
          where: { id: att.id },
          data: {
            rsvpToken: token,
            rsvpTokenExpiresAt: expiresAt,
            invitedAt: new Date(),
            lastNotifiedVersion: params.version,
          } as any,
        })
        .catch(() => {})
    } else {
      await prisma.calendarAttendee
        .update({
          where: { id: att.id },
          data: { lastNotifiedVersion: params.version } as any,
        })
        .catch(() => {})
    }

    // İç kullanıcıya uygulama içi bildirim gönder
    if (att.userId && att.userId !== params.actor.userId) {
      await createNotification({
        userId: att.userId,
        title: notifTitle,
        message: notifMsg,
        type: params.mode === "cancel" ? "warning" : "info",
        moduleType: "takvim",
        link: `/dashboard/takvim?eventId=${encodeURIComponent(params.eventId)}`,
      }).catch(() => {})
    }
  }
}

/** Dış davetli için giriş gerektirmeyen salt-okunur davet detayını döner */
export async function getPublicRsvpInvite(token: string) {
  if (!token || token.length < 16) {
    return { status: 404 as const, error: "Geçersiz davet bağlantısı." }
  }
  const att = (await prisma.calendarAttendee
    .findFirst({ where: { rsvpToken: token } as any })
    .catch(() => null)) as any
  if (!att) {
    return { status: 404 as const, error: "Davet bağlantısı bulunamadı." }
  }
  if (att.rsvpTokenExpiresAt && new Date(att.rsvpTokenExpiresAt).getTime() < Date.now()) {
    return { status: 410 as const, error: "Bu davet bağlantısının süresi dolmuştur." }
  }

  const ev = (await prisma.appointment.findUnique({ where: { id: att.eventId } }).catch(() => null)) as any
  if (!ev) {
    return { status: 404 as const, error: "İlgili etkinlik artık mevcut değil." }
  }

  const startIso = new Date(ev.startDate ?? ev.startTime).toISOString()
  const endIso = new Date(ev.endDate ?? ev.endTime ?? new Date(startIso).getTime() + 3600000).toISOString()
  const ics = generateIcsCalendar(
    [
      {
        uid: ev.icsUid || `${ev.id}@sunum-erp`,
        sequence: ev.version ?? 1,
        title: ev.title,
        description: ev.description ?? null,
        location: ev.location ?? null,
        videoUrl: ev.videoUrl ?? null,
        startDate: startIso,
        endDate: endIso,
        allDay: Boolean(ev.allDay),
        allDayStartDate: ev.allDayStartDate ?? null,
        allDayEndDate: ev.allDayEndDate ?? null,
        timezone: ev.timezone || "Europe/Istanbul",
        status: ev.status || "scheduled",
        visibility: "team",
      },
    ],
    { maskPrivate: false }
  )

  return {
    status: 200 as const,
    invite: {
      attendeeId: att.id,
      displayName: att.displayName || att.email || "Davetli",
      email: att.email || null,
      role: att.role || "required",
      responseStatus: (att.responseStatus || "needs_action") as CalendarAttendeeResponse,
      comment: att.comment ?? null,
      proposedStartDate: att.proposedStartDate ? new Date(att.proposedStartDate).toISOString() : null,
      proposedEndDate: att.proposedEndDate ? new Date(att.proposedEndDate).toISOString() : null,
      proposedNote: att.proposedNote ?? null,
      event: {
        id: ev.id,
        title: ev.title,
        startDate: startIso,
        endDate: endIso,
        allDay: Boolean(ev.allDay),
        timezone: ev.timezone || "Europe/Istanbul",
        location: ev.location ?? null,
        videoUrl: ev.videoUrl ?? null,
        status: ev.status || "scheduled",
        version: ev.version ?? 1,
      },
      icsContent: ics,
    },
  }
}

export async function submitPublicRsvpResponse(
  token: string,
  input: {
    responseStatus: CalendarAttendeeResponse
    comment?: string | null
    proposedStartDate?: string | null
    proposedEndDate?: string | null
    proposedNote?: string | null
  }
) {
  const existing = await getPublicRsvpInvite(token)
  if (existing.status !== 200) return existing

  const attId = existing.invite.attendeeId
  const evId = existing.invite.event.id
  const ev = (await prisma.appointment.findUnique({ where: { id: evId } }).catch(() => null)) as any

  await prisma.calendarAttendee.update({
    where: { id: attId },
    data: {
      responseStatus: input.responseStatus,
      comment: input.comment ?? null,
      respondedAt: new Date(),
      proposedStartDate: input.proposedStartDate ? new Date(input.proposedStartDate) : null,
      proposedEndDate: input.proposedEndDate ? new Date(input.proposedEndDate) : null,
      proposedNote: input.proposedNote ?? null,
    } as any,
  })

  const ownerId = ev?.ownerId || ev?.userId
  const labelMap: Record<CalendarAttendeeResponse, string> = {
    accepted: "Kabul etti",
    declined: "Reddetti",
    tentative: "Belki dedi",
    needs_action: "Yanıtını sıfırladı",
  }

  if (ownerId) {
    await createNotification({
      userId: ownerId,
      title: `Davet Yanıtı: ${existing.invite.event.title}`,
      message: `${existing.invite.displayName} daveti ${labelMap[input.responseStatus]}${
        input.proposedStartDate ? " (yeni zaman önerdi)" : ""
      }.`,
      type: input.responseStatus === "declined" ? "warning" : "info",
      moduleType: "takvim",
      link: `/dashboard/takvim?eventId=${encodeURIComponent(evId)}`,
    }).catch(() => {})
  }

  await emitCalendarDomainEvent({
    branchId: ev?.branchId || "local-debug-branch",
    eventType: "CalendarEventResponded",
    eventId: evId,
    actorUserId: "external-rsvp",
    title: existing.invite.event.title,
    isPrivate: ev?.visibility === "private",
    data: {
      attendeeName: existing.invite.displayName,
      responseStatus: input.responseStatus,
      proposedStartDate: input.proposedStartDate ?? null,
    },
  })

  return { status: 200 as const, success: true }
}

/** İç kullanıcı (veya delege "X adına Y") davet yanıtı */
export async function submitInternalRsvpResponse(
  eventId: string,
  input: {
    responseStatus: CalendarAttendeeResponse
    comment?: string | null
    proposedStartDate?: string | null
    proposedEndDate?: string | null
    proposedNote?: string | null
    onBehalfOfUserId?: string | null
  },
  actor: CalendarActor,
  shares: CalendarShareDTO[]
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const targetUserId = input.onBehalfOfUserId || actor.userId
  if (
    targetUserId !== actor.userId &&
    !canRespondOnBehalf(targetUserId, { userId: actor.userId, isAdmin: actor.isAdmin, department: actor.department }, shares)
  ) {
    return { ok: false, status: 403, error: "Bu kullanıcı adına davetlere yanıt verme yetkiniz (delege) yok." }
  }

  const ev = (await prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null)) as any
  if (!ev) return { ok: false, status: 404, error: "Etkinlik bulunamadı." }

  const attendees = (await prisma.calendarAttendee.findMany({ where: { eventId } }).catch(() => [])) as any[]
  let att = attendees.find((a) => a.userId === targetUserId)

  if (!att) {
    // Sahip/katılımcı kaydı yoksa oluştur
    const targetUser = await prisma.user.findUnique({ where: { id: targetUserId } }).catch(() => null)
    att = await prisma.calendarAttendee.create({
      data: {
        eventId,
        userId: targetUserId,
        email: (targetUser as any)?.email ?? null,
        displayName: (targetUser as any)?.fullName || (targetUser as any)?.name || "Kullanıcı",
        role: "required",
        responseStatus: input.responseStatus,
        comment: input.comment ?? null,
        respondedAt: new Date(),
        proposedStartDate: input.proposedStartDate ? new Date(input.proposedStartDate) : null,
        proposedEndDate: input.proposedEndDate ? new Date(input.proposedEndDate) : null,
        proposedNote: input.proposedNote ?? null,
      } as any,
    })
  } else {
    await prisma.calendarAttendee.update({
      where: { id: att.id },
      data: {
        responseStatus: input.responseStatus,
        comment: input.comment ?? null,
        respondedAt: new Date(),
        proposedStartDate: input.proposedStartDate ? new Date(input.proposedStartDate) : null,
        proposedEndDate: input.proposedEndDate ? new Date(input.proposedEndDate) : null,
        proposedNote: input.proposedNote ?? null,
      } as any,
    })
  }

  await logCalendarAudit({
    actor,
    action: "RESPOND_CALENDAR_INVITE",
    resourceId: eventId,
    ownerId: targetUserId,
    summary: `Davet yanıtlandı: ${input.responseStatus}${input.proposedStartDate ? " (yeni zaman önerildi)" : ""}`,
  })

  if (ev.ownerId && ev.ownerId !== actor.userId) {
    await createNotification({
      userId: ev.ownerId,
      title: `Davet Yanıtı: ${ev.visibility === "private" ? "Özel Etkinlik" : ev.title}`,
      message: `${actor.fullName} yanıt verdi (${input.responseStatus}).`,
      type: "info",
      moduleType: "takvim",
      link: `/dashboard/takvim?eventId=${encodeURIComponent(eventId)}`,
    }).catch(() => {})
  }

  await emitCalendarDomainEvent({
    branchId: ev.branchId || actor.branchId,
    eventType: "CalendarEventResponded",
    eventId,
    actorUserId: actor.userId,
    title: ev.title,
    isPrivate: ev.visibility === "private",
    data: { targetUserId, responseStatus: input.responseStatus },
  })

  return { ok: true }
}

// ── ONAY KURALLARI & KAYNAK/YÖNETİCİ ONAY KUYRUĞU ──

export async function listApprovalRules(branchId: string): Promise<CalendarApprovalRuleDTO[]> {
  const rows = await prisma.calendarApprovalRule.findMany({ where: { branchId } }).catch(() => [])
  return (rows as any[]).map((r) => ({
    id: r.id,
    branchId: r.branchId,
    name: r.name,
    ruleType: r.ruleType as CalendarApprovalRuleType,
    targetOwnerId: r.targetOwnerId ?? null,
    targetResourceId: r.targetResourceId ?? null,
    targetCategoryId: r.targetCategoryId ?? null,
    approverUserId: r.approverUserId ?? null,
    approverRoleName: r.approverRoleName ?? null,
    isActive: r.isActive !== false,
  }))
}

export async function evaluateApprovalRequirement(params: {
  branchId: string
  ownerId: string | null
  resourceIds: string[]
  categoryId: string | null
  actor: CalendarActor
  shares: CalendarShareDTO[]
}): Promise<{ requiresApproval: boolean; matchedRule?: CalendarApprovalRuleDTO; approverUserId?: string | null }> {
  const rules = (await listApprovalRules(params.branchId)).filter((r) => r.isActive)
  if (rules.length === 0) return { requiresApproval: false }

  for (const rule of rules) {
    // Kural 1: Yönetici/sahip takvimine asistan/delege dışı ekleme
    if (
      rule.ruleType === "owner_non_delegate" &&
      params.ownerId &&
      (!rule.targetOwnerId || rule.targetOwnerId === params.ownerId) &&
      params.ownerId !== params.actor.userId
    ) {
      const share = resolveEffectiveShare(params.shares, params.ownerId, {
        userId: params.actor.userId,
        isAdmin: params.actor.isAdmin,
        department: params.actor.department,
      })
      if (!share.isAssistant && share.level !== "delegate") {
        return {
          requiresApproval: true,
          matchedRule: rule,
          approverUserId: rule.approverUserId || params.ownerId,
        }
      }
    }

    // Kural 2: Belirli kaynak/oda rezervasyonu onayı
    if (
      rule.ruleType === "resource" &&
      rule.targetResourceId &&
      params.resourceIds.includes(rule.targetResourceId)
    ) {
      const approver = rule.approverUserId
      if (approver && approver !== params.actor.userId && !params.actor.isAdmin) {
        return { requiresApproval: true, matchedRule: rule, approverUserId: approver }
      }
    }

    // Kural 3: Belirli kategori onayı
    if (
      rule.ruleType === "category" &&
      rule.targetCategoryId &&
      params.categoryId === rule.targetCategoryId
    ) {
      const approver = rule.approverUserId
      if (approver && approver !== params.actor.userId && !params.actor.isAdmin) {
        return { requiresApproval: true, matchedRule: rule, approverUserId: approver }
      }
    }
  }

  return { requiresApproval: false }
}

export async function listPendingApprovalRequests(actor: CalendarActor) {
  const [appts, bookings, resources, users, rules] = await Promise.all([
    prisma.appointment.findMany({ where: { branchId: actor.branchId } }).catch(() => []),
    prisma.calendarResourceBooking.findMany({ where: { branchId: actor.branchId } }).catch(() => []),
    prisma.calendarResource.findMany({ where: { branchId: actor.branchId } }).catch(() => []),
    prisma.user.findMany().catch(() => []),
    listApprovalRules(actor.branchId),
  ])

  const resMap = new Map<string, string>()
  for (const r of resources as any[]) resMap.set(r.id, r.name)
  const userMap = new Map<string, string>()
  for (const u of users as any[]) userMap.set(u.id, u.fullName || u.name || u.username || "Kullanıcı")

  const pending = (appts as any[])
    .filter((a) => a.approvalStatus === "pending_approval")
    .filter((a) => {
      if (actor.isAdmin) return true
      if (a.ownerId === actor.userId) return true
      if (rules.some((r) => r.approverUserId === actor.userId)) return true
      return a.createdById === actor.userId
    })
    .map((a) => {
      const evBookings = (bookings as any[]).filter((b) => b.eventId === a.id && b.status !== "cancelled")
      return {
        id: a.id,
        title: a.visibility === "private" && a.ownerId !== actor.userId ? "Meşgul (Özel Talep)" : a.title,
        startDate: new Date(a.startDate ?? a.startTime).toISOString(),
        endDate: new Date(a.endDate ?? a.endTime ?? a.startDate).toISOString(),
        ownerId: a.ownerId ?? a.userId ?? null,
        ownerName: userMap.get(a.ownerId ?? a.userId) || "Kullanıcı",
        requestedById: a.createdById ?? null,
        requestedByName: userMap.get(a.createdById) || "Kullanıcı",
        approvalStatus: a.approvalStatus as CalendarApprovalStatus,
        approvalRequestedAt: a.approvalRequestedAt ? new Date(a.approvalRequestedAt).toISOString() : null,
        approvalNote: a.approvalNote ?? null,
        resourceNames: evBookings.map((b) => resMap.get(b.resourceId) || b.resourceId),
        canDecide:
          actor.isAdmin ||
          a.ownerId === actor.userId ||
          rules.some((r) => r.approverUserId === actor.userId),
      }
    })

  return { pending, rules }
}

export async function decideCalendarApproval(
  eventId: string,
  decision: "approve" | "reject",
  note: string | null,
  actor: CalendarActor
): Promise<{ ok: true; approvalStatus: CalendarApprovalStatus } | { ok: false; status: number; error: string }> {
  const ev = (await prisma.appointment.findUnique({ where: { id: eventId } }).catch(() => null)) as any
  if (!ev) return { ok: false, status: 404, error: "Etkinlik bulunamadı." }

  const rules = await listApprovalRules(actor.branchId)
  const canDecide =
    actor.isAdmin ||
    ev.ownerId === actor.userId ||
    rules.some((r) => r.approverUserId === actor.userId)

  if (!canDecide) {
    return { ok: false, status: 403, error: "Bu talep üzerinde onay/ret yetkiniz yok." }
  }

  const nextApprovalStatus: CalendarApprovalStatus = decision === "approve" ? "approved" : "rejected"
  await prisma.appointment.update({
    where: { id: eventId },
    data: {
      approvalStatus: nextApprovalStatus,
      approvedById: actor.userId,
      approvedAt: new Date(),
      approvalNote: note ?? null,
      ...(decision === "reject" ? { status: "cancelled", cancelledAt: new Date(), cancelReason: note || "Onay reddedildi" } : {}),
    } as any,
  })

  if (decision === "reject") {
    // Reddedilen talebin kaynak blokajını serbest bırak
    const bookings = await prisma.calendarResourceBooking.findMany({ where: { eventId } }).catch(() => [])
    for (const b of bookings as any[]) {
      await prisma.calendarResourceBooking
        .update({ where: { id: b.id }, data: { status: "cancelled" } })
        .catch(() => {})
    }
  }

  if (ev.createdById && ev.createdById !== actor.userId) {
    await createNotification({
      userId: ev.createdById,
      title:
        decision === "approve"
          ? `Takvim Talebi Onaylandı: ${ev.title}`
          : `Takvim Talebi Reddedildi: ${ev.title}`,
      message: note || (decision === "approve" ? "Rezervasyon/etkinlik onaylandı." : "Talep reddedildi."),
      type: decision === "approve" ? "success" : "warning",
      moduleType: "takvim",
      link: `/dashboard/takvim?eventId=${encodeURIComponent(eventId)}`,
    }).catch(() => {})
  }

  await logCalendarAudit({
    actor,
    action: decision === "approve" ? "APPROVE_CALENDAR_EVENT" : "REJECT_CALENDAR_EVENT",
    resourceId: eventId,
    ownerId: ev.ownerId,
    summary: `Takvim onay talebi ${decision === "approve" ? "onaylandı" : "reddedildi"}${note ? `: ${note}` : ""}`,
  })

  return { ok: true, approvalStatus: nextApprovalStatus }
}
