/**
 * Hesaplama ve Teklif Motoru v2 — Döviz Kuru Sağlayıcı Adaptörü
 *
 * Kural 8:
 * - Harici servis anahtarı/hesabı olmadan elle girilen, tarihli `ExchangeRate`
 *   tablosu üzerinden çalışır.
 * - Gerçek harici kur sağlayıcıları (ör. TCMB/ECB) ileride yalnızca yeni adaptör
 *   sınıfı eklenerek takılabilir; mevcut servis veya motor değişmez.
 */

import { prisma } from "@/lib/db"
import { resolveExchangeRate, type ExchangeRateEntry } from "../engine"

export interface IExchangeRateProvider {
  readonly providerId: string
  readonly displayName: string
  readonly mode: "manual_table" | "external_adapter"
  readonly requiresApiKey: boolean
  listRates(options?: { baseCurrency?: string; quoteCurrency?: string }): Promise<ExchangeRateEntry[]>
  getRate(
    fromCurrency: string,
    toCurrency: string,
    asOfDate?: string
  ): Promise<{ rate: number; effectiveDate: string | null; found: boolean; providerId: string }>
}

export class ManualTableExchangeRateProvider implements IExchangeRateProvider {
  readonly providerId = "manual_table"
  readonly displayName = "Tarihli Kur Tablosu (Yerel / Elle Giriş)"
  readonly mode = "manual_table" as const
  readonly requiresApiKey = false

  async listRates(options?: { baseCurrency?: string; quoteCurrency?: string }): Promise<ExchangeRateEntry[]> {
    const rows = await (prisma as any).exchangeRate.findMany({
      where: { isActive: true },
      orderBy: { effectiveDate: "desc" },
    })

    const filtered = (Array.isArray(rows) ? rows : []).filter((r: any) => {
      if (options?.baseCurrency && String(r.baseCurrency).toUpperCase() !== options.baseCurrency.toUpperCase()) {
        return false
      }
      if (options?.quoteCurrency && String(r.quoteCurrency).toUpperCase() !== options.quoteCurrency.toUpperCase()) {
        return false
      }
      return true
    })

    return filtered.map((r: any) => ({
      baseCurrency: String(r.baseCurrency).toUpperCase(),
      quoteCurrency: String(r.quoteCurrency || "TRY").toUpperCase(),
      rate: Number(r.rate) || 1,
      effectiveDate:
        r.effectiveDate instanceof Date
          ? r.effectiveDate.toISOString()
          : String(r.effectiveDate || new Date().toISOString()),
      providerName: String(r.providerName || this.providerId),
    }))
  }

  async getRate(fromCurrency: string, toCurrency: string, asOfDate?: string) {
    const rates = await this.listRates()
    const resolved = resolveExchangeRate(fromCurrency, toCurrency, rates, asOfDate)
    return {
      rate: resolved.rate,
      effectiveDate: resolved.effectiveDate,
      found: resolved.found,
      providerId: this.providerId,
    }
  }
}

const providers: Record<string, IExchangeRateProvider> = {
  manual_table: new ManualTableExchangeRateProvider(),
}

export function getExchangeRateProvider(providerId?: string): IExchangeRateProvider {
  const key = (providerId || "manual_table").trim().toLowerCase()
  return providers[key] ?? providers.manual_table
}

export function listRegisteredExchangeRateProviders() {
  return Object.values(providers).map((p) => ({
    providerId: p.providerId,
    displayName: p.displayName,
    mode: p.mode,
    requiresApiKey: p.requiresApiKey,
  }))
}
