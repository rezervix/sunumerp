"use client"

/**
 * ERP Geneli Hızlı Erişim Çekmecesi (`NotesTasksQuickDrawer`)
 *
 * - Mevcut `app/dashboard/layout.tsx` içerisine TEK bileşen olarak yerleştirilir;
 *   tüm `/dashboard/*` ekranlarında sağdan açılır, mevcut bileşenlerin davranışını bozmaz.
 * - Alt tabanlı özelleştirilebilir klavye kısayollarını (Alt+K, Alt+N, Alt+G, Alt+/, ?) dinler.
 * - Açık olan sayfanın kaydını (`pageContextBridge` veya pathname) otomatik bağlam alır;
 *   oluşturulan yeni not ve görevler doğrudan o kayda bağlanır.
 * - Birleşik arama kutusu (ayrı Notlar & Görevler grupları, yetki süzmeli), bana atanan /
 *   bugünkü görevler, son notlar ve okunmamış @mention'ları tek panelde sunar.
 */

import React, { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import {
  LINKABLE_RECORD_META,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from "@/lib/notes-tasks/constants"
import {
  getActiveRecordContext,
  inferRecordTypeFromPathname,
  subscribeActiveRecordContext,
  type ActivePageRecordContext,
} from "@/lib/notes-tasks/pageContextBridge"
import {
  DEFAULT_NOTES_TASKS_SHORTCUTS,
  matchesShortcutEvent,
  mergeShortcutPrefs,
  type NotesTasksShortcutMap,
} from "@/lib/notes-tasks/shortcutConfig"
import type {
  AiNaturalQueryOutput,
  LinkableRecordType,
  NotesTasksOverviewHubDTO,
  ResolvedRecordSummary,
  TaskPriority,
  UnifiedSearchResultDTO,
} from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  AtSign,
  CheckCircleIcon,
  CheckSquare,
  FileText,
  Plus,
  Search,
  SettingsIcon,
  X,
  ZapIcon,
} from "@/components/tasks-workspace/TaskIcons"
import { AiConsentModal } from "./AiConsentModal"
import { ShortcutHelpModal } from "./ShortcutHelpModal"
import { useAiAvailability } from "./useAiAvailability"

const SHORTCUT_CACHE_KEY = "sunum_erp_notes_tasks_shortcuts_v1"

type DrawerTab = "overview" | "new_note" | "new_task" | "search"

export function NotesTasksQuickDrawer() {
  const pathname = usePathname()
  const { session, hasPermission, isSuperAdmin } = useAuth()

  const canReadNotes = isSuperAdmin || hasPermission("notes", "read")
  const canCreateNotes = isSuperAdmin || hasPermission("notes", "create")
  const canReadTodos = isSuperAdmin || hasPermission("todos", "read")
  const canCreateTodos = isSuperAdmin || hasPermission("todos", "create")

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<DrawerTab>("overview")
  const [helpOpen, setHelpOpen] = useState(false)
  const [shortcuts, setShortcuts] = useState<NotesTasksShortcutMap>(DEFAULT_NOTES_TASKS_SHORTCUTS)

  // Aktif sayfa kayıt bağlamı
  const [pageContext, setPageContext] = useState<ActivePageRecordContext | null>(null)
  const [bindContext, setBindContext] = useState(true)
  const [fallbackRecord, setFallbackRecord] = useState<ResolvedRecordSummary | null>(null)

  // Özet verileri
  const [overview, setOverview] = useState<NotesTasksOverviewHubDTO | null>(null)
  const [loadingOverview, setLoadingOverview] = useState(false)

  // Birleşik arama & Faz 6 Doğal Dilde Sorgu ("Ara / Sor")
  const [searchQ, setSearchQ] = useState("")
  const [searchRes, setSearchRes] = useState<UnifiedSearchResultDTO | null>(null)
  const [searching, setSearching] = useState(false)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const { status: aiStatus, showAiButtons, isDemoEnv, acceptConsent } = useAiAvailability()
  const [searchMode, setSearchMode] = useState<"search" | "ask">("search")
  const [aiQuestion, setAiQuestion] = useState("")
  const [aiQueryLoading, setAiQueryLoading] = useState(false)
  const [aiQueryResult, setAiQueryResult] = useState<AiNaturalQueryOutput | null>(null)
  const [aiConsentOpen, setAiConsentOpen] = useState(false)

  const runAiNaturalQuery = async (customQuestion?: string) => {
    const q = (customQuestion ?? aiQuestion).trim()
    if (!q) return
    if (customQuestion) setAiQuestion(customQuestion)
    setAiQueryLoading(true)
    try {
      const res = await fetch("/api/notes-tasks/ai/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: "nl_query", question: q }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.status === 428 && json?.code === "CONSENT_REQUIRED") {
        setAiConsentOpen(true)
        return
      }
      if (!res.ok) {
        toast.error(json?.error || "Sorgu çalıştırılamadı.")
        return
      }
      setAiQueryResult(json as AiNaturalQueryOutput)
    } catch {
      toast.error("Yapay zeka sorgu servisine ulaşılamadı.")
    } finally {
      setAiQueryLoading(false)
    }
  }

  // Hızlı yeni not formu
  const [noteTitle, setNoteTitle] = useState("")
  const [noteContent, setNoteContent] = useState("")
  const [savingNote, setSavingNote] = useState(false)

  // Hızlı yeni görev formu
  const [taskTitle, setTaskTitle] = useState("")
  const [taskPriority, setTaskPriority] = useState<TaskPriority>("medium")
  const [taskDueDate, setTaskDueDate] = useState("2026-12-10")
  const [savingTask, setSavingTask] = useState(false)

  // Kısayol tercihlerini yükle (önbellek + sunucu DB)
  useEffect(() => {
    if (!session) return
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(SHORTCUT_CACHE_KEY)
        if (cached) setShortcuts(mergeShortcutPrefs(JSON.parse(cached)))
      } catch {
        // ignore
      }
    }
    fetch("/api/notes-tasks/preferences")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json?.shortcuts) {
          const merged = mergeShortcutPrefs(json.shortcuts)
          setShortcuts(merged)
          if (typeof window !== "undefined") {
            window.localStorage.setItem(SHORTCUT_CACHE_KEY, JSON.stringify(merged))
          }
        }
      })
      .catch(() => {})
  }, [session])

  // Sayfa bağlam köprüsünü dinle + pathname tabanlı otomatik tür çıkarımı
  useEffect(() => {
    setPageContext(getActiveRecordContext())
    return subscribeActiveRecordContext((ctx) => {
      setPageContext(ctx)
      if (ctx) setBindContext(true)
    })
  }, [])

  useEffect(() => {
    const inferred = inferRecordTypeFromPathname(pathname)
    if (!inferred || pageContext?.recordId) {
      setFallbackRecord(null)
      return
    }
    let cancelled = false
    fetch(`/api/notes-tasks/records/picker?type=${encodeURIComponent(inferred.recordType)}&take=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && Array.isArray(json?.data) && json.data.length > 0) {
          setFallbackRecord(json.data[0])
        } else if (!cancelled) {
          setFallbackRecord(null)
        }
      })
      .catch(() => {
        if (!cancelled) setFallbackRecord(null)
      })
    return () => {
      cancelled = true
    }
  }, [pathname, pageContext?.recordId])

  const effectiveContext: { recordType: LinkableRecordType; recordId: string; label: string } | null =
    pageContext?.recordId
      ? {
          recordType: pageContext.recordType,
          recordId: pageContext.recordId,
          label: pageContext.recordLabel || pageContext.recordId,
        }
      : fallbackRecord
        ? {
            recordType: fallbackRecord.recordType,
            recordId: fallbackRecord.recordId,
            label: `${fallbackRecord.code ? `${fallbackRecord.code} — ` : ""}${fallbackRecord.title}`,
          }
        : null

  const loadOverview = useCallback(async () => {
    if (!session || (!canReadNotes && !canReadTodos)) return
    setLoadingOverview(true)
    try {
      const res = await fetch("/api/notes-tasks/overview")
      if (res.ok) {
        setOverview(await res.json())
      }
    } finally {
      setLoadingOverview(false)
    }
  }, [session, canReadNotes, canReadTodos])

  useEffect(() => {
    if (open) loadOverview()
  }, [open, loadOverview])

  // Birleşik arama (debounced)
  useEffect(() => {
    if (!open || !searchQ.trim()) {
      setSearchRes(null)
      return
    }
    const t = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/notes-tasks/search?q=${encodeURIComponent(searchQ.trim())}&limit=8`)
        if (res.ok) setSearchRes(await res.json())
      } finally {
        setSearching(false)
      }
    }, 200)
    return () => clearTimeout(t)
  }, [open, searchQ])

  // Global Alt tabanlı klavye kısayol dinleyicisi
  useEffect(() => {
    if (!session || (!canReadNotes && !canReadTodos)) return
    const onKeyDown = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null
      const inEditable =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)

      if (ev.key === "Escape" && open) {
        setOpen(false)
        return
      }

      if (matchesShortcutEvent(ev, shortcuts.open_help)) {
        if (inEditable) return
        ev.preventDefault()
        setHelpOpen((h) => !h)
        return
      }
      if (matchesShortcutEvent(ev, shortcuts.toggle_drawer)) {
        ev.preventDefault()
        setOpen((o) => !o)
        return
      }
      if (matchesShortcutEvent(ev, shortcuts.new_note) && canCreateNotes) {
        ev.preventDefault()
        setOpen(true)
        setTab("new_note")
        return
      }
      if (matchesShortcutEvent(ev, shortcuts.new_task) && canCreateTodos) {
        ev.preventDefault()
        setOpen(true)
        setTab("new_task")
        return
      }
      if (matchesShortcutEvent(ev, shortcuts.focus_search)) {
        ev.preventDefault()
        setOpen(true)
        setTab("search")
        setTimeout(() => searchInputRef.current?.focus(), 60)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [session, canReadNotes, canReadTodos, canCreateNotes, canCreateTodos, shortcuts, open])

  const handleSaveShortcuts = async (next: NotesTasksShortcutMap) => {
    setShortcuts(next)
    if (typeof window !== "undefined") {
      window.localStorage.setItem(SHORTCUT_CACHE_KEY, JSON.stringify(next))
    }
    await fetch("/api/notes-tasks/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortcuts: next }),
    })
  }

  const handleCreateQuickNote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!noteTitle.trim()) {
      toast.error("Not başlığı zorunludur.")
      return
    }
    setSavingNote(true)
    try {
      const ctxToBind = bindContext ? effectiveContext : null
      const res = await fetch("/api/notes/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: noteTitle.trim(),
          content: noteContent.trim() ? `<p>${noteContent.trim()}</p>` : "<p></p>",
          recordType: ctxToBind?.recordType ?? null,
          recordId: ctxToBind?.recordId ?? null,
          visibility: "workspace",
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Not oluşturulamadı.")
        return
      }
      toast.success(
        ctxToBind
          ? `Not oluşturuldu ve "${ctxToBind.label}" kaydına bağlandı.`
          : "Hızlı not oluşturuldu."
      )
      setNoteTitle("")
      setNoteContent("")
      setTab("overview")
      loadOverview()
    } finally {
      setSavingNote(false)
    }
  }

  const handleCreateQuickTask = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!taskTitle.trim()) {
      toast.error("Görev başlığı zorunludur.")
      return
    }
    setSavingTask(true)
    try {
      const ctxToBind = bindContext ? effectiveContext : null
      const res = await fetch("/api/todos/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: taskTitle.trim(),
          priority: taskPriority,
          dueDate: taskDueDate ? `${taskDueDate}T17:00:00.000Z` : null,
          recordType: ctxToBind?.recordType ?? null,
          recordId: ctxToBind?.recordId ?? null,
          visibility: "workspace",
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Görev oluşturulamadı.")
        return
      }
      toast.success(
        ctxToBind
          ? `Görev oluşturuldu ve "${ctxToBind.label}" kaydına bağlandı.`
          : "Hızlı görev oluşturuldu."
      )
      setTaskTitle("")
      setTab("overview")
      loadOverview()
    } finally {
      setSavingTask(false)
    }
  }

  const handleQuickCompleteTask = async (todoId: string) => {
    const res = await fetch(`/api/todos/workspace/${encodeURIComponent(todoId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "completed" }),
    })
    if (res.ok) {
      toast.success("Görev tamamlandı.")
      loadOverview()
    } else {
      const json = await res.json().catch(() => ({}))
      toast.error(json?.error || "Görev tamamlanamadı.")
    }
  }

  if (!session || (!canReadNotes && !canReadTodos)) return null

  return (
    <>
      {/* Sağ Kenar Yüzen Hızlı Çekmece Tetikleyici (mevcut KuscuChat/SupportWidget'la çakışmaz — dikey ortada) */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title={`Notlar & Görevler Hızlı Çekmece (${shortcuts.toggle_drawer})`}
        aria-label="Notlar ve Görevler Hızlı Çekmecesini Aç"
        className="fixed right-0 top-1/2 z-40 -translate-y-1/2 flex flex-col items-center gap-1 rounded-l-xl border border-r-0 border-[var(--brand-line)] bg-[var(--bg)] px-2 py-3 text-[var(--brand)] shadow-[var(--shadow-card)] hover:bg-[var(--brand-soft)] transition-colors"
      >
        <CheckSquare className="h-4 w-4" />
        <span className="text-[10px] font-bold tracking-tight [writing-mode:vertical-rl]">
          Not & Görev
        </span>
      </button>

      {/* Sağdan Açılan Hızlı Erişim Çekmecesi */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/25">
          <div className="flex h-full w-full max-w-md flex-col border-l border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
            {/* Üst Başlık */}
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-4 py-3">
              <div>
                <h2 className="text-sm font-bold text-[var(--text)]">Hızlı Notlar & Görevler</h2>
                <p className="text-[10px] text-[var(--text-muted)]">
                  {shortcuts.toggle_drawer} çekmece · {shortcuts.new_note} not · {shortcuts.new_task} görev · {shortcuts.open_help} yardım
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setHelpOpen(true)}
                  title="Klavye Kısayolları (?)"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)] hover:text-[var(--brand)]"
                >
                  <SettingsIcon className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Çekmeceyi kapat"
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Aktif Sayfa Kayıt Bağlamı Bandı */}
            {effectiveContext && (
              <div className="flex items-center justify-between gap-2 border-b border-[var(--brand-line)] bg-[var(--brand-soft)] px-4 py-2 text-[11px] text-[var(--brand)]">
                <div className="min-w-0 truncate">
                  <span className="font-semibold">
                    {LINKABLE_RECORD_META[effectiveContext.recordType]?.label || effectiveContext.recordType}:
                  </span>{" "}
                  <span>{effectiveContext.label}</span>
                </div>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1 font-semibold">
                  <input
                    type="checkbox"
                    checked={bindContext}
                    onChange={(e) => setBindContext(e.target.checked)}
                    className="accent-[var(--brand)]"
                  />
                  Bağla
                </label>
              </div>
            )}

            {/* Hızlı Arama + Sekme Seçici */}
            <div className="border-b border-[var(--line-soft)] p-3 space-y-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQ}
                  onFocus={() => setTab("search")}
                  onChange={(e) => {
                    setSearchQ(e.target.value)
                    if (e.target.value.trim()) setTab("search")
                  }}
                  placeholder={`Not ve görevlerde birleşik ara (${shortcuts.focus_search})…`}
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] pl-8 pr-3 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-4 gap-1 text-[11px]">
                {[
                  { k: "overview" as const, label: "Özet" },
                  { k: "new_note" as const, label: "+ Not", disabled: !canCreateNotes },
                  { k: "new_task" as const, label: "+ Görev", disabled: !canCreateTodos },
                  { k: "search" as const, label: "Arama" },
                ].map((tb) => (
                  <button
                    key={tb.k}
                    type="button"
                    disabled={tb.disabled}
                    onClick={() => setTab(tb.k)}
                    className={`rounded-lg py-1.5 font-semibold transition-colors disabled:opacity-40 ${
                      tab === tb.k
                        ? "bg-[var(--brand)] text-white"
                        : "bg-[var(--page)] text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Gövde */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {tab === "new_note" ? (
                <form onSubmit={handleCreateQuickNote} className="space-y-3">
                  <div className="font-bold text-[var(--text)]">Hızlı Yeni Not</div>
                  <input
                    type="text"
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Not başlığı *"
                    autoFocus
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                  <textarea
                    rows={5}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Not içeriği… (@kullanıcı veya #etiket ekleyebilirsiniz)"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                  <button
                    type="submit"
                    disabled={savingNote}
                    className="w-full rounded-lg bg-[var(--brand)] py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    {savingNote ? "Kaydediliyor…" : "Notu Kaydet"}
                  </button>
                </form>
              ) : tab === "new_task" ? (
                <form onSubmit={handleCreateQuickTask} className="space-y-3">
                  <div className="font-bold text-[var(--text)]">Hızlı Yeni Görev</div>
                  <input
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="Görev başlığı *"
                    autoFocus
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--text-muted)]">Öncelik</span>
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs"
                      >
                        {TASK_PRIORITIES.map((p) => (
                          <option key={p} value={p}>
                            {TASK_PRIORITY_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] text-[var(--text-muted)]">Termin</span>
                      <input
                        type="date"
                        value={taskDueDate}
                        onChange={(e) => setTaskDueDate(e.target.value)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2 text-xs"
                      />
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={savingTask}
                    className="w-full rounded-lg bg-[var(--brand)] py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    {savingTask ? "Kaydediliyor…" : "Görevi Oluştur"}
                  </button>
                </form>
              ) : tab === "search" ? (
                <div className="space-y-4">
                  {/* Ara / Sor (AI) Mod Seçici — API/demo yoksa Sor (AI) gizli */}
                  {showAiButtons && (
                    <div className="inline-flex w-full rounded-lg border border-[var(--line)] bg-[var(--page)] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => setSearchMode("search")}
                        className={`flex-1 rounded-md py-1.5 font-semibold transition-colors ${
                          searchMode === "search"
                            ? "bg-[var(--brand)] text-white"
                            : "text-[var(--text-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        Klasik Arama
                      </button>
                      <button
                        type="button"
                        onClick={() => setSearchMode("ask")}
                        className={`inline-flex flex-1 items-center justify-center gap-1 rounded-md py-1.5 font-semibold transition-colors ${
                          searchMode === "ask"
                            ? "bg-[var(--brand)] text-white"
                            : "text-[var(--text-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        <ZapIcon className="h-3 w-3" />
                        Doğal Dilde Sor (AI)
                      </button>
                    </div>
                  )}

                  {showAiButtons && searchMode === "ask" ? (
                    <div className="space-y-3">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          runAiNaturalQuery()
                        }}
                        className="flex gap-1.5"
                      >
                        <input
                          type="text"
                          value={aiQuestion}
                          onChange={(e) => setAiQuestion(e.target.value)}
                          placeholder="Örn: Geciken görevlerim neler?"
                          className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={aiQueryLoading || !aiQuestion.trim()}
                          className="rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                        >
                          {aiQueryLoading ? "…" : "Sor"}
                        </button>
                      </form>

                      <div className="flex flex-wrap gap-1">
                        {[
                          "Geciken görevlerim neler?",
                          "Bu ay en çok görev bende hangi müşteri?",
                          "Yaklaşan görevlerim",
                          "Bekleyen veya bağımlı işlerim",
                        ].map((example) => (
                          <button
                            key={example}
                            type="button"
                            onClick={() => runAiNaturalQuery(example)}
                            className="rounded-full border border-[var(--line)] bg-[var(--page)] px-2 py-0.5 text-[10px] text-[var(--text-2)] hover:border-[var(--brand)] hover:text-[var(--brand)]"
                          >
                            {example}
                          </button>
                        ))}
                      </div>

                      <p className="text-[10px] text-[var(--text-muted)]">
                        Yalnızca önceden tanımlı, yetki denetimli salt-okunur sorgu araçları kullanılır.
                      </p>

                      {aiQueryLoading ? (
                        <div className="py-8 text-center text-[var(--text-muted)]">Yanıt hazırlanıyor…</div>
                      ) : aiQueryResult ? (
                        <div className="space-y-2.5 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] p-3">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <span className="rounded-full border border-[var(--brand-line)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                              Araç: {aiQueryResult.toolLabel}
                            </span>
                            {aiQueryResult.isDemoSample && isDemoEnv && (
                              <span className="rounded-full border border-[var(--brand-line)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                                Örnek çıktı
                              </span>
                            )}
                          </div>
                          <p className="rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] p-2.5 text-xs text-[var(--text)] leading-relaxed">
                            {aiQueryResult.answer}
                          </p>
                          {aiQueryResult.items.length > 0 && (
                            <div className="space-y-1.5">
                              {aiQueryResult.items.map((item) => (
                                <Link
                                  key={`${item.kind}-${item.id}`}
                                  href={item.href}
                                  onClick={() => setOpen(false)}
                                  className="block rounded-lg border border-[var(--line-soft)] bg-[var(--bg)] p-2 hover:border-[var(--brand)]"
                                >
                                  <div className="font-semibold text-[var(--text)]">{item.title}</div>
                                  {item.subtitle && (
                                    <div className="text-[10px] text-[var(--text-muted)]">{item.subtitle}</div>
                                  )}
                                </Link>
                              ))}
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : !searchQ.trim() ? (
                    <div className="py-10 text-center text-[var(--text-muted)]">
                      Notlar ve görevlerde aramak için yukarıya en az bir kelime yazın.
                    </div>
                  ) : searching ? (
                    <div className="py-10 text-center text-[var(--text-muted)]">Aranıyor…</div>
                  ) : !searchRes || searchRes.total === 0 ? (
                    <div className="py-10 text-center text-[var(--text-muted)]">
                      &ldquo;{searchQ}&rdquo; ile eşleşen erişilebilir not veya görev bulunamadı.
                    </div>
                  ) : (
                    <>
                      {/* Notlar Sonuç Grubu */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-muted)] uppercase">
                          <FileText className="h-3.5 w-3.5 text-[var(--brand)]" />
                          Notlar ({searchRes.notes.length})
                        </div>
                        {searchRes.notes.length === 0 ? (
                          <p className="text-[11px] text-[var(--text-muted)]">Eşleşen not yok.</p>
                        ) : (
                          searchRes.notes.map((n) => (
                            <Link
                              key={n.id}
                              href={n.href}
                              onClick={() => setOpen(false)}
                              className="block rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 hover:border-[var(--brand)]"
                            >
                              <div className="font-semibold text-[var(--text)]">{n.title}</div>
                              {n.snippet && (
                                <div className="mt-0.5 line-clamp-2 text-[11px] text-[var(--text-muted)]">
                                  {n.snippet}
                                </div>
                              )}
                              {n.linkedRecord && (
                                <div className="mt-1 text-[10px] font-medium text-[var(--brand)]">
                                  Bağlı Kayıt: {n.linkedRecord.code || n.linkedRecord.title}
                                </div>
                              )}
                            </Link>
                          ))
                        )}
                      </div>

                      {/* Görevler Sonuç Grubu */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-muted)] uppercase">
                          <CheckSquare className="h-3.5 w-3.5 text-[var(--brand)]" />
                          Görevler ({searchRes.todos.length})
                        </div>
                        {searchRes.todos.length === 0 ? (
                          <p className="text-[11px] text-[var(--text-muted)]">Eşleşen görev yok.</p>
                        ) : (
                          searchRes.todos.map((t) => (
                            <Link
                              key={t.id}
                              href={t.href}
                              onClick={() => setOpen(false)}
                              className="block rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5 hover:border-[var(--brand)]"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--text)]">{t.title}</span>
                                <span className="shrink-0 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px]">
                                  {t.statusLabel}
                                </span>
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
                                {t.assigneeName && <span>{t.assigneeName}</span>}
                                {t.dueDate && (
                                  <span className={t.isOverdue ? "font-semibold text-[var(--bad)]" : ""}>
                                    Vade: {t.dueDate.slice(0, 10)}
                                  </span>
                                )}
                                {t.linkedRecord && (
                                  <span className="text-[var(--brand)]">
                                    · {t.linkedRecord.code || t.linkedRecord.title}
                                  </span>
                                )}
                              </div>
                            </Link>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              ) : loadingOverview ? (
                <div className="py-12 text-center text-[var(--text-muted)]">Yükleniyor…</div>
              ) : (
                /* Özet Sekmesi: Bana Atanan / Bugün + Son Notlar + Mentionlar */
                <div className="space-y-4">
                  {/* Bana Atanan & Bugünkü Görevler */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[var(--text)]">
                        Bana Atanan & Bugünkü Görevler ({overview?.assignedToMe.length ?? 0})
                      </span>
                      <Link
                        href="/dashboard/todos"
                        onClick={() => setOpen(false)}
                        className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                      >
                        Tümünü Aç →
                      </Link>
                    </div>
                    {!overview || overview.assignedToMe.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[var(--line)] p-3 text-center text-[11px] text-[var(--text-muted)]">
                        Üzerinizde açık görev bulunmuyor.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {overview.assignedToMe.slice(0, 6).map((t) => (
                          <div
                            key={t.id}
                            className="flex items-start justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleQuickCompleteTask(t.id)}
                              title="Tamamlandı olarak işaretle"
                              className="mt-0.5 text-[var(--text-muted)] hover:text-[var(--ok)]"
                            >
                              <CheckCircleIcon className="h-4 w-4" />
                            </button>
                            <Link
                              href={`/dashboard/todos?id=${t.id}`}
                              onClick={() => setOpen(false)}
                              className="min-w-0 flex-1"
                            >
                              <div className="truncate font-semibold text-[var(--text)] hover:text-[var(--brand)]">
                                {t.title}
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                                {t.isOverdue && (
                                  <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--bad)]">
                                    <AlertTriangle className="h-3 w-3" /> Gecikmiş
                                  </span>
                                )}
                                {t.dueDate && <span>Vade: {t.dueDate.slice(0, 10)}</span>}
                              </div>
                            </Link>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Son Notlar */}
                  {canReadNotes && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[var(--text)]">Son Notlar</span>
                        <Link
                          href="/dashboard/notes"
                          onClick={() => setOpen(false)}
                          className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
                        >
                          Notlar →
                        </Link>
                      </div>
                      <div className="space-y-1">
                        {(overview?.recentNotes ?? []).slice(0, 4).map((n) => (
                          <Link
                            key={n.id}
                            href={`/dashboard/notes?id=${n.id}`}
                            onClick={() => setOpen(false)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] px-2.5 py-2 hover:border-[var(--brand)]"
                          >
                            <span className="truncate font-medium text-[var(--text)]">{n.title}</span>
                            <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                              {n.updatedAt.slice(5, 10)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* @Mention'lar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-[var(--text)]">
                      <AtSign className="h-3.5 w-3.5 text-[var(--brand)]" />
                      Bahsetmeler ({overview?.mentions.length ?? 0})
                    </div>
                    {!overview || overview.mentions.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)]">Okunmamış bahsetme yok.</p>
                    ) : (
                      <div className="space-y-1">
                        {overview.mentions.slice(0, 4).map((m) => (
                          <Link
                            key={m.id}
                            href={
                              m.sourceType === "note"
                                ? `/dashboard/notes?id=${m.sourceId}`
                                : `/dashboard/todos`
                            }
                            onClick={() => setOpen(false)}
                            className="block rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-2 hover:border-[var(--brand)]"
                          >
                            <div className="line-clamp-2 text-[11px] text-[var(--text-2)]">
                              {m.excerpt || "Sizden bahsedildi."}
                            </div>
                            <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                              {m.author?.fullName || "Kullanıcı"} · {m.createdAt.slice(0, 10)}
                            </div>
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Alt Kısayol Çubuğu */}
            <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--page)] px-4 py-2 text-[11px]">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="font-semibold text-[var(--text-2)] hover:text-[var(--brand)]"
              >
                Klavye Kısayolları ({shortcuts.open_help})
              </button>
              <div className="flex items-center gap-3">
                <Link
                  href="/dashboard/notes"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-[var(--brand)] hover:underline"
                >
                  Notlar
                </Link>
                <Link
                  href="/dashboard/todos?tab=overview"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-[var(--brand)] hover:underline"
                >
                  Genel Bakış
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <ShortcutHelpModal
        open={helpOpen}
        shortcuts={shortcuts}
        onSave={handleSaveShortcuts}
        onClose={() => setHelpOpen(false)}
      />

      <AiConsentModal
        open={aiConsentOpen}
        consentText={aiStatus?.consentTextTemplate || ""}
        consentVersion={aiStatus?.consentVersion || "v1"}
        onAccept={async () => {
          const ok = await acceptConsent()
          if (ok) {
            setAiConsentOpen(false)
            runAiNaturalQuery()
          }
          return ok
        }}
        onClose={() => setAiConsentOpen(false)}
      />
    </>
  )
}
