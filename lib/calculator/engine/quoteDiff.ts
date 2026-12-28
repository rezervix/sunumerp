/**
 * Hesaplama ve Teklif Motoru v2 (Parça 2) — Saf Sürüm Karşılaştırma (Diff) ve Teklif Durumları
 * Sunucu ve istemci ortak kullanır; sunucu bağımlılığı YOKTUR.
 */

import { roundDecimal, roundMoney, safeDiv } from "./money"

export type QuoteLifecycleStatus =
  | "draft"
  | "pending_approval"
  | "sent"
  | "customer_pending"
  | "approved"
  | "rejected"
  | "expired"
  | "converted"

export const QUOTE_STATUS_META: Record<
  string,
  { label: string; tone: "neutral" | "brand" | "ok" | "warn" | "bad" }
> = {
  draft: { label: "Taslak", tone: "neutral" },
  calculated: { label: "Taslak", tone: "neutral" },
  pending_approval: { label: "Onay Bekliyor", tone: "warn" },
  sent: { label: "Gönderildi", tone: "brand" },
  quoted: { label: "Gönderildi", tone: "brand" },
  customer_pending: { label: "Müşteride Beklemede", tone: "warn" },
  approved: { label: "Onaylandı", tone: "ok" },
  rejected: { label: "Reddedildi", tone: "bad" },
  expired: { label: "Süresi Doldu", tone: "bad" },
  converted: { label: "Siparişe Dönüştü", tone: "ok" },
  archived: { label: "Arşiv", tone: "neutral" },
}

export function normalizeQuoteStatus(raw?: string | null): QuoteLifecycleStatus {
  const s = (raw || "draft").toLowerCase()
  if (s === "calculated") return "draft"
  if (s === "quoted") return "sent"
  if (
    s === "draft" ||
    s === "pending_approval" ||
    s === "sent" ||
    s === "customer_pending" ||
    s === "approved" ||
    s === "rejected" ||
    s === "expired" ||
    s === "converted"
  ) {
    return s
  }
  return "draft"
}

export function formatQuotePdfCode(quoteNumber: string | null | undefined, versionNo: number): string {
  const cleanNum = (quoteNumber || "GENEL").replace(/[^A-Za-z0-9_-]/g, "")
  return `Teklif_${cleanNum}_v${Math.max(1, versionNo || 1)}`
}

export interface DiffableLine {
  id?: string
  name: string
  productId?: string | null
  inventoryItemId?: string | null
  quantity: number
  unitCode?: string
  unitPrice: number
  discountPercent?: number
  taxRatePercent?: number
  lineNetAmount?: number
  lineTaxAmount?: number
  lineGrossAmount?: number
  lineCostTotal?: number
  lineMarginPercent?: number
}

export interface DiffableVersion {
  id: string
  quoteNumber?: string | null
  code?: string | null
  versionNo: number
  title?: string | null
  status?: string | null
  currency?: string | null
  createdAt?: string | null
  createdByName?: string | null
  revisionReason?: string | null
  subtotalAmount?: number | null
  discountAmount?: number | null
  taxAmount?: number | null
  grandTotal?: number | null
  totalCost?: number | null
  netProfit?: number | null
  marginPercent?: number | null
  lines: DiffableLine[]
}

export interface MetricDelta {
  from: number
  to: number
  delta: number
  deltaPercent: number
}

export interface LineDiffItem {
  changeType: "added" | "removed" | "changed" | "unchanged"
  key: string
  name: string
  fromLine: DiffableLine | null
  toLine: DiffableLine | null
  fieldChanges: Array<{
    field: string
    label: string
    from: number | string
    to: number | string
    delta?: number
  }>
}

export interface QuoteVersionDiffResult {
  fromVersionNo: number
  toVersionNo: number
  currency: string
  summary: {
    subtotal: MetricDelta
    discount: MetricDelta
    tax: MetricDelta
    grandTotal: MetricDelta
    totalCost: MetricDelta | null
    netProfit: MetricDelta | null
    marginPercent: MetricDelta | null
  }
  counts: {
    added: number
    removed: number
    changed: number
    unchanged: number
  }
  lines: LineDiffItem[]
}

function makeDelta(fromVal: number, toVal: number): MetricDelta {
  const f = roundMoney(fromVal || 0)
  const t = roundMoney(toVal || 0)
  const d = roundMoney(t - f)
  const pct = Math.abs(f) > 0.001 ? roundDecimal((d / Math.abs(f)) * 100, 2) : t !== 0 ? 100 : 0
  return { from: f, to: t, delta: d, deltaPercent: pct }
}

function lineMatchKey(l: DiffableLine, idx: number): string {
  if (l.productId) return `prod:${l.productId}`
  if (l.inventoryItemId) return `inv:${l.inventoryItemId}`
  const norm = (l.name || "").trim().toLocaleLowerCase("tr-TR")
  return norm ? `name:${norm}` : `idx:${idx}`
}

export function diffQuoteVersions(
  fromVer: DiffableVersion,
  toVer: DiffableVersion,
  canViewCostAndMargin: boolean
): QuoteVersionDiffResult {
  const fromMap = new Map<string, DiffableLine>()
  fromVer.lines.forEach((l, i) => {
    let key = lineMatchKey(l, i)
    if (fromMap.has(key)) key = `${key}#${i}`
    fromMap.set(key, l)
  })

  const toMap = new Map<string, DiffableLine>()
  toVer.lines.forEach((l, i) => {
    let key = lineMatchKey(l, i)
    if (toMap.has(key)) key = `${key}#${i}`
    toMap.set(key, l)
  })

  const allKeys = Array.from(new Set([...fromMap.keys(), ...toMap.keys()]))
  const lineDiffs: LineDiffItem[] = []
  let added = 0
  let removed = 0
  let changed = 0
  let unchanged = 0

  for (const key of allKeys) {
    const a = fromMap.get(key) ?? null
    const b = toMap.get(key) ?? null

    if (!a && b) {
      added++
      lineDiffs.push({
        changeType: "added",
        key,
        name: b.name,
        fromLine: null,
        toLine: b,
        fieldChanges: [],
      })
      continue
    }

    if (a && !b) {
      removed++
      lineDiffs.push({
        changeType: "removed",
        key,
        name: a.name,
        fromLine: a,
        toLine: null,
        fieldChanges: [],
      })
      continue
    }

    if (a && b) {
      const fieldChanges: LineDiffItem["fieldChanges"] = []
      const checks: Array<{ field: keyof DiffableLine; label: string; costOnly?: boolean }> = [
        { field: "quantity", label: "Miktar" },
        { field: "unitPrice", label: "Birim Fiyat" },
        { field: "discountPercent", label: "İskonto (%)" },
        { field: "taxRatePercent", label: "KDV (%)" },
        { field: "lineNetAmount", label: "Satır Net" },
        { field: "lineMarginPercent", label: "Satır Marj (%)", costOnly: true },
      ]

      for (const chk of checks) {
        if (chk.costOnly && !canViewCostAndMargin) continue
        const fv = Number(a[chk.field] ?? 0)
        const tv = Number(b[chk.field] ?? 0)
        if (Math.abs(fv - tv) > 0.005) {
          fieldChanges.push({
            field: String(chk.field),
            label: chk.label,
            from: roundDecimal(fv, 2),
            to: roundDecimal(tv, 2),
            delta: roundDecimal(tv - fv, 2),
          })
        }
      }

      if (fieldChanges.length > 0) {
        changed++
        lineDiffs.push({
          changeType: "changed",
          key,
          name: b.name,
          fromLine: a,
          toLine: b,
          fieldChanges,
        })
      } else {
        unchanged++
        lineDiffs.push({
          changeType: "unchanged",
          key,
          name: b.name,
          fromLine: a,
          toLine: b,
          fieldChanges: [],
        })
      }
    }
  }

  const fromSub = Number(fromVer.subtotalAmount ?? fromVer.grandTotal ?? 0)
  const toSub = Number(toVer.subtotalAmount ?? toVer.grandTotal ?? 0)
  const fromMargin = Number(fromVer.marginPercent ?? 0)
  const toMargin = Number(toVer.marginPercent ?? 0)

  return {
    fromVersionNo: fromVer.versionNo,
    toVersionNo: toVer.versionNo,
    currency: toVer.currency || fromVer.currency || "TRY",
    summary: {
      subtotal: makeDelta(fromSub, toSub),
      discount: makeDelta(Number(fromVer.discountAmount ?? 0), Number(toVer.discountAmount ?? 0)),
      tax: makeDelta(Number(fromVer.taxAmount ?? 0), Number(toVer.taxAmount ?? 0)),
      grandTotal: makeDelta(Number(fromVer.grandTotal ?? 0), Number(toVer.grandTotal ?? 0)),
      totalCost: canViewCostAndMargin
        ? makeDelta(Number(fromVer.totalCost ?? 0), Number(toVer.totalCost ?? 0))
        : null,
      netProfit: canViewCostAndMargin
        ? makeDelta(Number(fromVer.netProfit ?? 0), Number(toVer.netProfit ?? 0))
        : null,
      marginPercent: canViewCostAndMargin
        ? {
            from: roundDecimal(fromMargin, 2),
            to: roundDecimal(toMargin, 2),
            delta: roundDecimal(toMargin - fromMargin, 2),
            deltaPercent: roundDecimal(safeDiv((toMargin - fromMargin) * 100, Math.abs(fromMargin), 0), 2),
          }
        : null,
    },
    counts: { added, removed, changed, unchanged },
    lines: lineDiffs,
  }
}
