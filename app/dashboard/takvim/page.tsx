"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth/context"
import { CalendarWorkspace } from "@/components/calendar/CalendarWorkspace"

/**
 * Mevcut Takvim ekranı yerinde genişletilmiştir (ikinci bir takvim ekranı/menüsü eklenmez).
 */
export default function TakvimPage() {
  const { hasPermission, isSuperAdmin, loading: authLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && !hasPermission("takvim", "read") && !isSuperAdmin) {
      router.replace("/dashboard")
    }
  }, [authLoading, hasPermission, isSuperAdmin, router])

  return <CalendarWorkspace />
}
