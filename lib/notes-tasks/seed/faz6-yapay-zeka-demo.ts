/**
 * Notlar & Görevler — Faz 6 Demo Seed Modülü (Yapay Zeka Yardımcıları)
 *
 * İçerik:
 * 1. Yönetici AI yapılandırması (`NotesTasksAiConfig` — 1 kullanıcı devre dışı, kota/oran/rıza şablonu)
 * 2. Veritabanı destekli 8 örnek AI çıktısı (`NotesTasksAiDemoOutput` — API anahtarı olmayan demo
 *    ortamında "Örnek çıktı" etiketiyle sunulur; kod içine sahte veri gömülmez)
 * 3. Kullanıcı AI rıza kayıtları (`NotesTasksAiConsent`)
 * 4. İçeriksiz AI kullanım günlükleri (`NotesTasksAiUsageLog` — yalnızca uzunluk & maskelenen PII sayısı)
 *
 * KURALLAR:
 * - Yalnızca DEMO ortamında çalışır (`lib/logistics/seed/framework.ts` demo kilidi).
 * - Tamamen idempotent ve eklemelidir; `ntf6-*` önekiyle tek komutla geri alınabilir.
 */

import type { LogisticsSeedModule } from "@/lib/logistics/seed/framework"

function pushIfMissing(db: Record<string, any[]>, col: string, rec: any): number {
  if (!Array.isArray(db[col])) db[col] = []
  if (db[col].some((r) => String(r?.id) === String(rec.id))) return 0
  db[col].push(rec)
  return 1
}

function pickFrom(db: Record<string, any[]>, col: string, index: number): any | null {
  const list = Array.isArray(db[col]) ? db[col] : []
  if (list.length === 0) return null
  return list[index % list.length]
}

export const faz6AiAssistantsDemoSeedModule: LogisticsSeedModule = {
  moduleKey: "notlar_gorevler_faz6_yapay_zeka_demo",
  phase: 6,
  seededIdPrefixes: ["ntf6-"],
  seededIdsByCollection: {
    notesTasksAiConfig: [],
    notesTasksAiConsent: [],
    notesTasksAiUsageLog: [],
    notesTasksAiDemoOutput: [],
  },
  rollback(db) {
    const cols = [
      "notesTasksAiConfig",
      "notesTasksAiConsent",
      "notesTasksAiUsageLog",
      "notesTasksAiDemoOutput",
    ]
    const removed: Record<string, number> = {}
    for (const col of cols) {
      const list = db[col]
      if (!Array.isArray(list)) continue
      const before = list.length
      db[col] = list.filter((rec) => !String(rec?.id ?? "").startsWith("ntf6-"))
      const diff = before - db[col].length
      if (diff > 0) removed[col] = diff
    }
    return removed
  },
  seed(db) {
    const inserted: Record<string, number> = {}
    let skippedExisting = 0

    const add = (col: string, rec: any) => {
      const count = pushIfMissing(db, col, rec)
      if (count > 0) {
        inserted[col] = (inserted[col] || 0) + count
      } else {
        skippedExisting++
      }
    }

    const branchId = pickFrom(db, "branch", 0)?.id ?? "local-debug-branch"
    const users = Array.isArray(db.user) ? db.user : []
    const findUserObj = (preferredId: string, fallbackIdx = 0) =>
      users.find((u) => u.id === preferredId) ??
      users[fallbackIdx % Math.max(1, users.length)] ?? {
        id: "user-admin",
        fullName: "Sistem Yöneticisi",
      }

    const admin = findUserObj("user-admin", 0)
    const sales = findUserObj("user-sales", 1)
    const dev = findUserObj("user-developer", 2)
    const acc = findUserObj("user-accountant", 5)
    const disabledUser =
      users.find((u) => u.id === "user-copywriter") ??
      users.find((u) => u.id !== admin.id && u.id !== sales.id && u.id !== dev.id) ??
      acc

    const cust01 = pickFrom(db, "customer", 0)
    const cust02 = pickFrom(db, "customer", 1)
    const note01 = pickFrom(db, "note", 0)
    const todo01 = pickFrom(db, "todo", 0)

    const now = new Date()
    const isoOffsetHours = (hours: number) =>
      new Date(now.getTime() + hours * 3_600_000).toISOString()
    const isoDateOffsetDays = (days: number) =>
      new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10)

    // 1. Yönetici AI Yapılandırması (1 kullanıcı devre dışı, kota & rıza şablonu)
    const existingBranchCfg = (db.notesTasksAiConfig || []).some(
      (c) => String(c?.branchId ?? "") === String(branchId)
    )
    if (!existingBranchCfg) {
      add("notesTasksAiConfig", {
        id: "ntf6-ai-cfg-01",
        branchId,
        isEnabled: true,
        providerName: "gemini",
        modelName: "gemini-2.5-flash",
        dailyQuotaPerUser: 30,
        rateLimitPerMinute: 6,
        consentTextTemplate:
          "Yapay zeka yardımcısı yalnızca erişim yetkiniz olan kayıtların kişisel verilerden (TC kimlik, telefon, e-posta, IBAN) arındırılmış özetini işler ve tüm çıktıları onayınıza öneri olarak sunar. Gizli veya özel işaretli notlar siz açıkça onaylamadıkça işlenmez.",
        consentVersion: "v1",
        speechProviderName: "none",
        userDisabledIdsJson: JSON.stringify([disabledUser.id]),
        updatedById: admin.id,
        createdAt: isoOffsetHours(-72),
        updatedAt: isoOffsetHours(-12),
      })
    } else {
      skippedExisting++
    }

    // 2. Veritabanı Destekli Demo Örnek AI Çıktıları (8 kayıt — kodda gömülü değil)
    const demoOutputs = [
      {
        id: "ntf6-demo-01",
        purpose: "note_summarize",
        matchKey: "default",
        title: "Not Özetleme Örnek Çıktısı",
        outputJson: JSON.stringify({
          summary:
            "Görüşmede teslimat zamanlaması, revize teklif kapsamı ve mutabakat takvimi değerlendirildi; açık kalan teknik ve finansal kontroller için takip adımları belirlendi.",
          keyPoints: [
            "Teklif revizyonu güncel birim fiyat ve teslimat koşullarıyla hazırlanacak.",
            "Sevkiyat penceresi operasyon ve depo ekibiyle önceden teyit edilecek.",
            "Cari mutabakat ve fatura kontrolü ay kapanışından önce tamamlanacak.",
          ],
        }),
      },
      {
        id: "ntf6-demo-02",
        purpose: "note_extract_actions",
        matchKey: "default",
        title: "Aksiyon Maddesi Çıkarma Örnek Çıktısı",
        outputJson: JSON.stringify({
          items: [
            {
              title: "Revize teklif taslağını hazırlayıp müşteri temsilcisine ilet",
              description: "Not içeriğindeki teslimat ve iskonto maddelerini güncelleyerek paylaş.",
              assigneeId: sales.id,
              assigneeName: sales.fullName,
              dueDate: isoDateOffsetDays(2),
              priority: "high",
            },
            {
              title: "Teknik uyumluluk ve operasyon planını teyit et",
              description: "Sevkiyat ve kurulum tarihlerinin kapasite planıyla çakışmadığını kontrol et.",
              assigneeId: dev.id,
              assigneeName: dev.fullName,
              dueDate: isoDateOffsetDays(3),
              priority: "medium",
            },
            {
              title: "Cari hesap mutabakat özetini hazırla",
              description: "Açık faturalar ve vade tarihlerini kontrol ederek finans onayına sun.",
              assigneeId: acc.id,
              assigneeName: acc.fullName,
              dueDate: isoDateOffsetDays(4),
              priority: "medium",
            },
          ],
        }),
      },
      {
        id: "ntf6-demo-03",
        purpose: "nl_create_task",
        matchKey: "default",
        title: "Doğal Dilde Görev Oluşturma Örnek Çıktısı",
        outputJson: JSON.stringify({
          title: "Müşteri için revize teklif taslağını hazırla",
          description: "Doğal dil girdisinden yapılandırılmış görev önerisi.",
          assigneeId: sales.id,
          assigneeName: sales.fullName,
          assigneeAmbiguous: false,
          candidateAssignees: [],
          dueDate: isoDateOffsetDays(1),
          priority: "urgent",
          tagIds: [],
          tagNames: ["Teklif", "Öncelikli"],
          recordType: cust01 ? "customer" : null,
          recordId: cust01?.id ?? null,
          recordLabel: cust01?.name ?? null,
        }),
      },
      {
        id: "ntf6-demo-04",
        purpose: "task_suggest",
        matchKey: "default",
        title: "Görev Öncelik, Süre & Sorumlu Önerisi Örnek Çıktısı",
        outputJson: JSON.stringify({
          priority: "high",
          estimatedMinutes: 90,
          recommendedAssigneeId: dev.id,
          recommendedAssigneeName: dev.fullName,
          assigneeReason: `${dev.fullName} mevcut açık görev ve haftalık iş yükü dengesine göre uygun aday olarak öne çıkıyor.`,
          suggestedTagIds: [],
          suggestedTagNames: ["Operasyon", "Takip"],
          reasoning:
            "Görev başlığı ve bağlı kayıt bağlamı kısa vadeli koordinasyon gerektirdiğinden Yüksek öncelik ve 90 dk tahmin önerildi.",
        }),
      },
      {
        id: "ntf6-demo-05",
        purpose: "record_context_summary",
        matchKey: "customer",
        title: "Müşteri Kayıt Bağlam Özeti Örnek Çıktısı",
        outputJson: JSON.stringify({
          summary:
            "Bu müşteri kaydına bağlı erişilebilir not ve görevlerde teklif güncellemesi, sevkiyat zamanlaması ve vade mutabakatı konuları öne çıkıyor.",
          recurringTopics: [
            "Teklif revizyonu ve birim fiyat teyidi",
            "Sevkiyat teslimat penceresi",
            "Cari vade ve ödeme mutabakatı",
          ],
          openRisks: [
            "Açık takip görevlerinden termin yaklaşan maddeler bulunuyor.",
            "Son toplantıda konuşulan teknik koşullar yazılı teyit bekliyor.",
          ],
          similarRecords: cust02
            ? [
                {
                  recordType: "customer",
                  recordId: cust02.id,
                  label: cust02.name || "Benzer Müşteri Kaydı",
                  reason: "Benzer teklif ve sevkiyat takip notları içeriyor",
                },
              ]
            : [],
        }),
      },
      {
        id: "ntf6-demo-06",
        purpose: "record_context_summary",
        matchKey: "default",
        title: "Genel Kayıt Bağlam Özeti Örnek Çıktısı",
        outputJson: JSON.stringify({
          summary:
            "Kayıtla ilişkili erişilebilir not ve görevler operasyonel koordinasyon, kontrol listesi takibi ve zamanında kapanış ihtiyacını gösteriyor.",
          recurringTopics: [
            "Operasyon kontrol listesi",
            "Termin ve onay takibi",
            "Birimler arası koordinasyon",
          ],
          openRisks: [
            "Bağımlı veya beklemede kalan görevlerin engelleri gözden geçirilmeli.",
          ],
          similarRecords: [],
        }),
      },
      {
        id: "ntf6-demo-07",
        purpose: "nl_query",
        matchKey: "default",
        title: "Doğal Dilde Sorgu Örnek Çıktısı",
        outputJson: JSON.stringify({
          question: "Geciken görevlerim neler?",
          toolUsed: "get_my_overdue_tasks",
          toolLabel: "Geciken Görevlerim",
          answer:
            "Erişim yetkiniz dahilindeki önceden tanımlı salt-okunur sorgu aracı çalıştırıldı. Vadesi geçmiş açık görevleriniz aşağıda listelenmiştir.",
          items: [],
        }),
      },
      {
        id: "ntf6-demo-08",
        purpose: "meeting_note_assist",
        matchKey: "default",
        title: "Toplantı Notu Özet & Aksiyon Örnek Çıktısı",
        outputJson: JSON.stringify({
          summary:
            "Toplantıda mevcut teslimat takvimi, kalite kontrol başlıkları ve önümüzdeki haftanın sorumluluk paylaşımı netleştirildi.",
          decisions: [
            "Haftalık operasyon durum değerlendirmesi her Pazartesi 09:30'da yapılacak.",
            "Kritik müşteri siparişleri için teslimat öncesi 24 saat teyit kontrolü uygulanacak.",
            "Açık revizyon talepleri ilgili ERP kayıtlarına bağlı görev olarak takip edilecek.",
          ],
          actionItems: [
            {
              title: "Toplantı kararlarını ilgili müşteri ve ekip ile paylaş",
              description: "Özet metni ve termin tarihlerini teyit et.",
              assigneeId: sales.id,
              assigneeName: sales.fullName,
              dueDate: isoDateOffsetDays(1),
              priority: "high",
            },
            {
              title: "Haftalık teslimat kontrol şablonunu güncelle",
              description: "Yeni teyit adımlarını kontrol listesine ekle.",
              assigneeId: dev.id,
              assigneeName: dev.fullName,
              dueDate: isoDateOffsetDays(3),
              priority: "medium",
            },
          ],
        }),
      },
    ]

    for (const sample of demoOutputs) {
      add("notesTasksAiDemoOutput", {
        ...sample,
        isDemoSample: true,
        createdAt: isoOffsetHours(-48),
      })
    }

    // 3. Kullanıcı AI Rıza Kayıtları (bazı kullanıcılar onaylı; diğerleri ilk kullanımda modalı görür)
    const consentUsers = [
      { id: "ntf6-consent-01", userId: admin.id, offset: -60 },
      { id: "ntf6-consent-02", userId: sales.id, offset: -40 },
      { id: "ntf6-consent-03", userId: dev.id, offset: -24 },
    ]
    for (const cu of consentUsers) {
      const existsForUser = (db.notesTasksAiConsent || []).some(
        (c) => String(c?.userId) === String(cu.userId)
      )
      if (!existsForUser) {
        add("notesTasksAiConsent", {
          id: cu.id,
          userId: cu.userId,
          consentVersion: "v1",
          accepted: true,
          acceptedAt: isoOffsetHours(cu.offset),
          revokedAt: null,
          updatedAt: isoOffsetHours(cu.offset),
        })
      } else {
        skippedExisting++
      }
    }

    // 4. İçeriksiz AI Kullanım Günlükleri (yalnızca uzunluk, amaç ve maskelenen PII sayısı)
    const usageLogs = [
      {
        id: "ntf6-log-01",
        userId: admin.id,
        purpose: "note_summarize",
        entityType: "note",
        entityId: note01?.id ?? null,
        recordType: note01?.recordType ?? null,
        recordId: note01?.recordId ?? null,
        inputLength: 640,
        outputLength: 215,
        maskedPiiCount: 2,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "Demo örnek özet sunuldu (2 kişisel veri maskelendi)",
        offset: -30,
      },
      {
        id: "ntf6-log-02",
        userId: sales.id,
        purpose: "note_extract_actions",
        entityType: "note",
        entityId: note01?.id ?? null,
        recordType: cust01 ? "customer" : null,
        recordId: cust01?.id ?? null,
        inputLength: 820,
        outputLength: 410,
        maskedPiiCount: 1,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "3 görev önerisi üretildi",
        offset: -26,
      },
      {
        id: "ntf6-log-03",
        userId: sales.id,
        purpose: "nl_create_task",
        entityType: "todo",
        entityId: null,
        recordType: cust01 ? "customer" : null,
        recordId: cust01?.id ?? null,
        inputLength: 58,
        outputLength: 190,
        maskedPiiCount: 0,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "Doğal dil görev önerisi üretildi",
        offset: -20,
      },
      {
        id: "ntf6-log-04",
        userId: dev.id,
        purpose: "task_suggest",
        entityType: "todo",
        entityId: todo01?.id ?? null,
        recordType: todo01?.recordType ?? null,
        recordId: todo01?.recordId ?? null,
        inputLength: 310,
        outputLength: 245,
        maskedPiiCount: 0,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "Öncelik, tahmini süre ve sorumlu önerildi",
        offset: -16,
      },
      {
        id: "ntf6-log-05",
        userId: admin.id,
        purpose: "record_context_summary",
        entityType: null,
        entityId: null,
        recordType: cust01 ? "customer" : "order",
        recordId: cust01?.id ?? null,
        inputLength: 1120,
        outputLength: 390,
        maskedPiiCount: 3,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "Kayıt bağlam özeti üretildi (3 kişisel veri maskelendi)",
        offset: -10,
      },
      {
        id: "ntf6-log-06",
        userId: admin.id,
        purpose: "nl_query",
        entityType: null,
        entityId: null,
        recordType: null,
        recordId: null,
        inputLength: 34,
        outputLength: 180,
        maskedPiiCount: 0,
        includedConfidential: false,
        isDemoFallback: false,
        success: true,
        errorCode: null,
        summaryNote: "Tanımlı sorgu aracı: get_my_overdue_tasks",
        offset: -6,
      },
      {
        id: "ntf6-log-07",
        userId: sales.id,
        purpose: "meeting_note_assist",
        entityType: "note",
        entityId: null,
        recordType: null,
        recordId: null,
        inputLength: 940,
        outputLength: 430,
        maskedPiiCount: 1,
        includedConfidential: false,
        isDemoFallback: true,
        success: true,
        errorCode: null,
        summaryNote: "Toplantı özeti ve 2 aksiyon önerisi üretildi",
        offset: -3,
      },
      {
        id: "ntf6-log-08",
        userId: disabledUser.id,
        purpose: "note_summarize",
        entityType: "note",
        entityId: note01?.id ?? null,
        recordType: null,
        recordId: null,
        inputLength: 0,
        outputLength: 0,
        maskedPiiCount: 0,
        includedConfidential: false,
        isDemoFallback: false,
        success: false,
        errorCode: "AI_DISABLED",
        summaryNote: "Kullanıcı bazlı AI erişimi kapalı olduğu için reddedildi",
        offset: -2,
      },
    ]

    for (const log of usageLogs) {
      const { offset, ...rest } = log
      add("notesTasksAiUsageLog", {
        ...rest,
        branchId,
        providerName: "gemini",
        createdAt: isoOffsetHours(offset),
      })
    }

    return {
      moduleKey: this.moduleKey,
      phase: this.phase,
      inserted,
      skippedExisting,
      notes: [
        `Faz 6 AI yapılandırması (${disabledUser.fullName} kullanıcı bazlı devre dışı)`,
        `${demoOutputs.length} adet veritabanı destekli demo örnek AI çıktısı ("Örnek çıktı")`,
        `${consentUsers.length} kullanıcı rıza kaydı ve ${usageLogs.length} içeriksiz AI kullanım günlüğü`,
      ],
    }
  },
}
