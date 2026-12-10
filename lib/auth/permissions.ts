// Permission checking and authorization utilities

import type { Permissions, Role, UserBranchRole } from "./types"

export const ROLE_HIERARCHY = {
  "Super Admin": 5,
  "Branch Admin": 4,
  Employee: 3,
  "Field Staff": 2,
  Accountant: 2,
  "Temizlik Personeli": 1,
  "Tedarikçi": 1,
  Partner: 1,
}

export const RESOURCE_ALIASES: Record<string, string> = {
  duyurular: "announcements",
  announcements: "announcements",
  notlarim: "notes",
  notlar: "notes",
  notes: "notes",
  projeler: "projects",
  projects: "projects",
  kargo: "cargo",
  cargo: "cargo",
  dosyalar: "files",
  files: "files",
  magaza: "b2b",
  b2b: "b2b",
  hesaplama: "hesaplama",
  hesaplama_araci: "hesaplama",
  "sosyal-medya": "sosyal-medya",
  socialMedia: "sosyal-medya",
  sosyalmedya: "sosyal-medya",
  yapilacaklar: "todos",
  gorevler: "todos",
  todos: "todos",
  customers: "customers",
  musteriler: "customers",
  takvim: "takvim",
  calendar: "takvim",
  "file-delivery": "files",
  filedelivery: "files",
  tasks: "tasks",
  // ── İçerik Mağazası İzin Anahtarları ──────────────────────────
  icerik_magazasi_yukle:    "icerik_magazasi_yukle",
  icerik_magazasi_sil:      "icerik_magazasi_sil",
  icerik_magazasi_onayla:   "icerik_magazasi_onayla",
  icerik_magazasi_toplu:    "icerik_magazasi_toplu",
  icerik_magazasi_analitik: "icerik_magazasi_analitik",
  trash: "trash",
  "geri-donusum": "trash",
  stok: "stok",
  inventory: "stok",
  wms: "wms",
  satinalma: "satinalma",
  procurement: "satinalma",
  omnichannel: "omnichannel",
  "stok-ai": "stok-ai",
  ekosistem: "ekosistem",
  // ── Finans & İK & Diğer Modül Aliases ──────────────────────────
  finance: "financial",
  finans: "financial",
  financial: "financial",
  hr: "hr",
  ik: "hr",
  "insan-kaynaklari": "hr",
  "personel-talepleri": "hr",
  "icerik-takvimi": "icerik-takvimi",
  "ajans-kutuphanesi": "ajans-kutuphanesi",
  "icerik-magazasi": "icerik-magazasi",
  "personel-denetim": "personel-denetim",
  // ── Üretim Modülleri İzin Anahtarları ──────────────────────────
  uretim: "uretim",
  production: "uretim",
  uretim_bom_rota: "uretim_bom_rota",
  "uretim-bom-rota": "uretim_bom_rota",
  bom_rota: "uretim_bom_rota",
  uretim_mrp_mps: "uretim_mrp_mps",
  "uretim-mrp-mps": "uretim_mrp_mps",
  mrp_mps: "uretim_mrp_mps",
  uretim_is_emri: "uretim_is_emri",
  "uretim-is-emri": "uretim_is_emri",
  "is-emirleri": "uretim_is_emri",
  is_emri: "uretim_is_emri",
  uretim_kapasite: "uretim_kapasite",
  "uretim-kapasite": "uretim_kapasite",
  kapasite: "uretim_kapasite",
  uretim_kalite: "uretim_kalite",
  "uretim-kalite": "uretim_kalite",
  kalite: "uretim_kalite",
  uretim_bakim: "uretim_bakim",
  "uretim-bakim": "uretim_bakim",
  bakim: "uretim_bakim",
  // ── Lojistik & Depo Yönetimi İzin Anahtarları ──────────────────────────
  lojistik: "lojistik",
  logistics: "lojistik",
  lojistik_wms: "lojistik_wms",
  "lojistik-wms": "lojistik_wms",
  lojistik_sevkiyat_rota: "lojistik_sevkiyat_rota",
  "lojistik-sevkiyat-rota": "lojistik_sevkiyat_rota",
  sevkiyat: "lojistik_sevkiyat_rota",
  rota: "lojistik_sevkiyat_rota",
  lojistik_tedarikci: "lojistik_tedarikci",
  "lojistik-tedarikci": "lojistik_tedarikci",
  tedarikci: "lojistik_tedarikci",
  tedarikci_portali: "tedarikci_portali",
  "tedarikci-portali": "tedarikci_portali",
  lojistik_filo: "lojistik_filo",
  "lojistik-filo": "lojistik_filo",
  filo: "lojistik_filo",
  lojistik_iade: "lojistik_iade",
  "lojistik-iade": "lojistik_iade",
  iade: "lojistik_iade",
  rma: "lojistik_iade",
  // ── Turizm, Rent-a-Car, Otel PMS & B2B Partner İzin Anahtarları ─────────
  turizm: "turizm",
  tourism: "turizm",
  turizm_rentacar: "turizm_rentacar",
  "turizm-rentacar": "turizm_rentacar",
  "arac-kiralama": "turizm_rentacar",
  rentacar: "turizm_rentacar",
  turizm_otel: "turizm_otel",
  "turizm-otel": "turizm_otel",
  otel: "turizm_otel",
  pms: "turizm_otel",
  turizm_tur: "turizm_tur",
  "turizm-tur": "turizm_tur",
  tur: "turizm_tur",
  "tur-operatorlugu": "turizm_tur",
  turizm_b2b: "turizm_b2b",
  "turizm-b2b": "turizm_b2b",
  "partner-agi": "turizm_b2b",
  partner_portali: "partner_portali",
  "partner-portali": "partner_portali",
  // ── Akıllı Beyaz Tahta & Zihin Haritası İzin Anahtarları ─────────
  whiteboard: "whiteboard",
  whiteboards: "whiteboard",
  "beyaz-tahta": "whiteboard",
  beyaz_tahta: "whiteboard",
  beyaztahta: "whiteboard",
}

export const PRODUCTION_PERMISSION_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "approve",
] as const

export type ProductionPermissionAction = (typeof PRODUCTION_PERMISSION_ACTIONS)[number]

export const PRODUCTION_PERMISSION_ACTION_LABELS: Record<ProductionPermissionAction, string> = {
  read: "Görüntüle",
  create: "Oluştur",
  update: "Düzenle",
  delete: "Sil",
  approve: "Onayla",
}

const PRODUCTION_ACTION_ALIASES: Record<string, ProductionPermissionAction> = {
  read: "read",
  view: "read",
  goruntule: "read",
  "görüntüle": "read",
  create: "create",
  write: "create",
  olustur: "create",
  "oluştur": "create",
  update: "update",
  edit: "update",
  duzenle: "update",
  "düzenle": "update",
  delete: "delete",
  sil: "delete",
  approve: "approve",
  onayla: "approve",
}

export const LOGISTICS_PERMISSION_ACTIONS = PRODUCTION_PERMISSION_ACTIONS
export const LOGISTICS_PERMISSION_ACTION_LABELS = PRODUCTION_PERMISSION_ACTION_LABELS
export const TOURISM_PERMISSION_ACTIONS = PRODUCTION_PERMISSION_ACTIONS
export const TOURISM_PERMISSION_ACTION_LABELS = PRODUCTION_PERMISSION_ACTION_LABELS

// ── Notlar & Yapılacaklar İzin Kodları ────────────────────────────────────────
export const NOTE_PERMISSION_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "share",
] as const

export type NotePermissionAction = (typeof NOTE_PERMISSION_ACTIONS)[number]

export const NOTE_PERMISSION_ACTION_LABELS: Record<NotePermissionAction, string> = {
  read: "Görüntüle",
  create: "Oluştur",
  update: "Düzenle",
  delete: "Sil",
  share: "Paylaş",
}

export const TODO_PERMISSION_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "assign",
  "manage_automation",
] as const

export type TodoPermissionAction = (typeof TODO_PERMISSION_ACTIONS)[number]

export const TODO_PERMISSION_ACTION_LABELS: Record<TodoPermissionAction, string> = {
  read: "Görüntüle",
  create: "Oluştur",
  update: "Düzenle",
  delete: "Sil",
  assign: "Ata",
  manage_automation: "Otomasyon Yönet",
}

// ── Hesaplama ve Teklif Motoru İzin Kodları ───────────────────────────────────
export const HESAPLAMA_PERMISSION_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "approve",
  "view_cost",
  "manage_settings",
  "convert_order",
] as const

export type HesaplamaPermissionAction = (typeof HESAPLAMA_PERMISSION_ACTIONS)[number]

export const HESAPLAMA_PERMISSION_ACTION_LABELS: Record<HesaplamaPermissionAction, string> = {
  read: "Teklif Görüntüle",
  create: "Teklif Oluştur",
  update: "Teklif Düzenle",
  delete: "Teklif Sil",
  approve: "Teklif Onayla",
  view_cost: "Maliyet ve Marj Görüntüle",
  manage_settings: "Ayar ve Kural Yönet",
  convert_order: "Siparişe Dönüştür",
}

const EXTENDED_ACTION_ALIASES: Record<string, string> = {
  ...PRODUCTION_ACTION_ALIASES,
  share: "share",
  paylas: "share",
  "paylaş": "share",
  assign: "assign",
  ata: "assign",
  manage_automation: "manage_automation",
  "otomasyon_yonet": "manage_automation",
  "otomasyon yönet": "manage_automation",
  view_cost: "view_cost",
  maliyet_goruntule: "view_cost",
  "maliyet görüntüle": "view_cost",
  manage_settings: "manage_settings",
  ayar_yonet: "manage_settings",
  "ayar yönet": "manage_settings",
  convert_order: "convert_order",
  siparise_donustur: "convert_order",
  "siparişe dönüştür": "convert_order",
}

export function normalizeProductionPermissionAction(action: string): string {
  return EXTENDED_ACTION_ALIASES[action.toLowerCase()] ?? action
}

export const normalizePermissionAction = normalizeProductionPermissionAction

export function normalizePermissionResource(resource: string): string {
  return RESOURCE_ALIASES[resource] ?? resource
}

export function normalizePermissionsObject(permissions: Record<string, string[] | undefined>): Record<string, string[]> {
  return Object.entries(permissions).reduce((acc, [key, value]) => {
    if (!value) return acc
    const normalizedKey = normalizePermissionResource(key)
    if (!acc[normalizedKey]) {
      acc[normalizedKey] = value
    } else {
      acc[normalizedKey] = Array.from(new Set([...acc[normalizedKey], ...value]))
    }
    return acc
  }, {} as Record<string, string[]>)
}

// Check if user has specific permission
export function hasPermission(
  userRoles: UserBranchRole[],
  branchId: string,
  resource: string,
  action: string,
): boolean {
  const normalizedResource = normalizePermissionResource(resource)

  // Super Admin has all permissions across all branches
  const superAdminRole = userRoles.find((ur) => ur.role?.name === "Super Admin")
  if (superAdminRole) return true

  // Check branch-specific permissions
  const branchRole = userRoles.find((ur) => ur.branchId === branchId)
  if (!branchRole || !branchRole.role) return false

  const permissions = normalizePermissionsObject(branchRole.role.permissions)[normalizedResource]
  if (!permissions) return false

  if (
    normalizedResource === "uretim" ||
    normalizedResource.startsWith("uretim_") ||
    normalizedResource === "lojistik" ||
    normalizedResource.startsWith("lojistik_") ||
    normalizedResource === "tedarikci_portali" ||
    normalizedResource === "turizm" ||
    normalizedResource.startsWith("turizm_") ||
    normalizedResource === "partner_portali" ||
    normalizedResource === "stok" ||
    normalizedResource === "wms" ||
    normalizedResource === "satinalma" ||
    normalizedResource === "omnichannel" ||
    normalizedResource === "notes" ||
    normalizedResource === "todos" ||
    normalizedResource === "whiteboard"
  ) {
    const normalizedAction = normalizeProductionPermissionAction(action)
    return permissions.some((p) => normalizeProductionPermissionAction(p) === normalizedAction)
  }

  return permissions.includes(action)
}

// Check if user can access branch
export function canAccessBranch(userRoles: UserBranchRole[], branchId: string): boolean {
  // Super Admin can access all branches
  const superAdminRole = userRoles.find((ur) => ur.role?.name === "Super Admin")
  if (superAdminRole) return true

  // Check if user has any role in this branch
  return userRoles.some((ur) => ur.branchId === branchId)
}

// Get user's role in a specific branch
export function getBranchRole(userRoles: UserBranchRole[], branchId: string): Role | null {
  const branchRole = userRoles.find((ur) => ur.branchId === branchId)
  return branchRole?.role || null
}

// Check if user is Super Admin
export function isSuperAdmin(userRoles: UserBranchRole[]): boolean {
  return userRoles.some((ur) => ur.role?.name === "Super Admin")
}

// Check if user is Branch Admin for specific branch
export function isBranchAdmin(userRoles: UserBranchRole[], branchId: string): boolean {
  const role = getBranchRole(userRoles, branchId)
  return role?.name === "Branch Admin" || isSuperAdmin(userRoles)
}

// Get all accessible branches for user
export function getAccessibleBranches(userRoles: UserBranchRole[]): string[] {
  // Super Admin can access all branches - return special flag
  if (isSuperAdmin(userRoles)) {
    return ["*"]
  }

  return userRoles.map((ur) => ur.branchId)
}

// Filter data by branch access
export function filterByBranchAccess<T extends { branchId: string }>(
  data: T[],
  userRoles: UserBranchRole[],
  currentBranchId?: string,
): T[] {
  // Super Admin sees all
  if (isSuperAdmin(userRoles)) {
    // If specific branch selected, filter to that branch
    if (currentBranchId) {
      return data.filter((item) => item.branchId === currentBranchId)
    }
    return data
  }

  const accessibleBranches = getAccessibleBranches(userRoles)

  // If specific branch selected, only show that branch
  if (currentBranchId) {
    return data.filter((item) => item.branchId === currentBranchId && accessibleBranches.includes(item.branchId))
  }

  return data.filter((item) => accessibleBranches.includes(item.branchId))
}

// Default roles with permissions
export const DEFAULT_ROLES: Record<string, Permissions> = {
  "Super Admin": {
    branches: ["create", "read", "update", "delete", "manage_all"],
    users: ["create", "read", "update", "delete", "assign_roles"],
    customers: ["create", "read", "update", "delete", "view_all_branches"],
    leads: ["create", "read", "update", "delete", "view_all_branches"],
    financial: ["create", "read", "update", "delete", "view_all_branches"],
    orders: ["create", "read", "update", "delete", "approve", "view_all_branches"],
    files: ["create", "read", "update", "delete", "view_all_branches"],
    reports: ["view_all_branches"],
    settings: ["manage_system", "manage_branches"],
    takvim: ["create", "read", "update", "delete"],
    todos: ["read", "create", "update", "delete", "assign", "manage_automation"],
    notes: ["read", "create", "update", "delete", "share"],
    whiteboard: ["read", "create", "update", "delete", "share"],
    projects: ["create", "read", "update", "delete"],
    tasks: ["create", "read", "update", "delete"],
    cargo: ["create", "read", "update", "delete"],
    b2b: ["create", "read", "update", "delete"],
    hesaplama: ["create", "read", "update", "delete", "approve", "view_cost", "manage_settings", "convert_order"],
    "sosyal-medya": ["create", "read", "update", "delete"],
    hr: ["create", "read", "update", "delete"],
    announcements: ["create", "read", "update", "delete"],
    chat: ["create", "read", "update", "delete"],
    stok: ["create", "read", "update", "delete"],
    wms: ["create", "read", "update", "delete"],
    satinalma: ["create", "read", "update", "delete"],
    omnichannel: ["create", "read", "update", "delete"],
    "stok-ai": ["create", "read", "update", "delete"],
    uretim: ["read", "create", "update", "delete", "approve"],
    uretim_bom_rota: ["read", "create", "update", "delete", "approve"],
    uretim_mrp_mps: ["read", "create", "update", "delete", "approve"],
    uretim_is_emri: ["read", "create", "update", "delete", "approve"],
    uretim_kapasite: ["read", "create", "update", "delete", "approve"],
    uretim_kalite: ["read", "create", "update", "delete", "approve"],
    uretim_bakim: ["read", "create", "update", "delete", "approve"],
    lojistik: ["read", "create", "update", "delete", "approve"],
    lojistik_wms: ["read", "create", "update", "delete", "approve"],
    lojistik_sevkiyat_rota: ["read", "create", "update", "delete", "approve"],
    lojistik_tedarikci: ["read", "create", "update", "delete", "approve"],
    lojistik_filo: ["read", "create", "update", "delete", "approve"],
    lojistik_iade: ["read", "create", "update", "delete", "approve"],
    tedarikci_portali: ["read", "create", "update", "delete", "approve"],
    turizm: ["read", "create", "update", "delete", "approve"],
    turizm_rentacar: ["read", "create", "update", "delete", "approve"],
    turizm_otel: ["read", "create", "update", "delete", "approve"],
    turizm_tur: ["read", "create", "update", "delete", "approve"],
    turizm_b2b: ["read", "create", "update", "delete", "approve"],
    partner_portali: ["read", "create", "update", "delete", "approve"],
    trash: ["read", "restore", "purge"],
  },
  "Branch Admin": {
    branches: ["read", "update"],
    users: ["create", "read", "update", "assign_roles"],
    customers: ["create", "read", "update", "delete"],
    leads: ["create", "read", "update", "delete", "assign"],
    financial: ["create", "read", "update", "delete"],
    orders: ["create", "read", "update", "approve"],
    files: ["create", "read", "update"],
    reports: ["view_branch"],
    settings: ["manage_branch"],
    takvim: ["read", "create", "update"],
    ai: ["read", "upload"],
    projects: ["read", "create", "update"],
    todos: ["read", "create", "update", "delete", "assign", "manage_automation"],
    notes: ["read", "create", "update", "delete", "share"],
    whiteboard: ["read", "create", "update", "delete", "share"],
    hesaplama: ["read", "create"],
    b2b: ["read", "create"],
    cargo: ["read", "create", "update"],
    hr: ["read", "create"],
    "sosyal-medya": ["read", "create"],
    announcements: ["read", "create"],
    chat: ["read", "create"],
    stok: ["read", "create", "update"],
    wms: ["read", "create", "update"],
    satinalma: ["read", "create"],
    omnichannel: ["read", "create"],
    "stok-ai": ["read"],
    uretim: ["read", "create", "update", "approve"],
    uretim_bom_rota: ["read", "create", "update", "approve"],
    uretim_mrp_mps: ["read", "create", "update", "approve"],
    uretim_is_emri: ["read", "create", "update", "approve"],
    uretim_kapasite: ["read", "create", "update", "approve"],
    uretim_kalite: ["read", "create", "update", "approve"],
    uretim_bakim: ["read", "create", "update", "approve"],
    lojistik: ["read", "create", "update", "approve"],
    lojistik_wms: ["read", "create", "update", "approve"],
    lojistik_sevkiyat_rota: ["read", "create", "update", "approve"],
    lojistik_tedarikci: ["read", "create", "update", "approve"],
    lojistik_filo: ["read", "create", "update", "approve"],
    lojistik_iade: ["read", "create", "update", "approve"],
    tedarikci_portali: ["read", "create", "update"],
    turizm: ["read", "create", "update", "approve"],
    turizm_rentacar: ["read", "create", "update", "approve"],
    turizm_otel: ["read", "create", "update", "approve"],
    turizm_tur: ["read", "create", "update", "approve"],
    turizm_b2b: ["read", "create", "update", "approve"],
    partner_portali: ["read", "create", "update"],
    trash: ["read"],
  },
  Employee: {
    branches: ["read"],
    users: ["read"],
    customers: ["create", "read", "update"],
    leads: ["create", "read", "update"],
    financial: ["read"],
    orders: ["create", "read", "update"],
    files: ["create", "read"],
    reports: ["view_own"],
    settings: [],
    takvim: ["read", "create"],
    ai: ["read"],
    projects: ["read"],
    todos: ["read", "create", "update", "assign"],
    notes: ["read", "create", "update", "share"],
    whiteboard: ["read", "create", "update", "share"],
    hesaplama: ["read"],
    b2b: ["read"],
    cargo: ["read"],
    hr: ["read"],
    "sosyal-medya": ["read"],
    announcements: ["read"],
    chat: ["read", "create"],
    stok: ["read"],
    wms: ["read"],
    uretim: ["read"],
    uretim_bom_rota: ["read"],
    uretim_mrp_mps: ["read"],
    uretim_is_emri: ["read"],
    uretim_kapasite: ["read"],
    uretim_kalite: ["read"],
    uretim_bakim: ["read"],
    lojistik: ["read"],
    lojistik_wms: ["read", "update"],
    lojistik_sevkiyat_rota: ["read"],
    lojistik_tedarikci: ["read"],
    lojistik_filo: ["read"],
    lojistik_iade: ["read"],
    turizm: ["read"],
    turizm_rentacar: ["read"],
    turizm_otel: ["read"],
    turizm_tur: ["read"],
    turizm_b2b: ["read"],
    trash: ["read"],
  },
  "Field Staff": {
    branches: ["read"],
    users: ["read"],
    customers: ["read", "update"],
    leads: ["create", "read", "update"],
    financial: [],
    orders: ["create", "read"],
    files: ["create", "read"],
    reports: ["view_own"],
    settings: [],
    takvim: ["read"],
    ai: ["read"],
    projects: ["read"],
    todos: ["read", "create", "update"],
    notes: ["read", "create", "update"],
    whiteboard: ["read", "create", "update"],
    cargo: ["read"],
    lojistik_sevkiyat_rota: ["read", "update"],
    lojistik_filo: ["read"],
    turizm_rentacar: ["read", "update"],
    turizm_otel: ["read"],
    turizm_tur: ["read", "update"],
    announcements: ["read"],
    chat: ["read", "create"],
  },
  Accountant: {
    branches: ["read"],
    users: ["read"],
    customers: ["read"],
    leads: ["read"],
    financial: ["create", "read", "update", "delete"],
    orders: ["read"],
    files: ["read"],
    reports: ["view_branch", "export"],
    settings: [],
    takvim: ["read"],
    ai: ["read"],
    hesaplama: ["read", "create"],
    announcements: ["read"],
    chat: ["read", "create"],
    todos: ["read", "create", "update"],
    notes: ["read", "create", "update", "share"],
    whiteboard: ["read", "create", "update", "share"],
    satinalma: ["read"],
    omnichannel: ["read"],
    lojistik_tedarikci: ["read"],
    lojistik_iade: ["read"],
    turizm_rentacar: ["read"],
    turizm_otel: ["read"],
    turizm_tur: ["read"],
    turizm_b2b: ["read"],
  },
  "Tedarikçi": {
    lojistik_tedarikci: ["read", "create", "update"],
    tedarikci_portali: ["read", "create", "update"],
  },
  Partner: {
    turizm_b2b: ["read", "create", "update"],
    partner_portali: ["read", "create", "update"],
  },
  "Temizlik Personeli": {
    turizm_otel: ["read", "update"],
    notes: ["read"],
    todos: ["read", "update"],
  },
  "Tur Rehberi": {
    turizm_tur: ["read", "update"],
    notes: ["read"],
    todos: ["read", "update"],
  },
}
