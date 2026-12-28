/**
 * Sunum ERP — Çoklu Arayüz Tasarım Sistemi (Multi-Interface Design System)
 * Merkezi Arayüz Preset Kayıt Defteri (Single Source of Truth)
 *
 * Her preset; Sunum ERP'nin mevcut marka kimliğini (#1267E6, #1579F9, #2A93F3, #07254A)
 * temel alır ve yalnızca renk değiştirmek yerine yerleşim mimarisini, yüzey dilini,
 * köşe geometrisini, gölgelendirmeyi, tipografi hiyerarşisini ve hareket dilini dönüştürür.
 *
 * Yeni bir arayüz eklemek için:
 *  1) InterfacePresetId birleşimine yeni kimliği ekleyin.
 *  2) INTERFACE_PRESETS dizisine yeni preset tanımını ekleyin.
 *  3) styles/interface-presets.css dosyasına [data-interface="<id>"] token bloğunu ekleyin.
 */

export type InterfacePresetId =
  | "default"
  | "bento-minimal"
  | "corporate-frame"
  | "frosted-console"
  | "spatial-glass"

export type InterfaceColorMode = "light" | "dark"

export type InterfaceLayoutMode =
  | "rail"
  | "top-pill"
  | "brand-frame"
  | "frosted-window"
  | "spatial-dock"

export interface InterfacePresetPreviewTokens {
  backdrop: string
  shellFrameBg?: string
  sidebarBg: string
  sidebarText: string
  sidebarActiveBg: string
  sidebarActiveText: string
  headerBg: string
  headerText: string
  headerBorder: string
  canvasBg: string
  cardBg: string
  cardBorder: string
  cardRadius: string
  cardShadow: string
  accentCardBg: string
  accentCardText: string
  textPrimary: string
  textMuted: string
  brand: string
  brandSky: string
  navy: string
  buttonRadius: string
  buttonBg: string
  buttonText: string
  tableRowBorder: string
  blurBackdrop?: boolean
}

export interface InterfacePresetDefinition {
  id: InterfacePresetId
  name: string
  shortName: string
  subtitle: string
  description: string
  badge: string
  mode: InterfaceColorMode
  layoutMode: InterfaceLayoutMode
  layoutLabel: string
  densityLabel: string
  referenceVideo: string
  referenceCode: string
  characteristics: string[]
  tokens: {
    surfaceStyle: string
    radiusCard: string
    radiusControl: string
    radiusButton: string
    shadowStyle: string
    typographyFeel: string
    motionProfile: string
    sidebarBehavior: string
    navbarBehavior: string
  }
  preview: InterfacePresetPreviewTokens
}

export const DEFAULT_INTERFACE_PRESET: InterfacePresetId = "default"

export const INTERFACE_PRESETS: readonly InterfacePresetDefinition[] = [
  {
    id: "default",
    name: "Berrak Cam (Varsayılan)",
    shortName: "Berrak Cam",
    subtitle: "Mevcut Sunum ERP Kurumsal Mavi Arayüzü",
    description:
      "Sunum ERP'nin özgün tasarım dili: dar sol ikon rayı, bulanıklaştırılmış üst sekme çubuğu, aydınlık cam kartlar ve kurumsal mavi vurgular.",
    badge: "Varsayılan",
    mode: "light",
    layoutMode: "rail",
    layoutLabel: "Dar İkon Rayı + Üst Sekme",
    densityLabel: "Dengeli",
    referenceVideo: "Mevcut Sunum ERP Tasarım Sistemi",
    referenceCode: "Sunum ERP Core",
    characteristics: [
      "Dar sol modül ikon rayı (64px)",
      "Alt çizgili üst alt-modül sekmeleri",
      "Aydınlık #F6F8FB zemin & 20px cam kartlar",
      "Tam hap (#1267E6 -> #1579F9) aksiyon butonları",
    ],
    tokens: {
      surfaceStyle: "Berrak yarı saydam beyaz cam (rgba 80% + 24px blur)",
      radiusCard: "20px",
      radiusControl: "12px",
      radiusButton: "9999px",
      shadowStyle: "Yumuşak kurumsal derinlik gölgesi",
      typographyFeel: "İnce (300) büyük KPI rakamları + temiz Inter hiyerarşi",
      motionProfile: "Akıcı 150ms–220ms cubic-bezier(0.16, 1, 0.3, 1)",
      sidebarBehavior: "Sabit dar ikon rayı + hover ipuçları",
      navbarBehavior: "Yapışkan 64px üst bar + hareketli alt çizgi",
    },
    preview: {
      backdrop: "#F6F8FB",
      sidebarBg: "#F1F4F9",
      sidebarText: "#5B6B82",
      sidebarActiveBg: "#EEF5FF",
      sidebarActiveText: "#1267E6",
      headerBg: "rgba(255,255,255,0.88)",
      headerText: "#0B1B33",
      headerBorder: "#E3E8F0",
      canvasBg: "#F6F8FB",
      cardBg: "#FFFFFF",
      cardBorder: "#E3E8F0",
      cardRadius: "10px",
      cardShadow: "0 4px 12px -4px rgba(11,27,51,0.08)",
      accentCardBg: "#EEF5FF",
      accentCardText: "#1267E6",
      textPrimary: "#0B1B33",
      textMuted: "#5B6B82",
      brand: "#1267E6",
      brandSky: "#2A93F3",
      navy: "#07254A",
      buttonRadius: "9999px",
      buttonBg: "#1267E6",
      buttonText: "#FFFFFF",
      tableRowBorder: "#EDF1F6",
    },
  },
  {
    id: "bento-minimal",
    name: "Bento Stüdyo",
    shortName: "Bento Stüdyo",
    subtitle: "Yan Menüsüz Üst Pill Navigasyon & Ferah Bento Kartlar",
    description:
      "Sol yan menüyü tamamen kaldıran, merkezde yüzen hap menü çubuğu, yüksek kontrastlı kurumsal lacivert aktif sekmeler ve geniş beyaz bento kartlarla modern çalışma alanı.",
    badge: "Üst Pill Menü",
    mode: "light",
    layoutMode: "top-pill",
    layoutLabel: "Yüzen Üst Pill Bar (Yan Menüsüz)",
    densityLabel: "Ferah & Geniş",
    referenceVideo:
      "A stunning and creative Dashboard V15 featuring a unique ui📊 Dashboard V15⚛️ React.js - CSS3 - .mp4",
    referenceCode: "Dashboard V15",
    characteristics: [
      "Yan menüsüz tam genişlik çalışma alanı",
      "Merkezde yüzen hap navigasyon + lacivert aktif kapsül",
      "Yüksek yuvarlaklı (24px) saf beyaz bento kartlar",
      "Yüksek kontrastlı kurumsal lacivert CTA & temiz tablolar",
    ],
    tokens: {
      surfaceStyle: "Sıcak-soğuk taş grisi (#F1F3F7) üzerinde saf mat beyaz kartlar",
      radiusCard: "24px",
      radiusControl: "14px",
      radiusButton: "9999px",
      shadowStyle: "Minimal stüdyo yumuşak kabartma gölgesi",
      typographyFeel: "Keskin yarı-kalın (600) başlıklar + güçlü KPI kontrastı",
      motionProfile: "Canlı 180ms hap geçişi + hafif kart yükselmesi",
      sidebarBehavior: "Masaüstünde yan menü yok; mobil çekmece korunur",
      navbarBehavior: "Üstte yüzen marka, merkez pill modül barı ve alt sekme kapsülleri",
    },
    preview: {
      backdrop: "#F0F2F7",
      sidebarBg: "transparent",
      sidebarText: "#5B6B82",
      sidebarActiveBg: "#07254A",
      sidebarActiveText: "#FFFFFF",
      headerBg: "#FFFFFF",
      headerText: "#0B1B33",
      headerBorder: "#E8ECF4",
      canvasBg: "#F0F2F7",
      cardBg: "#FFFFFF",
      cardBorder: "#EAEEF5",
      cardRadius: "12px",
      cardShadow: "0 2px 10px -2px rgba(7,37,74,0.06)",
      accentCardBg: "linear-gradient(135deg, #1267E6 0%, #1579F9 100%)",
      accentCardText: "#FFFFFF",
      textPrimary: "#07254A",
      textMuted: "#64748B",
      brand: "#1267E6",
      brandSky: "#2A93F3",
      navy: "#07254A",
      buttonRadius: "9999px",
      buttonBg: "#07254A",
      buttonText: "#FFFFFF",
      tableRowBorder: "#F1F4F9",
    },
  },
  {
    id: "corporate-frame",
    name: "Kurumsal Çerçeve",
    shortName: "Kurumsal Çerçeve",
    subtitle: "Marka Rengi Dış Çerçeve, Geniş Yan Menü & Yapısal ERP Düzeni",
    description:
      "Sunum ERP kurumsal mavisiyle sarılı dış çerçeve, daraltılabilir tam metinli yan menü, beyaz aktif seçim hapı ve yüksek veri okunabilirliğine sahip yapısal çalışma yüzeyi.",
    badge: "Kurumsal ERP",
    mode: "light",
    layoutMode: "brand-frame",
    layoutLabel: "Geniş Kurumsal Yan Menü + Çerçeve",
    densityLabel: "Veri Odaklı",
    referenceVideo:
      "A stunning and modern dashboard UI featuring beautiful glassmorphism effects, smooth transitions (1).mp4",
    referenceCode: "Dashboard V28",
    characteristics: [
      "Kurumsal Mavi–Lacivert tam çerçeve & geniş yan menü",
      "Tek tıkla daraltılabilir yan menü + beyaz aktif kapsül",
      "Yuvarlatılmış beyaz iç çalışma tuvali (22px)",
      "Yapısal 10px–14px kurumsal butonlar, formlar ve tablolar",
    ],
    tokens: {
      surfaceStyle: "Kurumsal mavi çerçeve içinde net beyaz & buz grisi çalışma tuvali",
      radiusCard: "14px",
      radiusControl: "10px",
      radiusButton: "10px",
      shadowStyle: "Keskin 1px çerçeveli düzenli kurumsal katman",
      typographyFeel: "Net 600 başlıklar + orta-kalın (500–600) tablo ve KPI verisi",
      motionProfile: "Ölçülü, kararlı 150ms kurumsal geçişler",
      sidebarBehavior: "244px tam metinli gruplu menü (68px'e daraltılabilir)",
      navbarBehavior: "İç tuval üstünde temiz modül sekme şeridi ve hızlı aksiyonlar",
    },
    preview: {
      backdrop: "linear-gradient(180deg, #1267E6 0%, #0B4FB8 58%, #07254A 100%)",
      shellFrameBg: "linear-gradient(180deg, #1267E6 0%, #0B4FB8 58%, #07254A 100%)",
      sidebarBg: "transparent",
      sidebarText: "rgba(255,255,255,0.82)",
      sidebarActiveBg: "#FFFFFF",
      sidebarActiveText: "#07254A",
      headerBg: "#FFFFFF",
      headerText: "#0B1B33",
      headerBorder: "#E2E8F0",
      canvasBg: "#F7F9FC",
      cardBg: "#FFFFFF",
      cardBorder: "#E2E8F0",
      cardRadius: "7px",
      cardShadow: "0 1px 3px rgba(7,37,74,0.06)",
      accentCardBg: "#EEF5FF",
      accentCardText: "#07254A",
      textPrimary: "#07254A",
      textMuted: "#5B6B82",
      brand: "#1267E6",
      brandSky: "#2A93F3",
      navy: "#07254A",
      buttonRadius: "5px",
      buttonBg: "#07254A",
      buttonText: "#FFFFFF",
      tableRowBorder: "#E9EFF6",
    },
  },
  {
    id: "frosted-console",
    name: "Buzlu Cam Konsol",
    shortName: "Buzlu Cam",
    subtitle: "Birleşik Füme Cam Pencere & Bütünleşik İkon Rayı",
    description:
      "Derin kurumsal lacivert-arduvaz stüdyo zemini üzerinde tek bir yüzen buzlu cam pencere, bütünleşik sol ikon rayı, alt çizgili üst sekmeler ve parlak kontrastlı kontroller.",
    badge: "Buzlu Cam",
    mode: "dark",
    layoutMode: "frosted-window",
    layoutLabel: "Birleşik Cam Çerçeve + İkon Rayı",
    densityLabel: "Dengeli",
    referenceVideo:
      "A stunning and modern dashboard UI featuring beautiful glassmorphism effects, smooth transitions.mp4",
    referenceCode: "Glassy Dashboard V30",
    characteristics: [
      "Tek parça yüzen buzlu cam konsol penceresi (26px)",
      "İnce 1px cam kenar parıltısı ve katmanlı koyu yüzeyler",
      "Alt çizgili sade üst sekmeler + dairesel cam ikon butonlar",
      "Yüksek okunabilirlikli beyaz metin & parlayan Sunum mavisi",
    ],
    tokens: {
      surfaceStyle: "Füme lacivert-arduvaz cam katmanları (22px blur + 140% saturate)",
      radiusCard: "18px",
      radiusControl: "12px",
      radiusButton: "9999px",
      shadowStyle: "Derin ortam gölgesi + üst kenar specular cam ışığı",
      typographyFeel: "Berrak beyaz başlıklar & yüksek kontrastlı gümüş ikincil metin",
      motionProfile: "Yumuşak 220ms cam odak ve parıltı geçişi",
      sidebarBehavior: "Cam pencere içine bütünleşik 70px dikey ikon rayı",
      navbarBehavior: "Bütünleşik cam başlık çubuğu + beyaz/mavi alt çizgili sekmeler",
    },
    preview: {
      backdrop:
        "radial-gradient(circle at 20% 15%, rgba(42,147,243,0.28) 0%, transparent 45%), linear-gradient(135deg, #101B2D 0%, #1B293E 52%, #0C1728 100%)",
      shellFrameBg: "rgba(30, 44, 66, 0.62)",
      sidebarBg: "rgba(255,255,255,0.05)",
      sidebarText: "rgba(226,232,240,0.72)",
      sidebarActiveBg: "rgba(255,255,255,0.18)",
      sidebarActiveText: "#FFFFFF",
      headerBg: "rgba(255,255,255,0.04)",
      headerText: "#F8FAFC",
      headerBorder: "rgba(255,255,255,0.12)",
      canvasBg: "rgba(18, 30, 49, 0.56)",
      cardBg: "rgba(255,255,255,0.08)",
      cardBorder: "rgba(255,255,255,0.15)",
      cardRadius: "9px",
      cardShadow: "0 10px 24px -8px rgba(4,10,22,0.55)",
      accentCardBg: "rgba(42,147,243,0.22)",
      accentCardText: "#FFFFFF",
      textPrimary: "#F8FAFC",
      textMuted: "rgba(203,213,225,0.76)",
      brand: "#3B9BFF",
      brandSky: "#60B2FF",
      navy: "#07254A",
      buttonRadius: "9999px",
      buttonBg: "#FFFFFF",
      buttonText: "#07254A",
      tableRowBorder: "rgba(255,255,255,0.10)",
      blurBackdrop: true,
    },
  },
  {
    id: "spatial-glass",
    name: "Mekânsal Cam",
    shortName: "Mekânsal Cam",
    subtitle: "Açık Tuval, Yüzen Dikey Dock & Bağımsız Cam Kapsüller",
    description:
      "Dış çerçevesiz, panoramik alacakaranlık lacivert ufuk atmosferi üzerinde serbest yüzen dikey cam dock (beyaz aktif küre) ve üstte bağımsız cam sekme kapsülleri.",
    badge: "Yüzen Dock",
    mode: "dark",
    layoutMode: "spatial-dock",
    layoutLabel: "Yüzen Dikey Dock + Üst Cam Kapsüller",
    densityLabel: "Mekânsal & Ferah",
    referenceVideo:
      "A stunning and modern Glassy Dashboard V57 featuring a premium glassmorphism design, elegant blu.mp4",
    referenceCode: "Glassy Dashboard V57",
    characteristics: [
      "Dış pencere çerçevesi olmadan serbest yüzen cam paneller",
      "Solda yüzen dikey hap dock + parlak beyaz aktif daire",
      "Üstte birbirinden ayrı yüzen cam sekme kapsülleri",
      "Panoramik alacakaranlık kurumsal lacivert derinlik + parlak mavi vurgu",
    ],
    tokens: {
      surfaceStyle: "Derin koyu mekanik cam (26px blur + belirgin beyaz kenar yansıması)",
      radiusCard: "24px",
      radiusControl: "14px",
      radiusButton: "9999px",
      shadowStyle: "Yüzen 3B mekânsal derinlik gölgesi + cam parıltısı",
      typographyFeel: "Aydınlık yüksek kontrastlı beyaz tipografi & net veri okunabilirliği",
      motionProfile: "Yüzer 240ms esnek cam odak ve kapsül animasyonu",
      sidebarBehavior: "Solda ortalanmış bağımsız dikey cam kapsül dock",
      navbarBehavior: "Üstte serbest yüzen bireysel cam hap sekmeler ve dairesel araçlar",
    },
    preview: {
      backdrop:
        "radial-gradient(ellipse at 50% 18%, rgba(42,147,243,0.34) 0%, transparent 55%), radial-gradient(ellipse at 82% 85%, rgba(18,103,230,0.32) 0%, transparent 55%), linear-gradient(180deg, #07162E 0%, #102546 46%, #091529 100%)",
      sidebarBg: "rgba(9, 20, 40, 0.72)",
      sidebarText: "rgba(226,232,240,0.74)",
      sidebarActiveBg: "#FFFFFF",
      sidebarActiveText: "#07254A",
      headerBg: "rgba(12, 24, 46, 0.66)",
      headerText: "#FFFFFF",
      headerBorder: "rgba(255,255,255,0.20)",
      canvasBg: "transparent",
      cardBg: "rgba(12, 24, 46, 0.62)",
      cardBorder: "rgba(255,255,255,0.20)",
      cardRadius: "12px",
      cardShadow: "0 14px 32px -10px rgba(3,8,20,0.68)",
      accentCardBg: "linear-gradient(135deg, #1579F9 0%, #2A93F3 100%)",
      accentCardText: "#FFFFFF",
      textPrimary: "#FFFFFF",
      textMuted: "rgba(214,225,240,0.78)",
      brand: "#2A93F3",
      brandSky: "#60B2FF",
      navy: "#07254A",
      buttonRadius: "9999px",
      buttonBg: "#2A93F3",
      buttonText: "#FFFFFF",
      tableRowBorder: "rgba(255,255,255,0.12)",
      blurBackdrop: true,
    },
  },
] as const

export const INTERFACE_PRESET_MAP: Record<InterfacePresetId, InterfacePresetDefinition> =
  INTERFACE_PRESETS.reduce(
    (acc, preset) => {
      acc[preset.id] = preset
      return acc
    },
    {} as Record<InterfacePresetId, InterfacePresetDefinition>
  )

export function isValidInterfacePresetId(value: unknown): value is InterfacePresetId {
  return typeof value === "string" && value in INTERFACE_PRESET_MAP
}

export function normalizeInterfacePresetId(value: unknown): InterfacePresetId {
  return isValidInterfacePresetId(value) ? value : DEFAULT_INTERFACE_PRESET
}

export function getInterfacePreset(id?: unknown): InterfacePresetDefinition {
  return INTERFACE_PRESET_MAP[normalizeInterfacePresetId(id)]
}

