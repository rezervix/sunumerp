/**
 * Sunum ERP — Finans Raporları Dışa Aktarma (CSV, Excel .xlsx, PDF .pdf)
 * Projenin mevcut `xlsx` ve `jspdf` kütüphanelerini kullanır.
 */

import * as XLSX from "xlsx"
import { jsPDF } from "jspdf"
import type { FinanceReportPayload } from "./planningIntegrationsAndReportingService"

function toAsciiPdfSafe(input: unknown): string {
  const s = String(input ?? "")
  const map: Record<string, string> = {
    ç: "c", Ç: "C", ğ: "g", Ğ: "G", ı: "i", İ: "I",
    ö: "o", Ö: "O", ş: "s", Ş: "S", ü: "u", Ü: "U", "₺": "TL ",
  }
  return s.replace(/[çÇğĞıİöÖşŞüÜ₺]/g, (ch) => map[ch] ?? ch)
}

function formatCell(val: any, format?: string): string {
  if (val === null || val === undefined) return "-"
  if (format === "currency") {
    return `${Number(val).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`
  }
  if (format === "percent") return `%${Number(val).toFixed(1)}`
  if (format === "number") return Number(val).toLocaleString("tr-TR")
  if (format === "date") {
    const d = new Date(val)
    return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleDateString("tr-TR")
  }
  return String(val)
}

export function exportFinanceReportToCsvBuffer(report: FinanceReportPayload): Buffer {
  const header = report.columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(";")
  const lines = report.rows.map((r) =>
    report.columns
      .map((c) => `"${formatCell(r[c.key], c.format).replace(/"/g, '""')}"`)
      .join(";")
  )
  // UTF-8 BOM for Excel TR compatibility
  return Buffer.from("\uFEFF" + [header, ...lines].join("\r\n"), "utf8")
}

export function exportFinanceReportToExcelBuffer(report: FinanceReportPayload): Buffer {
  const wb = XLSX.utils.book_new()
  const summaryRows = report.summaryCards.map((c) => ({
    Gösterge: c.label,
    Değer: c.value,
    Açıklama: c.hint || "-",
  }))
  const dataRows = report.rows.map((row) => {
    const mapped: Record<string, string | number> = {}
    for (const col of report.columns) {
      const raw = row[col.key]
      if (col.format === "currency" || col.format === "number" || col.format === "percent") {
        mapped[col.label] = raw === null || raw === undefined ? 0 : Number(raw)
      } else {
        mapped[col.label] = formatCell(raw, col.format)
      }
    }
    return mapped
  })

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(summaryRows.length > 0 ? summaryRows : [{ Bilgi: "Özet yok" }]),
    "Özet"
  )
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(dataRows.length > 0 ? dataRows : [{ Bilgi: "Kayıt yok" }]),
    "Rapor Verisi"
  )
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }))
}

export function exportFinanceReportToPdfBuffer(report: FinanceReportPayload): Buffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })

  doc.setFont("helvetica", "bold")
  doc.setFontSize(14)
  doc.text(toAsciiPdfSafe(`Sunum ERP Finans - ${report.title}`), 12, 15)

  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.text(
    toAsciiPdfSafe(
      `${report.subtitle} | Olusturma: ${new Date(report.generatedAt).toLocaleString("tr-TR")} | Kayit: ${report.rows.length}`
    ),
    12,
    21
  )
  doc.line(12, 24, 285, 24)

  let y = 31
  doc.setFontSize(9.5)
  report.summaryCards.slice(0, 4).forEach((card, idx) => {
    const x = 12 + idx * 68
    doc.setFont("helvetica", "bold")
    doc.text(toAsciiPdfSafe(card.label), x, y)
    doc.setFont("helvetica", "normal")
    doc.text(toAsciiPdfSafe(card.value), x, y + 5)
  })

  y = 43
  doc.line(12, y, 285, y)
  y += 6

  const visibleCols = report.columns.slice(0, 7)
  const colW = Math.floor(270 / Math.max(1, visibleCols.length))

  const drawHeader = () => {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.5)
    visibleCols.forEach((col, i) => {
      doc.text(toAsciiPdfSafe(col.label).slice(0, 20), 12 + i * colW, y)
    })
    doc.line(12, y + 2, 285, y + 2)
    y += 7
    doc.setFont("helvetica", "normal")
  }

  drawHeader()

  for (const row of report.rows) {
    if (y > 192) {
      doc.addPage()
      y = 18
      drawHeader()
    }
    visibleCols.forEach((col, i) => {
      doc.text(toAsciiPdfSafe(formatCell(row[col.key], col.format)).slice(0, 24), 12 + i * colW, y)
    })
    y += 6.2
  }

  return Buffer.from(doc.output("arraybuffer"))
}
