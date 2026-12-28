"use client"

/**
 * Görev Otomasyonları Yönetici Ekranı (Yetkiye Bağlı — todos:manage_automation)
 *
 * - Kural listesi, aç/kapat anahtarı, "Test Et" (kuru çalıştırma), düzenle/sil
 * - 3 adımlı sihirbaz (1. Tetikleyici → 2. Koşullar → 3. Aksiyonlar & Değişken çipleri) — elle JSON yok!
 * - Veritabanından gelen 6–8 hazır kural şablonu (tek tıkla kural oluşturma)
 * - Çalışma günlüğü (Run Log): idempotency anahtarı, durum rozetleri, üretilen göreve geçiş
 */

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import {
  ACTION_TYPE_LABELS,
  AUTOMATION_TRIGGER_CATALOG,
  CONDITION_OPERATOR_LABELS,
  getTriggerCatalogItem,
} from "@/lib/notes-tasks/automationCatalog"
import { TASK_PRIORITIES, TASK_PRIORITY_LABELS } from "@/lib/notes-tasks/constants"
import type {
  AutomationAction,
  AutomationActionType,
  AutomationAssigneeMode,
  AutomationCondition,
  AutomationConditionOperator,
  AutomationDryRunResultDTO,
  AutomationTriggerType,
  MentionCandidateDTO,
  TagDTO,
  TaskAutomationRuleDTO,
  TaskAutomationRunLogDTO,
  TaskPriority,
  TaskStatusConfigDTO,
} from "@/lib/notes-tasks/types"
import {
  AlertTriangle,
  CheckCircleIcon,
  PlayIcon,
  Plus,
  Trash2,
  X,
  ZapIcon,
} from "./TaskIcons"

interface TaskAutomationsViewProps {
  statuses: TaskStatusConfigDTO[]
  tags: TagDTO[]
  candidates: MentionCandidateDTO[]
  onOpenTask: (todoId: string) => void
  onChanged?: () => void
}

const LOG_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  success: { label: "Başarılı", cls: "bg-[var(--ok-soft)] text-[var(--ok)]" },
  dry_run: { label: "Kuru Test", cls: "bg-[var(--brand-soft)] text-[var(--brand)]" },
  skipped_duplicate: { label: "Çift Kayıt Engellendi", cls: "bg-[var(--muted-bg)] text-[var(--text-muted)]" },
  skipped_condition: { label: "Koşul Eşleşmedi", cls: "bg-[var(--muted-bg)] text-[var(--text-muted)]" },
  skipped_loop: { label: "Döngü Koruması", cls: "bg-[var(--warn-soft)] text-[var(--warn)]" },
  error: { label: "Hata", cls: "bg-[var(--bad-soft)] text-[var(--bad)]" },
}

export function TaskAutomationsView({
  statuses,
  tags,
  candidates,
  onOpenTask,
  onChanged,
}: TaskAutomationsViewProps) {
  const [rules, setRules] = useState<TaskAutomationRuleDTO[]>([])
  const [templates, setTemplates] = useState<TaskAutomationRuleDTO[]>([])
  const [logs, setLogs] = useState<TaskAutomationRunLogDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [subTab, setSubTab] = useState<"rules" | "templates" | "logs">("rules")

  // Kuru test sonuç modalı
  const [dryRunResult, setDryRunResult] = useState<{
    ruleName: string
    result: AutomationDryRunResultDTO
  } | null>(null)
  const [testingRuleId, setTestingRuleId] = useState<string | null>(null)

  // 3 Adımlı Kural Sihirbazı
  const [wizardOpen, setWizardOpen] = useState(false)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1)
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null)
  const [wName, setWName] = useState("")
  const [wDesc, setWDesc] = useState("")
  const [wActive, setWActive] = useState(true)
  const [wTrigger, setWTrigger] = useState<AutomationTriggerType>("rent_handover_damage")
  const [wConditions, setWConditions] = useState<AutomationCondition[]>([])
  const [wActions, setWActions] = useState<AutomationAction[]>([
    {
      type: "create_task",
      titleTemplate: "Hasar Takip — {vehiclePlate} ({reservationNo})",
      descriptionTemplate: "{customerName} iade formunda {damageCostTry} TRY hasar tespit edildi.",
      priority: "urgent",
      assigneeMode: "role",
      assigneeRole: "Operasyon",
      dueInDays: 1,
      estimatedMinutes: 60,
    },
  ])
  const [wPreview, setWPreview] = useState<AutomationDryRunResultDTO | null>(null)
  const [savingWizard, setSavingWizard] = useState(false)

  const userCandidates = candidates.filter((c) => c.kind === "user")

  const loadData = useCallback(async () => {
    setLoading(true)
    setForbidden(false)
    try {
      const res = await fetch("/api/todos/automations")
      if (res.status === 403) {
        setForbidden(true)
        return
      }
      if (!res.ok) {
        toast.error("Otomasyon verileri yüklenemedi.")
        return
      }
      const json = await res.json()
      setRules(Array.isArray(json?.rules) ? json.rules : [])
      setTemplates(Array.isArray(json?.templates) ? json.templates : [])
      setLogs(Array.isArray(json?.logs) ? json.logs : [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openNewWizard = () => {
    setEditingRuleId(null)
    setWName("")
    setWDesc("")
    setWActive(true)
    setWTrigger("rent_handover_damage")
    setWConditions([{ field: "hasNewDamage", operator: "equals", value: "true" }])
    setWActions([
      {
        type: "create_task",
        titleTemplate: "Hasar İnceleme — {vehiclePlate} ({reservationNo})",
        descriptionTemplate: "{customerName} iadesinde {damageCostTry} TRY hasar işaretlendi.",
        priority: "urgent",
        assigneeMode: "role",
        assigneeRole: "Operasyon",
        dueInDays: 1,
        estimatedMinutes: 60,
      },
    ])
    setWPreview(null)
    setWizardStep(1)
    setWizardOpen(true)
  }

  const openEditWizard = (rule: TaskAutomationRuleDTO) => {
    setEditingRuleId(rule.id)
    setWName(rule.name)
    setWDesc(rule.description || "")
    setWActive(rule.isActive)
    setWTrigger(rule.triggerType)
    setWConditions(rule.conditions.length > 0 ? [...rule.conditions] : [])
    setWActions(rule.actions.length > 0 ? [...rule.actions] : [])
    setWPreview(null)
    setWizardStep(1)
    setWizardOpen(true)
  }

  const handleToggleRule = async (rule: TaskAutomationRuleDTO) => {
    const res = await fetch(`/api/todos/automations/${encodeURIComponent(rule.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !rule.isActive }),
    })
    if (!res.ok) {
      toast.error("Kural durumu güncellenemedi.")
      return
    }
    toast.success(rule.isActive ? "Kural pasife alındı." : "Kural etkinleştirildi.")
    await loadData()
  }

  const handleDeleteRule = async (rule: TaskAutomationRuleDTO) => {
    const res = await fetch(`/api/todos/automations/${encodeURIComponent(rule.id)}`, {
      method: "DELETE",
    })
    if (!res.ok) {
      toast.error("Kural silinemedi.")
      return
    }
    toast.success("Otomasyon kuralı silindi.")
    await loadData()
  }

  const handleTestRule = async (rule: TaskAutomationRuleDTO) => {
    setTestingRuleId(rule.id)
    try {
      const res = await fetch("/api/todos/automations/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ruleId: rule.id, recordLog: true }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Kuru test çalıştırılamadı.")
        return
      }
      setDryRunResult({ ruleName: rule.name, result: json })
      await loadData()
    } finally {
      setTestingRuleId(null)
    }
  }

  const handleCloneTemplate = async (tpl: TaskAutomationRuleDTO) => {
    const res = await fetch("/api/todos/automations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId: tpl.id, name: tpl.name, isActive: true }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json?.error || "Şablondan kural oluşturulamadı.")
      return
    }
    toast.success(`"${tpl.name}" şablonundan yeni kural oluşturuldu.`)
    setSubTab("rules")
    await loadData()
    onChanged?.()
  }

  const handleWizardDryRun = async () => {
    const res = await fetch("/api/todos/automations/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        triggerType: wTrigger,
        conditions: wConditions,
        actions: wActions,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json?.error || "Önizleme çalıştırılamadı.")
      return
    }
    setWPreview(json)
  }

  const handleSaveWizard = async () => {
    if (!wName.trim()) {
      toast.error("Kural adı zorunludur.")
      setWizardStep(1)
      return
    }
    if (wActions.length === 0) {
      toast.error("En az bir aksiyon ekleyin.")
      setWizardStep(3)
      return
    }
    setSavingWizard(true)
    try {
      const url = editingRuleId
        ? `/api/todos/automations/${encodeURIComponent(editingRuleId)}`
        : "/api/todos/automations"
      const res = await fetch(url, {
        method: editingRuleId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wName.trim(),
          description: wDesc.trim() || null,
          isActive: wActive,
          triggerType: wTrigger,
          conditions: wConditions,
          actions: wActions,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "Kural kaydedilemedi.")
        return
      }
      toast.success(editingRuleId ? "Otomasyon kuralı güncellendi." : "Otomasyon kuralı oluşturuldu.")
      setWizardOpen(false)
      await loadData()
      onChanged?.()
    } finally {
      setSavingWizard(false)
    }
  }

  const currentTriggerMeta = getTriggerCatalogItem(wTrigger)

  if (forbidden) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--warn)] bg-[var(--warn-soft)] p-6 text-center text-xs text-[var(--warn)]">
        Otomasyon kurallarını görüntülemek ve yönetmek için <strong>Otomasyon Yönetimi (todos:manage_automation)</strong> yetkisi gereklidir.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Üst Alt-Sekmeler & Yeni Kural */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-3 shadow-[var(--shadow-card)]">
        <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--page)] p-0.5 text-xs">
          {[
            { k: "rules" as const, label: `Kurallar (${rules.length})` },
            { k: "templates" as const, label: `Hazır Şablonlar (${templates.length})` },
            { k: "logs" as const, label: `Çalışma Günlüğü (${logs.length})` },
          ].map((tb) => (
            <button
              key={tb.k}
              type="button"
              onClick={() => setSubTab(tb.k)}
              className={`rounded-md px-3 py-1.5 font-semibold transition-colors ${
                subTab === tb.k ? "bg-[var(--brand)] text-white" : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openNewWizard}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--brand)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-hover)] shadow-[var(--shadow-brand)]"
        >
          <Plus className="h-3.5 w-3.5" /> Yeni Kural Sihirbazı
        </button>
      </div>

      {loading ? (
        <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-14 text-center text-xs text-[var(--text-muted)]">
          Otomasyon kuralları yükleniyor…
        </div>
      ) : subTab === "rules" ? (
        rules.length === 0 ? (
          <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] py-14 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--text)]">Henüz otomasyon kuralı tanımlanmamış</p>
            <p className="text-xs text-[var(--text-muted)]">
              Yeni kural sihirbazını kullanabilir veya hazır şablonlardan tek tıkla kural oluşturabilirsiniz.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {rules.map((rule) => {
              const tMeta = getTriggerCatalogItem(rule.triggerType)
              return (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)]"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ZapIcon className={`h-4 w-4 ${rule.isActive ? "text-[var(--brand)]" : "text-[var(--text-muted)]"}`} />
                      <span className="text-sm font-bold text-[var(--text)]">{rule.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          rule.isActive
                            ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                            : "bg-[var(--muted-bg)] text-[var(--text-muted)]"
                        }`}
                      >
                        {rule.isActive ? "Aktif" : "Pasif"}
                      </span>
                      <span className="rounded-full border border-[var(--line)] bg-[var(--page)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-2)]">
                        {tMeta?.label || rule.triggerType}
                      </span>
                    </div>
                    {rule.description && (
                      <p className="text-xs text-[var(--text-muted)]">{rule.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
                      <span>{rule.conditions.length} koşul</span>
                      <span>·</span>
                      <span>
                        Aksiyonlar:{" "}
                        {rule.actions.map((a) => ACTION_TYPE_LABELS[a.type] || a.type).join(", ")}
                      </span>
                      <span>·</span>
                      <span>Çalışma: {rule.runCount} kez</span>
                      {rule.lastRunAt && <span>· Son: {rule.lastRunAt.slice(0, 16).replace("T", " ")}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleRule(rule)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 font-semibold text-[var(--text-2)] hover:border-[var(--brand)]"
                    >
                      {rule.isActive ? "Durdur" : "Aktifleştir"}
                    </button>
                    <button
                      type="button"
                      disabled={testingRuleId === rule.id}
                      onClick={() => handleTestRule(rule)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1.5 font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft-2)]"
                    >
                      <PlayIcon className="h-3 w-3" /> Test Et
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditWizard(rule)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-1.5 font-semibold text-[var(--text-2)]"
                    >
                      Düzenle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule)}
                      className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                      title="Kuralı Sil"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )
      ) : subTab === "templates" ? (
        <div className="grid gap-3 md:grid-cols-2">
          {templates.map((tpl) => {
            const tMeta = getTriggerCatalogItem(tpl.triggerType)
            return (
              <div
                key={tpl.id}
                className="flex flex-col justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-4 shadow-[var(--shadow-card)]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                      {tMeta?.categoryLabel || "Şablon"}
                    </span>
                    <span className="text-[10px] text-[var(--text-muted)]">{tpl.actions.length} aksiyon</span>
                  </div>
                  <h4 className="text-sm font-bold text-[var(--text)]">{tpl.name}</h4>
                  <p className="text-xs text-[var(--text-muted)]">{tpl.description}</p>
                  <div className="text-[11px] text-[var(--text-2)]">
                    <strong>Tetikleyici:</strong> {tMeta?.label || tpl.triggerType}
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => handleCloneTemplate(tpl)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-hover)]"
                  >
                    <Plus className="h-3.5 w-3.5" /> Şablondan Kural Oluştur
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* Çalışma Günlüğü Tablosu */
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--line)] bg-[var(--page)] text-[11px] text-[var(--text-muted)]">
              <tr>
                <th className="px-3.5 py-2.5">Zaman</th>
                <th className="px-3.5 py-2.5">Kural</th>
                <th className="px-3.5 py-2.5">Tetikleyici</th>
                <th className="px-3.5 py-2.5">Sonuç</th>
                <th className="px-3.5 py-2.5">Özet & Üretilen Görev</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[var(--text-muted)]">
                    Henüz otomasyon çalışma günlüğü kaydı yok.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const st = LOG_STATUS_LABELS[log.status] ?? {
                    label: log.status,
                    cls: "bg-[var(--muted-bg)] text-[var(--text-2)]",
                  }
                  return (
                    <tr key={log.id} className="hover:bg-[var(--page)]">
                      <td className="whitespace-nowrap px-3.5 py-2.5 text-[11px] text-[var(--text-muted)]">
                        {log.executedAt.slice(0, 16).replace("T", " ")}
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--text)]">
                        {log.ruleName || log.ruleId}
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-[var(--text-2)]">
                        {getTriggerCatalogItem(log.triggerType)?.label || log.triggerType}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${st.cls}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-[11px] text-[var(--text-2)]">
                        <div>{log.resultSummary || log.errorMessage || "-"}</div>
                        {log.createdTodoId && (
                          <button
                            type="button"
                            onClick={() => onOpenTask(log.createdTodoId!)}
                            className="mt-0.5 font-semibold text-[var(--brand)] hover:underline"
                          >
                            Üretilen Görevi Aç →
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Kuru Çalıştırma (Test Et) Sonuç Modalı */}
      {dryRunResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-modal)] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {dryRunResult.result.matched ? (
                  <CheckCircleIcon className="h-5 w-5 text-[var(--ok)]" />
                ) : (
                  <AlertTriangle className="h-5 w-5 text-[var(--warn)]" />
                )}
                <h3 className="text-sm font-bold text-[var(--text)]">
                  Kuru Test Sonucu — {dryRunResult.ruleName}
                </h3>
              </div>
              <button type="button" onClick={() => setDryRunResult(null)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[var(--text)]">Koşul Değerlendirmesi</div>
              {dryRunResult.result.conditionResults.length === 0 ? (
                <div className="text-[var(--text-muted)]">Koşul yok — tüm tetikleyici olaylarda çalışır.</div>
              ) : (
                <div className="space-y-1">
                  {dryRunResult.result.conditionResults.map((cr, i) => (
                    <div
                      key={i}
                      className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 ${
                        cr.passed ? "bg-[var(--ok-soft)] text-[var(--ok)]" : "bg-[var(--bad-soft)] text-[var(--bad)]"
                      }`}
                    >
                      <span>
                        {cr.field} {CONDITION_OPERATOR_LABELS[cr.operator as AutomationConditionOperator] || cr.operator}{" "}
                        <strong>{String(cr.expected)}</strong> (Örnek veri: {String(cr.actual)})
                      </span>
                      <strong>{cr.passed ? "Geçti" : "Eşleşmedi"}</strong>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 font-semibold text-[var(--text)]">Planlanan Aksiyonlar (Veritabanına Yazılmadı)</div>
              {dryRunResult.result.plannedActions.length === 0 ? (
                <div className="text-[var(--text-muted)]">Koşul eşleşmediği için aksiyon üretilmeyecek.</div>
              ) : (
                <div className="space-y-1.5">
                  {dryRunResult.result.plannedActions.map((pa, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[var(--line)] bg-[var(--page)] p-2.5 text-[var(--text-2)]"
                    >
                      <div className="font-semibold text-[var(--text)]">{pa.summary}</div>
                      {pa.renderedDescription && (
                        <div className="mt-1 text-[11px] text-[var(--text-muted)]">{pa.renderedDescription}</div>
                      )}
                      {pa.computedDueDate && (
                        <div className="mt-1 text-[10px] text-[var(--brand)]">
                          Hesaplanan Vade: {pa.computedDueDate.slice(0, 10)}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setDryRunResult(null)}
                className="rounded-lg bg-[var(--brand)] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Kapat
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3 Adımlı Kural Sihirbazı Modalı (Elle JSON Yok) */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
            <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">
                  {editingRuleId ? "Otomasyon Kuralını Düzenle" : "Yeni Otomasyon Kuralı Sihirbazı"}
                </h3>
                <div className="mt-1 flex items-center gap-2 text-[11px]">
                  {[
                    { s: 1 as const, t: "1. Tetikleyici" },
                    { s: 2 as const, t: "2. Koşullar" },
                    { s: 3 as const, t: "3. Aksiyonlar & Test" },
                  ].map((item) => (
                    <button
                      key={item.s}
                      type="button"
                      onClick={() => setWizardStep(item.s)}
                      className={`rounded-full px-2.5 py-0.5 font-semibold ${
                        wizardStep === item.s
                          ? "bg-[var(--brand)] text-white"
                          : "bg-[var(--muted-bg)] text-[var(--text-muted)]"
                      }`}
                    >
                      {item.t}
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" onClick={() => setWizardOpen(false)} className="p-1 text-[var(--text-muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {wizardStep === 1 && (
                <div className="space-y-3">
                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--text)]">Kural Adı *</span>
                    <input
                      type="text"
                      value={wName}
                      onChange={(e) => setWName(e.target.value)}
                      placeholder="Örn. Araç İade Hasarında Otomatik Ekspertiz Görevi"
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-[var(--text)]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[var(--text)]">Açıklama</span>
                    <input
                      type="text"
                      value={wDesc}
                      onChange={(e) => setWDesc(e.target.value)}
                      placeholder="Bu kuralın amacını kısaca belirtin"
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-[var(--text)]"
                    />
                  </label>

                  <div className="space-y-1.5">
                    <span className="font-semibold text-[var(--text)]">Tetikleyici Olay Seçin *</span>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {AUTOMATION_TRIGGER_CATALOG.map((item) => (
                        <button
                          key={item.type}
                          type="button"
                          onClick={() => {
                            setWTrigger(item.type)
                            setWConditions([])
                          }}
                          className={`rounded-lg border p-2.5 text-left transition-colors ${
                            wTrigger === item.type
                              ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                              : "border-[var(--line)] bg-[var(--page)] hover:border-[var(--brand-line)]"
                          }`}
                        >
                          <div className="text-[10px] font-semibold text-[var(--brand)]">{item.categoryLabel}</div>
                          <div className="font-bold text-[var(--text)]">{item.label}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{item.description}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {wizardStep === 2 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-[var(--text)]">Filtre Koşulları (İsteğe Bağlı)</div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Koşul eklenmezse seçilen tetikleyicinin tüm olaylarında aksiyonlar çalışır.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const defaultField = currentTriggerMeta?.conditionFields[0]?.field || "priority"
                        setWConditions((prev) => [...prev, { field: defaultField, operator: "equals", value: "" }])
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1.5 font-semibold text-[var(--brand)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Koşul Ekle
                    </button>
                  </div>

                  {wConditions.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-[var(--line)] py-8 text-center text-[var(--text-muted)]">
                      Henüz koşul eklenmedi — kural her tetiklenmede çalışacaktır.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {wConditions.map((cond, idx) => (
                        <div key={idx} className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--page)] p-2.5">
                          {currentTriggerMeta && currentTriggerMeta.conditionFields.length > 0 ? (
                            <select
                              value={cond.field}
                              onChange={(e) =>
                                setWConditions((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, field: e.target.value } : c))
                                )
                              }
                              className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                            >
                              {currentTriggerMeta.conditionFields.map((cf) => (
                                <option key={cf.field} value={cf.field}>
                                  {cf.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={cond.field}
                              onChange={(e) =>
                                setWConditions((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, field: e.target.value } : c))
                                )
                              }
                              placeholder="Alan adı"
                              className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                            />
                          )}

                          <select
                            value={cond.operator}
                            onChange={(e) =>
                              setWConditions((prev) =>
                                prev.map((c, i) =>
                                  i === idx ? { ...c, operator: e.target.value as AutomationConditionOperator } : c
                                )
                              )
                            }
                            className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                          >
                            {Object.entries(CONDITION_OPERATOR_LABELS).map(([k, lbl]) => (
                              <option key={k} value={k}>
                                {lbl}
                              </option>
                            ))}
                          </select>

                          {cond.operator !== "exists" && (
                            <input
                              type="text"
                              value={String(cond.value ?? "")}
                              onChange={(e) =>
                                setWConditions((prev) =>
                                  prev.map((c, i) => (i === idx ? { ...c, value: e.target.value } : c))
                                )
                              }
                              placeholder="Beklenen değer"
                              className="min-w-28 flex-1 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                            />
                          )}

                          <button
                            type="button"
                            onClick={() => setWConditions((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-[var(--bad)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {wizardStep === 3 && (
                <div className="space-y-3">
                  {/* Kullanılabilir Şablon Değişkenleri */}
                  {currentTriggerMeta && currentTriggerMeta.variables.length > 0 && (
                    <div className="rounded-lg border border-[var(--line)] bg-[var(--page)] p-2.5 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-2)]">
                        Kullanılabilir Değişkenler (İlk aksiyonun başlığına eklemek için tıklayın):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {currentTriggerMeta.variables.map((v) => (
                          <button
                            key={v.key}
                            type="button"
                            onClick={() => {
                              setWActions((prev) =>
                                prev.map((a, idx) =>
                                  idx === 0
                                    ? { ...a, titleTemplate: `${a.titleTemplate || ""} {${v.key}}`.trim() }
                                    : a
                                )
                              )
                            }}
                            className="rounded-full border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]"
                          >
                            {`{${v.key}}`} · {v.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[var(--text)]">Aksiyonlar ({wActions.length})</span>
                    <button
                      type="button"
                      onClick={() =>
                        setWActions((prev) => [
                          ...prev,
                          { type: "send_notification", titleTemplate: "Otomasyon Bildirimi", descriptionTemplate: "{recordTitle}" },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-2.5 py-1 font-semibold text-[var(--brand)]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Aksiyon Ekle
                    </button>
                  </div>

                  {wActions.map((act, idx) => (
                    <div key={idx} className="space-y-2 rounded-lg border border-[var(--line)] bg-[var(--page)] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <select
                          value={act.type}
                          onChange={(e) =>
                            setWActions((prev) =>
                              prev.map((a, i) =>
                                i === idx ? { ...a, type: e.target.value as AutomationActionType } : a
                              )
                            )
                          }
                          className="rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-semibold"
                        >
                          {Object.entries(ACTION_TYPE_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        {wActions.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setWActions((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1 text-[var(--bad)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {(act.type === "create_task" || act.type === "add_note" || act.type === "send_notification") && (
                        <>
                          <input
                            type="text"
                            value={act.titleTemplate || ""}
                            onChange={(e) =>
                              setWActions((prev) =>
                                prev.map((a, i) => (i === idx ? { ...a, titleTemplate: e.target.value } : a))
                              )
                            }
                            placeholder="Başlık şablonu (ör. Takip: {recordCode})"
                            className="w-full rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                          />
                          <textarea
                            rows={2}
                            value={act.descriptionTemplate || ""}
                            onChange={(e) =>
                              setWActions((prev) =>
                                prev.map((a, i) => (i === idx ? { ...a, descriptionTemplate: e.target.value } : a))
                              )
                            }
                            placeholder="Açıklama şablonu…"
                            className="w-full rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                          />
                        </>
                      )}

                      {act.type === "create_task" && (
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          <select
                            value={act.assigneeMode || "role"}
                            onChange={(e) =>
                              setWActions((prev) =>
                                prev.map((a, i) =>
                                  i === idx ? { ...a, assigneeMode: e.target.value as AutomationAssigneeMode } : a
                                )
                              )
                            }
                            className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                          >
                            <option value="user">Belirli Kişi</option>
                            <option value="role">Rol / Departman</option>
                            <option value="record_owner">Kaydın Sorumlusu</option>
                          </select>

                          {act.assigneeMode === "user" ? (
                            <select
                              value={act.assigneeUserId || ""}
                              onChange={(e) =>
                                setWActions((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, assigneeUserId: e.target.value } : a))
                                )
                              }
                              className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                            >
                              <option value="">Kişi Seç</option>
                              {userCandidates.map((u) => (
                                <option key={u.id} value={u.id}>
                                  {u.label}
                                </option>
                              ))}
                            </select>
                          ) : act.assigneeMode === "role" ? (
                            <input
                              type="text"
                              value={act.assigneeRole || ""}
                              onChange={(e) =>
                                setWActions((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, assigneeRole: e.target.value } : a))
                                )
                              }
                              placeholder="Rol/Dept (Operasyon)"
                              className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                            />
                          ) : (
                            <div className="flex items-center px-2 text-[11px] text-[var(--text-muted)]">Otomatik</div>
                          )}

                          <select
                            value={act.priority || "high"}
                            onChange={(e) =>
                              setWActions((prev) =>
                                prev.map((a, i) => (i === idx ? { ...a, priority: e.target.value as TaskPriority } : a))
                              )
                            }
                            className="rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5"
                          >
                            {TASK_PRIORITIES.map((p) => (
                              <option key={p} value={p}>
                                {TASK_PRIORITY_LABELS[p]}
                              </option>
                            ))}
                          </select>

                          <label className="flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-1">
                            <span className="text-[10px] text-[var(--text-muted)]">Vade +</span>
                            <input
                              type="number"
                              min={0}
                              max={90}
                              value={act.dueInDays ?? 2}
                              onChange={(e) =>
                                setWActions((prev) =>
                                  prev.map((a, i) => (i === idx ? { ...a, dueInDays: Number(e.target.value) } : a))
                                )
                              }
                              className="w-12 bg-transparent text-right font-semibold focus:outline-none"
                            />
                            <span className="text-[10px] text-[var(--text-muted)]">gün</span>
                          </label>
                        </div>
                      )}

                      {act.type === "change_status" && (
                        <select
                          value={act.targetStatus || "in_progress"}
                          onChange={(e) =>
                            setWActions((prev) =>
                              prev.map((a, i) => (i === idx ? { ...a, targetStatus: e.target.value } : a))
                            )
                          }
                          className="rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                        >
                          {statuses.map((st) => (
                            <option key={st.key} value={st.key}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      )}

                      {act.type === "add_tag" && (
                        <select
                          value={act.tagId || ""}
                          onChange={(e) =>
                            setWActions((prev) =>
                              prev.map((a, i) => (i === idx ? { ...a, tagId: e.target.value } : a))
                            )
                          }
                          className="rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                        >
                          <option value="">Etiket Seçin…</option>
                          {tags.map((t) => (
                            <option key={t.id} value={t.id}>
                              #{t.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}

                  {/* Sihirbaz İçi Kuru Test */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleWizardDryRun}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--brand-line)] bg-[var(--brand-soft)] px-3 py-1.5 font-semibold text-[var(--brand)]"
                    >
                      <PlayIcon className="h-3.5 w-3.5" /> Kuru Test Çalıştır (Önizle)
                    </button>
                    {wPreview && (
                      <div className="mt-2 rounded-lg border border-[var(--line)] bg-[var(--page)] p-3 space-y-1">
                        <div className={`font-bold ${wPreview.matched ? "text-[var(--ok)]" : "text-[var(--warn)]"}`}>
                          {wPreview.matched
                            ? `Eşleşti — ${wPreview.plannedActions.length} aksiyon üretilecek:`
                            : "Örnek veri koşullarla eşleşmedi."}
                        </div>
                        {wPreview.plannedActions.map((pa, i) => (
                          <div key={i} className="text-[11px] text-[var(--text-2)]">
                            • {pa.summary}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--page)] px-5 py-3 text-xs">
              <label className="inline-flex items-center gap-1.5 font-medium text-[var(--text-2)]">
                <input type="checkbox" checked={wActive} onChange={(e) => setWActive(e.target.checked)} />
                Kural aktif olsun
              </label>
              <div className="flex items-center gap-2">
                {wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s === 3 ? 2 : 1))}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 font-semibold text-[var(--text-2)]"
                  >
                    Geri
                  </button>
                )}
                {wizardStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setWizardStep((s) => (s === 1 ? 2 : 3))}
                    className="rounded-lg bg-[var(--brand)] px-4 py-1.5 font-semibold text-white"
                  >
                    İleri
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingWizard}
                    onClick={handleSaveWizard}
                    className="rounded-lg bg-[var(--brand)] px-4 py-1.5 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
                  >
                    {savingWizard ? "Kaydediliyor…" : editingRuleId ? "Güncelle" : "Kuralı Kaydet"}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
