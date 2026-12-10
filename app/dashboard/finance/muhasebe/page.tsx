"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  BookOpen,
  Building2,
  CheckCircle2,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Unlock,
} from "lucide-react"

type SubTab = "COA" | "JOURNALS" | "MIZAN" | "BILANCO" | "GELIR" | "NAKIT" | "DONEM" | "DUZENLI"

export default function GeneralAccountingPage() {
  const [tab, setTab] = useState<SubTab>("JOURNALS")
  const [data, setData] = useState<any>(null)
  const [companyId, setCompanyId] = useState<string>("")
  const [consolidate, setConsolidate] = useState(false)
  const [loading, setLoading] = useState(true)
  const [ledgerModal, setLedgerModal] = useState<any>(null)
  const [searchAcc, setSearchAcc] = useState("")

  // Yeni Hesap Formu
  const [accForm, setAccForm] = useState({ code: "", name: "", accountType: "EXPENSE", accountGroup: "77 Genel Yönetim", currency: "TRY", isIntercompany: false })
  // Yeni Dengeli Muhasebe Fişi Formu
  const [jeForm, setJeForm] = useState({
    entryType: "MAHSUP",
    entryDate: new Date().toISOString().slice(0, 10),
    description: "",
    autoPost: true,
    lines: [
      { accountId: "", debit: 0, credit: 0, description: "" },
      { accountId: "", debit: 0, credit: 0, description: "" },
    ],
  })
  // Yeni Dönem Formu
  const [periodForm, setPeriodForm] = useState({ fiscalYear: 2027, month: 1 })
  // Yeni Şirket Formu
  const [compForm, setCompForm] = useState({ code: "", name: "", legalName: "", taxNumber: "" })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const qs = new URLSearchParams()
      if (companyId) qs.set("companyId", companyId)
      if (consolidate) qs.set("consolidate", "1")
      const res = await fetch(`/api/finance/accounting?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setData(json)
        if (!companyId && json.activeCompanyId) setCompanyId(json.activeCompanyId)
      }
    } catch {
      toast.error("Genel muhasebe verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [companyId, consolidate])

  useEffect(() => {
    loadData()
  }, [loadData])

  const postAction = async (payload: Record<string, any>, successMsg: string) => {
    try {
      const res = await fetch("/api/finance/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, ...payload }),
      })
      const json = await res.json()
      if (res.ok) {
        toast.success(successMsg)
        await loadData()
        return json
      }
      toast.error(json.error || "İşlem başarısız.")
    } catch {
      toast.error("Sunucu bağlantı hatası.")
    }
    return null
  }

  const openAccountLedger = async (accountId: string) => {
    const res = await fetch(`/api/finance/accounting?accountId=${accountId}`)
    if (res.ok) {
      const json = await res.json()
      setLedgerModal(json.ledger)
    }
  }

  const postableAccounts = (data?.accounts || []).filter((a: any) => a.allowPosting !== false && a.isActive !== false)
  const totalDebitDraft = jeForm.lines.reduce((s, l) => s + Number(l.debit || 0), 0)
  const totalCreditDraft = jeForm.lines.reduce((s, l) => s + Number(l.credit || 0), 0)
  const isDraftBalanced = totalDebitDraft > 0 && Math.abs(totalDebitDraft - totalCreditDraft) < 0.005

  const tb = data?.statements?.trialBalance
  const bs = data?.statements?.balanceSheet
  const isStmt = data?.statements?.incomeStatement
  const cf = data?.statements?.cashFlowStatement

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Genel Muhasebe, Defter & Mali Tablolar"
        subtitle="TDHP Hiyerarşik Hesap Planı · Çift Taraflı Muhasebe Fişleri · Dönem Kilidi · Mizan, Bilanço, Gelir & Nakit Akış Tabloları · Çoklu Şirket Konsolidasyonu"
        actions={
          <>
            <select
              value={companyId}
              onChange={(e) => setCompanyId(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]"
            >
              {(data?.companies || []).map((c: any) => (
                <option key={c.id} value={c.id}>{c.name} ({c.code})</option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[var(--line)] text-xs cursor-pointer">
              <input type="checkbox" checked={consolidate} onChange={(e) => setConsolidate(e.target.checked)} />
              <span>Çoklu Şirket Konsolide (Grup Eliminasyonlu)</span>
            </label>
            <button onClick={loadData} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
              <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </>
        }
      />

      {/* Alt Sekmeler */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "JOURNALS", label: "Muhasebe Fişleri & Yevmiye" },
          { key: "COA", label: "Hesap Planı (TDHP)" },
          { key: "MIZAN", label: "Mizan" },
          { key: "BILANCO", label: "Bilanço" },
          { key: "GELIR", label: "Gelir Tablosu" },
          { key: "NAKIT", label: "Nakit Akış Tablosu" },
          { key: "DONEM", label: "Dönem & Şirket Yönetimi" },
          { key: "DUZENLI", label: "Düzenli / Tekrarlayan Fişler" },
        ].map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key as SubTab)}
            className={`px-3.5 py-2 rounded-xl text-xs font-medium cursor-pointer transition-all ${
              tab === item.key
                ? "bg-[var(--brand)] text-white shadow-xs"
                : "bg-[var(--muted-bg)] text-[var(--text-2)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* 1. MUHASEBE FİŞLERİ */}
      {tab === "JOURNALS" && (
        <div className="space-y-6">
          {/* Yeni Dengeli Fiş Formu */}
          <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                <Plus className="size-4 text-[var(--brand)]" /> Yeni Çift Taraflı Muhasebe Fişi Oluştur
              </h3>
              <span className={`text-xs font-mono px-2.5 py-1 rounded-full border ${isDraftBalanced ? "bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/20" : "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/20"}`}>
                Borç: ₺{totalDebitDraft.toLocaleString("tr-TR")} | Alacak: ₺{totalCreditDraft.toLocaleString("tr-TR")} ({isDraftBalanced ? "DENGELİ" : "DENGESİZ"})
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select value={jeForm.entryType} onChange={(e) => setJeForm({ ...jeForm, entryType: e.target.value })} className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                <option value="MAHSUP">Mahsup Fişi</option>
                <option value="TAHSILAT">Tahsilat Fişi</option>
                <option value="TEDIYE">Tediye Fişi</option>
                <option value="TAHAKKUK">Tahakkuk Kaydı</option>
                <option value="GELECEK_DONEM">Gelecek Dönem Gelir/Gideri</option>
                <option value="ACILIS">Açılış Fişi</option>
              </select>
              <input type="date" value={jeForm.entryDate} onChange={(e) => setJeForm({ ...jeForm, entryDate: e.target.value })} className="px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
              <input type="text" placeholder="Fiş açıklaması *" value={jeForm.description} onChange={(e) => setJeForm({ ...jeForm, description: e.target.value })} className="md:col-span-2 px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
            </div>

            <div className="space-y-2">
              {jeForm.lines.map((line, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                  <select
                    value={line.accountId}
                    onChange={(e) => {
                      const next = [...jeForm.lines]
                      next[idx].accountId = e.target.value
                      setJeForm({ ...jeForm, lines: next })
                    }}
                    className="md:col-span-5 px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]"
                  >
                    <option value="">Hesap Seçiniz...</option>
                    {postableAccounts.map((a: any) => (
                      <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Satır açıklaması"
                    value={line.description}
                    onChange={(e) => {
                      const next = [...jeForm.lines]
                      next[idx].description = e.target.value
                      setJeForm({ ...jeForm, lines: next })
                    }}
                    className="md:col-span-3 px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]"
                  />
                  <input
                    type="number"
                    placeholder="Borç ₺"
                    value={line.debit || ""}
                    onChange={(e) => {
                      const next = [...jeForm.lines]
                      next[idx].debit = parseFloat(e.target.value) || 0
                      if (next[idx].debit > 0) next[idx].credit = 0
                      setJeForm({ ...jeForm, lines: next })
                    }}
                    className="md:col-span-2 px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono"
                  />
                  <input
                    type="number"
                    placeholder="Alacak ₺"
                    value={line.credit || ""}
                    onChange={(e) => {
                      const next = [...jeForm.lines]
                      next[idx].credit = parseFloat(e.target.value) || 0
                      if (next[idx].credit > 0) next[idx].debit = 0
                      setJeForm({ ...jeForm, lines: next })
                    }}
                    className="md:col-span-2 px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={() => setJeForm({ ...jeForm, lines: [...jeForm.lines, { accountId: "", debit: 0, credit: 0, description: "" }] })}
                className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] bg-[var(--page)] text-[var(--text-2)] cursor-pointer"
              >
                + Satır Ekle
              </button>
              <button
                type="button"
                disabled={!isDraftBalanced || !jeForm.description}
                onClick={async () => {
                  const res = await postAction({ action: "CREATE_JOURNAL", data: jeForm }, "Muhasebe fişi dengeli olarak kaydedildi.")
                  if (res) {
                    setJeForm({
                      entryType: "MAHSUP",
                      entryDate: new Date().toISOString().slice(0, 10),
                      description: "",
                      autoPost: true,
                      lines: [
                        { accountId: "", debit: 0, credit: 0, description: "" },
                        { accountId: "", debit: 0, credit: 0, description: "" },
                      ],
                    })
                  }
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] rounded-xl disabled:opacity-40 cursor-pointer"
              >
                Fişi Kaydet & Deftere Aktar
              </button>
            </div>
          </div>

          {/* Fiş Listesi */}
          <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--line)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Yevmiye ve Muhasebe Fişleri ({(data?.entries || []).length})</h3>
              <span className="text-[11px] text-[var(--text-muted)]">Muhasebeleşen fişler silinmez; Ters Kayıt ile düzeltilir</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Fiş No</th>
                    <th className="px-4 py-3">Tarih</th>
                    <th className="px-4 py-3">Tür</th>
                    <th className="px-4 py-3">Açıklama</th>
                    <th className="px-4 py-3 text-right">Borç</th>
                    <th className="px-4 py-3 text-right">Alacak</th>
                    <th className="px-4 py-3">Durum</th>
                    <th className="px-4 py-3 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(data?.entries || []).map((e: any) => (
                    <tr key={e.id} className="hover:bg-[var(--muted-bg)]/40">
                      <td className="px-4 py-3 font-mono font-semibold text-[var(--navy)]">{e.entryNo}</td>
                      <td className="px-4 py-3 font-mono text-[var(--text-muted)]">{new Date(e.entryDate).toLocaleDateString("tr-TR")}</td>
                      <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] border border-[var(--line)] text-[10px]">{e.entryType}</span></td>
                      <td className="px-4 py-3 text-[var(--text)]">
                        <div>{e.description}</div>
                        <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                          {(e.lines || []).slice(0, 3).map((l: any) => `${l.accountCode} (${l.debit > 0 ? "B:" + l.debit.toLocaleString("tr-TR") : "A:" + l.credit.toLocaleString("tr-TR")})`).join(" · ")}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono">₺{Number(e.totalDebit).toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-3 text-right font-mono">₺{Number(e.totalCredit).toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${e.status === "POSTED" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : e.status === "REVERSED" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : "bg-[var(--warn-soft)] text-[var(--warn)]"}`}>
                          {e.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1.5">
                          {e.status !== "POSTED" && e.status !== "REVERSED" && (
                            <button onClick={() => postAction({ action: "POST_JOURNAL", entryId: e.id }, "Fiş onaylandı ve deftere aktarıldı.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[10px] cursor-pointer">
                              Deftere Aktar
                            </button>
                          )}
                          {e.status === "POSTED" && !e.reversingEntryId && (
                            <button onClick={() => postAction({ action: "REVERSE_JOURNAL", entryId: e.id, reason: "Kullanıcı düzeltme ters kaydı" }, "Ters kayıt fişi oluşturuldu.")} className="px-2.5 py-1 rounded-lg border border-[var(--bad)]/30 bg-[var(--bad-soft)] text-[var(--bad)] text-[10px] inline-flex items-center gap-1 cursor-pointer">
                              <RotateCcw className="size-3" /> Ters Kayıt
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
        </div>
      )}

      {/* 2. HESAP PLANI */}
      {tab === "COA" && (
        <div className="space-y-5">
          <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] p-5 shadow-sm grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Hesap Kodu</label>
              <input value={accForm.code} onChange={(e) => setAccForm({ ...accForm, code: e.target.value })} placeholder="Örn: 770.09" className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)] font-mono" />
            </div>
            <div className="md:col-span-2">
              <label className="text-[11px] text-[var(--text-muted)]">Hesap Adı</label>
              <input value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} placeholder="Örn: Danışmanlık & Hukuk Giderleri" className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]" />
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Tür</label>
              <select value={accForm.accountType} onChange={(e) => setAccForm({ ...accForm, accountType: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                <option value="ASSET">Varlık (Aktif)</option>
                <option value="LIABILITY">Yükümlülük (Pasif)</option>
                <option value="EQUITY">Öz Kaynak</option>
                <option value="REVENUE">Gelir</option>
                <option value="EXPENSE">Gider / Maliyet</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-[var(--text-muted)]">Para Birimi</label>
              <select value={accForm.currency} onChange={(e) => setAccForm({ ...accForm, currency: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl bg-white border border-[var(--line)]">
                <option value="TRY">TRY</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option>
              </select>
            </div>
            <button
              onClick={async () => {
                const res = await postAction({ action: "UPSERT_ACCOUNT", data: accForm }, "Hesap kartı eklendi.")
                if (res) setAccForm({ code: "", name: "", accountType: "EXPENSE", accountGroup: "77 Genel Yönetim", currency: "TRY", isIntercompany: false })
              }}
              className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
            >
              Hesap Ekle
            </button>
          </div>

          <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--line)] flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><BookOpen className="size-4 text-[var(--brand)]" /> Hesap Planı ({(data?.accounts || []).length})</h3>
              <input value={searchAcc} onChange={(e) => setSearchAcc(e.target.value)} placeholder="Kod veya hesap adı ara..." className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] w-60" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">Kod</th>
                    <th className="px-4 py-2.5">Hesap Adı</th>
                    <th className="px-4 py-2.5">Grup</th>
                    <th className="px-4 py-2.5">Tür</th>
                    <th className="px-4 py-2.5">Döviz</th>
                    <th className="px-4 py-2.5 text-right">Detay & Durum</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(data?.accounts || [])
                    .filter((a: any) => !searchAcc || a.code.toLowerCase().includes(searchAcc.toLowerCase()) || a.name.toLowerCase().includes(searchAcc.toLowerCase()))
                    .map((a: any) => (
                      <tr key={a.id} className="hover:bg-[var(--muted-bg)]/40">
                        <td className="px-4 py-2.5 font-mono font-semibold text-[var(--navy)]">{a.code}</td>
                        <td className="px-4 py-2.5 text-[var(--text)]">
                          <span style={{ paddingLeft: `${Math.max(0, (a.level - 2) * 14)}px` }}>{a.name}</span>
                          {a.isIntercompany && <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[var(--brand-soft)] text-[var(--brand)]">Grup İçi</span>}
                        </td>
                        <td className="px-4 py-2.5 text-[var(--text-muted)]">{a.accountGroup}</td>
                        <td className="px-4 py-2.5">{a.accountType}</td>
                        <td className="px-4 py-2.5 font-mono">{a.currency}</td>
                        <td className="px-4 py-2.5 text-right space-x-2">
                          <button onClick={() => openAccountLedger(a.id)} className="text-[11px] text-[var(--brand)] hover:underline cursor-pointer">Muavin Ekstre</button>
                          <button
                            onClick={() => postAction({ action: "UPSERT_ACCOUNT", data: { ...a, isActive: a.isActive === false } }, "Hesap aktif/pasif durumu güncellendi.")}
                            className={`text-[10px] px-2 py-0.5 rounded-full cursor-pointer ${a.isActive === false ? "bg-[var(--bad-soft)] text-[var(--bad)]" : "bg-[var(--ok-soft)] text-[var(--ok)]"}`}
                          >
                            {a.isActive === false ? "Pasif" : "Aktif"}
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

      {/* 3. MİZAN */}
      {tab === "MIZAN" && tb && (
        <div className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
          <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Scale className="size-4 text-[var(--brand)]" /> {consolidate ? "Konsolide Mizan (Şirketler Arası Eliminasyonlu)" : "Genel Mizan"}
            </h3>
            <span className={`text-xs font-mono px-2.5 py-1 rounded-full ${tb.totals.isBalanced ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--bad-soft)] text-[var(--bad)]"}`}>
              Toplam Borç: ₺{tb.totals.totalDebit.toLocaleString("tr-TR")} = Toplam Alacak: ₺{tb.totals.totalCredit.toLocaleString("tr-TR")} ({tb.totals.isBalanced ? "TAM DENGELİ" : "FARK VAR"})
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Kod</th><th className="px-4 py-2.5">Hesap Adı</th>
                  <th className="px-4 py-2.5 text-right">Toplam Borç</th><th className="px-4 py-2.5 text-right">Toplam Alacak</th>
                  <th className="px-4 py-2.5 text-right">Borç Bakiyesi</th><th className="px-4 py-2.5 text-right">Alacak Bakiyesi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {tb.rows.map((r: any) => (
                  <tr key={r.accountId} className="hover:bg-[var(--muted-bg)]/40 cursor-pointer" onClick={() => openAccountLedger(r.accountId)}>
                    <td className="px-4 py-2 font-mono font-semibold text-[var(--navy)]">{r.code}</td>
                    <td className="px-4 py-2 text-[var(--text)]">{r.name}</td>
                    <td className="px-4 py-2 text-right font-mono">₺{r.totalDebit.toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2 text-right font-mono">₺{r.totalCredit.toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2 text-right font-mono text-[var(--brand)]">₺{r.debitBalance.toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2 text-right font-mono text-[var(--ok)]">₺{r.creditBalance.toLocaleString("tr-TR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4. BİLANÇO */}
      {tab === "BILANCO" && bs && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
              <div className="text-xs text-[var(--text-muted)]">Toplam Aktif (Varlıklar)</div>
              <div className="text-2xl font-semibold font-mono text-[var(--navy)] mt-1">₺{bs.totalAssets.toLocaleString("tr-TR")}</div>
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
              <div className="text-xs text-[var(--text-muted)]">Toplam Pasif (Yükümlülük + Öz Kaynak)</div>
              <div className="text-2xl font-semibold font-mono text-[var(--navy)] mt-1">₺{bs.totalLiabilitiesAndEquity.toLocaleString("tr-TR")}</div>
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
              <div className="text-xs text-[var(--text-muted)]">Bilanço Denge Doğrulaması</div>
              <div className={`text-lg font-semibold mt-1 ${bs.isBalanced ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                {bs.isBalanced ? "✓ Aktif = Pasif Dengeli" : `Fark: ₺${bs.difference}`}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[var(--navy)] border-b border-[var(--line)] pb-2">AKTİF (VARLIKLAR)</h4>
              {[...bs.currentAssets, ...bs.nonCurrentAssets].map((r: any, i: number) => (
                <div key={i} className="flex justify-between text-xs py-1 border-b border-[var(--line-soft)]">
                  <span><span className="font-mono text-[var(--text-muted)] mr-2">{r.code}</span>{r.name}</span>
                  <span className="font-mono font-medium">₺{r.amount.toLocaleString("tr-TR")}</span>
                </div>
              ))}
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-semibold text-[var(--navy)] border-b border-[var(--line)] pb-2">PASİF (YÜKÜMLÜLÜKLER & ÖZ KAYNAKLAR)</h4>
              {[...bs.shortTermLiabilities, ...bs.longTermLiabilities, ...bs.equity].map((r: any, i: number) => (
                <div key={i} className="flex justify-between text-xs py-1 border-b border-[var(--line-soft)]">
                  <span><span className="font-mono text-[var(--text-muted)] mr-2">{r.code}</span>{r.name}</span>
                  <span className="font-mono font-medium">₺{r.amount.toLocaleString("tr-TR")}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 5. GELİR TABLOSU */}
      {tab === "GELIR" && isStmt && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-6 shadow-sm space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pb-4 border-b border-[var(--line)]">
            <div><div className="text-xs text-[var(--text-muted)]">Toplam Satış Geliri</div><div className="text-xl font-semibold font-mono text-[var(--ok)]">₺{isStmt.totalRevenue.toLocaleString("tr-TR")}</div></div>
            <div><div className="text-xs text-[var(--text-muted)]">Brüt Kâr (%{isStmt.grossMarginPct})</div><div className="text-xl font-semibold font-mono text-[var(--brand)]">₺{isStmt.grossProfit.toLocaleString("tr-TR")}</div></div>
            <div><div className="text-xs text-[var(--text-muted)]">Faaliyet Giderleri</div><div className="text-xl font-semibold font-mono text-[var(--bad)]">₺{isStmt.totalOperatingExpense.toLocaleString("tr-TR")}</div></div>
            <div><div className="text-xs text-[var(--text-muted)]">Dönem Net Kârı (%{isStmt.netMarginPct})</div><div className="text-xl font-semibold font-mono text-[var(--navy)]">₺{isStmt.netProfit.toLocaleString("tr-TR")}</div></div>
          </div>
          {[
            { title: "Brüt Satış Gelirleri", items: isStmt.revenues, sign: "+" },
            { title: "Satışların Maliyeti (COGS)", items: isStmt.costOfSales, sign: "-" },
            { title: "Faaliyet Giderleri", items: isStmt.operatingExpenses, sign: "-" },
            { title: "Diğer Gelir & Giderler", items: isStmt.otherIncomeAndExpense, sign: "" },
          ].map((sec) => (
            <div key={sec.title} className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">{sec.title}</h4>
              {sec.items.map((r: any, idx: number) => (
                <div key={idx} className="flex justify-between text-xs py-1.5 border-b border-[var(--line-soft)]">
                  <span><span className="font-mono text-[var(--text-muted)] mr-2">{r.code}</span>{r.name}</span>
                  <span className="font-mono font-medium">{sec.sign}₺{r.amount.toLocaleString("tr-TR")}</span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* 6. NAKİT AKIŞ TABLOSU */}
      {tab === "NAKIT" && cf && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { title: "İşletme Faaliyetleri", inV: cf.operatingCashIn, outV: cf.operatingCashOut, net: cf.netOperatingCashFlow },
            { title: "Yatırım Faaliyetleri", inV: cf.investingCashIn, outV: cf.investingCashOut, net: cf.netInvestingCashFlow },
            { title: "Finansman Faaliyetleri", inV: cf.financingCashIn, outV: cf.financingCashOut, net: cf.netFinancingCashFlow },
          ].map((box) => (
            <div key={box.title} className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-2 shadow-sm">
              <h4 className="text-sm font-semibold text-[var(--navy)]">{box.title}</h4>
              <div className="flex justify-between text-xs"><span className="text-[var(--text-muted)]">Nakit Girişi</span><span className="font-mono text-[var(--ok)]">+₺{box.inV.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between text-xs"><span className="text-[var(--text-muted)]">Nakit Çıkışı</span><span className="font-mono text-[var(--bad)]">-₺{box.outV.toLocaleString("tr-TR")}</span></div>
              <div className="flex justify-between text-sm font-semibold pt-2 border-t border-[var(--line)]">
                <span>Net Nakit Akışı</span><span className="font-mono">₺{box.net.toLocaleString("tr-TR")}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 7. DÖNEM & ŞİRKET YÖNETİMİ */}
      {tab === "DONEM" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Muhasebe Dönemleri & Dönem Kilidi</h3>
              <div className="flex gap-2">
                <input type="number" value={periodForm.fiscalYear} onChange={(e) => setPeriodForm({ ...periodForm, fiscalYear: Number(e.target.value) })} className="w-20 px-2 py-1 text-xs rounded-lg border border-[var(--line)] font-mono" />
                <input type="number" min={1} max={12} value={periodForm.month} onChange={(e) => setPeriodForm({ ...periodForm, month: Number(e.target.value) })} className="w-14 px-2 py-1 text-xs rounded-lg border border-[var(--line)] font-mono" />
                <button onClick={() => postAction({ action: "CREATE_PERIOD", data: periodForm }, "Yeni muhasebe dönemi açıldı.")} className="px-3 py-1 rounded-lg bg-[var(--brand)] text-white text-xs cursor-pointer">Dönem Aç</button>
              </div>
            </div>
            <div className="space-y-2">
              {(data?.periods || []).map((p: any) => (
                <div key={p.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">{p.code} · {p.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Durum: <strong className="text-[var(--navy)]">{p.status}</strong> {p.closingEntryId ? "· Kapanış Fişi Oluşturuldu" : ""}</div>
                  </div>
                  <div className="flex gap-1.5">
                    {p.status === "OPEN" && (
                      <button onClick={() => postAction({ action: "TRANSITION_PERIOD", periodId: p.id, nextStatus: "CLOSED", generateClosingEntry: true, carryForwardOpening: true }, "Dönem kapatıldı ve kapanış fişi üretildi.")} className="px-2.5 py-1 rounded-lg bg-[var(--warn-soft)] text-[var(--warn)] text-[11px] font-medium cursor-pointer">
                        Dönemi Kapat
                      </button>
                    )}
                    {p.status !== "LOCKED" && (
                      <button onClick={() => postAction({ action: "TRANSITION_PERIOD", periodId: p.id, nextStatus: "LOCKED" }, "Dönem kilitlendi.")} className="px-2.5 py-1 rounded-lg bg-[var(--bad-soft)] text-[var(--bad)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer">
                        <Lock className="size-3" /> Kilitle
                      </button>
                    )}
                    {p.status !== "OPEN" && (
                      <button onClick={() => postAction({ action: "TRANSITION_PERIOD", periodId: p.id, nextStatus: "OPEN" }, "Dönem yeniden açıldı.")} className="px-2.5 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer">
                        <Unlock className="size-3" /> Aç
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Building2 className="size-4 text-[var(--brand)]" /> Çoklu Şirket & Grup Kuruluşları</h3>
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Şirket Kodu (Örn: SUNUM-LOJ)" value={compForm.code} onChange={(e) => setCompForm({ ...compForm, code: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <input placeholder="VKN" value={compForm.taxNumber} onChange={(e) => setCompForm({ ...compForm, taxNumber: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <input placeholder="Kısa Ad *" value={compForm.name} onChange={(e) => setCompForm({ ...compForm, name: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <button onClick={async () => { const r = await postAction({ action: "UPSERT_COMPANY", data: compForm }, "Yeni şirket eklendi."); if (r) setCompForm({ code: "", name: "", legalName: "", taxNumber: "" }) }} className="px-3 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">Şirket Ekle</button>
            </div>
            <div className="space-y-2">
              {(data?.companies || []).map((c: any) => (
                <div key={c.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text)]">{c.name} <span className="font-mono text-[var(--text-muted)]">({c.code})</span></div>
                    <div className="text-[11px] text-[var(--text-muted)]">VKN: {c.taxNumber || "-"} · Baz: {c.baseCurrency} · Grup: {c.consolidationGroup}</div>
                  </div>
                  {c.isDefault && <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">Ana Şirket</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 8. DÜZENLİ / TEKRARLAYAN FİŞLER */}
      {tab === "DUZENLI" && (
        <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[var(--text)]">Düzenli ve Tekrarlayan Muhasebe Planları</h3>
          {(data?.recurring || []).map((r: any) => (
            <div key={r.id} className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text)]">{r.code} · {r.title}</div>
                <div className="text-[11px] text-[var(--text-muted)]">Periyot: {r.frequency} · Sonraki Çalışma: {new Date(r.nextRunDate).toLocaleDateString("tr-TR")} · Toplam Çalışma: {r.runCount}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-[var(--navy)]">₺{Number(r.amount).toLocaleString("tr-TR")}</span>
                <button
                  onClick={() => postAction({ action: "RUN_RECURRING", scheduleId: r.id }, "Tekrarlayan muhasebe fişi üretildi ve deftere aktarıldı.")}
                  className="px-3 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="size-3" /> Şimdi Çalıştır
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MUAVİN HESAP EKSTRESİ MODALI */}
      {ledgerModal && (
        <div className="fixed inset-0 z-50 bg-[#0B1B33]/40 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setLedgerModal(null)}>
          <div className="bg-white border border-[var(--line)] rounded-[24px] w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="p-5 border-b border-[var(--line)] bg-[var(--page)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[var(--navy)]">{ledgerModal.account.code} — {ledgerModal.account.name} (Muavin Ekstre)</h3>
                <p className="text-xs text-[var(--text-muted)]">Kapanış Bakiyesi: ₺{Number(ledgerModal.closingBalance).toLocaleString("tr-TR")}</p>
              </div>
              <button onClick={() => setLedgerModal(null)} className="px-3 py-1 rounded-lg border border-[var(--line)] text-xs cursor-pointer">Kapat</button>
            </div>
            <div className="overflow-y-auto p-4">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-3 py-2">Tarih</th><th className="px-3 py-2">Fiş No</th><th className="px-3 py-2">Açıklama</th><th className="px-3 py-2 text-right">Borç</th><th className="px-3 py-2 text-right">Alacak</th><th className="px-3 py-2 text-right">Bakiye</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {ledgerModal.movements.map((m: any, i: number) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-mono text-[var(--text-muted)]">{new Date(m.entryDate).toLocaleDateString("tr-TR")}</td>
                      <td className="px-3 py-2 font-mono">{m.entryNo}</td>
                      <td className="px-3 py-2">{m.description}</td>
                      <td className="px-3 py-2 text-right font-mono">₺{m.debit.toLocaleString("tr-TR")}</td>
                      <td className="px-3 py-2 text-right font-mono">₺{m.credit.toLocaleString("tr-TR")}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold">₺{m.runningBalance.toLocaleString("tr-TR")}</td>
                    </tr>
                  ))}
                  {ledgerModal.movements.length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-6 text-center text-[var(--text-muted)]">Bu hesapta henüz deftere aktarılmış hareket bulunmuyor.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
