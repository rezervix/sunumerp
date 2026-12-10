"use client"

import React, { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { jsPDF } from "jspdf"
import { toast } from "sonner"
import { Printer, Download, Archive, ArrowLeft, CheckCircle2 } from "lucide-react"
import { formatMoney } from "../../components/types"

export default function QuotePrintPage() {
  const params = useParams()
  const id = params.id as string
  const [payload, setPayload] = useState<any | null>(null)
  const [loading, setLoading] = useState(true)
  const [archiving, setArchiving] = useState(false)

  useEffect(() => {
    if (!id) return
    let active = true
    fetch(`/api/calculator/v2/pdf-archive?calculationId=${encodeURIComponent(id)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active) setPayload(data)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const handleDownloadPdf = () => {
    if (!payload?.document) return
    const docData = payload.document
    const pdf = new jsPDF({ unit: "mm", format: "a4" })
    const cur = docData.currency || "TRY"

    pdf.setFontSize(16)
    pdf.text(String(payload.brand?.companyName || "Sunum ERP"), 14, 18)
    pdf.setFontSize(11)
    pdf.text(String(payload.pdfLabel || "Teklif"), 14, 25)

    pdf.setFontSize(9)
    pdf.text(`Tarih: ${new Date(docData.createdAt).toLocaleDateString("tr-TR")}`, 140, 18)
    if (docData.validUntil) {
      pdf.text(`Gecerlilik: ${new Date(docData.validUntil).toLocaleDateString("tr-TR")}`, 140, 24)
    }

    let y = 36
    pdf.setFontSize(12)
    pdf.text(String(docData.title || "Fiyat Teklifi"), 14, y)
    y += 7

    if (docData.customer) {
      pdf.setFontSize(9)
      pdf.text(
        `Musteri: ${docData.customer.company || docData.customer.name || "-"}`,
        14,
        y
      )
      y += 6
    }

    // Kalem başlıkları (maliyet/marj ASLA yok)
    y += 3
    pdf.setFontSize(9)
    pdf.text("Kalem", 14, y)
    pdf.text("Miktar", 105, y)
    pdf.text("Birim Fiyat", 128, y)
    pdf.text("KDV", 155, y)
    pdf.text("Tutar", 172, y)
    y += 3
    pdf.line(14, y, 196, y)
    y += 6

    for (const line of docData.lines || []) {
      if (y > 260) {
        pdf.addPage()
        y = 20
      }
      pdf.text(String(line.name || "").slice(0, 46), 14, y)
      pdf.text(`${line.quantity} ${line.unitCode || ""}`, 105, y)
      pdf.text(`${Number(line.unitPrice || 0).toFixed(2)}`, 128, y)
      pdf.text(`%${Number(line.taxRatePercent || 0)}`, 155, y)
      pdf.text(`${Number(line.lineGrossAmount || 0).toFixed(2)} ${cur}`, 172, y)
      y += 6
    }

    y += 4
    pdf.line(120, y, 196, y)
    y += 6
    pdf.text(`Ara Toplam: ${Number(docData.subtotalAmount || 0).toFixed(2)} ${cur}`, 125, y)
    y += 5
    if (Number(docData.discountAmount || 0) > 0) {
      pdf.text(`Iskonto: -${Number(docData.discountAmount || 0).toFixed(2)} ${cur}`, 125, y)
      y += 5
    }
    pdf.text(`KDV Toplam: ${Number(docData.taxAmount || 0).toFixed(2)} ${cur}`, 125, y)
    y += 5
    if (Number(docData.withholdingAmount || 0) > 0) {
      pdf.text(`Tevkifat (Alici KDV): -${Number(docData.withholdingAmount || 0).toFixed(2)} ${cur}`, 125, y)
      y += 5
    }
    pdf.setFontSize(11)
    pdf.text(`GENEL TOPLAM: ${Number(docData.grandTotal || 0).toFixed(2)} ${cur}`, 125, y + 2)
    y += 12

    if (docData.termsText) {
      pdf.setFontSize(9)
      pdf.text("Sart ve Kosullar:", 14, y)
      y += 5
      const splitTerms = pdf.splitTextToSize(String(docData.termsText), 180)
      pdf.text(splitTerms.slice(0, 18), 14, y)
    }

    pdf.save(payload.fileName || `${payload.pdfLabel || "Teklif"}.pdf`)
    toast.success(`${payload.fileName} indirildi.`)
  }

  const handleArchiveSnapshot = async () => {
    setArchiving(true)
    try {
      const res = await fetch("/api/calculator/v2/pdf-archive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive", calculationId: id }),
      })
      if (!res.ok) throw new Error()
      toast.success("Sürüm PDF arşivi kaydedildi.")
    } catch {
      toast.error("Arşivleme başarısız.")
    } finally {
      setArchiving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--page)] text-[var(--text-muted)] text-sm">
        Teklif belgesi hazırlanıyor...
      </div>
    )
  }

  if (!payload?.document) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--page)] text-[var(--text)] text-sm">
        Teklif belgesi bulunamadı veya görüntüleme yetkiniz yok.
      </div>
    )
  }

  const doc = payload.document
  const cur = doc.currency || "TRY"

  return (
    <div className="min-h-screen bg-[var(--page)] py-8 px-4 print:bg-[var(--bg)] print:p-0">
      {/* Yazdırma dışı kontrol çubuğu */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a
          href="/dashboard/hesaplama-araci"
          className="px-3.5 py-2 rounded-full text-xs border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center gap-1.5"
        >
          <ArrowLeft className="size-3.5" />
          Hesaplama Aracına Dön
        </a>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={archiving}
            onClick={handleArchiveSnapshot}
            className="px-3.5 py-2 rounded-full text-xs border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:border-[var(--brand-line)] flex items-center gap-1.5 cursor-pointer"
          >
            <Archive className="size-3.5" />
            {archiving ? "Arşivleniyor..." : "Sürümü Arşivle"}
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            className="px-3.5 py-2 rounded-full text-xs border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="size-3.5" />
            PDF İndir ({payload.fileName})
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="size-3.5" />
            Yazdır
          </button>
        </div>
      </div>

      {/* Yazdırılabilir A4 Teklif Belgesi (Maliyet / Marj ASLA Yer Almaz) */}
      <div className="max-w-4xl mx-auto rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-8 sm:p-10 shadow-sm space-y-8 print:border-0 print:shadow-none print:rounded-none">
        {/* Üst Firma Kimliği & Belge Etiketi */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-6">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2">
              <div className="size-9 rounded-xl bg-gradient-to-br from-[var(--brand)] to-[var(--navy)] text-white flex items-center justify-center font-semibold text-sm">
                {(payload.brand?.companyName || "SE").slice(0, 2).toUpperCase()}
              </div>
              <div>
                <h1 className="text-xl font-semibold text-[var(--navy)]">
                  {payload.brand?.companyName || "Sunum ERP"}
                </h1>
                <p className="text-xs text-[var(--text-muted)]">
                  {payload.brand?.productName || "Kurumsal Teklif Belgesi"}
                </p>
              </div>
            </div>
          </div>

          <div className="text-right space-y-1">
            <span className="inline-block px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
              {payload.pdfLabel}
            </span>
            <p className="text-xs text-[var(--text-muted)] font-mono">
              Düzenleme: {new Date(doc.createdAt).toLocaleDateString("tr-TR")}
            </p>
            {doc.validUntil && (
              <p className="text-xs text-[var(--text-2)] font-mono font-medium">
                Geçerlilik: {new Date(doc.validUntil).toLocaleDateString("tr-TR")}
              </p>
            )}
          </div>
        </div>

        {/* Teklif Başlığı ve Müşteri Bilgileri */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="space-y-1">
            <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">Teklif Konusu</p>
            <h2 className="text-lg font-semibold text-[var(--text)]">{doc.title}</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Para Birimi: <strong className="font-mono text-[var(--text)]">{cur}</strong> • Sürüm:{" "}
              <strong className="font-mono text-[var(--text)]">v{doc.versionNo}</strong>
            </p>
          </div>

          {doc.customer && (
            <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-1 text-xs">
              <p className="uppercase tracking-wider text-[var(--text-muted)] font-medium">Sayın / Firma</p>
              <p className="text-sm font-semibold text-[var(--text)]">
                {doc.customer.company || doc.customer.name}
              </p>
              {doc.customer.company && doc.customer.name && (
                <p className="text-[var(--text-2)]">İlgili: {doc.customer.name}</p>
              )}
              {doc.customer.address && <p className="text-[var(--text-muted)]">{doc.customer.address}</p>}
            </div>
          )}
        </div>

        {/* Kalem Tablosu */}
        <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--page)] text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
              <tr>
                <th className="px-4 py-3 font-medium">#</th>
                <th className="px-4 py-3 font-medium">Ürün / Hizmet Açıklaması</th>
                <th className="px-4 py-3 font-medium text-right">Miktar</th>
                <th className="px-4 py-3 font-medium text-right">Birim Fiyat</th>
                <th className="px-4 py-3 font-medium text-right">KDV</th>
                <th className="px-4 py-3 font-medium text-right">Net Tutar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {(doc.lines || []).map((l: any, idx: number) => (
                <tr key={idx}>
                  <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[var(--text)]">{l.name}</p>
                    {l.description && (
                      <p className="text-[var(--text-muted)] mt-0.5">{l.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[var(--text-2)] whitespace-nowrap">
                    {l.quantity} {l.unitCode}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[var(--text-2)] whitespace-nowrap">
                    {formatMoney(l.unitPrice, cur)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[var(--text-muted)]">
                    %{l.taxRatePercent}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--text)] whitespace-nowrap">
                    {formatMoney(l.lineNetAmount, cur)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Alternatif Senaryolar (Varsa) */}
        {Array.isArray(doc.scenarios) && doc.scenarios.length > 0 && (
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Seçenekli Teklif Senaryoları
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {doc.scenarios.map((s: any) => (
                <div
                  key={s.scenarioKey}
                  className={`rounded-xl border p-4 space-y-1.5 text-xs ${
                    s.isCustomerSelected || s.isRecommended
                      ? "border-[var(--brand-line)] bg-[var(--brand-soft)]"
                      : "border-[var(--line)] bg-[var(--page)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text)]">
                      {s.scenarioKey} — {s.name}
                    </span>
                    {s.isCustomerSelected && (
                      <span className="inline-flex items-center gap-1 text-[var(--ok)] font-medium">
                        <CheckCircle2 className="size-3.5" /> Seçilen
                      </span>
                    )}
                  </div>
                  {s.description && <p className="text-[var(--text-muted)]">{s.description}</p>}
                  {s.deliveryDays && (
                    <p className="text-[var(--text-2)]">Tahmini Teslim: {s.deliveryDays} iş günü</p>
                  )}
                  <p className="text-sm font-mono font-semibold text-[var(--brand)] pt-1">
                    {formatMoney(s.grandTotal, s.currency)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Vergi Dökümü ve Genel Toplam */}
        <div className="flex justify-end">
          <div className="w-full sm:w-80 rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-2 text-xs font-mono">
            <div className="flex justify-between text-[var(--text-2)]">
              <span>Ara Toplam</span>
              <span>{formatMoney(doc.subtotalAmount, cur)}</span>
            </div>
            {doc.discountAmount > 0 && (
              <div className="flex justify-between text-[var(--ok)]">
                <span>Toplam İskonto</span>
                <span>−{formatMoney(doc.discountAmount, cur)}</span>
              </div>
            )}
            <div className="flex justify-between text-[var(--text-2)]">
              <span>Hesaplanan KDV</span>
              <span>{formatMoney(doc.taxAmount, cur)}</span>
            </div>
            {doc.withholdingAmount > 0 && (
              <div className="flex justify-between text-[var(--brand)]">
                <span>Tevkifat (Alıcı KDV Payı)</span>
                <span>−{formatMoney(doc.withholdingAmount, cur)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2 border-t border-[var(--line)] text-sm font-semibold text-[var(--navy)]">
              <span>GENEL TOPLAM</span>
              <span>{formatMoney(doc.grandTotal, cur)}</span>
            </div>
          </div>
        </div>

        {/* Şart ve Koşullar */}
        {doc.termsText && (
          <div className="border-t border-[var(--line)] pt-5 space-y-1.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Teklif Şart ve Koşulları
            </h3>
            <p className="text-xs text-[var(--text-2)] whitespace-pre-line leading-relaxed">
              {doc.termsText}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
