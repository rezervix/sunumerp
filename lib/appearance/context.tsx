"use client"

import type React from "react"
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { useAuth } from "@/lib/auth/context"
import {
  DEFAULT_INTERFACE_PRESET,
  INTERFACE_PRESETS,
  getInterfacePreset,
  normalizeInterfacePresetId,
  type InterfaceColorMode,
  type InterfaceLayoutMode,
  type InterfacePresetDefinition,
  type InterfacePresetId,
} from "./presets"

const STORAGE_PRESET_PREFIX = "sunum-ui-preset:"
const STORAGE_SIDEBAR_PREFIX = "sunum-ui-sidebar-collapsed:"
const STORAGE_ACTIVE_USER_KEY = "sunum-ui-active-user"

interface AppearanceContextValue {
  presetId: InterfacePresetId
  preset: InterfacePresetDefinition
  mode: InterfaceColorMode
  layoutMode: InterfaceLayoutMode
  presets: readonly InterfacePresetDefinition[]
  sidebarCollapsed: boolean
  isSaving: boolean
  isHydrated: boolean
  lastSavedAt: string | null
  setPreset: (id: InterfacePresetId) => Promise<boolean>
  resetToDefault: () => Promise<boolean>
  setSidebarCollapsed: (collapsed: boolean) => void
  toggleSidebarCollapsed: () => void
}

const AppearanceContext = createContext<AppearanceContextValue | undefined>(undefined)

function applyPresetToDocument(preset: InterfacePresetDefinition, animate = false) {
  if (typeof document === "undefined") return
  const root = document.documentElement

  const reduceMotion =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

  if (animate && !reduceMotion) {
    root.classList.add("interface-transitioning")
    window.setTimeout(() => {
      root.classList.remove("interface-transitioning")
    }, 240)
  }

  root.dataset.interface = preset.id
  root.dataset.interfaceMode = preset.mode
  root.dataset.interfaceLayout = preset.layoutMode
  root.style.colorScheme = preset.mode
}

function readCachedUserPreset(userId: string): InterfacePresetId | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PRESET_PREFIX}${userId}`)
    if (!raw) return null
    return normalizeInterfacePresetId(raw)
  } catch {
    return null
  }
}

function writeCachedUserPreset(userId: string, presetId: InterfacePresetId) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(`${STORAGE_PRESET_PREFIX}${userId}`, presetId)
    window.localStorage.setItem(STORAGE_ACTIVE_USER_KEY, userId)
  } catch {
    // Ignore storage quota errors
  }
}

function readCachedSidebarCollapsed(userId: string): boolean {
  if (typeof window === "undefined") return false
  try {
    return window.localStorage.getItem(`${STORAGE_SIDEBAR_PREFIX}${userId}`) === "true"
  } catch {
    return false
  }
}

function writeCachedSidebarCollapsed(userId: string, collapsed: boolean) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(`${STORAGE_SIDEBAR_PREFIX}${userId}`, String(collapsed))
  } catch {
    // Ignore storage quota errors
  }
}

function clearActiveUserPointer() {
  if (typeof window === "undefined") return
  try {
    window.localStorage.removeItem(STORAGE_ACTIVE_USER_KEY)
  } catch {
    // Ignore
  }
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const { session, loading: authLoading } = useAuth()
  const activeUserId = session?.user?.id ?? null

  const [presetId, setPresetIdState] = useState<InterfacePresetId>(DEFAULT_INTERFACE_PRESET)
  const [sidebarCollapsed, setSidebarCollapsedState] = useState<boolean>(false)
  const [isSaving, setIsSaving] = useState<boolean>(false)
  const [isHydrated, setIsHydrated] = useState<boolean>(false)
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null)

  const latestRequestRef = useRef<number>(0)
  const prevUserIdRef = useRef<string | null>(null)

  const preset = useMemo(() => getInterfacePreset(presetId), [presetId])

  // Sync preset when active authenticated user changes (login / switch / logout)
  useEffect(() => {
    if (authLoading) return

    let cancelled = false

    // Logged out -> always reset immediately to default Sunum ERP look so users never bleed preferences
    if (!activeUserId) {
      prevUserIdRef.current = null
      clearActiveUserPointer()
      const def = getInterfacePreset(DEFAULT_INTERFACE_PRESET)
      setPresetIdState(DEFAULT_INTERFACE_PRESET)
      setSidebarCollapsedState(false)
      setLastSavedAt(null)
      applyPresetToDocument(def, false)
      setIsHydrated(true)
      return
    }

    // Apply cached user preset immediately for zero-latency switching
    const cachedPreset = readCachedUserPreset(activeUserId) ?? DEFAULT_INTERFACE_PRESET
    const cachedCollapsed = readCachedSidebarCollapsed(activeUserId)
    const userChanged = prevUserIdRef.current !== null && prevUserIdRef.current !== activeUserId
    prevUserIdRef.current = activeUserId

    setPresetIdState(cachedPreset)
    setSidebarCollapsedState(cachedCollapsed)
    applyPresetToDocument(getInterfacePreset(cachedPreset), userChanged)

    // Authoritative sync from backend database for this user
    async function fetchServerPreference() {
      try {
        const res = await fetch("/api/user/appearance", { cache: "no-store" })
        if (!res.ok || cancelled) {
          setIsHydrated(true)
          return
        }
        const data = await res.json()
        if (cancelled) return

        const serverPreset = normalizeInterfacePresetId(data?.interfacePreset)
        const serverCollapsed = Boolean(data?.sidebarCollapsed ?? false)

        setPresetIdState(serverPreset)
        setSidebarCollapsedState(serverCollapsed)
        setLastSavedAt(typeof data?.updatedAt === "string" ? data.updatedAt : null)
        writeCachedUserPreset(activeUserId!, serverPreset)
        writeCachedSidebarCollapsed(activeUserId!, serverCollapsed)
        applyPresetToDocument(getInterfacePreset(serverPreset), false)
      } catch {
        // Offline / fallback: cached preset remains active
      } finally {
        if (!cancelled) {
          setIsHydrated(true)
        }
      }
    }

    fetchServerPreference()

    return () => {
      cancelled = true
    }
  }, [activeUserId, authLoading])

  // Ensure document attributes stay in sync on initial mount even before auth resolves
  useEffect(() => {
    if (typeof document === "undefined") return
    const currentAttr = document.documentElement.dataset.interface
    if (!currentAttr) {
      applyPresetToDocument(getInterfacePreset(DEFAULT_INTERFACE_PRESET), false)
    }
  }, [])

  const persistPreference = useCallback(
    async (
      nextPresetId: InterfacePresetId,
      nextSidebarCollapsed: boolean
    ): Promise<boolean> => {
      if (!activeUserId) return true
      const reqId = ++latestRequestRef.current
      setIsSaving(true)
      try {
        const res = await fetch("/api/user/appearance", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            interfacePreset: nextPresetId,
            sidebarCollapsed: nextSidebarCollapsed,
          }),
        })
        if (!res.ok) return false
        const data = await res.json().catch(() => ({}))
        if (reqId === latestRequestRef.current && typeof data?.updatedAt === "string") {
          setLastSavedAt(data.updatedAt)
        }
        return true
      } catch {
        return false
      } finally {
        if (reqId === latestRequestRef.current) {
          setIsSaving(false)
        }
      }
    },
    [activeUserId]
  )

  const setPreset = useCallback(
    async (nextId: InterfacePresetId): Promise<boolean> => {
      const normalized = normalizeInterfacePresetId(nextId)
      const nextPreset = getInterfacePreset(normalized)

      // 1. Apply immediately without page refresh
      setPresetIdState(normalized)
      applyPresetToDocument(nextPreset, true)

      if (activeUserId) {
        writeCachedUserPreset(activeUserId, normalized)
      }

      // 2. Persist asynchronously to user's DB record
      return persistPreference(normalized, sidebarCollapsed)
    },
    [activeUserId, persistPreference, sidebarCollapsed]
  )

  const resetToDefault = useCallback(async (): Promise<boolean> => {
    return setPreset(DEFAULT_INTERFACE_PRESET)
  }, [setPreset])

  const setSidebarCollapsed = useCallback(
    (collapsed: boolean) => {
      setSidebarCollapsedState(collapsed)
      if (activeUserId) {
        writeCachedSidebarCollapsed(activeUserId, collapsed)
        void persistPreference(presetId, collapsed)
      }
    },
    [activeUserId, persistPreference, presetId]
  )

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed(!sidebarCollapsed)
  }, [setSidebarCollapsed, sidebarCollapsed])

  const value = useMemo<AppearanceContextValue>(
    () => ({
      presetId,
      preset,
      mode: preset.mode,
      layoutMode: preset.layoutMode,
      presets: INTERFACE_PRESETS,
      sidebarCollapsed,
      isSaving,
      isHydrated,
      lastSavedAt,
      setPreset,
      resetToDefault,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
    }),
    [
      presetId,
      preset,
      sidebarCollapsed,
      isSaving,
      isHydrated,
      lastSavedAt,
      setPreset,
      resetToDefault,
      setSidebarCollapsed,
      toggleSidebarCollapsed,
    ]
  )

  return (
    <AppearanceContext.Provider value={value}>
      {children}
    </AppearanceContext.Provider>
  )
}

export function useAppearance(): AppearanceContextValue {
  const ctx = useContext(AppearanceContext)
  if (!ctx) {
    throw new Error("useAppearance must be used within an AppearanceProvider")
  }
  return ctx
}

/**
 * Güvenli opsiyonel hook — Provider dışında çağrıldığında varsayılanı döner
 */
export function useOptionalAppearance(): AppearanceContextValue | null {
  return useContext(AppearanceContext) ?? null
}

