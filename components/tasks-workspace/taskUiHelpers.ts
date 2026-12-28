"use client"

import { TASK_PRIORITY_TOKENS } from "@/lib/notes-tasks/constants"
import { getTokenBadgeClass } from "@/components/notes/noteThemeHelpers"
import type { LinkableRecordType, TaskPriority } from "@/lib/notes-tasks/types"

export function getPriorityBadgeClass(priority: TaskPriority): string {
  return getTokenBadgeClass(TASK_PRIORITY_TOKENS[priority] || "muted")
}

export function formatShortDateTr(iso: string | null | undefined): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("tr-TR", { day: "2-digit", month: "short" })
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  return d.toISOString().slice(0, 10)
}

export function toDateTimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/**
 * Görev kartı/listesinden bağlı ERP kaydına tıklandığında ActivityEvent'e
 * "RecordOpened" olayını arka planda (non-blocking) yazar.
 */
export function logRecordOpenedEvent(
  recordType: LinkableRecordType,
  recordId: string,
  sourceEntityId: string,
  sourceEntityType: "todo" | "note" = "todo"
) {
  try {
    fetch("/api/notes-tasks/activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "record_opened",
        recordType,
        recordId,
        sourceEntityType,
        sourceEntityId,
      }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // Non-blocking
  }
}
