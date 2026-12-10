"use client"

import React, { useEffect, useRef, useState } from "react"
import {
  Bold,
  CheckSquare,
  Code,
  Heading1,
  Heading2,
  Heading3,
  ImageIcon,
  Italic,
  LinkIcon,
  List,
  ListOrdered,
  Paperclip,
  Quote,
  Redo2,
  Strikethrough,
  TableIcon,
  Underline,
  Undo2,
  AtSign,
  Hash,
} from "./NoteIcons"
import { toast } from "sonner"
import {
  ensureEditorHtml,
  isSafeHref,
  sanitizeNoteHtml,
} from "@/lib/notes-tasks/htmlSanitizer"
import type { MentionCandidateDTO, TagDTO } from "@/lib/notes-tasks/types"

export interface UploadedNoteFile {
  fileName: string
  fileUrl: string
  mimeType: string
  fileSize: number
}

interface RichNoteEditorProps {
  value: string
  noteKey: string
  onChange: (html: string) => void
  readOnly?: boolean
  placeholder?: string
  mentionCandidates?: MentionCandidateDTO[]
  availableTags?: TagDTO[]
  onAttachFile?: (file: UploadedNoteFile) => Promise<void> | void
  onCreateTaskFromSelection?: (selectedText: string) => void
  onConvertChecklistToTasks?: (items: string[]) => void
  compact?: boolean
}

type TriggerMode = "mention" | "hashtag" | null

export function RichNoteEditor({
  value,
  noteKey,
  onChange,
  readOnly = false,
  placeholder = "Not içeriğinizi yazın… (@kullanıcı, @ekip veya #etiket kullanabilirsiniz)",
  mentionCandidates = [],
  availableTags = [],
  onAttachFile,
  onCreateTaskFromSelection,
  onConvertChecklistToTasks,
  compact = false,
}: RichNoteEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const lastAppliedKeyRef = useRef<string>("")
  const lastEmittedHtmlRef = useRef<string>("")

  const [uploading, setUploading] = useState(false)
  const [selectedSnippet, setSelectedSnippet] = useState("")
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState("https://")
  const [linkText, setLinkText] = useState("")

  // @mention ve #etiket öneri durumu
  const [triggerMode, setTriggerMode] = useState<TriggerMode>(null)
  const [triggerQuery, setTriggerQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(0)

  // Not değiştiğinde veya dışarıdan (şablon/çakışma/geri yükleme) içerik yüklendiğinde editörü senkronize et
  useEffect(() => {
    const el = editorRef.current
    if (!el) return
    const safeHtml = ensureEditorHtml(value)
    if (lastAppliedKeyRef.current !== noteKey || (value !== lastEmittedHtmlRef.current && el.innerHTML !== safeHtml)) {
      el.innerHTML = safeHtml
      lastAppliedKeyRef.current = noteKey
      lastEmittedHtmlRef.current = safeHtml
    }
  }, [value, noteKey])

  const emitChange = () => {
    const el = editorRef.current
    if (!el) return
    // Checkbox DOM durumlarını HTML özniteliğine yansıt ki kaydedilsin
    const checkboxes = el.querySelectorAll('input[type="checkbox"]')
    checkboxes.forEach((cb) => {
      const input = cb as HTMLInputElement
      if (input.checked) {
        input.setAttribute("checked", "checked")
      } else {
        input.removeAttribute("checked")
      }
    })
    const html = sanitizeNoteHtml(el.innerHTML, "rich_text")
    lastEmittedHtmlRef.current = html
    onChange(html)
  }

  const execCmd = (command: string, commandVal?: string) => {
    if (readOnly) return
    editorRef.current?.focus()
    try {
      document.execCommand(command, false, commandVal)
    } catch {
      // Tarayıcı uyumluluk koruması
    }
    emitChange()
  }

  const insertHtmlAtCursor = (rawHtml: string) => {
    if (readOnly) return
    const safe = sanitizeNoteHtml(rawHtml, "rich_text")
    editorRef.current?.focus()
    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0)
      range.deleteContents()
      const frag = range.createContextualFragment(safe)
      const lastNode = frag.lastChild
      range.insertNode(frag)
      if (lastNode) {
        const nextRange = document.createRange()
        nextRange.setStartAfter(lastNode)
        nextRange.collapse(true)
        sel.removeAllRanges()
        sel.addRange(nextRange)
      }
    } else if (editorRef.current) {
      editorRef.current.insertAdjacentHTML("beforeend", safe)
    }
    emitChange()
  }

  const handleInsertChecklist = () => {
    insertHtmlAtCursor(
      '<ul data-type="checklist"><li data-checked="false"><input type="checkbox" /> Kontrol maddesi 1</li><li data-checked="false"><input type="checkbox" /> Kontrol maddesi 2</li></ul><p></p>'
    )
  }

  const handleInsertTable = () => {
    insertHtmlAtCursor(
      "<table><thead><tr><th>Başlık 1</th><th>Başlık 2</th><th>Başlık 3</th></tr></thead><tbody><tr><td>Veri 1</td><td>Veri 2</td><td>Veri 3</td></tr><tr><td>Veri 4</td><td>Veri 5</td><td>Veri 6</td></tr></tbody></table><p></p>"
    )
  }

  const handleInsertCodeBlock = () => {
    insertHtmlAtCursor("<pre><code>// Kod veya yapılandırma örneği\n</code></pre><p></p>")
  }

  const handleInsertLink = () => {
    const trimmed = linkUrl.trim()
    if (!isSafeHref(trimmed)) {
      toast.error("Geçerli bir bağlantı adresi girin (https://, http://, mailto: veya /).")
      return
    }
    const label = linkText.trim() || trimmed
    insertHtmlAtCursor(`<a href="${trimmed}">${label}</a> `)
    setLinkOpen(false)
    setLinkUrl("https://")
    setLinkText("")
  }

  const handleUploadFiles = async (files: FileList | null, asImage: boolean) => {
    if (!files || files.length === 0 || readOnly) return
    setUploading(true)
    try {
      const formData = new FormData()
      const fileArray = Array.from(files)
      for (const f of fileArray) {
        formData.append("files", f)
      }
      const res = await fetch("/api/upload", { method: "POST", body: formData })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data?.error || "Dosya yüklenemedi.")
        return
      }
      const urls: string[] = Array.isArray(data?.urls) ? data.urls : []
      for (let i = 0; i < urls.length; i++) {
        const fileUrl = urls[i]
        const fileObj = fileArray[i]
        const fileName = fileObj?.name || "dosya"
        if (asImage) {
          insertHtmlAtCursor(`<p><img src="${fileUrl}" alt="${fileName}" /></p><p></p>`)
        }
        if (onAttachFile) {
          await onAttachFile({
            fileName,
            fileUrl,
            mimeType: fileObj?.type || "application/octet-stream",
            fileSize: fileObj?.size || 0,
          })
        } else if (!asImage) {
          insertHtmlAtCursor(`<p><a href="${fileUrl}">${fileName}</a></p>`)
        }
      }
      toast.success(asImage ? "Görsel eklendi." : "Dosya eki yüklendi.")
    } catch {
      toast.error("Dosya yükleme sırasında hata oluştu.")
    } finally {
      setUploading(false)
      if (imageInputRef.current) imageInputRef.current.value = ""
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  // Yapıştırma sırasında HTML XSS temizliği
  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (readOnly) return
    e.preventDefault()
    const html = e.clipboardData.getData("text/html")
    const plain = e.clipboardData.getData("text/plain")
    if (html && html.trim()) {
      insertHtmlAtCursor(sanitizeNoteHtml(html, "rich_text"))
    } else if (plain) {
      const safePlainHtml = ensureEditorHtml(plain)
      insertHtmlAtCursor(safePlainHtml)
    }
  }

  // İmleç önündeki @mention veya #etiket tetikleyicisini tespit et
  const inspectTrigger = () => {
    if (readOnly) return
    const sel = window.getSelection()
    if (!sel || !sel.isCollapsed || sel.rangeCount === 0) {
      setTriggerMode(null)
      return
    }
    const node = sel.anchorNode
    if (!node || node.nodeType !== Node.TEXT_NODE) {
      setTriggerMode(null)
      return
    }
    const textBefore = (node.textContent || "").slice(0, sel.anchorOffset)
    const mentionMatch = textBefore.match(/(?:^|\s)@([a-zA-Z0-9._-]{0,30})$/)
    if (mentionMatch) {
      setTriggerMode("mention")
      setTriggerQuery(mentionMatch[1].toLowerCase())
      setActiveIndex(0)
      return
    }
    const hashMatch = textBefore.match(/(?:^|\s)#([a-zA-Z0-9çÇğĞıİöÖşŞüÜ_-]{0,30})$/)
    if (hashMatch) {
      setTriggerMode("hashtag")
      setTriggerQuery(hashMatch[1].toLowerCase())
      setActiveIndex(0)
      return
    }
    setTriggerMode(null)
  }

  const filteredMentions =
    triggerMode === "mention"
      ? mentionCandidates
          .filter(
            (c) =>
              (c.kind === "user" || c.kind === "team") &&
              (!triggerQuery ||
                c.label.toLowerCase().includes(triggerQuery) ||
                c.handle.toLowerCase().includes(triggerQuery))
          )
          .slice(0, 8)
      : []

  const filteredTags =
    triggerMode === "hashtag"
      ? availableTags
          .filter(
            (t) =>
              !triggerQuery ||
              t.name.toLowerCase().includes(triggerQuery) ||
              t.slug.toLowerCase().includes(triggerQuery)
          )
          .slice(0, 8)
      : []

  const suggestionList =
    triggerMode === "mention"
      ? filteredMentions.map((m) => ({
          key: `${m.kind}:${m.id}`,
          token: `@${m.handle}`,
          label: m.label,
          subtitle: m.subtitle || (m.kind === "team" ? "Ekip" : "Kullanıcı"),
        }))
      : triggerMode === "hashtag"
        ? filteredTags.map((t) => ({
            key: t.id,
            token: `#${t.slug}`,
            label: `#${t.name}`,
            subtitle: t.category || "Etiket",
          }))
        : []

  const applySuggestion = (token: string) => {
    const sel = window.getSelection()
    if (sel && sel.rangeCount > 0 && sel.anchorNode?.nodeType === Node.TEXT_NODE) {
      const node = sel.anchorNode as Text
      const offset = sel.anchorOffset
      const text = node.textContent || ""
      const before = text.slice(0, offset)
      const after = text.slice(offset)
      const prefixChar = triggerMode === "mention" ? "@" : "#"
      const triggerIdx = before.lastIndexOf(prefixChar)
      if (triggerIdx >= 0) {
        const nextBefore = before.slice(0, triggerIdx) + token + " "
        node.textContent = nextBefore + after
        const range = document.createRange()
        range.setStart(node, nextBefore.length)
        range.collapse(true)
        sel.removeAllRanges()
        sel.addRange(range)
      }
    }
    setTriggerMode(null)
    setTriggerQuery("")
    emitChange()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (triggerMode && suggestionList.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault()
        setActiveIndex((prev) => (prev + 1) % suggestionList.length)
        return
      }
      if (e.key === "ArrowUp") {
        e.preventDefault()
        setActiveIndex((prev) => (prev - 1 + suggestionList.length) % suggestionList.length)
        return
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault()
        const picked = suggestionList[activeIndex] ?? suggestionList[0]
        if (picked) applySuggestion(picked.token)
        return
      }
      if (e.key === "Escape") {
        e.preventDefault()
        setTriggerMode(null)
        return
      }
    }
  }

  // Kontrol listesi checkbox tıklamalarında HTML'i hemen güncelle
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null
    if (target && target.tagName === "INPUT" && (target as HTMLInputElement).type === "checkbox") {
      if (readOnly) {
        e.preventDefault()
        return
      }
      const li = target.closest("li")
      if (li) {
        li.setAttribute("data-checked", (target as HTMLInputElement).checked ? "true" : "false")
      }
      setTimeout(emitChange, 0)
    }
  }

  const captureSelectionText = () => {
    const sel = window.getSelection()
    if (sel && !sel.isCollapsed && editorRef.current?.contains(sel.anchorNode)) {
      setSelectedSnippet(sel.toString().trim())
    } else {
      setSelectedSnippet("")
    }
  }

  const extractUncheckedChecklistTexts = (): string[] => {
    const el = editorRef.current
    if (!el) return []
    const items: string[] = []
    const checklistLis = el.querySelectorAll('ul[data-type="checklist"] li, li')
    checklistLis.forEach((li) => {
      const cb = li.querySelector('input[type="checkbox"]') as HTMLInputElement | null
      if (!cb) return
      if (cb.checked) return
      const txt = (li.textContent || "").trim()
      if (txt) items.push(txt)
    })
    return items
  }

  const toolBtnClass =
    "inline-flex items-center justify-center rounded-lg p-1.5 text-[var(--text-2)] hover:bg-[var(--muted-bg)] hover:text-[var(--text)] transition-colors disabled:opacity-40"

  return (
    <div className="relative flex flex-col rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)]">
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-0.5 border-b border-[var(--line-soft)] bg-[var(--page)] px-2 py-1.5 rounded-t-[var(--radius-control)]">
          <button type="button" onClick={() => execCmd("formatBlock", "H1")} className={toolBtnClass} title="Başlık 1">
            <Heading1 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("formatBlock", "H2")} className={toolBtnClass} title="Başlık 2">
            <Heading2 className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("formatBlock", "H3")} className={toolBtnClass} title="Başlık 3">
            <Heading3 className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-[var(--line)]" />

          <button type="button" onClick={() => execCmd("bold")} className={toolBtnClass} title="Kalın">
            <Bold className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("italic")} className={toolBtnClass} title="İtalik">
            <Italic className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("underline")} className={toolBtnClass} title="Altı Çizili">
            <Underline className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("strikeThrough")} className={toolBtnClass} title="Üstü Çizili">
            <Strikethrough className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-[var(--line)]" />

          <button type="button" onClick={() => execCmd("insertUnorderedList")} className={toolBtnClass} title="Madde İşaretli Liste">
            <List className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("insertOrderedList")} className={toolBtnClass} title="Numaralı Liste">
            <ListOrdered className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleInsertChecklist} className={toolBtnClass} title="Kontrol Listesi">
            <CheckSquare className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-[var(--line)]" />

          <button type="button" onClick={handleInsertTable} className={toolBtnClass} title="Tablo Ekle">
            <TableIcon className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => execCmd("formatBlock", "BLOCKQUOTE")} className={toolBtnClass} title="Alıntı">
            <Quote className="h-4 w-4" />
          </button>
          <button type="button" onClick={handleInsertCodeBlock} className={toolBtnClass} title="Kod Bloğu">
            <Code className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen((o) => !o)}
            className={toolBtnClass}
            title="Bağlantı Ekle"
          >
            <LinkIcon className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-[var(--line)]" />

          <button
            type="button"
            disabled={uploading}
            onClick={() => imageInputRef.current?.click()}
            className={toolBtnClass}
            title="Görsel Ekle"
          >
            <ImageIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className={toolBtnClass}
            title="Dosya Ekle"
          >
            <Paperclip className="h-4 w-4" />
          </button>

          <span className="mx-1 h-4 w-px bg-[var(--line)]" />

          <button
            type="button"
            onClick={() => {
              insertHtmlAtCursor("@")
              setTriggerMode("mention")
              setTriggerQuery("")
            }}
            className={toolBtnClass}
            title="Kişi / Ekip Etiketle (@)"
          >
            <AtSign className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              insertHtmlAtCursor("#")
              setTriggerMode("hashtag")
              setTriggerQuery("")
            }}
            className={toolBtnClass}
            title="Etiket Ekle (#)"
          >
            <Hash className="h-4 w-4" />
          </button>

          {onCreateTaskFromSelection && (
            <>
              <span className="mx-1 h-4 w-px bg-[var(--line)]" />
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault()
                  const sel = window.getSelection()?.toString().trim() || selectedSnippet
                  onCreateTaskFromSelection(sel)
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                  selectedSnippet
                    ? "bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
                    : "border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
                }`}
                title="Seçili metinden veya nottan görev oluştur"
              >
                <CheckSquare className="h-3.5 w-3.5" />
                Görev Oluştur
              </button>
            </>
          )}

          {onConvertChecklistToTasks && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                const items = extractUncheckedChecklistTexts()
                if (items.length === 0) {
                  toast.info("Notta dönüştürülecek işaretsiz kontrol listesi maddesi bulunamadı.")
                  return
                }
                onConvertChecklistToTasks(items)
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[11px] font-medium text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
              title="Nottaki kontrol listesi maddelerini toplu göreve çevir"
            >
              <List className="h-3.5 w-3.5" />
              Listeyi Göreve Çevir
            </button>
          )}

          <div className="ml-auto flex items-center gap-0.5">
            <button type="button" onClick={() => execCmd("undo")} className={toolBtnClass} title="Geri Al">
              <Undo2 className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => execCmd("redo")} className={toolBtnClass} title="Yinele">
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files, true)}
          />
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleUploadFiles(e.target.files, false)}
          />
        </div>
      )}

      {linkOpen && !readOnly && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line-soft)] bg-[var(--brand-soft)] px-3 py-2 text-xs">
          <input
            type="text"
            value={linkText}
            onChange={(e) => setLinkText(e.target.value)}
            placeholder="Bağlantı metni (isteğe bağlı)"
            className="flex-1 min-w-32 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[var(--text)]"
          />
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://..."
            className="flex-1 min-w-44 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[var(--text)]"
          />
          <button
            type="button"
            onClick={handleInsertLink}
            className="rounded-lg bg-[var(--brand)] px-3 py-1.5 font-medium text-white hover:bg-[var(--brand-hover)]"
          >
            Ekle
          </button>
          <button
            type="button"
            onClick={() => setLinkOpen(false)}
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[var(--text-2)]"
          >
            Vazgeç
          </button>
        </div>
      )}

      <div
        ref={editorRef}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        onInput={() => {
          emitChange()
          inspectTrigger()
        }}
        onKeyUp={() => {
          inspectTrigger()
          captureSelectionText()
        }}
        onMouseUp={captureSelectionText}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        onClick={handleClick}
        data-placeholder={placeholder}
        className={`w-full overflow-y-auto px-4 py-3 text-sm leading-relaxed text-[var(--text)] focus:outline-none ${
          compact ? "min-h-36 max-h-64" : "min-h-72 max-h-[55vh]"
        } [&_h1]:text-xl [&_h1]:font-bold [&_h1]:my-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:my-2 [&_h3]:text-base [&_h3]:font-semibold [&_h3]:my-1.5 [&_p]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1.5 [&_ul[data-type='checklist']]:list-none [&_ul[data-type='checklist']]:pl-1 [&_ul[data-type='checklist']_li]:flex [&_ul[data-type='checklist']_li]:items-center [&_ul[data-type='checklist']_li]:gap-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1.5 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--brand)] [&_blockquote]:bg-[var(--muted-bg)] [&_blockquote]:pl-3 [&_blockquote]:py-1.5 [&_blockquote]:my-2 [&_blockquote]:text-[var(--text-2)] [&_pre]:rounded-lg [&_pre]:bg-[var(--muted-bg)] [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:overflow-x-auto [&_pre]:my-2 [&_a]:text-[var(--brand)] [&_a]:underline [&_table]:w-full [&_table]:border-collapse [&_table]:my-2 [&_th]:border [&_th]:border-[var(--line)] [&_th]:bg-[var(--muted-bg)] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold [&_td]:border [&_td]:border-[var(--line)] [&_td]:px-2.5 [&_td]:py-1.5 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-2`}
      />

      {triggerMode && suggestionList.length > 0 && !readOnly && (
        <div className="absolute left-4 bottom-2 z-30 w-72 max-h-56 overflow-y-auto rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-1 shadow-[var(--shadow-modal)]">
          <div className="px-2 py-1 text-xs font-medium text-[var(--text-muted)]">
            {triggerMode === "mention" ? "Kişi veya Ekip Etiketle" : "Etiket Seç"}
          </div>
          {suggestionList.map((item, idx) => (
            <button
              key={item.key}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                applySuggestion(item.token)
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                idx === activeIndex
                  ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "text-[var(--text)] hover:bg-[var(--muted-bg)]"
              }`}
            >
              <span className="font-medium truncate">{item.label}</span>
              <span className="ml-2 shrink-0 text-[var(--text-muted)]">{item.subtitle}</span>
            </button>
          ))}
        </div>
      )}

      {uploading && (
        <div className="border-t border-[var(--line-soft)] bg-[var(--brand-soft)] px-3 py-1.5 text-xs text-[var(--brand)]">
          Dosya yükleniyor…
        </div>
      )}
    </div>
  )
}
