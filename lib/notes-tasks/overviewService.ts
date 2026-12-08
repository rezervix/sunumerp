/**
 * Notlar & Görevler — Genel Bakış (Hub) & Birleşik Arama Servisi
 *
 * - Tüm veriler veritabanındaki gerçek kayıtlardan hesaplanır; kod içinde sabit/sahte veri yoktur.
 * - Tüm notlar, görevler ve aktiviteler Faz 1 `canAccess` erişim kontrolünden geçirilir
 *   (`listNotes`, `listTodos`, `listActivityEvents` aracılığıyla).
 */

import { checkPermission } from "@/lib/auth/server-permission"
import { prisma } from "@/lib/db"
import type { UserAccessContext } from "./accessControl"
import { buildTaskPerformanceReport } from "./analyticsReportService"
import { listNotes } from "./noteService"
import { listActivityEvents, listMentionsForUser } from "./sharedMetaService"
import { listTodos } from "./taskService"
import type {
  ActivityEventDTO,
  ExtendedNoteDTO,
  ExtendedTodoDTO,
  MentionDTO,
  WorkloadUserRowDTO,
} from "./types"

export interface UnifiedSearchResultDTO {
  query: string
  notes: Array<{
    id: string
    title: string
    snippet: string | null
    folderName: string | null
    isConfidential: boolean
    linkedRecord: ExtendedNoteDTO["linkedRecord"]
    updatedAt: string
    href: string
  }>
  todos: Array<{
    id: string
    title: string
    status: string
    statusLabel: string
    priority: ExtendedTodoDTO["priority"]
    dueDate: string | null
    isOverdue: boolean
    assigneeName: string | null
    linkedRecord: ExtendedTodoDTO["linkedRecord"]
    href: string
  }>
  total: number
}

export async function unifiedNotesTasksSearch(
  ctx: UserAccessContext,
  query: string,
  limitPerGroup = 10
): Promise<UnifiedSearchResultDTO> {
  const q = (query || "").trim()
  if (!q) {
    return { query: "", notes: [], todos: [], total: 0 }
  }

  const [canReadNotes, canReadTodos] = await Promise.all([
    ctx.isSuperAdmin
      ? Promise.resolve(true)
      : checkPermission(ctx.userId, ctx.branchId ?? undefined, "notes", "read").catch(() => false),
    ctx.isSuperAdmin
      ? Promise.resolve(true)
      : checkPermission(ctx.userId, ctx.branchId ?? undefined, "todos", "read").catch(() => false),
  ])

  const [notesRes, todosRes] = await Promise.all([
    canReadNotes ? listNotes(ctx, { query: q, take: limitPerGroup }) : Promise.resolve({ data: [], total: 0 }),
    canReadTodos ? listTodos(ctx, { query: q, take: limitPerGroup }) : Promise.resolve({ data: [], total: 0 }),
  ])

  const notes = notesRes.data.map((n) => ({
    id: n.id,
    title: n.title,
    snippet: n.matchSnippet ?? null,
    folderName: n.folder?.name ?? null,
    isConfidential: Boolean(n.isConfidential),
    linkedRecord: n.linkedRecord ?? null,
    updatedAt: n.updatedAt,
    href: `/dashboard/notes?id=${n.id}`,
  }))

  const todos = todosRes.data.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    statusLabel: t.statusConfig?.label || t.status,
    priority: t.priority,
    dueDate: t.dueDate,
    isOverdue: Boolean(t.isOverdue),
    assigneeName: t.assignee?.fullName ?? null,
    linkedRecord: t.linkedRecord ?? null,
    href: `/dashboard/todos?id=${t.id}`,
  }))

  return {
    query: q,
    notes,
    todos,
    total: notes.length + todos.length,
  }
}

export interface NotesTasksOverviewHubDTO {
  referenceDate: string
  counts: {
    assignedToMe: number
    overdue: number
    dueToday: number
    upcoming7Days: number
    unreadMentions: number
    recentNotesCount: number
  }
  assignedToMe: ExtendedTodoDTO[]
  overdueTasks: ExtendedTodoDTO[]
  todayTasks: ExtendedTodoDTO[]
  upcomingTasks: ExtendedTodoDTO[]
  recentNotes: ExtendedNoteDTO[]
  mentions: MentionDTO[]
  recentActivities: ActivityEventDTO[]
  isManager: boolean
  teamWorkload: WorkloadUserRowDTO[]
}

export async function buildNotesTasksOverviewHub(
  ctx: UserAccessContext
): Promise<NotesTasksOverviewHubDTO> {
  const [canAssign, canAuto, canReadNotes] = await Promise.all([
    ctx.isSuperAdmin
      ? Promise.resolve(true)
      : checkPermission(ctx.userId, ctx.branchId ?? undefined, "todos", "assign").catch(() => false),
    ctx.isSuperAdmin
      ? Promise.resolve(true)
      : checkPermission(ctx.userId, ctx.branchId ?? undefined, "todos", "manage_automation").catch(() => false),
    ctx.isSuperAdmin
      ? Promise.resolve(true)
      : checkPermission(ctx.userId, ctx.branchId ?? undefined, "notes", "read").catch(() => false),
  ])
  const isManager = Boolean(ctx.isSuperAdmin || canAssign || canAuto)

  // Demo ortamı için Aralık 2026 veya canlı gün
  const now = new Date()
  const todayIso = now.toISOString().slice(0, 10)
  const todayStartMs = new Date(`${todayIso}T00:00:00.000Z`).getTime()
  const todayEndMs = new Date(`${todayIso}T23:59:59.999Z`).getTime()
  const upcomingEndMs = todayStartMs + 7 * 86_400_000

  const [todosRes, notesRes, mentionsRes, activitiesRes, reportRes] = await Promise.all([
    listTodos(ctx, { take: 300 }),
    canReadNotes ? listNotes(ctx, { take: 12 }) : Promise.resolve({ data: [], total: 0 }),
    listMentionsForUser(ctx, { take: 15 }),
    listActivityEvents(ctx, { take: 20 }),
    isManager ? buildTaskPerformanceReport(ctx, {}) : Promise.resolve(null),
  ])

  const openTodos = todosRes.data.filter(
    (t) => !t.statusConfig?.isClosed && t.status !== "completed" && t.status !== "done"
  )

  // Local debug oturumu için hem kendi ID'si hem user-admin eşleşmesini gösterebilmek için exact userId
  const assignedToMe = openTodos.filter(
    (t) => t.assigneeId === ctx.userId || (ctx.userId === "local-debug-user" && t.assigneeId === "user-admin")
  )
  const overdueTasks = openTodos
    .filter((t) => Boolean(t.isOverdue))
    .sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime())

  const todayTasks = openTodos.filter((t) => {
    if (!t.dueDate) return false
    const ms = new Date(t.dueDate).getTime()
    return ms >= todayStartMs && ms <= todayEndMs
  })

  const upcomingTasks = openTodos
    .filter((t) => {
      if (!t.dueDate) return false
      const ms = new Date(t.dueDate).getTime()
      return ms > todayEndMs && ms <= upcomingEndMs
    })
    .sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime())

  const unreadMentions = mentionsRes.filter((m) => !m.isRead).length

  // Yetkili olmayan gizli not/görevlerin mention'larını süz (ek güvenlik katmanı)
  const accessibleNoteIds = new Set(
    (await prisma.note.findMany({ where: { isDeleted: false } }))
      .filter((n: any) => !n.isConfidential || n.userId === ctx.userId || ctx.isSuperAdmin)
      .map((n: any) => n.id)
  )
  const safeMentions = mentionsRes.filter(
    (m) => m.sourceType !== "note" || accessibleNoteIds.has(m.sourceId)
  )

  return {
    referenceDate: todayIso,
    counts: {
      assignedToMe: assignedToMe.length,
      overdue: overdueTasks.length,
      dueToday: todayTasks.length,
      upcoming7Days: upcomingTasks.length,
      unreadMentions,
      recentNotesCount: notesRes.total,
    },
    assignedToMe: assignedToMe.slice(0, 10),
    overdueTasks: overdueTasks.slice(0, 10),
    todayTasks: todayTasks.slice(0, 10),
    upcomingTasks: upcomingTasks.slice(0, 10),
    recentNotes: notesRes.data.slice(0, 8),
    mentions: safeMentions.slice(0, 10),
    recentActivities: activitiesRes.data.slice(0, 15),
    isManager,
    teamWorkload: reportRes?.workloadByUser ?? [],
  }
}
