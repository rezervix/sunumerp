"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Columns,
  Copy,
  Crop,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Info,
  Link2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  Reply,
  Rows,
  Search,
  Send,
  Sliders,
  Tag,
  Trash2,
  Unlink,
  Unlock,
  X,
} from "lucide-react"
import { toast } from "sonner"
import {
  MINDMAP_ICONS,
  PRIORITY_LABELS_TR,
  SHAPE_CATALOG,
  STATUS_LABELS_TR,
  WHITEBOARD_COLOR_SWATCHES,
} from "@/lib/whiteboard/constants"
import type {
  Board,
  BoardComment,
  BoardConnection,
  BoardErpLink,
  BoardFrame,
  BoardHistory,
  BoardLayer,
  BoardObject,
  BoardTag,
  ConnectorAnchorSide,
  ConnectorArrowType,
  ConnectorLineType,
  ErpEntityMeta,
  ErpEntityType,
  MindMapDirection,
  ShapeKind,
} from "@/lib/whiteboard/types"

export interface WhiteboardMetaLookups {
  currentUser: { id: string; username: string; fullName: string; department: string | null; isSuperAdmin: boolean }
  users: Array<{ id: string; username: string; fullName: string; department: string | null; position: string | null; avatarUrl: string | null }>
  departments: string[]
  roles: Array<{ id: string; name: string }>
  branches: Array<{ id: string; name: string; code: string }>
  projects: Array<{ id: string; name: string; status: string; progress: number }>
  customers: Array<{ id: string; name: string; company: string; status: string }>
  accessibleErpTypes: Array<ErpEntityMeta & { canCreate: boolean }>
}

interface InspectorPanelProps {
  board: Board
  activeTab: "properties" | "erp" | "comments" | "info"
  onTabChange: (tab: "properties" | "erp" | "comments" | "info") => void
  selectedObject: BoardObject | null
  selectedCount: number
  selectedFrame: BoardFrame | null
  selectedConnection: BoardConnection | null
  allObjects: BoardObject[]
  layers: BoardLayer[]
  tags: BoardTag[]
  comments: BoardComment[]
  erpLinks: BoardErpLink[]
  history: BoardHistory[]
  meta: WhiteboardMetaLookups | null
  readOnly: boolean
  canComment: boolean
  onClose: () => void
  onUpdateObject: (id: string, patch: Partial<BoardObject>, label?: string) => void
  onDeleteSelectedObject: () => void
  onBringFront: () => void
  onSendBack: () => void
  onUpdateFrame: (id: string, patch: Partial<BoardFrame>, label?: string) => void
  onDeleteFrame: (id: string) => void
  onUpdateConnection: (id: string, patch: Partial<BoardConnection>, label?: string) => void
  onDeleteConnection: (id: string) => void
  onCreateTag: (name: string, color: string) => void
  onAddMindMapChild: (parentId: string, side?: "left" | "right") => void
  onLayoutMindMap: (nodeId: string, direction: MindMapDirection) => void
  onReparentMindMap: (nodeId: string, newParentId: string) => void
  onReorderMindMap: (nodeId: string, delta: -1 | 1) => void
  onRefreshBoard: () => Promise<void>
  onCommentsUpdated: (comments: BoardComment[]) => void
  onOpenCopyToBoard: () => void
}

export function InspectorPanel(props: InspectorPanelProps) {
  const {
    board,
    activeTab,
    onTabChange,
    selectedObject,
    selectedFrame,
    selectedConnection,
    meta,
    readOnly,
    canComment,
  } = props

  // Tag creator
  const [newTagName, setNewTagName] = useState("")

  // ERP Link Search & Create states
  const [erpMode, setErpMode] = useState<"existing" | "create" | "import">("existing")
  const [erpFilterType, setErpFilterType] = useState<ErpEntityType | "all">("all")
  const [erpQuery, setErpQuery] = useState("")
  const [erpResults, setErpResults] = useState<any[]>([])
  const [erpLoading, setErpLoading] = useState(false)
  const [erpSyncing, setErpSyncing] = useState(false)

  // Create ERP form
  const [createType, setCreateType] = useState<
    "todo" | "task" | "calendar_event" | "note" | "quote" | "calculation" | "income_expense"
  >("todo")
  const [createTitle, setCreateTitle] = useState("")
  const [createDesc, setCreateDesc] = useState("")
  const [createAssigneeId, setCreateAssigneeId] = useState("")
  const [createDept, setCreateDept] = useState("")
  const [createPriority, setCreatePriority] = useState<"low" | "medium" | "high" | "urgent">("medium")
  const [createStartDate, setCreateStartDate] = useState("")
  const [createDueDate, setCreateDueDate] = useState("")
  const [createLocation, setCreateLocation] = useState("Online / Toplantı Odası")
  const [createReminder, setCreateReminder] = useState(15)
  const [createProjectId, setCreateProjectId] = useState(board.projectId || "")
  const [createCustomerId, setCreateCustomerId] = useState(board.customerId || "")
  const [createAmount, setCreateAmount] = useState("25000")
  const [createFinanceType, setCreateFinanceType] = useState<"INCOME" | "EXPENSE">("INCOME")
  const [createProfitRate, setCreateProfitRate] = useState("35")
  const [createApproveConfirm, setCreateApproveConfirm] = useState(false)
  const [importProjectId, setImportProjectId] = useState(board.projectId || "")

  // Comments states
  const [commentScope, setCommentScope] = useState<"selected" | "all">("all")
  const [commentFilter, setCommentFilter] = useState<"all" | "open" | "resolved">("all")
  const [commentText, setCommentText] = useState("")
  const [replyToId, setReplyToId] = useState<string | null>(null)
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null)
  const [editingCommentText, setEditingCommentText] = useState("")

  // Prefill Create ERP form when selected object changes
  useEffect(() => {
    if (selectedObject) {
      setCreateTitle(selectedObject.content.title || selectedObject.content.text || "")
      setCreateDesc(selectedObject.content.description || selectedObject.content.text || "")
      setCreateAssigneeId(selectedObject.content.assigneeId || "")
      setCreatePriority(selectedObject.content.priority || "medium")
      setCreateDueDate(selectedObject.content.dueDate ? String(selectedObject.content.dueDate).slice(0, 10) : "")
    }
  }, [selectedObject?.id])

  // Search ERP records when ERP tab opens or filter changes
  const runErpSearch = async () => {
    setErpLoading(true)
    try {
      const qs = new URLSearchParams({
        mode: "search",
        entityType: erpFilterType,
        q: erpQuery,
        limit: "30",
      })
      const res = await fetch(`/api/whiteboards/${board.id}/erp?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setErpResults(json.data || [])
      }
    } finally {
      setErpLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === "erp" && erpMode === "existing") {
      const t = setTimeout(runErpSearch, 180)
      return () => clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, erpMode, erpFilterType, erpQuery])

  const selectedLink = selectedObject
    ? props.erpLinks.find((l) => l.objectId === selectedObject.id) ?? null
    : null

  const handleLinkExisting = async (item: any) => {
    if (!selectedObject) {
      toast.error("Önce çalışma alanından bir nesne seçin.")
      return
    }
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/erp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "link_existing",
          objectId: selectedObject.id,
          entityType: item.entityType,
          recordId: item.recordId,
          recordTitle: item.title,
          moduleUrl: item.url,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        toast.error(err.error || "ERP kaydı bağlanamadı.")
        return
      }
      toast.success(`${item.entityLabel} nesneye bağlandı`)
      await props.onRefreshBoard()
    } catch {
      toast.error("ERP bağlantısı kurulurken hata oluştu.")
    }
  }

  const handleCreateErp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedObject) {
      toast.error("Önce bir pano nesnesi seçin.")
      return
    }
    if (!createTitle.trim()) {
      toast.error("Başlık zorunludur.")
      return
    }
    setErpSyncing(true)
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/erp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_record",
          objectId: selectedObject.id,
          input: {
            entityType: createType,
            title: createTitle.trim(),
            description: createDesc,
            assigneeId: createAssigneeId || null,
            department: createDept || null,
            priority: createPriority,
            startDate: createStartDate ? new Date(createStartDate).toISOString() : null,
            dueDate: createDueDate ? new Date(createDueDate).toISOString() : null,
            startTime: createStartDate ? new Date(createStartDate).toISOString() : null,
            endTime: createDueDate ? new Date(createDueDate).toISOString() : null,
            location: createLocation,
            reminderMinutes: createReminder,
            projectId: createProjectId || null,
            customerId: createCustomerId || null,
            amount: Number(createAmount || 0),
            productCost: Number(createAmount || 0),
            profitRate: Number(createProfitRate || 35),
            financeType: createFinanceType,
            approveConfirmed: createApproveConfirm,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "ERP kaydı oluşturulamadı.")
        return
      }
      toast.success("ERP kaydı oluşturuldu ve nesneyle çift yönlü bağlandı")
      await props.onRefreshBoard()
    } finally {
      setErpSyncing(false)
    }
  }

  const handleUnlinkErp = async () => {
    if (!selectedObject) return
    const res = await fetch(
      `/api/whiteboards/${board.id}/erp?objectId=${encodeURIComponent(selectedObject.id)}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      toast.success("ERP bağlantısı kaldırıldı")
      await props.onRefreshBoard()
    }
  }

  const handleManualSync = async (direction: "board_to_erp" | "erp_to_board") => {
    setErpSyncing(true)
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/erp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_now",
          objectId: selectedObject?.id,
          direction,
        }),
      })
      if (res.ok) {
        toast.success(
          direction === "board_to_erp"
            ? "Pano değişiklikleri ERP kaydına aktarıldı"
            : "ERP kayıt durumu panoya senkronize edildi"
        )
        await props.onRefreshBoard()
      }
    } finally {
      setErpSyncing(false)
    }
  }

  const handleImportProjectTasks = async () => {
    if (!importProjectId) {
      toast.error("Lütfen bir proje seçin.")
      return
    }
    setErpSyncing(true)
    try {
      const res = await fetch(`/api/whiteboards/${board.id}/erp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import_project_tasks",
          projectId: importProjectId,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || "Proje görevleri aktarılamadı.")
        return
      }
      if (json.importedCount === 0) {
        toast.info("Bu proje ile eşleşen aktif görev bulunamadı.")
      } else {
        toast.success(`${json.importedCount} proje görevi ERP kartı olarak panoya eklendi`)
        await props.onRefreshBoard()
      }
    } finally {
      setErpSyncing(false)
    }
  }

  // Comment handlers
  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!commentText.trim() || !canComment) return
    const res = await fetch(`/api/whiteboards/${board.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        content: commentText.trim(),
        objectId: selectedObject?.id ?? null,
        frameId: selectedFrame?.id ?? null,
        parentCommentId: replyToId,
      }),
    })
    if (res.ok) {
      const json = await res.json()
      props.onCommentsUpdated([...props.comments, json.data])
      setCommentText("")
      setReplyToId(null)
      toast.success("Yorum eklendi")
    } else {
      toast.error("Yorum eklenemedi")
    }
  }

  const handleToggleResolve = async (c: BoardComment) => {
    const res = await fetch(`/api/whiteboards/${board.id}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId: c.id, resolved: !c.resolved }),
    })
    if (res.ok) {
      const json = await res.json()
      props.onCommentsUpdated(props.comments.map((x) => (x.id === c.id ? json.data : x)))
    }
  }

  const handleSaveEditComment = async (commentId: string) => {
    if (!editingCommentText.trim()) return
    const res = await fetch(`/api/whiteboards/${board.id}/comments`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ commentId, content: editingCommentText.trim() }),
    })
    if (res.ok) {
      const json = await res.json()
      props.onCommentsUpdated(props.comments.map((x) => (x.id === commentId ? json.data : x)))
      setEditingCommentId(null)
      toast.success("Yorum güncellendi")
    }
  }

  const handleDeleteComment = async (commentId: string) => {
    const res = await fetch(
      `/api/whiteboards/${board.id}/comments?commentId=${encodeURIComponent(commentId)}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      props.onCommentsUpdated(
        props.comments.filter((x) => x.id !== commentId && x.parentCommentId !== commentId)
      )
      toast.success("Yorum silindi")
    }
  }

  // Table mutators
  const mutateTable = (op: "add_row" | "del_row" | "add_col" | "del_col" | "merge_header" | "unmerge") => {
    if (!selectedObject || selectedObject.type !== "table") return
    const td = selectedObject.content.tableData
    if (!td) return
    let cells = td.cells.map((r) => r.map((c) => ({ ...c })))
    if (op === "add_row") {
      cells.push(Array.from({ length: td.cols }, () => ({ text: "", bgColor: "#FFFFFF", textColor: "#0B1B33" })))
    } else if (op === "del_row" && cells.length > 1) {
      cells.pop()
    } else if (op === "add_col") {
      cells = cells.map((row, ri) => [
        ...row,
        { text: ri === 0 ? `Sütun ${td.cols + 1}` : "", bold: ri === 0, bgColor: ri === 0 ? "#EEF5FF" : "#FFFFFF" },
      ])
    } else if (op === "del_col" && td.cols > 1) {
      cells = cells.map((row) => row.slice(0, -1))
    } else if (op === "merge_header" && cells[0] && cells[0].length >= 2) {
      cells[0][0] = { ...cells[0][0], colSpan: 2 }
      cells[0][1] = { ...cells[0][1], hiddenByMerge: true }
    } else if (op === "unmerge") {
      cells = cells.map((r) => r.map((c) => ({ ...c, rowSpan: 1, colSpan: 1, hiddenByMerge: false })))
    }
    props.onUpdateObject(
      selectedObject.id,
      {
        content: {
          ...selectedObject.content,
          tableData: {
            ...td,
            rows: cells.length,
            cols: cells[0]?.length || 1,
            cells,
          },
        },
      },
      "Tablo yapısı güncellendi"
    )
  }

  const visibleComments = props.comments.filter((c) => {
    if (c.parentCommentId) return false
    if (commentScope === "selected" && selectedObject && c.objectId !== selectedObject.id) return false
    if (commentFilter === "open" && c.resolved) return false
    if (commentFilter === "resolved" && !c.resolved) return false
    return true
  })

  return (
    <aside
      className="w-80 shrink-0 bg-white/95 backdrop-blur-xl border-l border-[var(--line)] flex flex-col h-full z-20 select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Inspector Tab Header */}
      <div className="px-2.5 py-2 border-b border-[var(--line)] flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5 bg-[var(--muted-bg)] p-0.5 rounded-xl flex-1">
          {(
            [
              { id: "properties", label: "Özellikler", icon: Sliders },
              { id: "erp", label: "ERP", icon: Link2 },
              { id: "comments", label: `Yorum (${props.comments.filter((c) => !c.resolved).length})`, icon: MessageSquare },
              { id: "info", label: "Bilgi", icon: Info },
            ] as const
          ).map((t) => {
            const Icon = t.icon
            const active = activeTab === t.id
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTabChange(t.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? "bg-white text-[var(--brand)] shadow-xs font-semibold" : "text-[var(--text-2)] hover:text-[var(--text)]"
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={props.onClose}
          className="p-1.5 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-muted)] cursor-pointer shrink-0"
          title="Paneli Gizle"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        {/* ═════════════════════════════════════════════════════════════════
            TAB 1: ÖZELLİKLER & STİL
            ═════════════════════════════════════════════════════════════════ */}
        {activeTab === "properties" && (
          <>
            {selectedObject && (
              <>
                {/* Başlık & Açıklama */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="eyebrow-label">Nesne İçeriği</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={readOnly}
                        title={selectedObject.locked ? "Kilidi Aç" : "Kilitle"}
                        onClick={() =>
                          props.onUpdateObject(selectedObject.id, { locked: !selectedObject.locked }, "Kilit durumu değişti")
                        }
                        className="p-1 rounded hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
                      >
                        {selectedObject.locked ? <Lock className="w-3.5 h-3.5 text-[var(--warn)]" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        title={selectedObject.hidden ? "Göster" : "Gizle"}
                        onClick={() =>
                          props.onUpdateObject(selectedObject.id, { hidden: !selectedObject.hidden }, "Görünürlük değişti")
                        }
                        className="p-1 rounded hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
                      >
                        {selectedObject.hidden ? <EyeOff className="w-3.5 h-3.5 text-[var(--bad)]" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        title="Öne Getir"
                        onClick={props.onBringFront}
                        className="p-1 rounded hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        title="Arkaya Gönder"
                        onClick={props.onSendBack}
                        className="p-1 rounded hover:bg-[var(--muted-bg)] text-[var(--text-2)] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <input
                    disabled={readOnly || selectedObject.locked}
                    value={selectedObject.content.title ?? ""}
                    onChange={(e) =>
                      props.onUpdateObject(
                        selectedObject.id,
                        { content: { ...selectedObject.content, title: e.target.value, ...(selectedObject.type === "shape" || selectedObject.type === "mindmap_node" ? { text: e.target.value } : {}) } },
                        "Başlık güncellendi"
                      )
                    }
                    placeholder="Başlık..."
                    className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg outline-none focus:border-[var(--brand)] font-medium"
                  />

                  <textarea
                    disabled={readOnly || selectedObject.locked}
                    rows={3}
                    value={selectedObject.content.description ?? selectedObject.content.text ?? ""}
                    onChange={(e) =>
                      props.onUpdateObject(
                        selectedObject.id,
                        { content: { ...selectedObject.content, description: e.target.value, text: e.target.value } },
                        "Açıklama güncellendi"
                      )
                    }
                    placeholder="Açıklama / metin..."
                    className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg outline-none focus:border-[var(--brand)] resize-y"
                  />

                  {/* Sorumlu, Kategori, Öncelik, Tarih */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Sorumlu Kişi</label>
                      <select
                        disabled={readOnly}
                        value={selectedObject.content.assigneeId || ""}
                        onChange={(e) => {
                          const u = meta?.users.find((x) => x.id === e.target.value)
                          props.onUpdateObject(
                            selectedObject.id,
                            {
                              content: {
                                ...selectedObject.content,
                                assigneeId: u ? u.id : null,
                                assigneeName: u ? u.fullName : null,
                              },
                            },
                            "Sorumlu atandı"
                          )
                        }}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="">Seçilmedi</option>
                        {(meta?.users || []).map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Öncelik</label>
                      <select
                        disabled={readOnly}
                        value={selectedObject.content.priority || "medium"}
                        onChange={(e) =>
                          props.onUpdateObject(
                            selectedObject.id,
                            { content: { ...selectedObject.content, priority: e.target.value as any } },
                            "Öncelik güncellendi"
                          )
                        }
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="low">Düşük</option>
                        <option value="medium">Orta</option>
                        <option value="high">Yüksek</option>
                        <option value="urgent">Acil</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Kategori</label>
                      <input
                        disabled={readOnly}
                        value={selectedObject.content.category || ""}
                        onChange={(e) =>
                          props.onUpdateObject(
                            selectedObject.id,
                            { content: { ...selectedObject.content, category: e.target.value } },
                            "Kategori güncellendi"
                          )
                        }
                        placeholder="Örn: Strateji"
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Son Tarih</label>
                      <input
                        type="date"
                        disabled={readOnly}
                        value={selectedObject.content.dueDate ? String(selectedObject.content.dueDate).slice(0, 10) : ""}
                        onChange={(e) =>
                          props.onUpdateObject(
                            selectedObject.id,
                            { content: { ...selectedObject.content, dueDate: e.target.value || null } },
                            "Tarih güncellendi"
                          )
                        }
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                  </div>

                  {/* Durum (ERP bağlantılı nesnelerde çift yönlü senkronize olur!) */}
                  {(selectedObject.type === "erp_card" || selectedLink) && (
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">
                        Durum (ERP ile Çift Yönlü Senkron)
                      </label>
                      <select
                        disabled={readOnly}
                        value={selectedObject.content.status || "pending"}
                        onChange={(e) =>
                          props.onUpdateObject(
                            selectedObject.id,
                            { content: { ...selectedObject.content, status: e.target.value } },
                            "Durum güncellendi"
                          )
                        }
                        className="w-full px-2 py-1.5 bg-[var(--brand-soft)]/50 border border-[var(--brand-line)] rounded-lg text-[11px] font-medium text-[var(--navy)]"
                      >
                        <option value="pending">Bekliyor</option>
                        <option value="in_progress">Devam Ediyor</option>
                        <option value="completed">Tamamlandı</option>
                        <option value="cancelled">İptal</option>
                      </select>
                    </div>
                  )}

                  {/* Harici Bağlantı (URL) */}
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Nesne Bağlantısı (URL)</label>
                    <input
                      disabled={readOnly}
                      value={selectedObject.content.linkUrl || ""}
                      onChange={(e) =>
                        props.onUpdateObject(
                          selectedObject.id,
                          { content: { ...selectedObject.content, linkUrl: e.target.value } },
                          "Bağlantı güncellendi"
                        )
                      }
                      placeholder="https://..."
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    />
                  </div>
                </div>

                {/* ZİHİN HARİTASI ÖZEL KONTROLLERİ */}
                {selectedObject.type === "mindmap_node" && !readOnly && (
                  <div className="p-2.5 rounded-xl bg-[var(--brand-soft)]/50 border border-[var(--brand-line)] space-y-2.5">
                    <div className="flex items-center gap-1.5 font-semibold text-[var(--navy)]">
                      <GitBranch className="w-3.5 h-3.5 text-[var(--brand)]" />
                      Zihin Haritası Kontrolleri
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => props.onAddMindMapChild(selectedObject.id, "right")} className="px-2 py-1.5 rounded-lg bg-[var(--brand)] text-white text-[11px] font-medium cursor-pointer">+ Sağ Alt Dal</button>
                      <button type="button" onClick={() => props.onAddMindMapChild(selectedObject.id, "left")} className="px-2 py-1.5 rounded-lg bg-[var(--navy)] text-white text-[11px] font-medium cursor-pointer">+ Sol Alt Dal</button>
                      <button type="button" onClick={() => props.onLayoutMindMap(selectedObject.id, "horizontal")} className="px-2 py-1.5 rounded-lg bg-white border border-[var(--line)] text-[11px] hover:border-[var(--brand)] cursor-pointer">Yatay Otomatik</button>
                      <button type="button" onClick={() => props.onLayoutMindMap(selectedObject.id, "vertical")} className="px-2 py-1.5 rounded-lg bg-white border border-[var(--line)] text-[11px] hover:border-[var(--brand)] cursor-pointer">Dikey Otomatik</button>
                    </div>
                    {selectedObject.parentNodeId && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          <button type="button" onClick={() => props.onReorderMindMap(selectedObject.id, -1)} className="flex-1 py-1 rounded-lg bg-white border border-[var(--line)] text-[10.5px] cursor-pointer">↑ Sırayı Yukarı Al</button>
                          <button type="button" onClick={() => props.onReorderMindMap(selectedObject.id, 1)} className="flex-1 py-1 rounded-lg bg-white border border-[var(--line)] text-[10.5px] cursor-pointer">↓ Sırayı Aşağı Al</button>
                        </div>
                        <div>
                          <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Üst Düğümü Değiştir (Taşı)</label>
                          <select
                            value={selectedObject.parentNodeId}
                            onChange={(e) => props.onReparentMindMap(selectedObject.id, e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                          >
                            {props.allObjects
                              .filter((o) => o.type === "mindmap_node" && o.id !== selectedObject.id)
                              .map((n) => (
                                <option key={n.id} value={n.id}>
                                  {n.content.title || "Düğüm"}
                                </option>
                              ))}
                          </select>
                        </div>
                      </div>
                    )}
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-1">Düğüm İkonu</label>
                      <div className="flex flex-wrap gap-1">
                        {MINDMAP_ICONS.map((icon) => (
                          <button
                            key={icon}
                            type="button"
                            onClick={() =>
                              props.onUpdateObject(
                                selectedObject.id,
                                { style: { ...selectedObject.style, iconName: icon } },
                                "Düğüm ikonu değişti"
                              )
                            }
                            className={`px-1.5 py-0.5 rounded text-[10px] border cursor-pointer ${
                              selectedObject.style.iconName === icon
                                ? "bg-[var(--brand)] text-white border-[var(--brand)]"
                                : "bg-white border-[var(--line)] text-[var(--text-2)]"
                            }`}
                          >
                            {icon}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* ŞEKİL TÜRÜ SEÇİCİ */}
                {selectedObject.type === "shape" && !readOnly && (
                  <div>
                    <label className="eyebrow-label block mb-1.5">Şekil Türü</label>
                    <select
                      value={selectedObject.style.shapeKind || "rounded_rectangle"}
                      onChange={(e) =>
                        props.onUpdateObject(
                          selectedObject.id,
                          { style: { ...selectedObject.style, shapeKind: e.target.value as ShapeKind } },
                          "Şekil türü değiştirildi"
                        )
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
                    >
                      {SHAPE_CATALOG.map((sh) => (
                        <option key={sh.kind} value={sh.kind}>
                          {sh.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* TABLO KONTROLLERİ */}
                {selectedObject.type === "table" && !readOnly && (
                  <div className="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--line)] space-y-2">
                    <span className="eyebrow-label block">Tablo Düzenleme</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button type="button" onClick={() => mutateTable("add_row")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"><Rows className="w-3 h-3" /> + Satır</button>
                      <button type="button" onClick={() => mutateTable("del_row")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] cursor-pointer">- Satır Sil</button>
                      <button type="button" onClick={() => mutateTable("add_col")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"><Columns className="w-3 h-3" /> + Sütun</button>
                      <button type="button" onClick={() => mutateTable("del_col")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] cursor-pointer">- Sütun Sil</button>
                      <button type="button" onClick={() => mutateTable("merge_header")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] cursor-pointer">Hücre Birleştir</button>
                      <button type="button" onClick={() => mutateTable("unmerge")} className="px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px] cursor-pointer">Birleştirmeyi Çöz</button>
                    </div>
                  </div>
                )}

                {/* GÖRSEL KIRPMA (CROP) */}
                {selectedObject.type === "image" && !readOnly && (
                  <div className="p-2.5 rounded-xl bg-[var(--muted-bg)] border border-[var(--line)] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="eyebrow-label flex items-center gap-1"><Crop className="w-3 h-3" /> Görsel Kırpma (%)</span>
                      <button
                        type="button"
                        onClick={() =>
                          props.onUpdateObject(selectedObject.id, { content: { ...selectedObject.content, crop: null } }, "Kırpma sıfırlandı")
                        }
                        className="text-[10px] text-[var(--brand)] hover:underline cursor-pointer"
                      >
                        Sıfırla
                      </button>
                    </div>
                    {(["x", "y", "width", "height"] as const).map((axis) => {
                      const curr = selectedObject.content.crop || { x: 0, y: 0, width: 100, height: 100 }
                      return (
                        <div key={axis} className="flex items-center gap-2 text-[11px]">
                          <span className="w-12 uppercase text-[var(--text-muted)]">{axis}</span>
                          <input
                            type="range"
                            min={axis === "width" || axis === "height" ? 20 : 0}
                            max={axis === "width" || axis === "height" ? 100 : 60}
                            value={curr[axis]}
                            onChange={(e) =>
                              props.onUpdateObject(
                                selectedObject.id,
                                {
                                  content: {
                                    ...selectedObject.content,
                                    crop: { ...curr, [axis]: Number(e.target.value) },
                                  },
                                },
                                "Görsel kırpıldı"
                              )
                            }
                            className="flex-1 accent-[var(--brand)]"
                          />
                          <span className="w-8 text-right tabular-nums">{curr[axis]}%</span>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* RENK & STİL */}
                <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
                  <span className="eyebrow-label block">Renk & Stil</span>
                  <div className="flex flex-wrap gap-1.5">
                    {WHITEBOARD_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.name}
                        type="button"
                        disabled={readOnly}
                        title={sw.name}
                        onClick={() =>
                          props.onUpdateObject(
                            selectedObject.id,
                            {
                              style: {
                                ...selectedObject.style,
                                backgroundColor: sw.bg,
                                borderColor: sw.border,
                                textColor: sw.text,
                              },
                            },
                            "Renk değiştirildi"
                          )
                        }
                        style={{ backgroundColor: sw.bg, borderColor: sw.border }}
                        className="size-6 rounded-full border-2 hover:scale-110 transition-transform cursor-pointer"
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block">Dolgu</label>
                      <input
                        type="color"
                        disabled={readOnly}
                        value={selectedObject.style.backgroundColor || "#FFFFFF"}
                        onChange={(e) =>
                          props.onUpdateObject(selectedObject.id, { style: { ...selectedObject.style, backgroundColor: e.target.value } })
                        }
                        className="w-full h-7 rounded cursor-pointer border border-[var(--line)]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block">Kenarlık</label>
                      <input
                        type="color"
                        disabled={readOnly}
                        value={selectedObject.style.borderColor || "#1267E6"}
                        onChange={(e) =>
                          props.onUpdateObject(selectedObject.id, { style: { ...selectedObject.style, borderColor: e.target.value } })
                        }
                        className="w-full h-7 rounded cursor-pointer border border-[var(--line)]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block">Metin</label>
                      <input
                        type="color"
                        disabled={readOnly}
                        value={selectedObject.style.textColor || "#0B1B33"}
                        onChange={(e) =>
                          props.onUpdateObject(selectedObject.id, { style: { ...selectedObject.style, textColor: e.target.value } })
                        }
                        className="w-full h-7 rounded cursor-pointer border border-[var(--line)]"
                      />
                    </div>
                  </div>
                </div>

                {/* KONUM, BOYUT, DÖNDÜRME & KATMAN */}
                <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
                  <span className="eyebrow-label block">Konum, Boyut & Katman</span>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { k: "x", label: "X" },
                        { k: "y", label: "Y" },
                        { k: "width", label: "Genişlik" },
                        { k: "height", label: "Yükseklik" },
                        { k: "rotation", label: "Açı (°)" },
                      ] as const
                    ).map((f) => (
                      <div key={f.k}>
                        <label className="text-[10px] text-[var(--text-muted)] block">{f.label}</label>
                        <input
                          type="number"
                          disabled={readOnly || selectedObject.locked}
                          value={Math.round(selectedObject[f.k] || 0)}
                          onChange={(e) =>
                            props.onUpdateObject(selectedObject.id, { [f.k]: Number(e.target.value) } as any)
                          }
                          className="w-full px-2 py-1 bg-[var(--page)] border border-[var(--line)] rounded-lg text-[11px] tabular-nums"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block">Katman</label>
                      <select
                        disabled={readOnly}
                        value={selectedObject.layerId}
                        onChange={(e) =>
                          props.onUpdateObject(selectedObject.id, { layerId: e.target.value }, "Katman değiştirildi")
                        }
                        className="w-full px-2 py-1 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        {props.layers.map((l) => (
                          <option key={l.id} value={l.id}>
                            {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* ETİKETLER */}
                <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
                  <span className="eyebrow-label flex items-center gap-1"><Tag className="w-3 h-3" /> Etiketler</span>
                  <div className="flex flex-wrap gap-1">
                    {props.tags.map((t) => {
                      const active = (selectedObject.tagIds || []).includes(t.id)
                      return (
                        <button
                          key={t.id}
                          type="button"
                          disabled={readOnly}
                          onClick={() => {
                            const nextTags = active
                              ? (selectedObject.tagIds || []).filter((id) => id !== t.id)
                              : [...(selectedObject.tagIds || []), t.id]
                            props.onUpdateObject(selectedObject.id, { tagIds: nextTags }, "Etiket güncellendi")
                          }}
                          style={active ? { backgroundColor: t.color, borderColor: t.color, color: "#FFFFFF" } : { borderColor: t.color, color: t.color }}
                          className="px-2 py-0.5 rounded-full border text-[10.5px] font-medium cursor-pointer transition-opacity"
                        >
                          {t.name}
                        </button>
                      )
                    })}
                  </div>
                  {!readOnly && (
                    <div className="flex items-center gap-1.5">
                      <input
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        placeholder="Yeni etiket..."
                        className="flex-1 px-2 py-1 bg-[var(--page)] border border-[var(--line)] rounded-lg text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTagName.trim()) return
                          props.onCreateTag(newTagName.trim(), "#1267E6")
                          setNewTagName("")
                        }}
                        className="px-2 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-semibold cursor-pointer"
                      >
                        Ekle
                      </button>
                    </div>
                  )}
                </div>

                {!readOnly && (
                  <div className="pt-2 border-t border-[var(--line-soft)] flex items-center gap-2">
                    <button
                      type="button"
                      onClick={props.onOpenCopyToBoard}
                      className="flex-1 py-1.5 px-2.5 rounded-xl bg-[var(--muted-bg)] text-[var(--text-2)] hover:text-[var(--brand)] text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Panoya Kopyala
                    </button>
                    <button
                      type="button"
                      onClick={props.onDeleteSelectedObject}
                      className="py-1.5 px-3 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Sil
                    </button>
                  </div>
                )}
              </>
            )}

            {/* SELECTED FRAME PROPERTIES */}
            {!selectedObject && selectedFrame && (
              <div className="space-y-3">
                <span className="eyebrow-label block">Çerçeve / Bölüm Özellikleri</span>
                <input
                  disabled={readOnly}
                  value={selectedFrame.title}
                  onChange={(e) => props.onUpdateFrame(selectedFrame.id, { title: e.target.value }, "Çerçeve adı değişti")}
                  className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg font-semibold"
                />
                <textarea
                  disabled={readOnly}
                  rows={2}
                  value={selectedFrame.description || ""}
                  onChange={(e) => props.onUpdateFrame(selectedFrame.id, { description: e.target.value })}
                  placeholder="Bölüm açıklaması..."
                  className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg"
                />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Tür</label>
                    <select
                      disabled={readOnly}
                      value={selectedFrame.sectionType}
                      onChange={(e) => props.onUpdateFrame(selectedFrame.id, { sectionType: e.target.value as any })}
                      className="w-full px-2 py-1 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="frame">Sunum Çerçevesi</option>
                      <option value="section">Bölüm (Section)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Sunum Sırası</label>
                    <input
                      type="number"
                      min={0}
                      disabled={readOnly}
                      value={selectedFrame.orderIndex}
                      onChange={(e) => props.onUpdateFrame(selectedFrame.id, { orderIndex: Number(e.target.value) })}
                      className="w-full px-2 py-1 bg-[var(--page)] border border-[var(--line)] rounded-lg text-[11px]"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WHITEBOARD_COLOR_SWATCHES.slice(0, 6).map((sw) => (
                    <button
                      key={sw.name}
                      type="button"
                      disabled={readOnly}
                      onClick={() =>
                        props.onUpdateFrame(selectedFrame.id, { headerBg: sw.bg, borderColor: sw.border }, "Çerçeve rengi değişti")
                      }
                      style={{ backgroundColor: sw.bg, borderColor: sw.border }}
                      className="size-6 rounded-full border-2 cursor-pointer"
                    />
                  ))}
                </div>
                {!readOnly && (
                  <div className="flex items-center gap-2 pt-2 border-t border-[var(--line-soft)]">
                    <button
                      type="button"
                      onClick={() => props.onUpdateFrame(selectedFrame.id, { locked: !selectedFrame.locked })}
                      className="flex-1 py-1.5 rounded-xl bg-[var(--muted-bg)] text-[11px] font-medium cursor-pointer"
                    >
                      {selectedFrame.locked ? "Kilidi Aç" : "Çerçeveyi Kilitle"}
                    </button>
                    <button
                      type="button"
                      onClick={props.onOpenCopyToBoard}
                      className="flex-1 py-1.5 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-medium cursor-pointer"
                    >
                      Başka Panoya Kopyala
                    </button>
                    <button
                      type="button"
                      onClick={() => props.onDeleteFrame(selectedFrame.id)}
                      className="p-1.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* SELECTED CONNECTION PROPERTIES */}
            {!selectedObject && !selectedFrame && selectedConnection && (
              <div className="space-y-3">
                <span className="eyebrow-label block">Bağlantı Çizgisi Özellikleri</span>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Bağlantı Açıklaması (Etiket)</label>
                  <input
                    disabled={readOnly}
                    value={selectedConnection.label}
                    onChange={(e) => props.onUpdateConnection(selectedConnection.id, { label: e.target.value }, "Bağlantı etiketi güncellendi")}
                    placeholder="Örn: Onaylandı, Akış..."
                    className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Çizgi Tipi</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.lineType}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { lineType: e.target.value as ConnectorLineType })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="straight">Düz Çizgi</option>
                      <option value="elbow">Dirsek (Elbow)</option>
                      <option value="curved">Eğri (Bezier)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Çizgi Stili</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.strokeStyle}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { strokeStyle: e.target.value as any })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="solid">Düz</option>
                      <option value="dashed">Kesikli</option>
                      <option value="dotted">Noktalı</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Başlangıç Oku</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.startArrow}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { startArrow: e.target.value as ConnectorArrowType })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="none">Yok</option>
                      <option value="arrow">Ok</option>
                      <option value="circle">Daire</option>
                      <option value="diamond">Elmas</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Bitiş Oku</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.endArrow}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { endArrow: e.target.value as ConnectorArrowType })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="none">Yok</option>
                      <option value="arrow">Ok</option>
                      <option value="circle">Daire</option>
                      <option value="diamond">Elmas</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Çıkış Noktası</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.sourceAnchor}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { sourceAnchor: e.target.value as ConnectorAnchorSide })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="auto">Otomatik</option>
                      <option value="top">Üst</option>
                      <option value="right">Sağ</option>
                      <option value="bottom">Alt</option>
                      <option value="left">Sol</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Giriş Noktası</label>
                    <select
                      disabled={readOnly}
                      value={selectedConnection.targetAnchor}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { targetAnchor: e.target.value as ConnectorAnchorSide })}
                      className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                    >
                      <option value="auto">Otomatik</option>
                      <option value="top">Üst</option>
                      <option value="right">Sağ</option>
                      <option value="bottom">Alt</option>
                      <option value="left">Sol</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={selectedConnection.bidirectional}
                    onChange={(e) => props.onUpdateConnection(selectedConnection.id, { bidirectional: e.target.checked })}
                    className="accent-[var(--brand)]"
                  />
                  Çift Yönlü Bağlantı
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Renk</label>
                    <input
                      type="color"
                      disabled={readOnly}
                      value={selectedConnection.color || "#1267E6"}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { color: e.target.value })}
                      className="w-full h-7 rounded border border-[var(--line)]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-muted)] block">Kalınlık ({selectedConnection.strokeWidth}px)</label>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      disabled={readOnly}
                      value={selectedConnection.strokeWidth}
                      onChange={(e) => props.onUpdateConnection(selectedConnection.id, { strokeWidth: Number(e.target.value) })}
                      className="w-full accent-[var(--brand)]"
                    />
                  </div>
                </div>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => props.onDeleteConnection(selectedConnection.id)}
                    className="w-full py-1.5 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)] font-medium cursor-pointer"
                  >
                    Bağlantıyı Sil
                  </button>
                )}
              </div>
            )}

            {!selectedObject && !selectedFrame && !selectedConnection && (
              <div className="text-center py-10 space-y-2 text-[var(--text-muted)]">
                <Sliders className="w-7 h-7 mx-auto opacity-40" />
                <p className="font-medium text-[var(--text-2)]">Seçili öğe yok</p>
                <p className="text-[11px] leading-relaxed">
                  Özelliklerini düzenlemek veya ERP kaydına bağlamak için çalışma alanından bir nesne, çerçeve veya bağlantı çizgisi seçin.
                </p>
              </div>
            )}
          </>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            TAB 2: EVRENSEL SUNUM ERP BAĞLANTI MERKEZİ
            ═════════════════════════════════════════════════════════════════ */}
        {activeTab === "erp" && (
          <div className="space-y-3.5">
            {/* Mevcut Bağlı ERP Kaydı Özeti */}
            {selectedObject && selectedLink && (
              <div className="p-3 rounded-xl bg-[var(--brand-soft)]/60 border border-[var(--brand-line)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--brand)]">
                    Bağlı ERP Kaydı
                  </span>
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-[10px] font-semibold text-[var(--ok)] border border-[var(--line)]">
                    {selectedLink.syncStatus === "synced"
                      ? "Senkron"
                      : selectedLink.syncStatus === "unauthorized"
                      ? "Yetkisiz"
                      : selectedLink.syncStatus === "missing_record"
                      ? "Kayıt Silinmiş"
                      : "Bekliyor"}
                  </span>
                </div>
                <div className="font-semibold text-[var(--navy)] text-xs">
                  {selectedLink.liveSnapshot?.title || selectedLink.erpRecordTitle}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  {selectedLink.liveSnapshot?.moduleLabel} · {selectedLink.liveSnapshot?.entityLabel}
                  {selectedLink.liveSnapshot?.status
                    ? ` · ${STATUS_LABELS_TR[selectedLink.liveSnapshot.status] || selectedLink.liveSnapshot.status}`
                    : ""}
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedLink.liveSnapshot?.authorized && selectedLink.liveSnapshot?.exists && (
                    <Link
                      href={selectedLink.erpModuleUrl}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--brand)] text-white text-[11px] font-medium hover:bg-[var(--brand-hover)]"
                    >
                      ERP Kaydını Aç <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}
                  <button
                    type="button"
                    disabled={erpSyncing}
                    onClick={() => handleManualSync("erp_to_board")}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[var(--line)] text-[10.5px] font-medium hover:border-[var(--brand)] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${erpSyncing ? "animate-spin" : ""}`} /> ERP&apos;den Çek
                  </button>
                  {!readOnly && selectedLink.syncDirection !== "reference" && (
                    <button
                      type="button"
                      disabled={erpSyncing}
                      onClick={() => handleManualSync("board_to_erp")}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-white border border-[var(--line)] text-[10.5px] font-medium hover:border-[var(--brand)] cursor-pointer"
                    >
                      ERP&apos;ye Gönder
                    </button>
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={handleUnlinkErp}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-[10.5px] font-medium cursor-pointer"
                    >
                      <Unlink className="w-3 h-3" /> Kaldır
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* ERP İşlem Modu Seçimi */}
            <div className="grid grid-cols-3 gap-1 bg-[var(--muted-bg)] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setErpMode("existing")}
                className={`py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                  erpMode === "existing" ? "bg-white text-[var(--brand)] shadow-xs font-semibold" : "text-[var(--text-2)]"
                }`}
              >
                Kayıt Bağla
              </button>
              <button
                type="button"
                onClick={() => setErpMode("create")}
                className={`py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                  erpMode === "create" ? "bg-white text-[var(--brand)] shadow-xs font-semibold" : "text-[var(--text-2)]"
                }`}
              >
                Yeni Oluştur
              </button>
              <button
                type="button"
                onClick={() => setErpMode("import")}
                className={`py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                  erpMode === "import" ? "bg-white text-[var(--brand)] shadow-xs font-semibold" : "text-[var(--text-2)]"
                }`}
              >
                Proje Aktar
              </button>
            </div>

            {erpMode === "existing" && (
              <div className="space-y-2.5">
                {!selectedObject && (
                  <p className="p-2.5 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-[11px]">
                    Bir ERP kaydını bağlamak için önce çalışma alanından bir nesne seçin.
                  </p>
                )}
                <select
                  value={erpFilterType}
                  onChange={(e) => setErpFilterType(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs"
                >
                  <option value="all">Tüm Yetkili ERP Modülleri (17 Tür)</option>
                  {(meta?.accessibleErpTypes || []).map((t) => (
                    <option key={t.type} value={t.type}>
                      {t.label} ({t.moduleLabel})
                    </option>
                  ))}
                </select>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={erpQuery}
                    onChange={(e) => setErpQuery(e.target.value)}
                    placeholder="ERP kaydı ara (görev, müşteri, proje, teklif...)"
                    className="w-full pl-8 pr-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg text-xs outline-none focus:border-[var(--brand)]"
                  />
                </div>
                <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-0.5">
                  {erpLoading && <div className="text-center py-4 text-[var(--text-muted)]">Aranıyor...</div>}
                  {!erpLoading && erpResults.length === 0 && (
                    <div className="text-center py-4 text-[var(--text-muted)]">Eşleşen yetkili ERP kaydı bulunamadı.</div>
                  )}
                  {!erpLoading &&
                    erpResults.map((item) => (
                      <div
                        key={`${item.entityType}-${item.recordId}`}
                        className="p-2.5 rounded-xl border border-[var(--line)] bg-white hover:border-[var(--brand-line)] transition-colors space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--brand)] text-[9.5px] font-semibold">
                            {item.entityLabel}
                          </span>
                          {item.status && (
                            <span className="text-[10px] text-[var(--text-muted)]">
                              {STATUS_LABELS_TR[item.status] || item.status}
                            </span>
                          )}
                        </div>
                        <div className="font-medium text-[var(--text)] leading-snug">{item.title}</div>
                        {item.subtitle && (
                          <div className="text-[10.5px] text-[var(--text-muted)] truncate">{item.subtitle}</div>
                        )}
                        <div className="flex items-center justify-between pt-1">
                          <Link href={item.url} className="text-[10.5px] text-[var(--text-muted)] hover:text-[var(--brand)] inline-flex items-center gap-0.5">
                            Görüntüle <ExternalLink className="w-2.5 h-2.5" />
                          </Link>
                          {!readOnly && selectedObject && (
                            <button
                              type="button"
                              onClick={() => handleLinkExisting(item)}
                              className="px-2.5 py-1 rounded-full bg-[var(--brand)] text-white text-[10.5px] font-semibold hover:bg-[var(--brand-hover)] cursor-pointer"
                            >
                              Bağla
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {erpMode === "create" && (
              <form onSubmit={handleCreateErp} className="space-y-2.5">
                {!selectedObject && (
                  <p className="p-2.5 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-[11px]">
                    Yeni ERP kaydı oluşturup bağlamak için önce bir nesne seçin.
                  </p>
                )}
                <div>
                  <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Oluşturulacak ERP Kaydı Türü</label>
                  <select
                    value={createType}
                    onChange={(e) => setCreateType(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs font-medium"
                  >
                    <option value="todo">Yapılacaklar / Görev (Todo)</option>
                    <option value="task">Dahili Görev (Personel Görevi)</option>
                    <option value="calendar_event">Takvim Etkinliği (Randevu)</option>
                    <option value="note">ERP Notu</option>
                    <option value="quote">Yeni Teklif (Taslak — Onay Korumalı)</option>
                    <option value="calculation">Hesaplama Kaydı</option>
                    <option value="income_expense">Finans / Gelir-Gider Kaydı</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Kayıt / Görev Adı *</label>
                  <input
                    required
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    placeholder="Örn: Müşteri teklif revizyonu"
                    className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Açıklama</label>
                  <textarea
                    rows={2}
                    value={createDesc}
                    onChange={(e) => setCreateDesc(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg text-xs"
                  />
                </div>

                {(createType === "todo" || createType === "task") && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Sorumlu Personel</label>
                      <select
                        value={createAssigneeId}
                        onChange={(e) => setCreateAssigneeId(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="">Ben</option>
                        {(meta?.users || []).map((u) => (
                          <option key={u.id} value={u.id}>{u.fullName}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Departman</label>
                      <select
                        value={createDept}
                        onChange={(e) => setCreateDept(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="">Varsayılan</option>
                        {(meta?.departments || []).map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Öncelik</label>
                      <select
                        value={createPriority}
                        onChange={(e) => setCreatePriority(e.target.value as any)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="low">Düşük</option>
                        <option value="medium">Orta</option>
                        <option value="high">Yüksek</option>
                        <option value="urgent">Acil</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Son Tarih</label>
                      <input
                        type="date"
                        value={createDueDate}
                        onChange={(e) => setCreateDueDate(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">İlişkili Proje</label>
                      <select
                        value={createProjectId}
                        onChange={(e) => setCreateProjectId(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="">Seçilmedi</option>
                        {(meta?.projects || []).map((p) => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">İlişkili Müşteri</label>
                      <select
                        value={createCustomerId}
                        onChange={(e) => setCreateCustomerId(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      >
                        <option value="">Seçilmedi</option>
                        {(meta?.customers || []).map((c) => (
                          <option key={c.id} value={c.id}>{c.company}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {createType === "calendar_event" && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Başlangıç</label>
                      <input
                        type="datetime-local"
                        value={createStartDate}
                        onChange={(e) => setCreateStartDate(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Bitiş</label>
                      <input
                        type="datetime-local"
                        value={createDueDate}
                        onChange={(e) => setCreateDueDate(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Konum / Bağlantı</label>
                      <input
                        value={createLocation}
                        onChange={(e) => setCreateLocation(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Hatırlatma (dk)</label>
                      <input
                        type="number"
                        value={createReminder}
                        onChange={(e) => setCreateReminder(Number(e.target.value))}
                        className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                      />
                    </div>
                  </div>
                )}

                {(createType === "quote" || createType === "calculation" || createType === "income_expense") && (
                  <div className="space-y-2 p-2.5 rounded-xl bg-[var(--warn-soft)]/60 border border-[var(--warn)]/25">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">
                          {createType === "income_expense" ? "Tutar (TRY)" : "Maliyet (TRY)"}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={createAmount}
                          onChange={(e) => setCreateAmount(e.target.value)}
                          className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                        />
                      </div>
                      {createType === "income_expense" ? (
                        <div>
                          <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Kayıt Türü</label>
                          <select
                            value={createFinanceType}
                            onChange={(e) => setCreateFinanceType(e.target.value as any)}
                            className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                          >
                            <option value="INCOME">Gelir</option>
                            <option value="EXPENSE">Gider</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="text-[10px] text-[var(--text-muted)] block mb-0.5">Kâr Oranı (%)</label>
                          <input
                            type="number"
                            value={createProfitRate}
                            onChange={(e) => setCreateProfitRate(e.target.value)}
                            className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                    <p className="text-[10.5px] text-[var(--warn)] leading-snug">
                      Kurumsal Onay Kuralı: Teklifler <b>Taslak</b>, finansal kayıtlar yetkili onay verilmedikçe <b>Onay Bekliyor</b> olarak oluşturulur.
                    </p>
                    {createType === "income_expense" && (
                      <label className="flex items-center gap-2 text-[11px] text-[var(--navy)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={createApproveConfirm}
                          onChange={(e) => setCreateApproveConfirm(e.target.checked)}
                          className="accent-[var(--brand)]"
                        />
                        Finans onay yetkimle onaylı kaydet
                      </label>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={readOnly || !selectedObject || erpSyncing}
                  className="w-full btn-brand-primary py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {erpSyncing ? "ERP Kaydı Oluşturuluyor..." : "ERP Kaydı Oluştur & Bağla"}
                </button>
              </form>
            )}

            {erpMode === "import" && (
              <div className="space-y-3 p-3 rounded-xl bg-[var(--page)] border border-[var(--line)]">
                <p className="text-[11px] text-[var(--text-2)] leading-relaxed">
                  Mevcut bir ERP projesinin görevlerini doğrudan bu panoya canlı ERP kartları olarak aktarın.
                </p>
                <select
                  value={importProjectId}
                  onChange={(e) => setImportProjectId(e.target.value)}
                  className="w-full px-2.5 py-2 bg-white border border-[var(--line)] rounded-lg text-xs"
                >
                  <option value="">Proje seçin...</option>
                  {(meta?.projects || []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (%{p.progress})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={readOnly || !importProjectId || erpSyncing}
                  onClick={handleImportProjectTasks}
                  className="w-full btn-brand-primary py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {erpSyncing ? "Aktarılıyor..." : "Proje Görevlerini Panoya Aktar"}
                </button>
              </div>
            )}

            {/* Panodaki Tüm ERP Bağlantıları */}
            <div className="pt-2 border-t border-[var(--line-soft)] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="eyebrow-label">Bu Panodaki ERP Bağlantıları ({props.erpLinks.length})</span>
              </div>
              {props.erpLinks.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">Henüz ERP kaydı bağlanmadı.</p>
              ) : (
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {props.erpLinks.map((l) => (
                    <div key={l.id} className="px-2.5 py-1.5 rounded-lg bg-[var(--page)] border border-[var(--line-soft)] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-medium text-[var(--text)] truncate">
                          {l.liveSnapshot?.title || l.erpRecordTitle}
                        </div>
                        <div className="text-[9.5px] text-[var(--text-muted)]">
                          {l.liveSnapshot?.entityLabel || l.erpEntityType}
                        </div>
                      </div>
                      {l.liveSnapshot?.authorized && l.liveSnapshot?.exists && (
                        <Link href={l.erpModuleUrl} className="text-[var(--brand)] shrink-0">
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            TAB 3: YORUMLAR & @MENTION ETKİLEŞİMİ
            ═════════════════════════════════════════════════════════════════ */}
        {activeTab === "comments" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCommentScope("all")}
                  className={`px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer ${
                    commentScope === "all" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--text-muted)]"
                  }`}
                >
                  Tüm Pano
                </button>
                {selectedObject && (
                  <button
                    type="button"
                    onClick={() => setCommentScope("selected")}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-medium cursor-pointer ${
                      commentScope === "selected" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    Seçili Nesne
                  </button>
                )}
              </div>
              <select
                value={commentFilter}
                onChange={(e) => setCommentFilter(e.target.value as any)}
                className="px-2 py-1 bg-white border border-[var(--line)] rounded-lg text-[10.5px]"
              >
                <option value="all">Tümü</option>
                <option value="open">Açık</option>
                <option value="resolved">Çözüldü</option>
              </select>
            </div>

            {canComment && (
              <form onSubmit={handlePostComment} className="p-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-2">
                {replyToId && (
                  <div className="flex items-center justify-between text-[10.5px] text-[var(--brand)] bg-[var(--brand-soft)] px-2 py-1 rounded-lg">
                    <span>Yoruma yanıt yazıyorsunuz</span>
                    <button type="button" onClick={() => setReplyToId(null)} className="cursor-pointer"><X className="w-3 h-3" /></button>
                  </div>
                )}
                <textarea
                  rows={2}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Yorum yazın... (@kullanici_adi ile etiketleyin)"
                  className="w-full px-2 py-1.5 bg-white border border-[var(--line)] rounded-lg text-xs outline-none focus:border-[var(--brand)]"
                />
                {/* Hızlı @mention çipleri */}
                <div className="flex items-center gap-1 flex-wrap">
                  {(meta?.users || []).slice(0, 5).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setCommentText((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}@${u.username} `)}
                      className="px-1.5 py-0.5 rounded-full bg-white border border-[var(--line)] text-[9.5px] text-[var(--text-2)] hover:border-[var(--brand)] hover:text-[var(--brand)] cursor-pointer"
                    >
                      @{u.username}
                    </button>
                  ))}
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!commentText.trim()}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--brand)] text-white text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-3 h-3" /> Gönder
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2.5">
              {visibleComments.length === 0 && (
                <div className="text-center py-6 text-[var(--text-muted)] text-[11px]">
                  Bu filtrede yorum bulunmuyor.
                </div>
              )}
              {visibleComments.map((c) => {
                const replies = props.comments.filter((r) => r.parentCommentId === c.id)
                return (
                  <div
                    key={c.id}
                    className={`p-2.5 rounded-xl border space-y-1.5 ${
                      c.resolved ? "bg-[var(--ok-soft)]/35 border-[var(--ok)]/20" : "bg-white border-[var(--line)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--navy)] text-[11.5px] truncate">{c.authorName}</span>
                      <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                        {new Date(c.createdAt).toLocaleDateString("tr-TR")}
                      </span>
                    </div>
                    {editingCommentId === c.id ? (
                      <div className="space-y-1.5">
                        <textarea
                          rows={2}
                          value={editingCommentText}
                          onChange={(e) => setEditingCommentText(e.target.value)}
                          className="w-full p-1.5 border border-[var(--brand)] rounded-lg text-xs"
                        />
                        <div className="flex gap-1.5 justify-end">
                          <button type="button" onClick={() => setEditingCommentId(null)} className="px-2 py-0.5 text-[10.5px] rounded border cursor-pointer">İptal</button>
                          <button type="button" onClick={() => handleSaveEditComment(c.id)} className="px-2 py-0.5 text-[10.5px] rounded bg-[var(--brand)] text-white cursor-pointer">Kaydet</button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11.5px] text-[var(--text-2)] whitespace-pre-wrap leading-snug">{c.content}</p>
                    )}

                    <div className="flex items-center justify-between pt-1 border-t border-[var(--line-soft)] text-[10.5px]">
                      <div className="flex items-center gap-2">
                        {canComment && (
                          <button type="button" onClick={() => setReplyToId(c.id)} className="text-[var(--brand)] hover:underline inline-flex items-center gap-0.5 cursor-pointer">
                            <Reply className="w-3 h-3" /> Yanıtla
                          </button>
                        )}
                        {canComment && (
                          <button type="button" onClick={() => handleToggleResolve(c)} className="text-[var(--ok)] hover:underline inline-flex items-center gap-0.5 cursor-pointer">
                            <CheckCircle2 className="w-3 h-3" /> {c.resolved ? "Yeniden Aç" : "Çözüldü"}
                          </button>
                        )}
                      </div>
                      {(c.authorId === meta?.currentUser.id || meta?.currentUser.isSuperAdmin) && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.id)
                              setEditingCommentText(c.content)
                            }}
                            className="text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                          >
                            Düzenle
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            Sil
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Yanıtlar */}
                    {replies.length > 0 && (
                      <div className="pl-3 mt-1.5 border-l-2 border-[var(--brand-line)] space-y-1.5">
                        {replies.map((r) => (
                          <div key={r.id} className="text-[11px] bg-[var(--page)] p-2 rounded-lg">
                            <div className="font-semibold text-[var(--navy)]">{r.authorName}</div>
                            <div className="text-[var(--text-2)] mt-0.5">{r.content}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* ═════════════════════════════════════════════════════════════════
            TAB 4: BİLGİ & İŞLEM GEÇMİŞİ
            ═════════════════════════════════════════════════════════════════ */}
        {activeTab === "info" && (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] space-y-1.5">
              <div className="eyebrow-label">Pano Özeti</div>
              <div className="text-xs font-semibold text-[var(--navy)]">{board.title}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Revizyon: #{board.revision}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Sahibi: {board.ownerName || board.ownerId}</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Son Güncelleme: {new Date(board.updatedAt).toLocaleString("tr-TR")}
              </div>
              {selectedObject && (
                <div className="pt-2 mt-2 border-t border-[var(--line)] space-y-1 text-[11px]">
                  <div className="font-semibold text-[var(--text)]">Seçili Nesne</div>
                  <div className="text-[var(--text-muted)] font-mono text-[10px]">{selectedObject.id}</div>
                  <div className="text-[var(--text-muted)]">Tür: {selectedObject.type} · v{selectedObject.version}</div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <span className="eyebrow-label block">Düzenleme Geçmişi</span>
              {props.history.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">Henüz işlem kaydı yok.</p>
              ) : (
                <div className="space-y-1.5 max-h-[380px] overflow-y-auto">
                  {props.history.slice(0, 25).map((h) => (
                    <div key={h.id} className="p-2 rounded-lg bg-[var(--page)] border border-[var(--line-soft)] text-[11px]">
                      <div className="font-medium text-[var(--text)]">{h.summary}</div>
                      <div className="text-[10px] text-[var(--text-muted)] mt-0.5 flex items-center justify-between">
                        <span>{h.actorName}</span>
                        <span>{new Date(h.createdAt).toLocaleString("tr-TR")}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
