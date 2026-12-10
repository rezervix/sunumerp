/**
 * Sunum ERP — 24 Hazır Kurumsal Şablon Blueprint Üreticisi & Örnekleme Motoru
 *
 * NOT: Bu dosya yalnızca seed veritabanına (`boardTemplate` koleksiyonu) şablon eklemek ve
 * veritabanından okunan şablon blueprint'lerini yeni panoya kopyalamak için kullanılır.
 * Arayüz bileşenleri şablonları doğrudan `/api/whiteboards/templates` (DB) üzerinden okur.
 */

import {
  DEFAULT_MINDMAP_CHILD_STYLE,
  DEFAULT_MINDMAP_ROOT_STYLE,
  DEFAULT_SHAPE_STYLE,
  DEFAULT_STICKY_STYLE,
} from "./constants"
import type {
  BoardConnection,
  BoardFrame,
  BoardLayer,
  BoardObject,
  BoardObjectStyle,
  BoardTemplate,
  BoardTemplateBlueprint,
  ConnectorLineType,
  MindMapSide,
  ShapeKind,
  TableData,
} from "./types"

type BpLayer = BoardTemplateBlueprint["layers"][number]
type BpFrame = BoardTemplateBlueprint["frames"][number]
type BpObj = BoardTemplateBlueprint["objects"][number]
type BpConn = BoardTemplateBlueprint["connections"][number]

function layer(id: string, name: string, orderIndex = 0, color = "#1267E6"): BpLayer {
  return { id, name, orderIndex, visible: true, locked: false, opacity: 1, color }
}

function frame(
  id: string,
  title: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: Partial<BpFrame> = {}
): BpFrame {
  return {
    id,
    title,
    sectionType: opts.sectionType ?? "frame",
    description: opts.description ?? "",
    x,
    y,
    width,
    height,
    color: opts.color ?? "#FFFFFF",
    borderColor: opts.borderColor ?? "#BBD7FD",
    headerBg: opts.headerBg ?? "#EEF5FF",
    zIndex: opts.zIndex ?? 0,
    layerId: opts.layerId ?? "layer-main",
    orderIndex: opts.orderIndex ?? 0,
    locked: false,
    hidden: false,
    collapsed: false,
  }
}

function sticky(
  id: string,
  x: number,
  y: number,
  title: string,
  text: string,
  bg = "#FFF4DC",
  border = "#F5C97B",
  opts: Partial<BpObj> = {}
): BpObj {
  return {
    id,
    type: "sticky",
    x,
    y,
    width: opts.width ?? 210,
    height: opts.height ?? 140,
    rotation: 0,
    zIndex: opts.zIndex ?? 10,
    layerId: opts.layerId ?? "layer-main",
    frameId: opts.frameId ?? null,
    groupId: null,
    parentNodeId: null,
    side: null,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...DEFAULT_STICKY_STYLE,
      backgroundColor: bg,
      borderColor: border,
      ...(opts.style || {}),
    },
    content: {
      title,
      text,
      category: opts.content?.category ?? "Genel",
      priority: opts.content?.priority ?? "medium",
      ...(opts.content || {}),
    },
    tagIds: opts.tagIds ?? [],
  }
}

function shape(
  id: string,
  shapeKind: ShapeKind,
  x: number,
  y: number,
  width: number,
  height: number,
  text: string,
  stylePatch: Partial<BoardObjectStyle> = {},
  frameId: string | null = null
): BpObj {
  return {
    id,
    type: "shape",
    x,
    y,
    width,
    height,
    rotation: 0,
    zIndex: 12,
    layerId: "layer-main",
    frameId,
    groupId: null,
    parentNodeId: null,
    side: null,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...DEFAULT_SHAPE_STYLE,
      shapeKind,
      ...stylePatch,
    },
    content: {
      title: text,
      text,
    },
    tagIds: [],
  }
}

function mmNode(
  id: string,
  x: number,
  y: number,
  title: string,
  parentNodeId: string | null,
  side: MindMapSide,
  opts: {
    description?: string
    iconName?: string
    bg?: string
    border?: string
    textColor?: string
    width?: number
    height?: number
    order?: number
  } = {}
): BpObj {
  const isRoot = parentNodeId === null
  const base = isRoot ? DEFAULT_MINDMAP_ROOT_STYLE : DEFAULT_MINDMAP_CHILD_STYLE
  return {
    id,
    type: "mindmap_node",
    x,
    y,
    width: opts.width ?? (isRoot ? 240 : 200),
    height: opts.height ?? (isRoot ? 76 : 62),
    rotation: 0,
    zIndex: isRoot ? 20 : 15,
    layerId: "layer-main",
    frameId: null,
    groupId: null,
    parentNodeId,
    side,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...base,
      backgroundColor: opts.bg ?? base.backgroundColor,
      borderColor: opts.border ?? base.borderColor,
      textColor: opts.textColor ?? base.textColor,
      iconName: opts.iconName ?? base.iconName,
    },
    content: {
      title,
      text: title,
      description: opts.description ?? "",
      mindMapDirection: "horizontal",
      mindMapOrder: opts.order ?? 0,
    },
    tagIds: [],
  }
}

function tableObj(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  rows: string[][],
  frameId: string | null = null
): BpObj {
  const tableData: TableData = {
    rows: rows.length,
    cols: rows[0]?.length ?? 1,
    headerRow: true,
    cells: rows.map((r, ri) =>
      r.map((cell) => ({
        text: cell,
        bold: ri === 0,
        bgColor: ri === 0 ? "#EEF5FF" : "#FFFFFF",
        textColor: ri === 0 ? "#07254A" : "#0B1B33",
        align: "left" as const,
      }))
    ),
  }
  return {
    id,
    type: "table",
    x,
    y,
    width,
    height,
    rotation: 0,
    zIndex: 14,
    layerId: "layer-main",
    frameId,
    groupId: null,
    parentNodeId: null,
    side: null,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...DEFAULT_SHAPE_STYLE,
      backgroundColor: "#FFFFFF",
      borderColor: "#E3E8F0",
      borderWidth: 1,
      borderRadius: 14,
    },
    content: { title, tableData },
    tagIds: [],
  }
}

function checklistObj(
  id: string,
  x: number,
  y: number,
  title: string,
  items: Array<{ text: string; done?: boolean }>,
  frameId: string | null = null
): BpObj {
  return {
    id,
    type: "checklist",
    x,
    y,
    width: 280,
    height: Math.max(170, 96 + items.length * 32),
    rotation: 0,
    zIndex: 14,
    layerId: "layer-main",
    frameId,
    groupId: null,
    parentNodeId: null,
    side: null,
    collapsed: false,
    locked: false,
    hidden: false,
    style: {
      ...DEFAULT_SHAPE_STYLE,
      backgroundColor: "#FFFFFF",
      borderColor: "#BBD7FD",
      borderWidth: 1.5,
      borderRadius: 16,
    },
    content: {
      title,
      priority: "medium",
      checklistItems: items.map((it, i) => ({
        id: `${id}-item-${i + 1}`,
        text: it.text,
        done: Boolean(it.done),
      })),
    },
    tagIds: [],
  }
}

function conn(
  id: string,
  sourceObjectId: string,
  targetObjectId: string,
  opts: {
    lineType?: ConnectorLineType
    label?: string
    color?: string
    isMindMapEdge?: boolean
    bidirectional?: boolean
  } = {}
): BpConn {
  return {
    id,
    sourceObjectId,
    targetObjectId,
    sourceAnchor: "auto",
    targetAnchor: "auto",
    lineType: opts.lineType ?? "curved",
    startArrow: opts.bidirectional ? "arrow" : "none",
    endArrow: opts.isMindMapEdge ? "none" : "arrow",
    bidirectional: Boolean(opts.bidirectional),
    label: opts.label ?? "",
    color: opts.color ?? "#1267E6",
    strokeWidth: opts.isMindMapEdge ? 2.5 : 2,
    strokeStyle: "solid",
    isMindMapEdge: Boolean(opts.isMindMapEdge),
  }
}

/**
 * 24 Kurumsal Hazır Şablon Koleksiyonu (DB seed için)
 */
export function buildAll24SystemTemplates(nowIso: string): BoardTemplate[] {
  const mk = (
    id: string,
    name: string,
    description: string,
    category: BoardTemplate["category"],
    icon: string,
    previewColor: string,
    tags: string[],
    blueprint: BoardTemplateBlueprint
  ): BoardTemplate => ({
    id,
    name,
    description,
    category,
    scope: "system",
    isSystem: true,
    icon,
    previewColor,
    tags,
    ownerId: null,
    branchId: null,
    blueprint,
    usageCount: 0,
    createdAt: nowIso,
    updatedAt: nowIso,
  })

  return [
    // 1. Serbest beyin fırtınası
    mk(
      "tpl-brainstorming",
      "Serbest Beyin Fırtınası",
      "Fikir toplama, kümeleme ve oylama için hazır renkli not alanları ve oylama bölümü.",
      "brainstorming",
      "Lightbulb",
      "#1267E6",
      ["beyin-firtinasi", "fikir", "ekip"],
      {
        layers: [layer("layer-main", "Ana Katman", 0)],
        frames: [
          frame("f-ideas", "1. Fikir Havuzu", 40, 40, 500, 380, { orderIndex: 0 }),
          frame("f-top", "2. Öncelikli Fikirler & Aksiyonlar", 580, 40, 420, 380, {
            orderIndex: 1,
            headerBg: "#E7F6EC",
            borderColor: "#A7DFBA",
          }),
        ],
        objects: [
          sticky("s1", 70, 110, "Müşteri Deneyimi", "Self-servis teklif onay portalında canlı sohbet desteği ekleyelim.", "#FFF4DC", "#F5C97B", { frameId: "f-ideas" }),
          sticky("s2", 300, 110, "Otomasyon", "Haftalık KPI özetlerini otomatik e-posta ve pano kartı olarak üretelim.", "#EEF5FF", "#BBD7FD", { frameId: "f-ideas" }),
          sticky("s3", 70, 270, "Gelir Artışı", "Mevcut müşterilere yıllık bakım paketi çapraz satışı kurgulayalım.", "#E7F6EC", "#A7DFBA", { frameId: "f-ideas" }),
          sticky("s4", 300, 270, "Hızlandırma", "Teklif onay adımlarını tek tıkla ERP görevine bağlayalım.", "#F3EEFF", "#D4C2FC", { frameId: "f-ideas" }),
          checklistObj("c1", 620, 115, "Seçilen Aksiyonlar", [
            { text: "Öncelikli 2 fikri ERP görevine dönüştür", done: false },
            { text: "Sorumlu ekip liderlerini ata", done: false },
            { text: "Sonraki değerlendirme toplantısını takvime ekle", done: false },
          ], "f-top"),
        ],
        connections: [conn("cn1", "s2", "c1", { lineType: "curved", label: "Seçildi" })],
      }
    ),

    // 2. Zihin haritası
    mk(
      "tpl-mindmap",
      "Zihin Haritası",
      "Sağ ve sol yönlü dallanan, daraltılabilir hiyerarşik zihin haritası şablonu.",
      "mindmap",
      "Network",
      "#07254A",
      ["zihin-haritasi", "hiyerarsi", "strateji"],
      {
        layers: [layer("layer-main", "Zihin Haritası", 0)],
        frames: [],
        objects: [
          mmNode("mm-root", 440, 240, "Ana Konu / Strateji", null, "root", { iconName: "Target" }),
          mmNode("mm-r1", 760, 130, "Büyüme & Satış", "mm-root", "right", { iconName: "TrendingUp", order: 0 }),
          mmNode("mm-r1a", 1020, 90, "Yeni Pazarlar", "mm-r1", "right", { bg: "#FFFFFF", border: "#E3E8F0", iconName: "Globe", order: 0 }),
          mmNode("mm-r1b", 1020, 175, "Müşteri Sadakati", "mm-r1", "right", { bg: "#FFFFFF", border: "#E3E8F0", iconName: "Users", order: 1 }),
          mmNode("mm-r2", 760, 330, "Ürün & İnovasyon", "mm-root", "right", { iconName: "Rocket", bg: "#E7F6EC", border: "#A7DFBA", textColor: "#0B532B", order: 1 }),
          mmNode("mm-l1", 140, 145, "Operasyonel Verimlilik", "mm-root", "left", { iconName: "Layers", bg: "#FFF4DC", border: "#F5C97B", textColor: "#5C3600", order: 0 }),
          mmNode("mm-l2", 140, 320, "Finans & Bütçe", "mm-root", "left", { iconName: "Wallet", bg: "#F3EEFF", border: "#D4C2FC", textColor: "#3B1E7A", order: 1 }),
        ],
        connections: [
          conn("mc1", "mm-root", "mm-r1", { isMindMapEdge: true, color: "#1267E6" }),
          conn("mc2", "mm-r1", "mm-r1a", { isMindMapEdge: true, color: "#2A93F3" }),
          conn("mc3", "mm-r1", "mm-r1b", { isMindMapEdge: true, color: "#2A93F3" }),
          conn("mc4", "mm-root", "mm-r2", { isMindMapEdge: true, color: "#0B7A3E" }),
          conn("mc5", "mm-root", "mm-l1", { isMindMapEdge: true, color: "#9A5B00" }),
          conn("mc6", "mm-root", "mm-l2", { isMindMapEdge: true, color: "#6D28D9" }),
        ],
      }
    ),

    // 3. İş planlama
    mk(
      "tpl-business-plan",
      "İş Planlama",
      "Değer önerisi, gelir modeli, maliyet yapısı ve hedef kitle için iş planı kanvası.",
      "planning",
      "Briefcase",
      "#1267E6",
      ["is-plani", "kanvas", "yonetim"],
      {
        layers: [layer("layer-main", "İş Planı", 0)],
        frames: [
          frame("bp-1", "Değer Önerisi & Hedef Kitle", 40, 40, 460, 260, { orderIndex: 0 }),
          frame("bp-2", "Gelir & Maliyet Modeli", 530, 40, 460, 260, { orderIndex: 1, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
          frame("bp-3", "İlk 90 Gün Uygulama Planı", 40, 330, 950, 240, { orderIndex: 2, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
        ],
        objects: [
          sticky("bp-s1", 65, 105, "Temel Değer", "Kurumsal müşteriler için uçtan uca entegre dijital operasyon platformu.", "#EEF5FF", "#BBD7FD", { frameId: "bp-1", width: 200 }),
          sticky("bp-s2", 280, 105, "Hedef Segment", "50+ çalışanlı üretim, ajans ve dağıtım firmaları.", "#FFFFFF", "#E3E8F0", { frameId: "bp-1", width: 200 }),
          tableObj("bp-t1", 555, 100, 410, 180, "Finansal Özet", [
            ["Kalem", "Hedef (TRY)", "Dönem"],
            ["Abonelik Geliri", "450.000 ₺", "Aylık"],
            ["Operasyon Maliyeti", "185.000 ₺", "Aylık"],
            ["Net Marj Hedefi", "%58", "Yıllık"],
          ], "bp-2"),
          checklistObj("bp-c1", 70, 395, "90 Günlük Kilometre Taşları", [
            { text: "Pilot müşteri onboarding tamamlanması", done: true },
            { text: "Satış ekibi fiyatlandırma eğitimi", done: false },
            { text: "Q1 bütçe onayı ve finansal takip bağlantısı", done: false },
          ], "bp-3"),
        ],
        connections: [conn("bp-cn1", "bp-s1", "bp-t1", { lineType: "elbow", label: "Gelir Etkisi" })],
      }
    ),

    // 4. Proje planlama
    mk(
      "tpl-project-plan",
      "Proje Planlama",
      "Kapsam, fazlar, teslimatlar, görev listesi ve risk takibi içeren proje panosu.",
      "planning",
      "FolderKanban",
      "#1267E6",
      ["proje", "teslimat", "faz"],
      {
        layers: [layer("layer-main", "Proje Planı", 0)],
        frames: [
          frame("pp-1", "Faz 1: Analiz & Kapsam", 40, 40, 320, 340, { orderIndex: 0 }),
          frame("pp-2", "Faz 2: Geliştirme & Üretim", 390, 40, 320, 340, { orderIndex: 1 }),
          frame("pp-3", "Faz 3: Test & Canlıya Geçiş", 740, 40, 320, 340, { orderIndex: 2, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("pp-s1", 70, 110, "İhtiyaç Dokümanı", "Paydaş beklentileri ve başarı kriterlerinin netleştirilmesi.", "#EEF5FF", "#BBD7FD", { frameId: "pp-1", width: 260 }),
          checklistObj("pp-c1", 410, 105, "Uygulama Görevleri", [
            { text: "Tasarım ve teknik mimari onayı", done: true },
            { text: "Ana modüllerin geliştirilmesi", done: false },
            { text: "ERP veri bağlantılarının testi", done: false },
          ], "pp-2"),
          sticky("pp-s2", 770, 110, "Kabul Testi (UAT)", "Müşteri onayı, eğitim ve canlı ortam devri.", "#E7F6EC", "#A7DFBA", { frameId: "pp-3", width: 260 }),
        ],
        connections: [
          conn("pp-cn1", "pp-s1", "pp-c1", { lineType: "straight" }),
          conn("pp-cn2", "pp-c1", "pp-s2", { lineType: "straight" }),
        ],
      }
    ),

    // 5. SWOT analizi
    mk(
      "tpl-swot",
      "SWOT Analizi",
      "Güçlü yönler, zayıf yönler, fırsatlar ve tehditler için 4 bölgeli stratejik analiz matrisi.",
      "strategy",
      "Grid2x2",
      "#07254A",
      ["swot", "strateji", "analiz"],
      {
        layers: [layer("layer-main", "SWOT Matrisi", 0)],
        frames: [
          frame("sw-s", "Güçlü Yönler (Strengths)", 40, 40, 440, 280, { orderIndex: 0, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
          frame("sw-w", "Zayıf Yönler (Weaknesses)", 510, 40, 440, 280, { orderIndex: 1, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
          frame("sw-o", "Fırsatlar (Opportunities)", 40, 350, 440, 280, { orderIndex: 2, headerBg: "#EEF5FF", borderColor: "#BBD7FD" }),
          frame("sw-t", "Tehditler (Threats)", 510, 350, 440, 280, { orderIndex: 3, headerBg: "#FDECEC", borderColor: "#F4B4B7" }),
        ],
        objects: [
          sticky("sw-1", 70, 110, "Entegre ERP Altyapısı", "CRM, finans, lojistik ve proje süreçlerinin tek çatı altında olması.", "#E7F6EC", "#A7DFBA", { frameId: "sw-s" }),
          sticky("sw-2", 540, 110, "Kaynak Darboğazı", "Yoğun dönemlerde tasarım ve teslimat kapasitesinin zorlanması.", "#FFF4DC", "#F5C97B", { frameId: "sw-w" }),
          sticky("sw-3", 70, 420, "Yeni Bölge Şubeleri", "Ankara ve İzmir pazarlarında kurumsal talep artışı.", "#EEF5FF", "#BBD7FD", { frameId: "sw-o" }),
          sticky("sw-4", 540, 420, "Rekabetçi Fiyat Baskısı", "Büyük ihalelerde agresif indirim beklentisi.", "#FDECEC", "#F4B4B7", { frameId: "sw-t" }),
        ],
        connections: [],
      }
    ),

    // 6. Karar ağacı
    mk(
      "tpl-decision-tree",
      "Karar Ağacı",
      "Koşullu karar düğümleri ve sonuç dallarıyla yapılandırılmış karar analiz şeması.",
      "strategy",
      "GitBranch",
      "#1267E6",
      ["karar-agaci", "akış", "analiz"],
      {
        layers: [layer("layer-main", "Karar Ağacı", 0)],
        frames: [],
        objects: [
          shape("dt-start", "flow_start_end", 380, 40, 220, 68, "Teklif / Yatırım Talebi", { backgroundColor: "#07254A", textColor: "#FFFFFF", borderColor: "#07254A" }),
          shape("dt-d1", "flow_decision", 390, 160, 200, 115, "Bütçe > 100.000 ₺?", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }),
          shape("dt-yes", "flow_process", 140, 340, 210, 88, "Yönetim Kurulu Onayı", { backgroundColor: "#EEF5FF", borderColor: "#1267E6" }),
          shape("dt-no", "flow_process", 630, 340, 210, 88, "Şube Müdürü Onayı", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E" }),
          shape("dt-end", "flow_start_end", 380, 490, 220, 68, "ERP Kaydı & Uygulama", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E", textColor: "#0B532B" }),
        ],
        connections: [
          conn("dt-c1", "dt-start", "dt-d1", { lineType: "straight" }),
          conn("dt-c2", "dt-d1", "dt-yes", { lineType: "elbow", label: "Evet" }),
          conn("dt-c3", "dt-d1", "dt-no", { lineType: "elbow", label: "Hayır" }),
          conn("dt-c4", "dt-yes", "dt-end", { lineType: "elbow" }),
          conn("dt-c5", "dt-no", "dt-end", { lineType: "elbow" }),
        ],
      }
    ),

    // 7. İş akışı diyagramı
    mk(
      "tpl-workflow",
      "İş Akışı Diyagramı",
      "Başlangıç, işlem adımları, karar noktası ve doküman çıktılarıyla standart iş akışı.",
      "process",
      "Workflow",
      "#1267E6",
      ["is-akisi", "flowchart", "surec"],
      {
        layers: [layer("layer-main", "İş Akışı", 0)],
        frames: [frame("wf-f1", "Standart İş Akışı", 30, 30, 1020, 360, { orderIndex: 0 })],
        objects: [
          shape("wf-1", "flow_start_end", 60, 150, 160, 72, "Talep Girişi", { backgroundColor: "#EEF5FF" }, "wf-f1"),
          shape("wf-2", "flow_process", 270, 145, 180, 82, "Analiz & Hazırlık", {}, "wf-f1"),
          shape("wf-3", "flow_decision", 500, 130, 150, 112, "Onaylandı mı?", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }, "wf-f1"),
          shape("wf-4", "flow_document", 710, 140, 170, 92, "Çıktı & ERP Kaydı", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E" }, "wf-f1"),
          shape("wf-5", "flow_process", 500, 285, 150, 70, "Revizyon Döngüsü", { backgroundColor: "#FDECEC", borderColor: "#C42B31" }, "wf-f1"),
        ],
        connections: [
          conn("wf-c1", "wf-1", "wf-2", { lineType: "straight" }),
          conn("wf-c2", "wf-2", "wf-3", { lineType: "straight" }),
          conn("wf-c3", "wf-3", "wf-4", { lineType: "straight", label: "Evet" }),
          conn("wf-c4", "wf-3", "wf-5", { lineType: "straight", label: "Hayır", color: "#C42B31" }),
          conn("wf-c5", "wf-5", "wf-2", { lineType: "elbow", label: "Tekrar", color: "#C42B31" }),
        ],
      }
    ),

    // 8. Süreç haritası
    mk(
      "tpl-process-map",
      "Süreç Haritası",
      "Departmanlar arası kulvar (swimlane) yapısıyla uçtan uca kurumsal süreç haritası.",
      "process",
      "Layers",
      "#07254A",
      ["surec-haritasi", "swimlane", "operasyon"],
      {
        layers: [layer("layer-main", "Süreç Haritası", 0)],
        frames: [
          frame("pm-l1", "Satış & Müşteri İlişkileri", 40, 40, 940, 165, { sectionType: "section", orderIndex: 0 }),
          frame("pm-l2", "Operasyon & Teslimat", 40, 225, 940, 165, { sectionType: "section", orderIndex: 1, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
          frame("pm-l3", "Finans & Faturalama", 40, 410, 940, 165, { sectionType: "section", orderIndex: 2, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          shape("pm-1", "flow_process", 80, 105, 200, 76, "Sipariş / Teklif Onayı", {}, "pm-l1"),
          shape("pm-2", "flow_process", 360, 290, 210, 76, "Üretim / Hazırlık & Sevk", {}, "pm-l2"),
          shape("pm-3", "flow_database", 670, 465, 190, 90, "E-Fatura & Tahsilat", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E" }, "pm-l3"),
        ],
        connections: [
          conn("pm-c1", "pm-1", "pm-2", { lineType: "elbow", label: "İş Emri" }),
          conn("pm-c2", "pm-2", "pm-3", { lineType: "elbow", label: "Teslim Belgesi" }),
        ],
      }
    ),

    // 9. Organizasyon şeması
    mk(
      "tpl-org-chart",
      "Organizasyon Şeması",
      "Üst yönetim, departman müdürlükleri ve uzman rollerini gösteren kurumsal organizasyon şeması.",
      "org",
      "Users",
      "#07254A",
      ["organizasyon", "ik", "hiyerarsi"],
      {
        layers: [layer("layer-main", "Organizasyon", 0)],
        frames: [],
        objects: [
          shape("org-ceo", "rounded_rectangle", 390, 40, 230, 82, "Genel Müdür / CEO", { backgroundColor: "#07254A", textColor: "#FFFFFF", borderColor: "#07254A" }),
          shape("org-ops", "rounded_rectangle", 90, 195, 210, 78, "Operasyon & Proje Direktörü", { backgroundColor: "#EEF5FF" }),
          shape("org-sales", "rounded_rectangle", 400, 195, 210, 78, "Satış & CRM Direktörü", { backgroundColor: "#EEF5FF" }),
          shape("org-fin", "rounded_rectangle", 710, 195, 210, 78, "Finans & Mali İşler Müdürü", { backgroundColor: "#EEF5FF" }),
          shape("org-t1", "rounded_rectangle", 90, 340, 210, 70, "Kreatif & Yazılım Ekibi", { backgroundColor: "#FFFFFF", borderColor: "#E3E8F0" }),
          shape("org-t2", "rounded_rectangle", 400, 340, 210, 70, "Müşteri Temsilcileri", { backgroundColor: "#FFFFFF", borderColor: "#E3E8F0" }),
          shape("org-t3", "rounded_rectangle", 710, 340, 210, 70, "Muhasebe & Bütçe Uzmanları", { backgroundColor: "#FFFFFF", borderColor: "#E3E8F0" }),
        ],
        connections: [
          conn("oc-1", "org-ceo", "org-ops", { lineType: "elbow" }),
          conn("oc-2", "org-ceo", "org-sales", { lineType: "elbow" }),
          conn("oc-3", "org-ceo", "org-fin", { lineType: "elbow" }),
          conn("oc-4", "org-ops", "org-t1", { lineType: "straight" }),
          conn("oc-5", "org-sales", "org-t2", { lineType: "straight" }),
          conn("oc-6", "org-fin", "org-t3", { lineType: "straight" }),
        ],
      }
    ),

    // 10. Departman görev dağılımı
    mk(
      "tpl-dept-tasks",
      "Departman Görev Dağılımı",
      "Departman kolonları altında sorumluluklar, teslim tarihleri ve ERP görev kartları.",
      "org",
      "ClipboardList",
      "#1267E6",
      ["departman", "gorev", "dagilim"],
      {
        layers: [layer("layer-main", "Görev Dağılımı", 0)],
        frames: [
          frame("dt-f1", "Kreatif & Tasarım", 40, 40, 310, 360, { orderIndex: 0 }),
          frame("dt-f2", "Yazılım & Ar-Ge", 380, 40, 310, 360, { orderIndex: 1, headerBg: "#F3EEFF", borderColor: "#D4C2FC" }),
          frame("dt-f3", "Mali İşler & Finans", 720, 40, 310, 360, { orderIndex: 2, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          checklistObj("dt-c1", 55, 110, "Kreatif Teslimatlar", [
            { text: "Kampanya ana görselleri", done: true },
            { text: "Müşteri onay sunumu", done: false },
          ], "dt-f1"),
          checklistObj("dt-c2", 395, 110, "Yazılım Sprinti", [
            { text: "API entegrasyon testleri", done: false },
            { text: "Performans optimizasyonu", done: false },
          ], "dt-f2"),
          checklistObj("dt-c3", 735, 110, "Finans Kontrolleri", [
            { text: "Hakediş fatura kontrolü", done: true },
            { text: "Bütçe sapma analizi", done: false },
          ], "dt-f3"),
        ],
        connections: [],
      }
    ),

    // 11. Ürün geliştirme planı
    mk(
      "tpl-product-roadmap",
      "Ürün Geliştirme Planı",
      "Keşif, tasarım, geliştirme ve lansman çeyreklerine ayrılmış ürün yol haritası.",
      "planning",
      "Rocket",
      "#1267E6",
      ["urun", "roadmap", "gelistirme"],
      {
        layers: [layer("layer-main", "Ürün Yol Haritası", 0)],
        frames: [
          frame("pr-q1", "Q1 — Keşif & Prototip", 40, 40, 300, 340, { orderIndex: 0 }),
          frame("pr-q2", "Q2 — Çekirdek Geliştirme", 370, 40, 300, 340, { orderIndex: 1 }),
          frame("pr-q3", "Q3 — Beta & Lansman", 700, 40, 300, 340, { orderIndex: 2, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("pr-1", 70, 110, "Kullanıcı Araştırması", "Müşteri görüşmeleri ve öncelik matrisi.", "#EEF5FF", "#BBD7FD", { frameId: "pr-q1", width: 240 }),
          sticky("pr-2", 400, 110, "Modül Entegrasyonu", "Gerçek zamanlı iş birliği ve çift yönlü ERP senkronizasyonu.", "#FFF4DC", "#F5C97B", { frameId: "pr-q2", width: 240 }),
          sticky("pr-3", 730, 110, "Genel Yayın", "Dokümantasyon, webinar ve kurumsal geçiş planı.", "#E7F6EC", "#A7DFBA", { frameId: "pr-q3", width: 240 }),
        ],
        connections: [
          conn("pr-c1", "pr-1", "pr-2", { lineType: "straight" }),
          conn("pr-c2", "pr-2", "pr-3", { lineType: "straight" }),
        ],
      }
    ),

    // 12. Toplantı notları
    mk(
      "tpl-meeting-notes",
      "Toplantı Notları",
      "Gündem, alınan kararlar, katılımcılar ve ERP görevine dönüştürülebilir aksiyon maddeleri.",
      "meeting",
      "MessageSquareText",
      "#1267E6",
      ["toplanti", "kararlar", "aksiyon"],
      {
        layers: [layer("layer-main", "Toplantı Panosu", 0)],
        frames: [
          frame("mn-1", "Gündem & Tartışma Notları", 40, 40, 460, 360, { orderIndex: 0 }),
          frame("mn-2", "Alınan Kararlar & Aksiyonlar", 530, 40, 440, 360, { orderIndex: 1, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("mn-s1", 70, 110, "Gündem 1: Aylık Hedefler", "Satış pipeline dönüşüm oranı ve teslimat SLA değerlendirmesi.", "#EEF5FF", "#BBD7FD", { frameId: "mn-1", width: 400, height: 110 }),
          sticky("mn-s2", 70, 240, "Gündem 2: Kaynak Planı", "Yeni kurumsal proje için ekip kapasite dengelemesi.", "#FFF4DC", "#F5C97B", { frameId: "mn-1", width: 400, height: 110 }),
          checklistObj("mn-c1", 565, 110, "Toplantı Aksiyon Maddeleri", [
            { text: "Proje bütçe revizyonunu Finans birimine ilet", done: false },
            { text: "Müşteri sunum tarihini ERP takvimine ekle", done: false },
            { text: "Haftalık durum raporunu paylaş", done: false },
          ], "mn-2"),
        ],
        connections: [conn("mn-cn1", "mn-s1", "mn-c1", { lineType: "curved" })],
      }
    ),

    // 13. Haftalık planlama
    mk(
      "tpl-weekly-plan",
      "Haftalık Planlama",
      "Pazartesi–Cuma günlük odak alanları ve haftalık öncelik kontrol listesi.",
      "planning",
      "CalendarDays",
      "#1267E6",
      ["haftalik", "planlama", "takvim"],
      {
        layers: [layer("layer-main", "Haftalık Plan", 0)],
        frames: [
          frame("wp-1", "Pazartesi", 40, 40, 210, 320, { orderIndex: 0 }),
          frame("wp-2", "Salı", 270, 40, 210, 320, { orderIndex: 1 }),
          frame("wp-3", "Çarşamba", 500, 40, 210, 320, { orderIndex: 2 }),
          frame("wp-4", "Perşembe", 730, 40, 210, 320, { orderIndex: 3 }),
          frame("wp-5", "Cuma", 960, 40, 210, 320, { orderIndex: 4, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("wp-s1", 55, 110, "Haftalık Açılış", "Ekip senkronizasyonu ve önceliklendirme.", "#EEF5FF", "#BBD7FD", { frameId: "wp-1", width: 180, height: 120 }),
          sticky("wp-s2", 285, 110, "Müşteri Görüşmeleri", "Teklif sunumları ve takip aramaları.", "#FFF4DC", "#F5C97B", { frameId: "wp-2", width: 180, height: 120 }),
          sticky("wp-s3", 515, 110, "Derin Çalışma", "Ana proje teslimatları ve teknik inceleme.", "#F3EEFF", "#D4C2FC", { frameId: "wp-3", width: 180, height: 120 }),
          sticky("wp-s4", 745, 110, "Kalite & Onay", "Revizyon kontrolü ve ara değerlendirme.", "#FFFFFF", "#E3E8F0", { frameId: "wp-4", width: 180, height: 120 }),
          sticky("wp-s5", 975, 110, "Hafta Kapanışı", "Raporlama ve gelecek hafta hazırlığı.", "#E7F6EC", "#A7DFBA", { frameId: "wp-5", width: 180, height: 120 }),
        ],
        connections: [],
      }
    ),

    // 14. Aylık planlama
    mk(
      "tpl-monthly-plan",
      "Aylık Planlama",
      "4 haftalık blok, aylık hedef tablosu ve kilometre taşı kontrol listesi.",
      "planning",
      "CalendarRange",
      "#07254A",
      ["aylik", "planlama", "hedef"],
      {
        layers: [layer("layer-main", "Aylık Plan", 0)],
        frames: [
          frame("mp-1", "Aylık Ana Hedefler & Haftalık Dağılım", 40, 40, 960, 420, { orderIndex: 0 }),
        ],
        objects: [
          tableObj("mp-t1", 70, 105, 900, 220, "Aylık Çalışma Takvimi", [
            ["Hafta", "Odak Alanı", "Sorumlu Birim", "Hedef Çıktı", "Durum"],
            ["1. Hafta", "Planlama & Bütçe", "Yönetim / Finans", "Aylık hedef onayı", "Tamamlandı"],
            ["2. Hafta", "Üretim & Teslimat", "Operasyon", "Müşteri ara teslimleri", "Devam Ediyor"],
            ["3. Hafta", "Satış & Teklifler", "CRM / Satış", "Yeni teklif kapanışları", "Planlandı"],
            ["4. Hafta", "Denetim & Rapor", "Tüm Birimler", "Aylık performans kapanışı", "Planlandı"],
          ], "mp-1"),
        ],
        connections: [],
      }
    ),

    // 15. Hedef ve KPI haritası
    mk(
      "tpl-kpi-map",
      "Hedef ve KPI Haritası",
      "OKR ve ölçülebilir KPI ağaç yapısı ile kurumsal hedef hizalama panosu.",
      "strategy",
      "Target",
      "#1267E6",
      ["kpi", "okr", "hedef"],
      {
        layers: [layer("layer-main", "KPI Haritası", 0)],
        frames: [],
        objects: [
          mmNode("kpi-root", 420, 210, "2026 Kurumsal Hedef", null, "root", { iconName: "Target", width: 250 }),
          mmNode("kpi-1", 750, 90, "Ciro Büyümesi: +%35", "kpi-root", "right", { iconName: "TrendingUp", bg: "#E7F6EC", border: "#A7DFBA", textColor: "#0B532B" }),
          mmNode("kpi-2", 750, 210, "Müşteri Memnuniyeti: %94+", "kpi-root", "right", { iconName: "ShieldCheck", bg: "#EEF5FF", border: "#BBD7FD" }),
          mmNode("kpi-3", 750, 330, "Zamanında Teslimat: %96", "kpi-root", "right", { iconName: "CheckCircle2", bg: "#FFF4DC", border: "#F5C97B", textColor: "#5C3600" }),
          tableObj("kpi-tbl", 40, 120, 330, 220, "KPI Takip Özeti", [
            ["Metrik", "Hedef", "Gerçekleşen"],
            ["Net Kâr Marjı", "%28", "%26.4"],
            ["Teklif Dönüşümü", "%42", "%44.1"],
            ["Aktif Proje SLA", "%95", "%92.8"],
          ]),
        ],
        connections: [
          conn("kc1", "kpi-root", "kpi-1", { isMindMapEdge: true, color: "#0B7A3E" }),
          conn("kc2", "kpi-root", "kpi-2", { isMindMapEdge: true, color: "#1267E6" }),
          conn("kc3", "kpi-root", "kpi-3", { isMindMapEdge: true, color: "#9A5B00" }),
        ],
      }
    ),

    // 16. Problem çözme diyagramı
    mk(
      "tpl-problem-solving",
      "Problem Çözme Diyagramı",
      "Problem tanımı, kök neden analizi, alternatif çözümler ve uygulama adımları.",
      "risk",
      "Wrench",
      "#C42B31",
      ["problem-cozme", "kok-neden", "aksiyon"],
      {
        layers: [layer("layer-main", "Problem Çözme", 0)],
        frames: [
          frame("ps-1", "1. Problem Tanımı", 40, 40, 280, 300, { orderIndex: 0, headerBg: "#FDECEC", borderColor: "#F4B4B7" }),
          frame("ps-2", "2. Kök Nedenler", 350, 40, 280, 300, { orderIndex: 1, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
          frame("ps-3", "3. Çözüm & Doğrulama", 660, 40, 310, 300, { orderIndex: 2, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("ps-s1", 65, 110, "Mevcut Sorun", "Teslimat ve revizyon onaylarında ortalama 3 gün gecikme yaşanıyor.", "#FDECEC", "#F4B4B7", { frameId: "ps-1", width: 230 }),
          sticky("ps-s2", 375, 110, "Kök Neden", "Görsel planlar ile ERP görev listeleri ayrı araçlarda takip ediliyor.", "#FFF4DC", "#F5C97B", { frameId: "ps-2", width: 230 }),
          checklistObj("ps-c1", 675, 105, "Çözüm Aksiyonları", [
            { text: "Pano kartlarını doğrudan ERP görevine bağla", done: false },
            { text: "SLA aşım uyarılarını aktif et", done: false },
          ], "ps-3"),
        ],
        connections: [
          conn("ps-cn1", "ps-s1", "ps-s2", { lineType: "straight" }),
          conn("ps-cn2", "ps-s2", "ps-c1", { lineType: "straight" }),
        ],
      }
    ),

    // 17. Sebep-sonuç analizi
    mk(
      "tpl-cause-effect",
      "Sebep-Sonuç Analizi",
      "Neden zincirleri ve etki ilişkilerini görselleştiren yapısal analiz diyagramı.",
      "risk",
      "GitCompareArrows",
      "#9A5B00",
      ["sebep-sonuc", "analiz", "kalite"],
      {
        layers: [layer("layer-main", "Sebep-Sonuç", 0)],
        frames: [],
        objects: [
          sticky("ce-c1", 60, 80, "Neden 1: Süreç", "Standart kontrol listesi kullanılmıyor.", "#FFF4DC", "#F5C97B"),
          sticky("ce-c2", 60, 260, "Neden 2: İletişim", "Müşteri geri bildirimleri dağınık kanallarda.", "#EEF5FF", "#BBD7FD"),
          shape("ce-mid", "flow_process", 380, 175, 200, 88, "Ara Etki: Yeniden İşlem", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }),
          shape("ce-res", "flow_start_end", 680, 175, 220, 88, "Sonuç: Maliyet & Gecikme", { backgroundColor: "#FDECEC", borderColor: "#C42B31", textColor: "#7F1D1D" }),
        ],
        connections: [
          conn("ce-l1", "ce-c1", "ce-mid", { lineType: "curved" }),
          conn("ce-l2", "ce-c2", "ce-mid", { lineType: "curved" }),
          conn("ce-l3", "ce-mid", "ce-res", { lineType: "straight", color: "#C42B31" }),
        ],
      }
    ),

    // 18. Balık kılçığı diyagramı (Ishikawa)
    mk(
      "tpl-fishbone",
      "Balık Kılçığı Diyagramı",
      "İnsan, Süreç, Teknoloji ve Malzeme eksenlerinde klasik Ishikawa kök neden diyagramı.",
      "risk",
      "Fish",
      "#07254A",
      ["balik-kilcigi", "ishikawa", "kalite"],
      {
        layers: [layer("layer-main", "Ishikawa", 0)],
        frames: [],
        objects: [
          shape("fb-head", "hexagon", 820, 210, 210, 110, "ANA PROBLEM / ETKİ", { backgroundColor: "#07254A", textColor: "#FFFFFF", borderColor: "#07254A" }),
          shape("fb-top1", "rounded_rectangle", 140, 70, 180, 66, "İnsan & Yetkinlik", { backgroundColor: "#EEF5FF" }),
          shape("fb-top2", "rounded_rectangle", 460, 70, 180, 66, "Süreç & Metodoloji", { backgroundColor: "#EEF5FF" }),
          shape("fb-bot1", "rounded_rectangle", 140, 390, 180, 66, "Teknoloji & Araçlar", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }),
          shape("fb-bot2", "rounded_rectangle", 460, 390, 180, 66, "Malzeme & Tedarik", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }),
          shape("fb-spine", "line", 100, 253, 710, 24, "", { borderColor: "#07254A", borderWidth: 3 }),
        ],
        connections: [
          conn("fb-c1", "fb-top1", "fb-head", { lineType: "elbow", color: "#1267E6" }),
          conn("fb-c2", "fb-top2", "fb-head", { lineType: "elbow", color: "#1267E6" }),
          conn("fb-c3", "fb-bot1", "fb-head", { lineType: "elbow", color: "#9A5B00" }),
          conn("fb-c4", "fb-bot2", "fb-head", { lineType: "elbow", color: "#9A5B00" }),
        ],
      }
    ),

    // 19. Müşteri yolculuğu haritası
    mk(
      "tpl-customer-journey",
      "Müşteri Yolculuğu Haritası",
      "Farkındalık, değerlendirme, satın alma, kullanım ve sadakat temas noktaları haritası.",
      "sales",
      "Route",
      "#1267E6",
      ["musteri-yolculugu", "crm", "deneyim"],
      {
        layers: [layer("layer-main", "Müşteri Yolculuğu", 0)],
        frames: [
          frame("cj-1", "1. Farkındalık", 40, 40, 230, 310, { orderIndex: 0 }),
          frame("cj-2", "2. Değerlendirme", 295, 40, 230, 310, { orderIndex: 1 }),
          frame("cj-3", "3. Satın Alma", 550, 40, 230, 310, { orderIndex: 2, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
          frame("cj-4", "4. Onboarding & Sadakat", 805, 40, 230, 310, { orderIndex: 3, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("cj-s1", 55, 110, "Temas Noktası", "Web sitesi, referans ve LinkedIn kampanyası.", "#EEF5FF", "#BBD7FD", { frameId: "cj-1", width: 200 }),
          sticky("cj-s2", 310, 110, "Demo & Teklif", "Canlı ürün sunumu ve ihtiyaca özel teklif.", "#FFFFFF", "#E3E8F0", { frameId: "cj-2", width: 200 }),
          sticky("cj-s3", 565, 110, "Sözleşme Onayı", "Fiyat mutabakatı ve ERP sipariş açılışı.", "#FFF4DC", "#F5C97B", { frameId: "cj-3", width: 200 }),
          sticky("cj-s4", 820, 110, "Başarı & Yenileme", "Eğitim, periyodik inceleme ve ek modül satışı.", "#E7F6EC", "#A7DFBA", { frameId: "cj-4", width: 200 }),
        ],
        connections: [
          conn("cj-c1", "cj-s1", "cj-s2", { lineType: "straight" }),
          conn("cj-c2", "cj-s2", "cj-s3", { lineType: "straight" }),
          conn("cj-c3", "cj-s3", "cj-s4", { lineType: "straight" }),
        ],
      }
    ),

    // 20. Satış süreci haritası
    mk(
      "tpl-sales-process",
      "Satış Süreci Haritası",
      "Potansiyel müşteri yakalamadan teklif, sözleşme ve tahsilata kadar uçtan uca satış akışı.",
      "sales",
      "TrendingUp",
      "#0B7A3E",
      ["satis", "teklif", "crm"],
      {
        layers: [layer("layer-main", "Satış Süreci", 0)],
        frames: [frame("sp-f1", "Kurumsal Satış Hunisi", 30, 30, 1120, 320, { orderIndex: 0 })],
        objects: [
          shape("sp-1", "flow_start_end", 60, 140, 150, 74, "Potansiyel Müşteri", { backgroundColor: "#EEF5FF" }, "sp-f1"),
          shape("sp-2", "flow_process", 245, 140, 150, 74, "İhtiyaç Analizi", {}, "sp-f1"),
          shape("sp-3", "flow_document", 430, 134, 160, 86, "Teklif Hazırlama", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }, "sp-f1"),
          shape("sp-4", "flow_decision", 630, 122, 140, 110, "Onaylandı mı?", { backgroundColor: "#EEF5FF" }, "sp-f1"),
          shape("sp-5", "flow_process", 810, 140, 145, 74, "Sözleşme & Sipariş", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E" }, "sp-f1"),
          shape("sp-6", "flow_start_end", 990, 140, 135, 74, "Satış Kapandı", { backgroundColor: "#0B7A3E", textColor: "#FFFFFF", borderColor: "#0B7A3E" }, "sp-f1"),
        ],
        connections: [
          conn("sp-c1", "sp-1", "sp-2", { lineType: "straight" }),
          conn("sp-c2", "sp-2", "sp-3", { lineType: "straight" }),
          conn("sp-c3", "sp-3", "sp-4", { lineType: "straight" }),
          conn("sp-c4", "sp-4", "sp-5", { lineType: "straight", label: "Evet" }),
          conn("sp-c5", "sp-5", "sp-6", { lineType: "straight" }),
        ],
      }
    ),

    // 21. Pazarlama stratejisi
    mk(
      "tpl-marketing-strategy",
      "Pazarlama Stratejisi",
      "Hedef persona, kanal karması, içerik takvimi ve kampanya bütçe tablosu.",
      "sales",
      "Megaphone",
      "#1267E6",
      ["pazarlama", "kampanya", "icerik"],
      {
        layers: [layer("layer-main", "Pazarlama Stratejisi", 0)],
        frames: [
          frame("ms-1", "Kanal & Mesaj Stratejisi", 40, 40, 460, 340, { orderIndex: 0 }),
          frame("ms-2", "Kampanya Bütçe & KPI", 530, 40, 460, 340, { orderIndex: 1, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
        ],
        objects: [
          sticky("ms-s1", 65, 110, "Dijital Kanallar", "LinkedIn B2B, Arama Reklamları, Video vaka çalışmaları.", "#EEF5FF", "#BBD7FD", { frameId: "ms-1", width: 195 }),
          sticky("ms-s2", 280, 110, "İçerik Odağı", "ROI hesaplama rehberleri ve sektörel canlı demolar.", "#F3EEFF", "#D4C2FC", { frameId: "ms-1", width: 195 }),
          tableObj("ms-t1", 555, 105, 410, 210, "Kanal Bütçe Dağılımı", [
            ["Kanal", "Aylık Bütçe", "Hedef Lead"],
            ["LinkedIn Ads", "45.000 ₺", "60"],
            ["Google Search", "35.000 ₺", "85"],
            ["İçerik & Webinar", "20.000 ₺", "45"],
          ], "ms-2"),
        ],
        connections: [],
      }
    ),

    // 22. Proje zaman çizelgesi
    mk(
      "tpl-project-timeline",
      "Proje Zaman Çizelgesi",
      "Aşama bazlı kilometre taşları, başlangıç-bitiş tarihleri ve bağımlılık okları.",
      "planning",
      "GanttChart",
      "#1267E6",
      ["zaman-cizelgesi", "kilometre-tasi", "proje"],
      {
        layers: [layer("layer-main", "Zaman Çizelgesi", 0)],
        frames: [frame("pt-f1", "Proje Zaman Çizelgesi (Hafta 1–8)", 40, 40, 980, 390, { orderIndex: 0 })],
        objects: [
          shape("pt-1", "rounded_rectangle", 80, 110, 230, 56, "H1–H2: Analiz & Tasarım", { backgroundColor: "#EEF5FF" }, "pt-f1"),
          shape("pt-2", "rounded_rectangle", 300, 190, 320, 56, "H3–H5: Çekirdek Uygulama", { backgroundColor: "#FFF4DC", borderColor: "#F5C97B" }, "pt-f1"),
          shape("pt-3", "rounded_rectangle", 610, 270, 210, 56, "H6–H7: Test & UAT", { backgroundColor: "#F3EEFF", borderColor: "#D4C2FC" }, "pt-f1"),
          shape("pt-4", "flow_start_end", 815, 345, 175, 56, "H8: Canlıya Geçiş", { backgroundColor: "#E7F6EC", borderColor: "#0B7A3E", textColor: "#0B532B" }, "pt-f1"),
        ],
        connections: [
          conn("pt-c1", "pt-1", "pt-2", { lineType: "elbow" }),
          conn("pt-c2", "pt-2", "pt-3", { lineType: "elbow" }),
          conn("pt-c3", "pt-3", "pt-4", { lineType: "elbow" }),
        ],
      }
    ),

    // 23. Risk analizi
    mk(
      "tpl-risk-analysis",
      "Risk Analizi",
      "Olasılık × Etki risk matrisi ve azaltma (mitigation) aksiyon tablosu.",
      "risk",
      "ShieldAlert",
      "#C42B31",
      ["risk", "matris", "denetim"],
      {
        layers: [layer("layer-main", "Risk Matrisi", 0)],
        frames: [
          frame("ra-1", "Kritik Riskler", 40, 40, 440, 340, { orderIndex: 0, headerBg: "#FDECEC", borderColor: "#F4B4B7" }),
          frame("ra-2", "Önlem & Aksiyon Matrisi", 510, 40, 480, 340, { orderIndex: 1, headerBg: "#E7F6EC", borderColor: "#A7DFBA" }),
        ],
        objects: [
          sticky("ra-s1", 65, 110, "Tedarik Gecikmesi (Yüksek)", "Kritik hammadde sevkiyatında gümrük kaynaklı 5+ gün gecikme riski.", "#FDECEC", "#F4B4B7", { frameId: "ra-1", width: 390, height: 105 }),
          sticky("ra-s2", 65, 235, "Kapsam Kayması (Orta)", "Müşteri ek taleplerinin teslim takvimini etkileme riski.", "#FFF4DC", "#F5C97B", { frameId: "ra-1", width: 390, height: 105 }),
          tableObj("ra-t1", 535, 105, 430, 210, "Risk Azaltma Planı", [
            ["Risk", "Olasılık", "Etki", "Önlem"],
            ["Tedarik", "Orta", "Yüksek", "Alternatif tedarikçi + emniyet stoğu"],
            ["Kapsam", "Yüksek", "Orta", "Yazılı değişiklik onay süreci"],
          ], "ra-2"),
        ],
        connections: [conn("ra-cn1", "ra-s1", "ra-t1", { lineType: "curved", color: "#C42B31" })],
      }
    ),

    // 24. Kaynak planlama
    mk(
      "tpl-resource-planning",
      "Kaynak Planlama",
      "Ekip kapasitesi, saat/bütçe tahsisi ve iş yükü dengeleme tablosu.",
      "planning",
      "UsersRound",
      "#07254A",
      ["kaynak", "kapasite", "ekip"],
      {
        layers: [layer("layer-main", "Kaynak Planlama", 0)],
        frames: [
          frame("rp-1", "Ekip Kapasite & Tahsis Tablosu", 40, 40, 620, 360, { orderIndex: 0 }),
          frame("rp-2", "Kapasite Uyarıları & Aksiyonlar", 690, 40, 330, 360, { orderIndex: 1, headerBg: "#FFF4DC", borderColor: "#F5C97B" }),
        ],
        objects: [
          tableObj("rp-t1", 65, 105, 570, 240, "Departman Kapasite Dağılımı", [
            ["Birim", "Mevcut Kapasite", "Atanan Yük", "Doluluk", "Durum"],
            ["Kreatif & Tasarım", "160 sa/hafta", "144 sa", "%90", "Dikkat"],
            ["Yazılım & Ar-Ge", "200 sa/hafta", "156 sa", "%78", "Normal"],
            ["Operasyon & Lojistik", "180 sa/hafta", "130 sa", "%72", "Normal"],
          ], "rp-1"),
          checklistObj("rp-c1", 715, 110, "Dengeleme Adımları", [
            { text: "Kreatif ekipteki acil olmayan görevleri sonraki haftaya kaydır", done: false },
            { text: "Dış kaynak / freelancer yedek havuzunu güncelle", done: false },
          ], "rp-2"),
        ],
        connections: [],
      }
    ),
  ]
}

/**
 * Veritabanından okunan bir şablon blueprint'ini yeni benzersiz ID'lerle ve (opsiyonel)
 * koordinat kaydırmasıyla gerçek düzenlenebilir pano nesnelerine dönüştürür.
 */
export function instantiateTemplateBlueprint(params: {
  boardId: string
  blueprint: BoardTemplateBlueprint
  userId: string
  offsetX?: number
  offsetY?: number
  existingLayerId?: string
  existingMaxZ?: number
  existingMaxFrameOrder?: number
}): {
  layers: BoardLayer[]
  frames: BoardFrame[]
  objects: BoardObject[]
  connections: BoardConnection[]
} {
  const now = new Date().toISOString()
  const dx = params.offsetX ?? 0
  const dy = params.offsetY ?? 0
  const zOffset = params.existingMaxZ ?? 0
  const frameOrderOffset = params.existingMaxFrameOrder ?? 0
  const uid = () => `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

  const layerIdMap = new Map<string, string>()
  const frameIdMap = new Map<string, string>()
  const objIdMap = new Map<string, string>()

  const layers: BoardLayer[] = []
  if (!params.existingLayerId) {
    const bpLayers =
      params.blueprint.layers && params.blueprint.layers.length > 0
        ? params.blueprint.layers
        : [layer("layer-main", "Ana Katman", 0)]
    for (const l of bpLayers) {
      const newId = uid()
      layerIdMap.set(l.id, newId)
      layers.push({
        ...l,
        id: newId,
        boardId: params.boardId,
        createdById: params.userId,
        createdAt: now,
        updatedAt: now,
      })
    }
  } else {
    for (const l of params.blueprint.layers || []) {
      layerIdMap.set(l.id, params.existingLayerId)
    }
  }

  const fallbackLayerId = params.existingLayerId ?? layers[0]?.id ?? uid()

  const frames: BoardFrame[] = (params.blueprint.frames || []).map((f, idx) => {
    const newId = uid()
    frameIdMap.set(f.id, newId)
    return {
      ...f,
      id: newId,
      boardId: params.boardId,
      x: f.x + dx,
      y: f.y + dy,
      zIndex: (f.zIndex ?? 0) + zOffset,
      orderIndex: (f.orderIndex ?? idx) + frameOrderOffset,
      layerId: layerIdMap.get(f.layerId) ?? fallbackLayerId,
      version: 1,
      createdById: params.userId,
      createdAt: now,
      updatedAt: now,
    }
  })

  // First pass: map object IDs so parentNodeId & connections resolve cleanly
  for (const o of params.blueprint.objects || []) {
    objIdMap.set(o.id, uid())
  }

  const objects: BoardObject[] = (params.blueprint.objects || []).map((o) => {
    const newId = objIdMap.get(o.id) ?? uid()
    const clonedContent = JSON.parse(JSON.stringify(o.content || {}))
    if (Array.isArray(clonedContent.checklistItems)) {
      clonedContent.checklistItems = clonedContent.checklistItems.map((it: any, idx: number) => ({
        ...it,
        id: `${newId}-chk-${idx + 1}`,
      }))
    }
    return {
      ...o,
      id: newId,
      boardId: params.boardId,
      x: o.x + dx,
      y: o.y + dy,
      zIndex: (o.zIndex ?? 10) + zOffset,
      layerId: layerIdMap.get(o.layerId) ?? fallbackLayerId,
      frameId: o.frameId ? (frameIdMap.get(o.frameId) ?? null) : null,
      parentNodeId: o.parentNodeId ? (objIdMap.get(o.parentNodeId) ?? null) : null,
      style: { ...(o.style || DEFAULT_SHAPE_STYLE) },
      content: clonedContent,
      tagIds: [...(o.tagIds || [])],
      version: 1,
      createdById: params.userId,
      updatedById: params.userId,
      createdAt: now,
      updatedAt: now,
    }
  })

  const connections: BoardConnection[] = (params.blueprint.connections || [])
    .map((c) => {
      const src = objIdMap.get(c.sourceObjectId)
      const tgt = objIdMap.get(c.targetObjectId)
      if (!src || !tgt) return null
      return {
        ...c,
        id: uid(),
        boardId: params.boardId,
        sourceObjectId: src,
        targetObjectId: tgt,
        version: 1,
        createdById: params.userId,
        createdAt: now,
        updatedAt: now,
      }
    })
    .filter((c): c is BoardConnection => c !== null)

  return { layers, frames, objects, connections }
}
