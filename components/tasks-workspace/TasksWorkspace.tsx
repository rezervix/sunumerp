"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import {
  LINKABLE_RECORD_META,
  LINKABLE_RECORD_TYPES,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from "@/lib/notes-tasks/constants"
import type {
  ExtendedTodoDTO,
  MentionCandidateDTO,
  TagDTO,
  TaskGroupBy,
  TaskSavedViewDTO,
  TaskStatusConfigDTO,
  TaskTimeEntryDTO,
  TaskViewMode,
  TaskWorkspaceTab,
} from "@/lib/notes-tasks/types"
import { AiNaturalTaskBar } from "./AiNaturalTaskBar"
import { TaskAutomationsView } from "./TaskAutomationsView"
import { TaskCalendarView } from "./TaskCalendarView"
import { TaskDetailDrawer } from "./TaskDetailDrawer"
import { TaskGanttView } from "./TaskGanttView"
import {
  AlertTriangle,
  BarChartIcon,
  BookmarkIcon,
  CalendarIcon,
  Filter,
  GanttIcon,
  KanbanIcon,
  List,
  PauseIcon,
  PlayIcon,
  Plus,
  Search,
  StopIcon,
  TimerIcon,
  Trash2,
  X,
  ZapIcon,
} from "./TaskIcons"
import { TaskKanbanView } from "./TaskKanbanView"
import { TaskListView } from "./TaskListView"
import { TaskOverviewHubView } from "./TaskOverviewHubView"
import { TaskReportsView } from "./TaskReportsView"
import { TaskTimesheetView } from "./TaskTimesheetView"

const VIEW_STORAGE_KEY = "sunum_erp_todos_view_mode_v1"

export function TasksWorkspace() {
  const searchParams = useSearchParams()
  const { session, hasPermission, isSuperAdmin } = useAuth()

  const canCreate = isSuperAdmin || hasPermission("todos", "create")
  const canAssign = isSuperAdmin || hasPermission("todos", "assign")
  const canManageColumns = isSuperAdmin || hasPermission("todos", "manage_automation")

  // Ana Sekme (Görevler / Zaman Çizelgesi / Performans & İş Yükü / Otomasyonlar)
  const [workspaceTab, setWorkspaceTab] = useState<TaskWorkspaceTab>("tasks")

  // Aktif Zamanlayıcı Çubuğu
  const [activeTimer, setActiveTimer] = useState<TaskTimeEntryDTO | null>(null)
  const [activeTimerSec, setActiveTimerSec] = useState(0)

  // Görünüm, Gruplama, Sıralama
  const [viewMode, setViewMode] = useState<TaskViewMode>("list")
  const [groupBy, setGroupBy] = useState<TaskGroupBy>("status")
  const [sortBy, setSortBy] = useState("dueDate")
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc")

  // Ortak Filtreler
  const [searchQuery, setSearchQuery] = useState("")
  const [filterAssignee, setFilterAssignee] = useState("")
  const [filterPriority, setFilterPriority] = useState("")
  const [filterStatus, setFilterStatus] = useState("")
  const [filterTagId, setFilterTagId] = useState("")
  const [filterRecordType, setFilterRecordType] = useState("")
  const [filterDueAfter, setFilterDueAfter] = useState("")
  const [filterDueBefore, setFilterDueBefore] = useState("")
  const [onlyOverdue, setOnlyOverdue] = useState(false)
  const [onlyFollowing, setOnlyFollowing] = useState(false)
  const [onlyWaiting, setOnlyWaiting] = useState(false)
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)

  // Kayıtlı Görünümler
  const [savedViews, setSavedViews] = useState<TaskSavedViewDTO[]>([])
  const [savingViewOpen, setSavingViewOpen] = useState(false)
  const [newViewName, setNewViewName] = useState("")

  // Veri
  const [todos, setTodos] = useState<ExtendedTodoDTO[]>([])
  const [statuses, setStatuses] = useState<TaskStatusConfigDTO[]>([])
  const [tags, setTags] = useState<TagDTO[]>([])
  const [candidates, setCandidates] = useState<MentionCandidateDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Detay Drawer
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTodoId, setDrawerTodoId] = useState<string | null>(null)
  const [drawerIsNew, setDrawerIsNew] = useState(false)
  const [drawerDefaultStatus, setDrawerDefaultStatus] = useState("pending")
  const [drawerDefaultDue, setDrawerDefaultDue] = useState("")

  // Kullanıcı görünüm tercihini yükle
  const loadMetaAndViews = useCallback(async () => {
    try {
      const [stRes, tRes, cRes, vRes] = await Promise.all([
        fetch("/api/todos/statuses"),
        fetch("/api/notes-tasks/tags"),
        fetch("/api/notes-tasks/mention-candidates"),
        fetch("/api/todos/views"),
      ])
      if (stRes.ok) {
        const sj = await stRes.json()
        setStatuses(Array.isArray(sj?.data) ? sj.data : [])
      }
      if (tRes.ok) {
        const tj = await tRes.json()
        setTags(Array.isArray(tj?.data) ? tj.data : [])
      }
      if (cRes.ok) {
        const cj = await cRes.json()
        setCandidates(Array.isArray(cj?.all) ? cj.all : [])
      }
      if (vRes.ok) {
        const vj = await vRes.json()
        const views: TaskSavedViewDTO[] = Array.isArray(vj?.data) ? vj.data : []
        setSavedViews(views)
        if (vj?.defaultView?.viewMode) {
          setViewMode(vj.defaultView.viewMode)
          if (vj.defaultView.groupBy) setGroupBy(vj.defaultView.groupBy)
        } else if (typeof window !== "undefined") {
          const cached = window.localStorage.getItem(VIEW_STORAGE_KEY)
          if (cached === "list" || cached === "kanban" || cached === "calendar" || cached === "gantt") {
            setViewMode(cached)
          }
        }
      }
    } catch {
      // ignore
    }
  }, [])

  const loadTodos = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({ take: "300" })
      if (searchQuery.trim()) params.set("q", searchQuery.trim())
      if (filterAssignee) params.set("assigneeId", filterAssignee)
      if (filterPriority) params.set("priority", filterPriority)
      if (filterStatus) params.set("status", filterStatus)
      if (filterTagId) params.set("tagId", filterTagId)
      if (filterRecordType) params.set("recordType", filterRecordType)
      if (filterDueAfter) params.set("dueAfter", filterDueAfter)
      if (filterDueBefore) params.set("dueBefore", filterDueBefore)
      if (onlyOverdue) params.set("isOverdue", "true")
      if (onlyFollowing) params.set("onlyFollowing", "true")
      if (onlyWaiting) params.set("isWaiting", "true")

      const res = await fetch(`/api/todos/workspace?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || "Görevler listelenemedi.")
        setTodos([])
        return
      }
      setTodos(Array.isArray(json?.data) ? json.data : [])
    } catch {
      setError("Görevler yüklenirken bağlantı hatası oluştu.")
    } finally {
      setLoading(false)
    }
  }, [
    searchQuery,
    filterAssignee,
    filterPriority,
    filterStatus,
    filterTagId,
    filterRecordType,
    filterDueAfter,
    filterDueBefore,
    onlyOverdue,
    onlyFollowing,
    onlyWaiting,
  ])

  const loadActiveTimer = useCallback(async () => {
    try {
      const res = await fetch("/api/todos/time-entries?active=true")
      if (res.ok) {
        const json = await res.json()
        setActiveTimer(json?.activeTimer ?? null)
        setActiveTimerSec(Number(json?.activeTimer?.liveSeconds ?? 0))
      }
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (session) {
      loadMetaAndViews()
      loadActiveTimer()
    }
  }, [session, loadMetaAndViews, loadActiveTimer])

  useEffect(() => {
    if (!activeTimer || activeTimer.status !== "running") return
    const interval = setInterval(() => setActiveTimerSec((s) => s + 1), 1000)
    return () => clearInterval(interval)
  }, [activeTimer])

  const handleGlobalTimerControl = async (action: "pause" | "resume" | "stop") => {
    if (!activeTimer) return
    const res = await fetch(`/api/todos/time-entries/${encodeURIComponent(activeTimer.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    })
    if (res.ok) {
      await loadActiveTimer()
      if (action === "stop") {
        toast.success("Zamanlayıcı durduruldu ve süre kaydedildi.")
        loadTodos()
      }
    }
  }

  useEffect(() => {
    if (!session) return
    const timer = setTimeout(loadTodos, 150)
    return () => clearTimeout(timer)
  }, [session, loadTodos])

  // Deep-link `?id=...` ve `?tab=...` desteği
  useEffect(() => {
    const deepId = searchParams?.get("id")
    if (deepId && session) {
      setDrawerTodoId(deepId)
      setDrawerIsNew(false)
      setDrawerOpen(true)
    }
    const tabParam = searchParams?.get("tab")
    if (tabParam === "overview") setWorkspaceTab("overview")
    else if (tabParam === "automations" && canManageColumns) setWorkspaceTab("automations")
    else if (tabParam === "timesheet") setWorkspaceTab("timesheet")
    else if (tabParam === "reports") setWorkspaceTab("reports")
  }, [searchParams, session, canManageColumns])

  const handleChangeViewMode = async (next: TaskViewMode) => {
    setViewMode(next)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next)
    }
    try {
      await fetch("/api/todos/views", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Varsayılan Görünüm",
          viewMode: next,
          groupBy,
          sortBy,
          sortDir,
          isDefault: true,
        }),
      })
    } catch {
      // ignore
    }
  }

  const handleSaveFilterView = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newViewName.trim()) return
    const res = await fetch("/api/todos/views", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newViewName.trim(),
        viewMode,
        groupBy,
        sortBy,
        sortDir,
        isDefault: false,
        filters: {
          searchQuery,
          filterAssignee,
          filterPriority,
          filterStatus,
          filterTagId,
          filterRecordType,
          filterDueAfter,
          filterDueBefore,
          onlyOverdue,
          onlyFollowing,
          onlyWaiting,
        },
      }),
    })
    if (res.ok) {
      setNewViewName("")
      setSavingViewOpen(false)
      toast.success("Kişisel filtre görünümü kaydedildi.")
      loadMetaAndViews()
    }
  }

  const applySavedView = (v: TaskSavedViewDTO) => {
    setViewMode(v.viewMode)
    if (v.groupBy) setGroupBy(v.groupBy)
    if (v.sortBy) setSortBy(v.sortBy)
    setSortDir(v.sortDir || "asc")
    const f = v.filters || {}
    setSearchQuery(String(f.searchQuery || ""))
    setFilterAssignee(String(f.filterAssignee || ""))
    setFilterPriority(String(f.filterPriority || ""))
    setFilterStatus(String(f.filterStatus || ""))
    setFilterTagId(String(f.filterTagId || ""))
    setFilterRecordType(String(f.filterRecordType || ""))
    setFilterDueAfter(String(f.filterDueAfter || ""))
    setFilterDueBefore(String(f.filterDueBefore || ""))
    setOnlyOverdue(Boolean(f.onlyOverdue))
    setOnlyFollowing(Boolean(f.onlyFollowing))
    setOnlyWaiting(Boolean(f.onlyWaiting))
    toast.info(`"${v.name}" görünümü uygulandı.`)
  }

  const deleteSavedView = async (id: string) => {
    const res = await fetch(`/api/todos/views?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      setSavedViews((prev) => prev.filter((v) => v.id !== id))
      toast.success("Kayıtlı görünüm silindi.")
    }
  }

  const clearFilters = () => {
    setSearchQuery("")
    setFilterAssignee("")
    setFilterPriority("")
    setFilterStatus("")
    setFilterTagId("")
    setFilterRecordType("")
    setFilterDueAfter("")
    setFilterDueBefore("")
    setOnlyOverdue(false)
    setOnlyFollowing(false)
    setOnlyWaiting(false)
  }

  const handleStatusTransition = async (
    todoId: string,
    nextStatus: string,
    overrideBlock = false
  ) => {
    const res = await fetch(`/api/todos/workspace/${todoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus, overrideBlock }),
    })
    const json = await res.json().catch(() => ({}))
    if (res.status === 409 && json?.code === "DEPENDENCY_BLOCKED") {
      if (
        canManageColumns &&
        confirm(`${json.error}\n\nYönetici olarak bağımlılık engelini aşmak istiyor musunuz?`)
      ) {
        await handleStatusTransition(todoId, nextStatus, true)
        return
      }
      toast.error(json.error)
      return
    }
    if (!res.ok) {
      toast.error(json?.error || "Görev durumu güncellenemedi.")
      return
    }
    toast.success("Görev durumu güncellendi.")
    await loadTodos()
  }

  const handleRescheduleTask = async (todoId: string, newDueIso: string) => {
    const res = await fetch(`/api/todos/workspace/${todoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dueDate: newDueIso }),
    })
    if (res.ok) {
      toast.success("Görev tarihi güncellendi.")
      await loadTodos()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Tarih değiştirilemedi.")
    }
  }

  const handleQuickCreate = async (params: { status?: string; dueDate?: string; title: string }) => {
    const res = await fetch("/api/todos/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: params.title,
        status: params.status || "pending",
        dueDate: params.dueDate || null,
        priority: "medium",
      }),
    })
    if (res.ok) {
      toast.success("Hızlı görev oluşturuldu.")
      await loadTodos()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Görev eklenemedi.")
    }
  }

  const handleBulkAction = async (
    ids: string[],
    action: "status" | "priority" | "assign" | "archive" | "delete" | "add_tag",
    value?: string | null
  ) => {
    const res = await fetch("/api/todos/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, action, value }),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json?.error || "Toplu işlem başarısız oldu.")
      return
    }
    if (json.failed?.length > 0) {
      toast.warning(`${json.processed} görev işlendi, ${json.failed.length} görev engellendi (${json.failed[0].reason}).`)
    } else {
      toast.success(`${json.processed} görev başarıyla güncellendi.`)
    }
    await loadTodos()
  }

  const handleCreateColumn = async (label: string) => {
    const res = await fetch("/api/todos/statuses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label, category: "in_progress", colorToken: "info" }),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json?.error || "Sütun eklenemedi.")
      return
    }
    toast.success(`"${label}" durum sütunu eklendi.`)
    await loadMetaAndViews()
  }

  const stats = useMemo(() => {
    const closedKeys = new Set(statuses.filter((s) => s.isClosed).map((s) => s.key))
    closedKeys.add("completed")
    let open = 0
    let overdue = 0
    let blockedOrWaiting = 0
    let done = 0
    for (const t of todos) {
      if (closedKeys.has(t.status)) done++
      else open++
      if (t.isOverdue) overdue++
      if ((t.isBlocked || t.isWaiting) && !closedKeys.has(t.status)) blockedOrWaiting++
    }
    return { total: todos.length, open, overdue, blockedOrWaiting, done }
  }, [todos, statuses])

  const userCandidates = useMemo(() => candidates.filter((c) => c.kind === "user"), [candidates])
  const personalViews = useMemo(
    () => savedViews.filter((v) => v.name !== "Varsayılan Görünüm"),
    [savedViews]
  )
  const hasFilters = Boolean(
    searchQuery ||
      filterAssignee ||
      filterPriority ||
      filterStatus ||
      filterTagId ||
      filterRecordType ||
      filterDueAfter ||
      filterDueBefore ||
      onlyOverdue ||
      onlyFollowing ||
      onlyWaiting
  )

  return (
    <div className="space-y-4">
      {/* Üst Başlık + Görünüm Seçici + Yeni Görev */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">Yapılacaklar & Görev Yönetimi</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Liste, Kanban, Takvim ve Gantt görünümleri; kural tabanlı otomasyon, zaman takibi ve iş yükü raporları.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Canlı Aktif Zamanlayıcı Göstergesi */}
          {activeTimer && (
            <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--ok)] bg-[var(--ok-soft)] px-2.5 py-1.5 text-xs text-[var(--ok)]">
              <TimerIcon className="h-3.5 w-3.5 shrink-0" />
              <button
                type="button"
                onClick={() => {
                  setDrawerTodoId(activeTimer.todoId)
                  setDrawerIsNew(false)
                  setDrawerOpen(true)
                }}
                className="max-w-36 truncate font-semibold hover:underline"
                title={activeTimer.todoTitle || "Aktif görev"}
              >
                {activeTimer.todoTitle || "Zamanlayıcı"}
              </button>
              <span className="font-mono font-bold">
                {String(Math.floor(activeTimerSec / 3600)).padStart(2, "0")}:
                {String(Math.floor((activeTimerSec % 3600) / 60)).padStart(2, "0")}:
                {String(activeTimerSec % 60).padStart(2, "0")}
              </span>
              {activeTimer.status === "running" ? (
                <button
                  type="button"
                  onClick={() => handleGlobalTimerControl("pause")}
                  className="rounded p-0.5 hover:bg-[var(--bg)]"
                  title="Duraklat"
                >
                  <PauseIcon className="h-3 w-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleGlobalTimerControl("resume")}
                  className="rounded p-0.5 hover:bg-[var(--bg)]"
                  title="Devam Et"
                >
                  <PlayIcon className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleGlobalTimerControl("stop")}
                className="rounded p-0.5 text-[var(--bad)] hover:bg-[var(--bg)]"
                title="Durdur ve Kaydet"
              >
                <StopIcon className="h-3 w-3" />
              </button>
            </div>
          )}

          {/* Görünüm Seçici (yalnızca Görevler sekmesinde) */}
          {workspaceTab === "tasks" && (
            <div className="inline-flex items-center rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-1 text-xs shadow-xs">
              {[
                { k: "list" as const, label: "Liste", Icon: List },
                { k: "kanban" as const, label: "Kanban", Icon: KanbanIcon },
                { k: "calendar" as const, label: "Takvim", Icon: CalendarIcon },
                { k: "gantt" as const, label: "Gantt", Icon: GanttIcon },
              ].map(({ k, label, Icon }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleChangeViewMode(k)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                    viewMode === k
                      ? "bg-[var(--brand)] text-white"
                      : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}
            </div>
          )}

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setDrawerTodoId(null)
                setDrawerIsNew(true)
                setDrawerDefaultStatus("pending")
                setDrawerDefaultDue("")
                setDrawerOpen(true)
              }}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] shadow-[var(--shadow-brand)]"
            >
              <Plus className="h-4 w-4" />
              Yeni Görev
            </button>
          )}
        </div>
      </div>

      {/* Üst Çalışma Alanı Sekmeleri (Genel Bakış / Görevler / Zaman Çizelgesi / Raporlar / Otomasyonlar) */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--line)] pb-2 text-xs">
        {[
          { k: "overview" as const, label: "Genel Bakış", Icon: BookmarkIcon, visible: true },
          { k: "tasks" as const, label: "Görevler", Icon: List, visible: true },
          { k: "timesheet" as const, label: "Zaman Çizelgesi", Icon: TimerIcon, visible: true },
          { k: "reports" as const, label: "Performans & İş Yükü", Icon: BarChartIcon, visible: true },
          { k: "automations" as const, label: "Otomasyonlar", Icon: ZapIcon, visible: canManageColumns },
        ]
          .filter((t) => t.visible)
          .map(({ k, label, Icon }) => (
            <button
              key={k}
              type="button"
              onClick={() => setWorkspaceTab(k)}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-3.5 py-2 font-semibold transition-colors ${
                workspaceTab === k
                  ? "bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]"
                  : "text-[var(--text-2)] hover:bg-[var(--muted-bg)] border border-transparent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
      </div>

      {workspaceTab === "overview" ? (
        <TaskOverviewHubView
          onOpenTask={(id) => {
            setDrawerTodoId(id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onSwitchTab={(t) => setWorkspaceTab(t)}
        />
      ) : workspaceTab === "automations" ? (
        <TaskAutomationsView
          statuses={statuses}
          tags={tags}
          candidates={candidates}
          onOpenTask={(id) => {
            setDrawerTodoId(id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onChanged={() => loadTodos()}
        />
      ) : workspaceTab === "timesheet" ? (
        <TaskTimesheetView
          todos={todos}
          candidates={candidates}
          canViewOthers={canAssign || canManageColumns}
          onOpenTask={(id) => {
            setDrawerTodoId(id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onChanged={() => {
            loadTodos()
            loadActiveTimer()
          }}
        />
      ) : workspaceTab === "reports" ? (
        <TaskReportsView
          candidates={candidates}
          canManageConfig={canManageColumns}
        />
      ) : (
        <>

      {/* Özet Sayaç Kartları */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--text-muted)]">Toplam Görev</div>
          <div className="text-lg font-bold text-[var(--text)]">{stats.total}</div>
        </div>
        <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--text-muted)]">Açık</div>
          <div className="text-lg font-bold text-[var(--brand)]">{stats.open}</div>
        </div>
        <button
          type="button"
          onClick={() => setOnlyOverdue((v) => !v)}
          className={`rounded-[var(--radius-control)] border px-3.5 py-2.5 text-left transition-colors ${
            onlyOverdue
              ? "border-[var(--bad)] bg-[var(--bad-soft)]"
              : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--bad-soft)]"
          }`}
        >
          <div className="flex items-center gap-1 text-[11px] text-[var(--bad)]">
            <AlertTriangle className="h-3 w-3" /> Geciken
          </div>
          <div className="text-lg font-bold text-[var(--bad)]">{stats.overdue}</div>
        </button>
        <button
          type="button"
          onClick={() => setOnlyWaiting((v) => !v)}
          className={`rounded-[var(--radius-control)] border px-3.5 py-2.5 text-left transition-colors ${
            onlyWaiting
              ? "border-[var(--warn)] bg-[var(--warn-soft)]"
              : "border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--warn-soft)]"
          }`}
        >
          <div className="text-[11px] text-[var(--warn)]">Bekleyen / Bağımlı</div>
          <div className="text-lg font-bold text-[var(--warn)]">{stats.blockedOrWaiting}</div>
        </button>
        <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
          <div className="text-[11px] text-[var(--ok)]">Tamamlanan</div>
          <div className="text-lg font-bold text-[var(--ok)]">{stats.done}</div>
        </div>
      </div>

      {/* Doğal Dilde Görev Oluşturma (API/demo yoksa gizli) */}
      {canCreate && (
        <AiNaturalTaskBar candidates={candidates} onTaskCreated={() => loadTodos()} />
      )}

      {/* Ortak Filtre Çubuğu + Kayıtlı Kişisel Görünümler */}
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-card)] space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-52 flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Görev başlığı, açıklama veya bekleme sebebi ara…"
              className="w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] pl-8 pr-3 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
            />
          </div>

          <select
            value={filterAssignee}
            onChange={(e) => setFilterAssignee(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
          >
            <option value="">Tüm Sorumlular</option>
            {userCandidates.map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>

          <select
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
          >
            <option value="">Tüm Öncelikler</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {TASK_PRIORITY_LABELS[p]}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs text-[var(--text)]"
          >
            <option value="">Tüm Durumlar</option>
            {statuses.map((st) => (
              <option key={st.key} value={st.key}>
                {st.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setOnlyFollowing((v) => !v)}
            className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
              onlyFollowing
                ? "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)]"
            }`}
          >
            Takip Ettiklerim
          </button>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((s) => !s)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-medium ${
              showAdvancedFilters
                ? "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)]"
            }`}
          >
            <Filter className="h-3.5 w-3.5" /> Detaylı
          </button>

          <button
            type="button"
            onClick={() => setSavingViewOpen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--brand)]"
            title="Mevcut filtreyi kişisel görünüm olarak kaydet"
          >
            <BookmarkIcon className="h-3.5 w-3.5" /> Görünüm Kaydet
          </button>

          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-[var(--bad)] hover:underline"
            >
              Temizle
            </button>
          )}
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 gap-2 border-t border-[var(--line-soft)] pt-2.5 sm:grid-cols-4 text-xs">
            <select
              value={filterTagId}
              onChange={(e) => setFilterTagId(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">Tüm Etiketler</option>
              {tags.map((t) => (
                <option key={t.id} value={t.id}>
                  #{t.name}
                </option>
              ))}
            </select>
            <select
              value={filterRecordType}
              onChange={(e) => setFilterRecordType(e.target.value)}
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">Tüm Kayıt Türleri</option>
              {LINKABLE_RECORD_TYPES.map((rt) => (
                <option key={rt} value={rt}>
                  {LINKABLE_RECORD_META[rt].label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={filterDueAfter}
              onChange={(e) => setFilterDueAfter(e.target.value)}
              title="Vade başlangıcı"
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            />
            <input
              type="date"
              value={filterDueBefore}
              onChange={(e) => setFilterDueBefore(e.target.value)}
              title="Vade bitişi"
              className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            />
          </div>
        )}

        {savingViewOpen && (
          <form
            onSubmit={handleSaveFilterView}
            className="flex flex-wrap items-center gap-2 border-t border-[var(--line-soft)] pt-2.5 text-xs"
          >
            <input
              type="text"
              autoFocus
              value={newViewName}
              onChange={(e) => setNewViewName(e.target.value)}
              placeholder="Kayıtlı görünüm adı (ör. Acil Filo İşlerim)…"
              className="min-w-52 flex-1 rounded-lg border border-[var(--brand)] bg-[var(--page)] px-3 py-1.5 text-xs text-[var(--text)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--brand)] px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Kaydet
            </button>
            <button
              type="button"
              onClick={() => setSavingViewOpen(false)}
              className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--text-2)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </form>
        )}

        {/* Kayıtlı Kişisel Filtre Görünümleri */}
        {personalViews.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--line-soft)] pt-2 text-xs">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">Kayıtlı Görünümler:</span>
            {personalViews.map((v) => (
              <span
                key={v.id}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--page)] px-2.5 py-0.5 text-[11px]"
              >
                <button
                  type="button"
                  onClick={() => applySavedView(v)}
                  className="font-medium text-[var(--text)] hover:text-[var(--brand)]"
                >
                  {v.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteSavedView(v.id)}
                  className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                  title="Görünümü sil"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Ana Görünüm Gövdesi */}
      {loading ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-center text-xs text-[var(--text-muted)]">
          Görevler yükleniyor…
        </div>
      ) : error ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--bad)] bg-[var(--bad-soft)] p-6 text-center text-xs text-[var(--bad)]">
          {error}
        </div>
      ) : todos.length === 0 && viewMode === "list" ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-16 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--text)]">Eşleşen görev bulunamadı</p>
          <p className="text-xs text-[var(--text-muted)]">
            Filtreleri temizleyebilir veya yeni görev oluşturabilirsiniz.
          </p>
        </div>
      ) : viewMode === "kanban" ? (
        <TaskKanbanView
          todos={todos}
          statuses={statuses}
          canManageColumns={canManageColumns}
          onSelectTask={(t) => {
            setDrawerTodoId(t.id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onMoveTaskToStatus={(id, next) => handleStatusTransition(id, next)}
          onQuickCreateInStatus={(statusKey, title) =>
            handleQuickCreate({ status: statusKey, title })
          }
          onCreateColumn={handleCreateColumn}
        />
      ) : viewMode === "gantt" ? (
        <TaskGanttView
          todos={todos}
          isManager={canManageColumns}
          onSelectTask={(t) => {
            setDrawerTodoId(t.id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onDatesUpdated={() => loadTodos()}
        />
      ) : viewMode === "calendar" ? (
        <TaskCalendarView
          todos={todos}
          onSelectTask={(t) => {
            setDrawerTodoId(t.id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onRescheduleTask={handleRescheduleTask}
          onQuickAddOnDate={(dueDate, title) => handleQuickCreate({ dueDate, title })}
        />
      ) : (
        <TaskListView
          todos={todos}
          statuses={statuses}
          tags={tags}
          candidates={candidates}
          groupBy={groupBy}
          sortBy={sortBy}
          sortDir={sortDir}
          onChangeGroupBy={setGroupBy}
          onChangeSort={(field) => {
            if (sortBy === field) setSortDir((d) => (d === "asc" ? "desc" : "asc"))
            else {
              setSortBy(field)
              setSortDir("asc")
            }
          }}
          onSelectTask={(t) => {
            setDrawerTodoId(t.id)
            setDrawerIsNew(false)
            setDrawerOpen(true)
          }}
          onQuickStatusChange={(id, next) => handleStatusTransition(id, next)}
          onBulkAction={handleBulkAction}
        />
      )}
        </>
      )}

      {/* Zengin Görev Detay / Oluşturma Paneli */}
      <TaskDetailDrawer
        open={drawerOpen}
        todoId={drawerTodoId}
        isNew={drawerIsNew}
        defaultStatus={drawerDefaultStatus}
        defaultDueDate={drawerDefaultDue}
        allTodos={todos}
        statuses={statuses}
        tags={tags}
        candidates={candidates}
        isManager={canManageColumns}
        onSaved={() => {
          loadTodos()
          loadActiveTimer()
        }}
        onDeleted={() => {
          loadTodos()
          loadActiveTimer()
        }}
        onOpenOtherTask={(id) => {
          setDrawerTodoId(id)
          setDrawerIsNew(false)
          setDrawerOpen(true)
        }}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  )
}
