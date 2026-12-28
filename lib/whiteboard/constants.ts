/**
 * Sunum ERP — Akıllı Beyaz Tahta Sabitleri ve Tasarım Paleti
 * "Berrak Cam & Kurumsal Mavi" tasarım sistemine tam uyumludur.
 */

import type {
  BoardCategory,
  BoardObjectStyle,
  BoardPermissionRole,
  BoardSettings,
  BoardTemplate,
  BoardVisibility,
  ErpEntityMeta,
  ErpEntityType,
  ShapeKind,
} from "./types"

export const DEFAULT_BOARD_SETTINGS: BoardSettings = {
  gridEnabled: true,
  snapToGrid: false,
  snapToObject: true,
  gridSize: 24,
  backgroundPattern: "dots",
  defaultViewport: { x: 80, y: 60, zoom: 1 },
  minimapCorner: "bottom-right",
}

export const BOARD_CATEGORY_LABELS: Record<BoardCategory, string> = {
  general: "Genel Çalışma",
  project: "Proje Yönetimi",
  sales: "Satış & CRM",
  operation: "Operasyon & Süreç",
  strategy: "Strateji & Analiz",
  mindmap: "Zihin Haritası",
  meeting: "Toplantı & Beyin Fırtınası",
  planning: "Planlama & Takvim",
}

export const BOARD_VISIBILITY_LABELS: Record<BoardVisibility, string> = {
  personal: "Kişisel Pano",
  team: "Ekip Panosu",
  department: "Departman Panosu",
  project: "Proje Panosu",
  shared: "Paylaşılan Pano",
  private: "Özel (Gizli) Pano",
}

export const BOARD_ROLE_LABELS: Record<BoardPermissionRole, string> = {
  viewer: "Görüntüleyici",
  commenter: "Yorumcu",
  editor: "Düzenleyici",
  manager: "Paylaşım Yöneticisi",
  admin: "Pano Yöneticisi",
}

export const TEMPLATE_CATEGORY_LABELS: Record<BoardTemplate["category"], string> = {
  brainstorming: "Beyin Fırtınası",
  mindmap: "Zihin Haritası",
  planning: "Planlama & Takvim",
  strategy: "Strateji & KPI",
  process: "Süreç & Akış Şeması",
  org: "Organizasyon & Ekip",
  meeting: "Toplantı & Notlar",
  sales: "Satış & Müşteri",
  risk: "Risk & Problem Çözme",
}

/**
 * Kurumsal uyumlu yapışkan not ve nesne renk paleti (Berrak Cam & Kurumsal Mavi).
 */
export const WHITEBOARD_COLOR_SWATCHES = [
  { name: "Kurumsal Açık Mavi", bg: "#EEF5FF", border: "#BBD7FD", text: "#07254A" },
  { name: "Sıcak Sarı Not", bg: "#FFF4DC", border: "#F5C97B", text: "#5C3600" },
  { name: "Yumuşak Yeşil", bg: "#E7F6EC", border: "#A7DFBA", text: "#0B532B" },
  { name: "Açık Mercan", bg: "#FDECEC", border: "#F4B4B7", text: "#7F1D1D" },
  { name: "Lavanta", bg: "#F3EEFF", border: "#D4C2FC", text: "#3B1E7A" },
  { name: "Gök Mavisi", bg: "#E6F4FE", border: "#9AD0FA", text: "#0C4A6E" },
  { name: "Berrak Beyaz", bg: "#FFFFFF", border: "#E3E8F0", text: "#0B1B33" },
  { name: "Nötr Gri", bg: "#F1F4F9", border: "#CBD5E1", text: "#33445E" },
  { name: "Kurumsal Mavi", bg: "#1267E6", border: "#0F5FDB", text: "#FFFFFF" },
  { name: "Lacivert", bg: "#07254A", border: "#0B1B33", text: "#FFFFFF" },
] as const

export const COLLABORATOR_COLORS = [
  "#1267E6",
  "#0B7A3E",
  "#9A5B00",
  "#C42B31",
  "#6D28D9",
  "#0284C7",
  "#B45309",
  "#07254A",
] as const

export const SHAPE_CATALOG: Array<{
  kind: ShapeKind
  label: string
  group: "basic" | "arrows" | "flowchart"
  defaultWidth: number
  defaultHeight: number
}> = [
  { kind: "rectangle", label: "Dikdörtgen", group: "basic", defaultWidth: 180, defaultHeight: 100 },
  { kind: "rounded_rectangle", label: "Yuvarlatılmış Kutu", group: "basic", defaultWidth: 190, defaultHeight: 100 },
  { kind: "circle", label: "Daire", group: "basic", defaultWidth: 120, defaultHeight: 120 },
  { kind: "ellipse", label: "Elips", group: "basic", defaultWidth: 180, defaultHeight: 100 },
  { kind: "diamond", label: "Elmas", group: "basic", defaultWidth: 150, defaultHeight: 120 },
  { kind: "triangle", label: "Üçgen", group: "basic", defaultWidth: 150, defaultHeight: 120 },
  { kind: "hexagon", label: "Altıgen", group: "basic", defaultWidth: 170, defaultHeight: 110 },
  { kind: "speech_bubble", label: "Konuşma Balonu", group: "basic", defaultWidth: 200, defaultHeight: 120 },
  { kind: "bracket_left", label: "Sol Parantez / Ayraç", group: "basic", defaultWidth: 48, defaultHeight: 160 },
  { kind: "bracket_right", label: "Sağ Parantez / Ayraç", group: "basic", defaultWidth: 48, defaultHeight: 160 },
  { kind: "arrow_right", label: "Sağ Ok", group: "arrows", defaultWidth: 160, defaultHeight: 64 },
  { kind: "arrow_left", label: "Sol Ok", group: "arrows", defaultWidth: 160, defaultHeight: 64 },
  { kind: "arrow_double", label: "Çift Yönlü Ok", group: "arrows", defaultWidth: 180, defaultHeight: 64 },
  { kind: "line", label: "Düz Çizgi", group: "arrows", defaultWidth: 200, defaultHeight: 24 },
  { kind: "flow_start_end", label: "Başlangıç / Bitiş", group: "flowchart", defaultWidth: 180, defaultHeight: 72 },
  { kind: "flow_process", label: "İşlem Adımı", group: "flowchart", defaultWidth: 190, defaultHeight: 92 },
  { kind: "flow_decision", label: "Karar Noktası", group: "flowchart", defaultWidth: 160, defaultHeight: 120 },
  { kind: "flow_data", label: "Veri Girişi (I/O)", group: "flowchart", defaultWidth: 190, defaultHeight: 88 },
  { kind: "flow_document", label: "Doküman", group: "flowchart", defaultWidth: 180, defaultHeight: 104 },
  { kind: "flow_database", label: "Veritabanı", group: "flowchart", defaultWidth: 140, defaultHeight: 128 },
]

export const MINDMAP_ICONS = [
  "Target",
  "Lightbulb",
  "Rocket",
  "CheckCircle2",
  "Users",
  "Briefcase",
  "TrendingUp",
  "ShieldCheck",
  "Calendar",
  "Wallet",
  "Layers",
  "Flag",
  "Sparkles",
  "AlertTriangle",
  "Database",
  "Globe",
] as const

export const DEFAULT_STICKY_STYLE: BoardObjectStyle = {
  backgroundColor: "#FFF4DC",
  borderColor: "#F5C97B",
  borderWidth: 1.5,
  borderStyle: "solid",
  textColor: "#0B1B33",
  fontSize: 13,
  fontWeight: "normal",
  textAlign: "left",
  opacity: 1,
  borderRadius: 14,
  shadow: "sm",
}

export const DEFAULT_SHAPE_STYLE: BoardObjectStyle = {
  backgroundColor: "#FFFFFF",
  borderColor: "#1267E6",
  borderWidth: 2,
  borderStyle: "solid",
  textColor: "#0B1B33",
  fontSize: 13,
  fontWeight: "medium",
  textAlign: "center",
  opacity: 1,
  borderRadius: 12,
  shadow: "sm",
  shapeKind: "rounded_rectangle",
}

export const DEFAULT_MINDMAP_ROOT_STYLE: BoardObjectStyle = {
  backgroundColor: "#07254A",
  borderColor: "#1267E6",
  borderWidth: 2,
  borderStyle: "solid",
  textColor: "#FFFFFF",
  fontSize: 15,
  fontWeight: "semibold",
  textAlign: "center",
  opacity: 1,
  borderRadius: 18,
  shadow: "md",
  iconName: "Target",
}

export const DEFAULT_MINDMAP_CHILD_STYLE: BoardObjectStyle = {
  backgroundColor: "#EEF5FF",
  borderColor: "#BBD7FD",
  borderWidth: 1.5,
  borderStyle: "solid",
  textColor: "#07254A",
  fontSize: 13,
  fontWeight: "medium",
  textAlign: "left",
  opacity: 1,
  borderRadius: 14,
  shadow: "sm",
  iconName: "Lightbulb",
}

/**
 * Evrensel ERP Bağlantı Kayıt Defteri — Sunum ERP'deki GERÇEK 17 modül ve varlıkla birebir eşlenir.
 */
export const ERP_ENTITY_REGISTRY: Record<ErpEntityType, ErpEntityMeta> = {
  task: {
    type: "task",
    label: "Görev (Dahili)",
    pluralLabel: "Dahili Görevler",
    moduleLabel: "Görevler",
    permissionResource: "dashboard",
    baseUrl: "/dashboard/tasks",
    supportsCreate: true,
    supportsBidirectionalSync: true,
  },
  todo: {
    type: "todo",
    label: "Yapılacaklar",
    pluralLabel: "Yapılacaklar",
    moduleLabel: "Yapılacaklar",
    permissionResource: "todos",
    baseUrl: "/dashboard/todos",
    supportsCreate: true,
    supportsBidirectionalSync: true,
  },
  note: {
    type: "note",
    label: "Not",
    pluralLabel: "Notlar",
    moduleLabel: "Notlarım",
    permissionResource: "notes",
    baseUrl: "/dashboard/notes",
    supportsCreate: true,
    supportsBidirectionalSync: true,
  },
  calendar_event: {
    type: "calendar_event",
    label: "Takvim Etkinliği",
    pluralLabel: "Takvim Etkinlikleri",
    moduleLabel: "Takvim",
    permissionResource: "takvim",
    baseUrl: "/dashboard/takvim",
    supportsCreate: true,
    supportsBidirectionalSync: true,
  },
  customer: {
    type: "customer",
    label: "Müşteri",
    pluralLabel: "Müşteriler",
    moduleLabel: "CRM / Müşteriler",
    permissionResource: "customers",
    baseUrl: "/dashboard/customers",
    supportsCreate: false,
    supportsBidirectionalSync: true,
  },
  project: {
    type: "project",
    label: "Proje",
    pluralLabel: "Projeler",
    moduleLabel: "Projeler",
    permissionResource: "projects",
    baseUrl: "/dashboard/projects",
    supportsCreate: false,
    supportsBidirectionalSync: true,
  },
  operation: {
    type: "operation",
    label: "Operasyon / Sipariş",
    pluralLabel: "Operasyon & Sipariş Kayıtları",
    moduleLabel: "WMS & Sipariş",
    permissionResource: "orders",
    baseUrl: "/dashboard/orders",
    supportsCreate: false,
    supportsBidirectionalSync: true,
  },
  quote: {
    type: "quote",
    label: "Teklif",
    pluralLabel: "Teklifler",
    moduleLabel: "Hesaplama & Teklif",
    permissionResource: "hesaplama",
    baseUrl: "/dashboard/hesaplama-araci",
    supportsCreate: true,
    supportsBidirectionalSync: true,
    requiresApprovalForCreate: true,
  },
  calculation: {
    type: "calculation",
    label: "Hesaplama Kaydı",
    pluralLabel: "Hesaplamalar",
    moduleLabel: "Hesaplama Aracı",
    permissionResource: "hesaplama",
    baseUrl: "/dashboard/hesaplama-araci",
    supportsCreate: true,
    supportsBidirectionalSync: false,
  },
  finance: {
    type: "finance",
    label: "Finans / Bütçe Kaydı",
    pluralLabel: "Finans & Bütçe",
    moduleLabel: "Finans & Muhasebe",
    permissionResource: "financial",
    baseUrl: "/dashboard/finance",
    supportsCreate: true,
    supportsBidirectionalSync: true,
    requiresApprovalForCreate: true,
  },
  income_expense: {
    type: "income_expense",
    label: "Gelir-Gider Kaydı",
    pluralLabel: "Gelir-Gider Kayıtları",
    moduleLabel: "Finans",
    permissionResource: "financial",
    baseUrl: "/dashboard/finance",
    supportsCreate: true,
    supportsBidirectionalSync: true,
    requiresApprovalForCreate: true,
  },
  inventory: {
    type: "inventory",
    label: "Stok Kaydı",
    pluralLabel: "Stok Kartları",
    moduleLabel: "Stok & Envanter",
    permissionResource: "stok",
    baseUrl: "/dashboard/stok",
    supportsCreate: false,
    supportsBidirectionalSync: false,
  },
  product: {
    type: "product",
    label: "Ürün",
    pluralLabel: "Ürünler",
    moduleLabel: "Ürünler / B2B",
    permissionResource: "stok",
    baseUrl: "/dashboard/b2b",
    supportsCreate: false,
    supportsBidirectionalSync: false,
  },
  department: {
    type: "department",
    label: "Departman / Şube",
    pluralLabel: "Departmanlar",
    moduleLabel: "Organizasyon",
    permissionResource: "branches",
    baseUrl: "/dashboard/branches",
    supportsCreate: false,
    supportsBidirectionalSync: false,
  },
  personnel: {
    type: "personnel",
    label: "Personel",
    pluralLabel: "Personeller",
    moduleLabel: "İnsan Kaynakları",
    permissionResource: "users",
    baseUrl: "/dashboard/users",
    supportsCreate: false,
    supportsBidirectionalSync: false,
  },
  support_ticket: {
    type: "support_ticket",
    label: "Destek Talebi",
    pluralLabel: "Destek Talepleri",
    moduleLabel: "Teknik Destek",
    permissionResource: "dashboard",
    baseUrl: "/dashboard/support-tickets",
    supportsCreate: false,
    supportsBidirectionalSync: true,
  },
  file: {
    type: "file",
    label: "Dosya / Doküman",
    pluralLabel: "Dosya & Dokümanlar",
    moduleLabel: "Ajans Kütüphanesi",
    permissionResource: "files",
    baseUrl: "/dashboard/ajans-kutuphanesi",
    supportsCreate: false,
    supportsBidirectionalSync: false,
  },
}

export const ALL_ERP_ENTITY_TYPES = Object.keys(ERP_ENTITY_REGISTRY) as ErpEntityType[]

export const STATUS_LABELS_TR: Record<string, string> = {
  pending: "Bekliyor",
  todo: "Yapılacak",
  in_progress: "Devam Ediyor",
  IN_PROGRESS: "Devam Ediyor",
  REVIEW: "İncelemede",
  completed: "Tamamlandı",
  DONE: "Tamamlandı",
  done: "Tamamlandı",
  active: "Aktif",
  cancelled: "İptal",
  scheduled: "Planlandı",
  confirmed: "Onaylandı",
  approved: "Onaylı",
  APPROVED: "Onaylı",
  draft: "Taslak",
  resolved: "Çözüldü",
  closed: "Kapalı",
  delivered: "Teslim Edildi",
  hot: "Sıcak",
}

export const PRIORITY_LABELS_TR: Record<string, string> = {
  low: "Düşük",
  LOW: "Düşük",
  medium: "Orta",
  MEDIUM: "Orta",
  high: "Yüksek",
  HIGH: "Yüksek",
  urgent: "Acil",
  URGENT: "Acil",
}
