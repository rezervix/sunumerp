"use client"

import React, { useMemo, useState } from "react"
import { toast } from "sonner"
import {
  evaluateQuestionnaireToLines,
  isQuestionVisible,
  PRICING_MODEL_LABELS,
  type CalcLineInput,
  type PricingModelType,
  type QuestionnaireQuestionDef,
} from "@/lib/calculator/engine"
import {
  Layers,
  Copy,
  Globe,
  Lock,
  Trash2,
  ClipboardList,
  Plus,
  Play,
  Save,
  Settings2,
  CheckCircle2,
} from "lucide-react"
import type { CalcBootstrapData } from "./types"

interface TemplatesAndQuestionnaireTabProps {
  data: CalcBootstrapData
  onApplyTemplate: (template: CalcBootstrapData["templates"][number]) => void
  onApplyQuestionnaireLines: (payload: {
    template: CalcBootstrapData["templates"][number]
    lines: CalcLineInput[]
    variables: Record<string, number>
    answers: Record<string, unknown>
  }) => void
  onRefresh: () => Promise<void>
}

export function TemplatesAndQuestionnaireTab({
  data,
  onApplyTemplate,
  onApplyQuestionnaireLines,
  onRefresh,
}: TemplatesAndQuestionnaireTabProps) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all")
  const [search, setSearch] = useState("")
  const [activeWizardTemplateId, setActiveWizardTemplateId] = useState<string | null>(null)
  const [answers, setAnswers] = useState<Record<string, unknown>>({})

  // Yönetici Soru Formu Tasarım Modu
  const [designerOpen, setDesignerOpen] = useState(false)
  const [designerTemplateId, setDesignerTemplateId] = useState<string>(data.templates[0]?.id || "")
  const [designerFormId, setDesignerFormId] = useState<string | undefined>(undefined)
  const [designerFormName, setDesignerFormName] = useState("")
  const [designerQuestions, setDesignerQuestions] = useState<Array<{
    code: string
    label: string
    helpText: string
    questionType: "number" | "select" | "multi_select" | "boolean" | "dimension"
    variableKey: string
    unit: string
    defaultValue: string
    isRequired: boolean
    optionsText: string
    dependsOnKey: string
    dependsOp: string
    dependsVal: string
    lineName: string
    lineUnitPrice: string
    lineUnitCost: string
    quantityFormula: string
  }>>([])
  const [savingDesigner, setSavingDesigner] = useState(false)

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("tr-TR")
    return data.templates.filter((t) => {
      if (selectedCategoryId !== "all" && t.categoryId !== selectedCategoryId) return false
      if (q) {
        const hay = `${t.name} ${t.sector} ${t.description || ""} ${t.code}`.toLocaleLowerCase("tr-TR")
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data.templates, selectedCategoryId, search])

  const wizardTemplate = useMemo(
    () => data.templates.find((t) => t.id === activeWizardTemplateId) || null,
    [data.templates, activeWizardTemplateId]
  )
  const wizardForm = wizardTemplate?.questionnaireForms?.[0] || null

  const defaultTaxRate = useMemo(() => {
    const def = data.taxRates.find((t) => t.isDefault && t.isActive) || data.taxRates[0]
    return def ? def.rate : 0
  }, [data.taxRates])

  const wizardPreview = useMemo(() => {
    if (!wizardForm) return null
    const baseVars: Record<string, number> = {}
    for (const v of data.variables) {
      baseVars[v.key] = v.numericValue
    }
    return evaluateQuestionnaireToLines(
      wizardForm.questions as QuestionnaireQuestionDef[],
      answers,
      baseVars,
      defaultTaxRate
    )
  }, [wizardForm, answers, data.variables, defaultTaxRate])

  const openWizard = (template: CalcBootstrapData["templates"][number]) => {
    setActiveWizardTemplateId(template.id)
    const form = template.questionnaireForms?.[0]
    const initAnswers: Record<string, unknown> = {}
    for (const q of form?.questions || []) {
      if (q.questionType === "boolean") {
        initAnswers[q.variableKey] = q.defaultValue === "true"
      } else if (q.questionType === "dimension") {
        initAnswers[q.variableKey] = { width: 10, length: 12, height: 0 }
      } else if (q.questionType === "multi_select") {
        initAnswers[q.variableKey] = q.defaultValue ? q.defaultValue.split(",") : []
      } else {
        initAnswers[q.variableKey] = q.defaultValue ?? ""
      }
    }
    setAnswers(initAnswers)
  }

  const handleDuplicate = async (templateId: string) => {
    try {
      const res = await fetch("/api/calculator/v2/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate", sourceTemplateId: templateId }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Kopyalama başarısız")
      toast.success("Şablon kopyalandı.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kopyalama hatası")
    }
  }

  const handleTogglePublish = async (t: CalcBootstrapData["templates"][number]) => {
    try {
      const res = await fetch("/api/calculator/v2/templates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: t.id, isPublic: !t.isPublic }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Güncelleme başarısız")
      toast.success(t.isPublic ? "Şablon kişisel moda alındı." : "Şablon ortak kütüphanede yayınlandı.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Yayınlama hatası")
    }
  }

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Bu şablonu silmek istediğinize emin misiniz?")) return
    try {
      const res = await fetch(`/api/calculator/v2/templates?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const json = await res.json().catch(() => ({}))
        throw new Error(json.error || "Silme başarısız")
      }
      toast.success("Şablon silindi.")
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Silme hatası")
    }
  }

  const openDesignerForTemplate = (templateId: string) => {
    const t = data.templates.find((x) => x.id === templateId)
    const form = t?.questionnaireForms?.[0]
    setDesignerTemplateId(templateId)
    setDesignerFormId(form?.id)
    setDesignerFormName(form?.name || `${t?.name || "Şablon"} Soru Formu`)
    setDesignerQuestions(
      (form?.questions || []).map((q) => ({
        code: q.code,
        label: q.label,
        helpText: q.helpText || "",
        questionType: q.questionType,
        variableKey: q.variableKey,
        unit: q.unit || "",
        defaultValue: q.defaultValue || "",
        isRequired: Boolean(q.isRequired),
        optionsText: (q.options || [])
          .map((o) => `${o.value}:${o.label}:${o.numericValue ?? 1}`)
          .join("\n"),
        dependsOnKey: q.conditionalLogic?.dependsOnKey || "",
        dependsOp: q.conditionalLogic?.operator || "equals",
        dependsVal: q.conditionalLogic?.value !== undefined ? String(q.conditionalLogic.value) : "",
        lineName: q.lineMapping?.lineName || "",
        lineUnitPrice: q.lineMapping?.unitPrice !== undefined ? String(q.lineMapping.unitPrice) : "",
        lineUnitCost: q.lineMapping?.unitCost !== undefined ? String(q.lineMapping.unitCost) : "",
        quantityFormula: q.lineMapping?.quantityFormula || "",
      }))
    )
    setDesignerOpen(true)
  }

  const handleSaveDesigner = async () => {
    if (!designerTemplateId || !designerFormName.trim()) {
      toast.error("Şablon ve form adı zorunludur.")
      return
    }
    setSavingDesigner(true)
    try {
      const payloadQuestions = designerQuestions.map((q, idx) => {
        const options = q.optionsText
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((line) => {
            const [value, label, num] = line.split(":")
            return { value: value.trim(), label: (label || value).trim(), numericValue: Number(num ?? 1) }
          })
        return {
          code: q.code || `S${idx + 1}`,
          label: q.label.trim(),
          helpText: q.helpText.trim() || null,
          questionType: q.questionType,
          variableKey: q.variableKey.trim(),
          unit: q.unit.trim() || null,
          defaultValue: q.defaultValue.trim() || null,
          isRequired: q.isRequired,
          sortOrder: idx + 1,
          options: options.length > 0 ? options : undefined,
          conditionalLogic: q.dependsOnKey.trim()
            ? {
                dependsOnKey: q.dependsOnKey.trim(),
                operator: q.dependsOp,
                value: q.dependsVal,
              }
            : null,
          lineMapping: q.lineName.trim()
            ? {
                lineName: q.lineName.trim(),
                pricingModel: "fixed",
                unitCode: q.unit.trim() || "ADET",
                unitPrice: Number(q.lineUnitPrice) || 0,
                unitCost: Number(q.lineUnitCost) || 0,
                quantityFormula: q.quantityFormula.trim() || undefined,
              }
            : null,
        }
      })

      const res = await fetch("/api/calculator/v2/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_questionnaire",
          questionnaire: {
            id: designerFormId,
            templateId: designerTemplateId,
            name: designerFormName.trim(),
            questions: payloadQuestions,
          },
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Soru formu kaydedilemedi")
      toast.success("Soru formu kaydedildi.")
      setDesignerOpen(false)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kayıt hatası")
    } finally {
      setSavingDesigner(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Üst Filtre Çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[var(--muted-bg)] p-1 rounded-full">
          <button
            type="button"
            onClick={() => setSelectedCategoryId("all")}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              selectedCategoryId === "all"
                ? "bg-[var(--bg)] text-[var(--brand)] shadow-xs"
                : "text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            Tümü ({data.templates.length})
          </button>
          {data.templateCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                selectedCategoryId === cat.id
                  ? "bg-[var(--bg)] text-[var(--brand)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Şablon veya sektör ara..."
            className="px-3.5 py-1.5 text-xs rounded-full bg-[var(--bg)] border border-[var(--line)] text-[var(--text)] focus:outline-none focus:border-[var(--brand)]"
          />
          {data.capabilities.canManageSettings && (
            <button
              type="button"
              onClick={() => openDesignerForTemplate(data.templates[0]?.id || "")}
              className="px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] hover:bg-[var(--brand-soft-2)] flex items-center gap-1.5 cursor-pointer"
            >
              <Settings2 className="size-3.5" />
              Soru Formu Tasarımcısı
            </button>
          )}
        </div>
      </div>

      {/* Aktif Dikey Soru Formu Sihirbazı */}
      {wizardTemplate && wizardForm && (
        <div className="rounded-2xl border border-[var(--brand-line)] bg-[var(--bg)] p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
            <div>
              <p className="text-xs font-medium text-[var(--brand)] flex items-center gap-1.5">
                <ClipboardList className="size-4" />
                Adım Adım Soru Formu (Dikey Anket)
              </p>
              <h3 className="text-lg font-semibold text-[var(--text)] mt-0.5">
                {wizardForm.name}
              </h3>
              {wizardForm.description && (
                <p className="text-xs text-[var(--text-muted)] mt-1">{wizardForm.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveWizardTemplateId(null)}
              className="px-3 py-1 rounded-full text-xs border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Kapat
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              {wizardForm.questions.map((q, idx) => {
                const visible = isQuestionVisible(q as QuestionnaireQuestionDef, answers)
                if (!visible) return null
                const val = answers[q.variableKey]
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[var(--text)]">
                        {idx + 1}. {q.label}
                        {q.isRequired && <span className="text-[var(--bad)] ml-1">*</span>}
                      </label>
                      <span className="text-xs font-mono text-[var(--text-muted)]">
                        {q.variableKey}
                        {q.unit ? ` (${q.unit})` : ""}
                      </span>
                    </div>
                    {q.helpText && (
                      <p className="text-xs text-[var(--text-muted)]">{q.helpText}</p>
                    )}

                    {q.questionType === "number" && (
                      <input
                        type="number"
                        step="any"
                        min={q.minValue ?? undefined}
                        max={q.maxValue ?? undefined}
                        value={String(val ?? "")}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.variableKey]: Number(e.target.value) }))
                        }
                        className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                      />
                    )}

                    {q.questionType === "boolean" && (
                      <label className="flex items-center gap-2 text-xs text-[var(--text-2)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) =>
                            setAnswers((prev) => ({ ...prev, [q.variableKey]: e.target.checked }))
                          }
                        />
                        Evet, dahil edilsin
                      </label>
                    )}

                    {q.questionType === "select" && (
                      <select
                        value={String(val ?? "")}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [q.variableKey]: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                      >
                        {(q.options || []).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {q.questionType === "multi_select" && (
                      <div className="flex flex-wrap gap-2">
                        {(q.options || []).map((opt) => {
                          const selectedArr = Array.isArray(val) ? (val as string[]) : []
                          const checked = selectedArr.includes(opt.value)
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                const next = checked
                                  ? selectedArr.filter((x) => x !== opt.value)
                                  : [...selectedArr, opt.value]
                                setAnswers((prev) => ({ ...prev, [q.variableKey]: next }))
                              }}
                              className={`px-3 py-1.5 rounded-full text-xs border transition-colors cursor-pointer ${
                                checked
                                  ? "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)] font-medium"
                                  : "bg-[var(--bg)] text-[var(--text-2)] border-[var(--line)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {q.questionType === "dimension" && (
                      <div className="grid grid-cols-3 gap-2">
                        {(["width", "length", "height"] as const).map((dimKey) => {
                          const dimObj = (val && typeof val === "object" ? val : {}) as Record<string, number>
                          const dimLabels = { width: "En", length: "Boy", height: "Yükseklik / Derinlik" }
                          return (
                            <div key={dimKey}>
                              <span className="text-xs text-[var(--text-muted)] block mb-1">
                                {dimLabels[dimKey]}
                              </span>
                              <input
                                type="number"
                                step="any"
                                min={0}
                                value={dimObj[dimKey] ?? 0}
                                onChange={(e) =>
                                  setAnswers((prev) => ({
                                    ...prev,
                                    [q.variableKey]: {
                                      ...dimObj,
                                      [dimKey]: Number(e.target.value),
                                    },
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                              />
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Sağ Önizleme: Eşlenen Değişkenler & Oluşacak Kalemler */}
            <div className="lg:col-span-5 space-y-4">
              <div className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-4 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Otomatik Oluşacak Hesap Kalemleri
                </h4>
                {wizardPreview && wizardPreview.generatedLines.length > 0 ? (
                  <div className="space-y-2">
                    {wizardPreview.generatedLines.map((line, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between text-xs bg-[var(--bg)] border border-[var(--line)] rounded-lg px-3 py-2"
                      >
                        <div>
                          <p className="font-medium text-[var(--text)]">{line.name}</p>
                          <p className="text-xs font-mono text-[var(--text-muted)]">
                            {line.quantity} {line.unitCode} × {line.unitPrice.toLocaleString("tr-TR")}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[var(--brand)]">
                          {(line.quantity * line.unitPrice).toLocaleString("tr-TR", {
                            minimumFractionDigits: 2,
                          })}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    Soruları doldurdukça hesap kalemleri burada otomatik oluşur.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!wizardPreview) return
                    const linesToUse =
                      wizardPreview.generatedLines.length > 0
                        ? wizardPreview.generatedLines
                        : wizardTemplate.defaultLines
                    onApplyQuestionnaireLines({
                      template: wizardTemplate,
                      lines: linesToUse,
                      variables: wizardPreview.variables,
                      answers,
                    })
                    setActiveWizardTemplateId(null)
                    toast.success("Soru formu cevapları hesaplayıcıya aktarıldı.")
                  }}
                  className="w-full py-2.5 px-4 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="size-4" />
                  Kalemleri Oluştur ve Hesaplayıcıya Aktar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Yönetici Soru Formu Tasarımcısı */}
      {designerOpen && data.capabilities.canManageSettings && (
        <div className="rounded-2xl border border-[var(--brand-line)] bg-[var(--bg)] p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
              <Settings2 className="size-4 text-[var(--brand)]" />
              Soru Formu Tasarım Ekranı (Yönetici)
            </h3>
            <button
              type="button"
              onClick={() => setDesignerOpen(false)}
              className="text-xs text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            >
              Kapat
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-2)]">Bağlı Şablon</label>
              <select
                value={designerTemplateId}
                onChange={(e) => openDesignerForTemplate(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
              >
                {data.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.sector})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-[var(--text-2)]">Soru Formu Başlığı</label>
              <input
                type="text"
                value={designerFormName}
                onChange={(e) => setDesignerFormName(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
              />
            </div>
          </div>

          <div className="space-y-3">
            {designerQuestions.map((q, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--brand)]">Soru #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDesignerQuestions((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-xs text-[var(--bad)] cursor-pointer"
                  >
                    Kaldır
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <input
                    placeholder="Soru metni"
                    value={q.label}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                      )
                    }
                    className="md:col-span-2 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                  <select
                    value={q.questionType}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) =>
                          i === idx ? { ...x, questionType: e.target.value as any } : x
                        )
                      )
                    }
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  >
                    <option value="number">Sayı</option>
                    <option value="select">Seçim</option>
                    <option value="multi_select">Çoklu Seçim</option>
                    <option value="boolean">Evet / Hayır</option>
                    <option value="dimension">Ölçü (En×Boy×Yükseklik)</option>
                  </select>
                  <input
                    placeholder="Değişken anahtarı (ör: alan_m2)"
                    value={q.variableKey}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, variableKey: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                  <input
                    placeholder="Otomatik kalem adı (opsiyonel)"
                    value={q.lineName}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, lineName: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                  <input
                    placeholder="Birim Fiyat"
                    type="number"
                    value={q.lineUnitPrice}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, lineUnitPrice: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                  <input
                    placeholder="Miktar Formülü (ör: alan * kat)"
                    value={q.quantityFormula}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, quantityFormula: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                  <input
                    placeholder="Koşul değişkeni (opsiyonel)"
                    value={q.dependsOnKey}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, dependsOnKey: e.target.value } : x))
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                </div>
                {(q.questionType === "select" || q.questionType === "multi_select") && (
                  <textarea
                    rows={2}
                    placeholder="Seçenekler (her satır: kod:etiket:sayısalDeğer)"
                    value={q.optionsText}
                    onChange={(e) =>
                      setDesignerQuestions((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, optionsText: e.target.value } : x))
                      )
                    }
                    className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={() =>
                setDesignerQuestions((prev) => [
                  ...prev,
                  {
                    code: `S${prev.length + 1}`,
                    label: "",
                    helpText: "",
                    questionType: "number",
                    variableKey: `degisken_${prev.length + 1}`,
                    unit: "",
                    defaultValue: "1",
                    isRequired: false,
                    optionsText: "",
                    dependsOnKey: "",
                    dependsOp: "gt",
                    dependsVal: "0",
                    lineName: "",
                    lineUnitPrice: "",
                    lineUnitCost: "",
                    quantityFormula: "",
                  },
                ])
              }
              className="px-3.5 py-1.5 rounded-full text-xs border border-[var(--line)] bg-[var(--muted-bg)] text-[var(--text-2)] flex items-center gap-1 cursor-pointer"
            >
              <Plus className="size-3.5" />
              Soru Ekle
            </button>
            <button
              type="button"
              onClick={handleSaveDesigner}
              disabled={savingDesigner}
              className="px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="size-3.5" />
              {savingDesigner ? "Kaydediliyor..." : "Soru Formunu Kaydet"}
            </button>
          </div>
        </div>
      )}

      {/* Şablon Kartları */}
      {filteredTemplates.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-10 text-center text-xs text-[var(--text-muted)]">
          Seçilen filtreye uygun hesaplama şablonu bulunamadı.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTemplates.map((t) => {
            const cat = data.templateCategories.find((c) => c.id === t.categoryId)
            const hasForm = (t.questionnaireForms?.length || 0) > 0
            return (
              <div
                key={t.id}
                className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm flex flex-col justify-between gap-4 hover:border-[var(--brand-line)] transition-colors"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
                      {cat?.name || t.sector}
                    </span>
                    <span className="flex items-center gap-1 text-xs text-[var(--text-muted)]">
                      {t.isPublic ? (
                        <>
                          <Globe className="size-3 text-[var(--ok)]" />
                          Ortak
                        </>
                      ) : (
                        <>
                          <Lock className="size-3" />
                          Kişisel
                        </>
                      )}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-[var(--text)]">{t.name}</h3>
                  {t.description && (
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                      {t.description}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1 text-xs text-[var(--text-2)]">
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)]">
                      {PRICING_MODEL_LABELS[(t.pricingModel as PricingModelType) || "fixed"] || t.pricingModel}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-[var(--muted-bg)] font-mono">
                      {t.defaultLines.length} kalem • {t.currency}
                    </span>
                    {hasForm && (
                      <span className="px-2 py-0.5 rounded-full bg-[var(--ok-soft)] text-[var(--ok)]">
                        Soru Formlu ({t.questionnaireForms[0].questions.length} soru)
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--line-soft)]">
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(t)}
                    className="flex-1 py-1.5 px-3 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Play className="size-3" />
                    Şablonu Uygula
                  </button>
                  {hasForm && (
                    <button
                      type="button"
                      onClick={() => openWizard(t)}
                      className="py-1.5 px-3 rounded-full text-xs font-medium border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] flex items-center gap-1 cursor-pointer"
                    >
                      <ClipboardList className="size-3" />
                      Anketle Başlat
                    </button>
                  )}
                  <button
                    type="button"
                    title="Şablonu Kopyala"
                    onClick={() => handleDuplicate(t.id)}
                    className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--muted-bg)] cursor-pointer"
                  >
                    <Copy className="size-3.5" />
                  </button>
                  {data.capabilities.canPublishTemplates && (
                    <button
                      type="button"
                      title={t.isPublic ? "Kişisel Yap" : "Ortak Yayınla"}
                      onClick={() => handleTogglePublish(t)}
                      className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--muted-bg)] cursor-pointer"
                    >
                      {t.isPublic ? <Lock className="size-3.5" /> : <Globe className="size-3.5" />}
                    </button>
                  )}
                  {!t.isSystem && (
                    <button
                      type="button"
                      title="Sil"
                      onClick={() => handleDeleteTemplate(t.id)}
                      className="p-1.5 rounded-full border border-[var(--line)] text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
