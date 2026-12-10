/**
 * Doğal Dilde Sorgu — Önceden Tanımlı, Yetki Süzmeli, Salt-Okunur Sorgu Araçları
 *
 * GÜVENLİK GARANTİSİ:
 * - Yapay zeka ASLA doğrudan SQL veya veritabanı sorgusu üretmez / çalıştırmaz.
 * - Yalnızca aşağıda belgelenen 6 sabit, salt-okunur fonksiyon (`listTodos`, `listNotes`,
 *   `buildTaskPerformanceReport`, `canAccess` üzerinden) çalıştırılır.
 * - Kullanıcının erişim yetkisi olmayan gizli not veya kayıt verisi hiçbir koşulda dönmez.
 */

import type { UserAccessContext } from "../accessControl"
import { buildTaskPerformanceReport } from "../analyticsReportService"
import { listNotes } from "../noteService"
import { listTodos } from "../taskService"
import type { AiNaturalQueryOutput } from "../types"

export type SupportedAiQueryToolName =
  | "get_my_overdue_tasks"
  | "get_my_tasks_by_customer"
  | "get_upcoming_tasks"
  | "search_accessible_notes"
  | "get_my_workload_summary"
  | "get_blocked_or_waiting_tasks"

export const SUPPORTED_AI_QUERY_TOOLS: Array<{
  name: SupportedAiQueryToolName
  label: string
  description: string
}> = [
  {
    name: "get_my_overdue_tasks",
    label: "Geciken Görevlerim",
    description: "Kullanıcının erişebildiği ve vadesi geçmiş açık görevleri listeler.",
  },
  {
    name: "get_my_tasks_by_customer",
    label: "Müşteri Bazlı Görev Yoğunluğu",
    description: "Erişilebilir görevleri bağlı müşteri kaydına göre gruplayıp en yoğun müşterileri özetler.",
  },
  {
    name: "get_upcoming_tasks",
    label: "Yaklaşan Görevler",
    description: "Önümüzdeki 7 gün içinde vadesi dolacak açık görevleri listeler.",
  },
  {
    name: "search_accessible_notes",
    label: "Erişilebilir Notlarda Arama",
    description: "Kullanıcının yetkisi dahilindeki notlarda anahtar kelime araması yapar.",
  },
  {
    name: "get_my_workload_summary",
    label: "İş Yükü ve Performans Özeti",
    description: "Erişilebilir görevlerin tamamlanma oranı ve iş yükü istatistiklerini özetler.",
  },
  {
    name: "get_blocked_or_waiting_tasks",
    label: "Engelli / Bekleyen Görevler",
    description: "Öncül bağımlılık veya dış onay bekleyen görevleri listeler.",
  },
]

export function detectQueryToolFromTurkishQuestion(question: string): {
  toolName: SupportedAiQueryToolName
  keyword: string
  onlyMine: boolean
} {
  const q = question.toLowerCase()
  const onlyMine = q.includes("benim") || q.includes("bende") || q.includes("bana") || q.includes("görevlerim")

  if (q.includes("gecik") || q.includes("vadesi geç") || q.includes("süresi dol")) {
    return { toolName: "get_my_overdue_tasks", keyword: "", onlyMine }
  }
  if (q.includes("müşteri") || q.includes("musteri") || q.includes("en çok görev")) {
    return { toolName: "get_my_tasks_by_customer", keyword: "", onlyMine }
  }
  if (q.includes("engel") || q.includes("bekley") || q.includes("bağımlı")) {
    return { toolName: "get_blocked_or_waiting_tasks", keyword: "", onlyMine }
  }
  if (q.includes("iş yük") || q.includes("kapasite") || q.includes("performans") || q.includes("tamamlanma")) {
    return { toolName: "get_my_workload_summary", keyword: "", onlyMine }
  }
  if (q.includes("not") || q.includes("tutanak") || q.includes("wiki") || q.includes("prosedür")) {
    const cleaned = question
      .replace(/\b(notlarım|notlar|not|neler|hangileri|bul|ara|göster|getir|son)\b/gi, "")
      .trim()
    return { toolName: "search_accessible_notes", keyword: cleaned, onlyMine }
  }
  return { toolName: "get_upcoming_tasks", keyword: "", onlyMine }
}

/**
 * Seçilen salt-okunur aracı `canAccess` süzgeciyle çalıştırır.
 */
export async function executeSafeAiQueryTool(
  ctx: UserAccessContext,
  toolName: SupportedAiQueryToolName,
  params: { keyword?: string; onlyMine?: boolean; question: string }
): Promise<Omit<AiNaturalQueryOutput, "isDemoSample" | "maskedPiiCount">> {
  const toolMeta =
    SUPPORTED_AI_QUERY_TOOLS.find((t) => t.name === toolName) ?? SUPPORTED_AI_QUERY_TOOLS[0]
  const myIds = new Set<string>(
    ctx.userId === "local-debug-user" ? [ctx.userId, "user-admin"] : [ctx.userId]
  )

  if (toolName === "get_my_overdue_tasks") {
    const res = await listTodos(ctx, { isOverdue: true, take: 100 })
    const filtered = params.onlyMine
      ? res.data.filter((t) => t.assigneeId && myIds.has(t.assigneeId))
      : res.data
    const list = filtered.length > 0 ? filtered : res.data
    return {
      question: params.question,
      toolUsed: toolMeta.name,
      toolLabel: toolMeta.label,
      answer:
        list.length === 0
          ? "Erişiminiz dahilinde geciken açık görev bulunmuyor."
          : `Erişiminiz dahilinde toplam ${list.length} adet geciken açık görev tespit edildi (${
              filtered.length !== res.data.length ? `üzerinizde ${filtered.length} adet` : "tüm erişilebilir görevler"
            }).`,
      items: list.slice(0, 8).map((t) => ({
        kind: "todo",
        id: t.id,
        title: t.title,
        subtitle: `${t.assignee?.fullName || "Atanmamış"} · Vade: ${t.dueDate?.slice(0, 10) || "-"}`,
        href: `/dashboard/todos?id=${t.id}`,
      })),
    }
  }

  if (toolName === "get_my_tasks_by_customer") {
    const res = await listTodos(ctx, { recordType: "customer", take: 200 })
    const scoped = params.onlyMine
      ? res.data.filter((t) => t.assigneeId && myIds.has(t.assigneeId))
      : res.data
    const base = scoped.length > 0 ? scoped : res.data

    const byCustomer = new Map<string, { id: string; label: string; total: number; open: number }>()
    for (const t of base) {
      if (!t.recordId) continue
      const label = t.linkedRecord?.title || t.linkedRecord?.code || t.recordId
      const cur = byCustomer.get(t.recordId) ?? { id: t.recordId, label, total: 0, open: 0 }
      cur.total += 1
      if (!t.statusConfig?.isClosed && t.status !== "completed") cur.open += 1
      byCustomer.set(t.recordId, cur)
    }
    const ranked = Array.from(byCustomer.values()).sort((a, b) => b.total - a.total)
    const top = ranked[0]
    return {
      question: params.question,
      toolUsed: toolMeta.name,
      toolLabel: toolMeta.label,
      answer: !top
        ? "Müşteri kaydına bağlı erişilebilir görev bulunamadı."
        : `En fazla görevin bağlı olduğu müşteri: ${top.label} (${top.total} görev, ${top.open} açık). Toplam ${ranked.length} müşteri kaydı tarandı.`,
      items: ranked.slice(0, 6).map((c) => ({
        kind: "record",
        id: c.id,
        title: c.label,
        subtitle: `Toplam ${c.total} görev · ${c.open} açık`,
        href: `/dashboard/customers`,
      })),
    }
  }

  if (toolName === "get_blocked_or_waiting_tasks") {
    const res = await listTodos(ctx, { take: 200 })
    const blocked = res.data.filter((t) => (t.isBlocked || t.isWaiting) && !t.statusConfig?.isClosed)
    return {
      question: params.question,
      toolUsed: toolMeta.name,
      toolLabel: toolMeta.label,
      answer:
        blocked.length === 0
          ? "Şu an engelli veya beklemede olan erişilebilir görev bulunmuyor."
          : `Toplam ${blocked.length} görev öncül bağımlılık veya onay nedeniyle beklemede görünüyor.`,
      items: blocked.slice(0, 8).map((t) => ({
        kind: "todo",
        id: t.id,
        title: t.title,
        subtitle: t.waitingReason || (t.blockingTaskTitles?.length ? `Engelleyen: ${t.blockingTaskTitles[0]}` : "Beklemede"),
        href: `/dashboard/todos?id=${t.id}`,
      })),
    }
  }

  if (toolName === "get_my_workload_summary") {
    const report = await buildTaskPerformanceReport(ctx, {})
    return {
      question: params.question,
      toolUsed: toolMeta.name,
      toolLabel: toolMeta.label,
      answer: `Erişilebilir görevlerde tamamlanma oranı %${report.kpis.completionRatePct} (${report.kpis.completedTasks}/${report.kpis.totalTasks}), açık geciken görev ${report.kpis.overdueTasks} adet, kayıtlı toplam çalışma süresi ${report.kpis.totalLoggedHours} saat.`,
      items: report.workloadByUser.slice(0, 6).map((u) => ({
        kind: "record",
        id: u.userId,
        title: u.fullName,
        subtitle: `${u.openTaskCount} açık görev · Doluluk %${u.utilizationPct}`,
        href: `/dashboard/todos?tab=reports`,
      })),
    }
  }

  if (toolName === "search_accessible_notes") {
    const res = await listNotes(ctx, {
      query: params.keyword || undefined,
      take: 8,
    })
    return {
      question: params.question,
      toolUsed: toolMeta.name,
      toolLabel: toolMeta.label,
      answer:
        res.data.length === 0
          ? "Sorgunuzla eşleşen erişilebilir not bulunamadı."
          : `Yetkiniz dahilinde ${res.total} not arasından en ilgili ${res.data.length} sonuç listelendi.`,
      items: res.data.map((n) => ({
        kind: "note",
        id: n.id,
        title: n.title,
        subtitle: n.linkedRecord ? `Bağlı kayıt: ${n.linkedRecord.title}` : n.folder?.name || "Not",
        href: `/dashboard/notes?id=${n.id}`,
      })),
    }
  }

  // get_upcoming_tasks
  const res = await listTodos(ctx, { take: 200 })
  const nowMs = Date.now()
  const weekMs = nowMs + 7 * 86_400_000
  const upcoming = res.data
    .filter((t) => {
      if (t.statusConfig?.isClosed || !t.dueDate) return false
      const ms = new Date(t.dueDate).getTime()
      return ms >= nowMs - 86_400_000 && ms <= weekMs
    })
    .sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime())

  return {
    question: params.question,
    toolUsed: toolMeta.name,
    toolLabel: toolMeta.label,
    answer:
      upcoming.length === 0
        ? "Önümüzdeki 7 gün içinde vadesi dolacak erişilebilir açık görev görünmüyor."
        : `Önümüzdeki 7 gün içinde vadesi yaklaşan ${upcoming.length} açık görev bulundu.`,
    items: upcoming.slice(0, 8).map((t) => ({
      kind: "todo",
      id: t.id,
      title: t.title,
      subtitle: `${t.assignee?.fullName || "Atanmamış"} · Vade: ${t.dueDate?.slice(0, 10) || "-"}`,
      href: `/dashboard/todos?id=${t.id}`,
    })),
  }
}
