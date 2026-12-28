"use client"

import React, { Suspense, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth/context"
import { TasksWorkspace } from "@/components/tasks-workspace/TasksWorkspace"
import { RecordEventsPanel } from "@/components/calendar/RecordEventsPanel"

export default function TodosPage() {
  const { hasPermission, isSuperAdmin, loading: authLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && !hasPermission("yapilacaklar", "read") && !isSuperAdmin) {
      router.replace("/dashboard")
    }
  }, [authLoading, hasPermission, isSuperAdmin, router])

  if (authLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-[var(--text-muted)]">
        Yapılacaklar çalışma alanı yükleniyor…
      </div>
    )
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-64 items-center justify-center text-sm text-[var(--text-muted)]">
          Yapılacaklar çalışma alanı hazırlanıyor…
        </div>
      }
    >
      <TasksWorkspace />
      <div className="mt-4"><RecordEventsPanel recordType="todo" compact /></div>
    </Suspense>
  )
}
