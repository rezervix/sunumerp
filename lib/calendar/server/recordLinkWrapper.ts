/**
 * Takvim Modülü — Kayıt Bağlantı Çözücü Sarmalayıcısı
 *
 * Mevcut `lib/notes-tasks/recordLinkResolver.ts` servisini YENİDEN KULLANIR (kopyalamaz)
 * ve Takvim'in ihtiyaç duyduğu `calculation` (Teklif/Hesaplama) ve `todo` (Görev)
 * kayıt türlerini eklemeli olarak destekler.
 */

import { prisma } from "@/lib/db"
import {
  resolveRecordSummary,
  searchLinkableRecords,
} from "@/lib/notes-tasks/recordLinkResolver"
import { LINKABLE_RECORD_META, isValidLinkableRecordType } from "@/lib/notes-tasks/constants"
import type { CalendarRelatedSummary } from "../pure/types"

export interface CalendarLinkableTypeOption {
  type: string
  label: string
  baseUrl: string
}

export const CALENDAR_EXTRA_RECORD_TYPES: CalendarLinkableTypeOption[] = [
  { type: "calculation", label: "Teklif / Hesaplama", baseUrl: "/dashboard/hesaplama-araci" },
  { type: "todo", label: "Görev / Yapılacak", baseUrl: "/dashboard/todos" },
]

export function getCalendarLinkableTypes(): CalendarLinkableTypeOption[] {
  const base = Object.values(LINKABLE_RECORD_META).map((m) => ({
    type: m.type,
    label: m.label,
    baseUrl: m.baseUrl,
  }))
  return [...base, ...CALENDAR_EXTRA_RECORD_TYPES]
}

export async function resolveCalendarRelatedRecord(
  recordType: string | null | undefined,
  recordId: string | null | undefined,
  viewerUserId: string
): Promise<CalendarRelatedSummary | null> {
  if (!recordType || !recordId) return null

  if (recordType === "calculation") {
    const calc = await prisma.calculationHistory.findUnique({ where: { id: recordId } }).catch(() => null)
    if (!calc) {
      return {
        recordType: "calculation",
        recordId,
        typeLabel: "Teklif / Hesaplama",
        title: "Kayıt bulunamadı",
        url: "/dashboard/hesaplama-araci",
        exists: false,
      }
    }
    const c = calc as any
    return {
      recordType: "calculation",
      recordId: c.id,
      typeLabel: "Teklif / Hesaplama",
      title: c.quoteNumber || c.title || c.customerName || `Hesaplama #${String(c.id).slice(0, 8)}`,
      subtitle: typeof c.grandTotal === "number" ? `${c.grandTotal.toLocaleString("tr-TR")} TL` : null,
      code: c.quoteNumber || null,
      status: c.status || null,
      url: `/dashboard/hesaplama-araci?calcId=${encodeURIComponent(c.id)}`,
      exists: true,
    }
  }

  if (recordType === "todo") {
    const todo = await prisma.todo.findUnique({ where: { id: recordId } }).catch(() => null)
    if (!todo) {
      return {
        recordType: "todo",
        recordId,
        typeLabel: "Görev / Yapılacak",
        title: "Görev bulunamadı",
        url: "/dashboard/todos",
        exists: false,
      }
    }
    const t = todo as any
    return {
      recordType: "todo",
      recordId: t.id,
      typeLabel: "Görev / Yapılacak",
      title: t.title || "Görev",
      subtitle: t.priority ? `Öncelik: ${t.priority}` : null,
      code: null,
      status: t.status || null,
      url: `/dashboard/todos?taskId=${encodeURIComponent(t.id)}`,
      exists: true,
    }
  }

  if (isValidLinkableRecordType(recordType)) {
    const res = await resolveRecordSummary(recordType, recordId, viewerUserId).catch(() => null)
    if (res) {
      return {
        recordType: res.recordType,
        recordId: res.recordId,
        typeLabel: res.typeLabel,
        title: res.title,
        subtitle: res.subtitle,
        code: res.code,
        status: res.status,
        url: res.url,
        exists: res.exists,
      }
    }
  }

  return null
}

export async function searchCalendarLinkableRecords(params: {
  userId: string
  query?: string
  type?: string
  limit?: number
}): Promise<{
  types: CalendarLinkableTypeOption[]
  items: Array<{
    recordType: string
    recordId: string
    typeLabel: string
    title: string
    subtitle?: string | null
    code?: string | null
    status?: string | null
    url: string
  }>
}> {
  const limit = Math.min(40, Math.max(5, params.limit ?? 25))
  const qLower = (params.query || "").trim().toLowerCase()
  const items: Array<{
    recordType: string
    recordId: string
    typeLabel: string
    title: string
    subtitle?: string | null
    code?: string | null
    status?: string | null
    url: string
  }> = []

  // 1. Notlar/Görevler kayıt çözücüsü (19 kayıt türü)
  if (!params.type || isValidLinkableRecordType(params.type)) {
    const baseItems = await searchLinkableRecords({
      userId: params.userId,
      query: params.query || "",
      types: params.type && isValidLinkableRecordType(params.type) ? [params.type] : undefined,
      limit,
    }).catch(() => [])
    for (const it of baseItems) {
      items.push({
        recordType: it.recordType,
        recordId: it.recordId,
        typeLabel: it.typeLabel,
        title: it.title,
        subtitle: it.subtitle,
        code: it.code,
        status: it.status,
        url: it.url,
      })
    }
  }

  // 2. Teklif / Hesaplama kayıtları
  if (!params.type || params.type === "calculation") {
    const calcs = await prisma.calculationHistory.findMany({ take: 60 }).catch(() => [])
    for (const raw of calcs as any[]) {
      const title = raw.quoteNumber || raw.title || raw.customerName || `Hesaplama ${String(raw.id).slice(0, 6)}`
      const hay = `${title} ${raw.customerName || ""} ${raw.quoteNumber || ""} ${raw.notes || ""}`.toLowerCase()
      if (qLower && !hay.includes(qLower)) continue
      items.push({
        recordType: "calculation",
        recordId: raw.id,
        typeLabel: "Teklif / Hesaplama",
        title,
        subtitle: raw.customerName || (typeof raw.grandTotal === "number" ? `${raw.grandTotal.toLocaleString("tr-TR")} TL` : null),
        code: raw.quoteNumber || null,
        status: raw.status || null,
        url: `/dashboard/hesaplama-araci?calcId=${encodeURIComponent(raw.id)}`,
      })
      if (items.length >= limit) break
    }
  }

  // 3. Görev / Yapılacak kayıtları
  if (!params.type || params.type === "todo") {
    const todos = await prisma.todo.findMany({ take: 60 }).catch(() => [])
    for (const raw of todos as any[]) {
      if (raw.isDeleted) continue
      const title = raw.title || "Görev"
      const hay = `${title} ${raw.description || ""}`.toLowerCase()
      if (qLower && !hay.includes(qLower)) continue
      items.push({
        recordType: "todo",
        recordId: raw.id,
        typeLabel: "Görev / Yapılacak",
        title,
        subtitle: raw.priority ? `Öncelik: ${raw.priority}` : null,
        code: null,
        status: raw.status || null,
        url: `/dashboard/todos?taskId=${encodeURIComponent(raw.id)}`,
      })
      if (items.length >= limit) break
    }
  }

  return {
    types: getCalendarLinkableTypes(),
    items: items.slice(0, limit),
  }
}
