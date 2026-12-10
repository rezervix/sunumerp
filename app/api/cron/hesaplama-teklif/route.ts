/**
 * Vercel Cron & Manuel Tetikleme — Teklif Hatırlatıcı ve Süre Dolum Kontrolü
 *
 * Yetkilendirme:
 * - Vercel Cron: `Authorization: Bearer <CRON_SECRET>` başlığı
 * - Manuel: Yönetici oturumu (`requirePermission("hesaplama", "update")`)
 */

import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth/server-permission"
import { runQuoteScheduledChecks } from "@/lib/calculator/server/quoteCronEngine"

export const dynamic = "force-dynamic"

async function handleCron(req: Request) {
  const cronSecret = process.env.CRON_SECRET
  const authHeader = req.headers.get("authorization") || ""
  const isCronAuthorized = Boolean(cronSecret && authHeader === `Bearer ${cronSecret}`)

  if (!isCronAuthorized) {
    const guard = await requirePermission("hesaplama", "update")
    if (guard instanceof NextResponse) return guard
  }

  try {
    const report = await runQuoteScheduledChecks()
    return NextResponse.json({ success: true, report })
  } catch (error) {
    console.error("[cron/hesaplama-teklif] Error:", error)
    return NextResponse.json({ error: "Teklif zamanlanmış kontrolü başarısız oldu." }, { status: 500 })
  }
}

export async function GET(req: Request) {
  return handleCron(req)
}

export async function POST(req: Request) {
  return handleCron(req)
}
