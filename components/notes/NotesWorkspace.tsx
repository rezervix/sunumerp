"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  BookTemplate,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Filter,
  History,
  Link2,
  Lock,
  Paperclip,
  Pin,
  PinOff,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  SlidersHorizontal,
  TagIcon,
  Trash2,
  Users,
  X,
} from "./NoteIcons"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import {
  LINKABLE_RECORD_META,
  LINKABLE_RECORD_TYPES,
  NOTE_VISIBILITY_LABELS,
} from "@/lib/notes-tasks/constants"
import { ensureEditorHtml, htmlToPlainText } from "@/lib/notes-tasks/htmlSanitizer"
import type {
  ExtendedNoteDTO,
  FollowDTO,
  LinkableRecordType,
  MentionCandidateDTO,
  NoteFolderDTO,
  NotePresenceUser,
  NoteTrashConfigDTO,
  NoteVersionConflictPayload,
  NoteVisibility,
  ResolvedRecordSummary,
  TagDTO,
} from "@/lib/notes-tasks/types"
import { FolderTreeSidebar, type NoteQuickView } from "./FolderTreeSidebar"
import { NoteAiAssistBar } from "./NoteAiAssistBar"
import { NoteConflictModal } from "./NoteConflictModal"
import { NoteShareModal } from "./NoteShareModal"
import { NoteToTaskModal } from "./NoteToTaskModal"
import { NoteVersionHistoryModal } from "./NoteVersionHistoryModal"
import { RecordPickerControl } from "./RecordPickerControl"
import { RichNoteEditor, type UploadedNoteFile } from "./RichNoteEditor"
import { SaveAsTemplateModal, TemplatePickerModal } from "./TemplatePickerModal"
import { HighlightText, formatFileSizeTr, getTokenBadgeClass } from "./noteThemeHelpers"

const MATCH_FIELD_LABELS: Record<string, string> = {
  title: "Başlık",
  content: "İçerik",
  tag: "Etiket",
  folder: "Klasör",
  attachment: "Ek Dosya",
}

function flattenFolders(nodes: NoteFolderDTO[], prefix = ""): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = []
  for (const n of nodes) {
    out.push({ id: n.id, label: prefix ? `${prefix} / ${n.name}` : n.name })
    if (n.children && n.children.length > 0) {
      out.push(...flattenFolders(n.children, prefix ? `${prefix} / ${n.name}` : n.name))
    }
  }
  return out
}

export function NotesWorkspace() {
  const searchParams = useSearchParams()
  const { session, hasPermission, isSuperAdmin } = useAuth()

  const canCreate = isSuperAdmin || hasPermission("notes", "create")
  const canUpdate = isSuperAdmin || hasPermission("notes", "update")
  const canDelete = isSuperAdmin || hasPermission("notes", "delete")
  const canShare = isSuperAdmin || hasPermission("notes", "share")

  // Navigasyon & Filtreler
  const [quickView, setQuickView] = useState<NoteQuickView>("all")
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [selectedTagId, setSelectedTagId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [showFilters, setShowFilters] = useState(false)
  const [filterRecordType, setFilterRecordType] = useState<string>("")
  const [filterAuthorId, setFilterAuthorId] = useState<string>("")
  const [filterVisibility, setFilterVisibility] = useState<string>("")
  const [filterDateFrom, setFilterDateFrom] = useState("")
  const [filterDateTo, setFilterDateTo] = useState("")
  const [page, setPage] = useState(1)
  const pageSize = 20

  // Veri Koleksiyonları
  const [notes, setNotes] = useState<ExtendedNoteDTO[]>([])
  const [totalNotes, setTotalNotes] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [folders, setFolders] = useState<NoteFolderDTO[]>([])
  const [tags, setTags] = useState<TagDTO[]>([])
  const [candidates, setCandidates] = useState<MentionCandidateDTO[]>([])
  const [trashConfig, setTrashConfig] = useState<NoteTrashConfigDTO | null>(null)
  const [canManageTrashConfig, setCanManageTrashConfig] = useState(false)
  const [canPublishSharedTemplate, setCanPublishSharedTemplate] = useState(false)

  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)

  // Aktif Not & Editör Durumu
  const [activeNote, setActiveNote] = useState<ExtendedNoteDTO | null>(null)
  const [isNewMode, setIsNewMode] = useState(false)
  const [draftTitle, setDraftTitle] = useState("")
  const [draftContent, setDraftContent] = useState("")
  const [draftFolderId, setDraftFolderId] = useState<string | null>(null)
  const [draftRecord, setDraftRecord] = useState<ResolvedRecordSummary | null>(null)
  const [draftTagIds, setDraftTagIds] = useState<string[]>([])
  const [draftVisibility, setDraftVisibility] = useState<NoteVisibility>("workspace")
  const [draftConfidential, setDraftConfidential] = useState(false)
  const [draftPinned, setDraftPinned] = useState(false)
  const [changeSummary, setChangeSummary] = useState("")
  const [editorRevisionKey, setEditorRevisionKey] = useState("init")
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  // Presence & Çakışma Durumu
  const [activeEditors, setActiveEditors] = useState<NotePresenceUser[]>([])
  const [remoteUpdateNotice, setRemoteUpdateNotice] = useState<{
    version: number
    editorName: string | null
  } | null>(null)
  const [conflictServerNote, setConflictServerNote] = useState<
    NoteVersionConflictPayload["serverNote"] | null
  >(null)

  // Takipçiler & Modallar
  const [followersOpen, setFollowersOpen] = useState(false)
  const [followers, setFollowers] = useState<FollowDTO[]>([])
  const [showVersionModal, setShowVersionModal] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [showTemplatePicker, setShowTemplatePicker] = useState(false)
  const [showSaveTemplateModal, setShowSaveTemplateModal] = useState(false)
  const [noteToTaskState, setNoteToTaskState] = useState<{
    open: boolean
    mode: "single" | "checklist_bulk"
    selectedText: string
    checklistItems: string[]
  }>({ open: false, mode: "single", selectedText: "", checklistItems: [] })
  const [retentionInput, setRetentionInput] = useState("30")
  const [purgingTrash, setPurgingTrash] = useState(false)

  const flatFolders = useMemo(() => flattenFolders(folders), [folders])

  const loadMeta = useCallback(async () => {
    try {
      const [fRes, tRes, cRes, tplRes] = await Promise.all([
        fetch("/api/notes/folders?tree=true"),
        fetch("/api/notes-tasks/tags"),
        fetch("/api/notes-tasks/mention-candidates"),
        fetch("/api/notes/templates"),
      ])
      if (fRes.ok) {
        const fj = await fRes.json()
        setFolders(Array.isArray(fj?.data) ? fj.data : [])
      }
      if (tRes.ok) {
        const tj = await tRes.json()
        setTags(Array.isArray(tj?.data) ? tj.data : [])
      }
      if (cRes.ok) {
        const cj = await cRes.json()
        setCandidates(Array.isArray(cj?.all) ? cj.all : [])
      }
      if (tplRes.ok) {
        const tplj = await tplRes.json()
        setCanPublishSharedTemplate(Boolean(tplj?.canPublishShared))
      }
    } catch {
      // Sessiz yedekleme
    }
  }, [])

  const loadNotes = useCallback(async () => {
    setListLoading(true)
    setListError(null)
    try {
      if (quickView === "trash") {
        const params = new URLSearchParams({
          take: String(pageSize),
          skip: String((page - 1) * pageSize),
        })
        if (searchQuery.trim()) params.set("q", searchQuery.trim())
        const res = await fetch(`/api/notes/trash?${params.toString()}`)
        const json = await res.json()
        if (!res.ok) {
          setListError(json?.error || "Çöp kutusu yüklenemedi.")
          setNotes([])
          return
        }
        setNotes(Array.isArray(json?.data) ? json.data : [])
        setTotalNotes(Number(json?.total ?? 0))
        setTotalPages(Number(json?.totalPages ?? 1))
        if (json?.config) {
          setTrashConfig(json.config)
          setRetentionInput(String(json.config.trashRetentionDays))
        }
        setCanManageTrashConfig(Boolean(json?.canManageConfig))
        return
      }

      const params = new URLSearchParams({
        take: String(pageSize),
        skip: String((page - 1) * pageSize),
      })
      if (searchQuery.trim()) params.set("q", searchQuery.trim())
      if (quickView === "pinned") params.set("isPinned", "true")
      if (quickView === "shared") params.set("onlySharedWithMe", "true")
      if (quickView === "following") params.set("onlyFollowing", "true")
      if (quickView === "archived") params.set("isArchived", "true")
      if (quickView === "general") params.set("folderId", "none")
      if (quickView === "folder" && selectedFolderId) params.set("folderId", selectedFolderId)
      if (selectedTagId) params.set("tagId", selectedTagId)
      if (filterRecordType) params.set("recordType", filterRecordType)
      if (filterAuthorId) params.set("authorId", filterAuthorId)
      if (filterVisibility) params.set("visibility", filterVisibility)
      if (filterDateFrom) params.set("dateFrom", filterDateFrom)
      if (filterDateTo) params.set("dateTo", filterDateTo)

      const res = await fetch(`/api/notes/workspace?${params.toString()}`)
      const json = await res.json()
      if (!res.ok) {
        setListError(json?.error || "Notlar listelenemedi.")
        setNotes([])
        return
      }
      setNotes(Array.isArray(json?.data) ? json.data : [])
      setTotalNotes(Number(json?.total ?? 0))
      setTotalPages(Number(json?.totalPages ?? 1))
    } catch {
      setListError("Notlar yüklenirken bağlantı hatası oluştu.")
    } finally {
      setListLoading(false)
    }
  }, [
    quickView,
    selectedFolderId,
    selectedTagId,
    searchQuery,
    filterRecordType,
    filterAuthorId,
    filterVisibility,
    filterDateFrom,
    filterDateTo,
    page,
  ])

  useEffect(() => {
    if (session) {
      loadMeta()
    }
  }, [session, loadMeta])

  useEffect(() => {
    if (!session) return
    const timer = setTimeout(loadNotes, 160)
    return () => clearTimeout(timer)
  }, [session, loadNotes])

  const bindNoteToDraft = useCallback((note: ExtendedNoteDTO) => {
    setActiveNote(note)
    setIsNewMode(false)
    setDraftTitle(note.title)
    setDraftContent(ensureEditorHtml(note.content))
    setDraftFolderId(note.folderId ?? null)
    setDraftRecord(note.linkedRecord ?? null)
    setDraftTagIds((note.tags || []).map((t) => t.id))
    setDraftVisibility(note.visibility || "private")
    setDraftConfidential(Boolean(note.isConfidential))
    setDraftPinned(Boolean(note.isPinned))
    setChangeSummary("")
    setEditorRevisionKey(`${note.id}:v${note.version}:${Date.now()}`)
    setDirty(false)
    setRemoteUpdateNotice(null)
    setConflictServerNote(null)
    setFollowersOpen(false)
  }, [])

  const openNoteById = useCallback(
    async (noteId: string) => {
      try {
        const res = await fetch(`/api/notes/workspace/${noteId}`)
        const json = await res.json()
        if (!res.ok) {
          toast.error(json?.error || "Not açılamadı.")
          return
        }
        bindNoteToDraft(json)
      } catch {
        toast.error("Not detayı yüklenemedi.")
      }
    },
    [bindNoteToDraft]
  )

  // Deep-link `?id=...` desteği
  useEffect(() => {
    const deepId = searchParams?.get("id")
    if (deepId && session) {
      openNoteById(deepId)
    }
  }, [searchParams, session, openNoteById])

  // İlk açılışta liste doluysa ilk notu otomatik seç
  useEffect(() => {
    if (!activeNote && !isNewMode && notes.length > 0 && !searchParams?.get("id")) {
      bindNoteToDraft(notes[0])
    }
  }, [notes, activeNote, isNewMode, searchParams, bindNoteToDraft])

  // Eş zamanlı çalışma: 8 saniyelik presence heartbeat + arka plan sürüm değişim kontrolü
  useEffect(() => {
    if (!activeNote || isNewMode || activeNote.isDeleted) {
      setActiveEditors([])
      return
    }
    const noteId = activeNote.id
    const currentLocalVersion = activeNote.version
    let cancelled = false

    const ping = async () => {
      try {
        const res = await fetch(`/api/notes/${noteId}/presence`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isEditing: dirty || Boolean(activeNote.canEdit) }),
        })
        if (!res.ok || cancelled) return
        const json = await res.json()
        setActiveEditors(Array.isArray(json?.activeEditors) ? json.activeEditors : [])
        if (typeof json?.version === "number" && json.version > currentLocalVersion) {
          setRemoteUpdateNotice({
            version: json.version,
            editorName: json.lastEditedByName ?? null,
          })
        }
      } catch {
        // Presence hatası düzenlemeyi engellemez
      }
    }

    ping()
    const interval = setInterval(ping, 8000)
    return () => {
      cancelled = true
      clearInterval(interval)
      fetch(`/api/notes/${noteId}/presence`, { method: "DELETE" }).catch(() => {})
    }
  }, [activeNote?.id, activeNote?.version, activeNote?.isDeleted, activeNote?.canEdit, isNewMode, dirty])

  const startNewNote = () => {
    setActiveNote(null)
    setIsNewMode(true)
    setDraftTitle("")
    setDraftContent("<p></p>")
    setDraftFolderId(quickView === "folder" ? selectedFolderId : null)
    setDraftRecord(null)
    setDraftTagIds(selectedTagId ? [selectedTagId] : [])
    setDraftVisibility("workspace")
    setDraftConfidential(false)
    setDraftPinned(false)
    setChangeSummary("")
    setEditorRevisionKey(`new:${Date.now()}`)
    setDirty(false)
    setActiveEditors([])
    setRemoteUpdateNotice(null)
  }

  const handleSave = async (forceOverwrite = false) => {
    if (!draftTitle.trim()) {
      toast.error("Not başlığı zorunludur.")
      return
    }
    setSaving(true)
    try {
      if (isNewMode || !activeNote) {
        const res = await fetch("/api/notes/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: draftTitle.trim(),
            content: draftContent,
            contentFormat: "rich_text",
            folderId: draftFolderId,
            recordType: draftRecord?.recordType ?? null,
            recordId: draftRecord?.recordId ?? null,
            visibility: draftVisibility,
            isConfidential: draftConfidential,
            isPinned: draftPinned,
            tagIds: draftTagIds,
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          toast.error(json?.error || "Not oluşturulamadı.")
          return
        }
        toast.success("Yeni not kaydedildi.")
        bindNoteToDraft(json)
        await Promise.all([loadNotes(), loadMeta()])
        return
      }

      const res = await fetch(`/api/notes/workspace/${activeNote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draftTitle.trim(),
          content: draftContent,
          contentFormat: "rich_text",
          folderId: draftFolderId,
          recordType: draftRecord?.recordType ?? null,
          recordId: draftRecord?.recordId ?? null,
          visibility: draftVisibility,
          isConfidential: draftConfidential,
          isPinned: draftPinned,
          tagIds: draftTagIds,
          changeSummary: changeSummary.trim() || undefined,
          expectedVersion: activeNote.version,
          forceOverwrite,
        }),
      })
      const json = await res.json()
      if (res.status === 409 && json?.code === "VERSION_CONFLICT" && json?.serverNote) {
        setConflictServerNote(json.serverNote)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Not kaydedilemedi.")
        return
      }
      toast.success(`Not kaydedildi (v${json.version}).`)
      bindNoteToDraft(json)
      await Promise.all([loadNotes(), loadMeta()])
    } catch {
      toast.error("Kayıt sırasında bağlantı hatası oluştu.")
    } finally {
      setSaving(false)
    }
  }

  const handleAttachFile = async (file: UploadedNoteFile) => {
    if (!activeNote) {
      // Yeni not henüz kaydedilmediyse içerik içine güvenli bağlantı ekle
      setDraftContent((prev) => `${prev}<p><a href="${file.fileUrl}">${file.fileName}</a></p>`)
      setDirty(true)
      return
    }
    const res = await fetch(`/api/notes/${activeNote.id}/attachments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(file),
    })
    if (res.ok) {
      await openNoteById(activeNote.id)
    }
  }

  const handleRemoveAttachment = async (attachmentId: string) => {
    if (!activeNote) return
    const res = await fetch(
      `/api/notes/${activeNote.id}/attachments?attachmentId=${encodeURIComponent(attachmentId)}`,
      { method: "DELETE" }
    )
    if (res.ok) {
      toast.success("Dosya eki kaldırıldı.")
      await openNoteById(activeNote.id)
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Ek kaldırılamadı.")
    }
  }

  const handleToggleFollow = async () => {
    if (!activeNote) return
    const method = activeNote.isFollowing ? "DELETE" : "POST"
    const url = activeNote.isFollowing
      ? `/api/notes-tasks/follows?entityType=note&entityId=${encodeURIComponent(activeNote.id)}`
      : "/api/notes-tasks/follows"
    const res = await fetch(url, {
      method,
      headers: method === "POST" ? { "Content-Type": "application/json" } : undefined,
      body: method === "POST" ? JSON.stringify({ entityType: "note", entityId: activeNote.id }) : undefined,
    })
    if (res.ok) {
      toast.success(activeNote.isFollowing ? "Not takipten çıkarıldı." : "Not takip edilmeye başlandı.")
      await openNoteById(activeNote.id)
      loadNotes()
    }
  }

  const loadFollowers = async () => {
    if (!activeNote) return
    setFollowersOpen((prev) => !prev)
    const res = await fetch(
      `/api/notes-tasks/follows?entityType=note&entityId=${encodeURIComponent(activeNote.id)}`
    )
    if (res.ok) {
      const json = await res.json()
      setFollowers(Array.isArray(json?.data) ? json.data : [])
    }
  }

  const handleArchiveToggle = async () => {
    if (!activeNote) return
    const nextArchived = !activeNote.isArchived
    const res = await fetch(`/api/notes/workspace/${activeNote.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isArchived: nextArchived }),
    })
    if (res.ok) {
      toast.success(nextArchived ? "Not arşivlendi." : "Not arşivden çıkarıldı.")
      setActiveNote(null)
      await loadNotes()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Arşiv durumu değiştirilemedi.")
    }
  }

  const handleSoftDelete = async () => {
    if (!activeNote) return
    if (!confirm("Bu not çöp kutusuna taşınacak. Devam etmek istiyor musunuz?")) return
    const res = await fetch(`/api/notes/workspace/${activeNote.id}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Not çöp kutusuna taşındı.")
      setActiveNote(null)
      await Promise.all([loadNotes(), loadMeta()])
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Not silinemedi.")
    }
  }

  const handleRestoreFromTrash = async (noteId: string) => {
    const res = await fetch("/api/notes/trash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "restore", noteId }),
    })
    if (res.ok) {
      toast.success("Not çöp kutusundan geri yüklendi.")
      setActiveNote(null)
      await Promise.all([loadNotes(), loadMeta()])
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Not geri yüklenemedi.")
    }
  }

  const handlePermanentDelete = async (noteId: string) => {
    if (!confirm("Bu not ve tüm sürüm geçmişi KALICI olarak silinecek. Emin misiniz?")) return
    const res = await fetch("/api/notes/trash", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "permanent_delete", noteId }),
    })
    if (res.ok) {
      toast.success("Not kalıcı olarak silindi.")
      setActiveNote(null)
      await loadNotes()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Kalıcı silme başarısız oldu.")
    }
  }

  const handleSaveTrashRetention = async () => {
    const days = Number(retentionInput)
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      toast.error("Saklama süresi 1 ile 365 gün arasında olmalıdır.")
      return
    }
    const res = await fetch("/api/notes/trash", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trashRetentionDays: days }),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json?.error || "Saklama süresi güncellenemedi.")
      return
    }
    setTrashConfig(json.config)
    toast.success(`Çöp kutusu saklama süresi ${days} gün olarak güncellendi.`)
    loadNotes()
  }

  const handlePurgeExpired = async () => {
    setPurgingTrash(true)
    try {
      const res = await fetch("/api/notes/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "purge_expired" }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json?.error || "Süresi dolanlar temizlenemedi.")
        return
      }
      toast.success(`${json.purgedCount} adet süresi dolmuş not kalıcı olarak temizlendi.`)
      await loadNotes()
    } finally {
      setPurgingTrash(false)
    }
  }

  // Klasör ve Etiket İşlemleri + Sürükle-Bırak Taşıma
  const handleCreateFolder = async (name: string, parentId: string | null) => {
    const res = await fetch("/api/notes/folders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, parentId }),
    })
    if (res.ok) {
      toast.success(`"${name}" klasörü oluşturuldu.`)
      await loadMeta()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Klasör oluşturulamadı.")
    }
  }

  const handleDeleteFolder = async (folderId: string) => {
    const res = await fetch(`/api/notes/folders?id=${encodeURIComponent(folderId)}`, {
      method: "DELETE",
    })
    if (res.ok) {
      toast.success("Klasör silindi; içindeki notlar Genel klasörüne taşındı.")
      if (selectedFolderId === folderId) {
        setQuickView("all")
        setSelectedFolderId(null)
      }
      await Promise.all([loadMeta(), loadNotes()])
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Klasör silinemedi.")
    }
  }

  const handleCreateTag = async (name: string) => {
    const res = await fetch("/api/notes-tasks/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name }),
    })
    if (res.ok) {
      toast.success(`#${name} etiketi eklendi.`)
      await loadMeta()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Etiket eklenemedi.")
    }
  }

  const handleDropNoteToFolder = async (noteId: string, targetFolderId: string | null) => {
    const res = await fetch(`/api/notes/workspace/${noteId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folderId: targetFolderId }),
    })
    if (res.ok) {
      toast.success(targetFolderId ? "Not klasöre taşındı." : "Not Genel klasörüne taşındı.")
      if (activeNote?.id === noteId) {
        setDraftFolderId(targetFolderId)
        await openNoteById(noteId)
      }
      await Promise.all([loadNotes(), loadMeta()])
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Not taşınamadı.")
    }
  }

  const handleReparentFolder = async (folderId: string, newParentId: string | null) => {
    const res = await fetch("/api/notes/folders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: folderId, parentId: newParentId }),
    })
    if (res.ok) {
      toast.success("Klasör konumu güncellendi.")
      await loadMeta()
    } else {
      const j = await res.json().catch(() => ({}))
      toast.error(j?.error || "Klasör taşınamadı.")
    }
  }

  const pinnedNotes = useMemo(
    () => (quickView === "trash" || quickView === "archived" ? [] : notes.filter((n) => n.isPinned)),
    [notes, quickView]
  )
  const regularNotes = useMemo(
    () => (quickView === "trash" || quickView === "archived" ? notes : notes.filter((n) => !n.isPinned)),
    [notes, quickView]
  )

  const userCandidates = useMemo(() => candidates.filter((c) => c.kind === "user"), [candidates])

  const hasActiveAdvancedFilters = Boolean(
    filterRecordType || filterAuthorId || filterVisibility || filterDateFrom || filterDateTo
  )

  const clearFilters = () => {
    setFilterRecordType("")
    setFilterAuthorId("")
    setFilterVisibility("")
    setFilterDateFrom("")
    setFilterDateTo("")
    setSelectedTagId(null)
    setPage(1)
  }

  const renderNoteCard = (note: ExtendedNoteDTO) => {
    const isSelected = activeNote?.id === note.id && !isNewMode
    const previewText = note.matchSnippet || htmlToPlainText(note.content).slice(0, 140)

    return (
      <div
        key={note.id}
        draggable={!note.isDeleted && Boolean(note.canEdit)}
        onDragStart={(e) => {
          e.dataTransfer.setData("application/x-sunum-note-id", note.id)
          e.dataTransfer.effectAllowed = "move"
        }}
        onClick={() => openNoteById(note.id)}
        className={`cursor-pointer rounded-[var(--radius-control)] border p-3 transition-all ${
          isSelected
            ? "border-[var(--brand)] bg-[var(--brand-soft)] shadow-xs"
            : "border-[var(--line)] bg-[var(--bg)] hover:border-[var(--brand-line)] hover:bg-[var(--page)]"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {note.isPinned && <Pin className="h-3.5 w-3.5 shrink-0 text-[var(--brand)]" />}
            {note.isConfidential && <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--bad)]" />}
            <h4 className="truncate text-xs font-bold text-[var(--text)]">
              <HighlightText text={note.title} query={searchQuery} />
            </h4>
          </div>
          <span className="shrink-0 text-[10px] text-[var(--text-muted)]">v{note.version}</span>
        </div>

        <p className="mt-1 text-xs text-[var(--text-2)] line-clamp-2">
          <HighlightText text={previewText} query={searchQuery} />
        </p>

        {note.matchedIn && note.matchedIn.length > 0 && searchQuery.trim() && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {note.matchedIn.map((field) => (
              <span
                key={field}
                className="rounded bg-[var(--warn-soft)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--warn)]"
              >
                Eşleşme: {MATCH_FIELD_LABELS[field] || field}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {note.linkedRecord && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-line)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--brand)]">
              <Link2 className="h-2.5 w-2.5" />
              <span className="max-w-36 truncate">
                {note.linkedRecord.typeLabel}: {note.linkedRecord.title}
              </span>
            </span>
          )}
          <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
            {note.folder?.name || "Genel"}
          </span>
          {note.tags?.slice(0, 3).map((t) => (
            <span
              key={t.id}
              className={`rounded-full border px-1.5 py-0.5 text-[10px] ${getTokenBadgeClass(t.colorToken)}`}
            >
              #{t.name}
            </span>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
          <span>{note.author?.fullName || "Kullanıcı"}</span>
          <div className="flex items-center gap-2">
            {(note.attachments?.length ?? 0) > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <Paperclip className="h-3 w-3" />
                {note.attachments!.length}
              </span>
            )}
            {note.isDeleted && typeof note.daysUntilPurge === "number" ? (
              <span className="font-semibold text-[var(--bad)]">
                {note.daysUntilPurge} gün sonra silinir
              </span>
            ) : (
              <span>{new Date(note.updatedAt).toLocaleDateString("tr-TR")}</span>
            )}
          </div>
        </div>
      </div>
    )
  }

  const editorReadOnly =
    Boolean(activeNote?.isDeleted) ||
    (!isNewMode && activeNote !== null && !activeNote.canEdit) ||
    (isNewMode && !canCreate)

  return (
    <div className="space-y-4">
      {/* Üst Başlık ve Aksiyon Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text)]">Notlar & Kurumsal Wiki</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Klasörlü bilgi tabanı, kayıt bağlantılı notlar, şablonlar, sürüm geçmişi ve paylaşım yönetimi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <>
              <button
                type="button"
                onClick={() => setShowTemplatePicker(true)}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] hover:bg-[var(--muted-bg)] transition-colors"
              >
                <BookTemplate className="h-4 w-4 text-[var(--brand)]" />
                Şablondan Oluştur
              </button>
              <button
                type="button"
                onClick={startNewNote}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] shadow-[var(--shadow-brand)] transition-colors"
              >
                <FilePlus2 className="h-4 w-4" />
                Yeni Not
              </button>
            </>
          )}
        </div>
      </div>

      {/* Çöp Kutusu Yönetim Şeridi */}
      {quickView === "trash" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--warn-soft)] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--warn)]">
            <Trash2 className="h-4 w-4 shrink-0" />
            <span>
              Çöp kutusundaki notlar <strong>{trashConfig?.trashRetentionDays ?? 30} gün</strong> saklanır; bu süre içinde geri yüklenebilir veya kalıcı silinebilir.
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canManageTrashConfig && (
              <div className="flex items-center gap-1.5">
                <label className="text-[11px] font-medium text-[var(--text-2)]">Saklama (gün):</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={retentionInput}
                  onChange={(e) => setRetentionInput(e.target.value)}
                  className="w-16 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                />
                <button
                  type="button"
                  onClick={handleSaveTrashRetention}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--muted-bg)]"
                >
                  Kaydet
                </button>
              </div>
            )}
            {canDelete && (
              <button
                type="button"
                disabled={purgingTrash}
                onClick={handlePurgeExpired}
                className="rounded-lg bg-[var(--bad)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                {purgingTrash ? "Temizleniyor…" : "Süresi Dolanları Kalıcı Sil"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* 3 Sütunlu Ana Çalışma Alanı */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start">
        {/* SOL SÜTUN: Klasör/Wiki Ağacı + Görünümler + Etiketler */}
        <div className="lg:col-span-3">
          <FolderTreeSidebar
            quickView={quickView}
            selectedFolderId={selectedFolderId}
            selectedTagId={selectedTagId}
            folders={folders}
            tags={tags}
            canCreate={canCreate}
            canDelete={canDelete}
            onSelectView={(v, fid) => {
              setQuickView(v)
              setSelectedFolderId(fid ?? null)
              setPage(1)
            }}
            onSelectTag={(tid) => {
              setSelectedTagId(tid)
              setPage(1)
            }}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onCreateTag={handleCreateTag}
            onDropNoteToFolder={handleDropNoteToFolder}
            onReparentFolder={handleReparentFolder}
          />
        </div>

        {/* ORTA SÜTUN: Gelişmiş Arama, Filtreler, Sabitlenenler ve Not Listesi */}
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-card)] lg:col-span-4">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPage(1)
                }}
                placeholder="Başlık, içerik, etiket, klasör, ek ara…"
                className="w-full rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--page)] pl-8 pr-7 py-2 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-2 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className={`inline-flex items-center gap-1 rounded-[var(--radius-control)] border px-2.5 py-2 text-xs font-medium transition-colors ${
                showFilters || hasActiveAdvancedFilters
                  ? "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
              }`}
              title="Gelişmiş filtreler"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
          </div>

          {showFilters && (
            <div className="rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--page)] p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                  <Filter className="h-3 w-3 text-[var(--brand)]" />
                  Gelişmiş Filtreler
                </span>
                {hasActiveAdvancedFilters && (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="text-[11px] text-[var(--brand)] hover:underline"
                  >
                    Temizle
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={filterRecordType}
                  onChange={(e) => {
                    setFilterRecordType(e.target.value)
                    setPage(1)
                  }}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                >
                  <option value="">Tüm Kayıt Türleri</option>
                  {LINKABLE_RECORD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {LINKABLE_RECORD_META[t].label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterAuthorId}
                  onChange={(e) => {
                    setFilterAuthorId(e.target.value)
                    setPage(1)
                  }}
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                >
                  <option value="">Tüm Yazarlar</option>
                  {userCandidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label}
                    </option>
                  ))}
                </select>
                <select
                  value={filterVisibility}
                  onChange={(e) => {
                    setFilterVisibility(e.target.value)
                    setPage(1)
                  }}
                  className="col-span-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs text-[var(--text)]"
                >
                  <option value="">Tüm Görünürlükler</option>
                  {(Object.keys(NOTE_VISIBILITY_LABELS) as NoteVisibility[]).map((v) => (
                    <option key={v} value={v}>
                      {NOTE_VISIBILITY_LABELS[v]}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={filterDateFrom}
                  onChange={(e) => {
                    setFilterDateFrom(e.target.value)
                    setPage(1)
                  }}
                  title="Başlangıç tarihi"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                />
                <input
                  type="date"
                  value={filterDateTo}
                  onChange={(e) => {
                    setFilterDateTo(e.target.value)
                    setPage(1)
                  }}
                  title="Bitiş tarihi"
                  className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)]"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between px-1 text-[11px] text-[var(--text-muted)]">
            <span>Toplam {totalNotes} not</span>
            <span>
              Sayfa {page} / {totalPages}
            </span>
          </div>

          {/* Liste Gövdesi */}
          <div className="max-h-[68vh] overflow-y-auto space-y-3 pr-0.5">
            {listLoading ? (
              <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                Notlar yükleniyor…
              </div>
            ) : listError ? (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--bad-soft)] p-4 text-center text-xs text-[var(--bad)]">
                {listError}
              </div>
            ) : notes.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <FileText className="mx-auto h-8 w-8 text-[var(--text-muted)] opacity-50" />
                <p className="text-xs font-medium text-[var(--text-2)]">
                  Bu görünümde eşleşen not bulunamadı.
                </p>
                {canCreate && quickView !== "trash" && (
                  <button
                    type="button"
                    onClick={startNewNote}
                    className="rounded-lg bg-[var(--brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
                  >
                    Yeni Not Oluştur
                  </button>
                )}
              </div>
            ) : (
              <>
                {pinnedNotes.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1 px-1 text-[11px] font-semibold text-[var(--brand)]">
                      <Pin className="h-3 w-3" />
                      Sabitlenmiş Notlar ({pinnedNotes.length})
                    </div>
                    {pinnedNotes.map(renderNoteCard)}
                  </div>
                )}

                {regularNotes.length > 0 && (
                  <div className="space-y-2">
                    {pinnedNotes.length > 0 && (
                      <div className="px-1 text-[11px] font-semibold text-[var(--text-muted)]">
                        Diğer Notlar ({regularNotes.length})
                      </div>
                    )}
                    {regularNotes.map(renderNoteCard)}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sayfalama */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-[var(--line-soft)] pt-2 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1 text-[var(--text-2)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> Önceki
              </button>
              <span className="text-[11px] text-[var(--text-muted)]">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2.5 py-1 text-[var(--text-2)] disabled:opacity-40"
              >
                Sonraki <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* SAĞ SÜTUN: Detay ve Zengin Metin Düzenleme Paneli */}
        <div className="flex flex-col gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)] lg:col-span-5">
          {!activeNote && !isNewMode ? (
            <div className="flex min-h-96 flex-col items-center justify-center gap-3 text-center">
              <FileText className="h-10 w-10 text-[var(--text-muted)] opacity-40" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--text)]">Bir not seçin veya yeni not oluşturun</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Zengin metin düzenleyici, sürüm geçmişi, paylaşım ve kayıt bağlantıları burada açılır.
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Eş Zamanlı Varlık (Presence) ve Arka Plan Güncelleme Uyarıları */}
              {activeEditors.length > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 text-xs text-[var(--brand)]">
                  <span className="h-2 w-2 rounded-full bg-[var(--ok-fill)] animate-pulse" />
                  <span>
                    Şu an{" "}
                    <strong>{activeEditors.map((e) => e.fullName).join(", ")}</strong>{" "}
                    bu notu görüntülüyor / düzenliyor
                  </span>
                </div>
              )}

              {remoteUpdateNotice && activeNote && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--warn-soft)] px-3 py-2 text-xs text-[var(--warn)]">
                  <span>
                    {remoteUpdateNotice.editorName || "Başka bir kullanıcı"} bu notu{" "}
                    <strong>v{remoteUpdateNotice.version}</strong> sürümüne güncelledi.
                  </span>
                  <button
                    type="button"
                    onClick={() => openNoteById(activeNote.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg)] px-2.5 py-1 text-xs font-semibold text-[var(--text)] border border-[var(--line)]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Yenile
                  </button>
                </div>
              )}

              {/* Çöp Kutusu Durum Şeridi */}
              {activeNote?.isDeleted && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--bad-soft)] px-3 py-2 text-xs text-[var(--bad)]">
                  <span>Bu not çöp kutusunda. Düzenlemek için geri yükleyin.</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRestoreFromTrash(activeNote.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg)] px-2.5 py-1 font-semibold text-[var(--ok)] border border-[var(--line)]"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Geri Yükle
                    </button>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handlePermanentDelete(activeNote.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bad)] px-2.5 py-1 font-semibold text-white"
                      >
                        <Trash2 className="h-3 w-3" />
                        Kalıcı Sil
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Başlık ve Üst Aksiyonlar */}
              <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line-soft)] pb-3">
                <input
                  type="text"
                  value={draftTitle}
                  disabled={editorReadOnly}
                  onChange={(e) => {
                    setDraftTitle(e.target.value)
                    setDirty(true)
                  }}
                  placeholder="Not başlığı…"
                  className="min-w-44 flex-1 bg-transparent text-lg font-bold text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none disabled:opacity-70"
                />

                <div className="flex flex-wrap items-center gap-1">
                  {!editorReadOnly && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftPinned((p) => !p)
                        setDirty(true)
                      }}
                      className={`rounded-lg p-1.5 transition-colors ${
                        draftPinned
                          ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                          : "text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
                      }`}
                      title={draftPinned ? "Sabitlemeyi kaldır" : "Notu sabitle"}
                    >
                      {draftPinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                    </button>
                  )}

                  {activeNote && !activeNote.isDeleted && (
                    <>
                      {/* Takipçi Popover */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={loadFollowers}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium ${
                            activeNote.isFollowing
                              ? "border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)]"
                              : "border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                          }`}
                          title="Takipçiler"
                        >
                          {activeNote.isFollowing ? (
                            <Bell className="h-3.5 w-3.5" />
                          ) : (
                            <BellOff className="h-3.5 w-3.5" />
                          )}
                          <span>{activeNote.followerCount ?? 0}</span>
                        </button>

                        {followersOpen && (
                          <div className="absolute right-0 top-full z-40 mt-1 w-64 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-modal)] space-y-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="inline-flex items-center gap-1 font-semibold text-[var(--text)]">
                                <Users className="h-3.5 w-3.5 text-[var(--brand)]" />
                                Takipçiler ({followers.length})
                              </span>
                              <button
                                type="button"
                                onClick={handleToggleFollow}
                                className="font-semibold text-[var(--brand)] hover:underline"
                              >
                                {activeNote.isFollowing ? "Takibi Bırak" : "Takip Et"}
                              </button>
                            </div>
                            <div className="max-h-40 overflow-y-auto divide-y divide-[var(--line-soft)]">
                              {followers.length === 0 ? (
                                <p className="py-2 text-[11px] text-[var(--text-muted)]">
                                  Henüz takipçi yok.
                                </p>
                              ) : (
                                followers.map((f) => (
                                  <div key={f.id} className="py-1.5 text-xs text-[var(--text-2)]">
                                    {f.user?.fullName || f.userId}
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowVersionModal(true)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1.5 text-xs text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                        title="Sürüm Geçmişi ve Fark"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>v{activeNote.version}</span>
                      </button>

                      {(activeNote.canShare || canShare) && (
                        <button
                          type="button"
                          onClick={() => setShowShareModal(true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] px-2 py-1.5 text-xs text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                          title="Paylaşım ve Gizlilik"
                        >
                          {activeNote.isConfidential ? (
                            <Lock className="h-3.5 w-3.5 text-[var(--bad)]" />
                          ) : (
                            <Share2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {canCreate && (
                        <button
                          type="button"
                          onClick={() => setShowSaveTemplateModal(true)}
                          className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                          title="Şablon Olarak Kaydet"
                        >
                          <BookTemplate className="h-3.5 w-3.5" />
                        </button>
                      )}

                      {activeNote.canEdit && (
                        <button
                          type="button"
                          onClick={handleArchiveToggle}
                          className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                          title={activeNote.isArchived ? "Arşivden çıkar" : "Arşivle"}
                        >
                          {activeNote.isArchived ? (
                            <ArchiveRestore className="h-3.5 w-3.5" />
                          ) : (
                            <Archive className="h-3.5 w-3.5" />
                          )}
                        </button>
                      )}

                      {activeNote.canDelete && (
                        <button
                          type="button"
                          onClick={handleSoftDelete}
                          className="rounded-lg border border-[var(--line)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                          title="Çöp kutusuna taşı"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              {/* Meta Alanları: Klasör, Bağlı Kayıt, Görünürlük & Etiketler */}
              <div className="space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={draftFolderId ?? ""}
                    disabled={editorReadOnly}
                    onChange={(e) => {
                      setDraftFolderId(e.target.value || null)
                      setDirty(true)
                    }}
                    className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] disabled:opacity-60"
                  >
                    <option value="">Klasör: Genel</option>
                    {flatFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  <RecordPickerControl
                    value={draftRecord}
                    onChange={(rec) => {
                      setDraftRecord(rec)
                      setDirty(true)
                    }}
                    disabled={editorReadOnly}
                  />

                  {isNewMode && (
                    <select
                      value={draftVisibility}
                      onChange={(e) => setDraftVisibility(e.target.value as NoteVisibility)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)]"
                    >
                      {(Object.keys(NOTE_VISIBILITY_LABELS) as NoteVisibility[]).map((v) => (
                        <option key={v} value={v}>
                          {NOTE_VISIBILITY_LABELS[v]}
                        </option>
                      ))}
                    </select>
                  )}

                  {activeNote && (
                    <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-[var(--muted-bg)] px-2.5 py-1 text-[11px] text-[var(--text-2)]">
                      {activeNote.isConfidential && <Lock className="h-3 w-3 text-[var(--bad)]" />}
                      {NOTE_VISIBILITY_LABELS[activeNote.visibility] || activeNote.visibility}
                    </span>
                  )}
                </div>

                {/* Etiket Seçici */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <TagIcon className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  {tags.map((t) => {
                    const selected = draftTagIds.includes(t.id)
                    if (editorReadOnly && !selected) return null
                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={editorReadOnly}
                        onClick={() => {
                          setDraftTagIds((prev) =>
                            prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                          )
                          setDirty(true)
                        }}
                        className={`rounded-full border px-2 py-0.5 text-[11px] transition-colors ${
                          selected
                            ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                            : "border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        #{t.name}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Yapay Zeka Not Özetle & Aksiyon Maddeleri (API/demo yoksa gizli) */}
              {activeNote && !activeNote.isDeleted && !editorReadOnly && (
                <NoteAiAssistBar
                  noteId={activeNote.id}
                  isConfidentialOrPrivate={Boolean(
                    draftConfidential || activeNote.isConfidential || draftVisibility === "private" || activeNote.visibility === "private"
                  )}
                  candidates={candidates}
                  onAppendSummaryToNote={(summaryHtml) => {
                    setDraftContent((prev) => `${prev}${summaryHtml}`)
                    setEditorRevisionKey(`${activeNote.id}:ai:${Date.now()}`)
                    setDirty(true)
                  }}
                  onTasksCreated={() => {
                    openNoteById(activeNote.id)
                    loadNotes()
                  }}
                />
              )}

              {/* Zengin Metin Editörü */}
              <RichNoteEditor
                value={draftContent}
                noteKey={editorRevisionKey}
                onChange={(html) => {
                  setDraftContent(html)
                  setDirty(true)
                }}
                readOnly={editorReadOnly}
                mentionCandidates={candidates}
                availableTags={tags}
                onAttachFile={handleAttachFile}
                onCreateTaskFromSelection={
                  activeNote && !activeNote.isDeleted && (isSuperAdmin || hasPermission("todos", "create"))
                    ? (selectedText) =>
                        setNoteToTaskState({
                          open: true,
                          mode: "single",
                          selectedText,
                          checklistItems: [],
                        })
                    : undefined
                }
                onConvertChecklistToTasks={
                  activeNote && !activeNote.isDeleted && (isSuperAdmin || hasPermission("todos", "create"))
                    ? (items) =>
                        setNoteToTaskState({
                          open: true,
                          mode: "checklist_bulk",
                          selectedText: "",
                          checklistItems: items,
                        })
                    : undefined
                }
              />

              {/* Bu Nottan Üretilen Görevler (İki Yönlü Bağ Rozetleri) */}
              {activeNote && (activeNote.spawnedTodos?.length ?? 0) > 0 && (
                <div className="rounded-[var(--radius-control)] border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[var(--brand)]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckSquare className="h-3.5 w-3.5" />
                      Bu Nottan Üretilen Görevler ({activeNote.spawnedTodos!.length})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeNote.spawnedTodos!.map((st) => (
                      <Link
                        key={st.id}
                        href={`/dashboard/todos?id=${encodeURIComponent(st.id)}`}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          st.isClosed
                            ? "border-[var(--line)] bg-[var(--ok-soft)] text-[var(--ok)] line-through"
                            : "border-[var(--brand-line)] bg-[var(--bg)] text-[var(--text)] hover:border-[var(--brand)]"
                        }`}
                      >
                        <span className="max-w-44 truncate">{st.title}</span>
                        <span className="rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)] no-underline">
                          {st.status}
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Ek Dosya Listesi */}
              {activeNote && (activeNote.attachments?.length ?? 0) > 0 && (
                <div className="rounded-[var(--radius-control)] border border-[var(--line-soft)] bg-[var(--page)] p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text)]">
                    <Paperclip className="h-3.5 w-3.5 text-[var(--brand)]" />
                    Ek Dosyalar ({activeNote.attachments!.length})
                  </div>
                  <div className="divide-y divide-[var(--line-soft)]">
                    {activeNote.attachments!.map((att) => (
                      <div key={att.id} className="flex items-center justify-between gap-2 py-1.5 text-xs">
                        <a
                          href={att.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-w-0 items-center gap-1.5 text-[var(--brand)] hover:underline"
                        >
                          <Download className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{att.fileName}</span>
                          {att.fileSize ? (
                            <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                              ({formatFileSizeTr(att.fileSize)})
                            </span>
                          ) : null}
                        </a>
                        {!editorReadOnly && (
                          <button
                            type="button"
                            onClick={() => handleRemoveAttachment(att.id)}
                            className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                            title="Eki kaldır"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Alt Kayıt Çubuğu */}
              {!editorReadOnly && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line-soft)] pt-3">
                  {!isNewMode ? (
                    <input
                      type="text"
                      value={changeSummary}
                      onChange={(e) => setChangeSummary(e.target.value)}
                      placeholder="Sürüm değişiklik özeti (isteğe bağlı)…"
                      className="min-w-44 flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                    />
                  ) : (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Kaydedildiğinde v1 sürümü ve #etiket / @bahsetme bağlantıları otomatik işlenir.
                    </span>
                  )}

                  <div className="flex items-center gap-2">
                    {activeNote && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                        <Clock className="h-3 w-3" />
                        {new Date(activeNote.updatedAt).toLocaleTimeString("tr-TR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={saving || !draftTitle.trim()}
                      onClick={() => handleSave(false)}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                    >
                      <Save className="h-3.5 w-3.5" />
                      {saving ? "Kaydediliyor…" : isNewMode ? "Notu Oluştur" : "Değişiklikleri Kaydet"}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Modallar */}
      <NoteVersionHistoryModal
        open={showVersionModal}
        noteId={activeNote?.id ?? null}
        canEdit={Boolean(activeNote?.canEdit && canUpdate)}
        onRestored={(restored) => {
          bindNoteToDraft(restored)
          loadNotes()
        }}
        onClose={() => setShowVersionModal(false)}
      />

      <NoteShareModal
        open={showShareModal}
        note={activeNote}
        candidates={candidates}
        onUpdated={(updated) => {
          setActiveNote(updated)
          setDraftVisibility(updated.visibility)
          setDraftConfidential(Boolean(updated.isConfidential))
          loadNotes()
        }}
        onClose={() => setShowShareModal(false)}
      />

      <TemplatePickerModal
        open={showTemplatePicker}
        currentUserFullName={session?.user?.fullName || ""}
        defaultFolderId={quickView === "folder" ? selectedFolderId : null}
        initialRecord={draftRecord}
        onNoteCreated={(created) => {
          bindNoteToDraft(created)
          loadNotes()
          loadMeta()
        }}
        onClose={() => setShowTemplatePicker(false)}
      />

      <SaveAsTemplateModal
        open={showSaveTemplateModal}
        initialTitle={draftTitle}
        initialContent={draftContent}
        canPublishShared={canPublishSharedTemplate}
        defaultFolderId={draftFolderId}
        onSaved={loadMeta}
        onClose={() => setShowSaveTemplateModal(false)}
      />

      <NoteToTaskModal
        open={noteToTaskState.open}
        mode={noteToTaskState.mode}
        note={activeNote}
        initialSelectedText={noteToTaskState.selectedText}
        initialChecklistItems={noteToTaskState.checklistItems}
        candidates={candidates}
        onCreated={() => {
          if (activeNote) openNoteById(activeNote.id)
        }}
        onClose={() =>
          setNoteToTaskState({ open: false, mode: "single", selectedText: "", checklistItems: [] })
        }
      />

      <NoteConflictModal
        open={Boolean(conflictServerNote)}
        localTitle={draftTitle}
        localContent={draftContent}
        localVersion={activeNote?.version ?? 1}
        serverNote={conflictServerNote}
        onUseServer={() => {
          if (activeNote) openNoteById(activeNote.id)
          setConflictServerNote(null)
        }}
        onMergeBoth={() => {
          if (!conflictServerNote || !activeNote) return
          const mergedHtml = `${conflictServerNote.content}<hr /><p><strong>— Birleştirilen Yerel Düzenleme —</strong></p>${draftContent}`
          setActiveNote({ ...activeNote, version: conflictServerNote.version })
          setDraftContent(mergedHtml)
          setEditorRevisionKey(`merged:${activeNote.id}:${Date.now()}`)
          setChangeSummary(`v${conflictServerNote.version} ile yerel düzenleme birleştirildi`)
          setConflictServerNote(null)
          toast.info("İki sürüm editörde birleştirildi; kontrol edip kaydedebilirsiniz.")
        }}
        onOverwriteServer={() => {
          setConflictServerNote(null)
          handleSave(true)
        }}
        onClose={() => setConflictServerNote(null)}
      />
    </div>
  )
}
