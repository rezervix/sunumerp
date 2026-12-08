/**
 * Hesaplama ve Teklif Motoru v2 (Parça 2) — Çevrimdışı (Offline-First) Teklif Eşitleme
 *
 * Mevcut WMS çevrimdışı kalıbı (`lib/wms/offlineSyncEngine.ts`) ile aynı yaklaşım:
 * - Yeni paket yok; tarayıcı yerel depolaması (localStorage) + benzersiz `clientSyncId`.
 * - Ürün, fiyat ve müşteri katalog önbelleği + periyodik yenileme kontrolü.
 * - Çevrimdışıyken Parça 1 saf `runCalculationEngine` fonksiyonlarıyla hesaplama.
 * - Bağlantı gelince sunucuya eşitleme; çakışmada sürüm no ile kullanıcıya seçenek sunma,
 *   sunucu yeniden hesaplama farkı varsa açıkça raporlama.
 */

import type { EngineCalculationInput, EngineCalculationResult } from "../engine"

export type OfflineQuoteSyncStatus =
  | "QUEUED_OFFLINE"
  | "SYNCING"
  | "SYNCED"
  | "CONFLICT"
  | "SERVER_DIFF"
  | "ERROR"

export interface OfflineQuoteDraft {
  clientSyncId: string
  baseServerCalculationId?: string | null
  baseServerVersionNo?: number | null
  title: string
  customerId?: string | null
  leadId?: string | null
  templateId?: string | null
  notes?: string | null
  validUntil?: string | null
  input: EngineCalculationInput
  localGrandTotal: number
  localNetRevenue: number
  currency: string
  savedAt: string
  syncedAt?: string | null
  syncStatus: OfflineQuoteSyncStatus
  serverCalculationId?: string | null
  serverQuoteNumber?: string | null
  serverVersionNo?: number | null
  serverGrandTotal?: number | null
  serverRecalcDelta?: number | null
  conflictDetail?: {
    serverVersionNo: number
    serverGrandTotal: number
    serverUpdatedAt: string
  } | null
  errorMessage?: string | null
}

export interface OfflineCatalogCache<T = any> {
  cachedAt: string
  data: T
}

const DRAFTS_KEY = "sunum_calc_offline_drafts_v2"
const CATALOG_KEY = "sunum_calc_offline_catalog_v2"

export function generateClientSyncId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `offq-${crypto.randomUUID()}`
  }
  return `offq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function listOfflineQuoteDrafts(): OfflineQuoteDraft[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function writeOfflineQuoteDrafts(drafts: OfflineQuoteDraft[]): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts))
  } catch {
    // Depolama kotası doluysa sessiz geçme yerine hata fırlatma yok
  }
}

export function upsertOfflineQuoteDraft(
  draft: Omit<OfflineQuoteDraft, "clientSyncId" | "savedAt" | "syncStatus"> & {
    clientSyncId?: string
    localResult?: EngineCalculationResult | null
  }
): OfflineQuoteDraft {
  const drafts = listOfflineQuoteDrafts()
  const clientSyncId = draft.clientSyncId || generateClientSyncId()
  const next: OfflineQuoteDraft = {
    clientSyncId,
    baseServerCalculationId: draft.baseServerCalculationId ?? null,
    baseServerVersionNo: draft.baseServerVersionNo ?? null,
    title: draft.title,
    customerId: draft.customerId ?? null,
    leadId: draft.leadId ?? null,
    templateId: draft.templateId ?? null,
    notes: draft.notes ?? null,
    validUntil: draft.validUntil ?? null,
    input: draft.input,
    localGrandTotal: draft.localResult?.roundedGrandTotal ?? draft.localGrandTotal,
    localNetRevenue: draft.localResult?.netRevenue ?? draft.localNetRevenue,
    currency: draft.currency || "TRY",
    savedAt: new Date().toISOString(),
    syncedAt: null,
    syncStatus: "QUEUED_OFFLINE",
    conflictDetail: null,
    errorMessage: null,
  }
  const existingIdx = drafts.findIndex((d) => d.clientSyncId === clientSyncId)
  if (existingIdx >= 0) {
    drafts[existingIdx] = next
  } else {
    drafts.unshift(next)
  }
  writeOfflineQuoteDrafts(drafts)
  return next
}

export function removeOfflineQuoteDraft(clientSyncId: string): void {
  const drafts = listOfflineQuoteDrafts().filter((d) => d.clientSyncId !== clientSyncId)
  writeOfflineQuoteDrafts(drafts)
}

export function cacheOfflineCatalog<T>(data: T): void {
  if (typeof window === "undefined") return
  try {
    const payload: OfflineCatalogCache<T> = {
      cachedAt: new Date().toISOString(),
      data,
    }
    window.localStorage.setItem(CATALOG_KEY, JSON.stringify(payload))
  } catch {
    // quota ignore
  }
}

export function readOfflineCatalogCache<T>(): OfflineCatalogCache<T> | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(CATALOG_KEY)
    if (!raw) return null
    return JSON.parse(raw) as OfflineCatalogCache<T>
  } catch {
    return null
  }
}

export function isCatalogCacheStale(cachedAt?: string | null, maxAgeMinutes = 30): boolean {
  if (!cachedAt) return true
  const ageMs = Date.now() - new Date(cachedAt).getTime()
  return !Number.isFinite(ageMs) || ageMs > maxAgeMinutes * 60_000
}

/**
 * Tek bir çevrimdışı taslağı sunucuya eşitler; çakışma veya sunucu yeniden hesaplama
 * farkı durumlarını veri kaybı olmadan günceller.
 */
export async function syncSingleOfflineDraft(
  draft: OfflineQuoteDraft,
  conflictResolution?: "create_new_version" | "keep_server"
): Promise<OfflineQuoteDraft> {
  if (conflictResolution === "keep_server") {
    removeOfflineQuoteDraft(draft.clientSyncId)
    return { ...draft, syncStatus: "SYNCED", syncedAt: new Date().toISOString() }
  }

  const drafts = listOfflineQuoteDrafts()
  const mark = (patch: Partial<OfflineQuoteDraft>): OfflineQuoteDraft => {
    const updated: OfflineQuoteDraft = { ...draft, ...patch }
    const idx = drafts.findIndex((d) => d.clientSyncId === draft.clientSyncId)
    if (idx >= 0) drafts[idx] = updated
    else drafts.unshift(updated)
    writeOfflineQuoteDrafts(drafts)
    return updated
  }

  try {
    const res = await fetch("/api/calculator/v2/offline-sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientSyncId: draft.clientSyncId,
        baseServerCalculationId: draft.baseServerCalculationId,
        baseServerVersionNo: draft.baseServerVersionNo,
        conflictResolution: conflictResolution ?? "check",
        title: draft.title,
        customerId: draft.customerId,
        leadId: draft.leadId,
        templateId: draft.templateId,
        notes: draft.notes,
        validUntil: draft.validUntil,
        localGrandTotal: draft.localGrandTotal,
        input: draft.input,
      }),
    })

    const json = await res.json().catch(() => ({}))

    if (res.status === 409 && json.conflict) {
      return mark({
        syncStatus: "CONFLICT",
        conflictDetail: json.conflict,
        errorMessage: json.error || "Sunucuda daha yeni bir sürüm bulundu.",
      })
    }

    if (!res.ok) {
      return mark({
        syncStatus: "ERROR",
        errorMessage: json.error || "Eşitleme başarısız oldu.",
      })
    }

    const delta = Number(json.serverRecalcDelta ?? 0)
    const hasDiff = Math.abs(delta) >= 0.01

    return mark({
      syncStatus: hasDiff ? "SERVER_DIFF" : "SYNCED",
      syncedAt: new Date().toISOString(),
      serverCalculationId: json.calculationId,
      serverQuoteNumber: json.quoteNumber,
      serverVersionNo: json.versionNo,
      serverGrandTotal: json.serverGrandTotal,
      serverRecalcDelta: delta,
      conflictDetail: null,
      errorMessage: null,
    })
  } catch {
    return mark({
      syncStatus: "QUEUED_OFFLINE",
      errorMessage: "Bağlantı sağlanamadı; taslak yerel kuyrukta korundu.",
    })
  }
}
