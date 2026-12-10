"use client"

import React, { useMemo, useState } from "react"
import {
  evaluateFormula,
  FORMULA_FUNCTION_DOCS,
  validateFormula,
} from "@/lib/calculator/engine"
import { CheckCircle2, AlertTriangle, Sparkles, Play } from "lucide-react"

interface FormulaEditorBoxProps {
  value: string
  onChange: (next: string) => void
  availableVariables: Array<{ key: string; label: string; sampleValue?: number }>
  placeholder?: string
  label?: string
  compact?: boolean
}

export function FormulaEditorBox({
  value,
  onChange,
  availableVariables,
  placeholder = "Ör: EĞER(miktar >= 10; YUVARLA(miktar * birim_fiyat * (1 + fire_orani / 100); 2); miktar * birim_fiyat)",
  label = "Formül İfadesi",
  compact = false,
}: FormulaEditorBoxProps) {
  const [sampleOverrides, setSampleOverrides] = useState<Record<string, string>>({})
  const [serverCheck, setServerCheck] = useState<{
    loading: boolean
    valid?: boolean
    message?: string
    previewValue?: number | null
  }>({ loading: false })

  const validation = useMemo(() => {
    if (!value.trim()) {
      return { valid: true, referencedVariables: [] as string[], error: null, preview: null as number | null, evalError: null as string | null }
    }
    const v = validateFormula(value)
    if (!v.valid) {
      return { ...v, preview: null, evalError: null }
    }
    const sampleMap: Record<string, number> = {}
    for (const item of availableVariables) {
      sampleMap[item.key] = item.sampleValue ?? 10
    }
    for (const refKey of v.referencedVariables) {
      if (sampleMap[refKey] === undefined) sampleMap[refKey] = 10
      const ov = sampleOverrides[refKey]
      if (ov !== undefined && ov !== "") {
        const parsed = Number(ov)
        if (Number.isFinite(parsed)) sampleMap[refKey] = parsed
      }
    }
    try {
      const evalRes = evaluateFormula(value, sampleMap)
      return { ...v, preview: Number(evalRes.value.toFixed(4)), evalError: null }
    } catch (err) {
      return {
        ...v,
        preview: null,
        evalError: err instanceof Error ? err.message : "Formül hesaplanamadı.",
      }
    }
  }, [value, availableVariables, sampleOverrides])

  const insertToken = (token: string) => {
    const trimmed = value.trim()
    const sep = trimmed && !/[(\s+\-*/^%;,=<>!]$/.test(trimmed) ? " " : ""
    onChange(`${value}${sep}${token}`)
  }

  const handleServerVerify = async () => {
    if (!value.trim()) return
    setServerCheck({ loading: true })
    try {
      const sampleVariables: Record<string, number> = {}
      for (const item of availableVariables) {
        sampleVariables[item.key] = item.sampleValue ?? 10
      }
      for (const [k, raw] of Object.entries(sampleOverrides)) {
        const n = Number(raw)
        if (Number.isFinite(n)) sampleVariables[k] = n
      }
      const res = await fetch("/api/calculator/v2/formula-validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expression: value, sampleVariables }),
      })
      const json = await res.json()
      setServerCheck({
        loading: false,
        valid: Boolean(json.valid),
        message: json.valid
          ? `Sunucu doğruladı (Önizleme: ${json.previewValue})`
          : json.error?.message || "Sunucu doğrulama hatası",
        previewValue: json.previewValue,
      })
    } catch {
      setServerCheck({ loading: false, valid: false, message: "Sunucu doğrulama isteği başarısız." })
    }
  }

  return (
    <div className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-medium text-[var(--text)] flex items-center gap-1.5">
          <Sparkles className="size-3.5 text-[var(--brand)]" />
          {label}
        </label>
        <div className="flex items-center gap-2">
          {value.trim() && (
            <button
              type="button"
              onClick={handleServerVerify}
              disabled={serverCheck.loading}
              className="px-2.5 py-1 rounded-full text-xs border border-[var(--line)] bg-[var(--muted-bg)] text-[var(--text-2)] hover:text-[var(--text)] flex items-center gap-1 cursor-pointer"
            >
              <Play className="size-3" />
              {serverCheck.loading ? "Doğrulanıyor..." : "Sunucuda Doğrula"}
            </button>
          )}
          {value.trim() && (
            <button
              type="button"
              onClick={() => onChange("")}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
            >
              Temizle
            </button>
          )}
        </div>
      </div>

      <textarea
        rows={compact ? 2 : 3}
        value={value}
        onChange={(e) => {
          onChange(e.target.value)
          setServerCheck({ loading: false })
        }}
        placeholder={placeholder}
        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-[var(--muted-bg)] border border-[var(--line)] text-[var(--text)] focus:outline-none focus:border-[var(--brand)]"
      />

      {/* Hata veya Canlı Önizleme Durumu */}
      {value.trim() && (
        <div className="space-y-2">
          {!validation.valid || validation.evalError ? (
            <div className="flex items-start gap-2 rounded-xl border border-[var(--bad)]/25 bg-[var(--bad-soft)] px-3 py-2 text-xs text-[var(--bad)]">
              <AlertTriangle className="size-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium">
                  {validation.error?.message || validation.evalError}
                </p>
                {validation.error && (
                  <p className="text-xs opacity-80 font-mono mt-0.5">
                    Konum: {validation.error.position + 1}
                    {validation.error.token ? ` • Simge: ${validation.error.token}` : ""}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--ok)]/25 bg-[var(--ok-soft)] px-3 py-2 text-xs text-[var(--ok)]">
              <span className="flex items-center gap-1.5 font-medium">
                <CheckCircle2 className="size-4" />
                Sözdizimi geçerli • Canlı Önizleme Sonucu:
              </span>
              <span className="font-mono font-semibold text-sm">
                {validation.preview !== null
                  ? validation.preview.toLocaleString("tr-TR", { maximumFractionDigits: 4 })
                  : "-"}
              </span>
            </div>
          )}

          {serverCheck.message && (
            <div
              className={`rounded-lg px-3 py-1.5 text-xs border ${
                serverCheck.valid
                  ? "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]"
                  : "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/25"
              }`}
            >
              {serverCheck.message}
            </div>
          )}

          {/* Referans Değişkenler İçin Canlı Örnek Değer Girdileri */}
          {validation.referencedVariables.length > 0 && (
            <div className="rounded-xl bg-[var(--muted-bg)] p-2.5 space-y-1.5">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                Önizleme Örnek Değerleri
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                {validation.referencedVariables.map((vKey) => {
                  const found = availableVariables.find((x) => x.key === vKey)
                  const currentVal =
                    sampleOverrides[vKey] ?? String(found?.sampleValue ?? 10)
                  return (
                    <div key={vKey} className="space-y-0.5">
                      <label className="text-xs font-mono text-[var(--text-2)] block truncate" title={found?.label || vKey}>
                        {vKey}
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={currentVal}
                        onChange={(e) =>
                          setSampleOverrides((prev) => ({ ...prev, [vKey]: e.target.value }))
                        }
                        className="w-full px-2 py-1 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                      />
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Otomatik Tamamlama Çipleri: Fonksiyonlar & Değişkenler */}
      <div className="space-y-2 pt-1">
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-xs font-medium text-[var(--text-muted)] mr-1">Fonksiyonlar:</span>
          {FORMULA_FUNCTION_DOCS.map((fn) => (
            <button
              key={fn.name}
              type="button"
              title={`${fn.signature} — ${fn.description}`}
              onClick={() => insertToken(`${fn.name}(`)}
              className="px-2 py-0.5 rounded-full text-xs font-mono bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] hover:bg-[var(--brand-soft-2)] transition-colors cursor-pointer"
            >
              {fn.name}()
            </button>
          ))}
        </div>

        {availableVariables.length > 0 && (
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs font-medium text-[var(--text-muted)] mr-1">Değişkenler:</span>
            {availableVariables.slice(0, compact ? 10 : 24).map((v) => (
              <button
                key={v.key}
                type="button"
                title={v.label}
                onClick={() => insertToken(v.key)}
                className="px-2 py-0.5 rounded-full text-xs font-mono bg-[var(--muted-bg)] text-[var(--text-2)] border border-[var(--line)] hover:border-[var(--brand-line)] hover:text-[var(--brand)] transition-colors cursor-pointer"
              >
                {v.key}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
