"use client"

import { useState } from "react"
import { motion } from "framer-motion"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { useToast } from "@/components/ui/use-toast"
import { format, isPast, startOfDay } from "date-fns"
import { tr } from "date-fns/locale"
import { Calendar, Paperclip } from "lucide-react"
import { TaskDetailDialog } from "./task-detail-dialog"

export type Task = {
  id: string
  title: string
  description: string
  status: string
  priority: string
  dueDate: string | null
  attachments: string | null
  assignee: { id: string, fullName: string, avatarUrl: string | null }
  assigner: { id: string, fullName: string, avatarUrl: string | null }
  createdAt: string
}

interface TaskBoardProps {
  tasks: Task[]
  onTaskUpdated: () => void
  isManager: boolean
}

const COLUMNS = [
  { id: "TODO", title: "Bekleyen İşler" },
  { id: "IN_PROGRESS", title: "Devam Ediyor" },
  { id: "REVIEW", title: "İncelemede" },
  { id: "DONE", title: "Tamamlandı" },
]

const PRIORITY_MAP: Record<string, { label: string, color: string, weight: number }> = {
  LOW: { label: "Düşük", color: "bg-[var(--muted-bg)] text-[var(--text-muted)] border border-[var(--line)]", weight: 1 },
  MEDIUM: { label: "Orta", color: "bg-[var(--brand)]/10 text-[var(--brand)] border border-[var(--brand-line)]", weight: 2 },
  HIGH: { label: "Yüksek", color: "bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-line)]", weight: 3 },
  URGENT: { label: "Acil", color: "bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad-line)]", weight: 4 },
}

export function TaskBoard({ tasks, onTaskUpdated, isManager }: TaskBoardProps) {
  const { toast } = useToast()
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedTaskId(id)
    e.dataTransfer.effectAllowed = "move"
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
  }

  const handleDrop = async (e: React.DragEvent, newStatus: string) => {
    e.preventDefault()
    if (!draggedTaskId) return

    const task = tasks.find(t => t.id === draggedTaskId)
    if (task && task.status !== newStatus) {
      await updateTaskStatus(draggedTaskId, newStatus)
    }
    setDraggedTaskId(null)
  }

  const updateTaskStatus = async (taskId: string, status: string) => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status })
      })
      if (!res.ok) throw new Error("Guncelleme hatasi")
      
      onTaskUpdated()
    } catch (error) {
      toast({ title: "Hata", description: "Görev durumu güncellenemedi.", variant: "destructive" })
    }
  }

  const sortTasks = (tasksList: Task[]) => {
    return tasksList.sort((a, b) => {
      // 1. Overdue kontrolü (Tamamlananlar haric)
      const isOverdueA = a.dueDate && a.status !== "DONE" && isPast(startOfDay(new Date(a.dueDate)))
      const isOverdueB = b.dueDate && b.status !== "DONE" && isPast(startOfDay(new Date(b.dueDate)))
      
      if (isOverdueA && !isOverdueB) return -1
      if (!isOverdueA && isOverdueB) return 1

      // 2. Aciliyet (Priority) kontrolü
      const pA = PRIORITY_MAP[a.priority]?.weight || 0
      const pB = PRIORITY_MAP[b.priority]?.weight || 0
      if (pA !== pB) return pB - pA

      // 3. Yenilik durumu
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    })
  }

  return (
    <div className="flex gap-4 overflow-x-auto pb-4 h-full min-h-[500px]">
      {COLUMNS.map(column => {
        const columnTasks = sortTasks(tasks.filter(t => t.status === column.id))

        return (
          <div 
            key={column.id} 
            className="flex-1 min-w-[300px] max-w-[400px] bg-white/60 border border-[var(--line-soft)] rounded-[20px] p-4 flex flex-col shadow-xl"
            onDragOver={handleDragOver}
            onDrop={(e) => handleDrop(e, column.id)}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-medium text-sm text-[var(--text)]">{column.title}</h3>
              <span className="bg-[var(--muted-bg)] text-[var(--text-2)] border border-[var(--line)] rounded-full px-2.5 py-0.5 text-xs font-mono font-medium">
                {columnTasks.length}
              </span>
            </div>
            
            <div className="flex-1 flex flex-col gap-3 overflow-y-auto pr-1">
              {columnTasks.map(task => {
                const isOverdue = task.dueDate && task.status !== "DONE" && isPast(startOfDay(new Date(task.dueDate)))
                const attachmentCount = JSON.parse(task.attachments || "[]").length

                return (
                  <motion.div
                    layout
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task.id)}
                    onClick={() => setSelectedTask(task)}
                    whileHover={{ y: -3 }}
                    className={`bg-[var(--bg)] p-4 rounded-[16px] shadow-sm cursor-grab active:cursor-grabbing hover:border-[var(--brand-line)] transition-colors group text-[var(--text)] ${ isOverdue ? "border border-[var(--bad-line)] shadow-[0_0_15px_rgba(244,63,94,0.15)]" : "border border-[var(--line)]" }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex gap-2 items-center flex-wrap">
                        <span className={`text-[10px] rounded-full px-2 py-0.5 font-medium ${PRIORITY_MAP[task.priority]?.color || "bg-[var(--muted-bg)] text-[var(--text-muted)]"}`}>
                          {PRIORITY_MAP[task.priority]?.label || task.priority}
                        </span>
                        {isOverdue && (
                          <span className="text-[10px] rounded-full px-2 py-0.5 font-medium bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad-line)]">
                            GECİKMİŞ
                          </span>
                        )}
                      </div>
                    </div>
                    
                    <h4 className="font-medium text-sm text-[var(--text)] mb-1 line-clamp-2">{task.title}</h4>
                    {task.description && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 mb-3">{task.description}</p>
                    )}
                    
                    <div className="mt-3 pt-3 border-t border-[var(--line)] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Avatar className="h-6 w-6 border border-[var(--line)]">
                          <AvatarImage src={task.assignee.avatarUrl || undefined} />
                          <AvatarFallback className="text-[10px] bg-[var(--brand)]/10 text-[var(--brand)]">
                            {task.assignee.fullName.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-xs text-[var(--text-2)] line-clamp-1 max-w-[110px]">
                          {task.assignee.fullName}
                        </span>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {attachmentCount > 0 && (
                          <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                            <Paperclip size={12} />
                            {attachmentCount}
                          </div>
                        )}
                        {task.dueDate && (
                          <div className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-mono ${isOverdue ? "text-[var(--bad)] bg-[var(--bad-soft)] border border-[var(--bad-line)]" : "text-[var(--text-muted)] bg-[var(--muted-bg)] border border-[var(--line)]"}`}>
                            <Calendar size={11} />
                            {format(new Date(task.dueDate), "d MMM", { locale: tr })}
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )
              })}
              
              {columnTasks.length === 0 && (
                <div className="flex-1 border-2 border-dashed border-[var(--line)] rounded-xl flex items-center justify-center p-6 text-center text-xs text-zinc-600">
                  Buraya sürükleyin
                </div>
              )}
            </div>
          </div>
        )
      })}

      {selectedTask && (
        <TaskDetailDialog 
          task={selectedTask}
          open={!!selectedTask}
          onOpenChange={(val) => !val && setSelectedTask(null)}
          onSuccess={() => {
            setSelectedTask(null)
            onTaskUpdated()
          }}
          isManager={isManager}
        />
      )}
    </div>
  )
}
