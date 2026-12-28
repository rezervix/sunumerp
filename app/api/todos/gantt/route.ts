import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requireTodosContext } from "@/lib/notes-tasks/authHelper"
import { NotesTasksDomainError, handleNotesTasksError } from "@/lib/notes-tasks/errors"
import {
  computeGanttModel,
  startOfDayUtc,
  validateGanttDateChange,
} from "@/lib/notes-tasks/ganttHelper"
import { listTodos, updateTodo } from "@/lib/notes-tasks/taskService"
import type { LinkableRecordType, TaskDependencyType, TaskPriority } from "@/lib/notes-tasks/types"

export async function GET(req: Request) {
  const auth = await requireTodosContext("read")
  if (auth instanceof NextResponse) return auth

  try {
    const { searchParams } = new URL(req.url)
    const { data: todos } = await listTodos(auth.ctx, {
      query: searchParams.get("query") || undefined,
      status: searchParams.get("status") || undefined,
      priority: (searchParams.get("priority") as TaskPriority) || undefined,
      assigneeId: searchParams.get("assigneeId") || undefined,
      recordType: (searchParams.get("recordType") as LinkableRecordType) || undefined,
      tagId: searchParams.get("tagId") || undefined,
      isOverdue: searchParams.get("isOverdue") === "true" ? true : undefined,
      take: 300,
    })

    const todoIdSet = new Set(todos.map((t) => t.id))
    const allDeps = await prisma.taskDependency.findMany()
    const scopedDeps = allDeps
      .filter((d: any) => todoIdSet.has(d.predecessorTaskId) && todoIdSet.has(d.successorTaskId))
      .map((d: any) => ({
        id: d.id,
        predecessorTaskId: d.predecessorTaskId,
        successorTaskId: d.successorTaskId,
        dependencyType: (d.dependencyType as TaskDependencyType) || "finish_to_start",
        lagMinutes: Number(d.lagMinutes ?? 0),
      }))

    const cpm = computeGanttModel(todos, scopedDeps)

    return NextResponse.json({
      todos,
      dependencies: scopedDeps,
      criticalTaskIds: Array.from(cpm.criticalTaskIds),
      criticalEdgeIds: Array.from(cpm.criticalEdgeIds),
      rangeStartMs: cpm.rangeStartMs,
      rangeEndMs: cpm.rangeEndMs,
    })
  } catch (error) {
    return handleNotesTasksError(error, "Gantt zaman çizelgesi verisi alınamadı.")
  }
}

export async function PATCH(req: Request) {
  const auth = await requireTodosContext("update")
  if (auth instanceof NextResponse) return auth

  try {
    const body = await req.json()
    const todoId = String(body.todoId || "")
    const startDate = String(body.startDate || "")
    const dueDate = String(body.dueDate || "")
    const forceOverride = Boolean(body.forceOverride)

    if (!todoId || !startDate || !dueDate) {
      throw new NotesTasksDomainError("todoId, startDate ve dueDate zorunludur.", 400)
    }

    const newStartMs = startOfDayUtc(startDate)
    const newEndMs = startOfDayUtc(dueDate)
    if (Number.isNaN(newStartMs) || Number.isNaN(newEndMs) || newEndMs < newStartMs) {
      throw new NotesTasksDomainError("Bitiş tarihi başlangıç tarihinden önce olamaz.", 400)
    }

    const [allTodosRes, allDeps] = await Promise.all([
      listTodos(auth.ctx, { take: 500 }),
      prisma.taskDependency.findMany(),
    ])
    const todosById = new Map(allTodosRes.data.map((t) => [t.id, t]))
    const normalizedDeps = allDeps.map((d: any) => ({
      id: d.id,
      predecessorTaskId: d.predecessorTaskId,
      successorTaskId: d.successorTaskId,
      dependencyType: (d.dependencyType as TaskDependencyType) || "finish_to_start",
      lagMinutes: Number(d.lagMinutes ?? 0),
    }))

    const violations = validateGanttDateChange({
      todoId,
      newStartMs,
      newEndMs,
      todosById,
      dependencies: normalizedDeps,
    })

    const blockingViolations = violations.filter((v) => v.severity === "block")
    if (blockingViolations.length > 0 && !forceOverride) {
      throw new NotesTasksDomainError(
        blockingViolations[0].message,
        409,
        "DEPENDENCY_DATE_VIOLATION",
        { violations }
      )
    }

    const updated = await updateTodo(auth.ctx, todoId, {
      startDate: new Date(newStartMs).toISOString(),
      dueDate: new Date(newEndMs + 17 * 3_600_000).toISOString(),
    })

    return NextResponse.json({
      todo: updated,
      warnings: violations.filter((v) => v.severity === "warning"),
    })
  } catch (error) {
    return handleNotesTasksError(error, "Gantt tarih güncellemesi yapılamadı.")
  }
}
