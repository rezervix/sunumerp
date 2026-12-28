/**
 * Vercel Cron & Manuel Tetikleme — Takvim Hatırlatıcıları, Günlük Özet, Otomatik Modül Senkronu ve Temizlik
 *
 * Yetkilendirme:
 * - Vercel Cron: `Authorization: Bearer <CRON_SECRET>` başlığı
 * - Manuel: Yönetici oturumu (`requirePermission("takvim", "update")`)
 */

import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth/server-permission"
import { runCalendarScheduledChecks } from "@/lib/calendar/server/reminderAndCronService"
import { syncAutoModuleEvents } from "@/lib/calendar/server/autoSyncService"
import { prisma } from "@/lib/db"

export const dynamic = "force-dynamic"

async function handleCron(req: Request) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.get("authorization") || ""
  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)

  if (!isCronAuthorized) {
    const guard = await requirePermission("takvim", "update")
    if (guard instanceof NextResponse) return guard
  }

  try {
    const reminderReport = await runCalendarScheduledChecks()
    const branches = await prisma.branch.findMany().catch(() => [{ id: "local-debug-branch" }])
    let autoCreated = 0
    let autoUpdated = 0
    let autoRemoved = 0
    for (const b of branches as any[]) {
      const s = await syncAutoModuleEvents(b.id)
      autoCreated += s.created
      autoUpdated += s.updated
      autoRemoved += s.removed
    }

    return NextResponse.json({
      success: true,
      reminderReport,
      autoSyncReport: { created: autoCreated, updated: autoUpdated, removed: autoRemoved },
    })
  } catch (err) {
    console.error("[cron/takvim] Error:", err)
    return NextResponse.json({ error: "Takvim zamanlanmış işi başarısız oldu." }, { status: 500 })
  }
}

export async function GET(req: Request) {
  return handleCron(req)
}

export async function POST(req: Request) {
  return handleCron(req)
}
