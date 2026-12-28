"use client"

import React, { useCallback, useEffect, useState } from "react"
import {
  Check,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import type {
  CalendarCategoryDTO,
  CalendarColorKey,
  CalendarResourceDTO,
  CalendarUserSummary,
} from "@/lib/calendar/pure/types"
import {
  CALENDAR_SHARE_LEVEL_META,
  type CalendarApprovalRuleDTO,
  type CalendarApprovalRuleType,
  type CalendarShareDTO,
  type CalendarShareLevel,
  type CalendarShareTargetType,
} from "@/lib/calendar/pure/part2Types"
import { CALENDAR_COLOR_LIST } from "@/lib/calendar/pure/palette"
import { getDotStyle } from "./CalendarIcon"

interface CalendarSharingAndApprovalsModalProps {
  open: boolean
  initialTab?: "shares" | "approvals" | "rules"
  branchId: string
  actorUserId: string
  isAdmin: boolean
  users: CalendarUserSummary[]
  resources: CalendarResourceDTO[]
  categories: CalendarCategoryDTO[]
  onClose: () => void
  onChanged: () => void
}

export function CalendarSharingAndApprovalsModal({
  open,
  initialTab = "shares",
  branchId,
  actorUserId,
  isAdmin,
  users,
  resources,
  categories,
  onClose,
  onChanged,
}: CalendarSharingAndApprovalsModalProps) {
  const [tab, setTab] = useState<"shares" | "approvals" | "rules">(initialTab)
  const [loading, setLoading] = useState(false)
  const [shares, setShares] = useState<CalendarShareDTO[]>([])
  const [pending, setPending] = useState<any[]>([])
  const [rules, setRules] = useState<CalendarApprovalRuleDTO[]>([])

  // Yeni paylaşım formu
  const [ownerUserId, setOwnerUserId] = useState(actorUserId)
  const [targetType, setTargetType] = useState<CalendarShareTargetType>("user")
  const [targetUserId, setTargetUserId] = useState("")
  const [targetDepartment, setTargetDepartment] = useState("")
  const [targetRoleName, setTargetRoleName] = useState("")
  const [level, setLevel] = useState<CalendarShareLevel>("view_details")
  const [canViewPrivate, setCanViewPrivate] = useState(false)
  const [isAssistant, setIsAssistant] = useState(false)
  const [displayColorKey, setDisplayColorKey] = useState<CalendarColorKey>("sky")

  // Yeni onay kuralı formu
  const [ruleName, setRuleName] = useState("")
  const [ruleType, setRuleType] = useState<CalendarApprovalRuleType>("resource")
  const [ruleTargetResourceId, setRuleTargetResourceId] = useState("")
  const [ruleTargetOwnerId, setRuleTargetOwnerId] = useState("")
  const [ruleTargetCategoryId, setRuleTargetCategoryId] = useState("")
  const [ruleApproverId, setRuleApproverId] = useState(actorUserId)
  const [decisionNote, setDecisionNote] = useState("")

  const departments = Array.from(new Set(users.map((u) => u.department).filter((x): x is string => Boolean(x))))

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [sRes, aRes] = await Promise.all([
        fetch(`/api/calendar/shares?branchId=${encodeURIComponent(branchId)}`),
        fetch(`/api/calendar/approvals?branchId=${encodeURIComponent(branchId)}`),
      ])
      if (sRes.ok) {
        const sj = await sRes.json()
        setShares(sj.items || [])
      }
      if (aRes.ok) {
        const aj = await aRes.json()
        setPending(aj.pending || [])
        setRules(aj.rules || [])
      }
    } finally {
      setLoading(false)
    }
  }, [branchId])

  useEffect(() => {
    if (open) {
      setTab(initialTab)
      loadData()
    }
  }, [open, initialTab, loadData])

  if (!open) return null

  const handleCreateShare = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await fetch("/api/calendar/shares", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        branchId,
        ownerUserId: isAdmin ? ownerUserId : actorUserId,
        targetType,
        targetUserId: targetType === "user" ? targetUserId || null : null,
        targetDepartment: targetType === "department" ? targetDepartment || null : null,
        targetRoleName: targetType === "role" ? targetRoleName || null : null,
        level,
        canViewPrivate: level === "delegate" ? canViewPrivate : false,
        isAssistant,
        displayColorKey,
      }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || "Paylaşım eklenemedi.")
      return
    }
    toast.success("Takvim paylaşımı / delegasyonu kaydedildi.")
    setTargetUserId("")
    loadData()
    onChanged()
  }

  const handleDeleteShare = async (id: string) => {
    const res = await fetch(`/api/calendar/shares?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Paylaşım kaldırıldı.")
      loadData()
      onChanged()
    }
  }

  const handleDecide = async (eventId: string, decision: "approve" | "reject") => {
    const res = await fetch("/api/calendar/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "decide", eventId, decision, note: decisionNote.trim() || null }),
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || "Onay işlemi başarısız.")
      return
    }
    toast.success(decision === "approve" ? "Talep onaylandı." : "Talep reddedildi.")
    setDecisionNote("")
    loadData()
    onChanged()
  }

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ruleName.trim()) return
    const res = await fetch("/api/calendar/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "rule",
        branchId,
        name: ruleName.trim(),
        ruleType,
        targetOwnerId: ruleType === "owner_non_delegate" ? ruleTargetOwnerId || null : null,
        targetResourceId: ruleType === "resource" ? ruleTargetResourceId || null : null,
        targetCategoryId: ruleType === "category" ? ruleTargetCategoryId || null : null,
        approverUserId: ruleApproverId || actorUserId,
      }),
    })
    if (res.ok) {
      toast.success("Onay kuralı eklendi.")
      setRuleName("")
      loadData()
      onChanged()
    } else {
      toast.error((await res.json().catch(() => ({}))).error || "Kural eklenemedi.")
    }
  }

  const handleDeleteRule = async (id: string) => {
    const res = await fetch(`/api/calendar/approvals?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    if (res.ok) {
      toast.success("Onay kuralı silindi.")
      loadData()
      onChanged()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--navy)]/40 backdrop-blur-xs" onClick={onClose} />
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--page)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--brand)]" />
            <h2 className="text-sm font-bold text-[var(--text)]">
              Takvim Paylaşımı, Delegasyon ve Onay Yönetimi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--muted-bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex border-b border-[var(--line)] bg-[var(--page)]/50 px-5 pt-2 text-xs">
          <button
            type="button"
            onClick={() => setTab("shares")}
            className={`mr-1 inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold ${
              tab === "shares"
                ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                : "border-transparent text-[var(--text-2)]"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Paylaşım & Delegasyon ({shares.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("approvals")}
            className={`mr-1 inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold ${
              tab === "approvals"
                ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                : "border-transparent text-[var(--text-2)]"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Bekleyen Onaylar ({pending.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab("rules")}
              className={`inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 font-semibold ${
                tab === "rules"
                  ? "border-[var(--brand)] bg-[var(--bg)] text-[var(--brand)]"
                  : "border-transparent text-[var(--text-2)]"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Onay Kuralları ({rules.length})
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-xs">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Yükleniyor...
            </div>
          ) : tab === "shares" ? (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateShare}
                className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5"
              >
                <div className="font-semibold text-[var(--text)]">
                  Yeni Paylaşım / Yönetici–Asistan Delegasyonu
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {isAdmin && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Takvim Sahibi</label>
                      <select
                        value={ownerUserId}
                        onChange={(e) => setOwnerUserId(e.target.value)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                      >
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Hedef Türü</label>
                    <select
                      value={targetType}
                      onChange={(e) => setTargetType(e.target.value as CalendarShareTargetType)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      <option value="user">Kişi</option>
                      <option value="department">Departman / Ekip</option>
                      <option value="role">Rol</option>
                    </select>
                  </div>

                  {targetType === "user" && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Paylaşılacak Kişi</label>
                      <select
                        required
                        value={targetUserId}
                        onChange={(e) => setTargetUserId(e.target.value)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                      >
                        <option value="">Seçin...</option>
                        {users.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} {u.department ? `(${u.department})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {targetType === "department" && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Departman / Ekip</label>
                      <select
                        required
                        value={targetDepartment}
                        onChange={(e) => setTargetDepartment(e.target.value)}
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                      >
                        <option value="">Seçin...</option>
                        {departments.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {targetType === "role" && (
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Rol Adı</label>
                      <input
                        type="text"
                        required
                        value={targetRoleName}
                        onChange={(e) => setTargetRoleName(e.target.value)}
                        placeholder="Örn: Şube Müdürü"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Yetki Seviyesi</label>
                    <select
                      value={level}
                      onChange={(e) => setLevel(e.target.value as CalendarShareLevel)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      {(Object.keys(CALENDAR_SHARE_LEVEL_META) as CalendarShareLevel[]).map((lv) => (
                        <option key={lv} value={lv}>
                          {CALENDAR_SHARE_LEVEL_META[lv].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Takvim Rengi</label>
                    <select
                      value={displayColorKey}
                      onChange={(e) => setDisplayColorKey(e.target.value as CalendarColorKey)}
                      className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      {CALENDAR_COLOR_LIST.map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text-2)]">
                    <input
                      type="checkbox"
                      checked={isAssistant}
                      onChange={(e) => setIsAssistant(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                    />
                    Yönetici Asistanı ilişkisi olarak işaretle
                  </label>
                  {level === "delegate" && (
                    <label className="flex cursor-pointer items-center gap-1.5 text-[var(--text-2)]">
                      <input
                        type="checkbox"
                        checked={canViewPrivate}
                        onChange={(e) => setCanViewPrivate(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[var(--brand)]"
                      />
                      Özel etkinliklerin detaylarını görebilsin
                    </label>
                  )}
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-2 font-semibold text-white hover:bg-[var(--brand-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Paylaşımı Ekle
                </button>
              </form>

              <div className="space-y-2">
                {shares.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-semibold text-[var(--text)]">
                        <span className="h-2.5 w-2.5 rounded-full" style={getDotStyle(s.displayColorKey)} />
                        <span>{s.ownerName}</span>
                        <span className="text-[var(--text-muted)]">→</span>
                        <span>{s.targetUserName || s.targetDepartment || s.targetRoleName}</span>
                        <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[10px] text-[var(--brand)]">
                          {CALENDAR_SHARE_LEVEL_META[s.level]?.label}
                        </span>
                        {s.isAssistant && (
                          <span className="rounded-full bg-[var(--ok-soft)] px-2 py-0.5 text-[10px] text-[var(--ok)]">
                            Asistan
                          </span>
                        )}
                        {s.canViewPrivate && (
                          <span className="rounded-full bg-[var(--warn-soft)] px-2 py-0.5 text-[10px] text-[var(--warn)]">
                            Özel Görür
                          </span>
                        )}
                      </div>
                    </div>
                    {(s.ownerUserId === actorUserId || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteShare(s.id)}
                        className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                {shares.length === 0 && (
                  <p className="py-4 text-center text-[var(--text-muted)]">Henüz paylaşım kaydı yok.</p>
                )}
              </div>
            </div>
          ) : tab === "approvals" ? (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                  Karar Notu (Opsiyonel)
                </label>
                <input
                  type="text"
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                  placeholder="Onay veya ret açıklaması..."
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-1.5 text-xs"
                />
              </div>

              {pending.map((item) => (
                <div
                  key={item.id}
                  className="space-y-2 rounded-xl border border-[var(--warn-fill)] bg-[var(--warn-soft)]/50 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[var(--text)]">{item.title}</div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-2)]">
                        Talep Eden: <strong>{item.requestedByName}</strong> · Takvim:{" "}
                        <strong>{item.ownerName}</strong>
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {item.startDate.slice(0, 16).replace("T", " ")}
                        {item.resourceNames?.length > 0 ? ` · Kaynaklar: ${item.resourceNames.join(", ")}` : ""}
                      </div>
                      {item.approvalNote && (
                        <div className="mt-0.5 text-[11px] text-[var(--warn)]">{item.approvalNote}</div>
                      )}
                    </div>
                    {item.canDecide && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDecide(item.id, "approve")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--ok-fill)] px-3 py-1.5 font-semibold text-white"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Onayla
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecide(item.id, "reject")}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--bad-fill)] px-3 py-1.5 font-semibold text-white"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Reddet
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {pending.length === 0 && (
                <p className="py-8 text-center text-[var(--text-muted)]">
                  Onay bekleyen etkinlik veya kaynak rezervasyonu bulunmuyor.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <form
                onSubmit={handleCreateRule}
                className="space-y-3 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5"
              >
                <div className="font-semibold text-[var(--text)]">Yeni Onay Kuralı</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="Kural adı (ör. Yönetim Kurulu Salonu Onayı)"
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                  />
                  <select
                    value={ruleType}
                    onChange={(e) => setRuleType(e.target.value as CalendarApprovalRuleType)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                  >
                    <option value="resource">Belirli Kaynak / Oda Rezervasyonu</option>
                    <option value="owner_non_delegate">Yönetici Takvimine Asistan Dışı Ekleme</option>
                    <option value="category">Belirli Kategori Etkinliği</option>
                  </select>

                  {ruleType === "resource" && (
                    <select
                      value={ruleTargetResourceId}
                      onChange={(e) => setRuleTargetResourceId(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      <option value="">Kaynak seçin...</option>
                      {resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {ruleType === "owner_non_delegate" && (
                    <select
                      value={ruleTargetOwnerId}
                      onChange={(e) => setRuleTargetOwnerId(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      <option value="">Hedef yönetici seçin...</option>
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName}
                        </option>
                      ))}
                    </select>
                  )}

                  {ruleType === "category" && (
                    <select
                      value={ruleTargetCategoryId}
                      onChange={(e) => setRuleTargetCategoryId(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                    >
                      <option value="">Kategori seçin...</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={ruleApproverId}
                    onChange={(e) => setRuleApproverId(e.target.value)}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        Onaylayıcı: {u.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--brand)] px-3.5 py-1.5 font-semibold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Kuralı Kaydet
                </button>
              </form>

              <div className="space-y-1.5">
                {rules.map((r) => (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
                  >
                    <div>
                      <div className="font-semibold text-[var(--text)]">{r.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Tür: {r.ruleType}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteRule(r.id)}
                      className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bad-soft)] hover:text-[var(--bad)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
