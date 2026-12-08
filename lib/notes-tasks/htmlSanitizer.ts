/**
 * Notlar — Saf (İstemci + Sunucu) HTML XSS Temizleyici ve Metin Yardımcıları
 *
 * Sıfır harici bağımlılıkla hem tarayıcıda (yapıştırma & önizleme) hem sunucuda
 * (kayıt doğrulama) aynı sıkı izin listesini (allowlist) uygular.
 */

import type { NoteContentFormat } from "./types"

const ALLOWED_TAGS = new Set([
  "p",
  "br",
  "div",
  "span",
  "h1",
  "h2",
  "h3",
  "h4",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "strike",
  "del",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "hr",
  "input",
  "label",
])

const VOID_TAGS = new Set(["br", "hr", "img", "input"])

const DANGEROUS_BLOCK_TAGS = [
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "form",
  "svg",
  "math",
  "meta",
  "link",
  "base",
  "noscript",
  "template",
]

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
}

export function isSafeHref(url: string): boolean {
  const cleaned = decodeBasicEntities(url).replace(/[\u0000-\u001F\s]+/g, "").toLowerCase()
  if (!cleaned) return false
  if (
    cleaned.startsWith("http://") ||
    cleaned.startsWith("https://") ||
    cleaned.startsWith("mailto:") ||
    cleaned.startsWith("tel:") ||
    cleaned.startsWith("/") ||
    cleaned.startsWith("#")
  ) {
    return true
  }
  return false
}

export function isSafeImgSrc(url: string): boolean {
  const cleaned = decodeBasicEntities(url).replace(/[\u0000-\u001F\s]+/g, "").toLowerCase()
  if (!cleaned) return false
  if (
    cleaned.startsWith("/api/uploads/") ||
    cleaned.startsWith("/uploads/") ||
    cleaned.startsWith("https://") ||
    cleaned.startsWith("http://")
  ) {
    return true
  }
  return false
}

function sanitizeAttributes(tag: string, rawAttrs: string): string {
  if (!rawAttrs || !rawAttrs.trim()) return ""
  const attrs: string[] = []
  const attrRegex = /([a-zA-Z0-9_-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  let match: RegExpExecArray | null

  let isCheckboxInput = false

  while ((match = attrRegex.exec(rawAttrs)) !== null) {
    const attrName = match[1].toLowerCase()
    const attrVal = match[2] ?? match[3] ?? match[4] ?? ""

    // Tüm on* olay yakalayıcılarını ve style/srcdoc/formaction gibi riskli öznitelikleri engelle
    if (
      attrName.startsWith("on") ||
      attrName === "style" ||
      attrName === "srcdoc" ||
      attrName === "formaction" ||
      attrName === "xlink:href"
    ) {
      continue
    }

    if (tag === "a") {
      if (attrName === "href" && isSafeHref(attrVal)) {
        attrs.push(`href="${escapeHtml(attrVal.trim())}"`)
        attrs.push(`target="_blank"`)
        attrs.push(`rel="noopener noreferrer"`)
      } else if (attrName === "title") {
        attrs.push(`title="${escapeHtml(attrVal.slice(0, 120))}"`)
      }
      continue
    }

    if (tag === "img") {
      if (attrName === "src" && isSafeImgSrc(attrVal)) {
        attrs.push(`src="${escapeHtml(attrVal.trim())}"`)
      } else if (attrName === "alt") {
        attrs.push(`alt="${escapeHtml(attrVal.slice(0, 160))}"`)
      } else if (attrName === "title") {
        attrs.push(`title="${escapeHtml(attrVal.slice(0, 120))}"`)
      }
      continue
    }

    if (tag === "input") {
      if (attrName === "type" && attrVal.toLowerCase() === "checkbox") {
        isCheckboxInput = true
        attrs.push(`type="checkbox"`)
      } else if (attrName === "checked") {
        attrs.push(`checked="checked"`)
      }
      continue
    }

    if (tag === "td" || tag === "th") {
      if ((attrName === "colspan" || attrName === "rowspan") && /^\d{1,2}$/.test(attrVal)) {
        attrs.push(`${attrName}="${attrVal}"`)
      }
      continue
    }

    if (
      (tag === "ul" || tag === "li" || tag === "span" || tag === "div") &&
      (attrName === "data-type" || attrName === "data-checked" || attrName === "data-mention" || attrName === "data-tag")
    ) {
      const safeVal = attrVal.replace(/[^a-zA-Z0-9_.:@çÇğĞıİöÖşŞüÜ -]/g, "").slice(0, 80)
      attrs.push(`${attrName}="${escapeHtml(safeVal)}"`)
    }
  }

  if (tag === "input" && !isCheckboxInput) {
    return "__DISALLOW_TAG__"
  }

  return attrs.length > 0 ? " " + attrs.join(" ") : ""
}

/**
 * HTML içeriğini sıkı izin listesiyle temizler (XSS koruması).
 * Düz metin (`contentFormat === "plain"`) gelirse metin içeriğini bozmaz, tehlikeli HTML içeriyorsa temizler.
 */
export function sanitizeNoteHtml(
  raw: string | null | undefined,
  contentFormat: NoteContentFormat = "rich_text"
): string {
  if (!raw) return ""
  if (contentFormat === "plain") {
    return raw.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, "")
  }

  let html = String(raw)

  // 1. HTML yorumlarını kaldır
  html = html.replace(/<!--[\s\S]*?-->/g, "")

  // 2. Tehlikeli blok etiketleri içerikleriyle birlikte kaldır
  for (const dangerous of DANGEROUS_BLOCK_TAGS) {
    const pairRe = new RegExp(`<${dangerous}\\b[^>]*>[\\s\\S]*?<\\/${dangerous}>`, "gi")
    const selfRe = new RegExp(`<${dangerous}\\b[^>]*\\/?>`, "gi")
    html = html.replace(pairRe, "").replace(selfRe, "")
  }

  // 3. Kalan tüm etiketleri izin listesi ve güvenli öznitelik filtresinden geçir
  html = html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) {
      return ""
    }
    const isClosing = full.startsWith("</")
    if (isClosing) {
      return VOID_TAGS.has(tag) ? "" : `</${tag}>`
    }

    const cleanedAttrs = sanitizeAttributes(tag, rawAttrs)
    if (cleanedAttrs === "__DISALLOW_TAG__") {
      return ""
    }
    if (tag === "img" && !cleanedAttrs.includes("src=")) {
      return ""
    }
    if (VOID_TAGS.has(tag)) {
      return `<${tag}${cleanedAttrs} />`
    }
    return `<${tag}${cleanedAttrs}>`
  })

  return html.trim()
}

/**
 * Mevcut düz metin notları (HTML etiketi taşımayan eski kayıtlar) zengin metin editöründe
 * bozulmadan açmak için güvenli HTML paragraflarına dönüştürür.
 */
export function ensureEditorHtml(content: string | null | undefined): string {
  if (!content) return "<p></p>"
  const hasHtmlTag = /<(p|div|h[1-4]|ul|ol|li|table|blockquote|pre|strong|em|br|a|img)\b/i.test(content)
  if (hasHtmlTag) {
    return sanitizeNoteHtml(content, "rich_text")
  }
  const paragraphs = content
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br />")}</p>`)
  return paragraphs.join("") || "<p></p>"
}

/**
 * Zengin metin HTML'ini önizleme, arama ve satır farkı (diff) için okunabilir düz metne çevirir.
 */
export function htmlToPlainText(html: string | null | undefined): string {
  if (!html) return ""
  const withBreaks = String(html)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-4]|li|blockquote|tr|pre)>/gi, "\n")
    .replace(/<\/(td|th)>/gi, " | ")
    .replace(/<input[^>]*checked[^>]*>/gi, "[x] ")
    .replace(/<input[^>]*type=["']checkbox["'][^>]*>/gi, "[ ] ")
    .replace(/<[^>]+>/g, "")

  return decodeBasicEntities(withBreaks)
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/**
 * İçerikteki `#etiket` ifadelerini (Türkçe karakter destekli) çıkarır.
 */
export function extractHashtags(content: string | null | undefined): string[] {
  if (!content) return []
  const plain = htmlToPlainText(content)
  const matches = plain.match(/(^|[\s(])#([a-zA-Z0-9çÇğĞıİöÖşŞüÜ_-]{2,40})/g)
  if (!matches) return []
  const unique = new Set<string>()
  for (const m of matches) {
    const tag = m.replace(/^[^#]*#/, "").trim()
    if (tag && !/^\d+$/.test(tag)) {
      unique.add(tag)
    }
  }
  return Array.from(unique)
}

/**
 * Arama sorgusu etrafında bağlamsal metin önizlemesi üretir.
 */
export function buildSearchSnippet(
  rawText: string,
  query: string,
  maxLen = 170
): string {
  const plain = htmlToPlainText(rawText).replace(/\s+/g, " ").trim()
  if (!plain) return ""
  const q = query.trim().toLowerCase()
  if (!q) return plain.length > maxLen ? plain.slice(0, maxLen) + "…" : plain

  const idx = plain.toLowerCase().indexOf(q)
  if (idx === -1) {
    return plain.length > maxLen ? plain.slice(0, maxLen) + "…" : plain
  }
  const half = Math.floor((maxLen - q.length) / 2)
  const start = Math.max(0, idx - half)
  const end = Math.min(plain.length, start + maxLen)
  const prefix = start > 0 ? "…" : ""
  const suffix = end < plain.length ? "…" : ""
  return `${prefix}${plain.slice(start, end)}${suffix}`
}
