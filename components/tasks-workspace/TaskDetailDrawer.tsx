"use client"

import React, { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  TASK_DEPENDENCY_LABELS,
  TASK_DEPENDENCY_TYPES,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from "@/lib/notes-tasks/constants"
import {
  RECURRENCE_FREQ_LABELS,
  WEEKDAY_SHORT_TR,
  formatRecurrenceLabel,
  parseRecurrenceRule,
  serializeRecurrenceRule,
  type RecurrenceConfig,
  type RecurrenceFrequency,
} from "@/lib/notes-tasks/recurrenceHelper"
import { TaskTimeTrackerSection } from "./TaskTimeTrackerSection"
import { AiConsentModal } from "@/components/notes-tasks/AiConsentModal"
import { useAiAvailability } from "@/components/notes-tasks/useAiAvailability"
import { RecordPickerControl } from "@/components/notes/RecordPickerControl"
import { RichNoteEditor } from "@/components/notes/RichNoteEditor"
import { getTokenBadgeClass } from "@/components/notes/noteThemeHelpers"
import type {
  ActivityEventDTO,
  AiTaskSuggestionOutput,
  ExtendedTodoDTO,
  FollowDTO,
  MentionCandidateDTO,
  ResolvedRecordSummary,
  TagDTO,
  TaskChecklistDTO,
  TaskCommentDTO,
  TaskDependencyDTO,
  TaskDependencyType,
  TaskPriority,
  TaskStatusConfigDTO,
} from "@/lib/notes-tasks/types"
import {
  ActivityIcon,
  AlertTriangle,
  ArrowDownIcon,
  ArrowUpIcon,
  Bell,
  BellOff,
  CheckCircleIcon,
  ZapIcon,
  CheckSquare,
  Download,
  FileText,
  GitBranchIcon,
  HourglassIcon,
  MessageSquareIcon,
  Paperclip,
  Plus,
  RepeatIcon,
  Save,
  TagIcon,
  Trash2,
  Users,
  X,
} from "./TaskIcons"
import {
  formatShortDateTr,
  logRecordOpenedEvent,
  toDateInputValue,
  toDateTimeLocalValue,
} from "./taskUiHelpers"

interface TaskDetailDrawerProps {
  open: boolean
  todoId: string | null
  isNew: boolean
  defaultStatus?: string
  defaultDueDate?: string
  allTodos: ExtendedTodoDTO[]
  statuses: TaskStatusConfigDTO[]
  tags: TagDTO[]
  candidates: MentionCandidateDTO[]
  isManager: boolean
  onSaved: (saved: ExtendedTodoDTO) => void
  onDeleted: () => void
  onOpenOtherTask: (id: string) => void
  onClose: () => void
}

interface FullTodoDetail extends ExtendedTodoDTO {
  subtasks?: ExtendedTodoDTO[]
  checklists?: TaskChecklistDTO[]
  dependencies?: { predecessors: TaskDependencyDTO[]; successors: TaskDependencyDTO[] }
  comments?: TaskCommentDTO[]
}

export function TaskDetailDrawer({
  open,
  todoId,
  isNew,
  defaultStatus = "pending",
  defaultDueDate = "",
  allTodos,
  statuses,
  tags,
  candidates,
  isManager,
  onSaved,
  onDeleted,
  onOpenOtherTask,
  onClose,
}: TaskDetailDrawerProps) {
  const [detail, setDetail] = useState<FullTodoDetail | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<"details" | "time" | "comments" | "activity">("details")

  // Form alanları
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [status, setStatus] = useState(defaultStatus)
  const [priority, setPriority] = useState<TaskPriority>("medium")
  const [assigneeId, setAssigneeId] = useState("")
  const [startDate, setStartDate] = useState("")
  const [dueDate, setDueDate] = useState("")
  const [reminderAt, setReminderAt] = useState("")
  const [estimatedMinutes, setEstimatedMinutes] = useState("")
  const [dailyUrgentReminder, setDailyUrgentReminder] = useState(false)
  const [isWaiting, setIsWaiting] = useState(false)
  const [waitingReason, setWaitingReason] = useState("")
  const [linkedRecord, setLinkedRecord] = useState<ResolvedRecordSummary | null>(null)
  const [tagIds, setTagIds] = useState<string[]>([])
  const [attachments, setAttachments] = useState<string[]>([])
  const [editorKey, setEditorKey] = useState("new")

  // Tekrarlama durumu
  const [recurrenceEnabled, setRecurrenceEnabled] = useState(false)
  const [recFreq, setRecFreq] = useState<RecurrenceFrequency>("weekly")
  const [recInterval, setRecInterval] = useState("1")
  const [recWeekDays, setRecWeekDays] = useState<number[]>([1])
  const [recEndType, setRecEndType] = useState<"never" | "until" | "count">("never")
  const [recEndDate, setRecEndDate] = useState("")
  const [recMaxCount, setRecMaxCount] = useState("10")
  const [editScope, setEditScope] = useState<"this" | "series">("this")

  // Alt bileşen formları
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("")
  const [newChecklistTitle, setNewChecklistTitle] = useState("")
  const [newItemTexts, setNewItemTexts] = useState<Record<string, string>>({})
  const [depPredId, setDepPredId] = useState("")
  const [depType, setDepType] = useState<TaskDependencyType>("finish_to_start")
  const [newComment, setNewComment] = useState("")
  const [followers, setFollowers] = useState<FollowDTO[]>([])
  const [followersOpen, setFollowersOpen] = useState(false)
  const [activities, setActivities] = useState<ActivityEventDTO[]>([])
  const [uploading, setUploading] = useState(false)

  // Faz 6: Görev AI Önerisi (Öncelik, Süre, İş Yükü Duyarlı Sorumlu & Etiket)
  const {
    status: aiStatus,
    showAiButtons,
    isDemoEnv: aiIsDemoEnv,
    acceptConsent: acceptAiConsent,
  } = useAiAvailability()
  const [aiSuggestLoading, setAiSuggestLoading] = useState(false)
  const [aiSuggestion, setAiSuggestion] = useState<AiTaskSuggestionOutput | null>(null)
  const [aiConsentOpen, setAiConsentOpen] = useState(false)

  const handleRequestAiSuggestion = async () => {
    if (!title.trim() && !detail?.id) {
      toast.error("Öneri alabilmek için önce bir görev başlığı yazın.")
      return
    }
    setAiSuggestLoading(true)
    try {
      const res = await fetch("/api/notes-tasks/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose: "task_suggest",
          todoId: detail?.id || undefined,
          title: title.trim() || undefined,
          description: description || undefined,
          recordType: linkedRecord?.recordType ?? null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 428 && json?.code === "CONSENT_REQUIRED") {
        setAiConsentOpen(true)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Yapay zeka önerisi alınamadı.")
        return
      }
      setAiSuggestion(json as AiTaskSuggestionOutput)
    } catch {
      toast.error("Yapay zeka servisine bağlanılamadı.")
    } finally {
      setAiSuggestLoading(false)
    }
  }

  const handleApplyAiSuggestion = () => {
    if (!aiSuggestion) return
    setPriority(aiSuggestion.priority)
    if (aiSuggestion.estimatedMinutes > 0) {
      setEstimatedMinutes(String(aiSuggestion.estimatedMinutes))
    }
    if (aiSuggestion.recommendedAssigneeId) {
      setAssigneeId(aiSuggestion.recommendedAssigneeId)
    }
    if (aiSuggestion.suggestedTagIds.length > 0) {
      setTagIds((prev) => Array.from(new Set([...prev, ...aiSuggestion.suggestedTagIds])))
    }
    toast.success("Öneri form alanlarına aktarıldı. Kaydettiğinizde uygulanacaktır.")
    setAiSuggestion(null)
  }

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const loadDetail = useCallback(async (id: string) => {
    setLoading(true)
    try {
      const [detRes, actRes] = await Promise.all([
        fetch(`/api/todos/workspace/${id}`),
        fetch(`/api/notes-tasks/activity?entityType=todo&entityId=${encodeURIComponent(id)}&take=40`),
      ])
      const detJson = await detRes.json()
      if (!detRes.ok) {
        toast.error(detJson?.error || "Görev detayı alınamadı.")
        return
      }
      setDetail(detJson)
      setTitle(detJson.title || "")
      setDescription(detJson.description || "")
      setStatus(detJson.status || "pending")
      setPriority((detJson.priority as TaskPriority) || "medium")
      setAssigneeId(detJson.assigneeId || "")
      setStartDate(toDateInputValue(detJson.startDate))
      setDueDate(toDateInputValue(detJson.dueDate))
      setReminderAt(toDateTimeLocalValue(detJson.reminderAt))
      setEstimatedMinutes(detJson.estimatedMinutes ? String(detJson.estimatedMinutes) : "")
      setDailyUrgentReminder(Boolean(detJson.dailyUrgentReminder))
      setIsWaiting(Boolean(detJson.isWaiting))
      setWaitingReason(detJson.waitingReason || "")
      setLinkedRecord(detJson.linkedRecord ?? null)
      setTagIds((detJson.tags || []).map((t: TagDTO) => t.id))
      setAttachments(Array.isArray(detJson.attachments) ? detJson.attachments : [])
      setEditorKey(`${detJson.id}:${detJson.updatedAt}`)
      setEditScope("this")

      const parsedRec = parseRecurrenceRule(detJson.recurrenceRule)
      if (parsedRec) {
        setRecurrenceEnabled(true)
        setRecFreq(parsedRec.frequency)
        setRecInterval(String(parsedRec.interval || 1))
        setRecWeekDays(parsedRec.byWeekDays && parsedRec.byWeekDays.length > 0 ? parsedRec.byWeekDays : [1])
        setRecEndType(parsedRec.endType || "never")
        setRecEndDate(toDateInputValue(detJson.recurrenceEndDate || parsedRec.endDate))
        setRecMaxCount(String(detJson.recurrenceMaxCount || parsedRec.maxCount || 10))
      } else {
        setRecurrenceEnabled(false)
      }

      if (actRes.ok) {
        const actJson = await actRes.json()
        setActivities(Array.isArray(actJson?.data) ? actJson.data : [])
      }
    } catch {
      toast.error("Görev detayı yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    setActiveTab("details")
    setFollowersOpen(false)
    if (isNew || !todoId) {
      setDetail(null)
      setTitle("")
      setDescription("")
      setStatus(defaultStatus)
      setPriority("medium")
      setAssigneeId("")
      setStartDate("")
      setDueDate(toDateInputValue(defaultDueDate))
      setReminderAt("")
      setEstimatedMinutes("")
      setDailyUrgentReminder(false)
      setIsWaiting(false)
      setWaitingReason("")
      setLinkedRecord(null)
      setTagIds([])
      setAttachments([])
      setRecurrenceEnabled(false)
      setActivities([])
      setEditorKey(`new:${Date.now()}`)
      return
    }
    loadDetail(todoId)
  }, [open, isNew, todoId, defaultStatus, defaultDueDate, loadDetail])

  if (!open) return null

  const buildRecurrenceRule = (): string | null => {
    if (!recurrenceEnabled) return null
    const cfg: RecurrenceConfig = {
      frequency: recFreq,
      interval: Math.max(1, Number.parseInt(recInterval, 10) || 1),
      byWeekDays: recFreq === "weekly" || recFreq === "custom" ? recWeekDays : undefined,
      endType: recEndType,
      endDate: recEndType === "until" ? recEndDate || null : null,
      maxCount: recEndType === "count" ? Math.max(1, Number.parseInt(recMaxCount, 10) || 1) : null,
    }
    return serializeRecurrenceRule(cfg)
  }

  const handleSave = async (overrideBlock = false) => {
    if (!title.trim()) {
      toast.error("Görev başlığı zorunludur.")
      return
    }
    setSaving(true)
    try {
      const payload = {
        title: title.trim(),
        description,
        status,
        priority,
        assigneeId: assigneeId || null,
        startDate: startDate ? `${startDate}T09:00:00.000Z` : null,
        dueDate: dueDate ? `${dueDate}T17:00:00.000Z` : null,
        reminderAt: reminderAt ? new Date(reminderAt).toISOString() : null,
        estimatedMinutes: estimatedMinutes ? Number.parseInt(estimatedMinutes, 10) : null,
        dailyUrgentReminder: priority === "urgent" ? dailyUrgentReminder : false,
        isWaiting,
        waitingReason: isWaiting ? waitingReason.trim() || null : null,
        recordType: linkedRecord?.recordType ?? null,
        recordId: linkedRecord?.recordId ?? null,
        tagIds,
        attachments,
        recurrenceRule: buildRecurrenceRule(),
        recurrenceEndDate: recurrenceEnabled && recEndType === "until" && recEndDate ? `${recEndDate}T23:59:59.000Z` : null,
        recurrenceMaxCount: recurrenceEnabled && recEndType === "count" ? Number.parseInt(recMaxCount, 10) || 1 : null,
        editScope,
        overrideBlock,
      }

      const url = isNew || !detail ? "/api/todos/workspace" : `/api/todos/workspace/${detail.id}`
      const method = isNew || !detail ? "POST" : "PATCH"

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()

      if (res.status === 409 && json?.code === "DEPENDENCY_BLOCKED") {
        if (
          isManager &&
          confirm(`${json.error}\n\nYönetici olarak bağımlılık engelini aşarak durumu değiştirmek istiyor musunuz?`)
        ) {
          await handleSave(true)
          return
        }
        toast.error(json.error)
        return
      }

      if (!res.ok) {
        toast.error(json?.error || "Görev kaydedilemedi.")
        return
      }

      toast.success(isNew ? "Yeni görev oluşturuldu." : "Görev güncellendi.")
      onSaved(json)
      if (isNew) {
        onOpenOtherTask(json.id)
      } else {
        await loadDetail(json.id)
      }
    } catch {
      toast.error("Kayıt sırasında hata oluştu.")
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!detail) return
    if (!confirm("Bu görevi silmek istediğinize emin misiniz?")) return
    const res = await fetch(`/api/todos/workspace/${detail.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Görev silindi.")
      onDeleted()
      onClose()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Görev silinemedi.")
    }
  }

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || !newSubtaskTitle.trim()) return
    const res = await fetch("/api/todos/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: newSubtaskTitle.trim(),
        parentId: detail.id,
        priority: "medium",
        status: "pending",
      }),
    })
    if (res.ok) {
      setNewSubtaskTitle("")
      toast.success("Alt görev eklendi.")
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleToggleSubtask = async (sub: ExtendedTodoDTO) => {
    const nextStatus = sub.status === "completed" ? "pending" : "completed"
    const res = await fetch(`/api/todos/workspace/${sub.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    })
    if (res.ok && detail) {
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleCreateChecklist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || !newChecklistTitle.trim()) return
    const res = await fetch(`/api/todos/${detail.id}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newChecklistTitle.trim() }),
    })
    if (res.ok) {
      setNewChecklistTitle("")
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleAddChecklistItem = async (checklistId: string) => {
    if (!detail) return
    const txt = (newItemTexts[checklistId] || "").trim()
    if (!txt) return
    const res = await fetch(`/api/todos/${detail.id}/checklists`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checklistId, title: txt }),
    })
    if (res.ok) {
      setNewItemTexts((prev) => ({ ...prev, [checklistId]: "" }))
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleToggleChecklistItem = async (itemId: string, isCompleted: boolean) => {
    if (!detail) return
    const res = await fetch(`/api/todos/${detail.id}/checklists`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, isCompleted }),
    })
    if (res.ok) {
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleMoveChecklistItem = async (
    checklist: TaskChecklistDTO,
    idx: number,
    dir: -1 | 1
  ) => {
    if (!detail) return
    const targetIdx = idx + dir
    if (targetIdx < 0 || targetIdx >= checklist.items.length) return
    const a = checklist.items[idx]
    const b = checklist.items[targetIdx]
    await Promise.all([
      fetch(`/api/todos/${detail.id}/checklists`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: a.id, sortOrder: targetIdx }),
      }),
      fetch(`/api/todos/${detail.id}/checklists`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId: b.id, sortOrder: idx }),
      }),
    ])
    await loadDetail(detail.id)
  }

  const handleDeleteChecklistOrItem = async (params: { checklistId?: string; itemId?: string }) => {
    if (!detail) return
    const qs = new URLSearchParams()
    if (params.checklistId) qs.set("checklistId", params.checklistId)
    if (params.itemId) qs.set("itemId", params.itemId)
    const res = await fetch(`/api/todos/${detail.id}/checklists?${qs.toString()}`, { method: "DELETE" })
    if (res.ok) {
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleAddDependency = async () => {
    if (!detail || !depPredId) return
    const res = await fetch(`/api/todos/${detail.id}/dependencies`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        predecessorTaskId: depPredId,
        successorTaskId: detail.id,
        dependencyType: depType,
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json?.error || "Bağımlılık eklenemedi.")
      return
    }
    setDepPredId("")
    toast.success("Bağımlılık eklendi.")
    await loadDetail(detail.id)
    onSaved(detail)
  }

  const handleRemoveDependency = async (dependencyId: string) => {
    if (!detail) return
    const res = await fetch(
      `/api/todos/${detail.id}/dependencies?dependencyId=${encodeURIComponent(dependencyId)}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      toast.success("Bağımlılık kaldırıldı.")
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail || !newComment.trim()) return
    const res = await fetch(`/api/todos/${detail.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: newComment.trim() }),
    })
    if (res.ok) {
      setNewComment("")
      toast.success("Yorum eklendi.")
      await loadDetail(detail.id)
      onSaved(detail)
    }
  }

  const handleDeleteComment = async (commentId: string) => {
    if (!detail) return
    const res = await fetch(
      `/api/todos/${detail.id}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    )
    if (res.ok) await loadDetail(detail.id)
  }

  const handleUploadAttachments = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const formData = new FormData()
      Array.from(files).forEach((f) => formData.append("files", f))
      const res = await fetch("/api/upload", { method: "POST", body: formData })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Dosya yüklenemedi.")
        return
      }
      const next = [...attachments, ...(Array.isArray(json.urls) ? json.urls : [])]
      setAttachments(next)
      toast.success("Ek dosya yüklendi; kaydettiğinizde göreve işlenir.")
    } finally {
      setUploading(false)
    }
  }

  const handleToggleFollow = async () => {
    if (!detail) return
    const method = detail.isFollowing ? "DELETE" : "POST"
    const url = detail.isFollowing
      ? `/api/notes-tasks/follows?entityType=todo&entityId=${encodeURIComponent(detail.id)}`
      : "/api/notes-tasks/follows"
    const res = await fetch(url, {
      method,
      headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" ? JSON.stringify({ entityType: "todo", entityId: detail.id }) : undefined,
    })
    if (res.ok) {
      toast.success(detail.isFollowing ? "Takipten çıkıldı." : "Görev takip ediliyor.")
      await loadDetail(detail.id)
    }
  }

  const toggleFollowersPopover = async () => {
    if (!detail) return
    setFollowersOpen((o) => !o)
    const res = await fetch(
      `/api/notes-tasks/follows?entityType=todo&entityId=${encodeURIComponent(detail.id)}`
    )
    if (res.ok) {
      const j = await res.json()
      setFollowers(Array.isArray(j?.data) ? j.data : [])
    }
  }

  const readOnly = Boolean(!isNew && detail && !detail.canEdit)
  const subtaskPct = detail?.subtaskProgressPct ?? 0

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        {/* Üst Başlık */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2 min-w-0">
            <CheckSquare className="h-4 w-4 text-[var(--brand)] shrink-0" />
            <h3 className="truncate text-sm font-bold text-[var(--text)]">
              {isNew ? "Yeni Görev Oluştur" : "Görev Detayı"}
            </h3>
            {detail?.isOverdue && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--bad-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--bad)]">
                <AlertTriangle className="h-3 w-3" /> Gecikti
              </span>
            )}
            {detail?.isBlocked && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--warn)]">
                <HourglassIcon className="h-3 w-3" /> Bağımlılık Bekliyor
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {detail && (
              <div className="relative">
                <button
                  type="button"
                  onClick={toggleFollowersPopover}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs ${
                    detail.isFollowing
                      ? "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                  }`}
                >
                  {detail.isFollowing ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                  {detail.followerCount ?? 0}
                </button>
                {followersOpen && (
                  <div className="absolute right-0 top-full z-40 mt-1 w-60 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-modal)] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                        <Users className="h-3.5 w-3.5 text-[var(--brand)]" /> Takipçiler ({followers.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleToggleFollow}
                        className="font-semibold text-[var(--brand)] hover:underline"
                      >
                        {detail.isFollowing ? "Bırak" : "Takip Et"}
                      </button>
                    </div>
                    <div className="max-h-32 overflow-y-auto divide-y divide-[var(--line-soft)]">
                      {followers.map((f) => (
                        <div key={f.id} className="py-1 text-[var(--text-2)]">
                          {f.user?.fullName || f.userId}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
            {detail?.canDelete && (
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                title="Görevi sil"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Sekmeler (Detay / Zaman Takibi / Yorumlar / Aktivite) */}
        {detail && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] px-5 pt-2 text-xs">
            <div className="flex items-center gap-1">
              {[
                { k: "details" as const, label: "Detaylar & Alt İşler" },
                {
                  k: "time" as const,
                  label: `Zaman Takibi${detail.actualMinutes ? ` (${detail.actualMinutes} dk)` : ""}`,
                },
                { k: "comments" as const, label: `Yorumlar (${detail.comments?.length ?? 0})` },
                { k: "activity" as const, label: `Aktivite (${activities.length})` },
              ].map((tb) => (
                <button
                  key={tb.k}
                  type="button"
                  onClick={() => setActiveTab(tb.k)}
                  className={`border-b-2 px-3 py-2 font-semibold transition-colors ${
                    activeTab === tb.k
                      ? "border-[var(--brand)] text-[var(--brand)]"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  {tb.label}
                </button>
              ))}
            </div>
            {detail.automationRuleId && (
              <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                <ZapIcon className="h-3 w-3" /> Otomatik Üretildi
              </span>
            )}
          </div>
        )}

        {/* Gövde */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {loading ? (
            <div className="py-12 text-center text-[var(--text-muted)]">Görev yükleniyor…</div>
          ) : activeTab === "time" && detail ? (
            <TaskTimeTrackerSection
              todoId={detail.id}
              estimatedMinutes={detail.estimatedMinutes}
              readOnly={readOnly}
              onTimerChanged={() => {
                loadDetail(detail.id)
                onSaved(detail)
              }}
            />
          ) : activeTab === "comments" && detail ? (
            <div className="space-y-4">
              <form onSubmit={handleAddComment} className="space-y-2">
                <textarea
                  rows={3}
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Yorum yazın… (@kullanici veya @ekip ile bahsedebilirsiniz)"
                  className="w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    @etiketlenen kişilere bildirim gönderilir.
                  </span>
                  <button
                    type="submit"
                    disabled={!newComment.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white disabled:opacity-50"
                  >
                    <MessageSquareIcon className="h-3.5 w-3.5" /> Yorum Gönder
                  </button>
                </div>
              </form>

              <div className="space-y-2.5">
                {(detail.comments || []).length === 0 ? (
                  <div className="py-8 text-center text-[var(--text-muted)]">Henüz yorum yok.</div>
                ) : (
                  detail.comments!.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--text)]">
                          {c.author?.fullName || "Kullanıcı"}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {new Date(c.createdAt).toLocaleString("tr-TR")}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap text-[var(--text-2)]">{c.content}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : activeTab === "activity" && detail ? (
            <div className="space-y-2">
              {activities.length === 0 ? (
                <div className="py-8 text-center text-[var(--text-muted)]">Aktivite kaydı yok.</div>
              ) : (
                activities.map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-start gap-2.5 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5"
                  >
                    <ActivityIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[var(--text)]">{ev.title}</div>
                      {ev.summary && <div className="text-[11px] text-[var(--text-2)]">{ev.summary}</div>}
                      <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                        {ev.actorName || "Sistem"} · {new Date(ev.createdAt).toLocaleString("tr-TR")}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              {/* Başlık */}
              <input
                type="text"
                value={title}
                disabled={readOnly}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Görev başlığı *"
                className="w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] px-3.5 py-2.5 text-sm font-bold text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
              />

              {/* Kaynak Not ve Bağlı Kayıt */}
              <div className="flex flex-wrap items-center gap-2">
                <RecordPickerControl
                  value={linkedRecord}
                  onChange={(rec) => {
                    setLinkedRecord(rec)
                    if (rec && detail) {
                      logRecordOpenedEvent(rec.recordType, rec.recordId, detail.id, "todo")
                    }
                  }}
                  disabled={readOnly}
                />
                {detail?.sourceNote && (
                  <Link
                    href={`/dashboard/notes?id=${encodeURIComponent(detail.sourceNote.id)}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--page)] px-2.5 py-1 text-xs font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Kaynak Not: {detail.sourceNote.title}
                  </Link>
                )}
                {!readOnly && showAiButtons && (
                  <button
                    type="button"
                    disabled={aiSuggestLoading}
                    onClick={handleRequestAiSuggestion}
                    className="ml-auto inline-flex items-center gap-1 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--brand)] hover:opacity-90 disabled:opacity-50"
                  >
                    <ZapIcon className="h-3 w-3" />
                    {aiSuggestLoading ? "Öneri hazırlanıyor…" : "AI Öneri Al"}
                  </button>
                )}
              </div>

              {/* AI Görev Alan Öneri Kartı (Kullanıcı onaylamadan uygulanmaz) */}
              {aiSuggestion && !readOnly && (
                <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--brand)]">
                      <ZapIcon className="h-3.5 w-3.5" />
                      Yapay Zeka Görev Önerisi (Önizleme)
                      {aiSuggestion.isDemoSample && aiIsDemoEnv && (
                        <span className="rounded-full border border-[var(--brand-line)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-semibold">
                          Örnek çıktı
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiSuggestion(null)}
                      className="text-[var(--text-muted)] hover:text-[var(--text)]"
                      aria-label="Öneriyi kapat"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-[11px]">
                    <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5">
                      <div className="text-[var(--text-muted)]">Önerilen Öncelik</div>
                      <div className="font-semibold text-[var(--text)]">
                        {TASK_PRIORITY_LABELS[aiSuggestion.priority] || aiSuggestion.priority}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5">
                      <div className="text-[var(--text-muted)]">Tahmini Süre</div>
                      <div className="font-semibold text-[var(--text)]">
                        {aiSuggestion.estimatedMinutes} dk
                      </div>
                    </div>
                    <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5">
                      <div className="text-[var(--text-muted)]">İş Yükü Duyarlı Sorumlu</div>
                      <div className="font-semibold text-[var(--text)]">
                        {aiSuggestion.recommendedAssigneeName || "Mevcut sorumlu korunabilir"}
                      </div>
                    </div>
                  </div>
                  {aiSuggestion.assigneeReason && (
                    <p className="text-[11px] text-[var(--text-2)]">{aiSuggestion.assigneeReason}</p>
                  )}
                  {aiSuggestion.reasoning && (
                    <p className="text-[11px] text-[var(--text-muted)]">{aiSuggestion.reasoning}</p>
                  )}
                  {aiSuggestion.suggestedTagNames.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="text-[var(--text-muted)]">Önerilen Etiketler:</span>
                      {aiSuggestion.suggestedTagNames.map((tn) => (
                        <span
                          key={tn}
                          className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 font-medium text-[var(--text)]"
                        >
                          #{tn}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setAiSuggestion(null)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] text-[var(--text-2)]"
                    >
                      Vazgeç
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyAiSuggestion}
                      className="rounded-lg bg-[var(--brand)] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[var(--brand-hover)]"
                    >
                      Öneriyi Forma Uygula
                    </button>
                  </div>
                </div>
              )}

              {/* Temel Alanlar Grid */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Durum</label>
                  <select
                    value={status}
                    disabled={readOnly}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    {statuses.map((st) => (
                      <option key={st.key} value={st.key}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Öncelik</label>
                  <select
                    value={priority}
                    disabled={readOnly}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {TASK_PRIORITY_LABELS[p]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Sorumlu</label>
                  <select
                    value={assigneeId}
                    disabled={readOnly}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  >
                    <option value="">Atanmamış</option>
                    {userCandidates.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Başlangıç Tarihi</label>
                  <input
                    type="date"
                    value={startDate}
                    disabled={readOnly}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Bitiş (Vade) Tarihi</label>
                  <input
                    type="date"
                    value={dueDate}
                    disabled={readOnly}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">Tahmini Süre (dk)</label>
                  <input
                    type="number"
                    min={0}
                    value={estimatedMinutes}
                    disabled={readOnly}
                    onChange={(e) => setEstimatedMinutes(e.target.value)}
                    placeholder="Örn. 60"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  />
                </div>

                <div className="col-span-2 space-y-1">
                  <label className="text-[11px] font-medium text-[var(--text-2)]">
                    Saatli Hatırlatıcı
                  </label>
                  <input
                    type="datetime-local"
                    value={reminderAt}
                    disabled={readOnly}
                    onChange={(e) => setReminderAt(e.target.value)}
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  />
                </div>

                {priority === "urgent" && (
                  <label className="col-span-2 sm:col-span-1 flex items-center gap-2 self-end rounded-lg border border-[var(--line)] bg-[var(--bad-soft)] px-2.5 py-2 text-[11px] font-medium text-[var(--bad)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={dailyUrgentReminder}
                      disabled={readOnly}
                      onChange={(e) => setDailyUrgentReminder(e.target.checked)}
                    />
                    Günlük acil hatırlatma
                  </label>
                )}
              </div>

              {/* Bekleme Durumu */}
              <div className="rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-3 space-y-2">
                <label className="flex items-center gap-2 font-medium text-[var(--text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isWaiting}
                    disabled={readOnly}
                    onChange={(e) => setIsWaiting(e.target.checked)}
                  />
                  <HourglassIcon className="h-3.5 w-3.5 text-[var(--warn)]" />
                  Görev beklemede (dış onay / bilgi bekleniyor)
                </label>
                {isWaiting && (
                  <input
                    type="text"
                    value={waitingReason}
                    disabled={readOnly}
                    onChange={(e) => setWaitingReason(e.target.value)}
                    placeholder="Bekleme sebebi…"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                  />
                )}
              </div>

              {/* Zengin Açıklama */}
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[var(--text-2)]">Zengin Açıklama</label>
                <RichNoteEditor
                  value={description}
                  noteKey={editorKey}
                  onChange={setDescription}
                  readOnly={readOnly}
                  mentionCandidates={candidates}
                  availableTags={tags}
                  compact
                />
              </div>

              {/* Tekrarlama Kuralı Editörü */}
              <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 font-semibold text-[var(--text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recurrenceEnabled}
                      disabled={readOnly}
                      onChange={(e) => setRecurrenceEnabled(e.target.checked)}
                    />
                    <RepeatIcon className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Tekrarlayan Görev
                  </label>
                  {recurrenceEnabled && (
                    <span className="text-[11px] text-[var(--brand)]">
                      {formatRecurrenceLabel(buildRecurrenceRule())}
                    </span>
                  )}
                </div>

                {recurrenceEnabled && (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={recFreq}
                        disabled={readOnly}
                        onChange={(e) => setRecFreq(e.target.value as RecurrenceFrequency)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                      >
                        {(Object.keys(RECURRENCE_FREQ_LABELS) as RecurrenceFrequency[]).map((f) => (
                          <option key={f} value={f}>
                            {RECURRENCE_FREQ_LABELS[f]}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-[var(--text-muted)]">Aralık:</span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={recInterval}
                          disabled={readOnly}
                          onChange={(e) => setRecInterval(e.target.value)}
                          className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                        />
                      </div>
                    </div>

                    {(recFreq === "weekly" || recFreq === "custom") && (
                      <div className="flex flex-wrap gap-1">
                        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                          const active = recWeekDays.includes(d)
                          return (
                            <button
                              key={d}
                              type="button"
                              disabled={readOnly}
                              onClick={() =>
                                setRecWeekDays((prev) =>
                                  prev.includes(d)
                                    ? prev.length > 1
                                      ? prev.filter((x) => x !== d)
                                      : prev
                                    : [...prev, d]
                                )
                              }
                              className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                                active
                                  ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                                  : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                              }`}
                            >
                              {WEEKDAY_SHORT_TR[d]}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={recEndType}
                        disabled={readOnly}
                        onChange={(e) => setRecEndType(e.target.value as "never" | "until" | "count")}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                      >
                        <option value="never">Bitiş: Süresiz</option>
                        <option value="until">Bitiş: Tarihe Kadar</option>
                        <option value="count">Bitiş: Tekrar Adedi</option>
                      </select>
                      {recEndType === "until" && (
                        <input
                          type="date"
                          value={recEndDate}
                          disabled={readOnly}
                          onChange={(e) => setRecEndDate(e.target.value)}
                          className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                        />
                      )}
                      {recEndType === "count" && (
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={recMaxCount}
                          disabled={readOnly}
                          onChange={(e) => setRecMaxCount(e.target.value)}
                          className="w-20 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                        />
                      )}
                    </div>

                    {detail?.recurrenceSeriesId && (
                      <div className="flex items-center gap-3 border-t border-[var(--line-soft)] pt-2 text-[11px]">
                        <span className="font-medium text-[var(--text-2)]">Düzenleme kapsamı:</span>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            checked={editScope === "this"}
                            onChange={() => setEditScope("this")}
                          />
                          Yalnızca bu oluşum
                        </label>
                        <label className="inline-flex items-center gap-1 cursor-pointer">
                          <input
                            type="radio"
                            checked={editScope === "series"}
                            onChange={() => setEditScope("series")}
                          />
                          Tüm açık seri
                        </label>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Etiketler */}
              <div className="flex flex-wrap items-center gap-1.5">
                <TagIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                {tags.map((t) => {
                  const sel = tagIds.includes(t.id)
                  return (
                    <button
                      key={t.id}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        setTagIds((prev) =>
                          prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[11px] ${
                        sel
                          ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                          : getTokenBadgeClass(t.colorToken)
                      }`}
                    >
                      #{t.name}
                    </button>
                  )
                })}
              </div>

              {/* Ek Dosyalar */}
              <div className="rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--page)] p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                    <Paperclip className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Ek Dosyalar ({attachments.length})
                  </span>
                  {!readOnly && (
                    <label className="cursor-pointer rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--brand)] hover:bg-[var(--brand-soft)]">
                      {uploading ? "Yükleniyor…" : "+ Dosya Yükle"}
                      <input
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => handleUploadAttachments(e.target.files)}
                      />
                    </label>
                  )}
                </div>
                {attachments.length > 0 && (
                  <div className="space-y-1">
                    {attachments.map((url, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[var(--brand)] hover:underline truncate"
                        >
                          <Download className="h-3 w-3 shrink-0" />
                          {url.split("/").pop() || url}
                        </a>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Alt Görevler (Mevcut Görevde) */}
              {detail && (
                <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text)]">
                      Alt Görevler ({detail.completedSubtaskCount ?? 0}/{detail.subtaskCount ?? 0})
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--brand)]">%{subtaskPct}</span>
                  </div>
                  {(detail.subtaskCount ?? 0) > 0 && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--muted-bg)]">
                      <div
                        className="h-full rounded-full bg-[var(--brand)]"
                        style={{ width: `${subtaskPct}%` }}
                      />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {(detail.subtasks || []).map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleToggleSubtask(sub)}
                            className={sub.status === "completed" ? "text-[var(--ok)]" : "text-[var(--text-muted)]"}
                          >
                            <CheckCircleIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenOtherTask(sub.id)}
                            className={`truncate text-left hover:text-[var(--brand)] ${
                              sub.status === "completed" ? "line-through text-[var(--text-muted)]" : "text-[var(--text)]"
                            }`}
                          >
                            {sub.title}
                          </button>
                        </div>
                        <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                          {formatShortDateTr(sub.dueDate)}
                        </span>
                      </div>
                    ))}
                  </div>
                  {!readOnly && (
                    <form onSubmit={handleAddSubtask} className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSubtaskTitle}
                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                        placeholder="Yeni alt görev ekle…"
                        className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Ekle
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Kontrol Listeleri */}
              {detail && (
                <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                      <CheckSquare className="h-3.5 w-3.5 text-[var(--brand)]" />
                      Kontrol Listeleri ({detail.checklists?.length ?? 0})
                    </span>
                  </div>

                  {(detail.checklists || []).map((cl) => (
                    <div
                      key={cl.id}
                      className="rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--text)]">
                          {cl.title} ({cl.completedCount}/{cl.totalCount})
                        </span>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => handleDeleteChecklistOrItem({ checklistId: cl.id })}
                            className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="space-y-1">
                        {cl.items.map((item, idx) => (
                          <div key={item.id} className="flex items-center justify-between gap-2 py-0.5">
                            <label className="flex flex-1 items-center gap-2 cursor-pointer min-w-0">
                              <input
                                type="checkbox"
                                checked={item.isCompleted}
                                disabled={readOnly}
                                onChange={(e) => handleToggleChecklistItem(item.id, e.target.checked)}
                              />
                              <span
                                className={`truncate ${
                                  item.isCompleted ? "line-through text-[var(--text-muted)]" : "text-[var(--text)]"
                                }`}
                              >
                                {item.title}
                              </span>
                            </label>
                            {!readOnly && (
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => handleMoveChecklistItem(cl, idx, -1)}
                                  className="rounded p-0.5 text-[var(--text-muted)] disabled:opacity-50 hover:bg-[var(--muted-bg)]"
                                >
                                  <ArrowUpIcon className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === cl.items.length - 1}
                                  onClick={() => handleMoveChecklistItem(cl, idx, 1)}
                                  className="rounded p-0.5 text-[var(--text-muted)] disabled:opacity-50 hover:bg-[var(--muted-bg)]"
                                >
                                  <ArrowDownIcon className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChecklistOrItem({ itemId: item.id })}
                                  className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--bad)]"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {!readOnly && (
                        <div className="flex gap-1.5 pt-1">
                          <input
                            type="text"
                            value={newItemTexts[cl.id] || ""}
                            onChange={(e) =>
                              setNewItemTexts((prev) => ({ ...prev, [cl.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault()
                                handleAddChecklistItem(cl.id)
                              }
                            }}
                            placeholder="Yeni madde ekle…"
                            className="flex-1 rounded border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs text-[var(--text)]"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddChecklistItem(cl.id)}
                            className="rounded border border-[var(--line)] bg-[var(--page)] px-2.5 py-1 text-[11px] font-medium text-[var(--brand)]"
                          >
                            + Madde
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  {!readOnly && (
                    <form onSubmit={handleCreateChecklist} className="flex gap-1.5">
                      <input
                        type="text"
                        value={newChecklistTitle}
                        onChange={(e) => setNewChecklistTitle(e.target.value)}
                        placeholder="Yeni kontrol listesi başlığı…"
                        className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--brand)]"
                      >
                        <Plus className="h-3.5 w-3.5" /> Liste Ekle
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Bağımlılıklar */}
              {detail && (
                <div className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] p-3 space-y-2.5">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                    <GitBranchIcon className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Görev Bağımlılıkları
                  </div>

                  {(detail.dependencies?.predecessors || []).length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Önce Tamamlanması Gerekenler (Öncül):
                      </div>
                      {detail.dependencies!.predecessors.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => onOpenOtherTask(d.predecessorTaskId)}
                              className="truncate font-medium text-[var(--text)] hover:text-[var(--brand)]"
                            >
                              {d.predecessorTitle || d.predecessorTaskId}
                            </button>
                            <div className="text-[10px] text-[var(--text-muted)]">
                              {TASK_DEPENDENCY_LABELS[d.dependencyType]} · Durum: {d.predecessorStatus}
                              {d.isBlocking && (
                                <span className="ml-1.5 font-semibold text-[var(--warn)]">(Engelliyor)</span>
                              )}
                            </div>
                          </div>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDependency(d.id)}
                              className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {(detail.dependencies?.successors || []).length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium text-[var(--text-muted)]">
                        Bu Görevi Bekleyenler (Ardıl):
                      </div>
                      {detail.dependencies!.successors.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] px-2.5 py-1.5"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenOtherTask(d.successorTaskId)}
                            className="truncate font-medium text-[var(--text)] hover:text-[var(--brand)]"
                          >
                            {d.successorTitle || d.successorTaskId} ({TASK_DEPENDENCY_LABELS[d.dependencyType]})
                          </button>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDependency(d.id)}
                              className="text-[var(--text-muted)] hover:text-[var(--bad)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {!readOnly && (
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-12 pt-1">
                      <select
                        value={depPredId}
                        onChange={(e) => setDepPredId(e.target.value)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)] sm:col-span-6"
                      >
                        <option value="">Öncül görev seçin…</option>
                        {allTodos
                          .filter((t) => t.id !== detail.id)
                          .map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                      </select>
                      <select
                        value={depType}
                        onChange={(e) => setDepType(e.target.value as TaskDependencyType)}
                        className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)] sm:col-span-4"
                      >
                        {TASK_DEPENDENCY_TYPES.map((dt) => (
                          <option key={dt} value={dt}>
                            {TASK_DEPENDENCY_LABELS[dt]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!depPredId}
                        onClick={handleAddDependency}
                        className="rounded-lg bg-[var(--brand)] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-40 sm:col-span-2"
                      >
                        Ekle
                      </button>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Alt Kaydet Çubuğu */}
        {!readOnly && activeTab === "details" && (
          <div className="flex items-center justify-end gap-2 border-t border-[var(--line-soft)] bg-[var(--page)] px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-4 py-2 text-xs text-[var(--text-2)]"
            >
              Kapat
            </button>
            <button
              type="button"
              disabled={saving || !title.trim()}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? "Kaydediliyor…" : isNew ? "Görevi Oluştur" : "Değişiklikleri Kaydet"}
            </button>
          </div>
        )}
      </div>

      <AiConsentModal
        open={aiConsentOpen}
        consentText={aiStatus?.consentTextTemplate || ""}
        consentVersion={aiStatus?.consentVersion || "v1"}
        onAccept={async () => {
          const ok = await acceptAiConsent()
          if (ok) {
            setAiConsentOpen(false)
            handleRequestAiSuggestion()
          }
          return ok
        }}
        onClose={() => setAiConsentOpen(false)}
      />
    </div>
  )
}
