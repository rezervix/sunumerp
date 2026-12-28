"use client"

/**
 * Notlar & Görevler Genel Bakış (Hub) Sekmesi
 *
 * Mevcut `/dashboard/todos` çalışma alanı içinde "Genel Bakış" sekmesi olarak açılır.
 * Tüm rakam ve listeler sunucudan (`GET /api/notes-tasks/overview`) gerçek kayıtlardan ve
 * `canAccess` erişim kontrolünden geçirilerek hesaplanır.
 */

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import type { ExtendedTodoDTO, NotesTasksOverviewHubDTO } from "@/lib/notes-tasks/types"
import {
  ActivityIcon,
  AlertTriangle,
  AtSign,
  BarChartIcon,
  CalendarIcon,
  CheckSquare,
  FileText,
} from "./TaskIcons"
import { getPriorityBadgeClass } from "./taskUiHelpers"
import { TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"

interface TaskOverviewHubViewProps {
  onOpenTask: (todoId: string) => void
  onSwitchTab: (tab: "tasks" | "reports") => void
}

export function TaskOverviewHubView({
  onOpenTask,
  onSwitchTab,
}: TaskOverviewHubViewProps) {
  const [hub, setHub] = useState<NotesTasksOverviewHubDTO | null>(null)
  const [loading, setLoading] = useState(true)

  const loadHub = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/notes-tasks/overview")
      if (res.ok) setHub(await res.json())
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadHub()
  }, [loadHub])

  if (loading) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-center text-xs text-[var(--text-muted)]">
        Genel bakış verileri hesaplanıyor…
      </div>
    )
  }

  if (!hub) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--bad)] bg-[var(--bad-soft)] p-6 text-center text-xs text-[var(--bad)]">
        Genel bakış verileri alınamadı.
      </div>
    )
  }

  const renderTaskCardList = (items: ExtendedTodoDTO[], emptyMsg: string) =>
    items.length === 0 ? (
      <div className="rounded-lg border border-dashed border-[var(--line)] py-6 text-center text-[11px] text-[var(--text-muted)]">
        {emptyMsg}
      </div>
    ) : (
      <div className="divide-y divide-[var(--line-soft)]">
        {items.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onOpenTask(t.id)}
            className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs hover:bg-[var(--page)] px-2 rounded"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-[var(--text)]">{t.title}</div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                <span>{t.assignee?.fullName || "Atanmamış"}</span>
                {t.dueDate && (
                  <span className={t.isOverdue ? "font-semibold text-[var(--bad)]" : ""}>
                    · Vade: {t.dueDate.slice(0, 10)}
                  </span>
                )}
                {t.linkedRecord && (
                  <span className="text-[var(--brand)]">
                    · {t.linkedRecord.code || t.linkedRecord.title}
                  </span>
                )}
              </div>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${getPriorityBadgeClass(t.priority)}`}>
              {TASK_PRIORITY_LABELS[t.priority]}
            </span>
          </button>
        ))}
      </div>
    )

  return (
    <div className="space-y-4">
      {/* Üst Özet Sayaç Şeridi */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="text-[11px] text-[var(--text-muted)]">Bana Atanan</div>
          <div className="mt-1 text-xl font-bold text-[var(--brand)]">{hub.counts.assignedToMe}</div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="flex items-center gap-1 text-[11px] text-[var(--bad)]">
            <AlertTriangle className="h-3 w-3" /> Geciken
          </div>
          <div className="mt-1 text-xl font-bold text-[var(--bad)]">{hub.counts.overdue}</div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="text-[11px] text-[var(--text-muted)]">Bugün ({hub.referenceDate.slice(5)})</div>
          <div className="mt-1 text-xl font-bold text-[var(--warn)]">{hub.counts.dueToday}</div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="text-[11px] text-[var(--text-muted)]">Yaklaşan (7 Gün)</div>
          <div className="mt-1 text-xl font-bold text-[var(--text)]">{hub.counts.upcoming7Days}</div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="text-[11px] text-[var(--text-muted)]">Okunmamış @Mention</div>
          <div className="mt-1 text-xl font-bold text-[var(--brand)]">{hub.counts.unreadMentions}</div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3.5 shadow-[var(--shadow-card)]">
          <div className="text-[11px] text-[var(--text-muted)]">Erişilebilir Not</div>
          <div className="mt-1 text-xl font-bold text-[var(--text)]">{hub.counts.recentNotesCount}</div>
        </div>
      </div>

      {/* Görev Listeleri (2x2 Grid) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
              <CheckSquare className="h-4 w-4 text-[var(--brand)]" /> Bana Atanan Görevler
            </div>
            <button
              type="button"
              onClick={() => onSwitchTab("tasks")}
              className="text-xs font-semibold text-[var(--brand)] hover:underline"
            >
              Tüm Görevler →
            </button>
          </div>
          {renderTaskCardList(hub.assignedToMe.slice(0, 6), "Üzerinize atanmış açık görev bulunmuyor.")}
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--bad)]">
              <AlertTriangle className="h-4 w-4" /> Geciken Görevler ({hub.counts.overdue})
            </div>
          </div>
          {renderTaskCardList(hub.overdueTasks.slice(0, 6), "Geciken görev bulunmuyor.")}
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-2.5">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
            <CalendarIcon className="h-4 w-4 text-[var(--warn)]" /> Bugünkü & Yaklaşan Görevler
          </div>
          {renderTaskCardList(
            [...hub.todayTasks, ...hub.upcomingTasks].slice(0, 6),
            "Bugün ve önümüzdeki 7 günde planlı görev yok."
          )}
        </div>

        {/* Son Notlar & @Mention'lar */}
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                <FileText className="h-4 w-4 text-[var(--brand)]" /> Son Notlar
              </div>
              <Link href="/dashboard/notes" className="text-xs font-semibold text-[var(--brand)] hover:underline">
                Notlar Ekranı →
              </Link>
            </div>
            <div className="space-y-1">
              {hub.recentNotes.slice(0, 4).map((n) => (
                <Link
                  key={n.id}
                  href={`/dashboard/notes?id=${n.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2 text-xs hover:border-[var(--brand)]"
                >
                  <span className="truncate font-semibold text-[var(--text)]">{n.title}</span>
                  <span className="shrink-0 text-[10px] text-[var(--text-muted)]">{n.updatedAt.slice(0, 10)}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--line-soft)] pt-3 space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
              <AtSign className="h-4 w-4 text-[var(--brand)]" /> Son @Bahsetmeler
            </div>
            {hub.mentions.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Henüz bahsetme kaydı yok.</p>
            ) : (
              <div className="space-y-1.5">
                {hub.mentions.slice(0, 3).map((m) => (
                  <Link
                    key={m.id}
                    href={m.sourceType === "note" ? `/dashboard/notes?id=${m.sourceId}` : "/dashboard/todos"}
                    className="block rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2 text-xs hover:border-[var(--brand)]"
                  >
                    <div className="line-clamp-2 text-[var(--text-2)]">{m.excerpt}</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {m.author?.fullName || "Kullanıcı"} · {m.createdAt.slice(0, 10)}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Alt Bölüm: Yönetici Ekip İş Yükü + Son Aktiviteler */}
      <div className="grid gap-4 lg:grid-cols-2">
        {hub.isManager && (
          <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                <BarChartIcon className="h-4 w-4 text-[var(--brand)]" /> Ekip İş Yükü Özeti
              </div>
              <button
                type="button"
                onClick={() => onSwitchTab("reports")}
                className="text-xs font-semibold text-[var(--brand)] hover:underline"
              >
                Detaylı Rapor →
              </button>
            </div>
            <div className="space-y-2">
              {hub.teamWorkload.slice(0, 6).map((u) => (
                <div key={u.userId} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text)]">{u.fullName}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {u.openTaskCount} açık · %{u.utilizationPct}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--muted-bg)]">
                    <div
                      className={`h-full rounded-full ${
                        u.loadStatus === "overloaded"
                          ? "bg-[var(--bad)]"
                          : u.loadStatus === "idle"
                            ? "bg-[var(--text-muted)]"
                            : "bg-[var(--brand)]"
                      }`}
                      style={{ width: `${Math.min(100, u.utilizationPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div
          className={`rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] space-y-3 ${
            hub.isManager ? "" : "lg:col-span-2"
          }`}
        >
          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
            <ActivityIcon className="h-4 w-4 text-[var(--brand)]" /> Son Aktiviteler
          </div>
          {hub.recentActivities.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Son aktivite bulunamadı.</p>
          ) : (
            <div className="divide-y divide-[var(--line-soft)] max-h-72 overflow-y-auto">
              {hub.recentActivities.slice(0, 10).map((ev) => (
                <div key={ev.id} className="py-2 text-xs">
                  <div className="font-semibold text-[var(--text)]">{ev.title}</div>
                  {ev.summary && <div className="text-[11px] text-[var(--text-2)]">{ev.summary}</div>}
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {ev.actorName || "Sistem"} · {ev.createdAt.slice(0, 16).replace("T", " ")}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
