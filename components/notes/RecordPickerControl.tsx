"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { ExternalLink, Link2, Search, X } from "lucide-react"
import type {
  LinkableRecordMeta,
  LinkableRecordType,
  RecordPickerItem,
  ResolvedRecordSummary,
} from "@/lib/notes-tasks/types"

interface RecordPickerControlProps {
  value: ResolvedRecordSummary | null
  onChange: (record: ResolvedRecordSummary | null) => void
  disabled?: boolean
}

export function RecordPickerControl({
  value,
  onChange,
  disabled = false,
}: RecordPickerControlProps) {
  const [open, setOpen] = useState(false)
  const [types, setTypes] = useState<LinkableRecordMeta[]>([])
  const [selectedType, setSelectedType] = useState<string>("")
  const [query, setQuery] = useState("")
  const [items, setItems] = useState<RecordPickerItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) return
    let active = true
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        if (query.trim()) params.set("q", query.trim())
        if (selectedType) params.set("types", selectedType)
        params.set("limit", "25")
        const res = await fetch(`/api/notes-tasks/records/picker?${params.toString()}`)
        if (!res.ok) return
        const json = await res.json()
        if (!active) return
        if (Array.isArray(json.types)) setTypes(json.types)
        setItems(Array.isArray(json.items) ? json.items : [])
      } finally {
        if (active) setLoading(false)
      }
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [open, query, selectedType])

  const handleSelect = (item: RecordPickerItem) => {
    onChange({
      recordType: item.recordType as LinkableRecordType,
      recordId: item.recordId,
      typeLabel: item.typeLabel,
      title: item.title,
      subtitle: item.subtitle,
      code: item.code,
      status: item.status,
      url: item.url,
      exists: true,
    })
    setOpen(false)
  }

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-1.5">
        {value ? (
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 text-xs text-[var(--brand)]">
            <Link2 className="h-3.5 w-3.5 shrink-0" />
            <span className="font-semibold">{value.typeLabel}:</span>
            <span className="max-w-48 truncate">{value.title}</span>
            <Link
              href={value.url}
              className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 hover:bg-[var(--brand-soft-2)]"
              title="Bağlı kayda git"
            >
              <ExternalLink className="h-3 w-3" />
            </Link>
            {!disabled && (
              <button
                type="button"
                onClick={() => onChange(null)}
                className="rounded p-0.5 hover:bg-[var(--brand-soft-2)]"
                title="Bağlantıyı kaldır"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ) : (
          !disabled && (
            <button
              type="button"
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--line)] bg-[var(--page)] px-2.5 py-1 text-xs text-[var(--text-2)] hover:border-[var(--brand-line)] hover:text-[var(--brand)] transition-colors"
            >
              <Link2 className="h-3.5 w-3.5" />
              Kayıt Bağla
            </button>
          )
        )}

        {value && !disabled && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="text-xs text-[var(--text-muted)] hover:text-[var(--brand)] underline"
          >
            Değiştir
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute left-0 top-full z-40 mt-1.5 w-80 sm:w-96 rounded-[var(--radius-control)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-modal)]">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text)]">ERP Kaydı Bağla</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mb-2 flex gap-1.5">
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-36 rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1.5 text-xs text-[var(--text)]"
            >
              <option value="">Tüm Türler</option>
              {types.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Müşteri, plaka, no ara…"
                className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] pl-7 pr-2 py-1.5 text-xs text-[var(--text)] focus:border-[var(--brand)] focus:outline-none"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto divide-y divide-[var(--line-soft)]">
            {loading ? (
              <div className="py-4 text-center text-xs text-[var(--text-muted)]">Aranıyor…</div>
            ) : items.length === 0 ? (
              <div className="py-4 text-center text-xs text-[var(--text-muted)]">
                Eşleşen kayıt bulunamadı.
              </div>
            ) : (
              items.map((item) => (
                <button
                  key={`${item.recordType}:${item.recordId}`}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="flex w-full flex-col gap-0.5 px-2 py-2 text-left hover:bg-[var(--muted-bg)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--text)] truncate">
                      {item.title}
                    </span>
                    <span className="shrink-0 rounded bg-[var(--muted-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                      {item.typeLabel}
                    </span>
                  </div>
                  {item.subtitle && (
                    <span className="text-[11px] text-[var(--text-muted)] truncate">
                      {item.subtitle}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
