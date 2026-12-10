"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  Calculator,
  FileText,
  Globe,
  Plus,
  RefreshCw,
  Wallet,
} from "lucide-react"

type SubTab = "CEK_SENET" | "KREDI" | "DOVIZ"

export default function ChecksLoansFxPage() {
  const [tab, setTab] = useState<SubTab>("CEK_SENET")
  const [data, setData] = useState<any>(null)
  const [parties, setParties] = useState<any[]>([])
  const [banks, setBanks] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [earlyPreview, setEarlyPreview] = useState<any>(null)
  const [expandedLoanId, setExpandedLoanId] = useState<string | null>(null)

  const [chkForm, setChkForm] = useState({
    instrumentNo: "",
    instrumentType: "RECEIVED_CHECK",
    currentAccountId: "",
    drawerName: "",
    beneficiaryName: "Sunum Kurumsal A.Ş.",
    bankName: "Garanti BBVA",
    amount: 0,
    currency: "TRY",
    dueDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  })

  const [loanForm, setLoanForm] = useState({
    loanType: "BANK_LOAN",
    lenderOrPartyName: "",
    principalAmount: 250000,
    annualInterestRatePct: 36,
    taxBsmvKkdfPct: 15,
    commissionAmount: 2500,
    termMonths: 12,
    interestType: "FIXED",
    firstPaymentDate: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  })

  const [fxForm, setFxForm] = useState({ baseCurrency: "USD", rate: 35.15, notes: "" })

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [instRes, caRes, trRes] = await Promise.all([
        fetch("/api/finance/instruments"),
        fetch("/api/finance/current-accounts"),
        fetch("/api/finance/treasury"),
      ])
      if (instRes.ok) setData(await instRes.json())
      if (caRes.ok) {
        const cj = await caRes.json()
        setParties(cj.accounts || [])
      }
      if (trRes.ok) {
        const tj = await trRes.json()
        setBanks((tj.cashPosition?.accounts || []).filter((a: any) => a.accountKind === "BANK"))
      }
    } catch {
      toast.error("Çek/Kredi/Döviz verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const postAction = async (payload: Record<string, any>, msg: string) => {
    const res = await fetch("/api/finance/instruments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (res.ok) {
      if (msg) toast.success(msg)
      await loadAll()
      return json
    }
    toast.error(json.error || "İşlem başarısız.")
    return null
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Çek, Senet, Kredi/Taksit & Çoklu Döviz Yönetimi"
        subtitle="Portföy & Durum Geçişleri · Gerçek Anüite (PMT) Taksit & Erken Kapama Motoru · TCMB Adaptörü & Dönem Sonu Kur Değerlemesi"
        actions={
          <button onClick={loadAll} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "CEK_SENET", label: `Çek & Senet Portföyü (${(data?.checks || []).length})` },
          { key: "KREDI", label: `Krediler & Taksit Planları (${(data?.loans || []).length})` },
          { key: "DOVIZ", label: "Çoklu Döviz, TCMB & Kur Değerlemesi" },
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

      {/* 1. ÇEK VE SENET */}
      {tab === "CEK_SENET" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <input placeholder="Çek/Senet No *" value={chkForm.instrumentNo} onChange={(e) => setChkForm({ ...chkForm, instrumentNo: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <select value={chkForm.instrumentType} onChange={(e) => setChkForm({ ...chkForm, instrumentType: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="RECEIVED_CHECK">Alınan Çek</option>
              <option value="GIVEN_CHECK">Verilen Çek</option>
              <option value="RECEIVED_NOTE">Alınan Senet</option>
              <option value="GIVEN_NOTE">Verilen Senet</option>
            </select>
            <select value={chkForm.currentAccountId} onChange={(e) => {
              const p = parties.find((x) => x.id === e.target.value)
              setChkForm({ ...chkForm, currentAccountId: e.target.value, drawerName: p?.title || chkForm.drawerName })
            }} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="">Cari Hesap Seç...</option>
              {parties.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <input type="number" placeholder="Tutar *" value={chkForm.amount || ""} onChange={(e) => setChkForm({ ...chkForm, amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <input type="date" value={chkForm.dueDate} onChange={(e) => setChkForm({ ...chkForm, dueDate: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <button
              onClick={async () => {
                const ok = await postAction({ action: "CREATE_CHECK_NOTE", data: chkForm }, "Çek/Senet portföye alındı ve muhasebe fişi oluşturuldu.")
                if (ok) setChkForm((p) => ({ ...p, instrumentNo: "", amount: 0 }))
              }}
              className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="size-3.5" /> Portföye Ekle
            </button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-4 py-3">Belge No</th><th className="px-4 py-3">Tür</th><th className="px-4 py-3">Cari / Keşideci</th><th className="px-4 py-3">Vade</th><th className="px-4 py-3 text-right">Tutar</th><th className="px-4 py-3">Durum</th><th className="px-4 py-3 text-right">Durum Geçişi</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(data?.checks || []).map((c: any) => (
                    <tr key={c.id} className="hover:bg-[var(--muted-bg)]/40">
                      <td className="px-4 py-3 font-mono font-semibold text-[var(--navy)]">{c.instrumentNo}</td>
                      <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[10px]">{c.instrumentType}</span></td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--text)]">{c.currentAccountTitle}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{c.bankName || "-"}</div>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <div>{new Date(c.dueDate).toLocaleDateString("tr-TR")}</div>
                        {c.dueSoonWarning && <span className="text-[10px] text-[var(--bad)] font-semibold">Vade Yakın ({c.daysToDue}g)</span>}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold">₺{Number(c.baseAmount).toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${c.status === "COLLECTED" || c.status === "PAID" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : c.status === "BOUNCED" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : "bg-[var(--brand-soft)] text-[var(--brand)]"}`}>
                          {c.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end flex-wrap gap-1">
                          {c.status === "PORTFOLIO" && c.instrumentType.startsWith("RECEIVED") && (
                            <>
                              <button onClick={() => postAction({ action: "TRANSITION_CHECK_NOTE", id: c.id, nextStatus: "SENT_TO_COLLECTION", bankAccountId: banks[0]?.id }, "Tahsilata gönderildi.")} className="px-2 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] cursor-pointer">Tahsilata Gönder</button>
                              <button onClick={() => postAction({ action: "TRANSITION_CHECK_NOTE", id: c.id, nextStatus: "ENDORSED", endorsedToCurrentAccountId: parties.find((p) => p.partyType === "SUPPLIER")?.id }, "Tedarikçiye ciro edildi.")} className="px-2 py-1 rounded-lg border border-[var(--line)] text-[10px] cursor-pointer">Ciro Et</button>
                            </>
                          )}
                          {(c.status === "PORTFOLIO" || c.status === "SENT_TO_COLLECTION" || c.status === "DELIVERED_TO_BANK") && (
                            <>
                              <button
                                onClick={() => postAction({ action: "TRANSITION_CHECK_NOTE", id: c.id, nextStatus: c.instrumentType.startsWith("RECEIVED") ? "COLLECTED" : "PAID", bankAccountId: banks[0]?.id }, "Tahsil/Ödeme işlemi ve muhasebe fişi tamamlandı.")}
                                className="px-2 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-medium cursor-pointer"
                              >
                                {c.instrumentType.startsWith("RECEIVED") ? "Tahsil Et" : "Öde"}
                              </button>
                              <button onClick={() => postAction({ action: "TRANSITION_CHECK_NOTE", id: c.id, nextStatus: "BOUNCED" }, "Karşılıksız kaydı ve ters cari fişi işlendi.")} className="px-2 py-1 rounded-lg bg-[var(--bad-soft)] text-[var(--bad)] text-[10px] cursor-pointer">Karşılıksız</button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. KREDİLER & TAKSİT PLANLARI */}
      {tab === "KREDI" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Calculator className="size-4 text-[var(--brand)]" /> Yeni Kredi / Taksit Planı Oluştur (Gerçek PMT Anüite Formülü)</h3>
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
              <select value={loanForm.loanType} onChange={(e) => setLoanForm({ ...loanForm, loanType: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                <option value="BANK_LOAN">Banka Kredisi</option>
                <option value="COMMERCIAL_LOAN">Ticari Kredi</option>
                <option value="CREDIT_CARD_INSTALLMENT">KK Taksitli Borç</option>
                <option value="CUSTOMER_INSTALLMENT">Taksitli Müşteri Alacağı</option>
                <option value="SUPPLIER_INSTALLMENT">Taksitli Tedarikçi Borcu</option>
              </select>
              <input placeholder="Banka / Karşı Taraf *" value={loanForm.lenderOrPartyName} onChange={(e) => setLoanForm({ ...loanForm, lenderOrPartyName: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
              <input type="number" placeholder="Anapara (₺)" value={loanForm.principalAmount} onChange={(e) => setLoanForm({ ...loanForm, principalAmount: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
              <input type="number" placeholder="Yıllık Faiz %" value={loanForm.annualInterestRatePct} onChange={(e) => setLoanForm({ ...loanForm, annualInterestRatePct: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
              <input type="number" placeholder="Vade (Ay)" value={loanForm.termMonths} onChange={(e) => setLoanForm({ ...loanForm, termMonths: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            </div>
            <div className="flex justify-end">
              <button
                onClick={async () => {
                  if (!loanForm.lenderOrPartyName) return toast.error("Banka veya taraf adı giriniz.")
                  const ok = await postAction({ action: "CREATE_LOAN", data: loanForm }, "Kredi ve PMT ödeme planı oluşturuldu.")
                  if (ok) setLoanForm((p) => ({ ...p, lenderOrPartyName: "" }))
                }}
                className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
              >
                Kredi & Ödeme Planı Oluştur
              </button>
            </div>
          </div>

          {(data?.loans || []).map((loan: any) => (
            <div key={loan.id} className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2">
                    <FileText className="size-4 text-[var(--brand)]" /> {loan.loanNo} · {loan.lenderOrPartyName}
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">{loan.loanType} ({loan.interestType})</span>
                  </div>
                  <div className="text-xs text-[var(--text-muted)] mt-0.5">
                    Anapara: ₺{Number(loan.principalAmount).toLocaleString("tr-TR")} · Kalan Anapara: <strong className="text-[var(--navy)] font-mono">₺{Number(loan.remainingPrincipal).toLocaleString("tr-TR")}</strong> · Gelecek Faiz: ₺{Number(loan.remainingInterestObligation).toLocaleString("tr-TR")} · Faiz: %{loan.annualInterestRatePct} · {loan.paidInstallmentCount}/{loan.termMonths} ödendi
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {loan.status === "ACTIVE" && (
                    <button
                      onClick={async () => {
                        const res = await postAction({ action: "EARLY_PAYOFF", loanId: loan.id, execute: false }, "")
                        if (res?.preview) setEarlyPreview({ loan, ...res.preview })
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[var(--warn-soft)] text-[var(--warn)] text-xs font-medium cursor-pointer"
                    >
                      Erken Kapama Hesapla
                    </button>
                  )}
                  <button
                    onClick={() => setExpandedLoanId(expandedLoanId === loan.id ? null : loan.id)}
                    className="px-3 py-1.5 rounded-xl border border-[var(--line)] text-xs text-[var(--text-2)] cursor-pointer"
                  >
                    {expandedLoanId === loan.id ? "Takvimi Gizle" : "Ödeme Takvimi"}
                  </button>
                </div>
              </div>

              {expandedLoanId === loan.id && (
                <div className="overflow-x-auto pt-2 border-t border-[var(--line)]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[var(--page)] text-[var(--text-muted)] text-[10px] uppercase">
                      <tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Vade</th><th className="px-3 py-2 text-right">Anapara</th><th className="px-3 py-2 text-right">Faiz</th><th className="px-3 py-2 text-right">BSMV/KKDF</th><th className="px-3 py-2 text-right">Taksit</th><th className="px-3 py-2">Durum</th><th className="px-3 py-2 text-right">İşlem</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--line-soft)]">
                      {(loan.installments || []).map((inst: any) => (
                        <tr key={inst.id}>
                          <td className="px-3 py-2 font-mono">{inst.installmentNo}</td>
                          <td className="px-3 py-2 font-mono">{new Date(inst.dueDate).toLocaleDateString("tr-TR")}</td>
                          <td className="px-3 py-2 text-right font-mono">₺{Number(inst.principalAmount).toLocaleString("tr-TR")}</td>
                          <td className="px-3 py-2 text-right font-mono">₺{Number(inst.interestAmount).toLocaleString("tr-TR")}</td>
                          <td className="px-3 py-2 text-right font-mono">₺{Number(inst.taxAndFeeAmount).toLocaleString("tr-TR")}</td>
                          <td className="px-3 py-2 text-right font-mono font-semibold">₺{Number(inst.totalAmount).toLocaleString("tr-TR")}</td>
                          <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-[10px] ${inst.status === "PAID" || inst.status === "EARLY_SETTLED" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--warn-soft)] text-[var(--warn)]"}`}>{inst.status}</span></td>
                          <td className="px-3 py-2 text-right">
                            {inst.status !== "PAID" && inst.status !== "EARLY_SETTLED" && (
                              <button onClick={() => postAction({ action: "PAY_INSTALLMENT", installmentId: inst.id, bankAccountId: banks[0]?.id }, "Taksit ödemesi ve muhasebe fişi işlendi.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[10px] cursor-pointer">Öde</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 3. ÇOKLU DÖVİZ & KUR DEĞERLEMESİ */}
      {tab === "DOVIZ" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Globe className="size-4 text-[var(--brand)]" /> {data?.fx?.providerInfo?.displayName}</h3>
              <p className="text-xs text-[var(--text-muted)]">Mod: <strong className="font-mono">{data?.fx?.providerInfo?.activeMode}</strong> · Geçmiş faturalardaki işlem kurları korunur; dönem sonu kur farkı 646/656 fişiyle değerlenir.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => postAction({ action: "SYNC_TCMB_DEMO" }, "TCMB Demo sağlayıcısından güncel kurlar kaydedildi.")} className="px-3.5 py-2 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs font-medium cursor-pointer">
                TCMB Demo Kurlarını Çek
              </button>
              <button onClick={() => postAction({ action: "POST_FX_REVALUATION" }, "Dönem sonu kur değerleme fişi (646/656) oluşturuldu.")} className="px-3.5 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">
                Dönem Sonu Kur Değerleme Fişi Kes
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Manuel Kur Girişi + Kur Geçmişi */}
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[var(--text)]">Manuel Kur Girişi & Tarihli Kur Tablosu</h4>
              <div className="grid grid-cols-4 gap-2">
                <select value={fxForm.baseCurrency} onChange={(e) => setFxForm({ ...fxForm, baseCurrency: e.target.value })} className="px-2.5 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="CHF">CHF</option>
                </select>
                <input type="number" step="0.0001" value={fxForm.rate} onChange={(e) => setFxForm({ ...fxForm, rate: Number(e.target.value) })} className="px-2.5 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input placeholder="Not" value={fxForm.notes} onChange={(e) => setFxForm({ ...fxForm, notes: e.target.value })} className="px-2.5 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <button onClick={() => postAction({ action: "UPSERT_FX_RATE", data: fxForm }, "Yeni kur kaydedildi.")} className="px-3 py-2 rounded-xl bg-[var(--brand)] text-white text-xs cursor-pointer">Kaydet</button>
              </div>
              <div className="max-h-[260px] overflow-y-auto divide-y divide-[var(--line-soft)]">
                {(data?.fx?.rates || []).slice(0, 15).map((r: any, idx: number) => (
                  <div key={idx} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[var(--navy)]">{r.baseCurrency}/{r.quoteCurrency}</span>
                    <span className="font-mono">{Number(r.rate).toFixed(4)}</span>
                    <span className="text-[11px] text-[var(--text-muted)]">{new Date(r.effectiveDate).toLocaleDateString("tr-TR")} · {r.providerName}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Döviz Pozisyonu & Gerçekleşmemiş Kur Farkı */}
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Wallet className="size-4 text-[var(--brand)]" /> Açık Döviz Pozisyonu & Gerçekleşmemiş Kur Farkı</h4>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="p-3 rounded-xl bg-[var(--ok-soft)] text-[var(--ok)]"><div>Kur Kârı</div><div className="font-mono font-semibold">₺{(data?.revaluation?.totalUnrealizedGain || 0).toLocaleString("tr-TR")}</div></div>
                <div className="p-3 rounded-xl bg-[var(--bad-soft)] text-[var(--bad)]"><div>Kur Zararı</div><div className="font-mono font-semibold">₺{(data?.revaluation?.totalUnrealizedLoss || 0).toLocaleString("tr-TR")}</div></div>
                <div className="p-3 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)]"><div>Net Kur Etkisi</div><div className="font-mono font-semibold">₺{(data?.revaluation?.netUnrealizedFxImpact || 0).toLocaleString("tr-TR")}</div></div>
              </div>
              <div className="space-y-2 max-h-[220px] overflow-y-auto">
                {(data?.revaluation?.lines || []).map((l: any) => (
                  <div key={l.id} className="p-2.5 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-[var(--text)]">{l.label} ({l.currency})</div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">İşlem Kuru: {l.historicalRate} → Değerleme: {l.valuationRate}</div>
                    </div>
                    <span className={`font-mono font-semibold ${l.unrealizedGainLoss >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                      {l.unrealizedGainLoss >= 0 ? "+" : ""}₺{l.unrealizedGainLoss.toLocaleString("tr-TR")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ERKEN KAPAMA HESAPLAMA MODALI */}
      {earlyPreview && (
        <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setEarlyPreview(null)}>
          <div className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-md p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-base font-semibold text-[var(--navy)]">Erken Kapama Hesabı — {earlyPreview.loan.loanNo}</h3>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Kalan Anapara</span><span className="font-mono font-semibold">₺{earlyPreview.remainingPrincipal.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">İşleyen Gün Faizi + Vergi</span><span className="font-mono">₺{(earlyPreview.accruedInterest + earlyPreview.accruedTax).toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between"><span className="text-[var(--text-muted)]">Erken Kapama Komisyonu</span><span className="font-mono">₺{earlyPreview.earlyClosurePenalty.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between pt-2 border-t border-[var(--line)] text-sm font-semibold"><span>Toplam Kapama Tutarı</span><span className="font-mono text-[var(--navy)]">₺{earlyPreview.totalPayoffAmount.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between text-[var(--ok)] font-medium"><span>Sağlanan Faiz Tasarrufu</span><span className="font-mono">₺{earlyPreview.interestSavings.toLocaleString("tr-TR")}</span></div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setEarlyPreview(null)} className="px-4 py-2 rounded-xl border border-[var(--line)] text-xs cursor-pointer">Vazgeç</button>
              <button
                onClick={async () => {
                  await postAction({ action: "EARLY_PAYOFF", loanId: earlyPreview.loan.id, execute: true }, "Kredi erken kapatıldı ve muhasebe fişi işlendi.")
                  setEarlyPreview(null)
                }}
                className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
              >
                Erken Kapamayı Gerçekleştir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
