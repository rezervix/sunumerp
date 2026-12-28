/**
 * Notlar & Görevler — Saf (İstemci + Sunucu) Klavye Kısayolları ve Bildirim Tercihleri Tanımları
 *
 * - Varsayılan kısayollar tarayıcıyla çakışmayan Alt tabanlı kombinasyonlardır.
 * - Kullanıcı kendi tercihlerini DB (`UserNotesTasksPrefs`) ve tarayıcı önbelleğinde saklayabilir.
 */

export type NotesTasksShortcutAction =
  | "new_note"
  | "new_task"
  | "toggle_drawer"
  | "focus_search"
  | "open_help"

export type NotesTasksShortcutMap = Record<NotesTasksShortcutAction, string>

export const DEFAULT_NOTES_TASKS_SHORTCUTS: NotesTasksShortcutMap = {
  new_note: "Alt+N",
  new_task: "Alt+G",
  toggle_drawer: "Alt+K",
  focus_search: "Alt+/",
  open_help: "?",
}

export const SHORTCUT_META: Array<{
  action: NotesTasksShortcutAction
  label: string
  description: string
}> = [
  {
    action: "toggle_drawer",
    label: "Hızlı Erişim Çekmecesi",
    description: "Sağdan açılan Notlar & Görevler hızlı çekmecesini açar/kapatır.",
  },
  {
    action: "new_note",
    label: "Hızlı Yeni Not",
    description: "Çekmeceyi açık sayfanın kayıt bağlamıyla Yeni Not sekmesinde açar.",
  },
  {
    action: "new_task",
    label: "Hızlı Yeni Görev",
    description: "Çekmeceyi açık sayfanın kayıt bağlamıyla Yeni Görev sekmesinde açar.",
  },
  {
    action: "focus_search",
    label: "Not & Görev Birleşik Arama",
    description: "Hızlı çekmecedeki birleşik arama kutusuna odaklanır.",
  },
  {
    action: "open_help",
    label: "Kısayol Yardım Penceresi",
    description: "Aktif kısayol listesini ve özelleştirme ekranını açar.",
  },
]

export type NotesTasksNotificationCategory =
  | "mention"
  | "assignment"
  | "reminder"
  | "overdue"
  | "dependency_unblocked"
  | "automation_task"
  | "kpi_alert"

export type NotesTasksNotificationPrefs = Record<NotesTasksNotificationCategory, boolean>

export const DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS: NotesTasksNotificationPrefs = {
  mention: true,
  assignment: true,
  reminder: true,
  overdue: true,
  dependency_unblocked: true,
  automation_task: true,
  kpi_alert: true,
}

export const NOTES_TASKS_NOTIFICATION_META: Array<{
  key: NotesTasksNotificationCategory
  label: string
  description: string
}> = [
  {
    key: "mention",
    label: "@Bahsetmeler (Mention)",
    description: "Bir notta veya görev yorumunda sizden bahsedildiğinde bildirim alın.",
  },
  {
    key: "assignment",
    label: "Görev Atamaları & Paylaşımlar",
    description: "Size yeni görev atandığında veya bir not paylaşıldığında bildirim alın.",
  },
  {
    key: "reminder",
    label: "Saatlik ve Acil Hatırlatıcılar",
    description: "Yaklaşan termin veya günlük acil görev hatırlatmaları.",
  },
  {
    key: "overdue",
    label: "Geciken Görev Uyarıları",
    description: "Sorumlu olduğunuz açık bir görevin vadesi geçtiğinde uyarı.",
  },
  {
    key: "dependency_unblocked",
    label: "Bağımlılık Engeli Kalktı",
    description: "Beklediğiniz öncül görev tamamlandığında bildirim alın.",
  },
  {
    key: "automation_task",
    label: "Otomasyonla Üretilen Görevler",
    description: "Kural motoru size otomatik yeni görev oluşturduğunda bildirim alın.",
  },
  {
    key: "kpi_alert",
    label: "Performans KPI Kural Uyarıları",
    description: "Tamamlanma oranı veya gecikme eşiği aşıldığında yönetici uyarısı.",
  },
]

export function mergeShortcutPrefs(raw: Partial<NotesTasksShortcutMap> | null | undefined): NotesTasksShortcutMap {
  const out = { ...DEFAULT_NOTES_TASKS_SHORTCUTS }
  if (!raw || typeof raw !== "object") return out
  for (const key of Object.keys(out) as NotesTasksShortcutAction[]) {
    const val = raw[key]
    if (typeof val === "string" && val.trim().length > 0 && val.trim().length <= 24) {
      out[key] = val.trim()
    }
  }
  return out
}

export function mergeNotificationPrefs(
  raw: Partial<NotesTasksNotificationPrefs> | null | undefined
): NotesTasksNotificationPrefs {
  const out = { ...DEFAULT_NOTES_TASKS_NOTIFICATION_PREFS }
  if (!raw || typeof raw !== "object") return out
  for (const key of Object.keys(out) as NotesTasksNotificationCategory[]) {
    if (typeof raw[key] === "boolean") {
      out[key] = raw[key]!
    }
  }
  return out
}

/**
 * Bir KeyboardEvent'in `"Alt+N"`, `"Alt+/"`, `"Shift+Alt+K"` veya `"?"` kısayoluna uyup uymadığını kontrol eder.
 */
export function matchesShortcutEvent(ev: KeyboardEvent, shortcutStr: string): boolean {
  const raw = (shortcutStr || "").trim()
  if (!raw) return false

  if (raw === "?") {
    return ev.key === "?" && !ev.ctrlKey && !ev.metaKey && !ev.altKey
  }

  const parts = raw.split("+").map((p) => p.trim().toLowerCase())
  const needAlt = parts.includes("alt")
  const needCtrl = parts.includes("ctrl") || parts.includes("control")
  const needShift = parts.includes("shift")
  const keyPart = parts.filter((p) => !["alt", "ctrl", "control", "shift", "meta"].includes(p))[0]
  if (!keyPart) return false

  if (ev.altKey !== needAlt) return false
  if (ev.ctrlKey !== needCtrl) return false
  if (ev.shiftKey !== needShift && keyPart !== "/") return false

  const evKey = (ev.key || "").toLowerCase()
  const evCode = (ev.code || "").toLowerCase()
  if (evKey === keyPart) return true
  if (keyPart.length === 1 && evCode === `key${keyPart}`) return true
  if (keyPart === "/" && (evKey === "/" || evCode === "slash" || evCode === "digit7")) return true
  return false
}

export function formatKeyboardEventToShortcut(ev: KeyboardEvent): string | null {
  const ignored = ["Control", "Alt", "Shift", "Meta", "Tab", "Escape", "Enter", "Backspace"]
  if (ignored.includes(ev.key)) return null
  if (ev.key === "?" && !ev.altKey && !ev.ctrlKey) return "?"

  const mods: string[] = []
  if (ev.altKey) mods.push("Alt")
  if (ev.ctrlKey) mods.push("Ctrl")
  if (ev.shiftKey && ev.key.length === 1 && /[a-z]/i.test(ev.key)) mods.push("Shift")
  if (mods.length === 0) return null

  const keyLabel = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key
  return [...mods, keyLabel].join("+")
}
