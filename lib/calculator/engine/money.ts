/**
 * Hesaplama ve Teklif Motoru v2 — Kuruş (Tamsayı En Küçük Birim) Para Aritmetiği
 * Kayan nokta birikme hatalarını önler; yuvarlama noktası ve kuralı tek yerden yönetilir.
 * Mevcut fatura/e-belge modülünün kuruş bazlı (2 ondalık) yuvarlama biçimiyle uyumludur.
 */

import type {
  ExchangeRateEntry,
  PriceRoundingStrategy,
  RoundingMode,
} from "./types"

const MINOR_FACTOR = 100
const EPSILON = 1e-9

/**
 * Verilen sayıyı belirtilen yuvarlama kuralına göre en yakın tamsayıya yuvarlar.
 */
export function roundInt(value: number, mode: RoundingMode = "half_up"): number {
  if (!Number.isFinite(value)) return 0
  const sign = value < 0 ? -1 : 1
  const abs = Math.abs(value)

  switch (mode) {
    case "ceil":
      return Math.ceil(value - EPSILON)
    case "floor":
      return Math.floor(value + EPSILON)
    case "bankers": {
      const floorVal = Math.floor(abs)
      const frac = abs - floorVal
      if (Math.abs(frac - 0.5) <= EPSILON) {
        const even = floorVal % 2 === 0 ? floorVal : floorVal + 1
        return sign * even
      }
      return sign * Math.round(abs)
    }
    case "half_up":
    default:
      // Klasik ticari yuvarlama (0.5 yukarı; fatura modülü Math.round(x*100)/100 uyumlu)
      return sign * Math.floor(abs + 0.5 + EPSILON)
  }
}

/**
 * Tutarı en küçük birime (kuruş/cent) tamsayı olarak dönüştürür.
 */
export function toMinor(amount: number, mode: RoundingMode = "half_up"): number {
  if (!Number.isFinite(amount)) return 0
  return roundInt(amount * MINOR_FACTOR, mode)
}

/**
 * En küçük birimdeki (kuruş) tamsayıyı standart para tutarına çevirir.
 */
export function fromMinor(minorUnits: number): number {
  if (!Number.isFinite(minorUnits)) return 0
  return Math.round(minorUnits) / MINOR_FACTOR
}

/**
 * Para tutarını belirtilen yuvarlama kuralıyla 2 ondalığa yuvarlar.
 */
export function roundMoney(amount: number, mode: RoundingMode = "half_up"): number {
  return fromMinor(toMinor(amount, mode))
}

/**
 * Yüzde/oran değerini belirli ondalığa yuvarlar (varsayılan 2).
 */
export function roundDecimal(value: number, decimals = 2, mode: RoundingMode = "half_up"): number {
  if (!Number.isFinite(value)) return 0
  const factor = Math.pow(10, decimals)
  return roundInt(value * factor, mode) / factor
}

/**
 * Kuruş tamsayı toplama.
 */
export function addMoney(values: number[], mode: RoundingMode = "half_up"): number {
  let sumMinor = 0
  for (const v of values) {
    sumMinor += toMinor(v, mode)
  }
  return fromMinor(sumMinor)
}

/**
 * Kuruş tamsayı çıkarma.
 */
export function subMoney(a: number, b: number, mode: RoundingMode = "half_up"): number {
  return fromMinor(toMinor(a, mode) - toMinor(b, mode))
}

/**
 * Tutar × yüzde (ör. 1000 × %20 -> 200.00) tek adımda güvenli yuvarlama.
 */
export function mulPercent(amount: number, percent: number, mode: RoundingMode = "half_up"): number {
  if (!Number.isFinite(amount) || !Number.isFinite(percent)) return 0
  return roundMoney((amount * percent) / 100, mode)
}

/**
 * Sıfıra bölme korumalı bölme.
 */
export function safeDiv(numerator: number, denominator: number, fallback = 0): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) {
    return fallback
  }
  return numerator / denominator
}

/**
 * Mevcut Hesaplama Aracı fiyat yuvarlama stratejisi (v1 ile tam uyumlu).
 */
export function applyPriceRoundingStrategy(
  price: number,
  strategy: PriceRoundingStrategy,
  mode: RoundingMode = "half_up"
): number {
  if (!Number.isFinite(price)) return 0
  switch (strategy) {
    case "hundred":
      return Math.round(price / 100) * 100
    case "90":
      return Math.floor(price / 100) * 100 + 90
    case "99":
      return Math.floor(price / 100) * 100 + 99
    case "premium":
      return Math.round(price / 10) * 10
    case "none":
    default:
      return roundMoney(price, mode)
  }
}

/**
 * Toplam tutarı (ör. paket indirimi veya genel iskonto) ağırlıklara göre kuruş
 * kaybı olmadan (en büyük kalan yöntemiyle) kalemlere dağıtır.
 * Dağıtılan tutarların toplamı her zaman hedef tutara kuruşuna kadar eşittir.
 */
export function distributeMinorExact(
  totalAmount: number,
  weights: number[],
  mode: RoundingMode = "half_up"
): number[] {
  const n = weights.length
  if (n === 0) return []
  const totalMinor = toMinor(totalAmount, mode)
  if (totalMinor === 0) return weights.map(() => 0)

  const sanitizedWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0))
  const weightSum = sanitizedWeights.reduce((a, b) => a + b, 0)
  const effectiveWeights = weightSum > 0 ? sanitizedWeights : weights.map(() => 1)
  const effectiveSum = effectiveWeights.reduce((a, b) => a + b, 0)

  const sign = totalMinor < 0 ? -1 : 1
  const absTotal = Math.abs(totalMinor)

  const rawShares = effectiveWeights.map((w) => (absTotal * w) / effectiveSum)
  const floors = rawShares.map((s) => Math.floor(s))
  let remainder = absTotal - floors.reduce((a, b) => a + b, 0)

  const order = rawShares
    .map((s, idx) => ({ idx, frac: s - floors[idx] }))
    .sort((a, b) => b.frac - a.frac)

  for (let i = 0; i < remainder && i < order.length; i++) {
    floors[order[i].idx] += 1
  }

  return floors.map((m) => fromMinor(sign * m))
}

/**
 * Tarihli kur tablosundan iki para birimi arası dönüşüm kurunu bulur.
 * Doğrudan kur, ters kur veya TRY çapraz kur destekler.
 */
export function resolveExchangeRate(
  fromCurrency: string,
  toCurrency: string,
  rates: ExchangeRateEntry[],
  asOfDate?: string
): { rate: number; effectiveDate: string | null; found: boolean; isCross: boolean } {
  const from = (fromCurrency || "TRY").toUpperCase()
  const to = (toCurrency || "TRY").toUpperCase()
  if (from === to) {
    return { rate: 1, effectiveDate: asOfDate ?? null, found: true, isCross: false }
  }

  const targetTime = asOfDate ? new Date(asOfDate).getTime() : Number.POSITIVE_INFINITY

  const pickLatest = (base: string, quote: string): ExchangeRateEntry | null => {
    const candidates = rates
      .filter((r) => r.baseCurrency.toUpperCase() === base && r.quoteCurrency.toUpperCase() === quote && r.rate > 0)
      .filter((r) => {
        const t = new Date(r.effectiveDate).getTime()
        return Number.isNaN(t) || t <= targetTime
      })
      .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
    if (candidates.length > 0) return candidates[0]

    // Hedef tarihten önce kayıt yoksa mevcut en yakın eski kaydı al
    const allMatching = rates
      .filter((r) => r.baseCurrency.toUpperCase() === base && r.quoteCurrency.toUpperCase() === quote && r.rate > 0)
      .sort((a, b) => new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime())
    return allMatching[0] ?? null
  }

  // 1. Doğrudan eşleşme
  const direct = pickLatest(from, to)
  if (direct) {
    return { rate: direct.rate, effectiveDate: direct.effectiveDate, found: true, isCross: false }
  }

  // 2. Ters eşleşme
  const inverse = pickLatest(to, from)
  if (inverse && inverse.rate > 0) {
    return {
      rate: roundDecimal(1 / inverse.rate, 6),
      effectiveDate: inverse.effectiveDate,
      found: true,
      isCross: false,
    }
  }

  // 3. TRY çapraz kur (from -> TRY ve to -> TRY)
  if (from !== "TRY" && to !== "TRY") {
    const fromTry = pickLatest(from, "TRY")
    const toTry = pickLatest(to, "TRY")
    if (fromTry && toTry && toTry.rate > 0) {
      return {
        rate: roundDecimal(fromTry.rate / toTry.rate, 6),
        effectiveDate: fromTry.effectiveDate,
        found: true,
        isCross: true,
      }
    }
  }

  return { rate: 1, effectiveDate: null, found: false, isCross: false }
}
