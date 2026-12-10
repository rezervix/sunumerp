"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  ArrowRightLeft,
  Building2,
  Calculator,
  CheckCircle2,
  Plus,
  RefreshCw,
  Send,
  Upload,
} from "lucide-react"

type SubTab = "HESAPLAR" | "HAREKETLER" | "EKSTRE" | "SAYIM" | "TALIMAT"

export default function TreasuryCashBankPage() {
  const [tab, setTab] = useState<SubTab>("HESAPLAR")
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  const [accForm, setAccForm] = useState({ name: "", accountKind: "BANK", bankName: "", iban: "", currency: "TRY", openingBalance: 0 })
  const [txForm, setTxForm] = useState({ cashBankAccountId: "", txType: "EFT_IN", direction: "IN", amount: 0, feeAmount: 0, description: "", referenceNo: "" })
  const [trForm, setTrForm] = useState({ sourceAccountId: "", targetAccountId: "", amount: 0, feeAmount: 0, description: "" })
  const [stmtForm, setStmtForm] = useState({
    cashBankAccountId: "",
    format: "AUTO",
    rawContent: `Tarih;Aciklama;Tutar;Yon;Doviz;Referans\n2026-12-08;CICEK SEPETI FAST TAHSILAT;95000;IN;TRY;FAST-552104\n2026-12-09;GARANTI EFT MASRAFI;185.50;OUT;TRY;MASRAF-901`,
  })
  const [ruleForm, setRuleForm] = useState({ name: "", keywordPattern: "", direction: "OUT" })
  const [countForm, setCountForm] = useState({ cashBankAccountId: "", countedBalance: 0, notes: "" })
  const [poForm, setPoForm] = useState({
    cashBankAccountId: "",
    title: "Haftalık Tedarikçi Toplu EFT Talimatı",
    scheduledDate: new Date().toISOString().slice(0, 10),
    beneficiaryName: "",
    iban: "",
    amount: 0,
  })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/finance/treasury")
      if (res.ok) {
        const json = await res.json()
        setData(json)
        const accs = json.cashPosition?.accounts || []
        if (accs.length > 0 && !txForm.cashBankAccountId) {
          setTxForm((p) => ({ ...p, cashBankAccountId: accs[0].id }))
          setStmtForm((p) => ({ ...p, cashBankAccountId: accs.find((a: any) => a.accountKind === "BANK")?.id || accs[0].id }))
          setCountForm((p) => ({ ...p, cashBankAccountId: accs.find((a: any) => a.accountKind === "CASH")?.id || accs[0].id }))
          setPoForm((p) => ({ ...p, cashBankAccountId: accs.find((a: any) => a.accountKind === "BANK")?.id || accs[0].id }))
        }
      }
    } catch {
      toast.error("Kasa/Banka verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [txForm.cashBankAccountId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const postAction = async (payload: Record<string, any>, msg: string) => {
    const res = await fetch("/api/finance/treasury", {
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

  const pos = data?.cashPosition
  const accounts: any[] = pos?.accounts || []

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Kasa, Banka, Sanal POS & Nakit Yönetimi"
        subtitle="Çoklu Kasa/Banka/Döviz Hesapları · Virman & Transfer · CSV/MT940 Banka Ekstresi Otomatik Eşleştirme (Çift Muhasebe Korumalı) · Kasa Sayımı · Toplu Ödeme Talimatları"
        actions={
          <button onClick={loadData} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      {/* Nakit Pozisyonu Özet Kartları */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Toplam Kasa (₺)</div>
          <div className="text-xl font-semibold font-mono text-[var(--navy)] mt-1">₺{(pos?.cashBalanceTry || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Toplam Banka (₺)</div>
          <div className="text-xl font-semibold font-mono text-[var(--brand)] mt-1">₺{(pos?.bankBalanceTry || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Sanal POS Hakediş</div>
          <div className="text-xl font-semibold font-mono text-[var(--ok)] mt-1">₺{(pos?.virtualPosBalanceTry || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Kredi Kartı Borcu</div>
          <div className="text-xl font-semibold font-mono text-[var(--bad)] mt-1">₺{(pos?.creditCardDebtTry || 0).toLocaleString("tr-TR")}</div>
        </div>
        <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)] uppercase">Net Nakit Pozisyonu</div>
          <div className="text-xl font-semibold font-mono text-[var(--ok)] mt-1">₺{(pos?.netCashPositionTry || 0).toLocaleString("tr-TR")}</div>
        </div>
      </div>

      {/* Sekmeler */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "HESAPLAR", label: "Kasa, Banka & Transfer" },
          { key: "HAREKETLER", label: "Kasa & Banka Hareketleri" },
          { key: "EKSTRE", label: "Banka Ekstresi (CSV/MT940) & Eşleştirme" },
          { key: "SAYIM", label: "Kasa Sayımı & Fark Takibi" },
          { key: "TALIMAT", label: "Ödeme Talimatları & Toplu Ödeme" },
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

      {/* 1. HESAPLAR & TRANSFER */}
      {tab === "HESAPLAR" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {accounts.map((a) => (
              <div key={a.id} className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 shadow-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono text-[var(--text-muted)]">{a.code} · {a.accountKind}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-mono text-[10px]">{a.currency}</span>
                </div>
                <div className="text-sm font-semibold text-[var(--text)]">{a.name}</div>
                {a.iban && <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">{a.iban}</div>}
                <div className="pt-2 border-t border-[var(--line-soft)] flex items-baseline justify-between">
                  <span className="text-lg font-semibold font-mono text-[var(--navy)]">
                    {Number(a.currentBalance).toLocaleString("tr-TR")} {a.currency}
                  </span>
                  {a.currency !== "TRY" && (
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">≈ ₺{Number(a.baseCurrencyBalanceTry).toLocaleString("tr-TR")}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Yeni Kasa / Banka Kartı */}
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Plus className="size-4 text-[var(--brand)]" /> Yeni Kasa / Banka / Sanal POS Hesabı</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <input placeholder="Hesap Adı *" value={accForm.name} onChange={(e) => setAccForm({ ...accForm, name: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <select value={accForm.accountKind} onChange={(e) => setAccForm({ ...accForm, accountKind: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="BANK">Banka Hesabı</option>
                  <option value="CASH">Kasa Hesabı</option>
                  <option value="VIRTUAL_POS">Sanal POS</option>
                  <option value="CREDIT_CARD">Kurumsal Kredi Kartı</option>
                </select>
                <select value={accForm.currency} onChange={(e) => setAccForm({ ...accForm, currency: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="TRY">TRY</option><option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option>
                </select>
                <input placeholder="Banka / Sağlayıcı" value={accForm.bankName} onChange={(e) => setAccForm({ ...accForm, bankName: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <input type="number" placeholder="Açılış Bakiyesi" value={accForm.openingBalance || ""} onChange={(e) => setAccForm({ ...accForm, openingBalance: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input placeholder="IBAN (opsiyonel)" value={accForm.iban} onChange={(e) => setAccForm({ ...accForm, iban: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
              </div>
              <button
                onClick={async () => {
                  const ok = await postAction({ action: "UPSERT_ACCOUNT", data: accForm }, "Hesap kartı kaydedildi.")
                  if (ok) setAccForm({ name: "", accountKind: "BANK", bankName: "", iban: "", currency: "TRY", openingBalance: 0 })
                }}
                className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
              >
                Hesap Kartı Oluştur
              </button>
            </div>

            {/* Hesaplar Arası Virman / Transfer */}
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><ArrowRightLeft className="size-4 text-[var(--brand)]" /> Kasa / Banka Virman & Transfer</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={trForm.sourceAccountId} onChange={(e) => setTrForm({ ...trForm, sourceAccountId: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="">Kaynak Hesap...</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
                </select>
                <select value={trForm.targetAccountId} onChange={(e) => setTrForm({ ...trForm, targetAccountId: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="">Hedef Hesap...</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>)}
                </select>
                <input type="number" placeholder="Tutar" value={trForm.amount || ""} onChange={(e) => setTrForm({ ...trForm, amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input type="number" placeholder="Banka Masrafı (₺)" value={trForm.feeAmount || ""} onChange={(e) => setTrForm({ ...trForm, feeAmount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
                <input placeholder="Transfer açıklaması" value={trForm.description} onChange={(e) => setTrForm({ ...trForm, description: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
              </div>
              <button
                onClick={async () => {
                  const ok = await postAction({ action: "TRANSFER", data: trForm }, "Virman transferi ve muhasebe kaydı tamamlandı.")
                  if (ok) setTrForm({ sourceAccountId: "", targetAccountId: "", amount: 0, feeAmount: 0, description: "" })
                }}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white text-xs font-medium cursor-pointer"
              >
                Transferi Gerçekleştir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. HAREKETLER */}
      {tab === "HAREKETLER" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <select value={txForm.cashBankAccountId} onChange={(e) => setTxForm({ ...txForm, cashBankAccountId: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select value={txForm.txType} onChange={(e) => setTxForm({ ...txForm, txType: e.target.value, direction: e.target.value.endsWith("_IN") || e.target.value === "POS_SETTLEMENT" ? "IN" : "OUT" })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="EFT_IN">EFT Tahsilat (+)</option>
              <option value="FAST_IN">FAST Tahsilat (+)</option>
              <option value="CASH_IN">Nakit Tahsilat (+)</option>
              <option value="POS_SETTLEMENT">Sanal POS Hakediş (+)</option>
              <option value="EFT_OUT">EFT Ödeme (-)</option>
              <option value="HAVALE_OUT">Havale Ödeme (-)</option>
              <option value="CASH_OUT">Nakit Ödeme (-)</option>
              <option value="BANK_FEE">Banka Masraf/Komisyon (-)</option>
            </select>
            <input type="number" placeholder="Tutar *" value={txForm.amount || ""} onChange={(e) => setTxForm({ ...txForm, amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <input placeholder="Açıklama *" value={txForm.description} onChange={(e) => setTxForm({ ...txForm, description: e.target.value })} className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <button
              onClick={async () => {
                const ok = await postAction({ action: "RECORD_TX", data: txForm }, "Kasa/Banka hareketi kaydedildi ve muhasebeleşti.")
                if (ok) setTxForm((p) => ({ ...p, amount: 0, description: "", referenceNo: "" }))
              }}
              className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
            >
              Hareket Ekle
            </button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-4 py-3">İşlem No</th><th className="px-4 py-3">Tarih</th><th className="px-4 py-3">Hesap</th><th className="px-4 py-3">Tür</th><th className="px-4 py-3">Açıklama</th><th className="px-4 py-3">Mutabakat</th><th className="px-4 py-3 text-right">Tutar</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(data?.transactions || []).map((t: any) => (
                    <tr key={t.id}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[var(--navy)]">{t.txNo}</td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">{new Date(t.txDate).toLocaleDateString("tr-TR")}</td>
                      <td className="px-4 py-2.5">{t.accountName}</td>
                      <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[10px]">{t.txType}</span></td>
                      <td className="px-4 py-2.5 text-[var(--text)]">{t.description}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${t.reconciliationStatus === "MATCHED" || t.reconciliationStatus === "RECONCILED" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--warn-soft)] text-[var(--warn)]"}`}>
                          {t.reconciliationStatus}
                        </span>
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono font-semibold ${t.direction === "IN" ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                        {t.direction === "IN" ? "+" : "-"}{Number(t.amount).toLocaleString("tr-TR")} {t.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. BANKA EKSTRESİ YÜKLEME (CSV & MT940) + EŞLEŞTİRME */}
      {tab === "EKSTRE" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Upload className="size-4 text-[var(--brand)]" /> Banka Ekstresi İçe Aktar (CSV veya SWIFT MT940)</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={stmtForm.cashBankAccountId} onChange={(e) => setStmtForm({ ...stmtForm, cashBankAccountId: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  {accounts.filter((a) => a.accountKind === "BANK").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
                <select value={stmtForm.format} onChange={(e) => setStmtForm({ ...stmtForm, format: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="AUTO">Otomatik Algıla (CSV / MT940)</option>
                  <option value="CSV">CSV Formatı</option>
                  <option value="MT940">SWIFT MT940 Formatı</option>
                </select>
              </div>
              <textarea rows={4} value={stmtForm.rawContent} onChange={(e) => setStmtForm({ ...stmtForm, rawContent: e.target.value })} className="w-full p-3 text-xs font-mono rounded-xl border border-[var(--line)] bg-[var(--page)]" />
              <button
                onClick={() => postAction({ action: "IMPORT_STATEMENT", data: stmtForm }, "Banka ekstresi ayrıştırıldı ve otomatik eşleştirme önerileri üretildi.")}
                className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
              >
                Ekstreyi İçe Aktar & Eşleştirme Öner
              </button>
            </div>

            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)]">Otomatik Eşleştirme Kuralları</h3>
              <input placeholder="Kural Adı *" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <input placeholder="Anahtar Kelime (Örn: TURKCELL)" value={ruleForm.keywordPattern} onChange={(e) => setRuleForm({ ...ruleForm, keywordPattern: e.target.value })} className="w-full px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <button
                onClick={async () => {
                  const ok = await postAction({ action: "UPSERT_RULE", data: ruleForm }, "Eşleştirme kuralı kaydedildi.")
                  if (ok) setRuleForm({ name: "", keywordPattern: "", direction: "OUT" })
                }}
                className="w-full py-2 rounded-xl bg-[var(--brand-soft)] text-[var(--brand)] text-xs font-medium cursor-pointer"
              >
                Kural Ekle
              </button>
              <div className="space-y-1.5 pt-2 border-t border-[var(--line-soft)]">
                {(data?.matchingRules || []).map((r: any) => (
                  <div key={r.id} className="text-[11px] flex justify-between text-[var(--text-2)]">
                    <span>{r.name}</span><span className="font-mono text-[var(--text-muted)]">{r.keywordPattern || r.counterpartyIban}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--line)] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text)]">Banka Ekstresi Satırları & Mutabakat</h3>
              <span className="text-[11px] text-[var(--ok)] font-medium">Mevcut kayıtla eşleşen satırlar ikinci kez muhasebeleştirilmez</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-4 py-2.5">Tarih</th><th className="px-4 py-2.5">Açıklama & Ref</th><th className="px-4 py-2.5 text-right">Tutar</th><th className="px-4 py-2.5">Durum & Öneri</th><th className="px-4 py-2.5 text-right">İşlem</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {(data?.statementLines || []).map((l: any) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-muted)]">{new Date(l.statementDate).toLocaleDateString("tr-TR")}</td>
                      <td className="px-4 py-2.5">
                        <div className="text-[var(--text)]">{l.description}</div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">Ref: {l.referenceNo || "-"} · {l.matchRuleApplied || "Öneri yok"}</div>
                      </td>
                      <td className={`px-4 py-2.5 text-right font-mono font-semibold ${l.direction === "IN" ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                        {l.direction === "IN" ? "+" : "-"}{Number(l.amount).toLocaleString("tr-TR")} {l.currency}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] ${l.matchStatus === "MATCHED" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : l.matchStatus === "SUGGESTED" ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "bg-[var(--warn-soft)] text-[var(--warn)]"}`}>
                          {l.matchStatus} {l.matchConfidence ? `(%${l.matchConfidence})` : ""}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1.5">
                        {l.matchStatus !== "MATCHED" && l.matchedTxId && (
                          <button
                            onClick={() => postAction({ action: "CONFIRM_MATCH", data: { statementLineId: l.id, matchedTxId: l.matchedTxId } }, "Mevcut hareketle eşleştirildi (çift kayıt önlendi).")}
                            className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[11px] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="size-3" /> Öneriyi Onayla
                          </button>
                        )}
                        {l.matchStatus !== "MATCHED" && !l.matchedTxId && (
                          <button
                            onClick={() => postAction({ action: "CONFIRM_MATCH", data: { statementLineId: l.id, createNewTransactionIfUnlinked: true } }, "Yeni banka hareketi ve muhasebe fişi oluşturularak eşleştirildi.")}
                            className="px-2.5 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[11px] cursor-pointer"
                          >
                            Kayıt Oluştur & Eşleştir
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 4. KASA SAYIMI */}
      {tab === "SAYIM" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Calculator className="size-4 text-[var(--brand)]" /> Fiziki Kasa Sayımı & Fark Kaydı (197/397)</h3>
            <select value={countForm.cashBankAccountId} onChange={(e) => setCountForm({ ...countForm, cashBankAccountId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              {accounts.filter((a) => a.accountKind === "CASH").map((a) => <option key={a.id} value={a.id}>{a.name} (Sistem: {a.currentBalance.toLocaleString("tr-TR")} {a.currency})</option>)}
            </select>
            <input type="number" placeholder="Fiziki Sayılan Tutar" value={countForm.countedBalance || ""} onChange={(e) => setCountForm({ ...countForm, countedBalance: parseFloat(e.target.value) || 0 })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <input placeholder="Sayım notu" value={countForm.notes} onChange={(e) => setCountForm({ ...countForm, notes: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <button onClick={() => postAction({ action: "RECORD_CASH_COUNT", data: countForm }, "Kasa sayımı kaydedildi; fark varsa 197/397 fişi oluşturuldu.")} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">Sayımı Onayla</button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-[var(--text)]">Kasa Sayım Geçmişi</h3>
            {(data?.cashCounts || []).map((c: any) => (
              <div key={c.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-[var(--text)]">{c.countNo} · {new Date(c.countDate).toLocaleDateString("tr-TR")}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">Sistem: ₺{c.systemBalance.toLocaleString("tr-TR")} · Sayılan: ₺{c.countedBalance.toLocaleString("tr-TR")}</div>
                </div>
                <span className={`font-mono font-semibold ${c.differenceAmount === 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>
                  Fark: ₺{c.differenceAmount.toLocaleString("tr-TR")}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. ÖDEME TALİMATLARI & TOPLU ÖDEME */}
      {tab === "TALIMAT" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Send className="size-4 text-[var(--brand)]" /> Yeni Ödeme Talimatı Oluştur</h3>
            <select value={poForm.cashBankAccountId} onChange={(e) => setPoForm({ ...poForm, cashBankAccountId: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              {accounts.filter((a) => a.accountKind === "BANK").map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input placeholder="Talimat Başlığı" value={poForm.title} onChange={(e) => setPoForm({ ...poForm, title: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Alıcı Unvan *" value={poForm.beneficiaryName} onChange={(e) => setPoForm({ ...poForm, beneficiaryName: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
              <input type="number" placeholder="Tutar (₺) *" value={poForm.amount || ""} onChange={(e) => setPoForm({ ...poForm, amount: parseFloat(e.target.value) || 0 })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            </div>
            <input placeholder="Alıcı IBAN" value={poForm.iban} onChange={(e) => setPoForm({ ...poForm, iban: e.target.value })} className="w-full px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <button
              onClick={async () => {
                if (!poForm.beneficiaryName || poForm.amount <= 0) return toast.error("Alıcı ve tutar zorunludur.")
                const ok = await postAction({
                  action: "CREATE_PAYMENT_ORDER",
                  data: {
                    cashBankAccountId: poForm.cashBankAccountId,
                    title: poForm.title,
                    scheduledDate: poForm.scheduledDate,
                    items: [{ beneficiaryName: poForm.beneficiaryName, iban: poForm.iban, amount: poForm.amount }],
                  },
                }, "Ödeme talimatı onaya gönderildi.")
                if (ok) setPoForm((p) => ({ ...p, beneficiaryName: "", iban: "", amount: 0 }))
              }}
              className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
            >
              Talimatı Onaya Gönder
            </button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Building2 className="size-4 text-[var(--brand)]" /> Bekleyen & Gerçekleşen Talimatlar</h3>
            {(data?.paymentOrders || []).map((po: any) => (
              <div key={po.id} className="p-3.5 rounded-xl bg-[var(--page)] border border-[var(--line)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--text)]">{po.orderNo} · {po.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{po.itemCount} kalem · Plan: {new Date(po.scheduledDate).toLocaleDateString("tr-TR")} · Durum: <strong>{po.status}</strong></div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-[var(--navy)]">₺{Number(po.totalAmount).toLocaleString("tr-TR")}</span>
                  {po.status !== "EXECUTED" && (
                    <button onClick={() => postAction({ action: "EXECUTE_PAYMENT_ORDER", orderId: po.id }, "Toplu ödeme talimatı gerçekleştirildi ve banka hareketlerine işlendi.")} className="px-3 py-1.5 rounded-lg bg-[var(--brand)] text-white text-[11px] cursor-pointer">
                      Toplu Öde
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
