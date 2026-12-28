/**
 * Gantt / Zaman Çizelgesi — Saf (İstemci + Sunucu) Kritik Yol (CPM), Bağımlılık Kısıtı
 * ve Tarih Ölçeği Yardımcıları (Kütüphanesiz)
 *
 * - Hiçbir harici UI/grafik kütüphanesi veya sunucu modülü import etmez.
 * - Kritik yol hesabı (Forward Pass + Backward Pass + Slack <= 0).
 * - Sürükle-taşı / kenardan uzat işlemlerinde FS/SS/FF/SF + lagMinutes kısıt doğrulaması.
 */

import type { ExtendedTodoDTO, TaskDependencyDTO, TaskDependencyType } from "./types"

export type GanttZoomLevel = "day" | "week" | "month"
export type GanttGroupBy = "none" | "assignee" | "tag" | "record"

export interface GanttBarModel {
  todo: ExtendedTodoDTO
  startMs: number
  endMs: number
  durationDays: number
  progressPct: number
  isCritical: boolean
  slackDays: number
  earlyStartDay: number
  earlyFinishDay: number
}

export interface GanttDependencyEdge {
  id: string
  predecessorId: string
  successorId: string
  dependencyType: TaskDependencyType
  lagMinutes: number
  isCritical: boolean
}

export interface GanttConstraintViolation {
  dependencyId: string
  dependencyType: TaskDependencyType
  relatedTaskId: string
  relatedTaskTitle: string
  direction: "predecessor" | "successor"
  severity: "block" | "warning"
  message: string
}

export interface GanttCriticalPathResult {
  criticalTaskIds: Set<string>
  criticalEdgeIds: Set<string>
  slackByTaskId: Map<string, number>
  bars: GanttBarModel[]
  edges: GanttDependencyEdge[]
  rangeStartMs: number
  rangeEndMs: number
}

export const MS_PER_DAY = 86_400_000

export function startOfDayUtc(input: Date | string | number): number {
  const d = new Date(input)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

export function addDaysMs(ms: number, days: number): number {
  return ms + Math.round(days) * MS_PER_DAY
}

export function formatIsoDateDay(ms: number): string {
  const d = new Date(ms)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, "0")
  const day = String(d.getUTCDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}

/**
 * Bir görevin başlangıç ve bitiş tarihlerini normalize eder (eksikse makul 2 günlük aralık).
 */
export function resolveTaskDateRange(todo: Pick<ExtendedTodoDTO, "startDate" | "dueDate" | "createdAt">): {
  startMs: number
  endMs: number
  durationDays: number
} {
  const fallbackAnchor = todo.createdAt ? startOfDayUtc(todo.createdAt) : startOfDayUtc("2026-12-08")
  let startMs = todo.startDate ? startOfDayUtc(todo.startDate) : null
  let endMs = todo.dueDate ? startOfDayUtc(todo.dueDate) : null

  if (startMs === null && endMs === null) {
    startMs = fallbackAnchor
    endMs = addDaysMs(fallbackAnchor, 2)
  } else if (startMs === null && endMs !== null) {
    startMs = addDaysMs(endMs, -2)
  } else if (startMs !== null && endMs === null) {
    endMs = addDaysMs(startMs, 2)
  }

  const s = startMs as number
  const e = Math.max(s, endMs as number)
  // Gantt görselinde aynı güne düşen görevler en az 1 gün genişliğinde gösterilir
  const durationDays = Math.max(1, Math.round((e - s) / MS_PER_DAY) + 1)
  return { startMs: s, endMs: e, durationDays }
}

/**
 * Görevin ilerleme yüzdesini hesaplar (kapalı durum = 100%, alt görev + kontrol listesi ortalaması).
 */
export function computeTaskProgressPct(todo: ExtendedTodoDTO): number {
  if (todo.statusConfig?.isClosed || todo.status === "completed" || todo.status === "done") {
    return 100
  }
  const hasSubs = (todo.subtaskCount ?? 0) > 0
  const hasChecks = (todo.checklistProgress?.total ?? 0) > 0

  if (hasSubs && hasChecks) {
    const subPct = todo.subtaskProgressPct ?? 0
    const chkPct = Math.round(
      ((todo.checklistProgress?.completed ?? 0) / Math.max(1, todo.checklistProgress?.total ?? 1)) * 100
    )
    return Math.round((subPct + chkPct) / 2)
  }
  if (hasSubs) return todo.subtaskProgressPct ?? 0
  if (hasChecks) {
    return Math.round(
      ((todo.checklistProgress?.completed ?? 0) / Math.max(1, todo.checklistProgress?.total ?? 1)) * 100
    )
  }
  if (todo.status === "in_review") return 80
  if (todo.status === "in_progress") return 45
  if (todo.status === "waiting") return 25
  if (todo.status === "planned") return 10
  return 0
}

/**
 * Görev kümesi ve bağımlılıklar üzerinden CPM (Kritik Yol Yöntemi) hesaplar.
 * Döngü (cycle) bulunursa sonsuz döngüye girmeden güvenli fallback uygular.
 */
export function computeGanttModel(
  todos: ExtendedTodoDTO[],
  dependencies: Array<{
    id: string
    predecessorTaskId: string
    successorTaskId: string
    dependencyType: string
    lagMinutes?: number
  }>,
  todayRefIso = "2026-12-08"
): GanttCriticalPathResult {
  const todoIds = new Set(todos.map((t) => t.id))
  const validDeps = dependencies.filter(
    (d) => todoIds.has(d.predecessorTaskId) && todoIds.has(d.successorTaskId) && d.predecessorTaskId !== d.successorTaskId
  )

  const rangeMap = new Map<string, { startMs: number; endMs: number; durationDays: number }>()
  let minStart = Infinity
  let maxEnd = -Infinity

  for (const t of todos) {
    const r = resolveTaskDateRange(t)
    rangeMap.set(t.id, r)
    if (r.startMs < minStart) minStart = r.startMs
    if (r.endMs > maxEnd) maxEnd = r.endMs
  }

  const todayMs = startOfDayUtc(todayRefIso)
  if (!Number.isFinite(minStart) || !Number.isFinite(maxEnd)) {
    minStart = addDaysMs(todayMs, -7)
    maxEnd = addDaysMs(todayMs, 21)
  } else {
    minStart = Math.min(minStart, addDaysMs(todayMs, -3))
    maxEnd = Math.max(maxEnd, addDaysMs(todayMs, 7))
  }

  const rangeStartMs = addDaysMs(minStart, -2)
  const rangeEndMs = addDaysMs(maxEnd, 4)

  // CPM yalnızca en az 1 bağımlılığa dahil olan görev ağı üzerinde gerçek kritik yol üretir
  const adjOut = new Map<string, typeof validDeps>()
  const adjIn = new Map<string, typeof validDeps>()
  const inDegree = new Map<string, number>()

  for (const t of todos) {
    adjOut.set(t.id, [])
    adjIn.set(t.id, [])
    inDegree.set(t.id, 0)
  }
  for (const d of validDeps) {
    adjOut.get(d.predecessorTaskId)!.push(d)
    adjIn.get(d.successorTaskId)!.push(d)
    inDegree.set(d.successorTaskId, (inDegree.get(d.successorTaskId) ?? 0) + 1)
  }

  // Kahn topolojik sıralama
  const queue: string[] = []
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id)
  }
  const topo: string[] = []
  while (queue.length > 0) {
    const cur = queue.shift()!
    topo.push(cur)
    for (const edge of adjOut.get(cur) ?? []) {
      const nextDeg = (inDegree.get(edge.successorTaskId) ?? 1) - 1
      inDegree.set(edge.successorTaskId, nextDeg)
      if (nextDeg === 0) queue.push(edge.successorTaskId)
    }
  }
  // Döngüye takılan düğümler varsa sona ekle
  if (topo.length < todos.length) {
    const seen = new Set(topo)
    for (const t of todos) {
      if (!seen.has(t.id)) topo.push(t.id)
    }
  }

  // Forward Pass (gün cinsinden, proje sıfır noktasına göre)
  const es = new Map<string, number>()
  const ef = new Map<string, number>()

  for (const id of topo) {
    const r = rangeMap.get(id)!
    const baseOffset = Math.round((r.startMs - minStart) / MS_PER_DAY)
    const dur = r.durationDays
    let earlyStart = baseOffset

    for (const dep of adjIn.get(id) ?? []) {
      const predEs = es.get(dep.predecessorTaskId) ?? 0
      const predEf = ef.get(dep.predecessorTaskId) ?? dur
      const lagDays = Math.round((dep.lagMinutes ?? 0) / (60 * 24))
      const dtype = dep.dependencyType as TaskDependencyType

      if (dtype === "finish_to_start") {
        earlyStart = Math.max(earlyStart, predEf + lagDays)
      } else if (dtype === "start_to_start") {
        earlyStart = Math.max(earlyStart, predEs + lagDays)
      } else if (dtype === "finish_to_finish") {
        earlyStart = Math.max(earlyStart, predEf + lagDays - dur)
      } else if (dtype === "start_to_finish") {
        earlyStart = Math.max(earlyStart, predEs + lagDays - dur)
      }
    }

    es.set(id, earlyStart)
    ef.set(id, earlyStart + dur)
  }

  // Bağlı bileşenlerin maksimum proje bitişi (yalnızca bağımlılıklı bileşenlerde anlamlı kritik yol)
  const connectedIds = new Set<string>()
  for (const d of validDeps) {
    connectedIds.add(d.predecessorTaskId)
    connectedIds.add(d.successorTaskId)
  }

  let projectFinish = 0
  for (const id of connectedIds) {
    projectFinish = Math.max(projectFinish, ef.get(id) ?? 0)
  }

  // Backward Pass
  const ls = new Map<string, number>()
  const lf = new Map<string, number>()
  const revTopo = [...topo].reverse()

  for (const id of revTopo) {
    const dur = rangeMap.get(id)!.durationDays
    let lateFinish = connectedIds.has(id) ? projectFinish : (ef.get(id) ?? dur)

    for (const dep of adjOut.get(id) ?? []) {
      const succLs = ls.get(dep.successorTaskId) ?? projectFinish
      const succLf = lf.get(dep.successorTaskId) ?? projectFinish
      const lagDays = Math.round((dep.lagMinutes ?? 0) / (60 * 24))
      const dtype = dep.dependencyType as TaskDependencyType

      if (dtype === "finish_to_start") {
        lateFinish = Math.min(lateFinish, succLs - lagDays)
      } else if (dtype === "start_to_start") {
        lateFinish = Math.min(lateFinish, succLs - lagDays + dur)
      } else if (dtype === "finish_to_finish") {
        lateFinish = Math.min(lateFinish, succLf - lagDays)
      } else if (dtype === "start_to_finish") {
        lateFinish = Math.min(lateFinish, succLf - lagDays + dur)
      }
    }

    lf.set(id, lateFinish)
    ls.set(id, lateFinish - dur)
  }

  const criticalTaskIds = new Set<string>()
  const slackByTaskId = new Map<string, number>()

  for (const t of todos) {
    const slack = connectedIds.has(t.id)
      ? Math.max(0, Math.round((ls.get(t.id) ?? 0) - (es.get(t.id) ?? 0)))
      : 99
    slackByTaskId.set(t.id, slack)
    if (connectedIds.has(t.id) && slack <= 0) {
      criticalTaskIds.add(t.id)
    }
  }

  const criticalEdgeIds = new Set<string>()
  const edges: GanttDependencyEdge[] = validDeps.map((d) => {
    const isCrit =
      criticalTaskIds.has(d.predecessorTaskId) && criticalTaskIds.has(d.successorTaskId)
    if (isCrit) criticalEdgeIds.add(d.id)
    return {
      id: d.id,
      predecessorId: d.predecessorTaskId,
      successorId: d.successorTaskId,
      dependencyType: (d.dependencyType as TaskDependencyType) || "finish_to_start",
      lagMinutes: Number(d.lagMinutes ?? 0),
      isCritical: isCrit,
    }
  })

  const bars: GanttBarModel[] = todos.map((todo) => {
    const r = rangeMap.get(todo.id)!
    return {
      todo,
      startMs: r.startMs,
      endMs: r.endMs,
      durationDays: r.durationDays,
      progressPct: computeTaskProgressPct(todo),
      isCritical: criticalTaskIds.has(todo.id),
      slackDays: slackByTaskId.get(todo.id) ?? 0,
      earlyStartDay: es.get(todo.id) ?? 0,
      earlyFinishDay: ef.get(todo.id) ?? r.durationDays,
    }
  })

  return {
    criticalTaskIds,
    criticalEdgeIds,
    slackByTaskId,
    bars,
    edges,
    rangeStartMs,
    rangeEndMs,
  }
}

/**
 * Bir görevin yeni start/due tarihlerini mevcut öncül ve ardıl bağımlılık kısıtlarına göre doğrular.
 */
export function validateGanttDateChange(params: {
  todoId: string
  newStartMs: number
  newEndMs: number
  todosById: Map<string, Pick<ExtendedTodoDTO, "id" | "title" | "startDate" | "dueDate" | "createdAt">>
  dependencies: Array<Pick<TaskDependencyDTO, "id" | "predecessorTaskId" | "successorTaskId" | "dependencyType" | "lagMinutes">>
}): GanttConstraintViolation[] {
  const violations: GanttConstraintViolation[] = []
  const { todoId, newStartMs, newEndMs, todosById, dependencies } = params

  for (const dep of dependencies) {
    const lagMs = Number(dep.lagMinutes ?? 0) * 60_000
    const dtype = dep.dependencyType as TaskDependencyType

    // Bu görev ardıl ise: öncüle göre kısıt kontrolü (FS/SS ihlali "block", FF/SF "warning")
    if (dep.successorTaskId === todoId) {
      const pred = todosById.get(dep.predecessorTaskId)
      if (!pred) continue
      const pr = resolveTaskDateRange(pred)

      if (dtype === "finish_to_start" && newStartMs < pr.endMs + lagMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: pred.id,
          relatedTaskTitle: pred.title,
          direction: "predecessor",
          severity: "block",
          message: `Bitişte Başla (FS) kısıtı: "${pred.title}" (${formatIsoDateDay(pr.endMs)}) bitmeden başlayamaz.`,
        })
      } else if (dtype === "start_to_start" && newStartMs < pr.startMs + lagMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: pred.id,
          relatedTaskTitle: pred.title,
          direction: "predecessor",
          severity: "block",
          message: `Başlangıçta Başla (SS) kısıtı: "${pred.title}" (${formatIsoDateDay(pr.startMs)}) başlamadan başlayamaz.`,
        })
      } else if (dtype === "finish_to_finish" && newEndMs < pr.endMs + lagMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: pred.id,
          relatedTaskTitle: pred.title,
          direction: "predecessor",
          severity: "warning",
          message: `Bitişte Bitir (FF) uyarısı: "${pred.title}" (${formatIsoDateDay(pr.endMs)}) bitişinden önce tamamlanıyor.`,
        })
      } else if (dtype === "start_to_finish" && newEndMs < pr.startMs + lagMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: pred.id,
          relatedTaskTitle: pred.title,
          direction: "predecessor",
          severity: "warning",
          message: `Başlangıçta Bitir (SF) uyarısı: "${pred.title}" başlangıcından önce bitiyor.`,
        })
      }
    }

    // Bu görev öncül ise: ardıla taşma uyarısı
    if (dep.predecessorTaskId === todoId) {
      const succ = todosById.get(dep.successorTaskId)
      if (!succ) continue
      const sr = resolveTaskDateRange(succ)

      if (dtype === "finish_to_start" && newEndMs + lagMs > sr.startMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: succ.id,
          relatedTaskTitle: succ.title,
          direction: "successor",
          severity: "warning",
          message: `Ardıl görev "${succ.title}" (${formatIsoDateDay(sr.startMs)}) ile FS tarih çakışması oluşuyor.`,
        })
      } else if (dtype === "start_to_start" && newStartMs + lagMs > sr.startMs) {
        violations.push({
          dependencyId: dep.id,
          dependencyType: dtype,
          relatedTaskId: succ.id,
          relatedTaskTitle: succ.title,
          direction: "successor",
          severity: "warning",
          message: `Ardıl görev "${succ.title}" ile SS başlangıç çakışması oluşuyor.`,
        })
      }
    }
  }

  return violations
}
