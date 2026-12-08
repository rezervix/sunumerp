"use client"

import React, { useState } from "react"
import { toast } from "sonner"
import {
  Plus,
  Search,
  Sparkles,
  Scale,
  Trash2,
  Power,
  Eye,
  Variable,
} from "lucide-react"
import { FormulaEditorBox } from "./FormulaEditorBox"
import { formatMoney, type CalcBootstrapData } from "./types"

interface RulesAndVariablesTabProps {
  data: CalcBootstrapData
  onRefresh: () => Promise<void>
}

export function RulesAndVariablesTab({ data, onRefresh }: RulesAndVariablesTabProps) {
  const canEdit = data.capabilities.canManageSettings

  // ── Formül Deneme Alanı
  const [playgroundExpr, setPlaygroundExpr] = useState(
    "EĞER(miktar >= 20; YUVARLA(miktar * birim_fiyat * (1 + fire_orani / 100) * 0.92; 2); YUVARLA(miktar * birim_fiyat * (1 + fire_orani / 100); 2))"
  )

  // ── Yeni Değişken Formu
  const [varKey, setVarKey] = useState("")
  const [varLabel, setVarLabel] = useState("")
  const [varScope, setVarScope] = useState<"global" | "template" | "calculation">("global")
  const [varType, setVarType] = useState<"number" | "percent" | "currency" | "formula">("number")
  const [varValue, setVarValue] = useState("0")
  const [varFormula, setVarFormula] = useState("")
  const [varUnit, setVarUnit] = useState("")
  const [whereUsedModal, setWhereUsedModal] = useState<{
    key: string
    usages: Array<{ entityType: string; name: string; field: string; expression?: string }>
  } | null>(null)

  // ── Yeni Fiyat Kuralı Adımlı Formu
  const [ruleCode, setRuleCode] = useState("")
  const [ruleName, setRuleName] = useState("")
  const [rulePriority, setRulePriority] = useState("50")
  const [ruleConflict, setRuleConflict] = useState<"stack" | "highest_priority" | "exclusive" | "best_for_customer">("stack")
  const [ruleSegments, setRuleSegments] = useState("")
  const [ruleCampaign, setRuleCampaign] = useState("")
  const [ruleFirstOrder, setRuleFirstOrder] = useState(false)
  const [ruleMinQty, setRuleMinQty] = useState("")
  const [ruleMinSubtotal, setRuleMinSubtotal] = useState("")
  const [ruleEffectType, setRuleEffectType] = useState<
    "discount_percent" | "discount_amount" | "surcharge_percent" | "surcharge_amount" | "free_shipping"
  >("discount_percent")
  const [ruleEffectValue, setRuleEffectValue] = useState("10")
  const [ruleUsageView, setRuleUsageView] = useState<{
    ruleName: string
    usages: Array<{
      calculationId: string
      code: string | null
      title: string | null
      createdAt: string
      currency: string
      grandTotal: number
      impactAmount: number
    }>
  } | null>(null)

  const editorVars = [
    { key: "miktar", label: "Satır Miktarı", sampleValue: 25 },
    { key: "birim_fiyat", label: "Birim Fiyat", sampleValue: 450 },
    { key: "birim_maliyet", label: "Birim Maliyet", sampleValue: 260 },
    { key: "direkt_maliyet", label: "Direkt Maliyet", sampleValue: 6500 },
    { key: "net_satis", label: "Net Satış", sampleValue: 11250 },
    ...data.variables.map((v) => ({
      key: v.key,
      label: v.label,
      sampleValue: v.numericValue || 10,
    })),
  ]

  const handleCreateVariable = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!varKey.trim() || !varLabel.trim()) {
      toast.error("Değişken anahtarı ve etiketi zorunludur.")
      return
    }
    try {
      const res = await fetch("/api/calculator/v2/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource: "variable",
          data: {
            scope: varScope,
            key: varKey.trim(),
            label: varLabel.trim(),
            valueType: varType,
            numericValue: Number(varValue) || 0,
            formulaExpression: varType === "formula" ? varFormula.trim() : null,
            unit: varUnit.trim() || null,
            isActive: true,
          },
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Değişken kaydedilemedi")
      toast.success("Değişken eklendi.")
      setVarKey("")
      setVarLabel("")
      setVarValue("0")
      setVarFormula("")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Hata oluştu")
    }
  }

  const handleCheckWhereUsed = async (key: string) => {
    try {
      const res = await fetch(
        `/api/calculator/v2/settings?query=where_used&key=${encodeURIComponent(key)}`
      )
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Sorgulanamadı")
      setWhereUsedModal({ key, usages: json.usages || [] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kullanım listesi alınamadı")
    }
  }

  const handleDeleteResource = async (resource: "variable" | "rule", id: string) => {
    if (!confirm("Bu kaydı silmek istediğinize emin misiniz?")) return
    try {
      const res = await fetch(
        `/api/calculator/v2/settings?resource=${resource}&id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      )
      if (!res.ok) {
        const j = await res.json().catch(() => ({}))
        throw new Error(j.error || "Silinemedi")
      }
      toast.success("Kayıt silindi.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Silme hatası")
    }
  }

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ruleName.trim()) {
      toast.error("Kural adı zorunludur.")
      return
    }
    const conditions: Record<string, any> = {}
    const segs = ruleSegments
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (segs.length > 0) conditions.customerSegments = segs
    if (ruleCampaign.trim()) conditions.campaignCode = ruleCampaign.trim().toUpperCase()
    if (ruleFirstOrder) conditions.firstOrderOnly = true
    if (ruleMinQty) conditions.minQuantity = Number(ruleMinQty)
    if (ruleMinSubtotal) conditions.minSubtotal = Number(ruleMinSubtotal)

    try {
      const res = await fetch("/api/calculator/v2/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource: "rule",
          data: {
            code: ruleCode.trim() || undefined,
            name: ruleName.trim(),
            priority: Number(rulePriority) || 100,
            conflictResolution: ruleConflict,
            conditions,
            effectType: ruleEffectType,
            effectValue: ruleEffectType === "free_shipping" ? 0 : Number(ruleEffectValue) || 0,
            isActive: true,
          },
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Kural kaydedilemedi")
      toast.success("Fiyat kuralı eklendi.")
      setRuleCode("")
      setRuleName("")
      setRuleCampaign("")
      setRuleSegments("")
      setRuleMinQty("")
      setRuleMinSubtotal("")
      setRuleFirstOrder(false)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kayıt hatası")
    }
  }

  const handleToggleRule = async (rule: CalcBootstrapData["rules"][number]) => {
    try {
      const res = await fetch("/api/calculator/v2/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          resource: "rule",
          id: rule.id,
          data: { isActive: rule.isActive === false },
        }),
      })
      if (!res.ok) throw new Error()
      toast.success(rule.isActive === false ? "Kural etkinleştirildi." : "Kural pasife alındı.")
      await onRefresh()
    } catch {
      toast.error("Kural durumu değiştirilemedi.")
    }
  }

  const handleRuleUsages = async (rule: CalcBootstrapData["rules"][number]) => {
    try {
      const res = await fetch(
        `/api/calculator/v2/settings?query=rule_usage&ruleId=${encodeURIComponent(rule.id)}`
      )
      const json = await res.json()
      if (!res.ok) throw new Error()
      setRuleUsageView({ ruleName: `${rule.code} — ${rule.name}`, usages: json.usages || [] })
    } catch {
      toast.error("Kural kullanım geçmişi alınamadı.")
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. Güvenli Formül Editörü Atölyesi */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Sparkles className="size-4 text-[var(--brand)]" />
            Güvenli Formül Editörü ve Canlı Önizleme
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Beyaz listeli matematik ve mantık fonksiyonlarıyla (eval olmadan) formülleri test edin ve sunucuda doğrulayın.
          </p>
        </div>
        <FormulaEditorBox
          value={playgroundExpr}
          onChange={setPlaygroundExpr}
          availableVariables={editorVars}
          label="Deneme Formülü"
        />
      </div>

      {/* 2. Değişken Yönetimi & Nerede Kullanılıyor */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Variable className="size-4 text-[var(--brand)]" />
              Hesaplama Değişkenleri ({data.variables.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Fire oranı, seyahat/gündelik, bölge katsayısı, işçilik katsayısı gibi kapsamlı ve geçerlilik tarihli sabitler.
            </p>
          </div>
        </div>

        {canEdit && (
          <form onSubmit={handleCreateVariable} className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-6 gap-2.5">
              <input
                placeholder="Anahtar (ör: fire_orani)"
                value={varKey}
                onChange={(e) => setVarKey(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                placeholder="Etiket (ör: Fire Oranı)"
                value={varLabel}
                onChange={(e) => setVarLabel(e.target.value)}
                className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <select
                value={varScope}
                onChange={(e) => setVarScope(e.target.value as any)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              >
                <option value="global">Kapsam: Genel</option>
                <option value="template">Kapsam: Şablon</option>
                <option value="calculation">Kapsam: Hesap</option>
              </select>
              <select
                value={varType}
                onChange={(e) => setVarType(e.target.value as any)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              >
                <option value="number">Sayı</option>
                <option value="percent">Yüzde (%)</option>
                <option value="currency">Tutar</option>
                <option value="formula">Formül</option>
              </select>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  placeholder="Değer"
                  value={varValue}
                  onChange={(e) => setVarValue(e.target.value)}
                  disabled={varType === "formula"}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                />
                <input
                  placeholder="Birim"
                  value={varUnit}
                  onChange={(e) => setVarUnit(e.target.value)}
                  className="w-20 px-2 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                />
              </div>
            </div>
            {varType === "formula" && (
              <FormulaEditorBox
                value={varFormula}
                onChange={setVarFormula}
                availableVariables={editorVars}
                label="Değişken Formülü"
                compact
              />
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center gap-1 cursor-pointer"
              >
                <Plus className="size-3.5" />
                Değişken Ekle
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] uppercase border-b border-[var(--line)] bg-[var(--page)]">
              <tr>
                <th className="px-3 py-2.5 font-medium">Anahtar</th>
                <th className="px-3 py-2.5 font-medium">Etiket</th>
                <th className="px-3 py-2.5 font-medium">Kapsam</th>
                <th className="px-3 py-2.5 font-medium">Değer / Formül</th>
                <th className="px-3 py-2.5 font-medium">Geçerlilik</th>
                <th className="px-3 py-2.5 font-medium text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {data.variables.map((v) => (
                <tr key={v.id} className="hover:bg-[var(--muted-bg)]/40">
                  <td className="px-3 py-2.5 font-mono font-medium text-[var(--brand)]">{v.key}</td>
                  <td className="px-3 py-2.5 text-[var(--text)]">{v.label}</td>
                  <td className="px-3 py-2.5">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)]">
                      {v.scope === "global" ? "Genel" : v.scope === "template" ? "Şablon" : "Hesap"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--text-2)]">
                    {v.valueType === "formula"
                      ? v.formulaExpression
                      : `${v.numericValue} ${v.unit || ""}`}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">
                    {new Date(v.effectiveFrom).toLocaleDateString("tr-TR")}
                  </td>
                  <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleCheckWhereUsed(v.key)}
                      className="px-2.5 py-1 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--brand)] hover:border-[var(--brand-line)] cursor-pointer inline-flex items-center gap-1"
                    >
                      <Search className="size-3" />
                      Nerede Kullanılıyor?
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => handleDeleteResource("variable", v.id)}
                        className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {whereUsedModal && (
          <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--brand)]">
                ‘{whereUsedModal.key}’ Kullanım Yerleri ({whereUsedModal.usages.length})
              </p>
              <button
                type="button"
                onClick={() => setWhereUsedModal(null)}
                className="text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Kapat
              </button>
            </div>
            {whereUsedModal.usages.length === 0 ? (
              <p className="text-xs text-[var(--text-2)]">Bu değişken henüz aktif bir formül veya şablonda referans verilmiyor.</p>
            ) : (
              <ul className="space-y-1 text-xs">
                {whereUsedModal.usages.map((u, i) => (
                  <li key={i} className="bg-[var(--bg)] rounded-lg px-3 py-1.5 border border-[var(--line)] flex justify-between gap-2">
                    <span className="font-medium text-[var(--text)]">
                      [{u.entityType}] {u.name}
                    </span>
                    <span className="font-mono text-[var(--text-muted)] truncate">
                      {u.expression || u.field}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* 3. Fiyat Kuralları Yönetimi */}
      <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
        <div className="border-b border-[var(--line)] pb-3">
          <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
            <Scale className="size-4 text-[var(--brand)]" />
            Fiyat Kuralları ve Çakışma Çözümü ({data.rules.length})
          </h3>
          <p className="text-xs text-[var(--text-muted)]">
            Müşteri segmenti, kampanya kodu, ilk sipariş ve miktar/tutar eşiklerine göre otomatik indirim, ek ücret veya ücretsiz kargo kuralları.
          </p>
        </div>

        {canEdit && (
          <form onSubmit={handleCreateRule} className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-4 space-y-3">
            <p className="text-xs font-semibold text-[var(--text-2)]">Yeni Kural (1. Koşullar → 2. Etki ve Öncelik)</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
              <input
                placeholder="Kural Kodu (ör: KRL-VIP10)"
                value={ruleCode}
                onChange={(e) => setRuleCode(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                placeholder="Kural Adı *"
                value={ruleName}
                onChange={(e) => setRuleName(e.target.value)}
                className="md:col-span-2 px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                type="number"
                placeholder="Öncelik (küçük=yüksek)"
                value={rulePriority}
                onChange={(e) => setRulePriority(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
              <input
                placeholder="Segmentler (ör: A,B)"
                value={ruleSegments}
                onChange={(e) => setRuleSegments(e.target.value)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                placeholder="Kampanya Kodu"
                value={ruleCampaign}
                onChange={(e) => setRuleCampaign(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                type="number"
                placeholder="Min Miktar"
                value={ruleMinQty}
                onChange={(e) => setRuleMinQty(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <input
                type="number"
                placeholder="Min Ara Toplam"
                value={ruleMinSubtotal}
                onChange={(e) => setRuleMinSubtotal(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <label className="flex items-center gap-2 text-xs text-[var(--text-2)] px-2">
                <input
                  type="checkbox"
                  checked={ruleFirstOrder}
                  onChange={(e) => setRuleFirstOrder(e.target.checked)}
                />
                Yalnızca ilk sipariş
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 items-center">
              <select
                value={ruleEffectType}
                onChange={(e) => setRuleEffectType(e.target.value as any)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              >
                <option value="discount_percent">Yüzde İndirim (%)</option>
                <option value="discount_amount">Sabit Tutar İndirimi</option>
                <option value="surcharge_percent">Yüzde Ek Ücret (%)</option>
                <option value="surcharge_amount">Sabit Ek Ücret</option>
                <option value="free_shipping">Ücretsiz Kargo</option>
              </select>
              <input
                type="number"
                step="any"
                disabled={ruleEffectType === "free_shipping"}
                value={ruleEffectValue}
                onChange={(e) => setRuleEffectValue(e.target.value)}
                placeholder="Etki Değeri"
                className="px-3 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              />
              <select
                value={ruleConflict}
                onChange={(e) => setRuleConflict(e.target.value as any)}
                className="px-3 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
              >
                <option value="stack">Çakışma: Birleştir (Stack)</option>
                <option value="best_for_customer">Çakışma: Müşteri Lehine En İyi</option>
                <option value="highest_priority">Çakışma: En Yüksek Öncelik</option>
                <option value="exclusive">Çakışma: Münhasır (Tek Başına)</option>
              </select>
              <button
                type="submit"
                className="py-1.5 px-4 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="size-3.5" />
                Kuralı Kaydet
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--text-muted)] uppercase border-b border-[var(--line)] bg-[var(--page)]">
              <tr>
                <th className="px-3 py-2.5 font-medium">Öncelik</th>
                <th className="px-3 py-2.5 font-medium">Kod & Kural</th>
                <th className="px-3 py-2.5 font-medium">Koşul Özeti</th>
                <th className="px-3 py-2.5 font-medium">Etki & Çakışma</th>
                <th className="px-3 py-2.5 font-medium">Durum</th>
                <th className="px-3 py-2.5 font-medium text-right">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {data.rules.map((r) => {
                const condParts: string[] = []
                if (r.conditions?.customerSegments?.length) condParts.push(`Segment: ${r.conditions.customerSegments.join(",")}`)
                if (r.conditions?.campaignCode) condParts.push(`Kod: ${r.conditions.campaignCode}`)
                if (r.conditions?.firstOrderOnly) condParts.push("İlk Sipariş")
                if (r.conditions?.minQuantity) condParts.push(`Min Adet: ${r.conditions.minQuantity}`)
                if (r.conditions?.minSubtotal) condParts.push(`Min Tutar: ${r.conditions.minSubtotal}`)

                return (
                  <tr key={r.id} className="hover:bg-[var(--muted-bg)]/40">
                    <td className="px-3 py-2.5 font-mono text-[var(--text-muted)]">#{r.priority}</td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[var(--text)]">{r.name}</p>
                      <p className="font-mono text-[var(--text-muted)]">{r.code}</p>
                    </td>
                    <td className="px-3 py-2.5 text-[var(--text-2)]">
                      {condParts.length > 0 ? condParts.join(" • ") : "Tüm hesaplar"}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-[var(--text-2)]">
                      {r.effectType === "free_shipping"
                        ? "Ücretsiz Kargo"
                        : `${r.effectType}: ${r.effectValue}`}
                      <span className="block text-[var(--text-muted)]">{r.conflictResolution}</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs ${
                          r.isActive !== false
                            ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                            : "bg-[var(--muted-bg)] text-[var(--text-muted)]"
                        }`}
                      >
                        {r.isActive !== false ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleRuleUsages(r)}
                        className="px-2.5 py-1 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--brand)] cursor-pointer inline-flex items-center gap-1"
                      >
                        <Eye className="size-3" />
                        Uygulanan Hesaplar
                      </button>
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            title="Aç / Kapat"
                            onClick={() => handleToggleRule(r)}
                            className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:text-[var(--brand)] cursor-pointer"
                          >
                            <Power className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Sil"
                            onClick={() => handleDeleteResource("rule", r.id)}
                            className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {ruleUsageView && (
          <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[var(--brand)]">
                {ruleUsageView.ruleName} — Uygulandığı Hesaplamalar ({ruleUsageView.usages.length})
              </p>
              <button
                type="button"
                onClick={() => setRuleUsageView(null)}
                className="text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Kapat
              </button>
            </div>
            {ruleUsageView.usages.length === 0 ? (
              <p className="text-xs text-[var(--text-2)]">Bu kural henüz kayıtlı bir hesaplamada uygulanmamış.</p>
            ) : (
              <div className="space-y-1.5">
                {ruleUsageView.usages.map((u) => (
                  <div
                    key={u.calculationId}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[var(--bg)] rounded-lg px-3 py-2 border border-[var(--line)] text-xs"
                  >
                    <div>
                      <span className="font-mono text-[var(--brand)] mr-2">{u.code || u.calculationId.slice(0, 8)}</span>
                      <span className="font-medium text-[var(--text)]">{u.title}</span>
                    </div>
                    <div className="font-mono flex items-center gap-3">
                      <span className="text-[var(--text-muted)]">
                        {new Date(u.createdAt).toLocaleDateString("tr-TR")}
                      </span>
                      <span className="text-[var(--ok)]">
                        Etki: {formatMoney(u.impactAmount, u.currency)}
                      </span>
                      <span className="font-semibold text-[var(--text)]">
                        Toplam: {formatMoney(u.grandTotal, u.currency)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
