"use client"

/**
 * İstemci Yapay Zeka Erişilebilirlik & Rıza Kancası (`useAiAvailability`)
 *
 * - Sunucudan `/api/notes-tasks/ai/status` okur.
 * - API anahtarı yoksa ve gerçek müşteri ortamındaysa `showAiButtons === false` döner;
 *   tüm AI düğmeleri sessizce gizlenir (hata veya boş ekran gösterilmez).
 * - Demo ortamında anahtar yoksa DB'deki "Örnek çıktı" modu etkin olur.
 */

import { useCallback, useEffect, useState } from "react"
import type { AiRuntimeStatusDTO } from "@/lib/notes-tasks/types"

let cachedStatus: AiRuntimeStatusDTO | null = null
const listeners = new Set<(s: AiRuntimeStatusDTO | null) => void>()

function broadcast(next: AiRuntimeStatusDTO | null) {
  cachedStatus = next
  listeners.forEach((fn) => fn(next))
}

export function useAiAvailability() {
  const [status, setStatus] = useState<AiRuntimeStatusDTO | null>(cachedStatus)
  const [loading, setLoading] = useState(!cachedStatus)

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/notes-tasks/ai/status")
      if (res.ok) {
        const data: AiRuntimeStatusDTO = await res.json()
        broadcast(data)
      }
    } catch {
      // sessiz fallback
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    listeners.add(setStatus)
    if (!cachedStatus) {
      refresh()
    } else {
      setLoading(false)
    }
    return () => {
      listeners.delete(setStatus)
    }
  }, [refresh])

  const acceptConsent = useCallback(async (): Promise<boolean> => {
    const res = await fetch("/api/notes-tasks/ai/status", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accepted: true }),
    })
    if (res.ok) {
      await refresh()
      return true
    }
    return false
  }, [refresh])

  return {
    status,
    loading,
    showAiButtons: Boolean(status?.showAiButtons),
    isDemoEnv: Boolean(status?.isDemoEnv),
    speechToTextAvailable: Boolean(status?.speechToTextAvailable),
    refresh,
    acceptConsent,
  }
}
