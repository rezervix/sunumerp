"use client"

import React from "react"

/**
 * Tema token adına göre yalnızca CSS değişkeni tabanlı rozet sınıfları döndürür.
 * Sabit hex renk veya piksel kullanılmaz; ERP teması değiştiğinde otomatik uyum sağlar.
 */
export function getTokenBadgeClass(token?: string | null): string {
  switch (token) {
    case "primary":
    case "info":
      return "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]"
    case "success":
      return "bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--line)]"
    case "warning":
      return "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--line)]"
    case "destructive":
      return "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--line)]"
    case "accent":
      return "bg-[var(--brand-soft-2)] text-[var(--navy)] border-[var(--brand-line)]"
    case "secondary":
      return "bg-[var(--muted-bg)] text-[var(--text-2)] border-[var(--line)]"
    default:
      return "bg-[var(--muted-bg)] text-[var(--text-muted)] border-[var(--line-soft)]"
  }
}

export function getTokenDotClass(token?: string | null): string {
  switch (token) {
    case "primary":
    case "info":
      return "bg-[var(--brand)]"
    case "success":
      return "bg-[var(--ok-fill)]"
    case "warning":
      return "bg-[var(--warn-fill)]"
    case "destructive":
      return "bg-[var(--bad-fill)]"
    case "accent":
      return "bg-[var(--navy)]"
    default:
      return "bg-[var(--text-muted)]"
  }
}

/**
 * Arama sorgusunu metin içinde tema vurgu tokenıyla işaretler.
 */
export function HighlightText({
  text,
  query,
}: {
  text: string
  query?: string
}) {
  const q = (query || "").trim()
  if (!q || !text) return <>{text}</>

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const regex = new RegExp(`(${escaped})`, "gi")
  const parts = text.split(regex)

  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === q.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-[var(--warn-soft)] px-0.5 text-[var(--text)] font-medium"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  )
}

export function formatFileSizeTr(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return ""
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
