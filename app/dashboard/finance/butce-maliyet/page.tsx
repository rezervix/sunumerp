"use client"

import React, { useEffect, useState, useCallback } from "react"
import { toast } from "sonner"
import { FinanceSubNav } from "@/components/finance/FinanceSubNav"
import {
  BarChart3,
  Building,
  CheckCircle2,
  Layers,
  Package,
  Plus,
  RefreshCw,
  Scale,
  Truck,
  UserCheck,
} from "lucide-react"

type SubTab = "BUTCE" | "MASRAF" | "MALIYET_SEKTOR" | "SABIT_KIYMET" | "MUTABAKAT_IK"

export default function BudgetCostAssetsPage() {
  const [tab, setTab] = useState<SubTab>("BUTCE")
  const [data, setData] = useState<any>(null)
  const [invMethod, setInvMethod] = useState<"FIFO" | "LIFO" | "WEIGHTED_AVERAGE">("FIFO")
  const [loading, setLoading] = useState(true)

  const [bdgForm, setBdgForm] = useState({ name: "", fiscalYear: 2026, periodType: "ANNUAL", budgetScope: "DEPARTMENT", totalPlannedIncome: 500000, totalPlannedExpense: 320000 })
  const [ccForm, setCcForm] = useState({ name: "", centerType: "DEPARTMENT", allocationMethod: "DIRECT" })
  const [allocForm, setAllocForm] = useState({ sourceDescription: "Genel Ofis Elektrik & Güvenlik Dağıtımı", totalAmount: 30000, method: "EQUAL" as "EQUAL" | "PROPORTIONAL" | "CUSTOM_KEY", targetIds: [] as string[] })
  const [faForm, setFaForm] = useState({ name: "", assetCategory: "IT_ELECTRONICS", acquisitionCost: 120000, salvageValue: 10000, usefulLifeYears: 4, depreciationMethod: "STRAIGHT_LINE", location: "Merkez Ofis" })
  const [recForm, setRecForm] = useState({ reconciliationType: "CUSTOMER", targetName: "", ourBalance: 0, counterpartyBalance: 0 })
  const [persForm, setPersForm] = useState({ userId: "", expenseKind: "EXPENSE_CLAIM", periodMonth: new Date().toISOString().slice(0, 7), grossAmount: 0, deductionsAmount: 0, notes: "" })

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/finance/planning?inventoryMethod=${invMethod}`)
      if (res.ok) {
        const json = await res.json()
        setData(json)
        if (json.costCenters?.length >= 2 && allocForm.targetIds.length === 0) {
          setAllocForm((p) => ({ ...p, targetIds: json.costCenters.slice(0, 3).map((c: any) => c.id) }))
        }
        if (json.employees?.length > 0 && !persForm.userId) {
          setPersForm((p) => ({ ...p, userId: json.employees[0].id }))
        }
      }
    } catch {
      toast.error("Bütçe ve maliyet verileri yüklenemedi.")
    } finally {
      setLoading(false)
    }
  }, [invMethod, allocForm.targetIds.length, persForm.userId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const postAction = async (payload: Record<string, any>, msg: string) => {
    const res = await fetch("/api/finance/planning", {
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

  const hub = data?.crossModuleHub

  return (
    <div className="space-y-6">
      <FinanceSubNav
        title="Bütçe, Maliyet Muhasebesi, Sektörel Kârlılık & Sabit Kıymetler"
        subtitle="Bütçe & Revizyon Sapmaları · Masraf Merkezi Gider Dağıtımı · Stok FIFO/LIFO/Ortalama · Filo/Turizm/Otel/Proje Kârlılığı · Demirbaş Amortisman · Mutabakat & Personel Bordro"
        actions={
          <button onClick={loadData} className="p-2 rounded-xl bg-white border border-[var(--line)] hover:text-[var(--brand)] cursor-pointer">
            <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 border-b border-[var(--line)] pb-3">
        {[
          { key: "BUTCE", label: `Bütçeler (${(data?.budgets || []).length})` },
          { key: "MASRAF", label: `Masraf Merkezleri & Dağıtım (${(data?.costCenters || []).length})` },
          { key: "MALIYET_SEKTOR", label: "Maliyet, Stok & Sektörel Entegrasyonlar" },
          { key: "SABIT_KIYMET", label: `Sabit Kıymet & Amortisman (${(data?.fixedAssets || []).length})` },
          { key: "MUTABAKAT_IK", label: "Mutabakatlar & Personel / İK" },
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

      {/* 1. BÜTÇE YÖNETİMİ */}
      {tab === "BUTCE" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <input placeholder="Bütçe Adı *" value={bdgForm.name} onChange={(e) => setBdgForm({ ...bdgForm, name: e.target.value })} className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <select value={bdgForm.budgetScope} onChange={(e) => setBdgForm({ ...bdgForm, budgetScope: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="COMPANY">Şirket Geneli</option><option value="BRANCH">Şube</option><option value="DEPARTMENT">Departman</option>
              <option value="PROJECT">Proje</option><option value="HR">Personel / İK</option><option value="OPERATIONS">Operasyon / Filo</option><option value="PROCUREMENT">Satın Alma</option>
            </select>
            <input type="number" placeholder="Plan Gelir (₺)" value={bdgForm.totalPlannedIncome} onChange={(e) => setBdgForm({ ...bdgForm, totalPlannedIncome: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <input type="number" placeholder="Plan Gider (₺)" value={bdgForm.totalPlannedExpense} onChange={(e) => setBdgForm({ ...bdgForm, totalPlannedExpense: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <button onClick={async () => { const r = await postAction({ action: "UPSERT_BUDGET", data: bdgForm }, "Bütçe oluşturuldu ve onaya gönderildi."); if (r) setBdgForm((p) => ({ ...p, name: "" })) }} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">
              Bütçe Oluştur
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(data?.budgets || []).map((b: any) => (
              <div key={b.id} className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--navy)]">{b.name} <span className="font-mono text-xs text-[var(--text-muted)]">v{b.versionNo}</span></div>
                    <div className="text-[11px] text-[var(--text-muted)]">{b.code} · {b.budgetScope} · {b.periodType} {b.fiscalYear} · Durum: <strong>{b.status}</strong></div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${b.alertState === "EXCEEDED" ? "bg-[var(--bad-soft)] text-[var(--bad)]" : b.alertState === "WARNING" ? "bg-[var(--warn-soft)] text-[var(--warn)]" : "bg-[var(--ok-soft)] text-[var(--ok)]"}`}>
                    Kullanım %{b.expenseUtilizationPct}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[var(--page)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Plan Gider</div>
                    <div className="font-mono font-semibold">₺{Number(b.totalPlannedExpense).toLocaleString("tr-TR")}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--page)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Gerçekleşen</div>
                    <div className="font-mono font-semibold text-[var(--brand)]">₺{Number(b.actualExpense).toLocaleString("tr-TR")}</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[var(--page)]">
                    <div className="text-[10px] text-[var(--text-muted)]">Sapma</div>
                    <div className={`font-mono font-semibold ${b.expenseVariance > 0 ? "text-[var(--bad)]" : "text-[var(--ok)]"}`}>₺{Number(b.expenseVariance).toLocaleString("tr-TR")}</div>
                  </div>
                </div>
                <div className="w-full h-2 rounded-full bg-[var(--muted-bg)] overflow-hidden">
                  <div className={`h-full rounded-full ${b.alertState === "EXCEEDED" ? "bg-[var(--bad-fill)]" : b.alertState === "WARNING" ? "bg-[var(--warn-fill)]" : "bg-[var(--brand)]"}`} style={{ width: `${Math.min(100, b.expenseUtilizationPct)}%` }} />
                </div>
                <div className="flex justify-end gap-2">
                  {b.status !== "APPROVED" && (
                    <button onClick={() => postAction({ action: "APPROVE_BUDGET", budgetId: b.id }, "Bütçe onaylandı.")} className="px-3 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[11px] font-medium cursor-pointer">Onayla</button>
                  )}
                  <button
                    onClick={() => postAction({ action: "UPSERT_BUDGET", data: { id: b.id, createRevision: true, name: `${b.name} (Revize)`, fiscalYear: b.fiscalYear, budgetScope: b.budgetScope, totalPlannedIncome: b.totalPlannedIncome, totalPlannedExpense: Math.round(b.totalPlannedExpense * 1.1) } }, "Revize bütçe versiyonu oluşturuldu.")}
                    className="px-3 py-1 rounded-lg border border-[var(--line)] text-[11px] text-[var(--text-2)] cursor-pointer"
                  >
                    + Revize Versiyon Aç
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. MASRAF MERKEZLERİ & DAĞITIM */}
      {tab === "MASRAF" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Plus className="size-4 text-[var(--brand)]" /> Yeni Masraf Merkezi</h3>
              <div className="grid grid-cols-3 gap-2">
                <input placeholder="Merkez Adı *" value={ccForm.name} onChange={(e) => setCcForm({ ...ccForm, name: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <select value={ccForm.centerType} onChange={(e) => setCcForm({ ...ccForm, centerType: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
                  <option value="DEPARTMENT">Departman</option><option value="BRANCH">Şube</option><option value="PROJECT">Proje</option>
                  <option value="PRODUCT">Ürün</option><option value="CUSTOMER">Müşteri</option><option value="VEHICLE">Araç</option><option value="TOUR">Tur</option><option value="OPERATION">Operasyon</option>
                </select>
              </div>
              <button onClick={async () => { const r = await postAction({ action: "UPSERT_COST_CENTER", data: ccForm }, "Masraf merkezi eklendi."); if (r) setCcForm({ name: "", centerType: "DEPARTMENT", allocationMethod: "DIRECT" }) }} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">Kaydet</button>
            </div>

            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2"><Layers className="size-4 text-[var(--brand)]" /> Çoklu Masraf Merkezine Gider Dağıtımı</h3>
              <div className="grid grid-cols-3 gap-2">
                <input placeholder="Gider açıklaması" value={allocForm.sourceDescription} onChange={(e) => setAllocForm({ ...allocForm, sourceDescription: e.target.value })} className="col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
                <input type="number" placeholder="Tutar (₺)" value={allocForm.totalAmount} onChange={(e) => setAllocForm({ ...allocForm, totalAmount: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select value={allocForm.method} onChange={(e) => setAllocForm({ ...allocForm, method: e.target.value as any })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
                  <option value="EQUAL">Eşit Dağıtım</option>
                  <option value="PROPORTIONAL">Oransal Dağıtım</option>
                  <option value="CUSTOM_KEY">Özel Anahtar Dağıtımı</option>
                </select>
                <button
                  onClick={() => postAction({
                    action: "CREATE_ALLOCATION",
                    data: {
                      sourceDescription: allocForm.sourceDescription,
                      totalAmount: allocForm.totalAmount,
                      method: allocForm.method,
                      targets: allocForm.targetIds.map((id, i) => ({ costCenterId: id, weight: i === 0 ? 40 : i === 1 ? 35 : 25 })),
                    },
                  }, "Gider seçili masraf merkezlerine kuruş hassasiyetiyle dağıtıldı.")}
                  className="px-4 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer"
                >
                  Dağıtımı Uygula ({allocForm.targetIds.length} Merkez)
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                <tr><th className="px-4 py-3">Kod & Merkez</th><th className="px-4 py-3">Tür</th><th className="px-4 py-3 text-right">Gelir</th><th className="px-4 py-3 text-right">Doğrudan Maliyet</th><th className="px-4 py-3 text-right">Dağıtılan Gider</th><th className="px-4 py-3 text-right">Net Kâr</th><th className="px-4 py-3 text-right">Marj</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {(data?.costCenters || []).map((c: any) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5"><span className="font-mono font-semibold text-[var(--navy)] mr-2">{c.code}</span>{c.name}</td>
                    <td className="px-4 py-2.5"><span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[10px]">{c.centerType}</span></td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--ok)]">₺{Number(c.revenue).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2.5 text-right font-mono">₺{Number(c.directCost).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2.5 text-right font-mono text-[var(--warn)]">₺{Number(c.allocatedOverhead).toLocaleString("tr-TR")}</td>
                    <td className={`px-4 py-2.5 text-right font-mono font-semibold ${c.netProfit >= 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}`}>₺{Number(c.netProfit).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-2.5 text-right font-mono">%{c.netMarginPct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. MALİYET MUHASEBESİ, STOK & ÇİFT YÖNLÜ SEKTÖREL ENTEGRASYONLAR */}
      {tab === "MALIYET_SEKTOR" && hub && (
        <div className="space-y-6">
          {/* Sektörel Finans Özeti (Gerçek Filo, Otel, Tur, Rent-a-Car, B2B modüllerinden!) */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1.5"><Truck className="size-3.5 text-[var(--brand)]" /> Filo & Lojistik TCO</div>
              <div className="text-lg font-semibold font-mono text-[var(--navy)]">₺{hub.sectoral.fleet.totalFleetCostTry.toLocaleString("tr-TR")}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Yakıt: ₺{hub.sectoral.fleet.fuelCostTry.toLocaleString("tr-TR")} · Bakım: ₺{hub.sectoral.fleet.maintenanceCostTry.toLocaleString("tr-TR")} · {hub.sectoral.fleet.vehicleCount} Araç</div>
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1.5"><Building className="size-3.5 text-[var(--brand)]" /> Otel PMS Geliri</div>
              <div className="text-lg font-semibold font-mono text-[var(--ok)]">₺{hub.sectoral.hotel.totalRevenueTry.toLocaleString("tr-TR")}</div>
              <div className="text-[11px] text-[var(--text-muted)]">{hub.sectoral.hotel.reservationCount} Rez. · Tahsil: ₺{hub.sectoral.hotel.collectedTry.toLocaleString("tr-TR")} · Kalan: ₺{hub.sectoral.hotel.balanceDueTry.toLocaleString("tr-TR")}</div>
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1.5"><BarChart3 className="size-3.5 text-[var(--brand)]" /> Tur Operatörlüğü Net Kâr</div>
              <div className="text-lg font-semibold font-mono text-[var(--brand)]">₺{hub.sectoral.tour.netProfitTry.toLocaleString("tr-TR")}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Gelir: ₺{hub.sectoral.tour.totalRevenueTry.toLocaleString("tr-TR")} · Gider: ₺{hub.sectoral.tour.totalCostTry.toLocaleString("tr-TR")}</div>
            </div>
            <div className="bg-white/80 border border-[var(--line)] rounded-2xl p-4 space-y-1">
              <div className="text-[11px] text-[var(--text-muted)] uppercase flex items-center gap-1.5"><Package className="size-3.5 text-[var(--brand)]" /> Rent-a-Car & B2B Havuz</div>
              <div className="text-lg font-semibold font-mono text-[var(--navy)]">₺{hub.sectoral.rentACar.totalRevenueTry.toLocaleString("tr-TR")}</div>
              <div className="text-[11px] text-[var(--text-muted)]">Depozito: ₺{hub.sectoral.rentACar.depositsHeldTry.toLocaleString("tr-TR")} · B2B Alacak: ₺{hub.sectoral.b2bPartner.openReceivableTry.toLocaleString("tr-TR")}</div>
            </div>
          </div>

          {/* Stok Değerleme (FIFO / LIFO / Ortalama) */}
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[var(--line)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text)]">Stok Değerleme, COGS & Ürün Kârlılığı</h3>
                <p className="text-xs text-[var(--text-muted)]">Toplam Envanter: ₺{hub.inventory.totalInventoryValueTry.toLocaleString("tr-TR")} · COGS: ₺{hub.inventory.cogsTotalTry.toLocaleString("tr-TR")} · Fire/Zayi: ₺{hub.inventory.shrinkageLossTry.toLocaleString("tr-TR")}</p>
              </div>
              <select value={invMethod} onChange={(e) => setInvMethod(e.target.value as any)} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] bg-white">
                <option value="FIFO">FIFO Maliyet Yöntemi</option>
                <option value="WEIGHTED_AVERAGE">Ağırlıklı Ortalama Maliyet</option>
                <option value="LIFO">LIFO (Yapılandırılabilir Hesaplama)</option>
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                  <tr><th className="px-4 py-2.5">SKU & Ürün</th><th className="px-4 py-2.5 text-right">Stok</th><th className="px-4 py-2.5 text-right">Birim Maliyet</th><th className="px-4 py-2.5 text-right">Envanter Değeri</th><th className="px-4 py-2.5 text-right">10 Adet COGS ({invMethod})</th><th className="px-4 py-2.5 text-right">Marj %</th></tr>
                </thead>
                <tbody className="divide-y divide-[var(--line-soft)]">
                  {hub.inventory.items.slice(0, 10).map((it: any) => (
                    <tr key={it.itemId}>
                      <td className="px-4 py-2"><span className="font-mono text-[var(--text-muted)] mr-2">{it.sku}</span>{it.name}</td>
                      <td className="px-4 py-2 text-right font-mono">{it.totalQty}</td>
                      <td className="px-4 py-2 text-right font-mono">₺{it.averageUnitCost.toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-2 text-right font-mono font-semibold">₺{it.totalInventoryValue.toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-2 text-right font-mono text-[var(--brand)]">₺{it.simulated10UnitCogs.toLocaleString("tr-TR")}</td>
                      <td className="px-4 py-2 text-right font-mono text-[var(--ok)]">%{it.unitMarginPct}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Çift Yönlü Satış & Satın Alma Entegrasyonu */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)]">Satış Siparişleri ↔ Faturalandırma (Çift Yönlü)</h3>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {hub.salesOrders.slice(0, 8).map((o: any) => (
                  <div key={o.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text)] truncate">{o.orderNumber} · {o.customerName}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Tutar: ₺{o.totalAmount.toLocaleString("tr-TR")} · Ödeme: <strong>{o.paymentStatus}</strong> · Kâr Marjı: %{o.netMarginPct}</div>
                    </div>
                    {o.invoiced ? (
                      <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] shrink-0">{o.invoiceNo}</span>
                    ) : (
                      <button onClick={() => postAction({ action: "CONVERT_ORDER_TO_INVOICE", orderId: o.id }, "Sipariş satış faturasına ve muhasebeye aktarıldı.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[11px] shrink-0 cursor-pointer">
                        Faturala
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[var(--text)]">Satın Alma (PO) ↔ 3-Yönlü Eşleşme</h3>
              <div className="space-y-2 max-h-[260px] overflow-y-auto">
                {hub.purchaseOrders.slice(0, 8).map((po: any) => (
                  <div key={po.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text)]">{po.poNumber} · 3-Yönlü: <span className="font-mono">{po.threeWayMatchStatus}</span></div>
                      <div className="text-[11px] text-[var(--text-muted)]">PO: ₺{po.agreedTotalAmount.toLocaleString("tr-TR")} · Teslim: {po.receivedQty}/{po.orderedQty} · Kalan Borç: ₺{po.remainingDebt.toLocaleString("tr-TR")}</div>
                    </div>
                    {po.invoiced ? (
                      <span className="text-[10px] font-mono px-2 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] shrink-0">{po.invoiceNo}</span>
                    ) : (
                      <button onClick={() => postAction({ action: "CONVERT_PO_TO_INVOICE", poId: po.id }, "PO alış faturasına 3-yönlü eşleştirme ile aktarıldı.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[11px] shrink-0 cursor-pointer">
                        Alış Faturası Kes
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4. SABİT KIYMETLER & AMORTİSMAN */}
      {tab === "SABIT_KIYMET" && (
        <div className="space-y-5">
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 grid grid-cols-1 md:grid-cols-6 gap-2.5 items-end">
            <input placeholder="Varlık / Demirbaş Adı *" value={faForm.name} onChange={(e) => setFaForm({ ...faForm, name: e.target.value })} className="md:col-span-2 px-3 py-2 text-xs rounded-xl border border-[var(--line)]" />
            <select value={faForm.assetCategory} onChange={(e) => setFaForm({ ...faForm, assetCategory: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="IT_ELECTRONICS">Bilgisayar & BT</option><option value="VEHICLE">Şirket Aracı</option>
              <option value="MACHINERY">Makine & Ekipman</option><option value="FIXTURE">Demirbaş</option>
            </select>
            <input type="number" placeholder="Edinme Maliyeti (₺)" value={faForm.acquisitionCost} onChange={(e) => setFaForm({ ...faForm, acquisitionCost: Number(e.target.value) })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)] font-mono" />
            <select value={faForm.depreciationMethod} onChange={(e) => setFaForm({ ...faForm, depreciationMethod: e.target.value })} className="px-3 py-2 text-xs rounded-xl border border-[var(--line)]">
              <option value="STRAIGHT_LINE">Normal Amortisman</option>
              <option value="DECLINING_BALANCE">Azalan Bakiyeler</option>
            </select>
            <button onClick={async () => { const r = await postAction({ action: "UPSERT_FIXED_ASSET", data: faForm }, "Sabit kıymet kartı ve amortisman planı oluşturuldu."); if (r) setFaForm((p) => ({ ...p, name: "" })) }} className="px-4 py-2 rounded-xl bg-[var(--brand)] text-white text-xs font-medium cursor-pointer">
              Varlık Ekle
            </button>
          </div>

          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] shadow-sm overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--page)] text-[var(--text-muted)] border-b border-[var(--line)] uppercase text-[10px]">
                <tr><th className="px-4 py-3">Kod & Varlık</th><th className="px-4 py-3">Yöntem / Ömür</th><th className="px-4 py-3 text-right">Maliyet</th><th className="px-4 py-3 text-right">Birikmiş Amort.</th><th className="px-4 py-3 text-right">Net Defter</th><th className="px-4 py-3">Durum</th><th className="px-4 py-3 text-right">İşlem</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--line-soft)]">
                {(data?.fixedAssets || []).map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3"><div className="font-semibold text-[var(--navy)]">{a.assetCode} · {a.name}</div><div className="text-[10px] text-[var(--text-muted)]">{a.assetCategory} · {a.location}</div></td>
                    <td className="px-4 py-3 text-[11px]">{a.depreciationMethod} · {a.usefulLifeYears} yıl</td>
                    <td className="px-4 py-3 text-right font-mono">₺{Number(a.acquisitionCost).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--warn)]">₺{Number(a.accumulatedDepreciation).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[var(--navy)]">₺{Number(a.netBookValue).toLocaleString("tr-TR")}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-[10px] ${a.status === "ACTIVE" ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--muted-bg)] text-[var(--text-muted)]"}`}>{a.status}</span></td>
                    <td className="px-4 py-3 text-right space-x-1.5">
                      {a.status === "ACTIVE" && (
                        <>
                          <button onClick={() => postAction({ action: "RUN_DEPRECIATION", assetId: a.id }, "Dönemsel amortisman ayrıldı ve 770/257 fişi kesildi.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand-soft)] text-[var(--brand)] text-[10px] font-medium cursor-pointer">Amortisman Ayır</button>
                          <button onClick={() => postAction({ action: "DISPOSE_ASSET", assetId: a.id, actionType: "SOLD", disposalProceeds: Math.round(a.netBookValue * 1.1) }, "Varlık satışı ve kâr/zarar muhasebe fişi işlendi.")} className="px-2.5 py-1 rounded-lg border border-[var(--line)] text-[10px] cursor-pointer">Sat / Elden Çıkar</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. MUTABAKATLAR & PERSONEL / İK */}
      {tab === "MUTABAKAT_IK" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Mutabakatlar */}
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><Scale className="size-4 text-[var(--brand)]" /> Mutabakat Merkezi (Banka / Cari / Grup İçi)</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={recForm.reconciliationType} onChange={(e) => setRecForm({ ...recForm, reconciliationType: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
                <option value="CUSTOMER">Müşteri Mutabakatı</option><option value="SUPPLIER">Tedarikçi Mutabakatı</option>
                <option value="BANK">Banka Mutabakatı</option><option value="CASH">Kasa Mutabakatı</option><option value="INTERCOMPANY">Şirketler Arası</option>
              </select>
              <input placeholder="Karşı Taraf Adı *" value={recForm.targetName} onChange={(e) => setRecForm({ ...recForm, targetName: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]" />
              <input type="number" placeholder="Bizim Bakiye (₺)" value={recForm.ourBalance || ""} onChange={(e) => setRecForm({ ...recForm, ourBalance: Number(e.target.value) || 0 })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] font-mono" />
              <input type="number" placeholder="Karşı Bakiye (₺)" value={recForm.counterpartyBalance || ""} onChange={(e) => setRecForm({ ...recForm, counterpartyBalance: Number(e.target.value) || 0 })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] font-mono" />
            </div>
            <button onClick={async () => { const r = await postAction({ action: "UPSERT_RECONCILIATION", data: recForm }, "Mutabakat kaydı oluşturuldu."); if (r) setRecForm({ reconciliationType: "CUSTOMER", targetName: "", ourBalance: 0, counterpartyBalance: 0 }) }} className="px-4 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs cursor-pointer">Mutabakat Başlat</button>
            <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
              {(data?.reconciliations || []).map((r: any) => (
                <div key={r.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--text)]">{r.reconciliationNo} · {r.targetName} ({r.reconciliationType})</div>
                    <div className="text-[11px] text-[var(--text-muted)]">Biz: ₺{r.ourBalance.toLocaleString("tr-TR")} · Karşı: ₺{r.counterpartyBalance.toLocaleString("tr-TR")} · Fark: <strong className={r.differenceAmount === 0 ? "text-[var(--ok)]" : "text-[var(--bad)]"}>₺{r.differenceAmount.toLocaleString("tr-TR")}</strong></div>
                  </div>
                  {r.status !== "CONFIRMED" ? (
                    <button onClick={() => postAction({ action: "UPSERT_RECONCILIATION", data: { id: r.id, status: "CONFIRMED" } }, "Mutabakat onaylandı.")} className="px-2.5 py-1 rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] text-[10px] font-medium cursor-pointer">Mutabık Onayla</button>
                  ) : (
                    <span className="text-[10px] text-[var(--ok)] inline-flex items-center gap-1"><CheckCircle2 className="size-3.5" /> Mutabık</span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Personel / İK Bordro & Harcırah */}
          <div className="bg-white/80 border border-[var(--line)] rounded-[20px] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-[var(--navy)] flex items-center gap-2"><UserCheck className="size-4 text-[var(--brand)]" /> Personel Bordro, Avans & Masraf Formları</h3>
            <div className="grid grid-cols-2 gap-2">
              <select value={persForm.userId} onChange={(e) => setPersForm({ ...persForm, userId: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
                {(data?.employees || []).map((u: any) => <option key={u.id} value={u.id}>{u.fullName} ({u.department})</option>)}
              </select>
              <select value={persForm.expenseKind} onChange={(e) => setPersForm({ ...persForm, expenseKind: e.target.value })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)]">
                <option value="PAYROLL">Maaş / Bordro</option><option value="ADVANCE">Personel Avansı</option>
                <option value="EXPENSE_CLAIM">Masraf Formu</option><option value="PER_DIEM">Harcırah</option><option value="BONUS_COMMISSION">Prim / Komisyon</option>
              </select>
              <input type="number" placeholder="Brüt Tutar (₺)" value={persForm.grossAmount || ""} onChange={(e) => setPersForm({ ...persForm, grossAmount: Number(e.target.value) || 0 })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] font-mono" />
              <input type="number" placeholder="Kesinti / SGK (₺)" value={persForm.deductionsAmount || ""} onChange={(e) => setPersForm({ ...persForm, deductionsAmount: Number(e.target.value) || 0 })} className="px-3 py-1.5 text-xs rounded-xl border border-[var(--line)] font-mono" />
            </div>
            <button onClick={async () => { const r = await postAction({ action: "CREATE_PERSONNEL_EXPENSE", data: persForm }, "Personel gideri onaya gönderildi."); if (r) setPersForm((p) => ({ ...p, grossAmount: 0, deductionsAmount: 0 })) }} className="px-4 py-1.5 rounded-xl bg-[var(--brand)] text-white text-xs cursor-pointer">Personel Gideri Kaydet</button>
            <div className="space-y-2 pt-2 border-t border-[var(--line-soft)]">
              {(data?.personnelExpenses || []).map((pe: any) => (
                <div key={pe.id} className="p-3 rounded-xl bg-[var(--page)] border border-[var(--line)] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[var(--text)]">{pe.docNo} · {pe.employeeName} ({pe.expenseKind})</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{pe.department} · Brüt: ₺{pe.grossAmount.toLocaleString("tr-TR")} · Net: ₺{pe.netAmount.toLocaleString("tr-TR")} · <strong>{pe.status}</strong></div>
                  </div>
                  {pe.status !== "PAID" && (
                    <button onClick={() => postAction({ action: "APPROVE_PERSONNEL_EXPENSE", id: pe.id, cashBankAccountId: "fin-cb-garanti-tl" }, "Personel ödemesi onaylandı ve muhasebeleşti.")} className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-[10px] cursor-pointer">Onayla & Öde</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
