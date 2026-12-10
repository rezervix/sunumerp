/**
 * Hesaplama ve Teklif Motoru v2 — Fiyat Kural Motoru (Saf Modül)
 *
 * Koşullar: müşteri segmenti/kategorisi, kampanya kodu, ilk sipariş,
 * miktar eşiği, tutar eşiği, fiyat modeli, para birimi, tarih aralığı.
 * Çakışma çözümü: stack | highest_priority | exclusive | best_for_customer.
 */

import { mulPercent, roundMoney } from "./money"
import type {
  AppliedRuleTrace,
  PricingRuleInput,
  RoundingMode,
} from "./types"

export interface RuleEvaluationContext {
  customerSegment?: string | null
  campaignCode?: string | null
  isFirstOrder?: boolean
  totalQuantity: number
  subtotalAmount: number
  shippingAmount: number
  pricingModels: string[]
  currency: string
  asOfDate?: string
  roundingMode?: RoundingMode
}

export interface RuleEvaluationOutput {
  discountTotal: number
  surchargeTotal: number
  freeShippingApplied: boolean
  traces: AppliedRuleTrace[]
}

function ruleMatches(rule: PricingRuleInput, ctx: RuleEvaluationContext): { matched: boolean; reason?: string } {
  if (rule.isActive === false) {
    return { matched: false, reason: "Kural pasif" }
  }

  const nowTime = ctx.asOfDate ? new Date(ctx.asOfDate).getTime() : Date.now()
  if (rule.effectiveFrom) {
    const fromTime = new Date(rule.effectiveFrom).getTime()
    if (Number.isFinite(fromTime) && nowTime < fromTime) {
      return { matched: false, reason: "Başlangıç tarihinden önce" }
    }
  }
  if (rule.effectiveTo) {
    const toTime = new Date(rule.effectiveTo).getTime()
    if (Number.isFinite(toTime) && nowTime > toTime) {
      return { matched: false, reason: "Geçerlilik süresi dolmuş" }
    }
  }

  const cond = rule.conditions || {}

  if (cond.customerSegments && cond.customerSegments.length > 0) {
    const seg = (ctx.customerSegment || "").trim().toLowerCase()
    const allowed = cond.customerSegments.map((s) => s.trim().toLowerCase())
    if (!seg || !allowed.includes(seg)) {
      return { matched: false, reason: "Müşteri segmenti uyuşmuyor" }
    }
  }

  if (cond.campaignCode && cond.campaignCode.trim().length > 0) {
    const inputCode = (ctx.campaignCode || "").trim().toUpperCase()
    if (inputCode !== cond.campaignCode.trim().toUpperCase()) {
      return { matched: false, reason: "Kampanya kodu eşleşmedi" }
    }
  }

  if (cond.firstOrderOnly && !ctx.isFirstOrder) {
    return { matched: false, reason: "İlk sipariş koşulu sağlanmadı" }
  }

  if (typeof cond.minQuantity === "number" && ctx.totalQuantity < cond.minQuantity) {
    return { matched: false, reason: `Minimum miktar (${cond.minQuantity}) altında` }
  }
  if (typeof cond.maxQuantity === "number" && ctx.totalQuantity > cond.maxQuantity) {
    return { matched: false, reason: `Maksimum miktar (${cond.maxQuantity}) üzerinde` }
  }

  if (typeof cond.minSubtotal === "number" && ctx.subtotalAmount < cond.minSubtotal) {
    return { matched: false, reason: `Minimum tutar (${cond.minSubtotal}) altında` }
  }
  if (typeof cond.maxSubtotal === "number" && ctx.subtotalAmount > cond.maxSubtotal) {
    return { matched: false, reason: `Maksimum tutar (${cond.maxSubtotal}) üzerinde` }
  }

  if (cond.pricingModels && cond.pricingModels.length > 0) {
    const hasMatch = ctx.pricingModels.some((m) => cond.pricingModels!.includes(m))
    if (!hasMatch) {
      return { matched: false, reason: "Fiyat modeli koşulu eşleşmedi" }
    }
  }

  if (cond.currencies && cond.currencies.length > 0) {
    const cur = ctx.currency.toUpperCase()
    if (!cond.currencies.map((c) => c.toUpperCase()).includes(cur)) {
      return { matched: false, reason: "Para birimi koşulu eşleşmedi" }
    }
  }

  return { matched: true }
}

function computeRuleImpact(
  rule: PricingRuleInput,
  baseAmount: number,
  shippingAmount: number,
  mode: RoundingMode
): number {
  switch (rule.effectType) {
    case "discount_percent":
      return -mulPercent(baseAmount, Math.max(0, Math.min(100, rule.effectValue)), mode)
    case "discount_amount":
      return -Math.min(baseAmount, roundMoney(Math.max(0, rule.effectValue), mode))
    case "surcharge_percent":
      return mulPercent(baseAmount, Math.max(0, rule.effectValue), mode)
    case "surcharge_amount":
      return roundMoney(Math.max(0, rule.effectValue), mode)
    case "free_shipping":
      return -roundMoney(Math.max(0, shippingAmount), mode)
    default:
      return 0
  }
}

/**
 * Kuralları öncelik sırasına göre değerlendirir ve çakışma çözümü uygular.
 */
export function evaluatePricingRules(
  rules: PricingRuleInput[],
  ctx: RuleEvaluationContext
): RuleEvaluationOutput {
  const mode = ctx.roundingMode ?? "half_up"
  const sorted = [...rules].sort((a, b) => a.priority - b.priority)

  const matchedRules: Array<{ rule: PricingRuleInput; estImpact: number }> = []
  const traces: AppliedRuleTrace[] = []

  for (const rule of sorted) {
    const check = ruleMatches(rule, ctx)
    if (!check.matched) {
      traces.push({
        ruleId: rule.id,
        code: rule.code,
        name: rule.name,
        priority: rule.priority,
        conflictResolution: rule.conflictResolution,
        effectType: rule.effectType,
        effectValue: rule.effectValue,
        matched: false,
        applied: false,
        skippedReason: check.reason,
        impactAmount: 0,
      })
      continue
    }

    const estImpact = computeRuleImpact(rule, ctx.subtotalAmount, ctx.shippingAmount, mode)
    matchedRules.push({ rule, estImpact })
  }

  // Çakışma çözümü:
  // 1) "exclusive" kural eşleştiyse en yüksek öncelikli exclusive tek başına uygulanır.
  const firstExclusive = matchedRules.find((m) => m.rule.conflictResolution === "exclusive")
  // 2) "best_for_customer" kuralları varsa aralarında müşteri lehine en yüksek indirimi (en negatif etkiyi) seç.
  const bestForCustomerGroup = matchedRules.filter((m) => m.rule.conflictResolution === "best_for_customer")
  const bestCustomerWinner =
    bestForCustomerGroup.length > 0
      ? bestForCustomerGroup.reduce((best, cur) => (cur.estImpact < best.estImpact ? cur : best))
      : null
  // 3) "highest_priority" kuralları varsa aralarında en küçük priority değerine sahip olan kazanır.
  const highestPrioGroup = matchedRules.filter((m) => m.rule.conflictResolution === "highest_priority")
  const highestPrioWinner = highestPrioGroup[0] ?? null

  let runningBase = Math.max(0, ctx.subtotalAmount)
  let discountTotal = 0
  let surchargeTotal = 0
  let freeShippingApplied = false

  for (const { rule } of matchedRules) {
    let apply = true
    let skippedReason: string | undefined

    if (firstExclusive && rule.id !== firstExclusive.rule.id) {
      apply = false
      skippedReason = `Münhasır (exclusive) kural '${firstExclusive.rule.code}' nedeniyle atlandı`
    } else if (
      rule.conflictResolution === "best_for_customer" &&
      bestCustomerWinner &&
      rule.id !== bestCustomerWinner.rule.id
    ) {
      apply = false
      skippedReason = `Müşteri lehine daha avantajlı kural '${bestCustomerWinner.rule.code}' seçildi`
    } else if (
      rule.conflictResolution === "highest_priority" &&
      highestPrioWinner &&
      rule.id !== highestPrioWinner.rule.id
    ) {
      apply = false
      skippedReason = `Daha yüksek öncelikli kural '${highestPrioWinner.rule.code}' uygulandı`
    }

    if (!apply) {
      traces.push({
        ruleId: rule.id,
        code: rule.code,
        name: rule.name,
        priority: rule.priority,
        conflictResolution: rule.conflictResolution,
        effectType: rule.effectType,
        effectValue: rule.effectValue,
        matched: true,
        applied: false,
        skippedReason,
        impactAmount: 0,
      })
      continue
    }

    const impact = computeRuleImpact(rule, runningBase, ctx.shippingAmount, mode)
    if (rule.effectType === "free_shipping") {
      freeShippingApplied = true
    } else if (impact < 0) {
      const disc = Math.min(runningBase, Math.abs(impact))
      discountTotal = roundMoney(discountTotal + disc, mode)
      runningBase = roundMoney(Math.max(0, runningBase - disc), mode)
    } else if (impact > 0) {
      surchargeTotal = roundMoney(surchargeTotal + impact, mode)
      runningBase = roundMoney(runningBase + impact, mode)
    }

    traces.push({
      ruleId: rule.id,
      code: rule.code,
      name: rule.name,
      priority: rule.priority,
      conflictResolution: rule.conflictResolution,
      effectType: rule.effectType,
      effectValue: rule.effectValue,
      matched: true,
      applied: true,
      impactAmount: impact,
    })
  }

  return {
    discountTotal,
    surchargeTotal,
    freeShippingApplied,
    traces,
  }
}
