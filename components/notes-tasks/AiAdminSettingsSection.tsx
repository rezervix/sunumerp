"use client"

/**
 * Yönetici Yapay Zeka Ayarları Bölümü (`AiAdminSettingsSection`)
 *
 * Mevcut `/dashboard/settings` ekranına yeni bir sekme olarak yerleştirilir:
 * - Firma bazlı AI aç/kapat + kullanıcı bazlı kapatma anahtarları
 * - Sağlayıcı adaptörü & model adı (sağlayıcı değişince kod değil ayar değişir)
 * - Günlük kullanıcı kotası & dakikalık oran sınırı
 * - İlk kullanım rıza/bilgilendirme şablonu (hukuki gözden geçirme uyarısıyla)
 * - AI kullanım günlüğü (kim, ne zaman, hangi kayıt/amaç, karakter uzunluğu, maskelenen veri sayısı; ham içerik yok)
 */

import React, { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import type { AiAdminConfigDTO, AiUsageLogDTO } from "@/lib/notes-tasks/types"
import { AlertTriangle, Shield, ZapIcon } from "@/components/tasks-workspace/TaskIcons"

const PURPOSE_LABELS: Record<string, string> = {
  note_summarize: "Not Özetleme",
  note_extract_actions: "Aksiyon Çıkarma",
  nl_create_task: "Doğal Dilde Görev",
  task_suggest: "Öncelik & Sorumlu Önerisi",
  record_context_summary: "Kayıt Bağlam Özeti",
  nl_query: "Doğal Dil Sorgusu",
  meeting_note_assist: "Toplantı Notu Özeti",
}

export function AiAdminSettingsSection() {
  const [config, setConfig] = useState<AiAdminConfigDTO | null>(null)
  const [logs, setLogs] = useState<AiUsageLogDTO[]>([])
  const [users, setUsers] = useState<Array<{ id: string; fullName: string; department: string | null; hasConsent: boolean }>>([])
  const [loading, setLoading] = useState(true)
  const [forbidden, setForbidden] = useState(false)
  const [saving, setSaving] = useState(false)

  // Form alanları
  const [isEnabled, setIsEnabled] = useState(true)
  const [providerName, setProviderName] = useState("gemini")
  const [modelName, setModelName] = useState("gemini-2.5-flash")
  const [dailyQuota, setDailyQuota] = useState("30")
  const [ratePerMin, setRatePerMin] = useState("6")
  const [consentText, setConsentText] = useState("")
  const [consentVersion, setConsentVersion] = useState("v1")
  const [disabledUserIds, setDisabledUserIds] = useState<string[]>([])

  const loadAdmin = useCallback(async () => {
    setLoading(true)
    setForbidden(false)
    try {
      const res = await fetch("/api/notes-tasks/ai/admin")
      if (res.status === 403) {
        setForbidden(true)
        return
      }
      if (!res.ok) return
      const json = await res.json()
      const cfg: AiAdminConfigDTO = json.config
      setConfig(cfg)
      setLogs(Array.isArray(json.logs) ? json.logs : [])
      setUsers(Array.isArray(json.users) ? json.users : [])
      setIsEnabled(cfg.isEnabled)
      setProviderName(cfg.providerName)
      setModelName(cfg.modelName)
      setDailyQuota(String(cfg.dailyQuotaPerUser))
      setRatePerMin(String(cfg.rateLimitPerMinute))
      setConsentText(cfg.consentTextTemplate)
      setConsentVersion(cfg.consentVersion)
      setDisabledUserIds(cfg.userDisabledIds || [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAdmin()
  }, [loadAdmin])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/notes-tasks/ai/admin", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isEnabled,
          providerName,
          modelName,
          dailyQuotaPerUser: Number(dailyQuota),
          rateLimitPerMinute: Number(ratePerMin),
          consentTextTemplate: consentText,
          consentVersion,
          userDisabledIds: disabledUserIds,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json?.error || "AI ayarları kaydedilemedi.")
        return
      }
      toast.success("Yapay zeka ayarları kaydedildi.")
      await loadAdmin()
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <div className="py-10 text-center text-xs text-[var(--text-muted)]">AI ayarları yükleniyor…</div>
  }

  if (forbidden) {
    return (
      <div className="rounded-[var(--radius-card)] border border-[var(--warn)] bg-[var(--warn-soft)] p-5 text-xs text-[var(--warn)]">
        Yapay zeka yönetici ayarlarını düzenlemek için <strong>Otomasyon Yönetimi</strong> yetkisi gereklidir.
      </div>
    )
  }

  return (
    <div className="space-y-5 text-xs">
      {/* Durum Özeti */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--page)] p-4">
        <div className="flex items-center gap-2.5">
          <ZapIcon className="h-5 w-5 text-[var(--brand)]" />
          <div>
            <div className="text-sm font-bold text-[var(--text)]">Notlar & Görevler Yapay Zeka Yardımcıları</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Sağlayıcı anahtarı yalnızca sunucu ortam değişkeninden okunur (koda gömülmez).{" "}
              {config?.hasLiveApiKey
                ? "Canlı sağlayıcı anahtarı tespit edildi."
                : config?.isDemoEnv
                  ? "Anahtar yok — Demo ortamında veritabanındaki örnek çıktılar gösterilir."
                  : "Anahtar yok — Gerçek ortamda AI düğmeleri otomatik gizlenir."}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
              config?.hasLiveApiKey
                ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                : config?.isDemoEnv
                  ? "bg-[var(--warn-soft)] text-[var(--warn)]"
                  : "bg-[var(--muted-bg)] text-[var(--text-muted)]"
            }`}
          >
            {config?.hasLiveApiKey ? "Canlı Sağlayıcı" : config?.isDemoEnv ? "Demo Örnek Modu" : "Anahtar Yok (Gizli)"}
          </span>
        </div>
      </div>

      {/* Yapılandırma Formu */}
      <form onSubmit={handleSave} className="space-y-4 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-5 shadow-[var(--shadow-card)]">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[var(--line-soft)] bg-[var(--page)] p-3">
          <div>
            <div className="font-bold text-[var(--text)]">Firma Geneli Yapay Zeka Yardımcılarını Etkinleştir</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Kapatıldığında tüm kullanıcılar için özetleme, aksiyon çıkarma ve doğal dil sorgu düğmeleri gizlenir.
            </div>
          </div>
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="h-4 w-4 accent-[var(--brand)]"
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-4">
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-2)]">Sağlayıcı Adaptörü</span>
            <select
              value={providerName}
              onChange={(e) => setProviderName(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2"
            >
              <option value="gemini">Google Gemini (Mevcut Altyapı)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-2)]">Model Adı</span>
            <input
              type="text"
              value={modelName}
              onChange={(e) => setModelName(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-2)]">Günlük Kullanıcı Kotası</span>
            <input
              type="number"
              min={1}
              max={500}
              value={dailyQuota}
              onChange={(e) => setDailyQuota(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[var(--text-2)]">Dakikalık Oran Sınırı</span>
            <input
              type="number"
              min={1}
              max={60}
              value={ratePerMin}
              onChange={(e) => setRatePerMin(e.target.value)}
              className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] px-2.5 py-2"
            />
          </label>
        </div>

        {/* Rıza / Bilgilendirme Metni Şablonu + Hukuki Gözden Geçirme Notu */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-2)]">
              <Shield className="h-3.5 w-3.5 text-[var(--brand)]" /> İlk Kullanım Rıza & Bilgilendirme Metni Şablonu
            </span>
            <input
              type="text"
              value={consentVersion}
              onChange={(e) => setConsentVersion(e.target.value)}
              aria-label="Rıza sürüm kodu"
              className="w-20 rounded border border-[var(--line)] bg-[var(--page)] px-2 py-0.5 text-center font-mono text-[11px]"
            />
          </div>
          <textarea
            rows={3}
            value={consentText}
            onChange={(e) => setConsentText(e.target.value)}
            className="w-full rounded-lg border border-[var(--line)] bg-[var(--page)] p-2.5 text-xs text-[var(--text)]"
          />
          <div className="flex items-start gap-1.5 rounded-lg border border-[var(--warn)] bg-[var(--warn-soft)] px-3 py-2 text-[11px] text-[var(--warn)]">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Yönetici Notu:</strong> Bu bilgilendirme ve açık rıza metni örnek şablondur; canlı kullanıma almadan önce kurumunuzun hukuk/KVKK sorumlusu tarafından gözden geçirilmelidir. Sürüm kodunu (ör. v2) değiştirdiğinizde kullanıcıların onayı yeniden alınır.
            </span>
          </div>
        </div>

        {/* Kullanıcı Bazlı Açık/Kapalı Kontrol */}
        <div className="space-y-1.5">
          <div className="font-semibold text-[var(--text-2)]">Kullanıcı Bazlı Erişim ve Rıza Durumu</div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {users
              .filter((u) => u.id !== "local-debug-user")
              .map((u) => {
                const disabled = disabledUserIds.includes(u.id)
                return (
                  <label
                    key={u.id}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--line-soft)] bg-[var(--page)] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text)]">{u.fullName}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {u.department || "Genel"} · Rıza: {u.hasConsent ? "Onaylı" : "Bekliyor"}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={!disabled}
                      onChange={() =>
                        setDisabledUserIds((prev) =>
                          disabled ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                        )
                      }
                      className="accent-[var(--brand)]"
                    />
                  </label>
                )
              })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[var(--brand)] px-4 py-2 font-semibold text-white hover:bg-[var(--brand-hover)] disabled:opacity-50"
          >
            {saving ? "Kaydediliyor…" : "Yapay Zeka Ayarlarını Kaydet"}
          </button>
        </div>
      </form>

      {/* AI Kullanım Günlüğü (Ham İçerik Saklanmaz) */}
      <div className="rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-card)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-4 py-2.5">
          <span className="font-bold text-[var(--text)]">Yapay Zeka Kullanım Günlüğü ({logs.length})</span>
          <span className="text-[10px] text-[var(--text-muted)]">
            Güvenlik gereği yalnızca özet, uzunluk ve maskelenen kişisel veri sayısı saklanır.
          </span>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)]">
              <tr>
                <th className="px-3 py-2">Zaman</th>
                <th className="px-3 py-2">Kullanıcı</th>
                <th className="px-3 py-2">Amaç</th>
                <th className="px-3 py-2">Sağlayıcı</th>
                <th className="px-3 py-2">Girdi/Çıktı</th>
                <th className="px-3 py-2">Maskelenen</th>
                <th className="px-3 py-2">Sonuç</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line-soft)]">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-[var(--page)]">
                  <td className="whitespace-nowrap px-3 py-2 text-[var(--text-muted)]">
                    {l.createdAt.slice(0, 16).replace("T", " ")}
                  </td>
                  <td className="px-3 py-2 font-medium text-[var(--text)]">{l.userName || l.userId}</td>
                  <td className="px-3 py-2">{PURPOSE_LABELS[l.purpose] || l.purpose}</td>
                  <td className="px-3 py-2 text-[var(--text-muted)]">{l.providerName}</td>
                  <td className="px-3 py-2 font-mono">
                    {l.inputLength} / {l.outputLength} kr
                  </td>
                  <td className="px-3 py-2">{l.maskedPiiCount} alan</td>
                  <td className="px-3 py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        l.success
                          ? "bg-[var(--ok-soft)] text-[var(--ok)]"
                          : "bg-[var(--bad-soft)] text-[var(--bad)]"
                      }`}
                    >
                      {l.success ? "Başarılı" : l.errorCode || "Hata"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
