import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth/server-permission"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import {
  getErpCatalogForCalculator,
  loadActiveEngineReferenceData,
} from "@/lib/calculator/server/calcServerService"
import { listRegisteredExchangeRateProviders } from "@/lib/calculator/server/exchangeRateProvider"
import { prisma } from "@/lib/db"
import { getPart2EnginePolicy } from "@/lib/calculator/server/quoteLifecycleService"

export const dynamic = "force-dynamic"

export async function GET() {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const [refData, erpCatalog, termsTemplates, part2Policy] = await Promise.all([
      loadActiveEngineReferenceData(payload.branchId),
      getErpCatalogForCalculator({
        branchId: payload.branchId,
        canViewCostAndMargin: capabilities.canViewCostAndMargin,
      }),
      (prisma as any).quoteTermsTemplate.findMany({ where: { isActive: true } }).catch(() => []),
      getPart2EnginePolicy(payload.branchId),
    ])

    // Maliyet/marj yetkisi olmayan roller için maliyet kalemleri ve gizli maliyet alanlarını filtrele
    const canCost = capabilities.canViewCostAndMargin
    const safeRateCards = refData.rateCards.map((rc: any) => ({
      ...rc,
      costRate: canCost ? Number(rc.costRate || 0) : 0,
    }))
    const safeBundles = refData.bundles.map((b: any) => ({
      ...b,
      items: (b.items || []).map((it: any) => ({
        ...it,
        unitCost: canCost ? Number(it.unitCost || 0) : 0,
      })),
    }))
    const safeSubscriptionPlans = refData.subscriptionPlans.map((sp: any) => ({
      ...sp,
      recurringCost: canCost ? Number(sp.recurringCost || 0) : 0,
      setupCost: canCost ? Number(sp.setupCost || 0) : 0,
      extraSeatCost: canCost ? Number(sp.extraSeatCost || 0) : 0,
    }))

    // Kullanıcıya görünür şablonlar (ortak yayınlananlar + kendi şablonları)
    const visibleTemplates = refData.templates
      .filter(
        (t: any) =>
          t.isActive !== false &&
          (t.isPublic || t.ownerUserId === payload.userId || capabilities.canManageSettings)
      )
      .map((t: any) => ({
        ...t,
        defaultLines: canCost
          ? t.defaultLines
          : (t.defaultLines || []).map((l: any) => ({ ...l, unitCost: 0 })),
        defaultCostComponents: canCost ? t.defaultCostComponents : [],
      }))

    return NextResponse.json({
      capabilities,
      settings: refData.settings,
      exchangeRateProviders: listRegisteredExchangeRateProviders(),
      taxRates: refData.taxRates,
      withholdingRates: refData.withholdingRates,
      exchangeRates: refData.exchangeRates,
      units: refData.units,
      unitConversions: refData.unitConversions,
      variables: refData.rawVariables,
      rules: refData.rules,
      costComponents: canCost ? refData.rawCostComponents : [],
      tiers: refData.tiers,
      rateCards: safeRateCards,
      bundles: safeBundles,
      subscriptionPlans: safeSubscriptionPlans,
      pricingModelConfigs: refData.pricingModelConfigs,
      templateCategories: refData.templateCategories,
      templates: visibleTemplates,
      termsTemplates: termsTemplates || [],
      part2Policy,
      catalog: erpCatalog,
    })
  } catch (error) {
    console.error("[calculator/v2/bootstrap] Error:", error)
    return NextResponse.json(
      { error: "Hesaplama verileri yüklenirken sunucu hatası oluştu." },
      { status: 500 }
    )
  }
}
