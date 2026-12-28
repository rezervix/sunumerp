"use client"

import React, { Suspense, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth/context"
import { NotesWorkspace } from "@/components/notes/NotesWorkspace"

export default function NotesPage() {
  const { hasPermission, isSuperAdmin, loading: authLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && !hasPermission("notlarim", "read") && !isSuperAdmin) {
      router.replace("/dashboard")
    }
  }, [authLoading, hasPermission, isSuperAdmin, router])

  if (authLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-[var(--text-muted)]">
        Notlar çalışma alanı yükleniyor…
      </div>
    )
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center text-sm text-[var(--text-muted)]">
          Notlar çalışma alanı hazırlanıyor…
        </div>
      }
    >
      <NotesWorkspace />
    </Suspense>
  )
}
