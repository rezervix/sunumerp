/**
 * Takvim Modülü — Harici Servis Sağlayıcı Adaptörü Arayüzleri
 *
 * KURAL A.7:
 * Google Calendar / Microsoft Outlook / CalDAV senkronu, video konferans
 * (Zoom / Teams / Google Meet) ve SMS gibi hesap/anahtar gerektiren dış servisler
 * yalnızca arayüz + yapılandırma tespiti olarak kurulur.
 * Hesap/anahtar yoksa gerçek bağlantı yazılmaz, anahtar istenmez ve arayüzde
 * ilgili düğmeler (demo dahil) GÖSTERİLMEZ.
 */

export type ExternalCalendarProviderId = "google_calendar" | "microsoft_outlook" | "caldav"
export type VideoConferenceProviderId = "zoom" | "microsoft_teams" | "google_meet"
export type SmsProviderId = "sms_gateway"

export interface ExternalCalendarSyncAdapter {
  readonly id: ExternalCalendarProviderId
  readonly displayName: string
  isConfigured(): boolean
  pullEvents(input: { userId: string; fromIso: string; toIso: string }): Promise<{
    syncedCount: number
    skippedCount: number
  }>
  pushEvent(input: { userId: string; eventId: string }): Promise<{ externalId: string }>
}

export interface VideoConferenceAdapter {
  readonly id: VideoConferenceProviderId
  readonly displayName: string
  isConfigured(): boolean
  createMeeting(input: {
    title: string
    startIso: string
    endIso: string
    timezone: string
  }): Promise<{ joinUrl: string; meetingId: string }>
}

export interface SmsNotificationAdapter {
  readonly id: SmsProviderId
  readonly displayName: string
  isConfigured(): boolean
  sendReminder(input: { toPhone: string; message: string }): Promise<{ messageId: string }>
}

export interface CalendarExternalCapabilities {
  calendarSync: Array<{ id: ExternalCalendarProviderId; displayName: string; configured: boolean }>
  videoProviders: Array<{ id: VideoConferenceProviderId; displayName: string; configured: boolean }>
  sms: { id: SmsProviderId; displayName: string; configured: boolean }
}

function hasEnv(...keys: string[]): boolean {
  return keys.every((k) => Boolean(process.env[k] && process.env[k]!.trim().length > 0))
}

class UnconfiguredCalendarSyncAdapter implements ExternalCalendarSyncAdapter {
  constructor(
    public readonly id: ExternalCalendarProviderId,
    public readonly displayName: string,
    private readonly requiredEnvKeys: string[]
  ) {}

  isConfigured(): boolean {
    return hasEnv(...this.requiredEnvKeys)
  }

  async pullEvents(): Promise<{ syncedCount: number; skippedCount: number }> {
    throw new Error(`${this.displayName} entegrasyonu bu ortamda yapılandırılmamış.`)
  }

  async pushEvent(): Promise<{ externalId: string }> {
    throw new Error(`${this.displayName} entegrasyonu bu ortamda yapılandırılmamış.`)
  }
}

class UnconfiguredVideoAdapter implements VideoConferenceAdapter {
  constructor(
    public readonly id: VideoConferenceProviderId,
    public readonly displayName: string,
    private readonly requiredEnvKeys: string[]
  ) {}

  isConfigured(): boolean {
    return hasEnv(...this.requiredEnvKeys)
  }

  async createMeeting(): Promise<{ joinUrl: string; meetingId: string }> {
    throw new Error(`${this.displayName} video konferans adaptörü bu ortamda yapılandırılmamış.`)
  }
}

class UnconfiguredSmsAdapter implements SmsNotificationAdapter {
  public readonly id: SmsProviderId = "sms_gateway"
  public readonly displayName = "SMS Bildirim Servisi"

  isConfigured(): boolean {
    return hasEnv("SMS_PROVIDER_API_KEY", "SMS_PROVIDER_ENDPOINT")
  }

  async sendReminder(): Promise<{ messageId: string }> {
    throw new Error("SMS sağlayıcı adaptörü bu ortamda yapılandırılmamış.")
  }
}

export const EXTERNAL_CALENDAR_ADAPTERS: ExternalCalendarSyncAdapter[] = [
  new UnconfiguredCalendarSyncAdapter("google_calendar", "Google Takvim", [
    "GOOGLE_CALENDAR_CLIENT_ID",
    "GOOGLE_CALENDAR_CLIENT_SECRET",
  ]),
  new UnconfiguredCalendarSyncAdapter("microsoft_outlook", "Microsoft Outlook / 365", [
    "MICROSOFT_GRAPH_CLIENT_ID",
    "MICROSOFT_GRAPH_CLIENT_SECRET",
  ]),
  new UnconfiguredCalendarSyncAdapter("caldav", "CalDAV Sunucusu", [
    "CALDAV_SERVER_URL",
    "CALDAV_SERVICE_SECRET",
  ]),
]

export const VIDEO_CONFERENCE_ADAPTERS: VideoConferenceAdapter[] = [
  new UnconfiguredVideoAdapter("zoom", "Zoom", ["ZOOM_CLIENT_ID", "ZOOM_CLIENT_SECRET"]),
  new UnconfiguredVideoAdapter("microsoft_teams", "Microsoft Teams", [
    "MICROSOFT_GRAPH_CLIENT_ID",
    "MICROSOFT_GRAPH_CLIENT_SECRET",
  ]),
  new UnconfiguredVideoAdapter("google_meet", "Google Meet", [
    "GOOGLE_CALENDAR_CLIENT_ID",
    "GOOGLE_CALENDAR_CLIENT_SECRET",
  ]),
]

export const SMS_NOTIFICATION_ADAPTER: SmsNotificationAdapter = new UnconfiguredSmsAdapter()

/**
 * Yalnızca gerçekten ortam değişkenleriyle yapılandırılmış dış servisleri bildirir.
 * Demo ortamında da sahte bağlantı döndürmez.
 */
export function getExternalCalendarCapabilities(): CalendarExternalCapabilities {
  return {
    calendarSync: EXTERNAL_CALENDAR_ADAPTERS.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      configured: a.isConfigured(),
    })),
    videoProviders: VIDEO_CONFERENCE_ADAPTERS.map((a) => ({
      id: a.id,
      displayName: a.displayName,
      configured: a.isConfigured(),
    })),
    sms: {
      id: SMS_NOTIFICATION_ADAPTER.id,
      displayName: SMS_NOTIFICATION_ADAPTER.displayName,
      configured: SMS_NOTIFICATION_ADAPTER.isConfigured(),
    },
  }
}
