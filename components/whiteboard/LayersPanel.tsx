"use client"

import React, { useState } from "react"
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Layers,
  Lock,
  MousePointerClick,
  Plus,
  Trash2,
  Unlock,
  X,
} from "lucide-react"
import type { BoardLayer, BoardObject } from "@/lib/whiteboard/types"

interface LayersPanelProps {
  layers: BoardLayer[]
  objects: BoardObject[]
  activeLayerId: string
  selectedObjectIds: string[]
  readOnly: boolean
  onSelectActiveLayer: (layerId: string) => void
  onCreateLayer: (name: string) => void
  onRenameLayer: (layerId: string, name: string) => void
  onToggleLayerVisibility: (layerId: string) => void
  onToggleLayerLock: (layerId: string) => void
  onMoveLayerOrder: (layerId: string, direction: "up" | "down") => void
  onDeleteLayer: (layerId: string) => void
  onSelectAllInLayer: (layerId: string) => void
  onMoveSelectionToLayer: (layerId: string) => void
  onClose: () => void
}

export function LayersPanel({
  layers,
  objects,
  activeLayerId,
  selectedObjectIds,
  readOnly,
  onSelectActiveLayer,
  onCreateLayer,
  onRenameLayer,
  onToggleLayerVisibility,
  onToggleLayerLock,
  onMoveLayerOrder,
  onDeleteLayer,
  onSelectAllInLayer,
  onMoveSelectionToLayer,
  onClose,
}: LayersPanelProps) {
  const [newName, setNewName] = useState("")
  const [editingId, setEditingId] = useState<string | null>(null)

  const sorted = [...layers].sort((a, b) => a.orderIndex - b.orderIndex)

  const handleAdd = () => {
    const clean = newName.trim() || `Katman ${layers.length + 1}`
    onCreateLayer(clean)
    setNewName("")
  }

  return (
    <div
      className="w-72 shrink-0 bg-white/95 backdrop-blur-xl border-r border-[var(--line)] flex flex-col h-full z-20 select-none"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="px-3.5 py-3 border-b border-[var(--line)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[var(--brand)]" />
          <span className="text-xs font-semibold text-[var(--navy)]">Katmanlar ({layers.length})</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-[var(--muted-bg)] text-[var(--text-muted)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!readOnly && (
        <div className="p-2.5 border-b border-[var(--line-soft)] flex items-center gap-1.5">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAdd()
            }}
            placeholder="Yeni katman adı..."
            className="flex-1 text-xs px-2.5 py-1.5 bg-[var(--page)] border border-[var(--line)] rounded-lg outline-none focus:border-[var(--brand)]"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="p-1.5 rounded-lg bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)] cursor-pointer"
            title="Katman Ekle"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {sorted.map((layer, idx) => {
          const count = objects.filter((o) => o.layerId === layer.id).length
          const isActive = layer.id === activeLayerId
          return (
            <div
              key={layer.id}
              onClick={() => onSelectActiveLayer(layer.id)}
              className={`p-2 rounded-xl border transition-colors cursor-pointer ${
                isActive
                  ? "bg-[var(--brand-soft)]/70 border-[var(--brand-line)]"
                  : "bg-white border-[var(--line-soft)] hover:bg-[var(--page)]"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span
                    className="size-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: layer.color || "#1267E6" }}
                  />
                  {editingId === layer.id && !readOnly ? (
                    <input
                      autoFocus
                      defaultValue={layer.name}
                      onClick={(e) => e.stopPropagation()}
                      onBlur={(e) => {
                        onRenameLayer(layer.id, e.target.value.trim() || layer.name)
                        setEditingId(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          onRenameLayer(layer.id, (e.target as HTMLInputElement).value.trim() || layer.name)
                          setEditingId(null)
                        }
                      }}
                      className="flex-1 text-xs bg-white border border-[var(--brand)] rounded px-1 py-0.5 outline-none"
                    />
                  ) : (
                    <span
                      onDoubleClick={(e) => {
                        e.stopPropagation()
                        if (!readOnly) setEditingId(layer.id)
                      }}
                      className="text-xs font-medium text-[var(--text)] truncate"
                    >
                      {layer.name}
                    </span>
                  )}
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
                    ({count})
                  </span>
                </div>

                <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    title="Katmandaki tüm nesneleri seç"
                    onClick={() => onSelectAllInLayer(layer.id)}
                    className="p-1 rounded hover:bg-white text-[var(--text-muted)] hover:text-[var(--brand)] cursor-pointer"
                  >
                    <MousePointerClick className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={layer.visible ? "Katmanı gizle" : "Katmanı göster"}
                    onClick={() => onToggleLayerVisibility(layer.id)}
                    className="p-1 rounded hover:bg-white text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-[var(--bad)]" />}
                  </button>
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        title={layer.locked ? "Kilidi aç" : "Katmanı kilitle"}
                        onClick={() => onToggleLayerLock(layer.id)}
                        className="p-1 rounded hover:bg-white text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        {layer.locked ? <Lock className="w-3.5 h-3.5 text-[var(--warn)]" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        title="Yukarı taşı"
                        onClick={() => onMoveLayerOrder(layer.id, "up")}
                        className="p-1 rounded hover:bg-white text-[var(--text-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sorted.length - 1}
                        title="Aşağı taşı"
                        onClick={() => onMoveLayerOrder(layer.id, "down")}
                        className="p-1 rounded hover:bg-white text-[var(--text-muted)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      {layers.length > 1 && (
                        <button
                          type="button"
                          title="Katmanı sil"
                          onClick={() => onDeleteLayer(layer.id)}
                          className="p-1 rounded hover:bg-[var(--bad-soft)] text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {!readOnly && selectedObjectIds.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onMoveSelectionToLayer(layer.id)
                  }}
                  className="mt-1.5 w-full text-[10px] py-1 px-2 rounded-lg bg-white border border-[var(--line)] text-[var(--text-2)] hover:border-[var(--brand-line)] hover:text-[var(--brand)] cursor-pointer"
                >
                  Seçili {selectedObjectIds.length} nesneyi bu katmana taşı
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
