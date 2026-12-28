import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import {
  getCalcCapabilities,
  sanitizeCalculationRecordForRole,
} from "@/lib/calculator/server/authAndMasking"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const { searchParams } = new URL(req.url)
    const q = (searchParams.get("q") || "").trim().toLocaleLowerCase("tr-TR")
    const pricingModel = (searchParams.get("pricingModel") || "").trim()
    const status = (searchParams.get("status") || "").trim()
    const customerId = (searchParams.get("customerId") || "").trim()
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10))
    const pageSize = Math.min(100, Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)))

    const [allCalcs, customers] = await Promise.all([
      dbAny.calculationHistory.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      dbAny.customer.findMany({}).catch(() => []),
    ])

    const customerMap = new Map<string, any>((customers || []).map((c: any) => [c.id, c]))

    // Yöneticiler tüm hesaplamaları, standart kullanıcılar kendi hesaplamalarını görür
    let filtered = (allCalcs || []).filter((rec: any) => {
      if (!capabilities.canManageSettings && rec.userId !== payload.userId) return false
      if (pricingModel && pricingModel !== "all") {
        const recModel = rec.pricingModel || (rec.schemaVersion === 2 ? "fixed" : "legacy_v1")
        if (recModel !== pricingModel) return false
      }
      if (status && status !== "all") {
        const recStatus = rec.status || "calculated"
        if (recStatus !== status) return false
      }
      if (customerId && rec.customerId !== customerId) return false
      if (q) {
        const cust = rec.customerId ? customerMap.get(rec.customerId) : null
        const haystack = [
          rec.code,
          rec.title,
          rec.pricingModel,
          rec.currency,
          rec.notes,
          cust?.company,
          cust?.name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLocaleLowerCase("tr-TR")
        if (!haystack.includes(q)) return false
      }
      return true
    })

    const total = filtered.length
    const start = (page - 1) * pageSize
    const pageItems = filtered.slice(start, start + pageSize).map((rec: any) => {
      const schemaVersion = Number(rec.schemaVersion || 1)
      const cust = rec.customerId ? customerMap.get(rec.customerId) : null
      const normalized = {
        ...rec,
        schemaVersion,
        pricingModel: rec.pricingModel || (schemaVersion === 1 ? "legacy_v1" : "fixed"),
        currency: rec.currency || "TRY",
        status: rec.status || "calculated",
        title:
          rec.title ||
          (schemaVersion === 1
            ? `Klasik v1 Hesaplama (${Number(rec.productCost || 0).toLocaleString("tr-TR")} ₺)`
            : `Hesaplama #${String(rec.id).slice(0, 6)}`),
        grandTotal: Number(rec.grandTotal ?? rec.finalPrice ?? 0),
        customerName: cust ? cust.company || cust.name : null,
      }
      return sanitizeCalculationRecordForRole(normalized, capabilities.canViewCostAndMargin)
    })

    return NextResponse.json({
      data: pageItems,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    })
  } catch (error) {
    console.error("[calculator/v2/calculations GET] Error:", error)
    return NextResponse.json(
      { error: "Hesaplama listesi yüklenemedi." },
      { status: 500 }
    )
  }
}
