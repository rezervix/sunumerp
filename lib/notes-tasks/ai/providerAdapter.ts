/**
 * Yapay Zeka Sağlayıcı Adaptör Katmanı
 *
 * - Mevcut `lib/gemini.ts` (`generateWithRotation`) altyapısını yeniden kullanır;
 *   ikinci bir AI istemcisi kurmaz, API anahtarını koda gömmez (yalnızca ortam değişkeninden okur).
 * - Sağlayıcı değişirse yalnızca yapılandırma (`NOTES_TASKS_AI_PROVIDER` veya DB `providerName`)
 *   değişir; iş kuralları adaptör arayüzü üzerinden çalışır.
 * - Konuşma-metin (Speech-to-Text) ve harici toplantı (Zoom/Meet) entegrasyonları için
 *   temiz adaptör arayüzleri tanımlıdır; anahtar/sağlayıcı yoksa `isConfigured() === false` döner.
 */

import { generateWithRotation } from "@/lib/gemini"

export interface AiGenerateRequest {
  prompt: string
  systemInstruction: string
  modelName?: string
  expectJson?: boolean
}

export interface AiTextProviderAdapter {
  readonly name: string
  isConfigured(): boolean
  generate(req: AiGenerateRequest): Promise<string>
}

export interface SpeechToTextProviderAdapter {
  readonly name: string
  isConfigured(): boolean
  transcribeAudio(audioBuffer: Buffer, mimeType: string, language?: string): Promise<{ text: string }>
}

export interface ExternalMeetingAdapter {
  readonly name: string
  isConfigured(): boolean
  fetchMeetingTranscript(externalMeetingId: string): Promise<{ title?: string; transcript: string } | null>
}

function hasGeminiEnvKey(): boolean {
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0) return true
  if (process.env.GEMINI_API_KEY_1 && process.env.GEMINI_API_KEY_1.trim().length > 0) return true
  return false
}

class GeminiTextProviderAdapter implements AiTextProviderAdapter {
  readonly name = "gemini"

  isConfigured(): boolean {
    return hasGeminiEnvKey()
  }

  async generate(req: AiGenerateRequest): Promise<string> {
    if (!this.isConfigured()) {
      throw new Error("AI_KEY_NOT_CONFIGURED")
    }
    const model = req.modelName || process.env.NOTES_TASKS_AI_MODEL || "gemini-2.5-flash"
    const promptWithFormat = req.expectJson
      ? `${req.prompt}\n\nYALNIZCA geçerli JSON döndür, ek açıklama veya markdown kod bloğu ekleme.`
      : req.prompt
    return generateWithRotation(promptWithFormat, model, req.systemInstruction)
  }
}

class UnconfiguredSpeechAdapter implements SpeechToTextProviderAdapter {
  readonly name = "none"

  isConfigured(): boolean {
    const provider = (process.env.SPEECH_TO_TEXT_PROVIDER || "").trim().toLowerCase()
    const key = (process.env.SPEECH_TO_TEXT_API_KEY || "").trim()
    return Boolean(provider && provider !== "none" && key)
  }

  async transcribeAudio(): Promise<{ text: string }> {
    throw new Error("Konuşma-metin (Speech-to-Text) sağlayıcı anahtarı yapılandırılmamış.")
  }
}

class UnconfiguredExternalMeetingAdapter implements ExternalMeetingAdapter {
  readonly name = "none"

  isConfigured(): boolean {
    return false
  }

  async fetchMeetingTranscript(): Promise<null> {
    return null
  }
}

const geminiAdapter = new GeminiTextProviderAdapter()
const speechAdapter = new UnconfiguredSpeechAdapter()
const externalMeetingAdapter = new UnconfiguredExternalMeetingAdapter()

export function getAiTextProviderAdapter(preferredProvider?: string | null): AiTextProviderAdapter {
  const provider = (preferredProvider || process.env.NOTES_TASKS_AI_PROVIDER || "gemini").toLowerCase()
  if (provider === "gemini") return geminiAdapter
  // Gelecekte eklenecek diğer sağlayıcılar için aynı arayüz
  return geminiAdapter
}

export function getSpeechToTextAdapter(): SpeechToTextProviderAdapter {
  return speechAdapter
}

export function getExternalMeetingAdapter(): ExternalMeetingAdapter {
  return externalMeetingAdapter
}

/**
 * AI'dan dönen JSON metnini (markdown ```json blokları dahil) güvenli biçimde ayrıştırır.
 */
export function parseAiJsonResponse<T>(raw: string): T | null {
  if (!raw) return null
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim()
  try {
    return JSON.parse(cleaned) as T
  } catch {
    const firstBrace = cleaned.indexOf("{")
    const lastBrace = cleaned.lastIndexOf("}")
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T
      } catch {
        return null
      }
    }
    return null
  }
}
