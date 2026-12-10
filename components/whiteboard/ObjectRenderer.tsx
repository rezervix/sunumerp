"use client"

import React, { memo, useState } from "react"
import Link from "next/link"
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  ExternalLink,
  FileText,
  Flag,
  Globe,
  Layers,
  Lightbulb,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  User,
  Users,
  Wallet,
} from "lucide-react"
import { PRIORITY_LABELS_TR, STATUS_LABELS_TR } from "@/lib/whiteboard/constants"
import type {
  BoardObject,
  BoardTag,
  ChecklistItemData,
  ShapeKind,
  TableData,
} from "@/lib/whiteboard/types"

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Target,
  Lightbulb,
  Rocket,
  CheckCircle2,
  Users,
  Briefcase,
  TrendingUp,
  ShieldCheck,
  Calendar,
  Wallet,
  Layers,
  Flag,
  Sparkles,
  AlertTriangle,
  Database,
  Globe,
}

export interface ObjectRendererProps {
  obj: BoardObject
  tags: BoardTag[]
  isSelected: boolean
  isEditing: boolean
  readOnly: boolean
  hiddenChildCount?: number
  commentCount?: number
  onStartEdit: (id: string) => void
  onEndEdit: () => void
  onUpdateObject: (id: string, patch: Partial<BoardObject>, label?: string) => void
  onAddMindMapChild?: (parentId: string, side?: "left" | "right") => void
  onToggleCollapseMindMap?: (id: string) => void
  onQuickConvertTask?: (obj: BoardObject) => void
  onConvertChecklistToTasks?: (obj: BoardObject) => void
}

function getStatusBadgeClass(status?: string | null): string {
  const s = String(status || "").toLowerCase()
  if (["completed", "done", "approved", "resolved", "delivered", "active"].includes(s)) {
    return "bg-[var(--ok-soft)] text-[var(--ok)]"
  }
  if (["in_progress", "review", "confirmed", "scheduled"].includes(s)) {
    return "bg-[var(--brand-soft)] text-[var(--brand)]"
  }
  if (["pending", "draft", "waiting"].includes(s)) {
    return "bg-[var(--warn-soft)] text-[var(--warn)]"
  }
  if (["cancelled", "rejected", "missing", "unauthorized"].includes(s)) {
    return "bg-[var(--bad-soft)] text-[var(--bad)]"
  }
  return "bg-[var(--muted-bg)] text-[var(--text-2)]"
}

function renderSvgShape(kind: ShapeKind, obj: BoardObject) {
  const w = Math.max(20, obj.width)
  const h = Math.max(20, obj.height)
  const sw = obj.style.borderWidth ?? 2
  const pad = sw + 1
  const fill = obj.style.backgroundColor || "#FFFFFF"
  const stroke = obj.style.borderColor || "#1267E6"
  const dash =
    obj.style.borderStyle === "dashed"
      ? "8 5"
      : obj.style.borderStyle === "dotted"
      ? "2 4"
      : undefined

  const common = {
    fill,
    stroke,
    strokeWidth: sw,
    strokeDasharray: dash,
  }

  switch (kind) {
    case "rectangle":
      return <rect x={pad} y={pad} width={w - pad * 2} height={h - pad * 2} rx={2} {...common} />
    case "rounded_rectangle":
      return (
        <rect
          x={pad}
          y={pad}
          width={w - pad * 2}
          height={h - pad * 2}
          rx={obj.style.borderRadius ?? 14}
          {...common}
        />
      )
    case "circle":
    case "ellipse":
      return (
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={Math.max(4, w / 2 - pad)}
          ry={Math.max(4, h / 2 - pad)}
          {...common}
        />
      )
    case "diamond":
    case "flow_decision":
      return (
        <polygon
          points={`${w / 2},${pad} ${w - pad},${h / 2} ${w / 2},${h - pad} ${pad},${h / 2}`}
          {...common}
        />
      )
    case "triangle":
      return (
        <polygon
          points={`${w / 2},${pad} ${w - pad},${h - pad} ${pad},${h - pad}`}
          {...common}
        />
      )
    case "hexagon":
      return (
        <polygon
          points={`${w * 0.22},${pad} ${w * 0.78},${pad} ${w - pad},${h / 2} ${w * 0.78},${h - pad} ${w * 0.22},${h - pad} ${pad},${h / 2}`}
          {...common}
        />
      )
    case "bracket_left":
      return (
        <path
          d={`M ${w - pad} ${pad} Q ${pad} ${pad} ${pad} ${h * 0.25} L ${pad} ${h * 0.75} Q ${pad} ${h - pad} ${w - pad} ${h - pad}`}
          fill="none"
          stroke={stroke}
          strokeWidth={Math.max(2.5, sw)}
          strokeLinecap="round"
        />
      )
    case "bracket_right":
      return (
        <path
          d={`M ${pad} ${pad} Q ${w - pad} ${pad} ${w - pad} ${h * 0.25} L ${w - pad} ${h * 0.75} Q ${w - pad} ${h - pad} ${pad} ${h - pad}`}
          fill="none"
          stroke={stroke}
          strokeWidth={Math.max(2.5, sw)}
          strokeLinecap="round"
        />
      )
    case "arrow_right":
      return (
        <polygon
          points={`${pad},${h * 0.28} ${w * 0.68},${h * 0.28} ${w * 0.68},${pad} ${w - pad},${h / 2} ${w * 0.68},${h - pad} ${w * 0.68},${h * 0.72} ${pad},${h * 0.72}`}
          {...common}
        />
      )
    case "arrow_left":
      return (
        <polygon
          points={`${w - pad},${h * 0.28} ${w * 0.32},${h * 0.28} ${w * 0.32},${pad} ${pad},${h / 2} ${w * 0.32},${h - pad} ${w * 0.32},${h * 0.72} ${w - pad},${h * 0.72}`}
          {...common}
        />
      )
    case "arrow_double":
      return (
        <polygon
          points={`${pad},${h / 2} ${w * 0.24},${pad} ${w * 0.24},${h * 0.3} ${w * 0.76},${h * 0.3} ${w * 0.76},${pad} ${w - pad},${h / 2} ${w * 0.76},${h - pad} ${w * 0.76},${h * 0.7} ${w * 0.24},${h * 0.7} ${w * 0.24},${h - pad}`}
          {...common}
        />
      )
    case "speech_bubble":
      return (
        <path
          d={`M ${pad + 14} ${pad} H ${w - pad - 14} Q ${w - pad} ${pad} ${w - pad} ${pad + 14} V ${h - 24 - 14} Q ${w - pad} ${h - 24} ${w - pad - 14} ${h - 24} H ${w * 0.36} L ${w * 0.2} ${h - pad} L ${w * 0.24} ${h - 24} H ${pad + 14} Q ${pad} ${h - 24} ${pad} ${h - 24 - 14} V ${pad + 14} Q ${pad} ${pad} ${pad + 14} ${pad} Z`}
          {...common}
        />
      )
    case "line":
      return (
        <line
          x1={pad}
          y1={h / 2}
          x2={w - pad}
          y2={h / 2}
          stroke={stroke}
          strokeWidth={Math.max(2.5, sw)}
          strokeDasharray={dash}
          strokeLinecap="round"
        />
      )
    case "flow_start_end":
      return (
        <rect
          x={pad}
          y={pad}
          width={w - pad * 2}
          height={h - pad * 2}
          rx={Math.min(w, h) / 2}
          {...common}
        />
      )
    case "flow_data":
      return (
        <polygon
          points={`${w * 0.14},${pad} ${w - pad},${pad} ${w * 0.86},${h - pad} ${pad},${h - pad}`}
          {...common}
        />
      )
    case "flow_document":
      return (
        <path
          d={`M ${pad} ${pad} H ${w - pad} V ${h - 18} Q ${w * 0.75} ${h - 32} ${w * 0.5} ${h - 16} Q ${w * 0.25} ${h} ${pad} ${h - 14} Z`}
          {...common}
        />
      )
    case "flow_database":
      return (
        <g>
          <path
            d={`M ${pad} ${18} V ${h - 18} A ${(w - pad * 2) / 2} 14 0 0 0 ${w - pad} ${h - 18} V ${18}`}
            {...common}
          />
          <ellipse
            cx={w / 2}
            cy={18}
            rx={Math.max(4, (w - pad * 2) / 2)}
            ry={14}
            {...common}
          />
        </g>
      )
    case "flow_process":
    default:
      return (
        <rect
          x={pad}
          y={pad}
          width={w - pad * 2}
          height={h - pad * 2}
          rx={10}
          {...common}
        />
      )
  }
}

export const ObjectRenderer = memo(function ObjectRenderer({
  obj,
  tags,
  isSelected,
  isEditing,
  readOnly,
  hiddenChildCount = 0,
  commentCount = 0,
  onStartEdit,
  onEndEdit,
  onUpdateObject,
  onAddMindMapChild,
  onToggleCollapseMindMap,
  onQuickConvertTask,
  onConvertChecklistToTasks,
}: ObjectRendererProps) {
  const [newCheckText, setNewCheckText] = useState("")
  const [editingCell, setEditingCell] = useState<{ r: number; c: number } | null>(null)

  const objTags = tags.filter((t) => (obj.tagIds || []).includes(t.id))
  const erpSnap = obj.content.erpSnapshot

  // ── 1. DRAWING (Serbest Çizim) ───────────────────────────────────────────
  if (obj.type === "drawing") {
    return (
      <svg
        width={obj.width}
        height={obj.height}
        className="w-full h-full overflow-visible pointer-events-none"
      >
        {(obj.content.strokes || []).map((st, idx) => (
          <polyline
            key={idx}
            points={st.points.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={st.color || "#1267E6"}
            strokeWidth={st.width || 3}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    )
  }

  // ── 2. SHAPE / FLOWCHART ─────────────────────────────────────────────────
  if (obj.type === "shape") {
    const kind = obj.style.shapeKind || "rounded_rectangle"
    return (
      <div
        className="relative w-full h-full select-none"
        style={{ opacity: obj.style.opacity ?? 1 }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (!readOnly && !obj.locked) onStartEdit(obj.id)
        }}
      >
        <svg width={obj.width} height={obj.height} className="absolute inset-0 w-full h-full overflow-visible">
          {renderSvgShape(kind, obj)}
        </svg>
        {kind !== "line" && kind !== "bracket_left" && kind !== "bracket_right" && (
          <div
            className="absolute inset-0 flex items-center justify-center p-3 overflow-hidden"
            style={{
              color: obj.style.textColor || "#0B1B33",
              fontSize: obj.style.fontSize || 13,
              fontWeight: obj.style.fontWeight === "bold" ? 700 : obj.style.fontWeight === "semibold" ? 600 : 500,
              textAlign: obj.style.textAlign || "center",
            }}
          >
            {isEditing ? (
              <textarea
                autoFocus
                value={obj.content.text ?? obj.content.title ?? ""}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onUpdateObject(
                    obj.id,
                    { content: { ...obj.content, title: e.target.value, text: e.target.value } },
                    "Şekil metni düzenlendi"
                  )
                }
                onBlur={onEndEdit}
                className="w-full h-full bg-transparent text-center outline-none resize-none leading-snug"
                style={{ color: obj.style.textColor || "#0B1B33", fontSize: obj.style.fontSize || 13 }}
              />
            ) : (
              <span className="leading-snug break-words line-clamp-4">
                {obj.content.text || obj.content.title || ""}
              </span>
            )}
          </div>
        )}
        {erpSnap && (
          <div className="absolute -top-2.5 right-2 px-1.5 py-0.5 rounded-full bg-[var(--brand)] text-white text-[9px] font-semibold flex items-center gap-1 shadow-xs">
            <Link2 className="w-2.5 h-2.5" /> ERP
          </div>
        )}
      </div>
    )
  }

  // ── 3. MIND MAP NODE ─────────────────────────────────────────────────────
  if (obj.type === "mindmap_node") {
    const IconComp = ICON_MAP[obj.style.iconName || "Lightbulb"] || Lightbulb
    const isRoot = obj.parentNodeId === null
    return (
      <div
        className="relative w-full h-full flex items-center gap-2.5 px-3.5 py-2 transition-shadow group"
        style={{
          backgroundColor: obj.style.backgroundColor,
          border: `${obj.style.borderWidth ?? 1.5}px ${obj.style.borderStyle || "solid"} ${obj.style.borderColor}`,
          borderRadius: obj.style.borderRadius ?? 14,
          color: obj.style.textColor,
          opacity: obj.style.opacity ?? 1,
          boxShadow: isRoot
            ? "0 8px 24px -8px rgba(7, 37, 74, 0.28)"
            : "0 2px 8px rgba(11, 27, 51, 0.06)",
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (!readOnly && !obj.locked) onStartEdit(obj.id)
        }}
      >
        <div
          className={`shrink-0 size-7 rounded-lg flex items-center justify-center ${
            isRoot ? "bg-white/15 text-white" : "bg-white/75 text-[var(--brand)]"
          }`}
        >
          <IconComp className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          {isEditing ? (
            <input
              autoFocus
              value={obj.content.title ?? ""}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) =>
                onUpdateObject(
                  obj.id,
                  { content: { ...obj.content, title: e.target.value, text: e.target.value } },
                  "Zihin haritası düğümü düzenlendi"
                )
              }
              onBlur={onEndEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") onEndEdit()
              }}
              className="w-full bg-transparent outline-none font-semibold text-sm"
              style={{ color: obj.style.textColor }}
            />
          ) : (
            <div className="font-semibold text-[13px] leading-tight truncate">
              {obj.content.title || "Düğüm"}
            </div>
          )}
          {obj.content.description && !isEditing && (
            <div className="text-[10.5px] opacity-75 truncate mt-0.5">
              {obj.content.description}
            </div>
          )}
        </div>

        {erpSnap && (
          <Link
            href={erpSnap.url}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            title={`${erpSnap.entityLabel}: ${erpSnap.title}`}
            className="shrink-0 px-1.5 py-0.5 rounded-full bg-[var(--brand)] text-white text-[9px] font-semibold flex items-center gap-0.5 hover:opacity-90"
          >
            <Link2 className="w-2.5 h-2.5" />
            ERP
          </Link>
        )}

        {/* Alt dal ekleme & daraltma/genişletme butonları */}
        {!readOnly && !obj.locked && onAddMindMapChild && (
          <>
            <button
              type="button"
              title="Sağa alt düğüm ekle"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onAddMindMapChild(obj.id, obj.side === "left" ? "left" : "right")
              }}
              className={`absolute ${
                obj.side === "left" ? "-left-3" : "-right-3"
              } top-1/2 -translate-y-1/2 size-6 rounded-full bg-[var(--brand)] text-white shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 ${
                isSelected ? "opacity-100" : ""
              } transition-opacity cursor-pointer hover:scale-110 z-20`}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            {isRoot && (
              <button
                type="button"
                title="Sola alt düğüm ekle"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  onAddMindMapChild(obj.id, "left")
                }}
                className={`absolute -left-3 top-1/2 -translate-y-1/2 size-6 rounded-full bg-[var(--navy)] text-white shadow-sm flex items-center justify-center opacity-0 group-hover:opacity-100 ${
                  isSelected ? "opacity-100" : ""
                } transition-opacity cursor-pointer hover:scale-110 z-20`}
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            )}
          </>
        )}

        {onToggleCollapseMindMap && (obj.collapsed || hiddenChildCount > 0) && (
          <button
            type="button"
            title={obj.collapsed ? "Dalı genişlet" : "Dalı daralt"}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              onToggleCollapseMindMap(obj.id)
            }}
            className="absolute -bottom-3 right-3 px-1.5 py-0.5 rounded-full bg-white border border-[var(--brand-line)] text-[var(--brand)] text-[10px] font-semibold shadow-xs flex items-center gap-0.5 cursor-pointer z-20"
          >
            {obj.collapsed ? (
              <>
                <ChevronRight className="w-3 h-3" /> +{hiddenChildCount}
              </>
            ) : (
              <ChevronDown className="w-3 h-3" />
            )}
          </button>
        )}
      </div>
    )
  }

  // ── 4. ERP RECORD CARD ───────────────────────────────────────────────────
  if (obj.type === "erp_card") {
    const unauthorized = erpSnap && !erpSnap.authorized
    const missing = erpSnap && !erpSnap.exists
    const statusText = erpSnap?.status
      ? STATUS_LABELS_TR[erpSnap.status] || erpSnap.status
      : obj.content.status
      ? STATUS_LABELS_TR[obj.content.status] || obj.content.status
      : null

    return (
      <div
        className="w-full h-full flex flex-col overflow-hidden bg-white"
        style={{
          borderRadius: obj.style.borderRadius ?? 16,
          border: `2px solid ${unauthorized || missing ? "#C42B31" : obj.style.borderColor || "#1267E6"}`,
          boxShadow: "0 4px 14px -4px rgba(18, 103, 230, 0.14)",
          opacity: obj.style.opacity ?? 1,
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (!readOnly && !obj.locked && !unauthorized) onStartEdit(obj.id)
        }}
      >
        <div
          className={`px-3 py-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold border-b ${
            unauthorized || missing
              ? "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/20"
              : "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]"
          }`}
        >
          <span className="flex items-center gap-1.5 truncate">
            {unauthorized || missing ? (
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Link2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {erpSnap ? `${erpSnap.moduleLabel} · ${erpSnap.entityLabel}` : "ERP Kaydı"}
            </span>
          </span>
          {!unauthorized && !missing && erpSnap?.url && (
            <Link
              href={erpSnap.url}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              title="ERP Kaydını Aç"
              className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-white text-[var(--brand)] border border-[var(--brand-line)] hover:bg-[var(--brand)] hover:text-white transition-colors"
            >
              Aç <ExternalLink className="w-2.5 h-2.5" />
            </Link>
          )}
        </div>

        <div className="flex-1 p-3 flex flex-col justify-between gap-1.5 min-h-0">
          <div className="min-h-0">
            {isEditing && !unauthorized ? (
              <input
                autoFocus
                value={obj.content.title ?? ""}
                onMouseDown={(e) => e.stopPropagation()}
                onChange={(e) =>
                  onUpdateObject(
                    obj.id,
                    { content: { ...obj.content, title: e.target.value } },
                    "ERP kartı başlığı güncellendi"
                  )
                }
                onBlur={onEndEdit}
                className="w-full text-[13px] font-semibold text-[var(--text)] outline-none border-b border-[var(--brand)]"
              />
            ) : (
              <div className="text-[13px] font-semibold text-[var(--text)] leading-snug line-clamp-2">
                {erpSnap?.title || obj.content.title || "Bağlı ERP Kaydı"}
              </div>
            )}
            <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 mt-1">
              {erpSnap?.subtitle || obj.content.description || ""}
            </p>
          </div>

          <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1.5 border-t border-[var(--line-soft)]">
            <div className="flex items-center gap-1.5 flex-wrap">
              {statusText && !unauthorized && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${getStatusBadgeClass(erpSnap?.status || obj.content.status)}`}>
                  {statusText}
                </span>
              )}
              {typeof erpSnap?.amount === "number" && !unauthorized && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--muted-bg)] text-[var(--navy)] tabular-nums">
                  {erpSnap.amount.toLocaleString("tr-TR")} {erpSnap.currency || "₺"}
                </span>
              )}
              {(erpSnap?.assigneeName || obj.content.assigneeName) && !unauthorized && (
                <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-2)]">
                  <User className="w-2.5 h-2.5 text-[var(--text-muted)]" />
                  {erpSnap?.assigneeName || obj.content.assigneeName}
                </span>
              )}
            </div>
            {(erpSnap?.dueDate || obj.content.dueDate) && !unauthorized && (
              <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                {new Date(erpSnap?.dueDate || obj.content.dueDate || "").toLocaleDateString("tr-TR")}
              </span>
            )}
          </div>
        </div>

        {erpSnap?.syncStatus === "synced" && (
          <div className="px-3 py-1 bg-[var(--page)] border-t border-[var(--line-soft)] flex items-center justify-between text-[9.5px] text-[var(--text-muted)]">
            <span className="inline-flex items-center gap-1 text-[var(--ok)] font-medium">
              <RefreshCw className="w-2.5 h-2.5" /> Çift Yönlü Senkron
            </span>
            {commentCount > 0 && <span>{commentCount} yorum</span>}
          </div>
        )}
      </div>
    )
  }

  // ── 5. TABLE ─────────────────────────────────────────────────────────────
  if (obj.type === "table") {
    const td: TableData = obj.content.tableData || {
      rows: 3,
      cols: 3,
      headerRow: true,
      cells: Array.from({ length: 3 }, (_, r) =>
        Array.from({ length: 3 }, (_, c) => ({
          text: r === 0 ? `Sütun ${c + 1}` : "",
          bold: r === 0,
          bgColor: r === 0 ? "#EEF5FF" : "#FFFFFF",
        }))
      ),
    }

    const updateCell = (r: number, c: number, text: string) => {
      const nextCells = td.cells.map((row, ri) =>
        row.map((cell, ci) => (ri === r && ci === c ? { ...cell, text } : cell))
      )
      onUpdateObject(
        obj.id,
        { content: { ...obj.content, tableData: { ...td, cells: nextCells } } },
        "Tablo hücresi düzenlendi"
      )
    }

    return (
      <div
        className="w-full h-full bg-white flex flex-col overflow-hidden"
        style={{
          borderRadius: obj.style.borderRadius ?? 14,
          border: `1.5px solid ${obj.style.borderColor || "#E3E8F0"}`,
          boxShadow: "0 2px 10px rgba(11, 27, 51, 0.06)",
        }}
      >
        <div className="px-3 py-2 bg-[var(--muted-bg)] border-b border-[var(--line)] flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--navy)] truncate">
            {obj.content.title || "Tablo"}
          </span>
          <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
            {td.rows}×{td.cols}
          </span>
        </div>
        <div className="flex-1 overflow-auto p-2">
          <table className="w-full border-collapse text-[11.5px]">
            <tbody>
              {td.cells.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => {
                    if (cell.hiddenByMerge) return null
                    const isEd = editingCell?.r === ri && editingCell?.c === ci
                    return (
                      <td
                        key={ci}
                        rowSpan={cell.rowSpan || 1}
                        colSpan={cell.colSpan || 1}
                        style={{
                          backgroundColor: cell.bgColor || "#FFFFFF",
                          color: cell.textColor || "#0B1B33",
                          fontWeight: cell.bold ? 600 : 400,
                          fontStyle: cell.italic ? "italic" : "normal",
                          textAlign: cell.align || "left",
                        }}
                        className="border border-[var(--line)] px-2 py-1.5 align-middle min-w-[60px]"
                        onDoubleClick={(e) => {
                          e.stopPropagation()
                          if (!readOnly && !obj.locked) setEditingCell({ r: ri, c: ci })
                        }}
                      >
                        {isEd ? (
                          <input
                            autoFocus
                            value={cell.text}
                            onMouseDown={(e) => e.stopPropagation()}
                            onChange={(e) => updateCell(ri, ci, e.target.value)}
                            onBlur={() => setEditingCell(null)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === "Escape") setEditingCell(null)
                            }}
                            className="w-full bg-white/80 outline-none text-[11.5px] px-0.5 rounded"
                          />
                        ) : (
                          <span>{cell.text || "\u00A0"}</span>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  // ── 6. CHECKLIST ─────────────────────────────────────────────────────────
  if (obj.type === "checklist") {
    const items: ChecklistItemData[] = obj.content.checklistItems || []
    const doneCount = items.filter((i) => i.done).length
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0

    const toggleItem = (itemId: string) => {
      if (readOnly || obj.locked) return
      const next = items.map((it) => (it.id === itemId ? { ...it, done: !it.done } : it))
      onUpdateObject(
        obj.id,
        { content: { ...obj.content, checklistItems: next } },
        "Kontrol listesi maddesi güncellendi"
      )
    }

    const addItem = () => {
      if (!newCheckText.trim() || readOnly || obj.locked) return
      const next: ChecklistItemData[] = [
        ...items,
        { id: `chk-${Date.now().toString(36)}`, text: newCheckText.trim(), done: false },
      ]
      onUpdateObject(
        obj.id,
        { content: { ...obj.content, checklistItems: next } },
        "Kontrol listesi maddesi eklendi"
      )
      setNewCheckText("")
    }

    const removeItem = (itemId: string) => {
      if (readOnly || obj.locked) return
      const next = items.filter((it) => it.id !== itemId)
      onUpdateObject(
        obj.id,
        { content: { ...obj.content, checklistItems: next } },
        "Kontrol listesi maddesi silindi"
      )
    }

    return (
      <div
        className="w-full h-full bg-white flex flex-col overflow-hidden"
        style={{
          borderRadius: obj.style.borderRadius ?? 16,
          border: `1.5px solid ${obj.style.borderColor || "#BBD7FD"}`,
          boxShadow: "0 2px 10px rgba(11, 27, 51, 0.06)",
        }}
      >
        <div className="px-3 py-2 bg-[var(--brand-soft)]/70 border-b border-[var(--line)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <CheckSquare className="w-3.5 h-3.5 text-[var(--brand)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--navy)] truncate">
              {obj.content.title || "Kontrol Listesi"}
            </span>
          </div>
          <span className="text-[11px] font-semibold text-[var(--brand)] tabular-nums">
            %{pct}
          </span>
        </div>

        <div className="h-1.5 bg-[var(--muted-bg)] w-full">
          <div
            className="h-full bg-[var(--brand)] transition-all duration-200"
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {items.map((it) => (
            <div
              key={it.id}
              className="flex items-start gap-2 text-xs group/item"
              onMouseDown={(e) => e.stopPropagation()}
            >
              <input
                type="checkbox"
                checked={it.done}
                disabled={readOnly || obj.locked}
                onChange={() => toggleItem(it.id)}
                className="mt-0.5 accent-[var(--brand)] cursor-pointer"
              />
              <span
                className={`flex-1 leading-snug ${
                  it.done ? "line-through text-[var(--text-muted)]" : "text-[var(--text)]"
                }`}
              >
                {it.text}
              </span>
              {it.linkedTodoId && (
                <Link
                  href={`/dashboard/todos?id=${encodeURIComponent(it.linkedTodoId)}`}
                  onClick={(e) => e.stopPropagation()}
                  title="Bağlı ERP Görevi"
                  className="px-1.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] text-[9px] font-semibold shrink-0"
                >
                  ERP
                </Link>
              )}
              {!readOnly && !obj.locked && (
                <button
                  type="button"
                  onClick={() => removeItem(it.id)}
                  className="opacity-0 group-hover/item:opacity-100 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
        </div>

        {!readOnly && !obj.locked && (
          <div
            className="p-2 border-t border-[var(--line-soft)] bg-[var(--page)]/70 flex items-center gap-1.5"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <input
              type="text"
              value={newCheckText}
              onChange={(e) => setNewCheckText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") addItem()
              }}
              placeholder="Madde ekle..."
              className="flex-1 text-[11px] px-2 py-1 bg-white border border-[var(--line)] rounded-lg outline-none focus:border-[var(--brand)]"
            />
            <button
              type="button"
              onClick={addItem}
              className="px-2 py-1 rounded-lg bg-[var(--brand)] text-white text-[11px] font-medium cursor-pointer"
            >
              Ekle
            </button>
            {onConvertChecklistToTasks && items.some((i) => !i.linkedTodoId) && (
              <button
                type="button"
                title="Maddeleri ERP Görevlerine Dönüştür"
                onClick={() => onConvertChecklistToTasks(obj)}
                className="px-2 py-1 rounded-lg bg-white border border-[var(--brand-line)] text-[var(--brand)] text-[10px] font-semibold hover:bg-[var(--brand-soft)] cursor-pointer whitespace-nowrap"
              >
                → ERP Görev
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  // ── 7. IMAGE ─────────────────────────────────────────────────────────────
  if (obj.type === "image") {
    const crop = obj.content.crop
    return (
      <div
        className="w-full h-full bg-white overflow-hidden relative flex flex-col"
        style={{
          borderRadius: obj.style.borderRadius ?? 14,
          border: `1.5px solid ${obj.style.borderColor || "#E3E8F0"}`,
          boxShadow: "0 2px 10px rgba(11, 27, 51, 0.08)",
        }}
      >
        <div className="flex-1 relative overflow-hidden bg-[var(--muted-bg)]">
          {obj.content.fileUrl ? (
            <img
              src={obj.content.fileUrl}
              alt={obj.content.title || obj.content.fileName || "Görsel"}
              draggable={false}
              className="w-full h-full object-cover"
              style={
                crop
                  ? {
                      clipPath: `inset(${crop.y}% ${Math.max(0, 100 - crop.x - crop.width)}% ${Math.max(0, 100 - crop.y - crop.height)}% ${crop.x}%)`,
                    }
                  : undefined
              }
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">
              Görsel yüklenmedi
            </div>
          )}
        </div>
        {(obj.content.title || obj.content.fileName) && (
          <div className="px-2.5 py-1.5 bg-white border-t border-[var(--line-soft)] flex items-center justify-between text-[11px] text-[var(--text-2)]">
            <span className="truncate font-medium">{obj.content.title || obj.content.fileName}</span>
            {obj.content.fileUrl && (
              <a
                href={`${obj.content.fileUrl}?download=1`}
                onMouseDown={(e) => e.stopPropagation()}
                className="text-[var(--brand)] hover:underline ml-2 shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    )
  }

  // ── 8. FILE / DOCUMENT CARD ──────────────────────────────────────────────
  if (obj.type === "file") {
    const sizeKb = obj.content.sizeBytes ? `${(obj.content.sizeBytes / 1024).toFixed(0)} KB` : ""
    return (
      <div
        className="w-full h-full bg-white p-3 flex flex-col justify-between gap-2"
        style={{
          borderRadius: obj.style.borderRadius ?? 14,
          border: `1.5px solid ${obj.style.borderColor || "#BBD7FD"}`,
          boxShadow: "0 2px 10px rgba(11, 27, 51, 0.06)",
        }}
      >
        <div className="flex items-start gap-2.5">
          <div className="size-9 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] flex items-center justify-center shrink-0">
            <FileText className="w-4.5 h-4.5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-[var(--navy)] truncate">
              {obj.content.title || obj.content.fileName || "Doküman"}
            </div>
            <div className="text-[10.5px] text-[var(--text-muted)] truncate mt-0.5">
              {obj.content.fileName} {sizeKb ? `· ${sizeKb}` : ""}
            </div>
          </div>
        </div>
        {obj.content.description && (
          <p className="text-[11px] text-[var(--text-2)] line-clamp-2">{obj.content.description}</p>
        )}
        <div className="flex items-center justify-between pt-1.5 border-t border-[var(--line-soft)]">
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] font-medium">
            {(obj.content.mimeType || "DOC").split("/").pop()}
          </span>
          {obj.content.fileUrl && (
            <div className="flex items-center gap-1.5" onMouseDown={(e) => e.stopPropagation()}>
              <a
                href={obj.content.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--brand)] hover:underline"
              >
                Aç <ExternalLink className="w-3 h-3" />
              </a>
              {obj.content.fileUrl.startsWith("/api/whiteboards/files/") && (
                <a
                  href={`${obj.content.fileUrl}?download=1`}
                  className="text-[var(--text-muted)] hover:text-[var(--brand)]"
                  title="İndir"
                >
                  <Download className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    )
  }

  // ── 9. TEXT BLOCK ────────────────────────────────────────────────────────
  if (obj.type === "text") {
    return (
      <div
        className="w-full h-full px-2.5 py-1.5"
        style={{
          color: obj.style.textColor || "#0B1B33",
          fontSize: obj.style.fontSize || 16,
          fontWeight: obj.style.fontWeight === "bold" ? 700 : obj.style.fontWeight === "semibold" ? 600 : 400,
          textAlign: obj.style.textAlign || "left",
          opacity: obj.style.opacity ?? 1,
        }}
        onDoubleClick={(e) => {
          e.stopPropagation()
          if (!readOnly && !obj.locked) onStartEdit(obj.id)
        }}
      >
        {isEditing ? (
          <textarea
            autoFocus
            value={obj.content.text ?? obj.content.title ?? ""}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdateObject(
                obj.id,
                { content: { ...obj.content, title: e.target.value, text: e.target.value } },
                "Metin düzenlendi"
              )
            }
            onBlur={onEndEdit}
            className="w-full h-full bg-white/70 border border-[var(--brand)] rounded-lg p-1 outline-none resize-none"
          />
        ) : (
          <div className="whitespace-pre-wrap break-words leading-snug">
            {obj.content.text || obj.content.title || "Metin eklemek için çift tıklayın"}
          </div>
        )}
      </div>
    )
  }

  // ── 10. STICKY NOTE (Default) ────────────────────────────────────────────
  return (
    <div
      className="w-full h-full p-3 flex flex-col justify-between gap-1.5 select-none group"
      style={{
        backgroundColor: obj.style.backgroundColor || "#FFF4DC",
        border: `${obj.style.borderWidth ?? 1.5}px ${obj.style.borderStyle || "solid"} ${obj.style.borderColor || "#F5C97B"}`,
        borderRadius: obj.style.borderRadius ?? 14,
        color: obj.style.textColor || "#0B1B33",
        opacity: obj.style.opacity ?? 1,
        boxShadow: "0 4px 14px -6px rgba(11, 27, 51, 0.14)",
      }}
      onDoubleClick={(e) => {
        e.stopPropagation()
        if (!readOnly && !obj.locked) onStartEdit(obj.id)
      }}
    >
      <div className="flex-1 min-h-0 flex flex-col gap-1">
        <div className="flex items-start justify-between gap-1.5">
          {isEditing ? (
            <input
              autoFocus
              value={obj.content.title ?? ""}
              onMouseDown={(e) => e.stopPropagation()}
              onChange={(e) =>
                onUpdateObject(
                  obj.id,
                  { content: { ...obj.content, title: e.target.value } },
                  "Not başlığı düzenlendi"
                )
              }
              placeholder="Not başlığı..."
              className="w-full bg-[var(--muted-bg)]0 rounded px-1 text-[13px] font-semibold outline-none"
            />
          ) : (
            <div className="text-[13px] font-semibold leading-tight line-clamp-2">
              {obj.content.title || "Yapışkan Not"}
            </div>
          )}
          <div className="flex items-center gap-1 shrink-0">
            {obj.locked && <Lock className="w-3 h-3 opacity-60" />}
            {erpSnap && (
              <Link
                href={erpSnap.url}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="px-1.5 py-0.5 rounded-full bg-[var(--brand)] text-white text-[9px] font-semibold"
              >
                ERP
              </Link>
            )}
          </div>
        </div>

        {isEditing ? (
          <textarea
            value={obj.content.text ?? ""}
            onMouseDown={(e) => e.stopPropagation()}
            onChange={(e) =>
              onUpdateObject(
                obj.id,
                { content: { ...obj.content, text: e.target.value, description: e.target.value } },
                "Not içeriği düzenlendi"
              )
            }
            onBlur={onEndEdit}
            placeholder="Not açıklaması yazın..."
            className="flex-1 w-full bg-[var(--muted-bg)]0 rounded p-1 text-xs outline-none resize-none leading-snug"
          />
        ) : (
          <p className="text-[12px] opacity-85 whitespace-pre-wrap break-words leading-snug overflow-hidden flex-1">
            {obj.content.text || obj.content.description || "Düzenlemek için çift tıklayın..."}
          </p>
        )}
      </div>

      {/* Alt Meta: Kategori, Sorumlu, Tarih, Etiketler & Hızlı Göreve Dönüştür */}
      <div className="pt-1.5 border-t border-black/10 flex items-center justify-between gap-1 flex-wrap text-[10px]">
        <div className="flex items-center gap-1 flex-wrap">
          {obj.content.category && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/70 font-medium">
              {obj.content.category}
            </span>
          )}
          {obj.content.priority && (
            <span className="px-1.5 py-0.5 rounded-full bg-white/70 font-medium">
              {PRIORITY_LABELS_TR[obj.content.priority] || obj.content.priority}
            </span>
          )}
          {objTags.slice(0, 2).map((t) => (
            <span
              key={t.id}
              className="px-1.5 py-0.5 rounded-full text-white text-[9px] font-medium"
              style={{ backgroundColor: t.color }}
            >
              {t.name}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {obj.content.assigneeName && (
            <span className="opacity-75 truncate max-w-[78px]">{obj.content.assigneeName}</span>
          )}
          {obj.content.dueDate && (
            <span className="opacity-70 tabular-nums">
              {String(obj.content.dueDate).slice(0, 10)}
            </span>
          )}
          {!readOnly && !erpSnap && onQuickConvertTask && (
            <button
              type="button"
              title="ERP Görevine Dönüştür"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation()
                onQuickConvertTask(obj)
              }}
              className="opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded-full bg-[var(--brand)] text-white text-[9.5px] font-semibold transition-opacity cursor-pointer"
            >
              + Görev
            </button>
          )}
        </div>
      </div>
    </div>
  )
})
