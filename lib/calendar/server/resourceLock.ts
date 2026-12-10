/**
 * Takvim Modülü — Atomik Kaynak Rezervasyon Kilidi
 *
 * Aynı kaynak için eş zamanlı gelen iki oluşturma/taşıma isteğinin yalnızca birinin
 * kazanmasını, diğerinin net çakışma hatası ve alternatif saat önerisi almasını sağlar.
 * Kaynak kimlikleri alfabetik sırayla kilitlendiği için kilitlenme (deadlock) oluşmaz.
 */

const globalForLocks = globalThis as unknown as {
  __sunumCalendarResourceLockChains?: Map<string, Promise<void>>
}

function getLockMap(): Map<string, Promise<void>> {
  if (!globalForLocks.__sunumCalendarResourceLockChains) {
    globalForLocks.__sunumCalendarResourceLockChains = new Map()
  }
  return globalForLocks.__sunumCalendarResourceLockChains
}

export async function withAtomicResourceLocks<T>(
  resourceIds: string[],
  criticalSection: () => Promise<T>
): Promise<T> {
  const uniqueSorted = Array.from(new Set(resourceIds.filter(Boolean))).sort()
  if (uniqueSorted.length === 0) {
    return await criticalSection()
  }

  const map = getLockMap()
  const releases: Array<() => void> = []

  // Tüm hedef kaynaklar için sıralı kilit al
  for (const resId of uniqueSorted) {
    const prev = map.get(resId) ?? Promise.resolve()
    let releaseCurrent!: () => void
    const next = new Promise<void>((resolve) => {
      releaseCurrent = resolve
    })
    const chained = prev.then(() => next)
    map.set(resId, chained)
    await prev
    releases.push(() => {
      releaseCurrent()
      if (map.get(resId) === chained) {
        map.delete(resId)
      }
    })
  }

  try {
    return await criticalSection()
  } finally {
    for (let i = releases.length - 1; i >= 0; i--) {
      releases[i]()
    }
  }
}
