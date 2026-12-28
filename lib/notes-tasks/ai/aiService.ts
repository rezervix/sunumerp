/**
 * Notlar & Görevler — Yapay Zeka Yardımcıları Merkezi Servisi
 *
 * GÜVENLİK VE YÖNETİŞİM KURALLARI:
 * 1. API anahtarı koda gömülmez; ortam değişkeninden (`providerAdapter`) okunur.
 * 2. Anahtar yoksa gerçek müşteri ortamında tüm AI düğmeleri gizlenir ve 503 döner;
 *    DEMO ortamında ise yalnızca DB'deki (`NotesTasksAiDemoOutput`) "Örnek çıktı"
 *    etiketli hazır kayıtlar sunulur (kod içine gömülü sahte veri yok).
 * 3. Hiçbir AI çıktısı OTOMATİK uygulanmaz; her sonuç öneri olarak döner.
 * 4. Gönderilen tüm metinler `maskPiiForAi` ile maskelenir; gizli/özel notlar
 *    kullanıcı açıkça onaylamadıkça (`allowConfidentialSend: true`) gönderilmez.
 * 5. İlk kullanımda açık rıza (`NotesTasksAiConsent`), kullanıcı günlük kotası ve
 *    dakikalık oran sınırı (`NotesTasksAiConfig`) sunucuda zorunlu kontrol edilir.
 * 6. Her AI çağrısı `NotesTasksAiUsageLog` tablosuna içerik olmadan (yalnızca uzunluk,
 *    amaç, kayıt ve maskelenen alan sayısıyla) kaydedilir.
 */

import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { isDemoEnvironment } from "@/lib/config/production-feature-flags"
import { canAccess, type UserAccessContext } from "../accessControl"
import { buildTaskPerformanceReport } from "../analyticsReportService"
import { safeJsonParse, toIsoString } from "../constants"
import { NotesTasksDomainError } from "../errors"
import { listNotes } from "../noteService"
import { listTodos } from "../taskService"
import type {
  AiAdminConfigDTO,
  AiAssistPurpose,
  AiExtractActionsOutput,
  AiMeetingAssistOutput,
  AiNaturalQueryOutput,
  AiNaturalTaskOutput,
  AiNoteSummaryOutput,
  AiRecordContextSummaryOutput,
  AiRuntimeStatusDTO,
  AiSuggestedActionTask,
  AiTaskSuggestionOutput,
  AiUsageLogDTO,
  LinkableRecordType,
  TaskPriority,
} from "../types"
import { maskPiiForAi } from "./piiMasker"
import {
  getAiTextProviderAdapter,
  getSpeechToTextAdapter,
  parseAiJsonResponse,
} from "./providerAdapter"
import {
  SUPPORTED_AI_QUERY_TOOLS,
  detectQueryToolFromTurkishQuestion,
  executeSafeAiQueryTool,
  type SupportedAiQueryToolName,
} from "./queryTools"

const DEFAULT_CONSENT_TEMPLATE =
  "Yapay zeka yardımcısı yalnızca erişim yetkiniz olan kayıtların kişisel verilerden (TC kimlik, telefon, e-posta, IBAN) arındırılmış özetini işler ve tüm çıktıları onayınıza öneri olarak sunar. Gizli veya özel işaretli notlar siz açıkça onaylamadıkça işlenmez."

function mapConfigRow(row: any): AiAdminConfigDTO {
  const adapter = getAiTextProviderAdapter(row.providerName)
  const speech = getSpeechToTextAdapter()
  return {
    id: row.id,
    branchId: row.branchId ?? null,
    isEnabled: row.isEnabled !== false,
    providerName: row.providerName || "gemini",
    modelName: row.modelName || "gemini-2.5-flash",
    dailyQuotaPerUser: Number(row.dailyQuotaPerUser ?? 30),
    rateLimitPerMinute: Number(row.rateLimitPerMinute ?? 6),
    consentTextTemplate: row.consentTextTemplate || DEFAULT_CONSENT_TEMPLATE,
    consentVersion: row.consentVersion || "v1",
    speechProviderName: row.speechProviderName || "none",
    userDisabledIds: safeJsonParse<string[]>(row.userDisabledIdsJson, []),
    hasLiveApiKey: adapter.isConfigured(),
    isDemoEnv: isDemoEnvironment(),
    speechToTextAvailable: speech.isConfigured(),
    updatedAt: toIsoString(row.updatedAt),
  }
}

export async function getOrInitAiConfig(branchId?: string | null): Promise<AiAdminConfigDTO> {
  const dbAny = prisma as any
  const rows: any[] = await dbAny.notesTasksAiConfig.findMany().catch(() => [])
  const existing = (branchId ? rows.find((r) => r.branchId === branchId) : null) ?? rows[0] ?? null
  if (existing) return mapConfigRow(existing)

  const created = await dbAny.notesTasksAiConfig.create({
    data: {
      branchId: branchId ?? "local-debug-branch",
      isEnabled: true,
      providerName: "gemini",
      modelName: "gemini-2.5-flash",
      dailyQuotaPerUser: 30,
      rateLimitPerMinute: 6,
      consentTextTemplate: DEFAULT_CONSENT_TEMPLATE,
      consentVersion: "v1",
      speechProviderName: "none",
      userDisabledIdsJson: "[]",
    },
  })
  return mapConfigRow(created)
}

export async function getAiRuntimeStatus(ctx: UserAccessContext): Promise<AiRuntimeStatusDTO> {
  const dbAny = prisma as any
  const [config, consentRow, userLogs] = await Promise.all([
    getOrInitAiConfig(ctx.branchId),
    dbAny.notesTasksAiConsent.findUnique({ where: { userId: ctx.userId } }).catch(() => null),
    dbAny.notesTasksAiUsageLog
      .findMany({ where: { userId: ctx.userId } })
      .catch(() => []),
  ])

  const todayPrefix = new Date().toISOString().slice(0, 10)
  const usedToday = userLogs.filter(
    (l: any) => l.success !== false && String(l.createdAt || "").slice(0, 10) === todayPrefix
  ).length

  const isDisabledForUser = config.userDisabledIds.includes(ctx.userId)
  const hasLiveApiKey = config.hasLiveApiKey
  const isDemoEnv = config.isDemoEnv
  const isEnabledByAdmin = config.isEnabled && !isDisabledForUser

  const mode: "live" | "demo_sample" | "disabled" = !isEnabledByAdmin
    ? "disabled"
    : hasLiveApiKey
      ? "live"
      : isDemoEnv
        ? "demo_sample"
        : "disabled"

  const hasAcceptedConsent = Boolean(
    consentRow && consentRow.accepted && !consentRow.revokedAt && consentRow.consentVersion === config.consentVersion
  )

  return {
    showAiButtons: mode !== "disabled",
    mode,
    isDemoEnv,
    hasLiveApiKey,
    isEnabledByAdmin,
    isDisabledForUser,
    speechToTextAvailable: config.speechToTextAvailable,
    providerName: config.providerName,
    modelName: config.modelName,
    hasAcceptedConsent,
    consentVersion: config.consentVersion,
    consentTextTemplate: config.consentTextTemplate,
    dailyQuotaPerUser: config.dailyQuotaPerUser,
    usedToday,
    quotaRemainingToday: Math.max(0, config.dailyQuotaPerUser - usedToday),
    supportedQueryTools: SUPPORTED_AI_QUERY_TOOLS,
  }
}

export async function setUserAiConsent(
  ctx: UserAccessContext,
  accepted: boolean
): Promise<{ accepted: boolean; consentVersion: string }> {
  const dbAny = prisma as any
  const config = await getOrInitAiConfig(ctx.branchId)
  const existing = await dbAny.notesTasksAiConsent
    .findUnique({ where: { userId: ctx.userId } })
    .catch(() => null)

  const now = new Date()
  if (existing) {
    await dbAny.notesTasksAiConsent.update({
      where: { userId: ctx.userId },
      data: {
        consentVersion: config.consentVersion,
        accepted,
        acceptedAt: accepted ? now : existing.acceptedAt,
        revokedAt: accepted ? null : now,
      },
    })
  } else {
    await dbAny.notesTasksAiConsent.create({
      data: {
        userId: ctx.userId,
        consentVersion: config.consentVersion,
        accepted,
        acceptedAt: now,
        revokedAt: accepted ? null : now,
      },
    })
  }

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "notes",
    resourceId: ctx.userId,
    details: { entity: "NotesTasksAiConsent", accepted, consentVersion: config.consentVersion },
  }).catch(() => undefined)

  return { accepted, consentVersion: config.consentVersion }
}

async function logAiUsage(params: {
  ctx: UserAccessContext
  purpose: AiAssistPurpose
  providerName: string
  entityType?: string | null
  entityId?: string | null
  recordType?: string | null
  recordId?: string | null
  inputLength: number
  outputLength: number
  maskedPiiCount: number
  includedConfidential?: boolean
  isDemoFallback?: boolean
  success: boolean
  errorCode?: string | null
  summaryNote?: string | null
}) {
  try {
    await (prisma as any).notesTasksAiUsageLog.create({
      data: {
        userId: params.ctx.userId,
        branchId: params.ctx.branchId ?? "local-debug-branch",
        purpose: params.purpose,
        providerName: params.providerName,
        entityType: params.entityType ?? null,
        entityId: params.entityId ?? null,
        recordType: params.recordType ?? null,
        recordId: params.recordId ?? null,
        inputLength: params.inputLength,
        outputLength: params.outputLength,
        maskedPiiCount: params.maskedPiiCount,
        includedConfidential: Boolean(params.includedConfidential),
        isDemoFallback: Boolean(params.isDemoFallback),
        success: params.success,
        errorCode: params.errorCode ?? null,
        summaryNote: params.summaryNote ?? null,
      },
    })
  } catch {
    // Loglama hatası ana akışı bozmaz
  }
}

/**
 * Her AI isteğinden önce yönetici kilidi, kullanıcı rızası, günlük kota ve dakikalık oran sınırını doğrular.
 */
async function assertAiGuards(ctx: UserAccessContext): Promise<AiRuntimeStatusDTO> {
  const status = await getAiRuntimeStatus(ctx)

  if (!status.isEnabledByAdmin) {
    throw new NotesTasksDomainError(
      status.isDisabledForUser
        ? "Yapay zeka yardımcısı hesabınız için yönetici tarafından kapatılmıştır."
        : "Yapay zeka yardımcısı firma ayarlarından kapatılmıştır.",
      403,
      "AI_DISABLED"
    )
  }

  if (status.mode === "disabled") {
    throw new NotesTasksDomainError(
      "Yapay zeka sağlayıcı anahtarı yapılandırılmamıştır.",
      503,
      "AI_NOT_CONFIGURED"
    )
  }

  if (!status.hasAcceptedConsent) {
    throw new NotesTasksDomainError(
      "Yapay zeka yardımcısını ilk kez kullanmadan önce bilgilendirme ve rıza onayı gereklidir.",
      428,
      "CONSENT_REQUIRED",
      {
        consentVersion: status.consentVersion,
        consentTextTemplate: status.consentTextTemplate,
      }
    )
  }

  if (status.quotaRemainingToday <= 0) {
    throw new NotesTasksDomainError(
      `Günlük yapay zeka kullanım kotanıza (${status.dailyQuotaPerUser} çağrı) ulaştınız.`,
      429,
      "AI_QUOTA_EXCEEDED"
    )
  }

  // Dakikalık oran sınırı kontrolü
  const config = await getOrInitAiConfig(ctx.branchId)
  const allLogs: any[] = await (prisma as any).notesTasksAiUsageLog
    .findMany({ where: { userId: ctx.userId } })
    .catch(() => [])
  const oneMinAgo = Date.now() - 60_000
  const lastMinuteCount = allLogs.filter(
    (l) => l.createdAt && new Date(l.createdAt).getTime() >= oneMinAgo
  ).length
  if (lastMinuteCount >= config.rateLimitPerMinute) {
    throw new NotesTasksDomainError(
      `Çok sık istek gönderildi. Lütfen kısa bir süre bekleyin (sınır: ${config.rateLimitPerMinute}/dk).`,
      429,
      "AI_RATE_LIMITED"
    )
  }

  return status
}

async function fetchDbDemoSample<T>(
  purpose: AiAssistPurpose,
  preferredMatchKeys: string[]
): Promise<T | null> {
  const rows: any[] = await (prisma as any).notesTasksAiDemoOutput
    .findMany({ where: { purpose } })
    .catch(() => [])
  if (!rows || rows.length === 0) return null

  for (const key of preferredMatchKeys) {
    const exact = rows.find((r) => String(r.matchKey || "").toLowerCase() === key.toLowerCase())
    if (exact) return safeJsonParse<T | null>(exact.outputJson, null)
  }
  const def = rows.find((r) => r.matchKey === "default") ?? rows[0]
  return def ? safeJsonParse<T | null>(def.outputJson, null) : null
}

// ── A) NOT ÖZETLEME VE AKSİYON MADDELERİ ÇIKARMA ─────────────────────────────

export async function summarizeNoteWithAi(
  ctx: UserAccessContext,
  input: { noteId: string; allowConfidentialSend?: boolean }
): Promise<AiNoteSummaryOutput> {
  const status = await assertAiGuards(ctx)
  const note = await prisma.note.findUnique({ where: { id: input.noteId } })
  if (!note || note.isDeleted) {
    throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
  }
  const shares = await prisma.noteShare.findMany({ where: { noteId: note.id } }).catch(() => [])
  const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read", preloadedShares: shares })
  if (!access.allowed) {
    throw new NotesTasksDomainError("Bu nota erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  if ((note.isConfidential || note.visibility === "private") && !input.allowConfidentialSend) {
    throw new NotesTasksDomainError(
      "Bu not gizli/özel işaretlidir. Yapay zeka ile özetlemek için açık onayınız gereklidir.",
      403,
      "CONFIDENTIAL_AI_CONFIRM_REQUIRED"
    )
  }

  const masked = maskPiiForAi(`${note.title}\n${note.content || ""}`, 3500)

  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Sen bir kurumsal ERP asistanısın. Verilen Türkçe notu kısa, tarafsız ve yasal/mali iddia kurmadan özetle. JSON şeması: {\"summary\": string, \"keyPoints\": string[]}",
        prompt: `Aşağıdaki maskelenmiş not içeriğini özetle ve 3-5 ana madde çıkar:\n\n${masked.maskedText}`,
      })
      const parsed = parseAiJsonResponse<{ summary?: string; keyPoints?: string[] }>(raw)
      if (!parsed?.summary) throw new Error("EMPTY_AI_PARSE")
      const out: AiNoteSummaryOutput = {
        summary: parsed.summary,
        keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.slice(0, 6) : [],
        isDemoSample: false,
        maskedPiiCount: masked.maskedCount,
      }
      await logAiUsage({
        ctx,
        purpose: "note_summarize",
        providerName: adapter.name,
        entityType: "note",
        entityId: note.id,
        recordType: note.recordType,
        recordId: note.recordId,
        inputLength: masked.maskedText.length,
        outputLength: out.summary.length,
        maskedPiiCount: masked.maskedCount,
        includedConfidential: Boolean(note.isConfidential || note.visibility === "private"),
        success: true,
        summaryNote: "Not özeti önerisi üretildi",
      })
      return out
    } catch (err: any) {
      await logAiUsage({
        ctx,
        purpose: "note_summarize",
        providerName: adapter.name,
        entityType: "note",
        entityId: note.id,
        inputLength: masked.maskedText.length,
        outputLength: 0,
        maskedPiiCount: masked.maskedCount,
        success: false,
        errorCode: String(err?.message || "PROVIDER_ERROR").slice(0, 80),
      })
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Yapay zeka sağlayıcısından yanıt alınamadı.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  // Demo ortamı DB örnek çıktısı
  const sample = await fetchDbDemoSample<{ summary: string; keyPoints: string[] }>("note_summarize", [
    note.id,
    note.recordType || "default",
    "default",
  ])
  if (!sample) {
    throw new NotesTasksDomainError("Demo örnek AI özeti bulunamadı.", 404, "DEMO_SAMPLE_NOT_FOUND")
  }
  await logAiUsage({
    ctx,
    purpose: "note_summarize",
    providerName: "demo_db",
    entityType: "note",
    entityId: note.id,
    recordType: note.recordType,
    recordId: note.recordId,
    inputLength: masked.maskedText.length,
    outputLength: sample.summary.length,
    maskedPiiCount: masked.maskedCount,
    includedConfidential: Boolean(note.isConfidential || note.visibility === "private"),
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB örnek not özeti sunuldu",
  })
  return {
    summary: sample.summary,
    keyPoints: sample.keyPoints || [],
    isDemoSample: true,
    maskedPiiCount: masked.maskedCount,
  }
}

export async function extractActionItemsWithAi(
  ctx: UserAccessContext,
  input: { noteId?: string; rawText?: string; allowConfidentialSend?: boolean }
): Promise<AiExtractActionsOutput> {
  const status = await assertAiGuards(ctx)
  let sourceTitle = "Not"
  let sourceContent = input.rawText || ""
  let noteEntity: any = null

  if (input.noteId) {
    const note = await prisma.note.findUnique({ where: { id: input.noteId } })
    if (!note || note.isDeleted) {
      throw new NotesTasksDomainError("Not bulunamadı.", 404, "NOT_FOUND")
    }
    const shares = await prisma.noteShare.findMany({ where: { noteId: note.id } }).catch(() => [])
    const access = await canAccess({ ctx, entityType: "note", entity: note, action: "read", preloadedShares: shares })
    if (!access.allowed) {
      throw new NotesTasksDomainError("Bu nota erişim yetkiniz yok.", 403, "FORBIDDEN")
    }
    if ((note.isConfidential || note.visibility === "private") && !input.allowConfidentialSend) {
      throw new NotesTasksDomainError(
        "Gizli/özel nottan aksiyon çıkarmak için açık onayınız gereklidir.",
        403,
        "CONFIDENTIAL_AI_CONFIRM_REQUIRED"
      )
    }
    noteEntity = note
    sourceTitle = note.title
    sourceContent = note.content || ""
  }

  const users = await prisma.user.findMany({ where: { isActive: true } })
  const userRoster = users.map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }))
  const masked = maskPiiForAi(`${sourceTitle}\n${sourceContent}`, 3500)

  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Metinden somut aksiyon maddeleri çıkar. Sorumlu yalnızca verilen kullanıcı listesinden seçilmeli, uydurma kişi yazma. JSON şeması: {\"items\": [{\"title\": string, \"description\": string, \"assigneeId\": string|null, \"dueDate\": \"YYYY-MM-DD\"|null, \"priority\": \"low\"|\"medium\"|\"high\"|\"urgent\"}]}",
        prompt: `Kullanıcı listesi: ${JSON.stringify(userRoster)}\nBugün: 2026-12-08\nMetin:\n${masked.maskedText}`,
      })
      const parsed = parseAiJsonResponse<{ items?: any[] }>(raw)
      const validIds = new Map(userRoster.map((u) => [u.id, u.fullName]))
      const items: AiSuggestedActionTask[] = (parsed?.items ?? []).slice(0, 10).map((it) => {
        const uid = it.assigneeId && validIds.has(it.assigneeId) ? it.assigneeId : null
        return {
          title: String(it.title || "").trim().slice(0, 180),
          description: it.description ? String(it.description).slice(0, 500) : null,
          assigneeId: uid,
          assigneeName: uid ? validIds.get(uid) ?? null : null,
          dueDate: typeof it.dueDate === "string" && /^\d{4}-\d{2}-\d{2}/.test(it.dueDate) ? it.dueDate.slice(0, 10) : null,
          priority: (["low", "medium", "high", "urgent"].includes(it.priority) ? it.priority : "medium") as TaskPriority,
        }
      }).filter((x) => x.title.length > 0)

      await logAiUsage({
        ctx,
        purpose: "note_extract_actions",
        providerName: adapter.name,
        entityType: noteEntity ? "note" : "text",
        entityId: noteEntity?.id ?? null,
        inputLength: masked.maskedText.length,
        outputLength: JSON.stringify(items).length,
        maskedPiiCount: masked.maskedCount,
        includedConfidential: Boolean(noteEntity?.isConfidential),
        success: true,
        summaryNote: `${items.length} aksiyon maddesi önerildi`,
      })
      return { items, isDemoSample: false, maskedPiiCount: masked.maskedCount }
    } catch {
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Aksiyon maddeleri çıkarılamadı.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  const sample = await fetchDbDemoSample<{ items: AiSuggestedActionTask[] }>("note_extract_actions", [
    noteEntity?.id || "default",
    "default",
  ])
  if (!sample) {
    throw new NotesTasksDomainError("Demo örnek aksiyon listesi bulunamadı.", 404, "DEMO_SAMPLE_NOT_FOUND")
  }
  await logAiUsage({
    ctx,
    purpose: "note_extract_actions",
    providerName: "demo_db",
    entityType: noteEntity ? "note" : "text",
    entityId: noteEntity?.id ?? null,
    inputLength: masked.maskedText.length,
    outputLength: JSON.stringify(sample.items).length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB örnek aksiyon önerileri sunuldu",
  })
  return { items: sample.items || [], isDemoSample: true, maskedPiiCount: masked.maskedCount }
}

// ── B) DOĞAL DİLDE GÖREV OLUŞTURMA (YALNIZCA MEVCUT KULLANICILARLA EŞLEŞTİRME) ─

function matchRealUsersFromSentence(
  sentence: string,
  users: Array<{ id: string; fullName: string; username: string; department: string | null }>
) {
  const lower = sentence.toLowerCase()
  const matched = users.filter((u) => {
    if (u.id === "local-debug-user") return false
    const parts = (u.fullName || "")
      .toLowerCase()
      .split(/\s+/)
      .filter((p) => p.length >= 3)
    const uname = (u.username || "").toLowerCase()
    return (uname.length >= 3 && lower.includes(uname)) || parts.some((p) => lower.includes(p))
  })
  return matched
}

export async function parseNaturalLanguageTaskWithAi(
  ctx: UserAccessContext,
  input: { sentence: string }
): Promise<AiNaturalTaskOutput> {
  const status = await assertAiGuards(ctx)
  const sentence = (input.sentence || "").trim()
  if (!sentence || sentence.length < 4) {
    throw new NotesTasksDomainError("Lütfen görev cümlesi yazın (en az 4 karakter).", 400)
  }

  const [users, tags] = await Promise.all([
    prisma.user.findMany({ where: { isActive: true } }),
    prisma.tag.findMany({ where: { isActive: true } }),
  ])
  const realUsers = users.map((u: any) => ({
    id: u.id,
    fullName: u.fullName || u.username,
    username: u.username,
    department: u.department ?? null,
  }))
  const masked = maskPiiForAi(sentence, 600)

  // Gerçek kullanıcı eşleştirme (uydurma kişi ASLA üretilmez; belirsizse sorar)
  const localMatches = matchRealUsersFromSentence(sentence, realUsers)

  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Türkçe doğal dil görev cümlesini yapılandırılmış görev önerisine çevir. Sorumluyu YALNIZCA verilen kullanıcı listesinden seç; listede yoksa assigneeId=null ve assigneeAmbiguous=true yap. JSON: {\"title\": string, \"description\": string|null, \"assigneeId\": string|null, \"assigneeAmbiguous\": boolean, \"dueDate\": \"YYYY-MM-DD\"|null, \"priority\": \"low\"|\"medium\"|\"high\"|\"urgent\", \"tagIds\": string[]}",
        prompt: `Kullanıcılar: ${JSON.stringify(realUsers.map((u) => ({ id: u.id, fullName: u.fullName })))}\nEtiketler: ${JSON.stringify(tags.map((t: any) => ({ id: t.id, name: t.name })))}\nBugün: 2026-12-08\nCümle: ${masked.maskedText}`,
      })
      const parsed = parseAiJsonResponse<any>(raw)
      if (parsed?.title) {
        const matchedUser = realUsers.find((u) => u.id === parsed.assigneeId) ?? (localMatches.length === 1 ? localMatches[0] : null)
        const ambiguous = Boolean(parsed.assigneeAmbiguous) || localMatches.length > 1 || (!matchedUser && /\b[A-ZÇĞİÖŞÜ][a-zçğıöşü]+['’][ae]\b/.test(sentence))
        const validTags = tags.filter((t: any) => Array.isArray(parsed.tagIds) && parsed.tagIds.includes(t.id))
        const out: AiNaturalTaskOutput = {
          title: String(parsed.title).slice(0, 180),
          description: parsed.description ? String(parsed.description) : null,
          assigneeId: ambiguous ? null : matchedUser?.id ?? null,
          assigneeName: ambiguous ? null : matchedUser?.fullName ?? null,
          assigneeAmbiguous: ambiguous,
          candidateAssignees: (localMatches.length > 0 ? localMatches : realUsers.filter((u) => u.id !== "local-debug-user")).slice(0, 6).map((u) => ({
            id: u.id,
            fullName: u.fullName,
            department: u.department,
          })),
          dueDate: parsed.dueDate || null,
          priority: (["low", "medium", "high", "urgent"].includes(parsed.priority) ? parsed.priority : "medium") as TaskPriority,
          tagIds: validTags.map((t: any) => t.id),
          tagNames: validTags.map((t: any) => t.name),
          recordType: null,
          recordId: null,
          recordLabel: null,
          isDemoSample: false,
          maskedPiiCount: masked.maskedCount,
        }
        await logAiUsage({
          ctx,
          purpose: "nl_create_task",
          providerName: adapter.name,
          entityType: "todo",
          inputLength: masked.maskedText.length,
          outputLength: JSON.stringify(out).length,
          maskedPiiCount: masked.maskedCount,
          success: true,
          summaryNote: "Doğal dil cümlesinden görev önerisi ayrıştırıldı",
        })
        return out
      }
    } catch {
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Doğal dil görev ayrıştırması başarısız.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  // Demo ortamı: DB örnek çıktısı + gerçek mevcut kullanıcı eşleştirme (uydurma kişi asla yok!)
  const sample = await fetchDbDemoSample<Partial<AiNaturalTaskOutput>>("nl_create_task", ["default"])
  const lower = sentence.toLowerCase()
  const detectedPriority: TaskPriority =
    lower.includes("acil") || lower.includes("hemen")
      ? "urgent"
      : lower.includes("yüksek") || lower.includes("önemli")
        ? "high"
        : lower.includes("düşük")
          ? "low"
          : (sample?.priority as TaskPriority) || "medium"
  const detectedDue = lower.includes("yarın")
    ? "2026-12-09"
    : lower.includes("bugün")
      ? "2026-12-08"
      : lower.includes("hafta")
        ? "2026-12-15"
        : sample?.dueDate || "2026-12-10"

  const singleUser = localMatches.length === 1 ? localMatches[0] : null
  const mentionsUnknownPerson =
    localMatches.length === 0 && /\b[A-ZÇĞİÖŞÜ][a-zçğıöşü]{2,}['’]?(?:e|a|ye|ya)\b/.test(sentence)
  const assigneeAmbiguous = localMatches.length > 1 || mentionsUnknownPerson

  const out: AiNaturalTaskOutput = {
    title: sentence.length > 8 ? sentence.charAt(0).toUpperCase() + sentence.slice(1, 140) : sample?.title || sentence,
    description: sample?.description || null,
    assigneeId: assigneeAmbiguous ? null : singleUser?.id ?? null,
    assigneeName: assigneeAmbiguous ? null : singleUser?.fullName ?? null,
    assigneeAmbiguous,
    candidateAssignees: (localMatches.length > 0 ? localMatches : realUsers.filter((u) => u.id !== "local-debug-user"))
      .slice(0, 6)
      .map((u) => ({ id: u.id, fullName: u.fullName, department: u.department })),
    dueDate: detectedDue,
    priority: detectedPriority,
    tagIds: sample?.tagIds || [],
    tagNames: sample?.tagNames || [],
    recordType: (sample?.recordType as LinkableRecordType) || null,
    recordId: sample?.recordId || null,
    recordLabel: sample?.recordLabel || null,
    isDemoSample: true,
    maskedPiiCount: masked.maskedCount,
  }

  await logAiUsage({
    ctx,
    purpose: "nl_create_task",
    providerName: "demo_db",
    entityType: "todo",
    inputLength: masked.maskedText.length,
    outputLength: JSON.stringify(out).length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB örnek doğal dil görev önerisi sunuldu",
  })

  return out
}

// ── C) ÖNCELİK, SÜRE VE İŞ YÜKÜ TABANLI SORUMLU ÖNERİSİ ─────────────────────

export async function suggestTaskFieldsWithAi(
  ctx: UserAccessContext,
  input: { todoId?: string; title?: string; description?: string; recordType?: string | null }
): Promise<AiTaskSuggestionOutput> {
  const status = await assertAiGuards(ctx)
  let title = input.title || ""
  let desc = input.description || ""

  if (input.todoId) {
    const todo = await prisma.todo.findUnique({ where: { id: input.todoId } })
    if (!todo || todo.isDeleted) throw new NotesTasksDomainError("Görev bulunamadı.", 404, "NOT_FOUND")
    const acc = await canAccess({ ctx, entityType: "todo", entity: todo, action: "read" })
    if (!acc.allowed) throw new NotesTasksDomainError("Bu göreve erişim yetkiniz yok.", 403, "FORBIDDEN")
    title = title || todo.title
    desc = desc || todo.description || ""
  }

  // Faz 4 gerçek iş yükü verisini kullanarak en müsait sorumlu adaylarını belirle
  const [report, tags] = await Promise.all([
    buildTaskPerformanceReport(ctx, {}),
    prisma.tag.findMany({ where: { isActive: true } }),
  ])
  const sortedByAvailability = [...report.workloadByUser].sort(
    (a, b) => a.utilizationPct - b.utilizationPct
  )
  const leastLoaded = sortedByAvailability[0] ?? null
  const masked = maskPiiForAi(`${title}\n${desc}`, 1500)

  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Görev başlığı ve ekip iş yüküne göre öncelik, tahmini dakika, en uygun sorumlu (yalnızca verilen listeden) ve etiket öner. JSON: {\"priority\":\"low\"|\"medium\"|\"high\"|\"urgent\",\"estimatedMinutes\":number,\"recommendedAssigneeId\":string|null,\"assigneeReason\":string,\"suggestedTagIds\":string[],\"reasoning\":string}",
        prompt: `Görev: ${masked.maskedText}\nEkip iş yükü: ${JSON.stringify(
          sortedByAvailability.map((u) => ({
            id: u.userId,
            name: u.fullName,
            dept: u.department,
            utilizationPct: u.utilizationPct,
            openTasks: u.openTaskCount,
          }))
        )}\nEtiketler: ${JSON.stringify(tags.map((t: any) => ({ id: t.id, name: t.name })))}`,
      })
      const parsed = parseAiJsonResponse<any>(raw)
      if (parsed?.priority) {
        const pickedUser =
          sortedByAvailability.find((u) => u.userId === parsed.recommendedAssigneeId) ?? leastLoaded
        const matchedTags = tags.filter(
          (t: any) => Array.isArray(parsed.suggestedTagIds) && parsed.suggestedTagIds.includes(t.id)
        )
        const out: AiTaskSuggestionOutput = {
          priority: (["low", "medium", "high", "urgent"].includes(parsed.priority)
            ? parsed.priority
            : "medium") as TaskPriority,
          estimatedMinutes: Math.max(15, Math.min(960, Number(parsed.estimatedMinutes || 60))),
          recommendedAssigneeId: pickedUser?.userId ?? null,
          recommendedAssigneeName: pickedUser?.fullName ?? null,
          assigneeReason:
            parsed.assigneeReason ||
            (pickedUser ? `Mevcut iş yükü doluluğu %${pickedUser.utilizationPct} ile en dengeli aday.` : ""),
          suggestedTagIds: matchedTags.map((t: any) => t.id),
          suggestedTagNames: matchedTags.map((t: any) => t.name),
          reasoning: parsed.reasoning || "Görev kapsamı ve ekip kapasitesi birlikte değerlendirildi.",
          isDemoSample: false,
          maskedPiiCount: masked.maskedCount,
        }
        await logAiUsage({
          ctx,
          purpose: "task_suggest",
          providerName: adapter.name,
          entityType: "todo",
          entityId: input.todoId ?? null,
          inputLength: masked.maskedText.length,
          outputLength: JSON.stringify(out).length,
          maskedPiiCount: masked.maskedCount,
          success: true,
          summaryNote: "Görev öncelik ve sorumlu önerisi üretildi",
        })
        return out
      }
    } catch {
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Görev önerisi üretilemedi.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  const sample = await fetchDbDemoSample<Partial<AiTaskSuggestionOutput>>("task_suggest", ["default"])
  const out: AiTaskSuggestionOutput = {
    priority: (sample?.priority as TaskPriority) || "high",
    estimatedMinutes: Number(sample?.estimatedMinutes || 90),
    recommendedAssigneeId: leastLoaded?.userId ?? sample?.recommendedAssigneeId ?? null,
    recommendedAssigneeName: leastLoaded?.fullName ?? sample?.recommendedAssigneeName ?? null,
    assigneeReason: leastLoaded
      ? `${leastLoaded.fullName} (${leastLoaded.department}) şu an %${leastLoaded.utilizationPct} dolulukla en uygun kapasiteye sahip.`
      : sample?.assigneeReason || "İş yükü verisine göre dengeli aday önerildi.",
    suggestedTagIds: sample?.suggestedTagIds || [],
    suggestedTagNames: sample?.suggestedTagNames || [],
    reasoning: sample?.reasoning || "Benzer görevlerin süreleri ve güncel iş yükü dengesi baz alındı.",
    isDemoSample: true,
    maskedPiiCount: masked.maskedCount,
  }
  await logAiUsage({
    ctx,
    purpose: "task_suggest",
    providerName: "demo_db",
    entityType: "todo",
    entityId: input.todoId ?? null,
    inputLength: masked.maskedText.length,
    outputLength: JSON.stringify(out).length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB + canlı iş yükü görev önerisi sunuldu",
  })
  return out
}

// ── D) KAYIT BAĞLAM ÖZETİ (YALNIZCA ERİŞİLEBİLİR NOT VE GÖREVLERDEN) ────────

export async function summarizeRecordContextWithAi(
  ctx: UserAccessContext,
  input: { recordType: LinkableRecordType; recordId: string; allowConfidentialSend?: boolean }
): Promise<AiRecordContextSummaryOutput> {
  const status = await assertAiGuards(ctx)
  const recAccess = await canAccess({
    ctx,
    entityType: "record",
    recordType: input.recordType,
    recordId: input.recordId,
    action: "read",
  })
  if (!recAccess.allowed) {
    throw new NotesTasksDomainError("Bu kayda erişim yetkiniz yok.", 403, "FORBIDDEN")
  }

  const [notesRes, todosRes] = await Promise.all([
    listNotes(ctx, { recordType: input.recordType, recordId: input.recordId, take: 30 }),
    listTodos(ctx, { recordType: input.recordType, recordId: input.recordId, take: 50 }),
  ])

  // Gizli/özel notları açık onay yoksa bağlam özetinden hariç tut
  const usableNotes = notesRes.data.filter(
    (n) => (!n.isConfidential && n.visibility !== "private") || Boolean(input.allowConfidentialSend)
  )
  const combinedRaw = [
    ...usableNotes.map((n) => `Not: ${n.title} — ${n.content}`),
    ...todosRes.data.map((t) => `Görev (${t.status}, ${t.priority}): ${t.title}`),
  ].join("\n")
  const masked = maskPiiForAi(combinedRaw, 4000)

  if (status.mode === "live" && combinedRaw.trim().length > 0) {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Verilen ERP kaydına ait not ve görevleri özetle, tekrar eden konuları/anahtar kelimeleri ve açık riskleri listele. JSON: {\"summary\": string, \"recurringTopics\": string[], \"openRisks\": string[]}",
        prompt: masked.maskedText,
      })
      const parsed = parseAiJsonResponse<any>(raw)
      if (parsed?.summary) {
        const out: AiRecordContextSummaryOutput = {
          summary: parsed.summary,
          recurringTopics: Array.isArray(parsed.recurringTopics) ? parsed.recurringTopics.slice(0, 8) : [],
          openRisks: Array.isArray(parsed.openRisks) ? parsed.openRisks.slice(0, 6) : [],
          similarRecords: [],
          notesAnalyzedCount: usableNotes.length,
          tasksAnalyzedCount: todosRes.data.length,
          isDemoSample: false,
          maskedPiiCount: masked.maskedCount,
        }
        await logAiUsage({
          ctx,
          purpose: "record_context_summary",
          providerName: adapter.name,
          entityType: "record",
          entityId: input.recordId,
          recordType: input.recordType,
          recordId: input.recordId,
          inputLength: masked.maskedText.length,
          outputLength: out.summary.length,
          maskedPiiCount: masked.maskedCount,
          includedConfidential: Boolean(input.allowConfidentialSend),
          success: true,
          summaryNote: `${usableNotes.length} not ve ${todosRes.data.length} görev özetlendi`,
        })
        return out
      }
    } catch {
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Kayıt bağlam özeti üretilemedi.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  const sample = await fetchDbDemoSample<Partial<AiRecordContextSummaryOutput>>("record_context_summary", [
    input.recordType,
    "default",
  ])
  const out: AiRecordContextSummaryOutput = {
    summary:
      sample?.summary ||
      `Bu kayıt altında erişilebilir ${usableNotes.length} not ve ${todosRes.data.length} görev incelendi.`,
    recurringTopics: sample?.recurringTopics || [],
    openRisks: sample?.openRisks || [],
    similarRecords: sample?.similarRecords || [],
    notesAnalyzedCount: usableNotes.length,
    tasksAnalyzedCount: todosRes.data.length,
    isDemoSample: true,
    maskedPiiCount: masked.maskedCount,
  }
  await logAiUsage({
    ctx,
    purpose: "record_context_summary",
    providerName: "demo_db",
    entityType: "record",
    entityId: input.recordId,
    recordType: input.recordType,
    recordId: input.recordId,
    inputLength: masked.maskedText.length,
    outputLength: out.summary.length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB örnek kayıt bağlam özeti sunuldu",
  })
  return out
}

// ── E) DOĞAL DİLDE SORGU (YALNIZCA ÖNCEDEN TANIMLI SALT-OKUNUR ARAÇLARLA) ────

export async function answerNaturalLanguageQueryWithAi(
  ctx: UserAccessContext,
  input: { question: string }
): Promise<AiNaturalQueryOutput> {
  const status = await assertAiGuards(ctx)
  const question = (input.question || "").trim()
  if (!question || question.length < 3) {
    throw new NotesTasksDomainError("Lütfen bir soru yazın.", 400)
  }

  const masked = maskPiiForAi(question, 400)
  let picked = detectQueryToolFromTurkishQuestion(question)

  // Canlı modda AI yalnızca sabit araç adlarından birini seçer — ASLA SQL üretmez!
  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Kullanıcının sorusunu cevaplamak için yalnızca verilen sabit salt-okunur araç listesinden en uygun toolName seç. SQL veya ham sorgu yazma. JSON: {\"toolName\": string, \"keyword\": string, \"onlyMine\": boolean}",
        prompt: `Araçlar: ${JSON.stringify(SUPPORTED_AI_QUERY_TOOLS)}\nSoru: ${masked.maskedText}`,
      })
      const parsed = parseAiJsonResponse<{ toolName?: string; keyword?: string; onlyMine?: boolean }>(raw)
      if (parsed?.toolName && SUPPORTED_AI_QUERY_TOOLS.some((t) => t.name === parsed.toolName)) {
        picked = {
          toolName: parsed.toolName as SupportedAiQueryToolName,
          keyword: parsed.keyword || "",
          onlyMine: Boolean(parsed.onlyMine),
        }
      }
    } catch {
      // Kural tabanlı araç seçimine güvenli fallback
    }
  }

  // Yetki süzmeli salt-okunur aracı çalıştır
  const toolResult = await executeSafeAiQueryTool(ctx, picked.toolName, {
    keyword: picked.keyword,
    onlyMine: picked.onlyMine,
    question,
  })

  const isDemoSample = status.mode === "demo_sample"
  await logAiUsage({
    ctx,
    purpose: "nl_query",
    providerName: isDemoSample ? "demo_db" : status.providerName,
    entityType: "query",
    inputLength: masked.maskedText.length,
    outputLength: toolResult.answer.length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: isDemoSample,
    success: true,
    summaryNote: `Araç: ${toolResult.toolUsed} (${toolResult.items.length} sonuç)`,
  })

  return {
    ...toolResult,
    isDemoSample,
    maskedPiiCount: masked.maskedCount,
  }
}

// ── F) TOPLANTI NOTU OTOMASYONU (ÖZET + KARARLAR + AKSİYON ÖNERİLERİ) ───────

export async function assistMeetingNoteWithAi(
  ctx: UserAccessContext,
  input: { meetingTitle: string; transcriptOrNotes: string; meetingId?: string | null }
): Promise<AiMeetingAssistOutput> {
  const status = await assertAiGuards(ctx)
  const masked = maskPiiForAi(`${input.meetingTitle}\n${input.transcriptOrNotes}`, 4000)

  if (status.mode === "live") {
    const adapter = getAiTextProviderAdapter(status.providerName)
    const users = await prisma.user.findMany({ where: { isActive: true } })
    const userRoster = users.map((u: any) => ({ id: u.id, fullName: u.fullName || u.username }))
    try {
      const raw = await adapter.generate({
        modelName: status.modelName,
        expectJson: true,
        systemInstruction:
          "Toplantı notu/transkriptinden kısa özet, alınan kararlar ve düzenlenebilir aksiyon maddeleri üret. Sorumluları yalnızca verilen listeden seç. JSON: {\"summary\": string, \"decisions\": string[], \"actionItems\": [{\"title\": string, \"assigneeId\": string|null, \"dueDate\": \"YYYY-MM-DD\"|null, \"priority\": \"low\"|\"medium\"|\"high\"|\"urgent\"}]}",
        prompt: `Kullanıcılar: ${JSON.stringify(userRoster)}\nBugün: 2026-12-08\nToplantı:\n${masked.maskedText}`,
      })
      const parsed = parseAiJsonResponse<any>(raw)
      if (parsed?.summary) {
        const userMap = new Map(userRoster.map((u) => [u.id, u.fullName]))
        const actionItems: AiSuggestedActionTask[] = (parsed.actionItems ?? []).slice(0, 10).map((it: any) => {
          const uid = it.assigneeId && userMap.has(it.assigneeId) ? it.assigneeId : null
          return {
            title: String(it.title || "").slice(0, 180),
            description: it.description || null,
            assigneeId: uid,
            assigneeName: uid ? userMap.get(uid) ?? null : null,
            dueDate: it.dueDate || null,
            priority: (["low", "medium", "high", "urgent"].includes(it.priority) ? it.priority : "medium") as TaskPriority,
          }
        }).filter((a: AiSuggestedActionTask) => a.title.length > 0)

        const out: AiMeetingAssistOutput = {
          summary: parsed.summary,
          decisions: Array.isArray(parsed.decisions) ? parsed.decisions.slice(0, 8) : [],
          actionItems,
          isDemoSample: false,
          maskedPiiCount: masked.maskedCount,
        }
        await logAiUsage({
          ctx,
          purpose: "meeting_note_assist",
          providerName: adapter.name,
          entityType: "meeting",
          entityId: input.meetingId ?? null,
          inputLength: masked.maskedText.length,
          outputLength: out.summary.length,
          maskedPiiCount: masked.maskedCount,
          success: true,
          summaryNote: `Toplantı özeti ve ${actionItems.length} aksiyon önerildi`,
        })
        return out
      }
    } catch {
      if (!status.isDemoEnv) {
        throw new NotesTasksDomainError("Toplantı notu analizi başarısız.", 502, "AI_PROVIDER_ERROR")
      }
    }
  }

  const sample = await fetchDbDemoSample<Partial<AiMeetingAssistOutput>>("meeting_note_assist", ["default"])
  const out: AiMeetingAssistOutput = {
    summary: sample?.summary || "Toplantı notu özeti önerisi hazırlandı.",
    decisions: sample?.decisions || [],
    actionItems: sample?.actionItems || [],
    isDemoSample: true,
    maskedPiiCount: masked.maskedCount,
  }
  await logAiUsage({
    ctx,
    purpose: "meeting_note_assist",
    providerName: "demo_db",
    entityType: "meeting",
    entityId: input.meetingId ?? null,
    inputLength: masked.maskedText.length,
    outputLength: out.summary.length,
    maskedPiiCount: masked.maskedCount,
    isDemoFallback: true,
    success: true,
    summaryNote: "Demo DB örnek toplantı özeti ve aksiyonları sunuldu",
  })
  return out
}

// ── G) YÖNETİCİ AYARLARI & KULLANIM GÜNLÜĞÜ ─────────────────────────────────

export async function getAiAdminState(ctx: UserAccessContext): Promise<{
  config: AiAdminConfigDTO
  logs: AiUsageLogDTO[]
  users: Array<{ id: string; fullName: string; department: string | null; hasConsent: boolean }>
}> {
  const dbAny = prisma as any
  const [config, rawLogs, allUsers, consents] = await Promise.all([
    getOrInitAiConfig(ctx.branchId),
    dbAny.notesTasksAiUsageLog.findMany({ orderBy: { createdAt: "desc" }, take: 80 }).catch(() => []),
    prisma.user.findMany({ where: { isActive: true } }).catch(() => []),
    dbAny.notesTasksAiConsent.findMany().catch(() => []),
  ])

  const userNameMap = new Map<string, string>(
    allUsers.map((u: any) => [u.id, u.fullName || u.username])
  )
  const consentSet = new Set<string>(
    consents.filter((c: any) => c.accepted && !c.revokedAt).map((c: any) => c.userId)
  )

  const logs: AiUsageLogDTO[] = rawLogs.map((l: any) => ({
    id: l.id,
    userId: l.userId,
    userName: userNameMap.get(l.userId) ?? l.userId,
    purpose: l.purpose,
    providerName: l.providerName,
    entityType: l.entityType ?? null,
    entityId: l.entityId ?? null,
    recordType: l.recordType ?? null,
    recordId: l.recordId ?? null,
    inputLength: Number(l.inputLength ?? 0),
    outputLength: Number(l.outputLength ?? 0),
    maskedPiiCount: Number(l.maskedPiiCount ?? 0),
    includedConfidential: Boolean(l.includedConfidential),
    isDemoFallback: Boolean(l.isDemoFallback),
    success: l.success !== false,
    errorCode: l.errorCode ?? null,
    summaryNote: l.summaryNote ?? null,
    createdAt: toIsoString(l.createdAt),
  }))

  return {
    config,
    logs,
    users: allUsers.map((u: any) => ({
      id: u.id,
      fullName: u.fullName || u.username,
      department: u.department ?? null,
      hasConsent: consentSet.has(u.id),
    })),
  }
}

export async function updateAiAdminConfig(
  ctx: UserAccessContext,
  patch: Partial<{
    isEnabled: boolean
    providerName: string
    modelName: string
    dailyQuotaPerUser: number
    rateLimitPerMinute: number
    consentTextTemplate: string
    consentVersion: string
    userDisabledIds: string[]
  }>
): Promise<AiAdminConfigDTO> {
  const current = await getOrInitAiConfig(ctx.branchId)
  const data: Record<string, any> = { updatedById: ctx.userId }

  if (patch.isEnabled !== undefined) data.isEnabled = Boolean(patch.isEnabled)
  if (patch.providerName !== undefined) data.providerName = String(patch.providerName || "gemini").trim()
  if (patch.modelName !== undefined) data.modelName = String(patch.modelName || "gemini-2.5-flash").trim()
  if (patch.dailyQuotaPerUser !== undefined) {
    const q = Math.round(Number(patch.dailyQuotaPerUser))
    if (!Number.isFinite(q) || q < 1 || q > 500) {
      throw new NotesTasksDomainError("Günlük kullanıcı kotası 1–500 arasında olmalıdır.", 400)
    }
    data.dailyQuotaPerUser = q
  }
  if (patch.rateLimitPerMinute !== undefined) {
    const r = Math.round(Number(patch.rateLimitPerMinute))
    if (!Number.isFinite(r) || r < 1 || r > 60) {
      throw new NotesTasksDomainError("Dakikalık oran sınırı 1–60 arasında olmalıdır.", 400)
    }
    data.rateLimitPerMinute = r
  }
  if (patch.consentTextTemplate !== undefined) {
    const t = patch.consentTextTemplate.trim()
    if (!t || t.length > 2000) {
      throw new NotesTasksDomainError("Rıza metni 1–2000 karakter arasında olmalıdır.", 400)
    }
    data.consentTextTemplate = t
  }
  if (patch.consentVersion !== undefined) {
    data.consentVersion = String(patch.consentVersion || "v1").trim().slice(0, 20)
  }
  if (patch.userDisabledIds !== undefined) {
    data.userDisabledIdsJson = JSON.stringify(Array.from(new Set(patch.userDisabledIds)))
  }

  const updated = await (prisma as any).notesTasksAiConfig.update({
    where: { id: current.id },
    data,
  })

  await createAuditLog({
    userId: ctx.userId,
    action: "UPDATE",
    resource: "settings",
    resourceId: current.id,
    details: { entity: "NotesTasksAiConfig", fields: Object.keys(data), isEnabled: updated.isEnabled },
  }).catch(() => undefined)

  return mapConfigRow(updated)
}
