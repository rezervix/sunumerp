"use client"

import React, { useState } from "react"
import {
  Archive,
  Bell,
  ChevronDown,
  ChevronRight,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Inbox,
  Pin,
  Plus,
  Share2,
  Tag as TagIcon,
  Trash2,
} from "lucide-react"
import type { NoteFolderDTO, TagDTO } from "@/lib/notes-tasks/types"
import { getTokenBadgeClass, getTokenDotClass } from "./noteThemeHelpers"

export type NoteQuickView =
  | "all"
  | "pinned"
  | "shared"
  | "following"
  | "archived"
  | "trash"
  | "general"
  | "folder"

interface FolderTreeSidebarProps {
  quickView: NoteQuickView
  selectedFolderId: string | null
  selectedTagId: string | null
  folders: NoteFolderDTO[]
  tags: TagDTO[]
  canCreate: boolean
  canDelete: boolean
  onSelectView: (view: NoteQuickView, folderId?: string | null) => void
  onSelectTag: (tagId: string | null) => void
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>
  onDeleteFolder: (folderId: string) => Promise<void>
  onCreateTag: (name: string) => Promise<void>
  onDropNoteToFolder: (noteId: string, folderId: string | null) => Promise<void>
  onReparentFolder: (folderId: string, newParentId: string | null) => Promise<void>
}

export function FolderTreeSidebar({
  quickView,
  selectedFolderId,
  selectedTagId,
  folders,
  tags,
  canCreate,
  canDelete,
  onSelectView,
  onSelectTag,
  onCreateFolder,
  onDeleteFolder,
  onCreateTag,
  onDropNoteToFolder,
  onReparentFolder,
}: FolderTreeSidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    "ntf1-fld-01": true,
    "ntf1-fld-02": true,
    "ntf1-fld-03": true,
  })
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null)
  const [addingFolderParent, setAddingFolderParent] = useState<string | null | "closed">("closed")
  const [newFolderName, setNewFolderName] = useState("")
  const [addingTag, setAddingTag] = useState(false)
  const [newTagName, setNewTagName] = useState("")

  const handleDrop = async (e: React.DragEvent, targetFolderId: string | null) => {
    e.preventDefault()
    e.stopPropagation()
    setDragOverTarget(null)

    const draggedNoteId = e.dataTransfer.getData("application/x-sunum-note-id")
    if (draggedNoteId) {
      await onDropNoteToFolder(draggedNoteId, targetFolderId)
      return
    }

    const draggedFolderId = e.dataTransfer.getData("application/x-sunum-folder-id")
    if (draggedFolderId && draggedFolderId !== targetFolderId) {
      await onReparentFolder(draggedFolderId, targetFolderId)
    }
  }

  const submitFolder = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newFolderName.trim() || addingFolderParent === "closed") return
    await onCreateFolder(newFolderName.trim(), addingFolderParent)
    setNewFolderName("")
    setAddingFolderParent("closed")
  }

  const submitTag = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTagName.trim()) return
    await onCreateTag(newTagName.trim())
    setNewTagName("")
    setAddingTag(false)
  }

  const navBtnClass = (active: boolean) =>
    `flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
      active
        ? "bg-[var(--brand-soft)] text-[var(--brand)]"
        : "text-[var(--text-2)] hover:bg-[var(--muted-bg)] hover:text-[var(--text)]"
    }`

  const renderFolderNode = (folder: NoteFolderDTO, depth = 0) => {
    const hasChildren = Boolean(folder.children && folder.children.length > 0)
    const isExpanded = Boolean(expanded[folder.id])
    const isSelected = quickView === "folder" && selectedFolderId === folder.id
    const isDragOver = dragOverTarget === folder.id

    return (
      <div key={folder.id}>
        <div
          draggable={canCreate}
          onDragStart={(e) => {
            e.dataTransfer.setData("application/x-sunum-folder-id", folder.id)
            e.dataTransfer.effectAllowed = "move"
          }}
          onDragOver={(e) => {
            e.preventDefault()
            setDragOverTarget(folder.id)
          }}
          onDragLeave={() => setDragOverTarget((cur) => (cur === folder.id ? null : cur))}
          onDrop={(e) => handleDrop(e, folder.id)}
          style={{ paddingLeft: `${depth * 0.75 + 0.35}rem` }}
          className={`group flex items-center gap-1 rounded-lg py-1.5 pr-1.5 text-xs transition-colors ${
            isDragOver
              ? "bg-[var(--brand-soft-2)] ring-1 ring-[var(--brand)]"
              : isSelected
                ? "bg-[var(--brand-soft)] text-[var(--brand)] font-semibold"
                : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
          }`}
        >
          <button
            type="button"
            onClick={() => setExpanded((prev) => ({ ...prev, [folder.id]: !prev[folder.id] }))}
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded text-[var(--text-muted)] hover:text-[var(--text)]"
          >
            {hasChildren ? (
              isExpanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )
            ) : (
              <span className={`h-1.5 w-1.5 rounded-full ${getTokenDotClass(folder.colorToken)}`} />
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectView("folder", folder.id)}
            className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          >
            {isSelected ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
            )}
            <span className="truncate">{folder.name}</span>
          </button>

          {typeof folder.noteCount === "number" && folder.noteCount > 0 && (
            <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
              {folder.noteCount}
            </span>
          )}

          <div className="hidden items-center gap-0.5 group-hover:flex">
            {canCreate && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  setAddingFolderParent(folder.id)
                  setExpanded((prev) => ({ ...prev, [folder.id]: true }))
                }}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg)] hover:text-[var(--brand)]"
                title="Alt klasör ekle"
              >
                <Plus className="h-3 w-3" />
              </button>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  if (confirm(`"${folder.name}" klasörünü silmek istediğinize emin misiniz? İçindeki notlar Genel klasörüne taşınır.`)) {
                    onDeleteFolder(folder.id)
                  }
                }}
                className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                title="Klasörü sil"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">
            {folder.children!.map((child) => renderFolderNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  return (
    <aside className="flex flex-col gap-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-card)]">
      {/* Hızlı Görünümler */}
      <div className="space-y-0.5">
        <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Görünümler
        </div>
        <button type="button" onClick={() => onSelectView("all", null)} className={navBtnClass(quickView === "all")}>
          <FileText className="h-3.5 w-3.5" />
          Tüm Notlar
        </button>
        <button type="button" onClick={() => onSelectView("pinned", null)} className={navBtnClass(quickView === "pinned")}>
          <Pin className="h-3.5 w-3.5" />
          Sabitlenenler
        </button>
        <button type="button" onClick={() => onSelectView("shared", null)} className={navBtnClass(quickView === "shared")}>
          <Share2 className="h-3.5 w-3.5" />
          Benimle Paylaşılanlar
        </button>
        <button type="button" onClick={() => onSelectView("following", null)} className={navBtnClass(quickView === "following")}>
          <Bell className="h-3.5 w-3.5" />
          Takip Ettiklerim
        </button>
        <button type="button" onClick={() => onSelectView("archived", null)} className={navBtnClass(quickView === "archived")}>
          <Archive className="h-3.5 w-3.5" />
          Arşiv
        </button>
        <button type="button" onClick={() => onSelectView("trash", null)} className={navBtnClass(quickView === "trash")}>
          <Trash2 className="h-3.5 w-3.5" />
          Çöp Kutusu
        </button>
      </div>

      {/* Klasör / Wiki Ağacı */}
      <div className="border-t border-[var(--line-soft)] pt-3 space-y-1">
        <div className="flex items-center justify-between px-2 pb-1">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            Klasörler & Wiki
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={() => setAddingFolderParent(null)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--brand)]"
              title="Yeni kök klasör ekle"
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Mevcut klasörsüz notlar için Genel klasörü + sürükle-bırak hedefi */}
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragOverTarget("__general__")
          }}
          onDragLeave={() => setDragOverTarget((cur) => (cur === "__general__" ? null : cur))}
          onDrop={(e) => handleDrop(e, null)}
          className={`rounded-lg ${
            dragOverTarget === "__general__" ? "bg-[var(--brand-soft-2)] ring-1 ring-[var(--brand)]" : ""
          }`}
        >
          <button
            type="button"
            onClick={() => onSelectView("general", null)}
            className={navBtnClass(quickView === "general")}
          >
            <Inbox className="h-3.5 w-3.5" />
            <span>Genel (Klasörsüz)</span>
          </button>
        </div>

        {addingFolderParent !== "closed" && (
          <form onSubmit={submitFolder} className="flex items-center gap-1 px-1 py-1">
            <input
              type="text"
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder={addingFolderParent ? "Alt klasör adı…" : "Yeni klasör adı…"}
              className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--brand)] px-2 py-1 text-[11px] font-semibold text-white"
            >
              Ekle
            </button>
          </form>
        )}

        <div className="max-h-64 overflow-y-auto space-y-0.5 pr-0.5">
          {folders.map((f) => renderFolderNode(f, 0))}
        </div>
        <p className="px-2 pt-1 text-[10px] text-[var(--text-muted)]">
          İpucu: Notları veya klasörleri sürükleyip bırakarak taşıyabilirsiniz.
        </p>
      </div>

      {/* Etiket Filtresi */}
      <div className="border-t border-[var(--line-soft)] pt-3 space-y-2">
        <div className="flex items-center justify-between px-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <TagIcon className="h-3 w-3" />
            Etiketler
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={() => setAddingTag((v) => !v)}
              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--brand)]"
              title="Yeni etiket"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {addingTag && (
          <form onSubmit={submitTag} className="flex items-center gap-1 px-1">
            <input
              type="text"
              autoFocus
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="Etiket adı…"
              className="min-w-0 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-xs text-[var(--text)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--brand)] px-2 py-1 text-[11px] font-semibold text-white"
            >
              Ekle
            </button>
          </form>
        )}

        <div className="flex flex-wrap gap-1.5 px-1">
          {selectedTagId && (
            <button
              type="button"
              onClick={() => onSelectTag(null)}
              className="rounded-full border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
            >
              Tümü ×
            </button>
          )}
          {tags.map((tag) => {
            const active = selectedTagId === tag.id
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => onSelectTag(active ? null : tag.id)}
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-all ${
                  active
                    ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                    : getTokenBadgeClass(tag.colorToken)
                }`}
              >
                <span>#{tag.name}</span>
                {typeof tag.usageCount === "number" && tag.usageCount > 0 && (
                  <span className="opacity-75 text-[10px]">{tag.usageCount}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
