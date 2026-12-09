"use client"

import React, { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import {
  Calendar,
  Check,
  Clock,
  Download,
  HelpCircle,
  Loader2,
  MapPin,
  Video,
  X,
} from "lucide-react"
import { formatLongDateTr, formatTimeRangeInTimezone, getYmdInTimezone } from "@/lib/calendar/pure/timezone"

interface PublicInviteData {
  attendeeId: string
  displayName: string
  email: string | null
  role: string
  responseStatus: "needs_action" | "accepted" | "declined" | "tentative"
  comment: string | null
  proposedStartDate: string | null
  proposedEndDate: string | null
  proposedNote: string | null
  event: {
    id: string
    title: string
    startDate: string
    endDate: string
    allDay: boolean
    timezone: string
    location: string | null
    videoUrl: string | null
    status: string
    version: number
  }
}

export default function PublicCalendarRsvpPage() {
  const params = useParams<{ token: string }>()
  const token = params?.token || ""

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [invite, setInvite] = useState<PublicInviteData | null>(null)

  const [comment, setComment] = useState("")
  const [showPropose, setShowPropose] = useState(false)
  const [proposeDate, setProposeDate] = useState("")
  const [proposeStartHm, setProposeStartHm] = useState("10:00")
  const [proposeEndHm, setProposeEndHm] = useState("11:00")
  const [proposeNote, setProposeNote] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    setLoading(true)
    fetch(`/api/calendar/rsvp/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const json = await res.json().catch(() => ({}))
        if (!active) return
        if (!res.ok) {
          setError(json.error || "Davet yüklenemedi.")
          return
        }
        setInvite(json.invite)
        setComment(json.invite.comment || "")
        const ymd = getYmdInTimezone(json.invite.event.startDate, json.invite.event.timezone)
        setProposeDate(ymd)
      })
      .catch(() => {
        if (active) setError("Sunucuya bağlanılamadı.")
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [token])

  const submitResponse = async (status: "accepted" | "declined" | "tentative") => {
    setSubmitting(true)
    setSavedMsg(null)
    try {
      const payload: Record<string, any> = {
        responseStatus: status,
        comment: comment.trim() || null,
      }
      if (showPropose && proposeDate) {
        payload.proposedStartDate = new Date(`${proposeDate}T${proposeStartHm}:00`).toISOString()
        payload.proposedEndDate = new Date(`${proposeDate}T${proposeEndHm}:00`).toISOString()
        payload.proposedNote = proposeNote.trim() || null
      }
      const res = await fetch(`/api/calendar/rsvp/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error || "Yanıtınız kaydedilemedi.")
        return
      }
      setInvite((prev) => (prev ? { ...prev, responseStatus: status } : prev))
      setSavedMsg("Yanıtınız başarıyla kaydedildi ve etkinlik sahibine iletildi.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--page)] p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] shadow-[var(--shadow-modal)]">
        <div className="border-b border-[var(--line)] bg-[var(--brand-soft)] px-6 py-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--brand)]">
            <Calendar className="h-4 w-4" />
            Sunum ERP — Takvim Daveti
          </div>
        </div>

        <div className="p-6">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--brand)]" />
              Davet bilgileri yükleniyor...
            </div>
          ) : error || !invite ? (
            <div className="rounded-xl border border-[var(--bad)] bg-[var(--bad-soft)] p-4 text-center text-xs text-[var(--bad)]">
              {error || "Davet bulunamadı."}
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div>
                <h1 className="text-lg font-bold text-[var(--text)]">{invite.event.title}</h1>
                <p className="mt-1 text-[var(--text-muted)]">
                  Davetli: <strong className="text-[var(--text)]">{invite.displayName}</strong>
                  {invite.email ? ` (${invite.email})` : ""} · Sürüm v{invite.event.version}
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3.5 text-[var(--text-2)]">
                <div className="flex items-center gap-2 font-semibold text-[var(--text)]">
                  <Clock className="h-4 w-4 text-[var(--brand)]" />
                  <span>
                    {formatLongDateTr(getYmdInTimezone(invite.event.startDate, invite.event.timezone))} ·{" "}
                    {formatTimeRangeInTimezone(
                      invite.event.startDate,
                      invite.event.endDate,
                      invite.event.timezone,
                      invite.event.allDay
                    )}
                  </span>
                </div>
                {invite.event.location && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[var(--text-muted)]" />
                    <span>{invite.event.location}</span>
                  </div>
                )}
                {invite.event.videoUrl && (
                  <div className="flex items-center gap-2">
                    <Video className="h-4 w-4 text-[var(--brand)]" />
                    <a
                      href={invite.event.videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--brand)] underline"
                    >
                      Toplantı Bağlantısı
                    </a>
                  </div>
                )}
                <div className="pt-1">
                  <a
                    href={`/api/calendar/rsvp/${encodeURIComponent(token)}?download=ics`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--brand)] hover:bg-[var(--brand-soft)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Takvime Ekle (.ics indir)
                  </a>
                </div>
              </div>

              {savedMsg && (
                <div className="rounded-xl border border-[var(--ok)] bg-[var(--ok-soft)] p-3 font-semibold text-[var(--ok)]">
                  {savedMsg}
                </div>
              )}

              <div>
                <label className="mb-1 block font-semibold text-[var(--text)]">Notunuz (Opsiyonel)</label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Katılım notu veya açıklama..."
                  className="w-full rounded-xl border border-[var(--line)] bg-[var(--page)] px-3 py-2 text-xs text-[var(--text)] outline-none focus:border-[var(--brand)]"
                />
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowPropose((v) => !v)}
                  className="text-xs font-semibold text-[var(--brand)] hover:underline"
                >
                  {showPropose ? "Yeni zaman önerisini gizle" : "+ Yeni zaman öner"}
                </button>
                {showPropose && (
                  <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl border border-[var(--line)] bg-[var(--page)] p-3">
                    <input
                      type="date"
                      value={proposeDate}
                      onChange={(e) => setProposeDate(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs"
                    />
                    <input
                      type="time"
                      value={proposeStartHm}
                      onChange={(e) => setProposeStartHm(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs"
                    />
                    <input
                      type="time"
                      value={proposeEndHm}
                      onChange={(e) => setProposeEndHm(e.target.value)}
                      className="rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={proposeNote}
                      onChange={(e) => setProposeNote(e.target.value)}
                      placeholder="Öneri notu..."
                      className="col-span-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitResponse("accepted")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold transition-colors ${
                    invite.responseStatus === "accepted"
                      ? "border-[var(--ok)] bg-[var(--ok-fill)] text-white"
                      : "border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)] hover:opacity-90"
                  }`}
                >
                  <Check className="h-4 w-4" />
                  Kabul Et
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitResponse("tentative")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold transition-colors ${
                    invite.responseStatus === "tentative"
                      ? "border-[var(--warn)] bg-[var(--warn-fill)] text-white"
                      : "border-[var(--warn-fill)] bg-[var(--warn-soft)] text-[var(--warn)] hover:opacity-90"
                  }`}
                >
                  <HelpCircle className="h-4 w-4" />
                  Belki
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => submitResponse("declined")}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 font-semibold transition-colors ${
                    invite.responseStatus === "declined"
                      ? "border-[var(--bad)] bg-[var(--bad-fill)] text-white"
                      : "border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)] hover:opacity-90"
                  }`}
                >
                  <X className="h-4 w-4" />
                  Reddet
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
