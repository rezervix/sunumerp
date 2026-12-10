/**
 * Export Manager (İstemci + Sunucu Uyumlu)
 * Gerçek vektör SVG, yüksek çözünürlüklü PNG, PDF (jsPDF), JSON dışa aktarma,
 * JSON içe aktarma ve yazdırma görünümü (tüm pano, mevcut görünüm veya belirli çerçeve).
 */

import { computeConnectionGeometry, getStrokeDashArray } from "./connectors"
import { computeContentBounds } from "./viewport"
import type {
  Board,
  BoardConnection,
  BoardFrame,
  BoardLayer,
  BoardObject,
  ViewportState,
} from "./types"

export interface ExportScopeOptions {
  scope: "all" | "viewport" | "frame"
  frameId?: string | null
  viewport?: ViewportState
  viewportSize?: { width: number; height: number }
  padding?: number
}

function escapeXml(str: string | undefined | null): string {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
}

function wrapTextLines(text: string, maxCharsPerLine: number, maxLines = 6): string[] {
  const words = String(text || "").split(/\s+/).filter(Boolean)
  if (words.length === 0) return []
  const lines: string[] = []
  let current = ""
  for (const w of words) {
    if ((current + " " + w).trim().length <= maxCharsPerLine) {
      current = (current + " " + w).trim()
    } else {
      if (current) lines.push(current)
      current = w
      if (lines.length >= maxLines - 1) break
    }
  }
  if (current && lines.length < maxLines) lines.push(current)
  return lines
}

function renderShapeSvgElement(o: BoardObject): string {
  const { x, y, width: w, height: h, style } = o
  const fill = escapeXml(style.backgroundColor || "#FFFFFF")
  const stroke = escapeXml(style.borderColor || "#1267E6")
  const sw = style.borderWidth ?? 2
  const kind = style.shapeKind || "rounded_rectangle"

  switch (kind) {
    case "circle":
    case "ellipse":
      return `<ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "diamond":
    case "flow_decision":
      return `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "triangle":
      return `<polygon points="${x + w / 2},${y} ${x + w},${y + h} ${x},${y + h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "hexagon":
      return `<polygon points="${x + w * 0.22},${y} ${x + w * 0.78},${y} ${x + w},${y + h / 2} ${x + w * 0.78},${y + h} ${x + w * 0.22},${y + h} ${x},${y + h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "flow_start_end":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "flow_data":
      return `<polygon points="${x + w * 0.14},${y} ${x + w},${y} ${x + w * 0.86},${y + h} ${x},${y + h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
    case "line":
      return `<line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}" stroke="${stroke}" stroke-width="${Math.max(2, sw)}" />`
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${style.borderRadius ?? 12}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
  }
}

/**
 * Seçilen kapsam (tüm pano / mevcut görünüm / belirli çerçeve) için tam vektör SVG üretir.
 */
export function generateBoardSvg(params: {
  board: Board
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
  options: ExportScopeOptions
}): { svg: string; width: number; height: number } {
  const visibleLayers = new Set(params.layers.filter((l) => l.visible).map((l) => l.id))
  const activeFrames = params.frames.filter((f) => !f.hidden && visibleLayers.has(f.layerId))
  const activeObjects = params.objects
    .filter((o) => !o.hidden && visibleLayers.has(o.layerId))
    .sort((a, b) => a.zIndex - b.zIndex)

  const pad = params.options.padding ?? 48
  let minX = 0
  let minY = 0
  let width = 1280
  let height = 760

  if (params.options.scope === "frame" && params.options.frameId) {
    const f = activeFrames.find((fr) => fr.id === params.options.frameId)
    if (f) {
      minX = f.x - pad
      minY = f.y - pad
      width = f.width + pad * 2
      height = f.height + pad * 2
    }
  } else if (
    params.options.scope === "viewport" &&
    params.options.viewport &&
    params.options.viewportSize
  ) {
    const vp = params.options.viewport
    minX = -vp.x / vp.zoom
    minY = -vp.y / vp.zoom
    width = params.options.viewportSize.width / vp.zoom
    height = params.options.viewportSize.height / vp.zoom
  } else {
    const bounds = computeContentBounds(activeObjects, activeFrames)
    if (bounds) {
      minX = bounds.minX - pad
      minY = bounds.minY - pad
      width = Math.max(400, bounds.width + pad * 2)
      height = Math.max(300, bounds.height + pad * 2)
    }
  }

  const objMap = new Map(activeObjects.map((o) => [o.id, o]))
  const parts: string[] = []

  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(width)}" height="${Math.round(height)}" viewBox="${Math.round(minX)} ${Math.round(minY)} ${Math.round(width)} ${Math.round(height)}">`
  )
  parts.push(`<defs>
    <marker id="wb-arrow-end" markerWidth="10" markerHeight="10" refX="8" refY="3.5" orient="auto">
      <polygon points="0 0, 9 3.5, 0 7" fill="context-stroke" />
    </marker>
    <marker id="wb-arrow-start" markerWidth="10" markerHeight="10" refX="1" refY="3.5" orient="auto">
      <polygon points="9 0, 0 3.5, 9 7" fill="context-stroke" />
    </marker>
  </defs>`)
  parts.push(
    `<rect x="${Math.round(minX)}" y="${Math.round(minY)}" width="${Math.round(width)}" height="${Math.round(height)}" fill="#F6F8FB" />`
  )

  // Frames
  for (const f of activeFrames) {
    parts.push(`<g>`)
    parts.push(
      `<rect x="${f.x}" y="${f.y}" width="${f.width}" height="${f.height}" rx="18" fill="${escapeXml(f.color || "#FFFFFF")}" stroke="${escapeXml(f.borderColor || "#BBD7FD")}" stroke-width="1.5" />`
    )
    parts.push(
      `<rect x="${f.x}" y="${f.y}" width="${f.width}" height="42" rx="18" fill="${escapeXml(f.headerBg || "#EEF5FF")}" />`
    )
    parts.push(
      `<text x="${f.x + 16}" y="${f.y + 26}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600" fill="#07254A">${escapeXml(f.title)}</text>`
    )
    parts.push(`</g>`)
  }

  // Connections
  for (const c of params.connections) {
    const src = objMap.get(c.sourceObjectId)
    const tgt = objMap.get(c.targetObjectId)
    if (!src || !tgt) continue
    const geom = computeConnectionGeometry(c, src, tgt)
    const dash = getStrokeDashArray(c.strokeStyle)
    const mEnd = c.endArrow !== "none" ? ` marker-end="url(#wb-arrow-end)"` : ""
    const mStart = c.bidirectional || c.startArrow !== "none" ? ` marker-start="url(#wb-arrow-start)"` : ""
    parts.push(
      `<path d="${geom.path}" fill="none" stroke="${escapeXml(c.color || "#1267E6")}" stroke-width="${c.strokeWidth || 2}"${dash ? ` stroke-dasharray="${dash}"` : ""}${mStart}${mEnd} />`
    )
    if (c.label) {
      const lw = Math.max(46, c.label.length * 7 + 16)
      parts.push(
        `<rect x="${geom.labelPos.x - lw / 2}" y="${geom.labelPos.y - 11}" width="${lw}" height="22" rx="11" fill="#FFFFFF" stroke="#E3E8F0" stroke-width="1" />`
      )
      parts.push(
        `<text x="${geom.labelPos.x}" y="${geom.labelPos.y + 4}" text-anchor="middle" font-family="Inter, Segoe UI, sans-serif" font-size="11" font-weight="500" fill="#33445E">${escapeXml(c.label)}</text>`
      )
    }
  }

  // Objects
  for (const o of activeObjects) {
    const transform = o.rotation
      ? ` transform="rotate(${o.rotation} ${o.x + o.width / 2} ${o.y + o.height / 2})"`
      : ""
    parts.push(`<g opacity="${o.style.opacity ?? 1}"${transform}>`)

    if (o.type === "shape") {
      parts.push(renderShapeSvgElement(o))
      const label = o.content.text || o.content.title || ""
      if (label) {
        const lines = wrapTextLines(label, Math.max(10, Math.floor(o.width / 8)), 4)
        const startY = o.y + o.height / 2 - ((lines.length - 1) * 16) / 2 + 4
        lines.forEach((line, idx) => {
          parts.push(
            `<text x="${o.x + o.width / 2}" y="${startY + idx * 16}" text-anchor="middle" font-family="Inter, Segoe UI, sans-serif" font-size="${o.style.fontSize || 13}" font-weight="600" fill="${escapeXml(o.style.textColor || "#0B1B33")}">${escapeXml(line)}</text>`
          )
        })
      }
    } else if (o.type === "drawing" && Array.isArray(o.content.strokes)) {
      for (const stroke of o.content.strokes) {
        if (!stroke.points || stroke.points.length < 2) continue
        const pts = stroke.points.map((p) => `${o.x + p.x},${o.y + p.y}`).join(" ")
        parts.push(
          `<polyline points="${pts}" fill="none" stroke="${escapeXml(stroke.color || "#1267E6")}" stroke-width="${stroke.width || 3}" stroke-linecap="round" stroke-linejoin="round" />`
        )
      }
    } else if (o.type === "table" && o.content.tableData) {
      const td = o.content.tableData
      parts.push(
        `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="14" fill="#FFFFFF" stroke="#E3E8F0" stroke-width="1.5" />`
      )
      parts.push(
        `<text x="${o.x + 14}" y="${o.y + 24}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600" fill="#07254A">${escapeXml(o.content.title || "Tablo")}</text>`
      )
      const colW = (o.width - 20) / Math.max(1, td.cols)
      const rowH = Math.min(34, (o.height - 44) / Math.max(1, td.rows))
      td.cells.forEach((row, ri) => {
        row.forEach((cell, ci) => {
          if (cell.hiddenByMerge) return
          const cx = o.x + 10 + ci * colW
          const cy = o.y + 36 + ri * rowH
          parts.push(
            `<rect x="${cx}" y="${cy}" width="${colW * (cell.colSpan || 1)}" height="${rowH * (cell.rowSpan || 1)}" fill="${escapeXml(cell.bgColor || "#FFFFFF")}" stroke="#E3E8F0" stroke-width="1" />`
          )
          parts.push(
            `<text x="${cx + 8}" y="${cy + rowH * 0.62}" font-family="Inter, Segoe UI, sans-serif" font-size="11" font-weight="${cell.bold ? "600" : "400"}" fill="${escapeXml(cell.textColor || "#0B1B33")}">${escapeXml(cell.text.slice(0, 26))}</text>`
          )
        })
      })
    } else {
      // Sticky, MindMap, Checklist, Text, File, Image, ERP Card
      const r = o.style.borderRadius ?? 14
      parts.push(
        `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="${o.height}" rx="${r}" fill="${escapeXml(o.style.backgroundColor || "#FFFFFF")}" stroke="${escapeXml(o.style.borderColor || "#E3E8F0")}" stroke-width="${o.style.borderWidth ?? 1.5}" />`
      )
      if (o.type === "erp_card") {
        parts.push(
          `<rect x="${o.x}" y="${o.y}" width="${o.width}" height="28" rx="${r}" fill="#EEF5FF" />`
        )
        const modLabel = o.content.erpSnapshot?.entityLabel || "ERP Kaydı"
        parts.push(
          `<text x="${o.x + 12}" y="${o.y + 18}" font-family="Inter, Segoe UI, sans-serif" font-size="10" font-weight="600" fill="#1267E6">${escapeXml(modLabel.toUpperCase())}</text>`
        )
      }
      const title = o.content.title || o.content.text || ""
      const titleY = o.type === "erp_card" ? o.y + 48 : o.y + 26
      const titleLines = wrapTextLines(title, Math.max(14, Math.floor((o.width - 24) / 7.5)), 2)
      titleLines.forEach((line, idx) => {
        parts.push(
          `<text x="${o.x + 14}" y="${titleY + idx * 17}" font-family="Inter, Segoe UI, sans-serif" font-size="13" font-weight="600" fill="${escapeXml(o.style.textColor || "#0B1B33")}">${escapeXml(line)}</text>`
        )
      })
      const bodyText =
        o.type === "checklist" && Array.isArray(o.content.checklistItems)
          ? o.content.checklistItems.map((it) => `${it.done ? "[✓]" : "[ ]"} ${it.text}`).join(" • ")
          : o.content.description || (o.content.title && o.content.text !== o.content.title ? o.content.text : "") || ""
      if (bodyText) {
        const bodyLines = wrapTextLines(bodyText, Math.max(16, Math.floor((o.width - 24) / 6.5)), 4)
        bodyLines.forEach((line, idx) => {
          parts.push(
            `<text x="${o.x + 14}" y="${titleY + titleLines.length * 17 + 8 + idx * 15}" font-family="Inter, Segoe UI, sans-serif" font-size="11" fill="${escapeXml(o.style.textColor === "#FFFFFF" ? "#DCEAFE" : "#5B6B82")}">${escapeXml(line)}</text>`
          )
        })
      }
    }

    parts.push(`</g>`)
  }

  parts.push(`</svg>`)
  return { svg: parts.join("\n"), width: Math.round(width), height: Math.round(height) }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function exportBoardAsSvg(params: Parameters<typeof generateBoardSvg>[0], filename: string): void {
  const { svg } = generateBoardSvg(params)
  downloadBlob(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }), filename)
}

export async function exportBoardAsPng(
  params: Parameters<typeof generateBoardSvg>[0],
  filename: string,
  scale = 2
): Promise<void> {
  const { svg, width, height } = generateBoardSvg(params)
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
  const url = URL.createObjectURL(svgBlob)
  try {
    await new Promise<void>((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement("canvas")
        const safeScale = Math.min(scale, 4096 / Math.max(width, height, 1))
        canvas.width = Math.max(1, Math.round(width * safeScale))
        canvas.height = Math.max(1, Math.round(height * safeScale))
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          reject(new Error("Canvas context oluşturulamadı"))
          return
        }
        ctx.fillStyle = "#F6F8FB"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        canvas.toBlob((blob) => {
          if (blob) {
            downloadBlob(blob, filename)
            resolve()
          } else {
            reject(new Error("PNG dönüştürme başarısız"))
          }
        }, "image/png")
      }
      img.onerror = () => reject(new Error("SVG görseli yüklenemedi"))
      img.src = url
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function exportBoardAsPdf(
  params: Parameters<typeof generateBoardSvg>[0],
  filename: string
): Promise<void> {
  const { jsPDF } = await import("jspdf")
  const { svg, width, height } = generateBoardSvg(params)
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" })
  const url = URL.createObjectURL(svgBlob)
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const img = new Image()
      img.onload = () => {
        const canvas = document.createElement("canvas")
        const maxDim = 2400
        const ratio = Math.min(2, maxDim / Math.max(width, height, 1))
        canvas.width = Math.max(1, Math.round(width * ratio))
        canvas.height = Math.max(1, Math.round(height * ratio))
        const ctx = canvas.getContext("2d")
        if (!ctx) return reject(new Error("Canvas context hatası"))
        ctx.fillStyle = "#F6F8FB"
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL("image/png"))
      }
      img.onerror = () => reject(new Error("PDF görseli oluşturulamadı"))
      img.src = url
    })
    const orientation = width >= height ? "landscape" : "portrait"
    const pdf = new jsPDF({ orientation, unit: "pt", format: "a4" })
    const pageW = pdf.internal.pageSize.getWidth()
    const pageH = pdf.internal.pageSize.getHeight()
    const margin = 24
    const availW = pageW - margin * 2
    const availH = pageH - margin * 2 - 22
    const scale = Math.min(availW / width, availH / height)
    const drawW = width * scale
    const drawH = height * scale
    pdf.setFontSize(11)
    pdf.setTextColor(7, 37, 74)
    pdf.text(`Sunum ERP — ${params.board.title}`, margin, margin + 8)
    pdf.addImage(dataUrl, "PNG", margin + (availW - drawW) / 2, margin + 20, drawW, drawH)
    pdf.save(filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function exportBoardAsJson(
  payload: {
    board: Board
    objects: BoardObject[]
    connections: BoardConnection[]
    frames: BoardFrame[]
    layers: BoardLayer[]
  },
  filename: string
): void {
  const data = {
    schema: "sunum-erp-whiteboard-v1",
    exportedAt: new Date().toISOString(),
    ...payload,
  }
  downloadBlob(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" }),
    filename
  )
}

export function openBoardPrintView(params: Parameters<typeof generateBoardSvg>[0]): void {
  const { svg } = generateBoardSvg(params)
  const w = window.open("", "_blank", "noopener,noreferrer,width=1200,height=850")
  if (!w) return
  w.document.write(`<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${escapeXml(params.board.title)} — Yazdırma Görünümü</title>
<style>
  body { margin: 0; padding: 24px; background: #fff; font-family: Inter, Segoe UI, sans-serif; color: #0B1B33; }
  header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 12px; border-bottom: 1px solid #E3E8F0; margin-bottom: 16px; }
  h1 { font-size: 16px; margin: 0; color: #07254A; }
  .meta { font-size: 12px; color: #5B6B82; }
  svg { width: 100%; height: auto; max-height: 85vh; border: 1px solid #E3E8F0; border-radius: 12px; }
  @media print { body { padding: 0; } header { margin-bottom: 8px; } }
</style>
</head>
<body>
  <header>
    <h1>${escapeXml(params.board.title)}</h1>
    <div class="meta">Sunum ERP Akıllı Beyaz Tahta • ${new Date().toLocaleDateString("tr-TR")}</div>
  </header>
  ${svg}
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); }</script>
</body>
</html>`)
  w.document.close()
}
