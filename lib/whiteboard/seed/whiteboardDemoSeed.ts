/**
 * Sunum ERP — Akıllı Beyaz Tahta & Zihin Haritası Demo Seed Modülü
 *
 * Tüm demo verilerini (24 hazır şablon + 4 kurumsal senaryo panosu + nesneler,
 * bağlantılar, çerçeveler, katmanlar, yorumlar, etiketler, versiyonlar, izinler,
 * ERP bağlantıları, ek dosyalar ve tarihçe) mevcut sahte veritabanına
 * (`storage/ajans-kutuphanesi/.local-db.json`) güvenli, yedekli ve idempotent olarak ekler.
 */

import {
  executeLogisticsDemoRollback,
  executeLogisticsDemoSeed,
  type LogisticsSeedModule,
} from "@/lib/logistics/seed/framework"
import {
  DEFAULT_BOARD_SETTINGS,
  DEFAULT_MINDMAP_CHILD_STYLE,
  DEFAULT_MINDMAP_ROOT_STYLE,
  DEFAULT_SHAPE_STYLE,
  DEFAULT_STICKY_STYLE,
} from "../constants"
import { buildAll24SystemTemplates } from "../templateCatalog"
import type {
  Board,
  BoardAttachment,
  BoardComment,
  BoardConnection,
  BoardErpLink,
  BoardFrame,
  BoardHistory,
  BoardLayer,
  BoardMember,
  BoardObject,
  BoardPermission,
  BoardTag,
  BoardVersion,
} from "../types"

const SEED_PREFIX = "wb-seed-"
const NOW = "2026-12-08T10:00:00.000Z"

function insertIdempotent(db: Record<string, any[]>, col: string, records: any[], inserted: Record<string, number>): number {
  if (!Array.isArray(db[col])) db[col] = []
  const existing = new Set(db[col].map((r: any) => String(r?.id ?? "")))
  let skipped = 0
  let added = 0
  for (const rec of records) {
    if (existing.has(String(rec.id))) {
      skipped++
      continue
    }
    db[col].push(rec)
    existing.add(String(rec.id))
    added++
  }
  inserted[col] = (inserted[col] || 0) + added
  return skipped
}

function buildSeedRecords() {
  const templates = buildAll24SystemTemplates(NOW)

  // ── 4 GERÇEKÇİ KURUMSAL SENARYO PANOSU ───────────────────────────────────
  const boards: Board[] = [
    {
      id: "wb-seed-board-project-01",
      title: "Ziraat Bankası 2026 Dijital Kampanya — Proje Panosu",
      description:
        "Proje ana hedefi, departman sorumlulukları, kilometre taşları, ERP görev bağlantıları ve kreatif teslimat akışı.",
      category: "project",
      visibility: "project",
      department: "Kreatif & Tasarım",
      branchId: "local-debug-branch",
      ownerId: "local-debug-user",
      ownerName: "Murat Çiçek",
      projectId: "proj-01",
      customerId: "cust-01",
      favoriteByUserIds: ["local-debug-user", "user-admin", "user-art-director"],
      isArchived: false,
      isDeleted: false,
      settings: { ...DEFAULT_BOARD_SETTINGS, defaultViewport: { x: 40, y: 30, zoom: 0.85 } },
      revision: 4,
      lastOpenedAt: "2026-12-08T09:45:00.000Z",
      createdAt: "2026-11-28T09:00:00.000Z",
      updatedAt: "2026-12-08T09:45:00.000Z",
    },
    {
      id: "wb-seed-board-sales-02",
      title: "Kurumsal Satış Süreci & Teklif Hunisi (Migros & Teknosa)",
      description:
        "Potansiyel müşteri yakalama, ihtiyaç analizi, teklif oluşturma, sözleşme onayı ve tahsilat aşamaları.",
      category: "sales",
      visibility: "team",
      department: "Satış & CRM",
      branchId: "local-debug-branch",
      ownerId: "local-debug-user",
      ownerName: "Murat Çiçek",
      projectId: "proj-02",
      customerId: "cust-02",
      favoriteByUserIds: ["local-debug-user", "user-admin"],
      isArchived: false,
      isDeleted: false,
      settings: { ...DEFAULT_BOARD_SETTINGS, defaultViewport: { x: 40, y: 30, zoom: 0.82 } },
      revision: 3,
      lastOpenedAt: "2026-12-07T16:20:00.000Z",
      createdAt: "2026-11-25T11:00:00.000Z",
      updatedAt: "2026-12-07T16:20:00.000Z",
    },
    {
      id: "wb-seed-board-ops-03",
      title: "İşletme Operasyonu: Mal Kabul, WMS & Teslimat Süreci",
      description:
        "Operasyon başlangıcı, kalite kontrol karar noktaları, stok yerleşimi, personel sorumlulukları ve destek akışı.",
      category: "operation",
      visibility: "department",
      department: "Operasyon & Lojistik",
      branchId: "local-debug-branch",
      ownerId: "user-admin",
      ownerName: "Sistem Yöneticisi",
      projectId: null,
      customerId: null,
      favoriteByUserIds: ["user-admin"],
      isArchived: false,
      isDeleted: false,
      settings: { ...DEFAULT_BOARD_SETTINGS, backgroundPattern: "grid", defaultViewport: { x: 40, y: 30, zoom: 0.85 } },
      revision: 2,
      lastOpenedAt: "2026-12-06T14:10:00.000Z",
      createdAt: "2026-11-20T08:30:00.000Z",
      updatedAt: "2026-12-06T14:10:00.000Z",
    },
    {
      id: "wb-seed-board-mindmap-04",
      title: "2026–2027 Ajans Büyüme & Ürün Stratejisi Zihin Haritası",
      description:
        "Yönetim kurulu büyüme hedefleri, şube yaygınlaştırma, AI video otomasyonu ve finansal bütçe zihin haritası.",
      category: "mindmap",
      visibility: "shared",
      department: "Yönetim Kurulu",
      branchId: "local-debug-branch",
      ownerId: "local-debug-user",
      ownerName: "Murat Çiçek",
      projectId: null,
      customerId: null,
      favoriteByUserIds: ["local-debug-user", "user-admin"],
      isArchived: false,
      isDeleted: false,
      settings: { ...DEFAULT_BOARD_SETTINGS, defaultViewport: { x: 60, y: 50, zoom: 0.9 } },
      revision: 2,
      lastOpenedAt: "2026-12-08T08:15:00.000Z",
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-08T08:15:00.000Z",
    },
  ]

  // ── ETİKETLER ────────────────────────────────────────────────────────────
  const tags: BoardTag[] = [
    { id: "wb-seed-tag-urgent", boardId: null, name: "Kritik Öncelik", color: "#C42B31", category: "priority", createdById: "local-debug-user", createdAt: NOW },
    { id: "wb-seed-tag-erp", boardId: null, name: "ERP Bağlı", color: "#1267E6", category: "system", createdById: "local-debug-user", createdAt: NOW },
    { id: "wb-seed-tag-approval", boardId: null, name: "Onay Bekliyor", color: "#9A5B00", category: "status", createdById: "local-debug-user", createdAt: NOW },
    { id: "wb-seed-tag-done", boardId: null, name: "Tamamlandı", color: "#0B7A3E", category: "status", createdById: "local-debug-user", createdAt: NOW },
    { id: "wb-seed-tag-creative", boardId: "wb-seed-board-project-01", name: "Kreatif", color: "#6D28D9", category: "dept", createdById: "user-art-director", createdAt: NOW },
    { id: "wb-seed-tag-sales", boardId: "wb-seed-board-sales-02", name: "Kurumsal Satış", color: "#0284C7", category: "dept", createdById: "local-debug-user", createdAt: NOW },
  ]

  // ── KATMANLAR ────────────────────────────────────────────────────────────
  const layers: BoardLayer[] = [
    // Board 1
    { id: "wb-seed-layer-b1-plan", boardId: "wb-seed-board-project-01", name: "1. Ana Plan & Çerçeveler", orderIndex: 0, visible: true, locked: false, opacity: 1, color: "#1267E6", createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-layer-b1-erp", boardId: "wb-seed-board-project-01", name: "2. ERP Görev & Kayıt Kartları", orderIndex: 1, visible: true, locked: false, opacity: 1, color: "#0B7A3E", createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-layer-b1-notes", boardId: "wb-seed-board-project-01", name: "3. Ekip Notları & Kontrol Listesi", orderIndex: 2, visible: true, locked: false, opacity: 1, color: "#9A5B00", createdById: "user-art-director", createdAt: NOW, updatedAt: NOW },
    // Board 2
    { id: "wb-seed-layer-b2-flow", boardId: "wb-seed-board-sales-02", name: "Satış Akışı & Aşamalar", orderIndex: 0, visible: true, locked: false, opacity: 1, color: "#1267E6", createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-layer-b2-erp", boardId: "wb-seed-board-sales-02", name: "CRM & Teklif Kartları", orderIndex: 1, visible: true, locked: false, opacity: 1, color: "#0B7A3E", createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    // Board 3
    { id: "wb-seed-layer-b3-ops", boardId: "wb-seed-board-ops-03", name: "Operasyon Akış Şeması", orderIndex: 0, visible: true, locked: false, opacity: 1, color: "#07254A", createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-layer-b3-ctrl", boardId: "wb-seed-board-ops-03", name: "Kontrol Noktaları & WMS", orderIndex: 1, visible: true, locked: false, opacity: 1, color: "#1267E6", createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    // Board 4
    { id: "wb-seed-layer-b4-mm", boardId: "wb-seed-board-mindmap-04", name: "Strateji Zihin Haritası", orderIndex: 0, visible: true, locked: false, opacity: 1, color: "#07254A", createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
  ]

  // ── ÇERÇEVELER & BÖLÜMLER ────────────────────────────────────────────────
  const frames: BoardFrame[] = [
    // Board 1: Proje Yönetimi (4 Sunum Slaytı / Bölümü)
    {
      id: "wb-seed-frame-b1-goal",
      boardId: "wb-seed-board-project-01",
      title: "1. Proje Ana Hedefi & Müşteri Kapsamı",
      sectionType: "frame",
      description: "Ziraat Bankası 2026 Dijital İletişim Kampanyası ana ERP bağlantıları ve kapsam özeti.",
      x: 40, y: 40, width: 640, height: 390,
      color: "#FFFFFF", borderColor: "#BBD7FD", headerBg: "#EEF5FF",
      zIndex: 0, layerId: "wb-seed-layer-b1-plan", orderIndex: 0,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-frame-b1-depts",
      boardId: "wb-seed-board-project-01",
      title: "2. Departman Görevleri & Sorumlular",
      sectionType: "section",
      description: "Kreatif, İçerik ve Yazılım birimlerinin çift yönlü ERP görev kartları.",
      x: 720, y: 40, width: 680, height: 390,
      color: "#FFFFFF", borderColor: "#A7DFBA", headerBg: "#E7F6EC",
      zIndex: 0, layerId: "wb-seed-layer-b1-plan", orderIndex: 1,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-frame-b1-stages",
      boardId: "wb-seed-board-project-01",
      title: "3. Proje Aşamaları, Kilometre Taşları & Bütçe",
      sectionType: "frame",
      description: "Teslimat fazları tablosu, hakediş bağlantısı ve brandbook dokümanı.",
      x: 40, y: 470, width: 820, height: 370,
      color: "#FFFFFF", borderColor: "#F5C97B", headerBg: "#FFF4DC",
      zIndex: 0, layerId: "wb-seed-layer-b1-plan", orderIndex: 2,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-frame-b1-check",
      boardId: "wb-seed-board-project-01",
      title: "4. Yayın Öncesi Kontrol & Takvim",
      sectionType: "frame",
      description: "Yayın hazırlık maddeleri ve müşteri kreatif onay toplantısı.",
      x: 900, y: 470, width: 500, height: 370,
      color: "#FFFFFF", borderColor: "#D4C2FC", headerBg: "#F3EEFF",
      zIndex: 0, layerId: "wb-seed-layer-b1-plan", orderIndex: 3,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },

    // Board 2: Satış Süreci
    {
      id: "wb-seed-frame-b2-funnel",
      boardId: "wb-seed-board-sales-02",
      title: "1. Kurumsal Satış Süreci Akışı (Lead → Kapanış)",
      sectionType: "frame",
      description: "Potansiyel müşteriden sözleşme ve tahsilata kadar standart satış aşamaları.",
      x: 40, y: 40, width: 1320, height: 380,
      color: "#FFFFFF", borderColor: "#BBD7FD", headerBg: "#EEF5FF",
      zIndex: 0, layerId: "wb-seed-layer-b2-flow", orderIndex: 0,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-frame-b2-deals",
      boardId: "wb-seed-board-sales-02",
      title: "2. Aktif Teklifler, Sözleşme & Finansal Takip",
      sectionType: "section",
      description: "ERP hesaplama, teklif ve gelir kayıtlarına bağlı fırsat kartları.",
      x: 40, y: 460, width: 1320, height: 340,
      color: "#FFFFFF", borderColor: "#A7DFBA", headerBg: "#E7F6EC",
      zIndex: 0, layerId: "wb-seed-layer-b2-flow", orderIndex: 1,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },

    // Board 3: İşletme Operasyonu
    {
      id: "wb-seed-frame-b3-flow",
      boardId: "wb-seed-board-ops-03",
      title: "1. Operasyon İş Akışı & Karar Noktaları",
      sectionType: "frame",
      description: "Mal kabul, soğuk zincir kalite kontrol ve WMS depo yerleşimi akışı.",
      x: 40, y: 40, width: 1260, height: 400,
      color: "#FFFFFF", borderColor: "#BBD7FD", headerBg: "#EEF5FF",
      zIndex: 0, layerId: "wb-seed-layer-b3-ops", orderIndex: 0,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-frame-b3-resp",
      boardId: "wb-seed-board-ops-03",
      title: "2. Sorumluluk Matrisi & Destek İzleme",
      sectionType: "section",
      description: "Personel sorumlulukları, stok kartı bağlantısı ve açık teknik destek talepleri.",
      x: 40, y: 480, width: 1260, height: 330,
      color: "#FFFFFF", borderColor: "#F5C97B", headerBg: "#FFF4DC",
      zIndex: 0, layerId: "wb-seed-layer-b3-ops", orderIndex: 1,
      locked: false, hidden: false, collapsed: false, version: 1,
      createdById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
  ]

  // ── NESNELER ─────────────────────────────────────────────────────────────
  const objects: BoardObject[] = [
    // ============== SENARYO 1: PROJE YÖNETİMİ ==============
    {
      id: "wb-seed-obj-b1-proj",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 70, y: 110, width: 280, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-goal",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#1267E6", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Ziraat Bankası 2026 Dijital İletişim Kampanyası",
        description: "360° sosyal medya lansmanı, Reels prodüksiyonları ve influencer yönetimi (%65 tamamlandı).",
        status: "active",
        priority: "high",
        assigneeId: "local-debug-user",
        assigneeName: "Murat Çiçek",
        dueDate: "2026-11-27T13:11:14.404Z",
        erpLinkId: "wb-seed-link-b1-proj",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-cust",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 380, y: 110, width: 270, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-goal",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#07254A", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Ziraat Bankası A.Ş. (Ahmet Yılmaz)",
        description: "A Segment Kurumsal Müşteri · Haftalık metrik raporu ve A/B reklam testleri talep ediliyor.",
        status: "active",
        priority: "high",
        erpLinkId: "wb-seed-link-b1-cust",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-goal-note",
      boardId: "wb-seed-board-project-01",
      type: "sticky",
      x: 70, y: 280, width: 580, height: 120, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b1-notes", frameId: "wb-seed-frame-b1-goal",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_STICKY_STYLE, backgroundColor: "#EEF5FF", borderColor: "#BBD7FD" },
      content: {
        title: "Proje Ana Hedefi (KPI)",
        text: "Tarım kredileri ve gençlik bankacılığı kampanyasında 4.5M+ organik erişim, %4.2 tıklama oranı ve sıfır gecikmeli haftalık kreatif teslimi.",
        category: "Ana Hedef",
        assigneeId: "local-debug-user",
        assigneeName: "Murat Çiçek",
        priority: "high",
      },
      tagIds: ["wb-seed-tag-creative"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-todo1",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 750, y: 110, width: 300, height: 145, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-depts",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#C42B31", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Ziraat Bankası 2027 Q1 Kampanya Brifing Revizyonu",
        description: "Müşteri görüşmesinde talep edilen görsel revizyonların ve takvim güncellemesinin tamamlanması.",
        status: "in_progress",
        priority: "urgent",
        assigneeId: "user-art-director",
        assigneeName: "Melis Şen",
        dueDate: "2026-12-05T17:00:00.000Z",
        erpLinkId: "wb-seed-link-b1-todo1",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-urgent", "wb-seed-tag-creative"],
      version: 1, createdById: "local-debug-user", updatedById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-itask1",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 1075, y: 110, width: 295, height: 145, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-depts",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#1267E6", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Tarım Kredisi Kampanyası İnfografikleri",
        description: "5 adet infografik şablonunun kurumsal kimliğe uygun çizimi.",
        status: "IN_PROGRESS",
        priority: "high",
        assigneeId: "user-art-director",
        assigneeName: "Melis Şen",
        dueDate: "2026-10-31T13:11:14.406Z",
        erpLinkId: "wb-seed-link-b1-itask1",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-creative"],
      version: 1, createdById: "local-debug-user", updatedById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-todo2",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 750, y: 275, width: 300, height: 130, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-depts",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#9A5B00", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Ziraat Bankası Q3 Raporunu İncele ve İmzala",
        description: "Yönetim onaylı Q3 performans raporunun müşteri temsilcisine iletilmesi.",
        status: "pending",
        priority: "high",
        assigneeId: "local-debug-user",
        assigneeName: "Murat Çiçek",
        erpLinkId: "wb-seed-link-b1-todo2",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-approval"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-sticky-copy",
      boardId: "wb-seed-board-project-01",
      type: "sticky",
      x: 1075, y: 275, width: 295, height: 130, rotation: 0, zIndex: 14,
      layerId: "wb-seed-layer-b1-notes", frameId: "wb-seed-frame-b1-depts",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_STICKY_STYLE, backgroundColor: "#FFF4DC", borderColor: "#F5C97B" },
      content: {
        title: "İçerik Stratejisi Notu",
        text: "Gençlik bankacılığı Reels senaryolarında 15 sn'lik kısa kanca cümleleri A/B testiyle denenecek.",
        category: "İçerik",
        assigneeId: "user-copywriter",
        assigneeName: "Cem Aslan",
        dueDate: "2026-12-14",
        priority: "medium",
      },
      tagIds: ["wb-seed-tag-creative"],
      version: 1, createdById: "user-copywriter", updatedById: "user-copywriter", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-table",
      boardId: "wb-seed-board-project-01",
      type: "table",
      x: 70, y: 535, width: 490, height: 265, rotation: 0, zIndex: 14,
      layerId: "wb-seed-layer-b1-plan", frameId: "wb-seed-frame-b1-stages",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#E3E8F0", borderWidth: 1, borderRadius: 14 },
      content: {
        title: "Proje Aşamaları & Tamamlanma Durumu",
        tableData: {
          rows: 5,
          cols: 4,
          headerRow: true,
          cells: [
            [
              { text: "Aşama", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
              { text: "Sorumlu", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
              { text: "Son Tarih", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
              { text: "Durum", bold: true, bgColor: "#EEF5FF", textColor: "#07254A" },
            ],
            [
              { text: "1. Brief & Strateji" },
              { text: "Murat Çiçek" },
              { text: "15.10.2026" },
              { text: "Tamamlandı", bgColor: "#E7F6EC", textColor: "#0B7A3E", bold: true },
            ],
            [
              { text: "2. Kreatif & İnfografik" },
              { text: "Melis Şen" },
              { text: "12.12.2026" },
              { text: "Devam Ediyor", bgColor: "#EEF5FF", textColor: "#1267E6", bold: true },
            ],
            [
              { text: "3. Reels Prodüksiyon" },
              { text: "Cem Aslan" },
              { text: "18.12.2026" },
              { text: "Onay Bekliyor", bgColor: "#FFF4DC", textColor: "#9A5B00", bold: true },
            ],
            [
              { text: "4. Lansman & Rapor" },
              { text: "Emre Yıldırım" },
              { text: "26.12.2026" },
              { text: "Planlandı", bgColor: "#F1F4F9", textColor: "#33445E" },
            ],
          ],
        },
      },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-fin",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 585, y: 535, width: 250, height: 130, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-stages",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#0B7A3E", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Dijital İletişim Danışmanlığı Hakedişi",
        description: "75.000 ₺ · Onaylı Gelir Kaydı",
        status: "approved",
        erpLinkId: "wb-seed-link-b1-fin",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-done"],
      version: 1, createdById: "user-accountant", updatedById: "user-accountant", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-file",
      boardId: "wb-seed-board-project-01",
      type: "file",
      x: 585, y: 685, width: 250, height: 120, rotation: 0, zIndex: 14,
      layerId: "wb-seed-layer-b1-notes", frameId: "wb-seed-frame-b1-stages",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#BBD7FD", borderWidth: 1.5, borderRadius: 14 },
      content: {
        title: "Ziraat Brandbook 2026 Final",
        description: "Kurumsal logo, renk ve tipografi kullanım kılavuzu.",
        fileName: "Ziraat_Bankasi_Brandbook_2026_Final.pdf",
        mimeType: "application/pdf",
        sizeBytes: 18400000,
        attachmentId: "wb-seed-att-01",
        fileUrl: "/dashboard/ajans-kutuphanesi",
        erpLinkId: "wb-seed-link-b1-file",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "user-art-director", updatedById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-checklist",
      boardId: "wb-seed-board-project-01",
      type: "checklist",
      x: 925, y: 535, width: 450, height: 165, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b1-notes", frameId: "wb-seed-frame-b1-check",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#BBD7FD", borderWidth: 1.5, borderRadius: 16 },
      content: {
        title: "Kampanya Yayın Kontrol Listesi",
        assigneeId: "user-art-director",
        assigneeName: "Melis Şen",
        dueDate: "2026-12-16",
        priority: "high",
        checklistItems: [
          { id: "chk-b1-1", text: "Brandbook renk ve logo doğrulaması", done: true },
          { id: "chk-b1-2", text: "5 adet infografik revizyonu tamamlama", done: true, linkedTodoId: "ntf1-todo-01" },
          { id: "chk-b1-3", text: "Müşteri kreatif onay toplantısı sunumu", done: false },
          { id: "chk-b1-4", text: "Medya planlama bütçe onayı", done: false },
        ],
      },
      tagIds: ["wb-seed-tag-creative"],
      version: 1, createdById: "user-art-director", updatedById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b1-cal",
      boardId: "wb-seed-board-project-01",
      type: "erp_card",
      x: 925, y: 715, width: 450, height: 105, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b1-erp", frameId: "wb-seed-frame-b1-check",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#6D28D9", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Ziraat Bankası Kreatif Onay Toplantısı",
        description: "Online (Google Meet) · Ahmet Yılmaz · Banner ve sosyal medya taslak sunumu",
        status: "confirmed",
        startDate: "2026-10-28T15:11:14.405Z",
        dueDate: "2026-10-28T16:41:14.405Z",
        erpLinkId: "wb-seed-link-b1-cal",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },

    // ============== SENARYO 2: SATIŞ SÜRECİ ==============
    {
      id: "wb-seed-obj-b2-s1",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 65, y: 155, width: 160, height: 78, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_start_end", backgroundColor: "#07254A", textColor: "#FFFFFF", borderColor: "#07254A" },
      content: { title: "1. Potansiyel Müşteri", text: "1. Potansiyel Müşteri" },
      tagIds: ["wb-seed-tag-sales"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s2",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 260, y: 155, width: 155, height: 78, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_process", backgroundColor: "#EEF5FF", borderColor: "#1267E6" },
      content: { title: "2. İlk İletişim", text: "2. İlk İletişim" },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s3",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 450, y: 155, width: 155, height: 78, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_data", backgroundColor: "#FFFFFF", borderColor: "#1267E6" },
      content: { title: "3. İhtiyaç Analizi", text: "3. İhtiyaç Analizi" },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s4",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 640, y: 148, width: 165, height: 90, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_document", backgroundColor: "#FFF4DC", borderColor: "#F5C97B" },
      content: { title: "4. Teklif Hazırlama & Gönderme", text: "4. Teklif Hazırlama & Gönderme" },
      tagIds: ["wb-seed-tag-approval"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s5",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 840, y: 136, width: 150, height: 114, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_decision", backgroundColor: "#EEF5FF", borderColor: "#1267E6" },
      content: { title: "Teklif Onayı?", text: "Teklif Onayı?" },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s6",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 1025, y: 155, width: 145, height: 78, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_process", backgroundColor: "#E7F6EC", borderColor: "#0B7A3E" },
      content: { title: "5. Sözleşme", text: "5. Sözleşme" },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-s7",
      boardId: "wb-seed-board-sales-02",
      type: "shape",
      x: 1195, y: 155, width: 145, height: 78, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_start_end", backgroundColor: "#0B7A3E", textColor: "#FFFFFF", borderColor: "#0B7A3E" },
      content: { title: "6. Satış Tamamlandı", text: "6. Satış Tamamlandı" },
      tagIds: ["wb-seed-tag-done"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-rev",
      boardId: "wb-seed-board-sales-02",
      type: "sticky",
      x: 805, y: 295, width: 220, height: 95, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b2-flow", frameId: "wb-seed-frame-b2-funnel",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_STICKY_STYLE, backgroundColor: "#FDECEC", borderColor: "#F4B4B7" },
      content: { title: "Fiyat Revizyonu", text: "İskonto > %10 ise finans onayı alınarak yeni teklif sürümü üretilir.", category: "Kural" },
      tagIds: ["wb-seed-tag-approval"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    // Board 2 ERP Cards
    {
      id: "wb-seed-obj-b2-quote",
      boardId: "wb-seed-board-sales-02",
      type: "erp_card",
      x: 70, y: 530, width: 300, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b2-erp", frameId: "wb-seed-frame-b2-deals",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#1267E6", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "TKL-2026-2029 — Yeni Şube Yıllık Bakım",
        description: "60.000 TRY · Marj %50,4 · Hesaplama & Teklif Motoru v2",
        status: "draft",
        erpLinkId: "wb-seed-link-b2-quote",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-sales"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-proj2",
      boardId: "wb-seed-board-sales-02",
      type: "erp_card",
      x: 400, y: 530, width: 300, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b2-erp", frameId: "wb-seed-frame-b2-deals",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#07254A", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Teknosa B2B Bayi Portalı & API Entegrasyonu",
        description: "Aktif Kurumsal Proje · 1. Faz avans tahsilatı alındı.",
        status: "active",
        erpLinkId: "wb-seed-link-b2-proj2",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-ord",
      boardId: "wb-seed-board-sales-02",
      type: "erp_card",
      x: 730, y: 530, width: 290, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b2-erp", frameId: "wb-seed-frame-b2-deals",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#0B7A3E", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "ORD-2026-0101 — Lansman Tasarımları",
        description: "75.000 ₺ · Teslim Edildi & Ödendi",
        status: "delivered",
        erpLinkId: "wb-seed-link-b2-ord",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-done"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b2-fin3",
      boardId: "wb-seed-board-sales-02",
      type: "erp_card",
      x: 1050, y: 530, width: 280, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b2-erp", frameId: "wb-seed-frame-b2-deals",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#0B7A3E", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Teknosa 1. Faz Avans Tahsilatı",
        description: "60.000 ₺ · Gelir Kaydı",
        status: "approved",
        erpLinkId: "wb-seed-link-b2-fin3",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-done"],
      version: 1, createdById: "user-accountant", updatedById: "user-accountant", createdAt: NOW, updatedAt: NOW,
    },

    // ============== SENARYO 3: İŞLETME OPERASYONU ==============
    {
      id: "wb-seed-obj-b3-start",
      boardId: "wb-seed-board-ops-03",
      type: "shape",
      x: 70, y: 160, width: 170, height: 76, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b3-ops", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_start_end", backgroundColor: "#07254A", textColor: "#FFFFFF", borderColor: "#07254A" },
      content: { title: "Operasyon Başlangıcı", text: "Operasyon Başlangıcı" },
      tagIds: [],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-wms",
      boardId: "wb-seed-board-ops-03",
      type: "erp_card",
      x: 280, y: 125, width: 255, height: 145, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b3-ctrl", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#1267E6", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "TSK-RCV-2026-001 — Mal Kabul",
        description: "Soğuk zincir tırından teslim alındı. Sıcaklık kontrolü gerekli.",
        status: "PENDING",
        priority: "high",
        erpLinkId: "wb-seed-link-b3-wms",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-urgent"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-qc",
      boardId: "wb-seed-board-ops-03",
      type: "shape",
      x: 580, y: 138, width: 170, height: 120, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b3-ops", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_decision", backgroundColor: "#FFF4DC", borderColor: "#F5C97B" },
      content: { title: "Kalite & Sıcaklık Uygun mu?", text: "Kalite & Sıcaklık Uygun mu?" },
      tagIds: ["wb-seed-tag-approval"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-inv",
      boardId: "wb-seed-board-ops-03",
      type: "erp_card",
      x: 800, y: 125, width: 245, height: 145, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b3-ctrl", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#0B7A3E", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "GUL-EKV-01 — Ekvator Kırmızı Gül",
        description: "Stok Kartı · Soğuk Oda Raf A-01 Yerleşimi",
        status: "ACTIVE",
        erpLinkId: "wb-seed-link-b3-inv",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-done",
      boardId: "wb-seed-board-ops-03",
      type: "shape",
      x: 1090, y: 160, width: 180, height: 76, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b3-ops", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_start_end", backgroundColor: "#E7F6EC", borderColor: "#0B7A3E", textColor: "#0B532B" },
      content: { title: "Sevkiyata Hazır", text: "Sevkiyata Hazır" },
      tagIds: ["wb-seed-tag-done"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-ncr",
      boardId: "wb-seed-board-ops-03",
      type: "shape",
      x: 575, y: 315, width: 180, height: 80, rotation: 0, zIndex: 12,
      layerId: "wb-seed-layer-b3-ops", frameId: "wb-seed-frame-b3-flow",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, shapeKind: "flow_process", backgroundColor: "#FDECEC", borderColor: "#C42B31", textColor: "#7F1D1D" },
      content: { title: "Karantina & RMA İade", text: "Karantina & RMA İade" },
      tagIds: ["wb-seed-tag-urgent"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-chk",
      boardId: "wb-seed-board-ops-03",
      type: "checklist",
      x: 70, y: 545, width: 420, height: 225, rotation: 0, zIndex: 14,
      layerId: "wb-seed-layer-b3-ctrl", frameId: "wb-seed-frame-b3-resp",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#F5C97B", borderWidth: 1.5, borderRadius: 16 },
      content: {
        title: "Vardiya Kontrol Noktaları",
        priority: "high",
        assigneeId: "user-developer",
        assigneeName: "Emre Yıldırım",
        checklistItems: [
          { id: "chk-b3-1", text: "Soğuk hava deposu sıcaklık sensörü doğrulama (2–4°C)", done: true },
          { id: "chk-b3-2", text: "LPN barkod etiketlerinin el terminaliyle okutulması", done: true },
          { id: "chk-b3-3", text: "Sevkiyat irsaliyesi ve e-belge eşleştirmesi", done: false },
          { id: "chk-b3-4", text: "Gün sonu stok mutabakat raporu", done: false },
        ],
      },
      tagIds: [],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-ticket",
      boardId: "wb-seed-board-ops-03",
      type: "erp_card",
      x: 530, y: 545, width: 350, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b3-ctrl", frameId: "wb-seed-frame-b3-resp",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#0B7A3E", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Destek Talebi #ticket-01",
        description: "Büyük dosyalarda yükleme ilerleme çubuğu takibi (Çözüldü).",
        status: "resolved",
        assigneeId: "user-developer",
        assigneeName: "Emre Yıldırım",
        erpLinkId: "wb-seed-link-b3-ticket",
      },
      tagIds: ["wb-seed-tag-erp", "wb-seed-tag-done"],
      version: 1, createdById: "user-developer", updatedById: "user-developer", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b3-person",
      boardId: "wb-seed-board-ops-03",
      type: "erp_card",
      x: 920, y: 545, width: 340, height: 150, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b3-ctrl", frameId: "wb-seed-frame-b3-resp",
      groupId: null, parentNodeId: null, side: null, collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#07254A", borderWidth: 2, borderRadius: 16 },
      content: {
        title: "Emre Yıldırım — Operasyon & Sistem Sorumlusu",
        description: "Yazılım & Ar-Ge · Lead Full-Stack Geliştirici",
        status: "ACTIVE",
        erpLinkId: "wb-seed-link-b3-person",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "user-admin", updatedById: "user-admin", createdAt: NOW, updatedAt: NOW,
    },

    // ============== SENARYO 4: STRATEJİK ZİHİN HARİTASI ==============
    {
      id: "wb-seed-obj-b4-root",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 470, y: 270, width: 280, height: 82, rotation: 0, zIndex: 20,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: null, side: "root",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_ROOT_STYLE, iconName: "Target" },
      content: {
        title: "2026–2027 Ajans Büyüme Stratejisi",
        text: "2026–2027 Ajans Büyüme Stratejisi",
        description: "Yönetim kurulu ana büyüme haritası — ERP strateji notuyla bağlantılı.",
        mindMapDirection: "horizontal",
        mindMapOrder: 0,
        erpLinkId: "wb-seed-link-b4-note",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-r1",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 840, y: 120, width: 230, height: 64, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-root", side: "right",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "Sparkles", backgroundColor: "#EEF5FF", borderColor: "#1267E6" },
      content: { title: "AI Video & Görsel Otomasyonu", text: "AI Video & Görsel Otomasyonu", description: "Prodüksiyon hızını %60 artıracak otomasyon hattı.", mindMapOrder: 0 },
      tagIds: [],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-r1a",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 1130, y: 75, width: 215, height: 58, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-r1", side: "right",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "Rocket", backgroundColor: "#FFFFFF", borderColor: "#E3E8F0" },
      content: { title: "Reels Şablon Fabrikası", text: "Reels Şablon Fabrikası", description: "Müşteri bazlı otomatik varyant üretimi.", mindMapOrder: 0 },
      tagIds: [],
      version: 1, createdById: "user-art-director", updatedById: "user-art-director", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-r1b",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 1130, y: 160, width: 215, height: 58, rotation: 0, zIndex: 15,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-r1", side: "right",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "CheckCircle2", backgroundColor: "#FFFFFF", borderColor: "#E3E8F0" },
      content: { title: "Stüdyo Ekipman Yatırımı", text: "Stüdyo Ekipman Yatırımı", description: "4K prodüksiyon donanım onayı tamamlandı.", mindMapOrder: 1 },
      tagIds: ["wb-seed-tag-done"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-r2",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 840, y: 310, width: 230, height: 64, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-root", side: "right",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "Globe", backgroundColor: "#E7F6EC", borderColor: "#0B7A3E", textColor: "#0B532B" },
      content: { title: "B2B Portal Franchise Paketi", text: "B2B Portal Franchise Paketi", description: "Mağaza zincirlerine anahtar teslim B2B ERP çözümü.", mindMapOrder: 1 },
      tagIds: [],
      version: 1, createdById: "user-developer", updatedById: "user-developer", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-l1",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 130, y: 155, width: 245, height: 66, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-root", side: "left",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "TrendingUp", backgroundColor: "#FFF4DC", borderColor: "#F5C97B", textColor: "#5C3600" },
      content: {
        title: "Ankara & İzmir Ciro Payı %35",
        text: "Ankara & İzmir Ciro Payı %35",
        description: "Şube müdürleri aylık ciro değerlendirme görevine bağlı.",
        mindMapOrder: 0,
        erpLinkId: "wb-seed-link-b4-todo2",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "local-debug-user", updatedById: "local-debug-user", createdAt: NOW, updatedAt: NOW,
    },
    {
      id: "wb-seed-obj-b4-l2",
      boardId: "wb-seed-board-mindmap-04",
      type: "mindmap_node",
      x: 130, y: 365, width: 245, height: 66, rotation: 0, zIndex: 16,
      layerId: "wb-seed-layer-b4-mm", frameId: null, groupId: null, parentNodeId: "wb-seed-obj-b4-root", side: "left",
      collapsed: false, locked: false, hidden: false,
      style: { ...DEFAULT_MINDMAP_CHILD_STYLE, iconName: "Wallet", backgroundColor: "#F3EEFF", borderColor: "#D4C2FC", textColor: "#3B1E7A" },
      content: {
        title: "2026 Yıllık Ana Bütçe (4.2M ₺)",
        text: "2026 Yıllık Ana Bütçe (4.2M ₺)",
        description: "BTC-2026-001 Onaylı Kurumsal Bütçe Kaydı",
        mindMapOrder: 1,
        erpLinkId: "wb-seed-link-b4-budget",
      },
      tagIds: ["wb-seed-tag-erp"],
      version: 1, createdById: "user-accountant", updatedById: "user-accountant", createdAt: NOW, updatedAt: NOW,
    },
  ]

  // ── BAĞLANTI ÇİZGİLERİ ───────────────────────────────────────────────────
  const connections: BoardConnection[] = [
    // Board 1
    { id: "wb-seed-conn-b1-1", boardId: "wb-seed-board-project-01", sourceObjectId: "wb-seed-obj-b1-proj", targetObjectId: "wb-seed-obj-b1-cust", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: true, label: "Müşteri", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b1-2", boardId: "wb-seed-board-project-01", sourceObjectId: "wb-seed-obj-b1-cust", targetObjectId: "wb-seed-obj-b1-todo1", sourceAnchor: "right", targetAnchor: "left", lineType: "curved", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Revizyon Talebi", color: "#C42B31", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b1-3", boardId: "wb-seed-board-project-01", sourceObjectId: "wb-seed-obj-b1-todo1", targetObjectId: "wb-seed-obj-b1-itask1", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Üretim", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-art-director", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b1-4", boardId: "wb-seed-board-project-01", sourceObjectId: "wb-seed-obj-b1-table", targetObjectId: "wb-seed-obj-b1-fin", sourceAnchor: "right", targetAnchor: "left", lineType: "elbow", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Hakediş", color: "#0B7A3E", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-accountant", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b1-5", boardId: "wb-seed-board-project-01", sourceObjectId: "wb-seed-obj-b1-checklist", targetObjectId: "wb-seed-obj-b1-cal", sourceAnchor: "bottom", targetAnchor: "top", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Onay Sunumu", color: "#6D28D9", strokeWidth: 2, strokeStyle: "dashed", isMindMapEdge: false, version: 1, createdById: "user-art-director", createdAt: NOW, updatedAt: NOW },

    // Board 2
    { id: "wb-seed-conn-b2-1", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s1", targetObjectId: "wb-seed-obj-b2-s2", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-2", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s2", targetObjectId: "wb-seed-obj-b2-s3", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-3", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s3", targetObjectId: "wb-seed-obj-b2-s4", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-4", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s4", targetObjectId: "wb-seed-obj-b2-s5", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-5", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s5", targetObjectId: "wb-seed-obj-b2-s6", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Onaylandı", color: "#0B7A3E", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-6", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s6", targetObjectId: "wb-seed-obj-b2-s7", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#0B7A3E", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-7", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-s5", targetObjectId: "wb-seed-obj-b2-rev", sourceAnchor: "bottom", targetAnchor: "top", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Revizyon", color: "#C42B31", strokeWidth: 2, strokeStyle: "dashed", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b2-8", boardId: "wb-seed-board-sales-02", sourceObjectId: "wb-seed-obj-b2-rev", targetObjectId: "wb-seed-obj-b2-s4", sourceAnchor: "left", targetAnchor: "bottom", lineType: "elbow", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Yeni Versiyon", color: "#C42B31", strokeWidth: 2, strokeStyle: "dashed", isMindMapEdge: false, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },

    // Board 3
    { id: "wb-seed-conn-b3-1", boardId: "wb-seed-board-ops-03", sourceObjectId: "wb-seed-obj-b3-start", targetObjectId: "wb-seed-obj-b3-wms", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "", color: "#07254A", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b3-2", boardId: "wb-seed-board-ops-03", sourceObjectId: "wb-seed-obj-b3-wms", targetObjectId: "wb-seed-obj-b3-qc", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Kontrol", color: "#1267E6", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b3-3", boardId: "wb-seed-board-ops-03", sourceObjectId: "wb-seed-obj-b3-qc", targetObjectId: "wb-seed-obj-b3-inv", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Uygun", color: "#0B7A3E", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b3-4", boardId: "wb-seed-board-ops-03", sourceObjectId: "wb-seed-obj-b3-inv", targetObjectId: "wb-seed-obj-b3-done", sourceAnchor: "right", targetAnchor: "left", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Raf Onayı", color: "#0B7A3E", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: false, version: 1, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b3-5", boardId: "wb-seed-board-ops-03", sourceObjectId: "wb-seed-obj-b3-qc", targetObjectId: "wb-seed-obj-b3-ncr", sourceAnchor: "bottom", targetAnchor: "top", lineType: "straight", startArrow: "none", endArrow: "arrow", bidirectional: false, label: "Red", color: "#C42B31", strokeWidth: 2, strokeStyle: "dashed", isMindMapEdge: false, version: 1, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },

    // Board 4 (Mind Map Edges + Cross Link)
    { id: "wb-seed-conn-b4-1", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-root", targetObjectId: "wb-seed-obj-b4-r1", sourceAnchor: "right", targetAnchor: "left", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#1267E6", strokeWidth: 2.5, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b4-2", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-r1", targetObjectId: "wb-seed-obj-b4-r1a", sourceAnchor: "right", targetAnchor: "left", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#2A93F3", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b4-3", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-r1", targetObjectId: "wb-seed-obj-b4-r1b", sourceAnchor: "right", targetAnchor: "left", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#2A93F3", strokeWidth: 2, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b4-4", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-root", targetObjectId: "wb-seed-obj-b4-r2", sourceAnchor: "right", targetAnchor: "left", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#0B7A3E", strokeWidth: 2.5, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b4-5", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-root", targetObjectId: "wb-seed-obj-b4-l1", sourceAnchor: "left", targetAnchor: "right", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#9A5B00", strokeWidth: 2.5, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-conn-b4-6", boardId: "wb-seed-board-mindmap-04", sourceObjectId: "wb-seed-obj-b4-root", targetObjectId: "wb-seed-obj-b4-l2", sourceAnchor: "left", targetAnchor: "right", lineType: "curved", startArrow: "none", endArrow: "none", bidirectional: false, label: "", color: "#6D28D9", strokeWidth: 2.5, strokeStyle: "solid", isMindMapEdge: true, version: 1, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
  ]

  // ── GERÇEK ERP KAYITLARINA BAĞLANTILAR (BoardErpLink) ────────────────────
  const erpLinks: BoardErpLink[] = [
    { id: "wb-seed-link-b1-proj", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-proj", erpEntityType: "project", erpRecordId: "proj-01", erpRecordTitle: "Ziraat Bankası 2026 Dijital İletişim Kampanyası", erpModuleUrl: "/dashboard/projects?id=proj-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-cust", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-cust", erpEntityType: "customer", erpRecordId: "cust-01", erpRecordTitle: "Ziraat Bankası A.Ş.", erpModuleUrl: "/dashboard/customers?id=cust-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-todo1", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-todo1", erpEntityType: "todo", erpRecordId: "ntf1-todo-01", erpRecordTitle: "Ziraat Bankası 2027 Q1 Kampanya Brifing Revizyonu", erpModuleUrl: "/dashboard/todos?id=ntf1-todo-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-itask1", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-itask1", erpEntityType: "task", erpRecordId: "itask-01", erpRecordTitle: "Ziraat Bankası Temmuz Ayı Tarım Kredisi Kampanyası İnfografikleri", erpModuleUrl: "/dashboard/tasks?id=itask-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-todo2", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-todo2", erpEntityType: "todo", erpRecordId: "todo-01", erpRecordTitle: "Ziraat Bankası Q3 Raporunu İncele ve İmzala", erpModuleUrl: "/dashboard/todos?id=todo-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-fin", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-fin", erpEntityType: "income_expense", erpRecordId: "fin-01", erpRecordTitle: "Ziraat Bankası Temmuz ayı dijital iletişim danışmanlığı hakedişi", erpModuleUrl: "/dashboard/finance?id=fin-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-accountant", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-file", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-file", erpEntityType: "file", erpRecordId: "lfile-01", erpRecordTitle: "Ziraat_Bankasi_Brandbook_2026_Final.pdf", erpModuleUrl: "/dashboard/ajans-kutuphanesi?fileId=lfile-01", syncDirection: "reference", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-art-director", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b1-cal", boardId: "wb-seed-board-project-01", objectId: "wb-seed-obj-b1-cal", erpEntityType: "calendar_event", erpRecordId: "app-01", erpRecordTitle: "Ziraat Bankası Kreatif Onay Toplantısı", erpModuleUrl: "/dashboard/takvim?eventId=app-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },

    // Board 2 ERP Links
    { id: "wb-seed-link-b2-quote", boardId: "wb-seed-board-sales-02", objectId: "wb-seed-obj-b2-quote", erpEntityType: "quote", erpRecordId: "hsp2p2-q-2029-v1", erpRecordTitle: "Taslak — Yeni Şube Yıllık Bakım Çalışması", erpModuleUrl: "/dashboard/hesaplama-araci?id=hsp2p2-q-2029-v1", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b2-proj2", boardId: "wb-seed-board-sales-02", objectId: "wb-seed-obj-b2-proj2", erpEntityType: "project", erpRecordId: "proj-02", erpRecordTitle: "Teknosa B2B Bayi Portalı & API Entegrasyonu", erpModuleUrl: "/dashboard/projects?id=proj-02", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b2-ord", boardId: "wb-seed-board-sales-02", objectId: "wb-seed-obj-b2-ord", erpEntityType: "operation", erpRecordId: "ord-01", erpRecordTitle: "ORD-2026-0101 — Ziraat Bankası Lansman Tasarımları", erpModuleUrl: "/dashboard/orders?id=ord-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b2-fin3", boardId: "wb-seed-board-sales-02", objectId: "wb-seed-obj-b2-fin3", erpEntityType: "income_expense", erpRecordId: "fin-03", erpRecordTitle: "Teknosa B2B Bayi Portalı 1. Faz avans tahsilatı", erpModuleUrl: "/dashboard/finance?id=fin-03", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-accountant", createdAt: NOW, updatedAt: NOW },

    // Board 3 ERP Links
    { id: "wb-seed-link-b3-wms", boardId: "wb-seed-board-ops-03", objectId: "wb-seed-obj-b3-wms", erpEntityType: "operation", erpRecordId: "task-wms-rcv-01", erpRecordTitle: "TSK-RCV-2026-001", erpModuleUrl: "/dashboard/wms?taskId=task-wms-rcv-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b3-inv", boardId: "wb-seed-board-ops-03", objectId: "wb-seed-obj-b3-inv", erpEntityType: "inventory", erpRecordId: "item-gul-01", erpRecordTitle: "GUL-EKV-01 — Ekvator Kırmızı Gül", erpModuleUrl: "/dashboard/stok?itemId=item-gul-01", syncDirection: "reference", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b3-ticket", boardId: "wb-seed-board-ops-03", objectId: "wb-seed-obj-b3-ticket", erpEntityType: "support_ticket", erpRecordId: "ticket-01", erpRecordTitle: "Ajans Kütüphanesine 500MB üzeri 4K video yüklerken ilerleme çubuğu", erpModuleUrl: "/dashboard/support-tickets?id=ticket-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-developer", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b3-person", boardId: "wb-seed-board-ops-03", objectId: "wb-seed-obj-b3-person", erpEntityType: "personnel", erpRecordId: "user-developer", erpRecordTitle: "Emre Yıldırım", erpModuleUrl: "/dashboard/users?id=user-developer", syncDirection: "reference", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-admin", createdAt: NOW, updatedAt: NOW },

    // Board 4 ERP Links
    { id: "wb-seed-link-b4-note", boardId: "wb-seed-board-mindmap-04", objectId: "wb-seed-obj-b4-root", erpEntityType: "note", erpRecordId: "note-01", erpRecordTitle: "2026 Q3 Ajans Büyüme ve Yatırım Stratejisi", erpModuleUrl: "/dashboard/notes?id=note-01", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b4-todo2", boardId: "wb-seed-board-mindmap-04", objectId: "wb-seed-obj-b4-l1", erpEntityType: "todo", erpRecordId: "todo-02", erpRecordTitle: "Ankara ve İzmir Şube Müdürleri ile Aylık Ciro Değerlendirmesi", erpModuleUrl: "/dashboard/todos?id=todo-02", syncDirection: "bidirectional", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-link-b4-budget", boardId: "wb-seed-board-mindmap-04", objectId: "wb-seed-obj-b4-l2", erpEntityType: "finance", erpRecordId: "fin-bdg-01", erpRecordTitle: "BTC-2026-001 — 2026 Yıllık Kurumsal Ana Bütçe", erpModuleUrl: "/dashboard/finance/butce-maliyet?id=fin-bdg-01", syncDirection: "reference", syncStatus: "synced", lastSyncHash: null, lastSyncedAt: NOW, createdById: "user-accountant", createdAt: NOW, updatedAt: NOW },
  ]

  // ── YORUMLAR & YANITLAR ──────────────────────────────────────────────────
  const comments: BoardComment[] = [
    {
      id: "wb-seed-cmt-01",
      boardId: "wb-seed-board-project-01",
      objectId: "wb-seed-obj-b1-todo1",
      frameId: "wb-seed-frame-b1-depts",
      parentCommentId: null,
      authorId: "local-debug-user",
      authorName: "Murat Çiçek",
      authorAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150",
      content: "@melis.sen Müşteri toplantısında tarım kredisi görsellerinin tipografi kontrastı vurgulandı, revizyonu önceliklendirelim.",
      mentions: ["user-art-director"],
      resolved: false,
      resolvedById: null,
      resolvedAt: null,
      x: 750,
      y: 110,
      createdAt: "2026-12-07T14:20:00.000Z",
      updatedAt: "2026-12-07T14:20:00.000Z",
    },
    {
      id: "wb-seed-cmt-02",
      boardId: "wb-seed-board-project-01",
      objectId: "wb-seed-obj-b1-todo1",
      frameId: "wb-seed-frame-b1-depts",
      parentCommentId: "wb-seed-cmt-01",
      authorId: "user-art-director",
      authorName: "Melis Şen",
      authorAvatar: "https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150",
      content: "Not alındı @cicekana.dev, ilk 3 infografik güncellendi; kalan 2 şablon bugün 17:00'ye hazır olacak.",
      mentions: ["local-debug-user"],
      resolved: false,
      resolvedById: null,
      resolvedAt: null,
      x: null,
      y: null,
      createdAt: "2026-12-07T15:05:00.000Z",
      updatedAt: "2026-12-07T15:05:00.000Z",
    },
    {
      id: "wb-seed-cmt-03",
      boardId: "wb-seed-board-sales-02",
      objectId: "wb-seed-obj-b2-quote",
      frameId: "wb-seed-frame-b2-deals",
      parentCommentId: null,
      authorId: "user-accountant",
      authorName: "Kemal Öztürk",
      authorAvatar: "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150",
      content: "Teklif marjı %50,4 ile şirket hedefinin üzerinde; onay sonrası doğrudan siparişe çevrilebilir.",
      mentions: [],
      resolved: true,
      resolvedById: "local-debug-user",
      resolvedAt: "2026-12-08T09:10:00.000Z",
      x: 70,
      y: 530,
      createdAt: "2026-12-07T11:30:00.000Z",
      updatedAt: "2026-12-08T09:10:00.000Z",
    },
  ]

  // ── PAYLAŞIM ÜYELERİ & YETKİLERİ ─────────────────────────────────────────
  const members: BoardMember[] = [
    { id: "wb-seed-mem-01", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-art-director", targetLabel: "Melis Şen", role: "editor", addedById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-mem-02", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-copywriter", targetLabel: "Cem Aslan", role: "editor", addedById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-mem-03", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-accountant", targetLabel: "Kemal Öztürk", role: "commenter", addedById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-mem-04", boardId: "wb-seed-board-sales-02", targetType: "department", targetId: "Satış & CRM", targetLabel: "Satış & CRM Departmanı", role: "editor", addedById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-mem-05", boardId: "wb-seed-board-mindmap-04", targetType: "department", targetId: "Yönetim Kurulu", targetLabel: "Yönetim Kurulu", role: "admin", addedById: "local-debug-user", createdAt: NOW, updatedAt: NOW },
  ]

  const permissions: BoardPermission[] = [
    { id: "wb-seed-perm-01", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-art-director", targetLabel: "Melis Şen", canView: true, canEdit: true, canComment: true, canShare: true, canDelete: false, isAdmin: false, expiresAt: null, createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-perm-02", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-copywriter", targetLabel: "Cem Aslan", canView: true, canEdit: true, canComment: true, canShare: false, canDelete: false, isAdmin: false, expiresAt: null, createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-perm-03", boardId: "wb-seed-board-project-01", targetType: "user", targetId: "user-accountant", targetLabel: "Kemal Öztürk", canView: true, canEdit: false, canComment: true, canShare: false, canDelete: false, isAdmin: false, expiresAt: null, createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-perm-04", boardId: "wb-seed-board-sales-02", targetType: "department", targetId: "Satış & CRM", targetLabel: "Satış & CRM Departmanı", canView: true, canEdit: true, canComment: true, canShare: false, canDelete: false, isAdmin: false, expiresAt: null, createdAt: NOW, updatedAt: NOW },
    { id: "wb-seed-perm-05", boardId: "wb-seed-board-mindmap-04", targetType: "department", targetId: "Yönetim Kurulu", targetLabel: "Yönetim Kurulu", canView: true, canEdit: true, canComment: true, canShare: true, canDelete: true, isAdmin: true, expiresAt: null, createdAt: NOW, updatedAt: NOW },
  ]

  // ── EK DOSYALAR ──────────────────────────────────────────────────────────
  const attachments: BoardAttachment[] = [
    {
      id: "wb-seed-att-01",
      boardId: "wb-seed-board-project-01",
      objectId: "wb-seed-obj-b1-file",
      fileName: "Ziraat_Bankasi_Brandbook_2026_Final.pdf",
      originalName: "Ziraat_Bankasi_Brandbook_2026_Final.pdf",
      mimeType: "application/pdf",
      sizeBytes: 18400000,
      storageUrl: "/dashboard/ajans-kutuphanesi",
      libraryFileId: "lfile-01",
      description: "Ziraat Bankası 2026 kurumsal kimlik ve marka kılavuzu",
      uploadedById: "user-art-director",
      createdAt: NOW,
    },
  ]

  // ── VERSİYON ANLIK GÖRÜNTÜLERİ (Karşılaştırma & Geri Yükleme için) ──────
  const b1Objects = objects.filter((o) => o.boardId === "wb-seed-board-project-01")
  const b1Conns = connections.filter((c) => c.boardId === "wb-seed-board-project-01")
  const b1Frames = frames.filter((f) => f.boardId === "wb-seed-board-project-01")
  const b1Layers = layers.filter((l) => l.boardId === "wb-seed-board-project-01")

  const versions: BoardVersion[] = [
    {
      id: "wb-seed-ver-b1-v1",
      boardId: "wb-seed-board-project-01",
      versionNumber: 1,
      name: "v1 — İlk Kampanya Taslağı",
      description: "Proje kapsamı, müşteri bağlantısı ve ilk görevlerin yerleşimi.",
      snapshot: {
        objects: b1Objects.slice(0, 6),
        connections: b1Conns.slice(0, 3),
        frames: b1Frames.slice(0, 2),
        layers: b1Layers,
        settings: boards[0].settings,
      },
      objectCount: 6,
      connectionCount: 3,
      frameCount: 2,
      createdById: "local-debug-user",
      createdByName: "Murat Çiçek",
      isAutoSnapshot: false,
      restoredFromVersionId: null,
      createdAt: "2026-12-01T10:30:00.000Z",
    },
    {
      id: "wb-seed-ver-b1-v2",
      boardId: "wb-seed-board-project-01",
      versionNumber: 2,
      name: "v2 — Bütçe, Kontrol Listesi & Takvim Onayı",
      description: "Aşama tablosu, hakediş kaydı, brandbook ve kreatif onay toplantısı eklendi.",
      snapshot: {
        objects: b1Objects,
        connections: b1Conns,
        frames: b1Frames,
        layers: b1Layers,
        settings: boards[0].settings,
      },
      objectCount: b1Objects.length,
      connectionCount: b1Conns.length,
      frameCount: b1Frames.length,
      createdById: "user-art-director",
      createdByName: "Melis Şen",
      isAutoSnapshot: false,
      restoredFromVersionId: null,
      createdAt: "2026-12-08T09:40:00.000Z",
    },
  ]

  // ── İŞLEM GEÇMİŞİ (BoardHistory) ─────────────────────────────────────────
  const history: BoardHistory[] = [
    { id: "wb-seed-hist-01", boardId: "wb-seed-board-project-01", actionType: "board.created", summary: "Proje panosu oluşturuldu ve proj-01 kaydına bağlandı", entityType: "board", entityId: "wb-seed-board-project-01", actorId: "local-debug-user", actorName: "Murat Çiçek", createdAt: "2026-11-28T09:00:00.000Z" },
    { id: "wb-seed-hist-02", boardId: "wb-seed-board-project-01", actionType: "erp.linked", summary: "Ziraat Bankası 2027 Q1 Kampanya Brifing Revizyonu (Todo) bağlandı", entityType: "erp_link", entityId: "wb-seed-link-b1-todo1", actorId: "local-debug-user", actorName: "Murat Çiçek", createdAt: "2026-12-03T11:45:00.000Z" },
    { id: "wb-seed-hist-03", boardId: "wb-seed-board-project-01", actionType: "version.created", summary: "v2 — Bütçe, Kontrol Listesi & Takvim Onayı sürümü kaydedildi", entityType: "version", entityId: "wb-seed-ver-b1-v2", actorId: "user-art-director", actorName: "Melis Şen", createdAt: "2026-12-08T09:40:00.000Z" },
    { id: "wb-seed-hist-04", boardId: "wb-seed-board-sales-02", actionType: "board.created", summary: "Kurumsal Satış Süreci panosu ve ERP teklif bağlantıları kuruldu", entityType: "board", entityId: "wb-seed-board-sales-02", actorId: "local-debug-user", actorName: "Murat Çiçek", createdAt: "2026-11-25T11:00:00.000Z" },
    { id: "wb-seed-hist-05", boardId: "wb-seed-board-ops-03", actionType: "board.created", summary: "WMS & Operasyon akış şeması oluşturuldu", entityType: "board", entityId: "wb-seed-board-ops-03", actorId: "user-admin", actorName: "Sistem Yöneticisi", createdAt: "2026-11-20T08:30:00.000Z" },
  ]

  return {
    board: boards,
    boardTemplate: templates,
    boardTag: tags,
    boardLayer: layers,
    boardFrame: frames,
    boardObject: objects,
    boardConnection: connections,
    boardErpLink: erpLinks,
    boardComment: comments,
    boardMember: members,
    boardPermission: permissions,
    boardAttachment: attachments,
    boardVersion: versions,
    boardHistory: history,
  }
}

const seedPayloadPreview = buildSeedRecords()

export const whiteboardDemoSeedModule: LogisticsSeedModule = {
  moduleKey: "whiteboard-mindmap-demo-v1",
  phase: 1,
  seededIdPrefixes: [SEED_PREFIX, "tpl-"],
  seededIdsByCollection: Object.fromEntries(
    Object.entries(seedPayloadPreview).map(([col, rows]) => [col, rows.map((r: any) => r.id)])
  ),
  seed(db) {
    const data = buildSeedRecords()
    const inserted: Record<string, number> = {}
    let skippedExisting = 0
    for (const [col, rows] of Object.entries(data)) {
      skippedExisting += insertIdempotent(db, col, rows, inserted)
    }
    return {
      moduleKey: "whiteboard-mindmap-demo-v1",
      phase: 1,
      inserted,
      skippedExisting,
      warnings: [],
      notes: [],
    }
  },
}

export async function runWhiteboardDemoSeed(options?: { createBackup?: boolean; backupLabel?: string }) {
  return executeLogisticsDemoSeed([whiteboardDemoSeedModule], {
    createBackup: options?.createBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-whiteboard-seed",
  })
}

export function rollbackWhiteboardDemoSeed(options?: { createSafetyBackup?: boolean; backupLabel?: string }) {
  return executeLogisticsDemoRollback([whiteboardDemoSeedModule], {
    createSafetyBackup: options?.createSafetyBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-whiteboard-rollback",
  })
}
