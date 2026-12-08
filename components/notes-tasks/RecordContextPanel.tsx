"use client"

/**
 * Kayıt Bağlam Paneli (RecordContextPanel) — Tek Satırlık ERP Entegrasyon Bileşeni
 *
 * Herhangi bir ERP kayıt sayfasına (müşteri, sipariş, finans, filo/araç, sevkiyat,
 * satınalma/tedarikçi, iade/RMA, üretim iş emri, kiralama, otel, tur, proje, lead)
 * tek bileşenle şunları ekler:
 *   1. Notlar (`RecordNotesPanel` — Faz 2)
 *   2. Görevler (`RecordTasksPanel` — Faz 3)
 *   3. Etkinlik (`ActivityEvent` kronolojisi — Faz 1)
 *
 * Ayrıca açık olan kaydı `pageContextBridge` ile yayınlar; böylece kullanıcı Alt+N veya Alt+G
 * bastığında Hızlı Erişim Çekmecesi yeni not/görevi otomatik olarak bu kayda bağlar.
 */

import React, { useCallback, useEffect, useState } from "react"
import { RecordNotesPanel } from "@/components/notes/RecordNotesPanel"
import { RecordTasksPanel } from "@/components/tasks-workspace/RecordTasksPanel"
import {
  ActivityIcon,
  CheckSquare,
  FileText,
} from "@/components/tasks-workspace/TaskIcons"
import { LINKABLE_RECORD_META } from "@/lib/notes-tasks/constants"
import { publishActiveRecordContext } from "@/lib/notes-tasks/pageContextBridge"
import type {
  ActivityEventDTO,
  LinkableRecordType,
  ResolvedRecordSummary,
} from "@/lib/notes-tasks/types"

export interface RecordContextPanelProps {
  recordType: LinkableRecordType
  /** Belirli bir kayıt açıksa doğrudan ID verilir; verilmezse modül kayıt seçicisi otomatik devreye girer */
  recordId?: string | null
  recordLabel?: string | null
  /** İsteğe bağlı ikinci kayıt türü (ör. Satınalma ekranında PO + Tedarikçi geçişi) */
  secondaryRecordType?: LinkableRecordType | null
  compact?: boolean
  defaultTab?: "notes" | "tasks" | "activity"
}

const EVENT_TYPE_TR: Record<string, string> = {
  NoteCreated: "Not Oluşturuldu",
  NoteUpdated: "Not Güncellendi",
  NoteShared: "Not Paylaşıldı",
  NoteDeleted: "Not Silindi",
  TaskCreated: "Görev Oluşturuldu",
  TaskStatusChanged: "Durum Değişti",
  TaskAssigned: "Görev Atandı",
  TaskCompleted: "Görev Tamamlandı",
  TaskOverdue: "Görev Gecikti",
  TaskCommented: "Yorum Eklendi",
  TaskDependencyAdded: "Bağımlılık Eklendi",
  DependencyUnblocked: "Bağımlılık Engeli Kalktı",
  Mentioned: "@Bahsetme",
  TaskReminderSent: "Hatırlatıcı Gönderildi",
  TaskRecurrenceSpawned: "Tekrarlayan Görev Üretildi",
  RecordOpened: "Kayıt Açıldı",
}

export function RecordContextPanel({
  recordType,
  recordId,
  recordLabel,
  secondaryRecordType = null,
  compact = false,
  defaultTab = "notes",
}: RecordContextPanelProps) {
  const [activeRecordType, setActiveRecordType] = useState<LinkableRecordType>(recordType)
  const [activeTab, setActiveTab] = useState<"notes" | "tasks" | "activity">(defaultTab)
  const [pickerOptions, setPickerOptions] = useState<ResolvedRecordSummary[]>([])
  const [pickedId, setPickedId] = useState<string>("")
  const [loadingOptions, setLoadingOptions] = useState(false)

  const [activities, setActivities] = useState<ActivityEventDTO[]>([])
  const [loadingActivity, setLoadingActivity] = useState(false)

  const resolvedRecordId = recordId || pickedId || null
  const resolvedLabel =
    recordLabel ||
    pickerOptions.find((o) => o.recordId === resolvedRecordId)?.title ||
    LINKABLE_RECORD_META[activeRecordType]?.label ||
    activeRecordType

  // recordId dışarıdan verilmemişse o modülün kayıtlarını seçiciye yükle ve ilk kaydı seç
  useEffect(() => {
    if (recordId) return
    let cancelled = false
    setLoadingOptions(true)
    fetch(`/api/notes-tasks/records/picker?type=${encodeURIComponent(activeRecordType)}&take=30`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return
        const items: ResolvedRecordSummary[] = Array.isArray(json?.data) ? json.data : []
        setPickerOptions(items)
        if (items.length > 0) {
          setPickedId((prev) => (items.some((x) => x.recordId === prev) ? prev : items[0].recordId))
        } else {
          setPickedId("")
        }
      })
      .catch(() => {
        if (!cancelled) setPickerOptions([])
      })
      .finally(() => {
        if (!cancelled) setLoadingOptions(false)
      })
    return () => {
      cancelled = true
    }
  }, [activeRecordType, recordId])

  // Aktif kaydı sayfa bağlam köprüsüne yayınla (Hızlı Çekmece otomatik bağlam için)
  useEffect(() => {
    if (!resolvedRecordId) return
    publishActiveRecordContext({
      recordType: activeRecordType,
      recordId: resolvedRecordId,
      recordLabel: resolvedLabel,
      pathname: typeof window !== "undefined" ? window.location.pathname : undefined,
    })
    return () => {
      publishActiveRecordContext(null)
    }
  }, [activeRecordType, resolvedRecordId, resolvedLabel])

  // Etkinlik akışını yükle
  const loadActivities = useCallback(async () => {
    if (!resolvedRecordId) {
      setActivities([])
      return
    }
    setLoadingActivity(true)
    try {
      const qs = new URLSearchParams({
        recordType: activeRecordType,
        recordId: resolvedRecordId,
        take: "40",
      })
      const res = await fetch(`/api/notes-tasks/activity?${qs.toString()}`)
      if (res.ok) {
        const json = await res.json()
        setActivities(Array.isArray(json?.data) ? json.data : [])
      }
    } finally {
      setLoadingActivity(false)
    }
  }, [activeRecordType, resolvedRecordId])

  useEffect(() => {
    if (activeTab === "activity") {
      loadActivities()
    }
  }, [activeTab, loadActivities])

  const typeLabel = LINKABLE_RECORD_META[activeRecordType]?.label || activeRecordType

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)] overflow-hidden">
      {/* Üst Başlık + Kayıt Seçici (yalnızca modül düzeyi görünümde) + Sekmeler */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--page)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-xs">
            {[
              { k: "notes" as const, label: "Notlar", Icon: FileText },
              { k: "tasks" as const, label: "Görevler", Icon: CheckSquare },
              { k: "activity" as const, label: "Etkinlik", Icon: ActivityIcon },
            ].map(({ k, label, Icon }) => (
              <button
                key={k}
                type="button"
                onClick={() => setActiveTab(k)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 font-semibold transition-colors ${
                  activeTab === k
                    ? "bg-[var(--brand)] text-white"
                    : "text-[var(--text-2)] hover:bg-[var(--muted-bg)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {secondaryRecordType && !recordId && (
            <div className="inline-flex rounded-lg border border-[var(--line)] bg-[var(--bg)] p-0.5 text-[11px]">
              {[recordType, secondaryRecordType].map((rt) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => setActiveRecordType(rt)}
                  className={`rounded px-2 py-1 font-semibold ${
                    activeRecordType === rt
                      ? "bg-[var(--brand-soft)] text-[var(--brand)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {LINKABLE_RECORD_META[rt]?.label || rt}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Modül sayfasındayken kayıt seçici */}
        {!recordId ? (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">{typeLabel}:</span>
            <select
              value={pickedId}
              onChange={(e) => setPickedId(e.target.value)}
              disabled={loadingOptions || pickerOptions.length === 0}
              aria-label="Bağlam kaydı seç"
              className="max-w-72 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)]"
            >
              {pickerOptions.length === 0 ? (
                <option value="">{loadingOptions ? "Yükleniyor…" : "Kayıt bulunamadı"}</option>
              ) : (
                pickerOptions.map((item) => (
                  <option key={item.recordId} value={item.recordId}>
                    {item.code ? `${item.code} — ` : ""}
                    {item.title}
                  </option>
                ))
              )}
            </select>
          </div>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">
            {typeLabel}: <strong className="text-[var(--text)]">{resolvedLabel}</strong>
          </span>
        )}
      </div>

      {/* Sekme İçeriği */}
      <div className="p-4">
        {!resolvedRecordId ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Not, görev ve etkinlik geçmişini görmek için bir {typeLabel.toLowerCase()} kaydı seçin.
          </div>
        ) : activeTab === "notes" ? (
          <RecordNotesPanel
            recordType={activeRecordType}
            recordId={resolvedRecordId}
            recordTitle={resolvedLabel}
            compact={compact}
          />
        ) : activeTab === "tasks" ? (
          <RecordTasksPanel
            recordType={activeRecordType}
            recordId={resolvedRecordId}
            recordTitle={resolvedLabel}
            compact={compact}
          />
        ) : (
          /* Etkinlik Kronolojisi */
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--text)]">
                Kayıt Etkinlik Akışı ({activities.length})
              </span>
              <button
                type="button"
                onClick={loadActivities}
                className="text-[11px] font-semibold text-[var(--brand)] hover:underline"
              >
                Yenile
              </button>
            </div>
            {loadingActivity ? (
              <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                Etkinlik akışı yükleniyor…
              </div>
            ) : activities.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--line)] py-8 text-center text-xs text-[var(--text-muted)]">
                Bu kayıt için henüz etkinlik akışı kaydı yok.
              </div>
            ) : (
              <ol className="relative space-y-3 border-l-2 border-[var(--line-soft)] pl-4">
                {activities.map((ev) => (
                  <li key={ev.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg)] bg-[var(--brand)]" />
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand)]">
                        {EVENT_TYPE_TR[ev.eventType] || ev.eventType}
                      </span>
                      <span className="font-semibold text-[var(--text)]">{ev.title}</span>
                    </div>
                    {ev.summary && (
                      <p className="mt-0.5 text-[11px] text-[var(--text-2)]">{ev.summary}</p>
                    )}
                    <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {ev.actorName || "Sistem"} · {ev.createdAt.slice(0, 16).replace("T", " ")}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
