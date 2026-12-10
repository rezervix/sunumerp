"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileSpreadsheet,
  FileText,
  Plus,
  RefreshCw,
  ScanLine,
  Send,
  XCircle,
} from "lucide-react"

type SubTab = "FATURALAR" | "YENI_FATURA" | "OCR"

export default function InvoicesAndEDocPage() {
  const [tab, setTab] = useState<SubTab>("FATURALAR")
  const [data, setData] = useState<any>(null)
  const [parties, setParties] = useState<any[]>([])
  const [cashBankAccounts, setCashBankAccounts] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [typeFilter, setTypeFilter] = useState("ALL")
  const [xmlModal, setXmlModal] = useState<any>(null)
  const [payModal, setPayModal] = useState<any>(null)
  const [payAmount, setPayAmount] = useState(0)
  const [payAccountId, setPayAccountId] = useState("")

  const [invForm, setInvForm] = useState({
    invoiceType: "SALES",
    eDocProfile: "E_FATURA",
    currentAccountId: "",
    currency: "TRY",
    withholdingRatePct: 0,
    installmentCount: 1,
    notes: "",
    lines: [{ name: "", quantity: 1, unitPrice: 0, discountPct: 0, vatRate: 20 }],
  })

  const [ocrForm, setOcrForm] = useState({
    fileName: "shell_yakit_aralik_22500TL_FTR-2026-99102.pdf",
    rawHintText: "FTR-2026-99102 2026-12-09 Shell Petrol 22500 TL VKN 6440019283",
    docType: "INVOICE",
  })

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const qs = typeFilter !== "ALL" ? `?invoiceType=${typeFilter}` : ""
      const [invRes, caRes, trRes] = await Promise.all([
        fetch(`/api/finance/invoices${qs}`),
        fetch("/api/finance/current-accounts"),
        fetch("/api/finance/treasury"),
      ])
      if (invRes.ok) setData(await invRes.json())
      if (caRes.ok) {
        const cj = await caRes.json()
        setParties(cj.accounts || [])
      }
      if (trRes.ok) {
        const tj = await trRes.json()
        const accs = tj.cashPosition?.accounts || []
        setCashBankAccounts(accs)
        if (accs.length > 0 && !payAccountId) setPayAccountId(accs.find((a: any) => a.accountKind === "BANK")?.id || accs[0].id)
      }
    } catch {
      toast.error("Fatura verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [typeFilter, payAccountId])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const postAction = async (payload: Record<string, any>, msg: string) => {
    const res = await fetch("/api/finance/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (res.ok) {
      toast.success(msg)
      await loadAll()
      return json
    }
    toast.error(json.error || "İşlem başarısız.")
    return null
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Faturalar, E-Dönüşüm & Akıllı Belge (OCR)"
        subtitle="Satış / Alış / İade Faturaları · e-Fatura, e-Arşiv, e-İrsaliye (Demo GİB Simülatörü / Harici Entegratör) · 3-Yönlü PO Eşleştirme · Akıllı OCR Muhasebe Kategorilendirme"
        actions={
          <button onClick={loadAll} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      {/* Mevzuat & Demo Simülatör Şeffaflık Bandı */}
      <div className="p-3.5 rounded-2xl bg-[var(--brand-soft)] border border-[var(--brand-line)] text-xs text-[var(--navy)] flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>E-Dönüşüm & Vergi Bilgisi:</strong> {data?.taxConfig?.disclaimer || "KDV ve tevkifat oranları yapılandırılabilir tablolardan okunur. Gerçek GİB bağlantısı tanımlı değilse tüm e-belge gönderimleri Demo Simülatör olarak açıkça işaretlenir."}
        </span>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "FATURALAR", label: `Fatura & E-Belge Arşivi (${(data?.invoices || []).length})` },
          { key: "YENI_FATURA", label: "+ Yeni Fatura / E-Belge Oluştur" },
          { key: "OCR", label: `Akıllı Belge & OCR İşleme (${(data?.smartDocuments || []).length})` },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as SubTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              tab === t.key ? "bg-[var(--brand)] text-white" : "bg-[var(--muted-bg)] text-[var(--text-2)] hover:bg-[var(--brand-soft)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 1. FATURA LİSTESİ */}
      {tab === "FATURALAR" && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><FileSpreadsheet className="size-4 text-[var(--brand)]" /> Fatura Listesi</h3>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
              <option value="ALL">Tüm Faturalar</option>
              <option value="SALES">Satış Faturaları</option>
              <option value="PURCHASE">Alış Faturaları</option>
              <option value="SALES_RETURN">Satış İade</option>
              <option value="PURCHASE_RETURN">Alış İade</option>
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-3">Fatura No & E-Belge</th>
                  <th className="px-4 py-3">Cari Hesap</th>
                  <th className="px-4 py-3">Tarih / Vade</th>
                  <th className="px-4 py-3 text-right">Genel Toplam</th>
                  <th className="px-4 py-3 text-right">Kalan</th>
                  <th className="px-4 py-3">Durum & 3-Yönlü Eşleşme</th>
                  <th className="px-4 py-3 text-right">İşlemler</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {(data?.invoices || []).map((inv: any) => (
                  <tr key={inv.id} className="hover:bg-[var(--muted-bg)]/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-[var(--navy)]">{inv.invoiceNo}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {inv.invoiceType} · {inv.eDocProfile} · <span className="font-mono">{inv.providerMode}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[var(--text)]">{inv.partyTitle}</div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[200px]">{inv.gibStatusText}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      <div>{new Date(inv.invoiceDate).toLocaleDateString("tr-TR")}</div>
                      <div className={inv.isOverdue ? "text-[var(--bad)] font-semibold" : "text-[var(--text-muted)]"}>
                        Vade: {new Date(inv.dueDate).toLocaleDateString("tr-TR")}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">
                      {Number(inv.grandTotal).toLocaleString("tr-TR")} {inv.currency}
                      {inv.currency !== "TRY" && (
                        <div className="text-[10px] text-[var(--text-muted)]">Kur: {inv.exchangeRate} (₺{Number(inv.baseGrandTotal).toLocaleString("tr-TR")})</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      {Number(inv.remainingAmount).toLocaleString("tr-TR")} {inv.currency}
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-medium ${inv.status === "PAID" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : inv.status === "OVERDUE" || inv.status === "CANCELLED" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : "bg-[var(--brand-soft)] text-[var(--brand)]"}`}>
                        {inv.status}
                      </span>
                      {inv.threeWayMatchStatus && inv.threeWayMatchStatus !== "NOT_APPLICABLE" && (
                        <div className={`text-[10px] font-mono ${inv.threeWayMatchStatus === "MATCHED" ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                          3-Yönlü PO: {inv.threeWayMatchStatus}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end flex-wrap gap-1">
                        {!["PAID", "CANCELLED"].includes(inv.status) && (
                          <button
                            onClick={() => {
                              setPayModal(inv)
                              setPayAmount(Number(inv.remainingAmount))
                            }}
                            className="px-2 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CreditCard className="size-3" /> Tahsil/Öde
                          </button>
                        )}
                        {inv.gibStatusCode === "TASLAK" && inv.status !== "CANCELLED" && (
                          <button
                            onClick={() => postAction({ action: "SUBMIT_EDOC", invoiceId: inv.id }, "Demo GİB Simülatörüne gönderildi.")}
                            className="px-2 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="size-3" /> Demo GİB
                          </button>
                        )}
                        {inv.xmlArchive && (
                          <button onClick={() => setXmlModal(inv)} className="px-2 py-1 rounded-lg border border-[var(--line)] text-[10px] inline-flex items-center gap-1 cursor-pointer">
                            <FileText className="size-3" /> XML
                          </button>
                        )}
                        {inv.status !== "CANCELLED" && inv.status !== "PAID" && (
                          <button onClick={() => postAction({ action: "CANCEL_INVOICE", invoiceId: inv.id }, "Fatura iptal edildi ve muhasebe ters kaydı oluşturuldu.")} className="p-1 rounded-lg text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer" title="İptal Et">
                            <XCircle className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. YENİ FATURA OLUŞTURMA */}
      {tab === "YENI_FATURA" && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><Plus className="size-4 text-[var(--brand)]" /> Yeni Satış / Alış / İade Faturası</h3>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
            <select value={invForm.invoiceType} onChange={(e) => setInvForm({ ...invForm, invoiceType: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="SALES">Satış Faturası</option>
              <option value="PURCHASE">Alış Faturası</option>
              <option value="SALES_RETURN">Satış İade</option>
              <option value="PURCHASE_RETURN">Alış İade</option>
            </select>
            <select value={invForm.eDocProfile} onChange={(e) => setInvForm({ ...invForm, eDocProfile: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="E_FATURA">e-Fatura</option>
              <option value="E_ARSIV">e-Arşiv</option>
              <option value="E_IRSALIYE">e-İrsaliye</option>
              <option value="PAPER">Matbu Fatura</option>
            </select>
            <select value={invForm.currentAccountId} onChange={(e) => setInvForm({ ...invForm, currentAccountId: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="">Cari Hesap Seçiniz *</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.currency})</option>)}
            </select>
            <select value={invForm.currency} onChange={(e) => setInvForm({ ...invForm, currency: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="TRY">TRY</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option>
            </select>
            <select value={invForm.withholdingRatePct} onChange={(e) => setInvForm({ ...invForm, withholdingRatePct: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value={0}>Tevkifat Yok</option>
              {(data?.taxConfig?.withholdingRates || []).map((w: any) => (
                <option key={w.id} value={w.ratePercent}>{w.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            {invForm.lines.map((l, i) => (
              <div key={i} className="grid grid-cols-1 md:grid-cols-12 gap-2">
                <input placeholder="Ürün / Hizmet Kalemi *" value={l.name} onChange={(e) => { const n = [...invForm.lines]; n[i].name = e.target.value; setInvForm({ ...invForm, lines: n }) }} className="md:col-span-5 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <input type="number" placeholder="Miktar" value={l.quantity} onChange={(e) => { const n = [...invForm.lines]; n[i].quantity = Number(e.target.value) || 1; setInvForm({ ...invForm, lines: n }) }} className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input type="number" placeholder="Birim Fiyat" value={l.unitPrice || ""} onChange={(e) => { const n = [...invForm.lines]; n[i].unitPrice = Number(e.target.value) || 0; setInvForm({ ...invForm, lines: n }) }} className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input type="number" placeholder="İskonto %" value={l.discountPct || ""} onChange={(e) => { const n = [...invForm.lines]; n[i].discountPct = Number(e.target.value) || 0; setInvForm({ ...invForm, lines: n }) }} className="md:col-span-1 px-2 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <select value={l.vatRate} onChange={(e) => { const n = [...invForm.lines]; n[i].vatRate = Number(e.target.value); setInvForm({ ...invForm, lines: n }) }} className="md:col-span-2 px-2 py-2 text-xs rounded-xl border border-[var(--line)]">
                  {(data?.taxConfig?.taxRates || [{ rate: 20, name: "%20 KDV" }, { rate: 10, name: "%10 KDV" }, { rate: 1, name: "%1 KDV" }, { rate: 0, name: "%0" }]).map((t: any) => (
                    <option key={t.rate} value={t.rate}>{t.name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button onClick={() => setInvForm({ ...invForm, lines: [...invForm.lines, { name: "", quantity: 1, unitPrice: 0, discountPct: 0, vatRate: 20 }] })} className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs cursor-pointer">+ Kalem Ekle</button>
            <button
              onClick={async () => {
                if (!invForm.currentAccountId || !invForm.lines[0]?.name) return toast.error("Cari hesap ve en az bir kalem giriniz.")
                const ok = await postAction({ action: "CREATE_INVOICE", data: invForm }, "Fatura oluşturuldu, cari hesaba, takvime ve muhasebeye işlendi.")
                if (ok) {
                  setInvForm({ invoiceType: "SALES", eDocProfile: "E_FATURA", currentAccountId: "", currency: "TRY", withholdingRatePct: 0, installmentCount: 1, notes: "", lines: [{ name: "", quantity: 1, unitPrice: 0, discountPct: 0, vatRate: 20 }] })
                  setTab("FATURALAR")
                }
              }}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white text-xs font-medium cursor-pointer"
            >
              Faturayı Kes & Muhasebeleştir
            </button>
          </div>
        </div>
      )}

      {/* 3. AKILLI BELGE & OCR */}
      {tab === "OCR" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><ScanLine className="size-4 text-[var(--brand)]" /> Akıllı Belge Yükleme & Demo OCR Kategorilendirme</h3>
            <p className="text-xs text-[var(--text-muted)]">Belge dosya adı veya ham metin ipucundan belge no, tarih, VKN, tedarikçi, KDV/matrah ve TDHP muhasebe hesabı önerisi çıkarır; mükerrer belge kontrolü yapar.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              <input placeholder="Belge dosya adı" value={ocrForm.fileName} onChange={(e) => setOcrForm({ ...ocrForm, fileName: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
              <input placeholder="OCR metin içeriği (demo)" value={ocrForm.rawHintText} onChange={(e) => setOcrForm({ ...ocrForm, rawHintText: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
              <button onClick={() => postAction({ action: "OCR_UPLOAD", data: ocrForm }, "Belge Demo OCR sağlayıcısı ile ayrıştırıldı.")} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">
                Belgeyi Tara (Demo OCR)
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {(data?.smartDocuments || []).map((doc: any) => {
              const ex = (() => { try { return JSON.parse(doc.extractedJson || "{}") } catch { return {} } })()
              return (
                <div key={doc.id} className="bg-white/80 border border-[var(--line)] rounded-[20px] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--navy)]">{doc.fileName}</span>
                      <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-mono text-[10px]">{doc.providerMode} · %{doc.confidenceScore} güven</span>
                      {doc.isDuplicateWarning && (
                        <span className="px-2 py-0.5 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] text-[10px] inline-flex items-center gap-1">
                          <AlertTriangle className="size-3" /> Mükerrer Belge Uyarısı
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-2)]">
                      Belge No: <strong className="font-mono">{ex.documentNo}</strong> · Tarih: {ex.documentDate} · Tedarikçi: <strong>{ex.supplierName}</strong> (VKN: {ex.taxNumber})
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Net: ₺{Number(ex.netAmount || 0).toLocaleString("tr-TR")} + KDV (%{ex.vatRate}): ₺{Number(ex.vatAmount || 0).toLocaleString("tr-TR")} = <strong className="text-[var(--navy)]">₺{Number(ex.grossAmount || 0).toLocaleString("tr-TR")}</strong> · Önerilen Hesap: <span className="font-mono">{doc.suggestedGlAccountCode}</span> ({doc.suggestedCategory})
                    </div>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    {doc.status !== "CONVERTED" ? (
                      <>
                        <button onClick={() => postAction({ action: "OCR_CONVERT", data: { smartDocId: doc.id, targetType: "INVOICE" } }, "Belge alış faturasına ve muhasebeye dönüştürüldü.")} className="px-3 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs cursor-pointer">Faturaya Çevir</button>
                        <button onClick={() => postAction({ action: "OCR_CONVERT", data: { smartDocId: doc.id, targetType: "FINANCE_EXPENSE" } }, "Belge gider kaydına dönüştürüldü.")} className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs text-[var(--text-2)] cursor-pointer">Gider Kaydet</button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--ok)] font-medium"><CheckCircle2 className="size-4" /> Dönüştürüldü</span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAHSİLAT / ÖDEME MODALI */}
      {payModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setPayModal(null)}>
          <div className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-md p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[var(--navy)]">Fatura Tahsilat / Ödeme — {payModal.invoiceNo}</h3>
            <p className="text-xs text-[var(--text-muted)]">Kalan: {Number(payModal.remainingAmount).toLocaleString("tr-TR")} {payModal.currency} · Bağlı Sipariş/PO ödeme durumu da otomatik güncellenir.</p>
            <select value={payAccountId} onChange={(e) => setPayAccountId(e.target.value)} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              {cashBankAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
            </select>
            <input type="number" step="0.01" value={payAmount} onChange={(e) => setPayAmount(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setPayModal(null)} className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs cursor-pointer">İptal</button>
              <button
                onClick={async () => {
                  const ok = await postAction({ action: "RECORD_PAYMENT", data: { invoiceId: payModal.id, cashBankAccountId: payAccountId, amount: payAmount } }, "Ödeme kaydedildi, cari & sipariş/PO durumları güncellendi.")
                  if (ok) setPayModal(null)
                }}
                className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
              >
                Ödemeyi İşle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* XML ÖNİZLEME MODALI */}
      {xmlModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setXmlModal(null)}>
          <div className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-3xl max-h-[80vh] overflow-hidden flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-[var(--line)] bg-[var(--page)] flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--navy)]">UBL-TR XML Arşivi — {xmlModal.invoiceNo}</span>
              <button onClick={() => setXmlModal(null)} className="px-3 py-1 rounded-lg border border-[var(--line)] text-xs cursor-pointer">Kapat</button>
            </div>
            <pre className="p-4 overflow-auto text-[11px] font-mono text-[var(--text-2)] bg-[var(--page)]">{xmlModal.xmlArchive}</pre>
          </div>
        </div>
      )}
    </div>
  )
}
