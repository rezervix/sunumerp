/**
 * Takvim Modülü — Yeni Uçlar İçin Hafif Bellek-İçi Oran Sınırı
 */

import { NextResponse } from "next/server"

interface Bucket {
  timestamps: number[]
}

const globalForRateLimit = globalThis as unknown as {
  __sunumCalendarRateBuckets?: Map<string, Bucket>
}

function getStore(): Map<string, Bucket> {
  if (!globalForRateLimit.__sunumCalendarRateBuckets) {
    globalForRateLimit.__sunumCalendarRateBuckets = new Map()
  }
  return globalForRateLimit.__sunumCalendarRateBuckets
}

export function checkCalendarRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSec: number } {
  const now = Date.now()
  const store = getStore()
  let bucket = store.get(key)
  if (!bucket) {
    bucket = { timestamps: [] }
    store.set(key, bucket)
  }

  const cutoff = now - windowMs
  bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff)

  if (bucket.timestamps.length >= limit) {
    const oldest = bucket.timestamps[0] ?? now
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
    return { allowed: false, remaining: 0, retryAfterSec }
  }

  bucket.timestamps.push(now)

  // Bellek şişmesini önlemek için periyodik temizlik
  if (store.size > 1500) {
    for (const [k, b] of store.entries()) {
      if (b.timestamps.length === 0 || b.timestamps[b.timestamps.length - 1] <= cutoff) {
        store.delete(k)
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limit - bucket.timestamps.length),
    retryAfterSec: 0,
  }
}

export function enforceCalendarRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): NextResponse | null {
  const res = checkCalendarRateLimit(key, limit, windowMs)
  if (res.allowed) return null
  return NextResponse.json(
    {
      error: "Çok fazla takvim isteği gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyin.",
      retryAfterSec: res.retryAfterSec,
    },
    {
      status: 429,
      headers: { "Retry-After": String(res.retryAfterSec) },
    }
  )
}
