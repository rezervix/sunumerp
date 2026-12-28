"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  AlertTriangle,
  ArrowRightLeft,
  BellRing,
  Download,
  FileText,
  Plus,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react"

type SubTab = "CARILER" | "YASLANDIRMA" | "ASISTAN" | "MAHSUP"

export default function CurrentAccountsPage() {
  const [tab, setTab] = useState<SubTab>("CARILER")
  const [accounts, setAccounts] = useState<any[]>([])
  const [aging, setAging] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [partyFilter, setPartyFilter] = useState("ALL")
  const [statement, setStatement] = useState<any>(null)

  const [newForm, setNewForm] = useState({
    title: "",
    partyType: "CUSTOMER",
    taxNumber: "",
    taxOffice: "",
    currency: "TRY",
    creditLimit: 150000,
    riskLimit: 200000,
    paymentTermDays: 30,
  })
  const [offsetForm, setOffsetForm] = useState({
    debitCurrentAccountId: "",
    creditCurrentAccountId: "",
    amount: 0,
    description: "",
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (partyFilter !== "ALL") qs.set("partyType", partyFilter)
      if (search) qs.set("search", search)
      const res = await fetch(`/api/finance/current-accounts?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setAccounts(json.accounts || [])
        setAging(json.aging || null)
      }
    } catch {
      toast.error("Cari hesap verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [partyFilter, search])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openStatement = async (id: string) => {
    const res = await fetch(`/api/finance/current-accounts?statementId=${id}`)
    if (res.ok) {
      const json = await res.json()
      setStatement(json.statement)
    }
  }

  const exportStatementCsv = (st: any) => {
    const header = "Tarih;Belge No;Tur;Yon;Tutar(TL);Yuruyen Bakiye\r\n"
    const rows = (st.movements || [])
      .map(
        (m: any) =>
          `${new Date(m.movementDate).toLocaleDateString("tr-TR")};${m.documentNo};${m.documentType};${m.direction};${m.baseAmount};${m.runningBalance}`
      )
      .join("\r\n")
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `Cari_Ekstre_${st.account.code}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const postAction = async (payload: Record<string, any>, msg: string) => {
    const res = await fetch("/api/finance/current-accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const json = await res.json()
    if (res.ok) {
      toast.success(msg)
      await loadData()
      return json
    }
    toast.error(json.error || "İşlem başarısız.")
    return null
  }

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Cari Hesaplar, Yaşlandırma & Proaktif Tahsilat"
        subtitle="Birleşik Müşteri & Tedarikçi Kartları · Risk & Kredi Limitleri · AR/AP Yaşlandırma · DSO/DPO · Şüpheli Alacak · Mahsuplaştırma · Görev & Takvim Entegrasyonu"
        actions={
          <button onClick={loadData} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      {/* Özet Göstergeleri */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Toplam Açık Alacak (AR)</div>
          <div className="text-xl font-semibold font-mono text-[var(--ok)] mt-1">₺{(aging?.receivableAging?.summary?.totalOpen || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Vadesi Geçmiş Alacak</div>
          <div className="text-xl font-semibold font-mono text-[var(--bad)] mt-1">₺{(aging?.receivableAging?.summary?.totalOverdue || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Toplam Açık Borç (AP)</div>
          <div className="text-xl font-semibold font-mono text-[var(--navy)] mt-1">₺{(aging?.payableAging?.summary?.totalOpen || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">DSO (Tahsilat Süresi)</div>
          <div className="text-xl font-semibold font-mono text-[var(--brand)] mt-1">{aging?.dsoDays ?? 0} Gün</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">DPO (Ödeme Süresi)</div>
          <div className="text-xl font-semibold font-mono text-[var(--text-2)] mt-1">{aging?.dpoDays ?? 0} Gün</div>
        </div>
      </div>

      {/* Alt Sekmeler */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "CARILER", label: "Birleşik Cari Hesap Kartları" },
          { key: "YASLANDIRMA", label: "Alacak & Borç Yaşlandırma" },
          { key: "ASISTAN", label: "Proaktif Tahsilat Asistanı" },
          { key: "MAHSUP", label: "Cari Mahsuplaştırma" },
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

      {/* 1. CARİ HESAPLAR */}
      {tab === "CARILER" && (
        <div className="space-y-5">
          {/* Yeni Cari Formu */}
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <div className="md:col-span-2">
              <label className="text-[11px] text-[var(--text-muted)]">Cari Unvan *</label>
              <input value={newForm.title} onChange={(e) => setNewForm({ ...newForm, title: e.target.value })} placeholder="Örn: Migros Ticaret A.Ş." className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Tür</label>
              <select value={newForm.partyType} onChange={(e) => setNewForm({ ...newForm, partyType: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                <option value="CUSTOMER">Müşteri</option>
                <option value="SUPPLIER">Tedarikçi</option>
                <option value="BOTH">Müşteri & Tedarikçi</option>
                <option value="PARTNER">Partner</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">VKN / TCKN</label>
              <input value={newForm.taxNumber} onChange={(e) => setNewForm({ ...newForm, taxNumber: e.target.value })} placeholder="10 haneli VKN" className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Kredi Limiti (₺)</label>
              <input type="number" value={newForm.creditLimit} onChange={(e) => setNewForm({ ...newForm, creditLimit: Number(e.target.value) })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono" />
            </div>
            <button
              onClick={async () => {
                if (!newForm.title) return toast.error("Cari unvan zorunludur.")
                const ok = await postAction({ action: "UPSERT_ACCOUNT", data: newForm }, "Yeni cari hesap kartı oluşturuldu.")
                if (ok) setNewForm({ title: "", partyType: "CUSTOMER", taxNumber: "", taxOffice: "", currency: "TRY", creditLimit: 150000, riskLimit: 200000, paymentTermDays: 30 })
              }}
              className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="size-3.5" /> Cari Ekle
            </button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Users className="size-4 text-[var(--brand)]" /> Cari Hesap Listesi ({accounts.length})</h3>
              <div className="flex gap-2">
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Unvan, kod veya VKN ara..." className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] w-56" />
                <select value={partyFilter} onChange={(e) => setPartyFilter(e.target.value)} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
                  <option value="ALL">Tümü</option>
                  <option value="CUSTOMER">Müşteriler</option>
                  <option value="SUPPLIER">Tedarikçiler</option>
                  <option value="BOTH">Birleşik Cariler</option>
                </select>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Cari Kod & Unvan</th>
                    <th className="px-4 py-3">Tür / Döviz</th>
                    <th className="px-4 py-3 text-right">Borç / Alacak</th>
                    <th className="px-4 py-3 text-right">Net Bakiye</th>
                    <th className="px-4 py-3 text-right">Gecikmiş</th>
                    <th className="px-4 py-3">Risk & Limit</th>
                    <th className="px-4 py-3 text-right">Aksiyon</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {accounts.map((a) => (
                    <tr key={a.id} className="hover:bg-[var(--muted-bg)]/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--text)]">{a.title}</div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">{a.code} · VKN: {a.taxNumber || "-"} · Vade: {a.paymentTermDays}g</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] border border-[var(--line)] text-[10px] mr-1">{a.partyType}</span>
                        <span className="font-mono text-[10px]">{a.currency}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px] text-[var(--text-muted)]">
                        B: ₺{a.totalDebit.toLocaleString("tr-TR")}<br />A: ₺{a.totalCredit.toLocaleString("tr-TR")}
                      </td>
                      <td className={`px-4 py-3 text-right font-mono font-semibold ${a.netBalance >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                        ₺{a.netBalance.toLocaleString("tr-TR")}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {a.overdueAmount > 0 ? (
                          <span className="text-[var(--bad)] font-semibold">₺{a.overdueAmount.toLocaleString("tr-TR")} ({a.maxOverdueDays}g)</span>
                        ) : (
                          <span className="text-[var(--ok)]">Yok</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${a.computedRisk.riskSegment === "CRITICAL" || a.computedRisk.riskSegment === "HIGH" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : a.computedRisk.riskSegment === "MEDIUM" ? "bg-[var(--warn-soft)] text-[var(--warn)]" : "bg-[var(--ok-soft)] text-[var(--ok)]"}`}>
                            Skor {a.computedRisk.riskScore}/100
                          </span>
                          {a.computedRisk.creditLimitExceeded && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--bad-soft)] text-[var(--bad)] text-[10px] inline-flex items-center gap-0.5">
                              <AlertTriangle className="size-3" /> Limit Aşımı
                            </span>
                          )}
                          {a.isDoubtful && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--bad-soft)] text-[var(--bad)] text-[10px]">Şüpheli</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        <button onClick={() => openStatement(a.id)} className="px-2.5 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] font-medium cursor-pointer">
                          Ekstre
                        </button>
                        <button
                          onClick={() =>
                            postAction(
                              { action: "MARK_DOUBTFUL", currentAccountId: a.id, isDoubtful: !a.isDoubtful, doubtfulProvisionAmount: !a.isDoubtful ? Math.max(0, a.overdueAmount) : 0 },
                              "Şüpheli alacak durumu güncellendi."
                            )
                          }
                          className="px-2 py-1 rounded-lg border border-[var(--line)] text-[10px] text-[var(--text-2)] cursor-pointer"
                        >
                          {a.isDoubtful ? "Şüpheli Kaldır" : "Şüpheli İşaretle"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. YAŞLANDIRMA */}
      {tab === "YASLANDIRMA" && aging && (
        <div className="space-y-6">
          {[
            { title: "Müşteri Alacakları Yaşlandırma (AR)", data: aging.receivableAging },
            { title: "Tedarikçi Borçları Yaşlandırma (AP)", data: aging.payableAging },
          ].map((sec) => (
            <div key={sec.title} className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
              <div className="p-4 border-b border-[var(--line)] flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text)]">{sec.title}</h3>
                <span className="text-xs font-mono text-[var(--text-muted)]">Toplam Açık: ₺{sec.data.summary.totalOpen.toLocaleString("tr-TR")}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-2.5">Cari Unvan</th>
                      <th className="px-4 py-2.5 text-right">Güncel</th>
                      <th className="px-4 py-2.5 text-right">1-30 Gün</th>
                      <th className="px-4 py-2.5 text-right">31-60 Gün</th>
                      <th className="px-4 py-2.5 text-right">61-90 Gün</th>
                      <th className="px-4 py-2.5 text-right">90+ Gün</th>
                      <th className="px-4 py-2.5 text-right">Toplam</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line-soft)]">
                    {sec.data.byParty.map((r: any) => (
                      <tr key={r.currentAccountId}>
                        <td className="px-4 py-2.5 font-medium text-[var(--text)]">{r.partyTitle}</td>
                        <td className="px-4 py-2.5 text-right font-mono">₺{r.current.toLocaleString("tr-TR")}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[var(--warn)]">₺{r.days1to30.toLocaleString("tr-TR")}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[var(--warn)]">₺{r.days31to60.toLocaleString("tr-TR")}</td>
                        <td className="px-4 py-2.5 text-right font-mono text-[var(--bad)]">₺{r.days61to90.toLocaleString("tr-TR")}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--bad)]">₺{r.days90Plus.toLocaleString("tr-TR")}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold">₺{r.totalOpen.toLocaleString("tr-TR")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 3. PROAKTİF TAHSİLAT ASİSTANI */}
      {tab === "ASISTAN" && aging && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><ShieldAlert className="size-4 text-[var(--brand)]" /> Proaktif Tahsilat Öncelik Listesi</h3>
            <p className="text-xs text-[var(--text-muted)]">Ödeme geçmişi, gecikme, kredi limiti ve çek riskine göre önceliklendirilmiş tahsilat önerileri — tek tıkla Görev & Takvim kaydı oluşturur.</p>
          </div>
          <div className="space-y-3">
            {(aging.proactiveCollectionQueue || []).map((q: any) => (
              <div key={q.currentAccountId} className="p-4 rounded-2xl bg-[var(--page)] border border-[var(--line)] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text)]">{q.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${q.riskSegment === "CRITICAL" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : q.riskSegment === "HIGH" ? "bg-[var(--warn-soft)] text-[var(--warn)]" : "bg-[var(--brand-soft)] text-[var(--brand)]"}`}>
                      Risk Skoru: {q.riskScore}/100 · Gecikme İhtimali: %{q.delayProbabilityPct}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-2)]">
                    Açık Bakiye: <strong className="font-mono">₺{q.netBalance.toLocaleString("tr-TR")}</strong> · Gecikmiş: <strong className="font-mono text-[var(--bad)]">₺{q.overdueAmount.toLocaleString("tr-TR")}</strong> ({q.maxOverdueDays} gün) · Tahmini Ek Gecikme: +{q.expectedCollectionDelayDays} gün
                  </div>
                  <div className="text-xs text-[var(--navy)]"><strong>Önerilen Aksiyon:</strong> {q.recommendedAction}</div>
                  <div className="text-[11px] text-[var(--text-muted)]"><strong>İletişim Yaklaşımı:</strong> {q.suggestedCommunicationApproach}</div>
                </div>
                <button
                  onClick={() =>
                    postAction(
                      { action: "CREATE_COLLECTION_TASK", data: { currentAccountId: q.currentAccountId } },
                      "Tahsilat takip görevi, takvim randevusu ve bildirim oluşturuldu."
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <BellRing className="size-3.5" /> Görev & Takvim Hatırlatması Aç
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. CARİ MAHSUPLAŞTIRMA */}
      {tab === "MAHSUP" && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-6 max-w-2xl space-y-4">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><ArrowRightLeft className="size-4 text-[var(--brand)]" /> Cari Hesaplar Arası Borç / Alacak Mahsuplaştırma</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[var(--text-muted)]">Borçlandırılacak Cari (320 Satıcı vb.)</label>
              <select value={offsetForm.debitCurrentAccountId} onChange={(e) => setOffsetForm({ ...offsetForm, debitCurrentAccountId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] mt-1">
                <option value="">Seçiniz...</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.title} (₺{a.netBalance.toLocaleString("tr-TR")})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-[var(--text-muted)]">Alacaklandırılacak Cari (120 Alıcı vb.)</label>
              <select value={offsetForm.creditCurrentAccountId} onChange={(e) => setOffsetForm({ ...offsetForm, creditCurrentAccountId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] mt-1">
                <option value="">Seçiniz...</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.title} (₺{a.netBalance.toLocaleString("tr-TR")})</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input type="number" placeholder="Mahsup Tutarı (₺)" value={offsetForm.amount || ""} onChange={(e) => setOffsetForm({ ...offsetForm, amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono" />
            <input type="text" placeholder="Açıklama" value={offsetForm.description} onChange={(e) => setOffsetForm({ ...offsetForm, description: e.target.value })} className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
          </div>
          <button
            onClick={async () => {
              const res = await postAction({ action: "CREATE_OFFSET", data: offsetForm }, "Cari mahsuplaştırma ve muhasebe fişi oluşturuldu.")
              if (res) setOffsetForm({ debitCurrentAccountId: "", creditCurrentAccountId: "", amount: 0, description: "" })
            }}
            className="px-5 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
          >
            Mahsuplaştırmayı Kaydet
          </button>
        </div>
      )}

      {/* CARİ EKSTRE MODALI */}
      {statement && (
        <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setStatement(null)}>
          <div className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-[var(--line)] bg-[var(--page)] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><FileText className="size-4 text-[var(--brand)]" /> {statement.account.title} — Cari Hesap Ekstresi</h3>
                <p className="text-xs text-[var(--text-muted)]">Kod: {statement.account.code} · Net Bakiye: ₺{statement.account.netBalance.toLocaleString("tr-TR")} · Risk Skoru: {statement.account.computedRisk.riskScore}/100</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => exportStatementCsv(statement)} className="px-3 py-1.5 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-xs inline-flex items-center gap-1 cursor-pointer">
                  <Download className="size-3.5" /> CSV İndir
                </button>
                <button onClick={() => setStatement(null)} className="px-3 py-1.5 rounded-lg border border-[var(--line)] text-xs cursor-pointer">Kapat</button>
              </div>
            </div>
            <div className="overflow-y-auto p-5 space-y-4">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-3 py-2">Tarih</th><th className="px-3 py-2">Belge No</th><th className="px-3 py-2">Tür</th><th className="px-3 py-2 text-right">Borç</th><th className="px-3 py-2 text-right">Alacak</th><th className="px-3 py-2 text-right">Yürüyen Bakiye</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {statement.movements.map((m: any) => (
                    <tr key={m.id}>
                      <td className="px-3 py-2 font-mono text-[var(--text-muted)]">{new Date(m.movementDate).toLocaleDateString("tr-TR")}</td>
                      <td className="px-3 py-2 font-mono font-medium">{m.documentNo}</td>
                      <td className="px-3 py-2">{m.documentType}</td>
                      <td className="px-3 py-2 text-right font-mono">{m.direction === "DEBIT" ? `₺${Number(m.baseAmount).toLocaleString("tr-TR")}` : "-"}</td>
                      <td className="px-3 py-2 text-right font-mono">{m.direction === "CREDIT" ? `₺${Number(m.baseAmount).toLocaleString("tr-TR")}` : "-"}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">₺{Number(m.runningBalance).toLocaleString("tr-TR")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
