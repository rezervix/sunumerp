import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { buildQuoteAnalyticsReport } from "@/lib/calculator/engine"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

export async function GET(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const { searchParams } = new URL(req.url)
    const from = searchParams.get("from")
    const to = searchParams.get("to")
    const customerId = searchParams.get("customerId") || ""
    const pricingModel = searchParams.get("pricingModel") || "all"
    const userId = searchParams.get("userId") || ""

    const [calcs, customers, scenarios, approvals, users] = await Promise.all([
      dbAny.calculationHistory.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      dbAny.customer.findMany({}).catch(() => []),
      dbAny.quoteScenario.findMany({}).catch(() => []),
      dbAny.quoteApprovalRequest.findMany({ orderBy: { createdAt: "desc" } }).catch(() => []),
      dbAny.user.findMany({}).catch(() => []),
    ])

    const customerMap = new Map<string, any>((customers || []).map((c: any) => [c.id, c]))
    const userMap = new Map<string, any>((users || []).map((u: any) => [u.id, u]))

    const fromMs = from ? new Date(from).getTime() : Number.NEGATIVE_INFINITY
    const toMs = to ? new Date(`${to}T23:59:59.999Z`).getTime() : Number.POSITIVE_INFINITY

    const filteredCalcs = (calcs || [])
      .filter((c: any) => {
        if (!capabilities.canManageSettings && c.userId !== payload.userId) return false
        const t = new Date(c.createdAt).getTime()
        if (Number.isFinite(fromMs) && t < fromMs) return false
        if (Number.isFinite(toMs) && t > toMs) return false
        if (customerId && c.customerId !== customerId) return false
        if (pricingModel && pricingModel !== "all" && (c.pricingModel || "legacy_v1") !== pricingModel) {
          return false
        }
        if (userId && c.userId !== userId) return false
        return true
      })
      .map((c: any) => {
        const cust = c.customerId ? customerMap.get(c.customerId) : null
        const usr = c.userId ? userMap.get(c.userId) : null
        return {
          ...c,
          customerName: cust ? cust.company || cust.name : null,
          createdByName: c.createdByName || usr?.fullName || usr?.username || null,
          createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
          validUntil: c.validUntil
            ? c.validUntil instanceof Date
              ? c.validUntil.toISOString()
              : String(c.validUntil)
            : null,
        }
      })

    const calcIdSet = new Set(filteredCalcs.map((c: any) => c.id))
    const filteredScenarios = (scenarios || []).filter((s: any) => calcIdSet.has(s.calculationId))
    const filteredApprovals = (approvals || [])
      .filter((a: any) => calcIdSet.has(a.calculationId) || a.status === "pending")
      .map((a: any) => ({
        ...a,
        currentMarginPct: capabilities.canViewCostAndMargin ? Number(a.currentMarginPct || 0) : 0,
        createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : String(a.createdAt),
      }))

    const report = buildQuoteAnalyticsReport({
      quotes: filteredCalcs,
      scenarios: filteredScenarios,
      approvals: filteredApprovals,
      canViewCostAndMargin: capabilities.canViewCostAndMargin,
    })

    return NextResponse.json({
      report,
      filterOptions: {
        users: (users || []).map((u: any) => ({ id: u.id, name: u.fullName || u.username })),
      },
    })
  } catch (error) {
    console.error("[calculator/v2/reports GET] Error:", error)
    return NextResponse.json({ error: "Rapor oluşturulamadı." }, { status: 500 })
  }
}
