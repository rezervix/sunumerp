"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Webhook,
} from "lucide-react"
import { toast } from "sonner"
import type { CalendarCategoryDTO } from "@/lib/calendar/pure/types"
import type { CalendarExternalCapabilities } from "@/lib/calendar/providers/adapters"
import {
  AUTO_SYNC_MODULES_CATALOG,
  CALENDAR_WEBHOOK_EVENTS,
  type CalendarSyncConfigDTO,
  type CalendarSyncModuleKey,
  type CalendarWebhookDeliveryLogDTO,
  type CalendarWebhookEventType,
  type CalendarWebhookSubscriptionDTO,
} from "@/lib/calendar/pure/part2Types"

export function CalendarAutoSyncAdminTab({
  branchId,
  categories,
}: {
  branchId: string
  categories: CalendarCategoryDTO[]
}) {
  const [configs, setConfigs] = useState<CalendarSyncConfigDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [syncingNow, setSyncingNow] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/calendar/sync?branchId=${encodeURIComponent(branchId)}`)
      if (res.ok) setConfigs((await res.json()).items || [])
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    load()
  }, [load])

  const updateRow = async (
    mod: CalendarSyncModuleKey,
    patch: Partial<{ enabled: boolean; allowWriteBack: boolean; categoryId: string | null }>
  ) => {
    const cur = configs.find((c) => c.sourceModule === mod)
    if (!cur) return
    const next = { ...cur, ...patch }
    setConfigs((prev) => prev.map((c) => (c.sourceModule === mod ? next : c)))
    const res = await fetch("/api/calendar/sync", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        sourceModule: mod,
        enabled: next.enabled,
        allowWriteBack: next.allowWriteBack,
        categoryId: next.categoryId,
      }),
    })
    if (res.ok) toast.success("Senkron ayarı güncellendi.")
    else toast.error("Ayar kaydedilemedi.")
  }

  const runSyncNow = async () => {
    setSyncingNow(true)
    try {
      const res = await fetch("/api/calendar/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ branchId }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        const r = json.report || { created: 0, updated: 0, removed: 0 }
        toast.success(`Senkron tamamlandı: ${r.created} yeni, ${r.updated} güncel, ${r.removed} kaldırılan.`)
      } else {
        toast.error(json.error || "Senkron başarısız.")
      }
    } finally {
      setSyncingNow(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-8 text-xs text-[var(--text-muted)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        Modül senkron ayarları yükleniyor...
      </div>
    )
  }

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/50 p-3">
        <div className="text-[var(--text-2)]">
          Hangi ERP modüllerinin tarih kayıtlarının takvime otomatik yansıtılacağını seçin.
          Takvimden kaynağa geri yazma varsayılan <strong>salt okunurdur</strong>; yalnızca güvenli
          beyaz listedeki modüllerde açılabilir.
        </div>
        <button
          type="button"
          disabled={syncingNow}
          onClick={runSyncNow}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-2 font-semibold text-white disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncingNow ? "animate-spin" : ""}`} />
          Şimdi Senkronla
        </button>
      </div>

      <div className="space-y-1.5">
        {AUTO_SYNC_MODULES_CATALOG.map((meta) => {
          const cfg = configs.find((c) => c.sourceModule === meta.key) || {
            branchId,
            sourceModule: meta.key,
            enabled: true,
            allowWriteBack: false,
            categoryId: null,
          }
          return (
            <div
              key={meta.key}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[var(--text)]">{meta.label}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{meta.description}</div>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={cfg.categoryId || ""}
                  onChange={(e) => updateRow(meta.key, { categoryId: e.target.value || null })}
                  className="rounded-lg border border-[var(--line)] bg-[var(--page)] px-2 py-1 text-[11px]"
                >
                  <option value="">Varsayılan Kategori</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium">
                  <input
                    type="checkbox"
                    checked={cfg.enabled}
                    onChange={(e) => updateRow(meta.key, { enabled: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                  />
                  Yansıt
                </label>
                {meta.supportsWriteBack ? (
                  <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[var(--brand)]">
                    <input
                      type="checkbox"
                      checked={cfg.allowWriteBack}
                      onChange={(e) => updateRow(meta.key, { allowWriteBack: e.target.checked })}
                      className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                    />
                    Geri Yazma İzni
                  </label>
                ) : (
                  <span className="rounded bg-[var(--muted-bg)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]">
                    Salt Okunur
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function CalendarWebhooksAdminTab({ branchId }: { branchId: string }) {
  const [subs, setSubs] = useState<CalendarWebhookSubscriptionDTO[]>([])
  const [logs, setLogs] = useState<CalendarWebhookDeliveryLogDTO[]>([])
  const [loading, setLoading] = useState(true)
  const [name, setName] = useState("")
  const [url, setUrl] = useState("")
  const [selectedEvents, setSelectedEvents] = useState<CalendarWebhookEventType[]>([
    "CalendarEventCreated",
    "CalendarEventUpdated",
    "CalendarEventCancelled",
  ])
  const [lastCreatedSecret, setLastCreatedSecret] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/calendar/webhooks?branchId=${encodeURIComponent(branchId)}`)
      if (res.ok) {
        const j = await res.json()
        setSubs(j.subscriptions || [])
        setLogs(j.recentLogs || [])
      }
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    load()
  }, [load])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !url.trim() || selectedEvents.length === 0) return
    const res = await fetch("/api/calendar/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, name: name.trim(), url: url.trim(), events: selectedEvents }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || "Webhook eklenemedi.")
      return
    }
    setLastCreatedSecret(json.plainSecret || null)
    setName("")
    setUrl("")
    toast.success("HMAC imzalı webhook aboneliği oluşturuldu.")
    load()
  }

  const handleRetry = async (logId: string) => {
    const res = await fetch("/api/calendar/webhooks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ branchId, action: "retry", logId }),
    })
    if (res.ok) {
      toast.success("Teslimat yeniden denendi.")
      load()
    } else {
      toast.error("Yeniden deneme başarısız.")
    }
  }

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/calendar/webhooks?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Webhook aboneliği kaldırıldı.")
      load()
    }
  }

  return (
    <div className="space-y-4 text-xs">
      <form
        onSubmit={handleCreate}
        className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5"
      >
        <div className="flex items-center gap-1.5 font-semibold text-[var(--text)]">
          <Webhook className="h-4 w-4 text-[var(--brand)]" />
          Yeni HMAC-SHA256 İmzalı Webhook Aboneliği
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Abonelik adı (ör. CRM Otomasyon Alıcısı)"
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5"
          />
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://ornek-sistem.example.com/webhooks/takvim"
            className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {CALENDAR_WEBHOOK_EVENTS.map((ev) => {
            const active = selectedEvents.includes(ev.type)
            return (
              <button
                key={ev.type}
                type="button"
                onClick={() =>
                  setSelectedEvents((prev) =>
                    prev.includes(ev.type) ? prev.filter((x) => x !== ev.type) : [...prev, ev.type]
                  )
                }
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  active
                    ? "border-[var(--brand)] bg-[var(--brand)] text-white"
                    : "border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)]"
                }`}
              >
                {ev.label}
              </button>
            )
          })}
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          Abonelik Oluştur
        </button>

        {lastCreatedSecret && (
          <div className="rounded-lg border border-[var(--ok)] bg-[var(--ok-soft)] p-2.5 text-[11px] text-[var(--ok)]">
            <strong>Gizli İmza Anahtarı (yalnızca şimdi gösterilir):</strong>{" "}
            <code className="font-mono">{lastCreatedSecret}</code>
          </div>
        )}
      </form>

      {loading ? (
        <div className="py-4 text-[var(--text-muted)]">Yükleniyor...</div>
      ) : (
        <>
          <div className="space-y-1.5">
            <div className="font-semibold text-[var(--text)]">Abonelikler ({subs.length})</div>
            {subs.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[var(--text)]">{s.name}</div>
                  <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                    {s.url} · Anahtar: {s.secretMasked}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {s.events.map((e) => (
                      <span key={e} className="rounded bg-[var(--brand-soft)] px-1.5 py-0.5 text-[10px] text-[var(--brand)]">
                        {e}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(s.id)}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="font-semibold text-[var(--text)]">Son Teslimat Günlüğü ({logs.length})</div>
            {logs.slice(0, 12).map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2 text-[11px]"
              >
                <div className="min-w-0">
                  <span
                    className={`mr-1.5 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      l.status === "success"
                        ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                        : "bg-[var(--bad-soft)] text-[var(--bad)]"
                    }`}
                  >
                    {l.status === "success" ? `HTTP ${l.httpStatus || 200}` : l.errorMessage || "Hata"}
                  </span>
                  <strong className="text-[var(--text)]">{l.eventType}</strong> · Deneme #{l.attempt} ·{" "}
                  <span className="text-[var(--text-muted)]">
                    {new Date(l.deliveredAt).toLocaleString("tr-TR")}
                  </span>
                </div>
                {l.status !== "success" && (
                  <button
                    type="button"
                    onClick={() => handleRetry(l.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-[10px] font-semibold text-[var(--brand)]"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Yeniden Dene
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function CalendarExternalProvidersAdminTab({
  capabilities,
  emailConfigured,
}: {
  capabilities: CalendarExternalCapabilities
  emailConfigured: boolean
}) {
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl border border-[var(--brand-line)] bg-[var(--brand-soft)]/50 p-3 text-[var(--text-2)]">
        <div className="flex items-start gap-2">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
          <div>
            Harici iki yönlü senkron ve video konferans bağlantıları sunucu ortam değişkenleriyle
            yapılandırıldığında etkinleşir. Hesap/anahtar tanımlı olmadan da <strong>ICS Abonelik</strong>{" "}
            ve <strong>ICS İçe/Dışa Aktarma</strong> üzerinden Google Takvim, Outlook ve mobil takvimlerle
            tek yönlü uyumluluk doğrudan çalışır.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {[
          ...capabilities.calendarSync.map((p) => ({
            group: "Harici Takvim Senkronu",
            name: p.displayName,
            configured: p.configured,
          })),
          ...capabilities.videoProviders.map((p) => ({
            group: "Video Konferans",
            name: p.displayName,
            configured: p.configured,
          })),
          { group: "Bildirim Kanalı", name: "E-posta (SMTP / Resend)", configured: emailConfigured },
          { group: "Bildirim Kanalı", name: capabilities.sms.displayName, configured: capabilities.sms.configured },
        ].map((item) => (
          <div
            key={`${item.group}-${item.name}`}
            className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
          >
            <div>
              <div className="text-[10px] text-[var(--text-muted)]">{item.group}</div>
              <div className="font-semibold text-[var(--text)]">{item.name}</div>
            </div>
            {item.configured ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ok-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ok)]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Yapılandırıldı
              </span>
            ) : (
              <span className="rounded-full bg-[var(--muted-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                Ortam anahtarı yok
              </span>
            )}
          </div>
        ))}
      </div>

      <div className="text-[11px] text-[var(--text-muted)]">
        <ExternalLink className="mr-1 inline h-3 w-3" />
        Video toplantı bağlantısı alanı harici sağlayıcı olmadan serbest URL olarak kullanılabilir.
      </div>
    </div>
  )
}
