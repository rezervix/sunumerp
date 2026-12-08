/**
 * Hesaplama ve Teklif Motoru v2 — Sunucu Yetki, Maliyet/Marj Gizleme ve KVKK Maskeleme
 *
 * Kurallar:
 * - Maliyet ve marj bilgileri yalnızca yetkili rollere (Yönetim, Muhasebe/Finans, Şube Müdürü
 *   veya `financial:read` / `hesaplama:manage` yetkisi olanlar) gösterilir.
 * - Saha Satış vb. roller sunucu yanıtında dahi maliyet/kâr/marj verisi almaz (yalnızca satış fiyatı).
 * - Müşteri iletişim verileri mevcut KVKK maskeleme kalıbıyla (`maskPiiForAi`) maskelenir.
 */

import { prisma } from "@/lib/db"
import {
  checkPermission,
  isSuperAdminUser,
  type AuthPayload,
} from "@/lib/auth/server-permission"
import { maskPiiForAi } from "@/lib/notes-tasks/ai/piiMasker"
import type { EngineCalculationResult } from "../engine"

export interface CalcCapabilities {
  canRead: boolean
  canWrite: boolean
  canViewCostAndMargin: boolean
  canManageSettings: boolean
  canPublishTemplates: boolean
  roleNames: string[]
}

const COST_AUTHORIZED_ROLES = new Set([
  "super admin",
  "yonetim kurulu uyesi",
  "yönetim kurulu üyesi",
  "genel mudur",
  "genel müdür",
  "branch admin",
  "şube müdürü",
  "sube muduru",
  "muhasebe & finans",
  "muhasebe",
  "finans",
  "finans yöneticisi",
  "maliyet uzmanı",
])

const SETTINGS_ADMIN_ROLES = new Set([
  "super admin",
  "yonetim kurulu uyesi",
  "yönetim kurulu üyesi",
  "genel mudur",
  "genel müdür",
  "branch admin",
  "şube müdürü",
  "sube muduru",
  "muhasebe & finans",
])

export async function getCalcCapabilities(payload: AuthPayload): Promise<CalcCapabilities> {
  const superAdmin = await isSuperAdminUser(payload.userId)
  if (superAdmin) {
    return {
      canRead: true,
      canWrite: true,
      canViewCostAndMargin: true,
      canManageSettings: true,
      canPublishTemplates: true,
      roleNames: [payload.roleName || "Super Admin"],
    }
  }

  let roleNames: string[] = []
  try {
    const ubrs = await prisma.userBranchRole.findMany({
      where: { userId: payload.userId },
      include: { role: true },
    })
    roleNames = ubrs
      .map((u: any) => String(u?.role?.name || "").trim())
      .filter(Boolean)
  } catch {
    if (payload.roleName) roleNames = [payload.roleName]
  }
  if (roleNames.length === 0 && payload.roleName) {
    roleNames = [payload.roleName]
  }

  const lowerRoles = roleNames.map((r) => r.toLocaleLowerCase("tr-TR"))

  const [canRead, canWrite, hasFinanceRead, hasCalcManage] = await Promise.all([
    checkPermission(payload.userId, payload.branchId, "hesaplama", "read"),
    checkPermission(payload.userId, payload.branchId, "hesaplama", "create"),
    checkPermission(payload.userId, payload.branchId, "financial", "read"),
    checkPermission(payload.userId, payload.branchId, "hesaplama", "manage"),
  ])

  const hasCostRole = lowerRoles.some((r) => COST_AUTHORIZED_ROLES.has(r))
  const hasSettingsRole = lowerRoles.some((r) => SETTINGS_ADMIN_ROLES.has(r))

  const canViewCostAndMargin = hasCostRole || hasFinanceRead || hasCalcManage
  const canManageSettings = hasSettingsRole || hasCalcManage

  return {
    canRead,
    canWrite: canWrite || canManageSettings,
    canViewCostAndMargin,
    canManageSettings,
    canPublishTemplates: canManageSettings,
    roleNames,
  }
}

/**
 * Yetkisiz (ör. Saha Satış) kullanıcılara giden hesaplama sonucundan tüm maliyet,
 * kâr, marj, markup ve kur-kâr duyarlılığı alanlarını temizler.
 */
export function sanitizeCalculationResultForRole(
  result: EngineCalculationResult,
  canViewCostAndMargin: boolean
): EngineCalculationResult & { costHidden: boolean } {
  if (canViewCostAndMargin) {
    return { ...result, costHidden: false }
  }

  return {
    ...result,
    costHidden: true,
    directCostTotal: 0,
    additionalCostTotal: 0,
    totalCost: 0,
    costLayers: [],
    grossProfit: 0,
    netProfit: 0,
    marginPercent: 0,
    markupPercent: 0,
    marginStatus: "healthy",
    fxSensitivity: [],
    warnings: result.warnings.filter((w) => !w.toLocaleLowerCase("tr-TR").includes("marj")),
    subscriptionSummary: result.subscriptionSummary
      ? {
          ...result.subscriptionSummary,
          monthlyCost: 0,
          monthlyGrossMarginPercent: 0,
          ltvGrossProfit: 0,
        }
      : null,
    lines: result.lines.map((line) => ({
      ...line,
      directCostInSaleCurrency: 0,
      lineProfit: 0,
      lineMarginPercent: 0,
      lineMarkupPercent: 0,
      modelDetails: {
        ...line.modelDetails,
        costPlusBreakdown: undefined,
        bundleBreakdown: line.modelDetails.bundleBreakdown
          ? {
              ...line.modelDetails.bundleBreakdown,
              items: line.modelDetails.bundleBreakdown.items.map((it) => ({
                ...it,
                costTotal: 0,
                profit: 0,
                marginPercent: 0,
              })),
            }
          : undefined,
        subscriptionMetrics: line.modelDetails.subscriptionMetrics
          ? {
              ...line.modelDetails.subscriptionMetrics,
              monthlyCost: 0,
              monthlyGrossMarginPercent: 0,
              ltvGrossProfit: 0,
            }
          : undefined,
      },
    })),
  }
}

/**
 * Kayıtlı hesaplama geçmişi satırından yetkisiz kullanıcı için maliyet/kâr alanlarını gizler.
 */
export function sanitizeCalculationRecordForRole<T extends Record<string, any>>(
  rec: T,
  canViewCostAndMargin: boolean
): T & { costHidden: boolean } {
  if (canViewCostAndMargin) {
    return { ...rec, costHidden: false }
  }
  return {
    ...rec,
    costHidden: true,
    productCost: 0,
    totalCost: 0,
    appliedProfitRate: 0,
    profitAmount: 0,
    grossProfit: null,
    netProfit: null,
    marginPercent: null,
    markupPercent: null,
    marginWarning: false,
    costBreakdownJson: null,
    calculationResultJson: null,
  }
}

/**
 * Müşteri kişisel iletişim bilgilerini mevcut KVKK maskeleme kalıbıyla korur.
 */
export function maskCustomerRecord(
  customer: Record<string, any>,
  canViewFullPii: boolean
) {
  const email = customer.email
    ? canViewFullPii
      ? customer.email
      : maskPiiForAi(customer.email, 120).maskedText
    : null
  const phone = customer.phone
    ? canViewFullPii
      ? customer.phone
      : maskPiiForAi(customer.phone, 60).maskedText
    : null

  return {
    id: String(customer.id),
    name: customer.name || customer.company || "İsimsiz Müşteri",
    company: customer.company || null,
    segment: customer.segment || null,
    status: customer.status || "active",
    email,
    phone,
  }
}
