"use client"

import React, { useEffect, useRef, useState } from "react"
import { useParams } from "next/navigation"
import {
  CheckCircle2,
  XCircle,
  MessageSquare,
  Calendar,
  Eraser,
  ShieldCheck,
  AlertTriangle,
} from "lucide-react"

function fmt(amount: number, currency = "TRY") {
  const sym = currency === "USD" ? "$" : currency === "EUR" ? "€" : currency === "GBP" ? "£" : "₺"
  return `${(Number.isFinite(amount) ? amount : 0).toLocaleString("tr-TR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${sym}`
}

export default function PublicQuoteApprovalPage() {
  const params = useParams()
  const token = params.token as string

  const [data, setData] = useState<any | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>("")
  const [customerName, setCustomerName] = useState("")
  const [customerNote, setCustomerNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submittedResult, setSubmittedResult] = useState<{
    action: string
    recordedAt: string
  } | null>(null)

  // Yerel Canvas İmza Alanı (fare + dokunmatik, yeni kütüphane YOK)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawingRef = useRef(false)
  const [hasSignature, setHasSignature] = useState(false)

  useEffect(() => {
    if (!token) return
    let active = true
    fetch(`/api/teklif-onay/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}))
        if (!r.ok) {
          throw new Error(json.error || "Teklif bağlantısı açılamadı.")
        }
        return json
      })
      .then((json) => {
        if (!active) return
        setData(json)
        const preSelected =
          json.scenarios?.find((s: any) => s.isCustomerSelected) ||
          json.scenarios?.find((s: any) => s.isRecommended) ||
          json.scenarios?.[0]
        if (preSelected) setSelectedScenarioId(preSelected.id)
        if (json.quote?.customerTitle) setCustomerName(json.quote.customerTitle)
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Bağlantı geçersiz.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const rect = canvas.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    }
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    canvas.setPointerCapture(e.pointerId)
    drawingRef.current = true
    const pt = getPoint(e)
    ctx.beginPath()
    ctx.moveTo(pt.x, pt.y)
    ctx.lineWidth = 2.2
    ctx.lineCap = "round"
    const inkColor =
      typeof window !== "undefined"
        ? getComputedStyle(document.documentElement).getPropertyValue("--text").trim()
        : ""
    ctx.strokeStyle = inkColor || "black"
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (!ctx) return
    const pt = getPoint(e)
    ctx.lineTo(pt.x, pt.y)
    ctx.stroke()
    setHasSignature(true)
  }

  const handlePointerUp = () => {
    drawingRef.current = false
  }

  const clearSignature = () => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext("2d")
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height)
    }
    setHasSignature(false)
  }

  const handleSubmit = async (action: "accepted" | "rejected" | "revision_requested") => {
    if (customerName.trim().length < 2) {
      setErrorMsg("Lütfen ad soyad / yetkili bilginizi girin.")
      return
    }
    setErrorMsg(null)
    setSubmitting(true)
    try {
      const signatureDataUrl =
        hasSignature && canvasRef.current ? canvasRef.current.toDataURL("image/png") : null
      const res = await fetch(`/api/teklif-onay/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          selectedScenarioId: selectedScenarioId || null,
          customerName: customerName.trim(),
          customerNote: customerNote.trim() || null,
          signatureDataUrl,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || "Yanıt kaydedilemedi.")
      setSubmittedResult({ action, recordedAt: json.recordedAt })
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "İşlem sırasında hata oluştu.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--page)] text-[var(--text-muted)] text-sm">
        Teklif bilgileri yükleniyor...
      </div>
    )
  }

  if (!data?.quote) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--page)] p-6">
        <div className="max-w-md w-full rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-8 text-center space-y-3 shadow-sm">
          <AlertTriangle className="size-10 text-[var(--warn)] mx-auto" />
          <h1 className="text-lg font-semibold text-[var(--text)]">Bağlantı Kullanılamıyor</h1>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {errorMsg || "Teklif onay bağlantısı bulunamadı veya geçerlilik süresi doldu."}
          </p>
        </div>
      </div>
    )
  }

  const q = data.quote
  const cur = q.currency || "TRY"

  return (
    <div className="min-h-screen bg-[var(--page)] py-8 px-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Üst Kart: Firma ve Teklif Özeti */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-5">
            <div>
              <p className="text-xs font-medium text-[var(--brand)]">
                {data.brand?.companyName || "Sunum ERP"} — Müşteri Teklif Onayı
              </p>
              <h1 className="text-xl sm:text-2xl font-semibold text-[var(--text)] mt-1">
                {q.title}
              </h1>
              {q.customerTitle && (
                <p className="text-xs text-[var(--text-muted)] mt-1">Sayın {q.customerTitle}</p>
              )}
            </div>
            <div className="text-right space-y-1">
              <span className="inline-block px-3 py-1 rounded-full text-xs font-mono font-semibold bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
                {q.pdfLabel}
              </span>
              {q.validUntil && (
                <p className="text-xs text-[var(--text-muted)] flex items-center justify-end gap-1 font-mono">
                  <Calendar className="size-3.5" />
                  Son Geçerlilik: {new Date(q.validUntil).toLocaleDateString("tr-TR")}
                </p>
              )}
            </div>
          </div>

          {/* Seçenekli Senaryo Seçimi (Varsa) */}
          {Array.isArray(data.scenarios) && data.scenarios.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Teklif Seçenekleri (Tercih Ettiğiniz Senaryoyu Seçin)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {data.scenarios.map((s: any) => {
                  const active = selectedScenarioId === s.id
                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={!data.share?.allowScenarioSelect}
                      onClick={() => setSelectedScenarioId(s.id)}
                      className={`text-left rounded-xl border p-4 space-y-1.5 transition-all cursor-pointer ${
                        active
                          ? "border-[var(--brand)] bg-[var(--brand-soft)] shadow-xs"
                          : "border-[var(--line)] bg-[var(--page)] hover:border-[var(--brand-line)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text)]">
                          {s.scenarioKey} — {s.name}
                        </span>
                        {s.isRecommended && (
                          <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--ok-soft)] text-[var(--ok)]">
                            Önerilen
                          </span>
                        )}
                      </div>
                      {s.description && (
                        <p className="text-xs text-[var(--text-muted)]">{s.description}</p>
                      )}
                      {s.deliveryDays && (
                        <p className="text-xs text-[var(--text-2)]">
                          Teslim süresi: {s.deliveryDays} iş günü
                        </p>
                      )}
                      <p className="text-base font-mono font-semibold text-[var(--brand)] pt-1">
                        {fmt(s.grandTotal, s.currency)}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Kalem Tablosu */}
          <div className="overflow-x-auto border border-[var(--line)] rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] uppercase border-b border-[var(--line)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Ürün / Hizmet</th>
                  <th className="px-4 py-3 font-medium text-right">Miktar</th>
                  <th className="px-4 py-3 font-medium text-right">Birim Fiyat</th>
                  <th className="px-4 py-3 font-medium text-right">KDV</th>
                  <th className="px-4 py-3 font-medium text-right">Toplam</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {(data.lines || []).map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[var(--text)]">{l.name}</p>
                      {l.description && (
                        <p className="text-[var(--text-muted)]">{l.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--text-2)]">
                      {l.quantity} {l.unitCode}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--text-2)]">
                      {fmt(l.unitPrice, cur)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--text-muted)]">
                      %{l.taxRatePercent}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--text)]">
                      {fmt(l.lineGrossAmount, cur)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Toplamlar */}
          <div className="flex justify-end">
            <div className="w-full sm:w-80 rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between text-[var(--text-2)]">
                <span>Ara Toplam</span>
                <span>{fmt(q.subtotalAmount, cur)}</span>
              </div>
              {q.discountAmount > 0 && (
                <div className="flex justify-between text-[var(--ok)]">
                  <span>İskonto</span>
                  <span>−{fmt(q.discountAmount, cur)}</span>
                </div>
              )}
              <div className="flex justify-between text-[var(--text-2)]">
                <span>KDV Toplam</span>
                <span>{fmt(q.taxAmount, cur)}</span>
              </div>
              {q.withholdingAmount > 0 && (
                <div className="flex justify-between text-[var(--brand)]">
                  <span>Tevkifat (Alıcı KDV)</span>
                  <span>−{fmt(q.withholdingAmount, cur)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[var(--line)] text-sm font-semibold text-[var(--brand)]">
                <span>Genel Toplam</span>
                <span>{fmt(q.grandTotal, cur)}</span>
              </div>
            </div>
          </div>

          {/* Şartlar */}
          {q.termsText && (
            <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 text-xs space-y-1">
              <p className="font-semibold text-[var(--text-2)]">Şart ve Koşullar</p>
              <p className="text-[var(--text-muted)] whitespace-pre-line leading-relaxed">
                {q.termsText}
              </p>
            </div>
          )}
        </div>

        {/* Alt Kart: Müşteri Onayı Kaydı Formu */}
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-6 sm:p-8 shadow-sm space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[var(--text)] flex items-center gap-2">
              <ShieldCheck className="size-5 text-[var(--brand)]" />
              Müşteri Onayı Kaydı
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Aşağıdaki yanıtınız tarih/saat damgalı müşteri onayı kaydı olarak sistemde saklanır.
              (Bu alan 5070 sayılı kanun kapsamındaki nitelikli elektronik imza yerine geçmez; ticari teyit kaydıdır.)
            </p>
          </div>

          {submittedResult ? (
            <div className="rounded-xl border border-[var(--ok)]/30 bg-[var(--ok-soft)] p-5 text-xs text-[var(--ok)] space-y-1">
              <p className="text-sm font-semibold flex items-center gap-2">
                <CheckCircle2 className="size-5" />
                Müşteri Onayı Kaydınız Alındı
              </p>
              <p>
                Karar:{" "}
                <strong>
                  {submittedResult.action === "accepted"
                    ? "Kabul Edildi"
                    : submittedResult.action === "rejected"
                      ? "Reddedildi"
                      : "Revize İstendi"}
                </strong>{" "}
                • Kayıt Zamanı: {new Date(submittedResult.recordedAt).toLocaleString("tr-TR")}
              </p>
            </div>
          ) : (
            <>
              {data.latestResponse && (
                <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] px-4 py-3 text-xs text-[var(--brand)]">
                  Önceki yanıt: <strong>{data.latestResponse.customerName}</strong> (
                  {data.latestResponse.action}) —{" "}
                  {new Date(data.latestResponse.respondedAt).toLocaleString("tr-TR")}
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-[var(--bad)]/30 bg-[var(--bad-soft)] px-4 py-2.5 text-xs text-[var(--bad)]">
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <label className="font-medium text-[var(--text-2)]">Ad Soyad / Yetkili *</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ör: Ahmet Yılmaz"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] text-[var(--text)]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="font-medium text-[var(--text-2)]">
                    Not / Revize Talebi (Opsiyonel)
                  </label>
                  <input
                    type="text"
                    value={customerNote}
                    onChange={(e) => setCustomerNote(e.target.value)}
                    placeholder="Teslim tarihi, kapsam veya ek notunuz..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] text-[var(--text)]"
                  />
                </div>
              </div>

              {data.share?.allowSignature && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <label className="font-medium text-[var(--text-2)]">
                      Müşteri Onay İmzası (Fare veya Parmakla Çizin — Opsiyonel)
                    </label>
                    <button
                      type="button"
                      onClick={clearSignature}
                      className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
                    >
                      <Eraser className="size-3.5" />
                      Temizle
                    </button>
                  </div>
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={160}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                    className="w-full h-36 rounded-xl border border-dashed border-[var(--brand-line)] bg-[var(--page)] touch-none cursor-crosshair"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("accepted")}
                  className="flex-1 min-w-40 py-3 px-5 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="size-4" />
                  Teklifi Kabul Et
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("revision_requested")}
                  className="py-3 px-5 rounded-full text-xs font-medium border border-[var(--warn)]/40 bg-[var(--warn-soft)] text-[var(--warn)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <MessageSquare className="size-4" />
                  Revize İste
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmit("rejected")}
                  className="py-3 px-5 rounded-full text-xs font-medium border border-[var(--bad)]/40 bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="size-4" />
                  Reddet
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
