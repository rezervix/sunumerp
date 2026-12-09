"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth/context"
import { toast } from "sonner"
import { RecordEventsPanel } from "@/components/calendar/RecordEventsPanel"
import {
  Calculator,
  Layers,
  Sparkles,
  Settings,
  History,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  BookmarkPlus,
  AlertTriangle,
  ShieldAlert,
  TrendingUp,
  Sliders,
  ArrowLeftRight,
  Package,
  Scale,
  CheckCircle2,
  RefreshCw,
  GitBranch,
  BarChart3,
  Smartphone,
  Copy,
  GripVertical,
  WifiOff,
  Printer,
} from "lucide-react"
import {
  calculateBreakEven,
  COST_LAYER_LABELS,
  runCalculationEngine,
  simulateWhatIf,
  solveForTargetProfit,
  solvePriceForTargetMargin,
  type CalcLineInput,
  type CostComponentInput,
  type CostLayerType,
  type EngineCalculationInput,
  type PricingModelType,
} from "@/lib/calculator/engine"
import {
  cacheOfflineCatalog,
  isCatalogCacheStale,
  readOfflineCatalogCache,
  upsertOfflineQuoteDraft,
} from "@/lib/calculator/offline/calcOfflineSync"
import { AnimatedNumber } from "@/components/ui/motion-primitives"
import { FormulaEditorBox } from "./components/FormulaEditorBox"
import { TemplatesAndQuestionnaireTab } from "./components/TemplatesAndQuestionnaireTab"
import { RulesAndVariablesTab } from "./components/RulesAndVariablesTab"
import { SettingsTab } from "./components/SettingsTab"
import { HistoryAndLegacyTab } from "./components/HistoryAndLegacyTab"
import { QuoteLifecycleTab } from "./components/QuoteLifecycleTab"
import { ReportsAndApprovalsTab } from "./components/ReportsAndApprovalsTab"
import { QuickMobileAndOfflinePanel } from "./components/QuickMobileAndOfflinePanel"
import { formatMoney, type CalcBootstrapData } from "./components/types"

type WorkspaceTab =
  | "calculator"
  | "lifecycle"
  | "templates"
  | "rules_formulas"
  | "reports"
  | "quick_offline"
  | "settings"
  | "history"

const MODEL_SELECTOR_LIST: Array<{ key: PricingModelType; short: string; desc: string }> = [
  { key: "fixed", short: "Sabit Birim", desc: "Miktar × birim fiyat" },
  { key: "tiered", short: "Adet / Kademeli", desc: "Tüm miktar veya dilimli" },
  { key: "time_based", short: "Zaman Bazlı", desc: "Saat/gün/adam-gün + mesai" },
  { key: "dimension_based", short: "Alan / Hacim / Kg", desc: "Ölçü + dönüşüm + fire" },
  { key: "bundle", short: "Paket / Bundle", desc: "Sabit/indirimli + dağıtım" },
  { key: "subscription", short: "Abonelik", desc: "MRR / ARR / LTV" },
  { key: "cost_plus", short: "Maliyet + Katsayı", desc: "Güncel stok/BOM × katsayı" },
  { key: "mixed", short: "Karma Çoklu", desc: "Farklı modeller birlikte" },
]

function makeDefaultLine(
  model: PricingModelType,
  defaultTaxRate: number,
  bootstrap: CalcBootstrapData | null
): CalcLineInput {
  const effectiveModel: Exclude<PricingModelType, "mixed"> =
    model === "mixed" ? "fixed" : model

  if (effectiveModel === "tiered") {
    const firstGroup = bootstrap?.tiers[0]?.tierGroupCode
    const groupTiers = firstGroup
      ? (bootstrap?.tiers || []).filter((t) => t.tierGroupCode === firstGroup)
      : []
    return {
      id: `ln-${Date.now()}`,
      name: "Kademeli Ürün Kalemi",
      pricingModel: "tiered",
      quantity: 25,
      unitCode: "ADET",
      unitPrice: groupTiers[0]?.unitPrice ?? 200,
      unitCost: 90,
      taxRatePercent: defaultTaxRate,
      tierMode: "volume",
      tiers:
        groupTiers.length > 0
          ? groupTiers.map((t) => ({
              id: t.id,
              name: t.name ?? undefined,
              minQty: t.minQty,
              maxQty: t.maxQty ?? null,
              unitPrice: t.unitPrice ?? null,
              discountPercent: t.discountPercent ?? null,
            }))
          : [
              { name: "1–9 Adet", minQty: 1, maxQty: 9, unitPrice: 200 },
              { name: "10–49 Adet", minQty: 10, maxQty: 49, unitPrice: 170 },
              { name: "50+ Adet", minQty: 50, maxQty: null, unitPrice: 145 },
            ],
      isSelected: true,
    }
  }

  if (effectiveModel === "time_based") {
    const rc = bootstrap?.rateCards[0]
    return {
      id: `ln-${Date.now()}`,
      name: rc ? `${rc.name} (${rc.roleTitle})` : "Proje Danışmanlığı",
      pricingModel: "time_based",
      rateCardId: rc?.id ?? null,
      quantity: 10,
      duration: 10,
      teamSize: 1,
      overtimeHours: 0,
      weekendHours: 0,
      unitCode: rc?.billingUnit === "hour" ? "SAAT" : "GÜN",
      unitPrice: rc?.standardRate ?? 6500,
      unitCost: rc?.costRate ?? 3200,
      taxRatePercent: defaultTaxRate,
      rateCard: rc
        ? {
            id: rc.id,
            code: rc.code,
            name: rc.name,
            billingUnit: rc.billingUnit,
            standardRate: rc.standardRate,
            overtimeRate: rc.overtimeRate ?? null,
            weekendRate: rc.weekendRate ?? null,
            overtimeMultiplier: rc.overtimeMultiplier,
            weekendMultiplier: rc.weekendMultiplier,
            minDuration: rc.minDuration,
            overageThresholdDays: rc.overageThresholdDays ?? null,
            overageExtraPercent: rc.overageExtraPercent,
            costRate: rc.costRate,
            currency: rc.currency,
          }
        : {
            billingUnit: "day",
            standardRate: 6500,
            overtimeMultiplier: 1.5,
            weekendMultiplier: 2,
            minDuration: 1,
            overageThresholdDays: 10,
            overageExtraPercent: 15,
            costRate: 3200,
          },
      isSelected: true,
    }
  }

  if (effectiveModel === "dimension_based") {
    return {
      id: `ln-${Date.now()}`,
      name: "Metraj / Alan Bazlı Kalem",
      pricingModel: "dimension_based",
      quantity: 1,
      unitCode: "M2",
      unitPrice: 850,
      unitCost: 480,
      taxRatePercent: defaultTaxRate,
      dimension: {
        mode: "area",
        width: 4,
        length: 6,
        height: 0,
        inputUnitCode: "M2",
        targetUnitCode: "M2",
        wasteFactorPercent: 8,
        minQuantity: 5,
      },
      isSelected: true,
    }
  }

  if (effectiveModel === "bundle") {
    const b = bootstrap?.bundles[0]
    return {
      id: `ln-${Date.now()}`,
      name: b?.name || "Hazır Çözüm Paketi",
      pricingModel: "bundle",
      bundleId: b?.id ?? null,
      quantity: 1,
      unitCode: "PAKET",
      unitPrice: 0,
      unitCost: 0,
      taxRatePercent: defaultTaxRate,
      bundle: b
        ? {
            id: b.id,
            name: b.name,
            pricingMode: b.pricingMode,
            fixedPrice: b.fixedPrice ?? null,
            discountPercent: b.discountPercent,
            discountAmount: b.discountAmount,
            distributionMethod: b.distributionMethod,
            items: b.items.map((it) => ({
              id: it.id,
              productId: it.productId,
              inventoryItemId: it.inventoryItemId,
              name: it.name,
              quantity: it.quantity,
              unitCode: it.unitCode,
              unitPrice: it.unitPrice,
              unitCost: it.unitCost,
              isOptional: it.isOptional,
              isSelected: it.defaultSelected !== false,
            })),
          }
        : {
            pricingMode: "discount_percent",
            discountPercent: 12,
            distributionMethod: "proportional_price",
            items: [
              { name: "Ana Kalem", quantity: 1, unitPrice: 12000, unitCost: 6500, isOptional: false, isSelected: true },
              { name: "Kurulum & Eğitim", quantity: 1, unitPrice: 4500, unitCost: 1800, isOptional: true, isSelected: true },
            ],
          },
      isSelected: true,
    }
  }

  if (effectiveModel === "subscription") {
    const sp = bootstrap?.subscriptionPlans[0]
    return {
      id: `ln-${Date.now()}`,
      name: sp?.name || "Profesyonel Abonelik Planı",
      pricingModel: "subscription",
      subscriptionPlanId: sp?.id ?? null,
      quantity: 1,
      unitCode: "ABONELİK",
      unitPrice: sp?.recurringPrice ?? 4500,
      unitCost: sp?.recurringCost ?? 900,
      taxRatePercent: defaultTaxRate,
      subscription: sp
        ? {
            id: sp.id,
            name: sp.name,
            tier: sp.tier,
            billingPeriod: sp.billingPeriod,
            customPeriodMonths: sp.customPeriodMonths ?? null,
            recurringPrice: sp.recurringPrice,
            recurringCost: sp.recurringCost,
            setupFee: sp.setupFee,
            setupCost: sp.setupCost,
            trialDays: sp.trialDays,
            firstPeriodDiscountPct: sp.firstPeriodDiscountPct,
            includedSeats: sp.includedSeats,
            seatCount: sp.includedSeats,
            extraSeatPrice: sp.extraSeatPrice,
            extraSeatCost: sp.extraSeatCost,
            assumedMonthlyChurnPct: sp.assumedMonthlyChurnPct,
            assumedLifetimeMonths: sp.assumedLifetimeMonths,
          }
        : {
            tier: "professional",
            billingPeriod: "monthly",
            recurringPrice: 4500,
            recurringCost: 900,
            setupFee: 3000,
            setupCost: 800,
            trialDays: 14,
            firstPeriodDiscountPct: 10,
            includedSeats: 5,
            seatCount: 5,
            extraSeatPrice: 400,
            extraSeatCost: 80,
            assumedMonthlyChurnPct: 3.5,
            assumedLifetimeMonths: 24,
          },
      isSelected: true,
    }
  }

  if (effectiveModel === "cost_plus") {
    const bom = bootstrap?.catalog.boms[0]
    const inv = bootstrap?.catalog.inventoryItems[0]
    return {
      id: `ln-${Date.now()}`,
      name: bom ? `${bom.name} (BOM)` : inv ? inv.name : "Maliyet + Katsayı Kalemi",
      pricingModel: "cost_plus",
      bomId: bom?.id ?? null,
      inventoryItemId: !bom && inv ? inv.id : null,
      quantity: 10,
      unitCode: bom?.outputUnit || inv?.unit || "ADET",
      unitPrice: 0,
      unitCost: bom?.unitCost || inv?.unitCost || 500,
      costCurrency: bom?.currency || inv?.currency || "TRY",
      costMultiplier: 1.45,
      taxRatePercent: defaultTaxRate,
      isSelected: true,
    }
  }

  const firstProd = bootstrap?.catalog.products[0]
  return {
    id: `ln-${Date.now()}`,
    name: firstProd?.name || "Serbest Ürün / Hizmet Kalemi",
    pricingModel: "fixed",
    productId: firstProd?.id ?? null,
    quantity: 5,
    unitCode: firstProd?.unit || "ADET",
    unitPrice: firstProd?.salesPrice || 1850,
    unitCost: firstProd?.unitCost || 950,
    taxRatePercent: defaultTaxRate,
    isSelected: true,
  }
}

export default function HesaplamaAraciPage() {
  const { hasPermission, isSuperAdmin, loading: authLoading, session } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && !hasPermission("hesaplama", "read") && !isSuperAdmin) {
      router.replace("/dashboard")
    }
  }, [authLoading, hasPermission, isSuperAdmin, router])

  // ── Bootstrap & Sekme
  const [bootstrap, setBootstrap] = useState<CalcBootstrapData | null>(null)
  const [loadingBootstrap, setLoadingBootstrap] = useState(true)
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("calculator")
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)

  // ── Aktif Hesaplama Durumu
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingCode, setEditingCode] = useState<string | null>(null)
  const [editingVersionNo, setEditingVersionNo] = useState<number>(1)
  const [revisionReason, setRevisionReason] = useState("")
  const [validUntil, setValidUntil] = useState(() => {
    const d = new Date(Date.now() + 15 * 86400000)
    return d.toISOString().slice(0, 10)
  })
  const [title, setTitle] = useState("Yeni Fiyat ve Teklif Hesaplaması")
  const [pricingModel, setPricingModel] = useState<PricingModelType>("fixed")
  const [currency, setCurrency] = useState("TRY")
  const [costCurrency, setCostCurrency] = useState("TRY")
  const [taxIncluded, setTaxIncluded] = useState(false)
  const [customerId, setCustomerId] = useState("")
  const [leadId, setLeadId] = useState("")
  const [templateId, setTemplateId] = useState<string | null>(null)
  const [status, setStatus] = useState<string>("draft")
  const [campaignCode, setCampaignCode] = useState("")
  const [isFirstOrder, setIsFirstOrder] = useState(false)
  const [globalDiscountPercent, setGlobalDiscountPercent] = useState("0")
  const [globalDiscountAmount, setGlobalDiscountAmount] = useState("0")
  const [shippingAmount, setShippingAmount] = useState("0")
  const [notes, setNotes] = useState("")
  const [lines, setLines] = useState<CalcLineInput[]>([])
  const [costComponents, setCostComponents] = useState<CostComponentInput[]>([])
  const [customVariables, setCustomVariables] = useState<Record<string, number>>({})
  const [questionnaireAnswers, setQuestionnaireAnswers] = useState<Record<string, unknown> | undefined>(undefined)
  const [openFormulaLineIdx, setOpenFormulaLineIdx] = useState<number | null>(null)

  // ── Masaüstü Kalem Tablosu Kolaylıkları (Filtre, Sütun Gizleme, Çoklu Seçim, Sürükle-Bırak)
  const [lineFilter, setLineFilter] = useState("")
  const [selectedLineIndices, setSelectedLineIndices] = useState<number[]>([])
  const [dragLineIdx, setDragLineIdx] = useState<number | null>(null)
  const [showColDiscount, setShowColDiscount] = useState(true)
  const [showColWithholding, setShowColWithholding] = useState(true)
  const [showColCost, setShowColCost] = useState(true)
  const [bulkDiscountVal, setBulkDiscountVal] = useState("5")

  // ── Çevrimdışı Durum & Önbellek
  const [isOnline, setIsOnline] = useState(true)
  const [catalogCachedAt, setCatalogCachedAt] = useState<string | null>(null)

  // ── Ne-Olurdu (What-If) ve Ters Hesap Durumları
  const [whatIfDiscountPct, setWhatIfDiscountPct] = useState(0)
  const [whatIfCostDeltaPct, setWhatIfCostDeltaPct] = useState(0)
  const [whatIfTargetPrice, setWhatIfTargetPrice] = useState<string>("")
  const [reverseTargetMargin, setReverseTargetMargin] = useState("25")
  const [reverseTargetProfit, setReverseTargetProfit] = useState("25000")

  // ── Kayıt / Şablon Kaydetme Durumları
  const [saving, setSaving] = useState(false)
  const [savingTemplate, setSavingTemplate] = useState(false)

  const defaultTaxRate = useMemo(() => {
    const def = bootstrap?.taxRates.find((t) => t.isDefault && t.isActive) || bootstrap?.taxRates[0]
    return def ? def.rate : 0
  }, [bootstrap])

  const loadBootstrap = useCallback(async (isInitial = false) => {
    setLoadingBootstrap(true)
    try {
      const res = await fetch("/api/calculator/v2/bootstrap", { cache: "no-store" })
      if (!res.ok) throw new Error("Bootstrap yüklenemedi")
      const json: CalcBootstrapData = await res.json()
      setBootstrap(json)
      cacheOfflineCatalog(json)
      setCatalogCachedAt(new Date().toISOString())
      if (isInitial) {
        setCurrency(json.settings.defaultCurrency || "TRY")
        setCostCurrency(json.settings.defaultCurrency || "TRY")
        setTaxIncluded(Boolean(json.settings.defaultTaxIncluded))
        const taxDef = json.taxRates.find((t) => t.isDefault && t.isActive) || json.taxRates[0]
        setLines([makeDefaultLine("fixed", taxDef ? taxDef.rate : 0, json)])
        setCostComponents(
          (json.costComponents || [])
            .filter((c) => c.isDefault)
            .map((c) => ({
              code: c.code,
              name: c.name,
              layer: c.layer,
              subCategory: c.subCategory,
              valueType: c.valueType,
              value: c.value,
              formula: c.formula,
              percentBase: c.percentBase,
              currency: c.currency,
            }))
        )
        // CRM / Bildirim URL parametrelerini otomatik uygula (?customerId, ?leadId, ?calcId)
        if (typeof window !== "undefined") {
          const sp = new URLSearchParams(window.location.search)
          const qCust = sp.get("customerId")
          const qLead = sp.get("leadId")
          const qCalc = sp.get("calcId")
          if (qCust) {
            setCustomerId(qCust)
            const cObj = json.catalog.customers.find((c) => c.id === qCust)
            if (cObj) setTitle(`${cObj.company || cObj.name} — Teklif Hesabı`)
          }
          if (qLead) {
            setLeadId(qLead)
            const lObj = json.catalog.leads.find((l) => l.id === qLead)
            if (lObj) setTitle(`${lObj.company || lObj.name} (Fırsat) — Teklif Hesabı`)
          }
          if (qCalc) {
            setTimeout(() => {
              handleOpenSavedV2(qCalc)
            }, 0)
          }
        }
      }
    } catch {
      const cached = readOfflineCatalogCache<CalcBootstrapData>()
      if (cached?.data) {
        setBootstrap(cached.data)
        setCatalogCachedAt(cached.cachedAt)
        toast.info("Çevrimdışı önbellek kataloğu yüklendi.")
      } else {
        toast.error("Hesaplama motoru verileri yüklenemedi.")
      }
    } finally {
      setLoadingBootstrap(false)
    }
  }, [])

  // Çevrimiçi/çevrimdışı dinleyici + periyodik önbellek yenileme
  useEffect(() => {
    if (typeof window === "undefined") return
    setIsOnline(navigator.onLine)
    const onUp = () => {
      setIsOnline(true)
      const cached = readOfflineCatalogCache<CalcBootstrapData>()
      if (isCatalogCacheStale(cached?.cachedAt, 30)) {
        loadBootstrap(false)
      }
    }
    const onDown = () => setIsOnline(false)
    window.addEventListener("online", onUp)
    window.addEventListener("offline", onDown)
    return () => {
      window.removeEventListener("online", onUp)
      window.removeEventListener("offline", onDown)
    }
  }, [loadBootstrap])

  useEffect(() => {
    if (session) {
      loadBootstrap(true)
    }
  }, [session, loadBootstrap])

  const selectedCustomer = useMemo(
    () => bootstrap?.catalog.customers.find((c) => c.id === customerId) || null,
    [bootstrap, customerId]
  )

  const canViewCost = Boolean(bootstrap?.capabilities.canViewCostAndMargin)

  // ── Canlı Motor Girdisi ve Hesabı (Sunucuyla birebir aynı saf fonksiyon)
  const engineInput: EngineCalculationInput = useMemo(() => {
    const varsList = [
      ...(bootstrap?.variables || []).map((v) => ({
        id: v.id,
        scope: v.scope,
        scopeId: v.scopeId,
        key: v.key,
        label: v.label,
        valueType: v.valueType,
        numericValue: v.numericValue,
        formulaExpression: v.formulaExpression,
        unit: v.unit,
        effectiveFrom: v.effectiveFrom,
        effectiveTo: v.effectiveTo,
      })),
      ...Object.entries(customVariables).map(([key, numericValue]) => ({
        scope: "calculation" as const,
        key,
        label: key,
        valueType: "number" as const,
        numericValue,
      })),
    ]

    return {
      pricingModel,
      currency,
      costCurrency,
      calculationDate: new Date().toISOString(),
      taxIncluded,
      globalDiscountPercent: parseFloat(globalDiscountPercent) || 0,
      globalDiscountAmount: parseFloat(globalDiscountAmount) || 0,
      shippingAmount: parseFloat(shippingAmount) || 0,
      customerSegment: selectedCustomer?.segment ?? null,
      campaignCode: campaignCode.trim() || null,
      isFirstOrder,
      lines,
      costComponents: canViewCost ? costComponents : [],
      variables: varsList,
      rules: bootstrap?.rules || [],
      exchangeRates: bootstrap?.exchangeRates || [],
      unitConversions: bootstrap?.unitConversions || [],
      roundingConfig: bootstrap?.settings.roundingConfig,
    }
  }, [
    bootstrap,
    pricingModel,
    currency,
    costCurrency,
    taxIncluded,
    globalDiscountPercent,
    globalDiscountAmount,
    shippingAmount,
    selectedCustomer,
    campaignCode,
    isFirstOrder,
    lines,
    costComponents,
    canViewCost,
    customVariables,
  ])

  const liveResult = useMemo(() => {
    if (lines.length === 0) return null
    return runCalculationEngine(engineInput)
  }, [engineInput, lines.length])

  const whatIfResult = useMemo(() => {
    if (!liveResult) return null
    const hasOverride =
      whatIfDiscountPct !== 0 || whatIfCostDeltaPct !== 0 || whatIfTargetPrice.trim() !== ""
    if (!hasOverride) return null
    return simulateWhatIf(engineInput, {
      extraDiscountPercent: whatIfDiscountPct,
      costDeltaPercent: whatIfCostDeltaPct,
      targetNetPrice: whatIfTargetPrice.trim() ? Number(whatIfTargetPrice) : null,
    })
  }, [engineInput, liveResult, whatIfDiscountPct, whatIfCostDeltaPct, whatIfTargetPrice])

  const reverseAnalysis = useMemo(() => {
    if (!liveResult || !canViewCost) return null
    const avgTaxRate =
      liveResult.netRevenue > 0 ? (liveResult.taxTotal / liveResult.netRevenue) * 100 : defaultTaxRate
    const salesPctRate = costComponents
      .filter((c) => c.valueType === "percent" && c.percentBase === "sales_net")
      .reduce((s, c) => s + c.value, 0)
    const fixedCostForMargin = Math.max(
      0,
      liveResult.totalCost - (liveResult.netRevenue * salesPctRate) / 100
    )

    const targetMarginSolve = solvePriceForTargetMargin({
      fixedCostTotal: fixedCostForMargin,
      targetMarginPercent: parseFloat(reverseTargetMargin) || 25,
      salesPercentCostRate: salesPctRate,
      taxRatePercent: avgTaxRate,
      roundingMode: bootstrap?.settings.roundingConfig.roundingMode,
    })

    const totalQty = Math.max(
      1,
      liveResult.lines.reduce((s, l) => s + (l.isSelected ? l.effectiveQuantity : 0), 0)
    )
    const avgUnitPrice = liveResult.netRevenue / totalQty
    const avgUnitVarCost = liveResult.directCostTotal / totalQty

    const breakEven = calculateBreakEven({
      fixedCosts: Math.max(0, liveResult.additionalCostTotal),
      unitPrice: avgUnitPrice,
      unitVariableCost: avgUnitVarCost,
      roundingMode: bootstrap?.settings.roundingConfig.roundingMode,
    })

    const targetProfitSolve = solveForTargetProfit({
      targetProfit: parseFloat(reverseTargetProfit) || 0,
      fixedCosts: Math.max(0, liveResult.additionalCostTotal),
      unitVariableCost: avgUnitVarCost,
      currentUnitPrice: avgUnitPrice,
      currentQuantity: totalQty,
      roundingMode: bootstrap?.settings.roundingConfig.roundingMode,
    })

    return { targetMarginSolve, breakEven, targetProfitSolve }
  }, [liveResult, canViewCost, costComponents, defaultTaxRate, reverseTargetMargin, reverseTargetProfit, bootstrap])

  // ── Satır Yardımcıları
  const handleModelSwitch = (nextModel: PricingModelType) => {
    setPricingModel(nextModel)
    if (nextModel !== "mixed") {
      setLines([makeDefaultLine(nextModel, defaultTaxRate, bootstrap)])
    }
  }

  const updateLine = (idx: number, patch: Partial<CalcLineInput>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)))
  }

  const addLineFromCatalog = (source: "product" | "inventory" | "bom" | "free", id?: string) => {
    if (source === "free") {
      setLines((prev) => [...prev, makeDefaultLine(pricingModel, defaultTaxRate, bootstrap)])
      return
    }
    if (source === "product" && id) {
      const p = bootstrap?.catalog.products.find((x) => x.id === id)
      if (!p) return
      setLines((prev) => [
        ...prev,
        {
          id: `ln-${Date.now()}`,
          name: p.name,
          productId: p.id,
          inventoryItemId: p.inventoryItemId ?? null,
          pricingModel: pricingModel === "mixed" ? "fixed" : pricingModel,
          quantity: 1,
          unitCode: p.unit || "ADET",
          unitPrice: p.salesPrice,
          unitCost: p.unitCost,
          costCurrency: p.currency || "TRY",
          costMultiplier: 1.4,
          taxRatePercent: defaultTaxRate,
          isSelected: true,
        },
      ])
    } else if (source === "inventory" && id) {
      const inv = bootstrap?.catalog.inventoryItems.find((x) => x.id === id)
      if (!inv) return
      setLines((prev) => [
        ...prev,
        {
          id: `ln-${Date.now()}`,
          name: `${inv.name} (${inv.sku})`,
          inventoryItemId: inv.id,
          productId: inv.productId ?? null,
          pricingModel: pricingModel === "mixed" ? "cost_plus" : pricingModel,
          quantity: 1,
          unitCode: inv.unit || "ADET",
          unitPrice: inv.salesPrice,
          unitCost: inv.unitCost,
          costCurrency: inv.currency || "TRY",
          costMultiplier: 1.45,
          taxRatePercent: defaultTaxRate,
          isSelected: true,
        },
      ])
    } else if (source === "bom" && id) {
      const bom = bootstrap?.catalog.boms.find((x) => x.id === id)
      if (!bom) return
      setLines((prev) => [
        ...prev,
        {
          id: `ln-${Date.now()}`,
          name: `${bom.name} [${bom.code}]`,
          bomId: bom.id,
          pricingModel: "cost_plus",
          quantity: 1,
          unitCode: bom.outputUnit || "ADET",
          unitPrice: 0,
          unitCost: bom.unitCost,
          costCurrency: bom.currency || "TRY",
          costMultiplier: 1.5,
          taxRatePercent: defaultTaxRate,
          isSelected: true,
        },
      ])
      toast.success(`BOM güncel birim maliyeti yüklendi (${bom.code}).`)
    }
  }

  // ── Sunucu Hesaplama ve Değiştirilemez Sürüm Kayıt (v1, v2, v3...)
  const handleSaveCalculation = async (mode: "save" | "update") => {
    if (lines.length === 0) return toast.error("En az bir hesap kalemi ekleyiniz.")

    if (!isOnline && liveResult) {
      upsertOfflineQuoteDraft({
        baseServerCalculationId: editingId,
        baseServerVersionNo: editingId ? editingVersionNo : null,
        title: title.trim() || "Çevrimdışı Teklif Taslağı",
        customerId: customerId || null,
        leadId: leadId || null,
        templateId,
        notes: notes.trim() || null,
        validUntil: validUntil || null,
        input: engineInput,
        localResult: liveResult,
        localGrandTotal: liveResult.roundedGrandTotal,
        localNetRevenue: liveResult.netRevenue,
        currency,
      })
      toast.success("Çevrimdışı taslak yerel kuyruğa kaydedildi; bağlantı gelince eşitlenecek.")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/calculator/v2/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceCalculationId: mode === "update" ? editingId : null,
          revisionReason:
            revisionReason.trim() ||
            (mode === "update" ? "Revizyon güncellemesi" : "İlk teklif sürümü"),
          title: title.trim() || "Fiyat Teklifi",
          status,
          validUntil: validUntil ? new Date(validUntil).toISOString() : null,
          pricingModel,
          currency,
          costCurrency,
          taxIncluded,
          globalDiscountPercent: parseFloat(globalDiscountPercent) || 0,
          globalDiscountAmount: parseFloat(globalDiscountAmount) || 0,
          shippingAmount: parseFloat(shippingAmount) || 0,
          customerId: customerId || null,
          leadId: leadId || null,
          templateId,
          customerSegment: selectedCustomer?.segment ?? null,
          campaignCode: campaignCode.trim() || null,
          isFirstOrder,
          lines,
          costComponents: canViewCost ? costComponents : [],
          notes: notes.trim() || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Kayıt başarısız")
      const calc = json.calculation
      setEditingId(calc.id)
      setEditingCode(calc.quoteNumber || calc.code)
      setEditingVersionNo(Number(calc.versionNo || 1))
      setStatus(calc.status || "draft")
      setRevisionReason("")
      setHistoryRefreshKey((k) => k + 1)
      toast.success(
        json.approvalRequired
          ? `${calc.quoteNumber || calc.code} v${calc.versionNo} kaydedildi (Eşik nedeniyle yönetici onayı bekliyor).`
          : `${calc.quoteNumber || calc.code} v${calc.versionNo} değiştirilemez sürüm olarak kaydedildi.`
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kayıt sırasında hata oluştu")
    } finally {
      setSaving(false)
    }
  }

  const handleSaveOfflineDraft = () => {
    if (!liveResult) return toast.error("Önce en az bir kalem ekleyin.")
    const saved = upsertOfflineQuoteDraft({
      baseServerCalculationId: editingId,
      baseServerVersionNo: editingId ? editingVersionNo : null,
      title: title.trim() || "Çevrimdışı Teklif Taslağı",
      customerId: customerId || null,
      leadId: leadId || null,
      templateId,
      notes: notes.trim() || null,
      validUntil: validUntil || null,
      input: engineInput,
      localResult: liveResult,
      localGrandTotal: liveResult.roundedGrandTotal,
      localNetRevenue: liveResult.netRevenue,
      currency,
    })
    toast.success(`Çevrimdışı taslak kaydedildi (${saved.clientSyncId.slice(0, 12)}).`)
  }

  const handleSaveAsTemplate = async () => {
    const tmplName = prompt("Yeni şablon adını girin:", title || "Özel Hesaplama Şablonu")
    if (!tmplName || !tmplName.trim()) return
    setSavingTemplate(true)
    try {
      const res = await fetch("/api/calculator/v2/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: tmplName.trim(),
          sector: "Özel",
          pricingModel,
          currency,
          categoryId: bootstrap?.templateCategories[0]?.id ?? null,
          isPublic: false,
          defaultLines: lines,
          defaultCostComponents: canViewCost ? costComponents : [],
        }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Şablon kaydedilemedi")
      toast.success("Mevcut hesap şablon kütüphanesine kaydedildi.")
      await loadBootstrap(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Şablon kaydı başarısız")
    } finally {
      setSavingTemplate(false)
    }
  }

  const handleApplyTemplate = (t: CalcBootstrapData["templates"][number]) => {
    setEditingId(null)
    setEditingCode(null)
    setTemplateId(t.id)
    setTitle(`${t.name} — Teklif Hesabı`)
    setPricingModel((t.pricingModel as PricingModelType) || "fixed")
    setCurrency(t.currency || "TRY")
    setLines(
      (t.defaultLines || []).length > 0
        ? t.defaultLines.map((l, idx) => ({
            ...l,
            id: l.id || `tmpl-ln-${idx + 1}`,
            taxRatePercent: l.taxRatePercent ?? defaultTaxRate,
            isSelected: l.isSelected !== false,
          }))
        : [makeDefaultLine((t.pricingModel as PricingModelType) || "fixed", defaultTaxRate, bootstrap)]
    )
    if (canViewCost && (t.defaultCostComponents || []).length > 0) {
      setCostComponents(t.defaultCostComponents)
    }
    setActiveTab("calculator")
    toast.success(`‘${t.name}’ şablonu yüklendi.`)
  }

  const handleOpenSavedV2 = async (calcId: string) => {
    try {
      const res = await fetch(`/api/calculator/v2/calculations/${encodeURIComponent(calcId)}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || "Kayıt yüklenemedi")
      const rec = json.calculation
      const savedInput = rec.calculationInputJson ? JSON.parse(rec.calculationInputJson) : null

      setEditingId(rec.id)
      setEditingCode(rec.quoteNumber || rec.code || null)
      setEditingVersionNo(Number(rec.versionNo || 1))
      if (rec.validUntil) {
        setValidUntil(String(rec.validUntil).slice(0, 10))
      }
      setTitle(rec.title || "Kayıtlı Hesaplama")
      setPricingModel((rec.pricingModel as PricingModelType) || "fixed")
      setCurrency(rec.currency || "TRY")
      setCostCurrency(rec.costCurrency || rec.currency || "TRY")
      setTaxIncluded(Boolean(rec.taxIncluded))
      setCustomerId(rec.customerId || "")
      setLeadId(rec.leadId || "")
      setTemplateId(rec.templateId || null)
      setStatus(rec.status || "calculated")
      setCampaignCode(rec.campaignCode || "")
      setIsFirstOrder(Boolean(rec.isFirstOrder))
      setNotes(rec.notes || "")
      setGlobalDiscountPercent(String(savedInput?.globalDiscountPercent ?? 0))
      setGlobalDiscountAmount(String(savedInput?.globalDiscountAmount ?? 0))
      setShippingAmount(String(savedInput?.shippingAmount ?? 0))

      if (savedInput?.lines && Array.isArray(savedInput.lines) && savedInput.lines.length > 0) {
        setLines(savedInput.lines)
      } else if (Array.isArray(json.lines) && json.lines.length > 0) {
        setLines(
          json.lines.map((l: any) => ({
            id: l.id,
            name: l.name,
            pricingModel: l.pricingModel || "fixed",
            quantity: Number(l.quantity || 1),
            unitCode: l.unitCode || "ADET",
            unitPrice: Number(l.unitPrice || 0),
            unitCost: Number(l.unitCost || 0),
            costCurrency: l.costCurrency || rec.currency || "TRY",
            discountPercent: Number(l.discountPercent || 0),
            discountAmount: Number(l.discountAmount || 0),
            taxRatePercent: Number(l.taxRatePercent || 0),
            withholdingNumerator: l.withholdingNumerator ?? null,
            withholdingDenominator: l.withholdingDenominator ?? null,
            formulaExpression: l.formulaExpression ?? null,
            isSelected: l.isSelected !== false,
          }))
        )
      }
      if (canViewCost && Array.isArray(savedInput?.costComponents)) {
        setCostComponents(savedInput.costComponents)
      }
      setActiveTab("calculator")
      toast.success(`${rec.code || "Kayıt"} hesaplayıcıya yüklendi.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Kayıt açılamadı")
    }
  }

  const handleReset = () => {
    setEditingId(null)
    setEditingCode(null)
    setTemplateId(null)
    setTitle("Yeni Fiyat ve Teklif Hesaplaması")
    setCustomerId("")
    setLeadId("")
    setCampaignCode("")
    setIsFirstOrder(false)
    setGlobalDiscountPercent("0")
    setGlobalDiscountAmount("0")
    setShippingAmount("0")
    setNotes("")
    setWhatIfDiscountPct(0)
    setWhatIfCostDeltaPct(0)
    setWhatIfTargetPrice("")
    setCustomVariables({})
    setQuestionnaireAnswers(undefined)
    setLines([makeDefaultLine(pricingModel, defaultTaxRate, bootstrap)])
  }

  if (!session) return null

  const availableFormulaVars = [
    { key: "miktar", label: "Satır Miktarı", sampleValue: 10 },
    { key: "birim_fiyat", label: "Birim Fiyat", sampleValue: 500 },
    { key: "birim_maliyet", label: "Birim Maliyet", sampleValue: 250 },
    { key: "en", label: "En", sampleValue: 4 },
    { key: "boy", label: "Boy", sampleValue: 6 },
    { key: "yukseklik", label: "Yükseklik", sampleValue: 2 },
    { key: "sure", label: "Süre", sampleValue: 10 },
    { key: "ekip", label: "Ekip Sayısı", sampleValue: 2 },
    ...(bootstrap?.variables || []).map((v) => ({
      key: v.key,
      label: v.label,
      sampleValue: v.numericValue || 1,
    })),
  ]

  const displayedResult = whatIfResult || liveResult

  return (
    <div className="flex flex-col gap-6">
      {/* ── Bölge 1: Sayfa Başlığı & Kutusuz KPI Şeridi ── */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-3 border-b border-[var(--line)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text)]">
            Hesaplama ve Teklif Motoru
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Sektörden bağımsız çoklu fiyat modeli, maliyet katmanları, vergi/kur, kural, formül ve şablon motoru
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isOnline && (
            <span className="px-3 py-1 rounded-full text-xs bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/25 flex items-center gap-1.5">
              <WifiOff className="size-3.5" />
              Çevrimdışı Mod
            </span>
          )}
          {!canViewCost && bootstrap && (
            <span className="px-3 py-1 rounded-full text-xs bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn)]/25 flex items-center gap-1.5">
              <ShieldAlert className="size-3.5" />
              Satış Görünümü (Maliyet/Marj Gizli)
            </span>
          )}
          {editingId && (
            <a
              href={`/dashboard/hesaplama-araci/${editingId}/print`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-2 rounded-full text-xs border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:border-[var(--brand-line)] flex items-center gap-1.5"
            >
              <Printer className="size-3.5" />
              PDF
            </a>
          )}
          <button
            type="button"
            onClick={handleSaveOfflineDraft}
            className="px-3 py-2 rounded-full text-xs border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:border-[var(--brand-line)] cursor-pointer hidden sm:inline-flex items-center gap-1"
            title="Yerel çevrimdışı taslak olarak sakla"
          >
            Çevrimdışı Kaydet
          </button>
          <button
            type="button"
            onClick={() => loadBootstrap(false)}
            className="p-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-[var(--text-muted)] hover:text-[var(--text)] cursor-pointer"
            title="Referans verilerini yenile"
          >
            <RefreshCw className={`size-4 ${loadingBootstrap ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            disabled={saving || !liveResult}
            onClick={() => handleSaveCalculation(editingId ? "update" : "save")}
            className="px-4 py-2 rounded-full text-xs font-semibold bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="size-3.5" />
            {saving
              ? "Kaydediliyor..."
              : editingId
                ? `Yeni Sürüm Kaydet (${editingCode} v${editingVersionNo + 1})`
                : "Teklif Sürümü Kaydet (v1)"}
          </button>
        </div>
      </div>

      {/* Kutusuz KPI Şeridi */}
      {displayedResult && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 py-2 border-b border-[var(--line)]">
          <div>
            <p className="text-xs uppercase tracking-wider font-medium text-[var(--text-muted)]">
              Genel Toplam ({displayedResult.currency})
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-light text-[var(--text)] tabular-nums">
                <AnimatedNumber value={displayedResult.roundedGrandTotal} decimals={2} />
              </span>
              <span className="text-xs font-mono text-[var(--brand)]">{displayedResult.currency}</span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Net: {formatMoney(displayedResult.netRevenue, displayedResult.currency)} • KDV:{" "}
              {formatMoney(displayedResult.taxTotal, displayedResult.currency)}
            </p>
          </div>

          <div>
            <p className="text-xs uppercase tracking-wider font-medium text-[var(--text-muted)]">
              Müşteri Ödenecek Tutar
            </p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl sm:text-3xl font-light text-[var(--brand)] tabular-nums">
                <AnimatedNumber value={displayedResult.payableByCustomerTotal} decimals={2} />
              </span>
              {displayedResult.withholdingBuyerVatTotal > 0 && (
                <span className="px-2 py-0.5 rounded-full text-xs bg-[var(--brand-soft)] text-[var(--brand)]">
                  Tevkifatlı
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Toplam İskonto: {formatMoney(displayedResult.totalDiscount, displayedResult.currency)}
            </p>
          </div>

          {canViewCost ? (
            <>
              <div>
                <p className="text-xs uppercase tracking-wider font-medium text-[var(--text-muted)]">
                  Toplam Maliyet / Net Kâr
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl sm:text-3xl font-light text-[var(--text)] tabular-nums">
                    <AnimatedNumber value={displayedResult.netProfit} decimals={2} />
                  </span>
                  <span className="text-xs font-mono text-[var(--text-muted)]">
                    Maliyet: {formatMoney(displayedResult.totalCost, displayedResult.currency)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Brüt Kâr: {formatMoney(displayedResult.grossProfit, displayedResult.currency)}
                </p>
              </div>

              <div>
                <p className="text-xs uppercase tracking-wider font-medium text-[var(--text-muted)]">
                  Net Marj & Markup
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span
                    className={`text-2xl sm:text-3xl font-light tabular-nums ${
                      displayedResult.marginStatus === "critical"
                        ? "text-[var(--bad)]"
                        : displayedResult.marginStatus === "warning"
                          ? "text-[var(--warn)]"
                          : "text-[var(--ok)]"
                    }`}
                  >
                    %{displayedResult.marginPercent.toFixed(1)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-xs font-mono bg-[var(--muted-bg)] text-[var(--text-2)]">
                    Markup: %{displayedResult.markupPercent.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Eşik: %{displayedResult.marginWarningThreshold} •{" "}
                  {displayedResult.marginStatus === "healthy" ? "Hedef Üstü" : "Uyarı Altı"}
                </p>
              </div>
            </>
          ) : (
            <div className="col-span-2 flex items-center text-xs text-[var(--text-muted)]">
              Toplam {lines.filter((l) => l.isSelected !== false).length} aktif kalem •{" "}
              {displayedResult.appliedRules.filter((r) => r.applied).length} fiyat kuralı uygulandı.
            </div>
          )}
        </div>
      )}

      {/* ── Bölge 2: Ana Çalışma Sekmeleri ── */}
      <div className="flex flex-wrap items-center gap-1.5 bg-[var(--muted-bg)] p-1 rounded-2xl sm:rounded-full w-fit">
        {(
          [
            { id: "calculator", label: "Hesaplayıcı", icon: Calculator, hideMobile: false },
            { id: "lifecycle", label: "Sürüm, Fark, A/B/C & Dönüşüm", icon: GitBranch, hideMobile: false },
            { id: "quick_offline", label: "Hızlı Teklif & Çevrimdışı", icon: Smartphone, hideMobile: false },
            { id: "templates", label: `Şablon & Anket (${bootstrap?.templates.length || 0})`, icon: Layers, hideMobile: false },
            { id: "reports", label: "Raporlar & Onay Kuyruğu", icon: BarChart3, hideMobile: false },
            { id: "rules_formulas", label: "Formül & Kurallar", icon: Scale, hideMobile: true },
            { id: "settings", label: "Ayarlar", icon: Settings, hideMobile: true },
            { id: "history", label: "Kayıtlar & v1", icon: History, hideMobile: false },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium items-center gap-1.5 transition-all cursor-pointer ${
                tab.hideMobile ? "hidden md:inline-flex" : "inline-flex"
              } ${
                active
                  ? "bg-[var(--bg)] text-[var(--brand)] shadow-xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text)]"
              }`}
            >
              <Icon className="size-3.5" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ── SEKME 1: ANA HESAPLAYICI ── */}
      {activeTab === "calculator" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Sol & Orta Alan (8 sütun): Model, Bağlam, Kalemler, Maliyet Katmanları */}
          <div className="xl:col-span-8 space-y-5">
            {/* Model Seçici */}
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                  <Sparkles className="size-4 text-[var(--brand)]" />
                  Fiyat Modeli Seçimi
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingTemplate}
                    onClick={handleSaveAsTemplate}
                    className="px-3 py-1 rounded-full text-xs border border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <BookmarkPlus className="size-3.5" />
                    Şablon Olarak Kaydet
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-3 py-1 rounded-full text-xs border border-[var(--line)] text-[var(--text-2)] hover:bg-[var(--muted-bg)] flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" />
                    Sıfırla
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {MODEL_SELECTOR_LIST.map((m) => {
                  const active = pricingModel === m.key
                  return (
                    <button
                      key={m.key}
                      type="button"
                      onClick={() => handleModelSwitch(m.key)}
                      className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                        active
                          ? "bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)]"
                          : "bg-[var(--page)] border-[var(--line)] text-[var(--text-2)] hover:border-[var(--brand-line)]"
                      }`}
                    >
                      <p className="text-xs font-semibold">{m.short}</p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">{m.desc}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Hesap Bağlamı: Başlık, Durum, Geçerlilik, Revizyon Nedeni, Müşteri, Fırsat, Para Birimi */}
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <div className="md:col-span-2 space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Hesaplama / Teklif Başlığı</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)] text-[var(--text)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Teklif Durumu</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)]"
                  >
                    <option value="draft">Taslak</option>
                    <option value="pending_approval">Onay Bekliyor</option>
                    <option value="sent">Gönderildi</option>
                    <option value="customer_pending">Müşteride Beklemede</option>
                    <option value="approved">Onaylandı</option>
                    <option value="rejected">Reddedildi</option>
                    <option value="expired">Süresi Doldu</option>
                    <option value="converted">Siparişe Dönüştü</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Geçerlilik Tarihi</label>
                  <input
                    type="date"
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
              </div>
              {editingId && (
                <div className="text-xs">
                  <input
                    type="text"
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder={`Yeni sürüm (v${editingVersionNo + 1}) revizyon nedeni notu (opsiyonel)...`}
                    className="w-full px-3 py-1.5 rounded-xl bg-[var(--page)] border border-[var(--brand-line)] text-[var(--text)]"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Müşteri (CRM)</label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)]"
                  >
                    <option value="">Müşteri seçin (opsiyonel)</option>
                    {(bootstrap?.catalog.customers || []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company || c.name} {c.segment ? `[Seg: ${c.segment}]` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Fırsat / Lead Bağı</label>
                  <select
                    value={leadId}
                    onChange={(e) => setLeadId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)]"
                  >
                    <option value="">Fırsat yok</option>
                    {(bootstrap?.catalog.leads || []).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.company || l.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Satış / Maliyet Para Birimi</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="px-2 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)] font-mono"
                    >
                      <option value="TRY">TRY</option>
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                    </select>
                    <select
                      value={costCurrency}
                      onChange={(e) => setCostCurrency(e.target.value)}
                      title="Maliyet Para Birimi"
                      className="px-2 py-2 rounded-xl bg-[var(--page)] border border-[var(--line)] font-mono"
                    >
                      <option value="TRY">M: TRY</option>
                      <option value="USD">M: USD</option>
                      <option value="EUR">M: EUR</option>
                      <option value="GBP">M: GBP</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Kampanya Kodu</label>
                  <input
                    type="text"
                    value={campaignCode}
                    onChange={(e) => setCampaignCode(e.target.value)}
                    placeholder="Ör: ARALIK2026"
                    className="w-full px-3 py-2 font-mono rounded-xl bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs pt-1 items-end">
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Genel İskonto (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={globalDiscountPercent}
                    onChange={(e) => setGlobalDiscountPercent(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Genel İskonto (Tutar)</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={globalDiscountAmount}
                    onChange={(e) => setGlobalDiscountAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="font-medium text-[var(--text-2)]">Kargo / Lojistik</label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={shippingAmount}
                    onChange={(e) => setShippingAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                  />
                </div>
                <label className="flex items-center gap-2 py-2 text-[var(--text-2)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={taxIncluded}
                    onChange={(e) => setTaxIncluded(e.target.checked)}
                  />
                  KDV Dahil Giriş
                </label>
                <label className="flex items-center gap-2 py-2 text-[var(--text-2)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFirstOrder}
                    onChange={(e) => setIsFirstOrder(e.target.checked)}
                  />
                  İlk Sipariş
                </label>
              </div>
            </div>

            {/* Kalem Tablosu & ERP Ürün/Stok/BOM Seçici */}
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                <h2 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                  <Package className="size-4 text-[var(--brand)]" />
                  Hesap Kalemleri ({lines.length})
                </h2>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return
                      const [src, id] = e.target.value.split("::")
                      addLineFromCatalog(src as any, id)
                      e.target.value = ""
                    }}
                    className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)] text-[var(--text-2)] max-w-xs"
                  >
                    <option value="">+ Stok / Ürün / BOM Seç...</option>
                    <optgroup label="Ürün Kataloğu">
                      {(bootstrap?.catalog.products || []).map((p) => (
                        <option key={p.id} value={`product::${p.id}`}>
                          [Ürün] {p.name} ({p.salesPrice} {p.currency})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Stok Kalemleri (Inventory)">
                      {(bootstrap?.catalog.inventoryItems || []).map((inv) => (
                        <option key={inv.id} value={`inventory::${inv.id}`}>
                          [{inv.sku}] {inv.name} ({inv.salesPrice} {inv.currency})
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Üretim BOM Reçeteleri">
                      {(bootstrap?.catalog.boms || []).map((b) => (
                        <option key={b.id} value={`bom::${b.id}`}>
                          [BOM] {b.code} — {b.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  <button
                    type="button"
                    onClick={() => addLineFromCatalog("free")}
                    className="px-3 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="size-3.5" />
                    Serbest Kalem
                  </button>
                </div>
              </div>

              {/* Masaüstü Kalem Araç Çubuğu: Filtre, Sütun Gizleme, Çoklu Seçim & Toplu İşlem */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[var(--page)] border border-[var(--line)] rounded-xl px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={lineFilter}
                    onChange={(e) => setLineFilter(e.target.value)}
                    placeholder="Kalem ara / filtrele..."
                    className="px-2.5 py-1 rounded-lg bg-[var(--bg)] border border-[var(--line)] w-44"
                  />
                  <label className="inline-flex items-center gap-1 text-[var(--text-muted)] cursor-pointer">
                    <input type="checkbox" checked={showColDiscount} onChange={(e) => setShowColDiscount(e.target.checked)} />
                    İskonto
                  </label>
                  <label className="inline-flex items-center gap-1 text-[var(--text-muted)] cursor-pointer">
                    <input type="checkbox" checked={showColWithholding} onChange={(e) => setShowColWithholding(e.target.checked)} />
                    Tevkifat
                  </label>
                  {canViewCost && (
                    <label className="inline-flex items-center gap-1 text-[var(--text-muted)] cursor-pointer">
                      <input type="checkbox" checked={showColCost} onChange={(e) => setShowColCost(e.target.checked)} />
                      Maliyet
                    </label>
                  )}
                </div>

                {selectedLineIndices.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[var(--brand)]">
                      {selectedLineIndices.length} seçili:
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={bulkDiscountVal}
                      onChange={(e) => setBulkDiscountVal(e.target.value)}
                      className="w-14 px-1.5 py-1 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const pct = Number(bulkDiscountVal) || 0
                        setLines((prev) =>
                          prev.map((l, i) =>
                            selectedLineIndices.includes(i) ? { ...l, discountPercent: pct } : l
                          )
                        )
                        toast.success(`Seçili satırlara %${pct} iskonto uygulandı.`)
                      }}
                      className="px-2.5 py-1 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] cursor-pointer"
                    >
                      Toplu İskonto
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (selectedLineIndices.length >= lines.length) {
                          return toast.error("En az bir satır kalmalıdır.")
                        }
                        setLines((prev) => prev.filter((_, i) => !selectedLineIndices.includes(i)))
                        setSelectedLineIndices([])
                      }}
                      className="px-2.5 py-1 rounded-full bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad)]/25 cursor-pointer"
                    >
                      Seçilileri Sil
                    </button>
                  </div>
                )}
              </div>

              {/* Kalem Kartları (Sürükle-Bırak Sıralama, Klavye Enter Geçişi, Çoğaltma) */}
              <div className="space-y-4">
                {lines.map((line, idx) => {
                  if (
                    lineFilter.trim() &&
                    !line.name.toLocaleLowerCase("tr-TR").includes(lineFilter.trim().toLocaleLowerCase("tr-TR"))
                  ) {
                    return null
                  }
                  const resLine = liveResult?.lines[idx]
                  const tierGroups = Array.from(
                    new Set((bootstrap?.tiers || []).map((t) => t.tierGroupCode))
                  )
                  const isBulkSelected = selectedLineIndices.includes(idx)

                  return (
                    <div
                      key={line.id || idx}
                      draggable
                      onDragStart={() => setDragLineIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragLineIdx === null || dragLineIdx === idx) return
                        setLines((prev) => {
                          const next = [...prev]
                          const [moved] = next.splice(dragLineIdx, 1)
                          next.splice(idx, 0, moved)
                          return next
                        })
                        setDragLineIdx(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") {
                          if (idx === lines.length - 1) {
                            addLineFromCatalog("free")
                          }
                        }
                      }}
                      className={`rounded-xl border p-4 space-y-3 transition-colors ${
                        isBulkSelected
                          ? "border-[var(--brand)] bg-[var(--brand-soft)]/30"
                          : "border-[var(--line)] bg-[var(--page)]"
                      }`}
                    >
                      {/* Satır Üst Bilgisi */}
                      <div className="flex flex-wrap items-center gap-2 justify-between">
                        <div className="flex items-center gap-2 flex-1 min-w-48">
                          <span
                            className="text-[var(--text-muted)] cursor-grab"
                            title="Sürükleyerek sıralayın"
                          >
                            <GripVertical className="size-4" />
                          </span>
                          <input
                            type="checkbox"
                            checked={isBulkSelected}
                            onChange={(e) =>
                              setSelectedLineIndices((prev) =>
                                e.target.checked
                                  ? [...prev, idx]
                                  : prev.filter((x) => x !== idx)
                              )
                            }
                            title="Toplu işlem için seç"
                          />
                          <input
                            type="text"
                            value={line.name}
                            onChange={(e) => updateLine(idx, { name: e.target.value })}
                            className="flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-[var(--bg)] border border-[var(--line)] text-[var(--text)]"
                          />
                        </div>

                        <div className="flex items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            title="Satırı Çoğalt"
                            onClick={() =>
                              setLines((prev) => {
                                const copy = { ...line, id: `ln-${Date.now()}-${idx}` }
                                const next = [...prev]
                                next.splice(idx + 1, 0, copy)
                                return next
                              })
                            }
                            className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-[var(--text-2)] hover:text-[var(--brand)] cursor-pointer"
                          >
                            <Copy className="size-3.5" />
                          </button>
                          <select
                            value={line.pricingModel}
                            onChange={(e) => {
                              const nextM = e.target.value as Exclude<PricingModelType, "mixed">
                              const sample = makeDefaultLine(nextM, line.taxRatePercent, bootstrap)
                              updateLine(idx, {
                                ...sample,
                                id: line.id,
                                name: line.name,
                                taxRatePercent: line.taxRatePercent,
                              })
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                          >
                            {MODEL_SELECTOR_LIST.filter((m) => m.key !== "mixed").map((m) => (
                              <option key={m.key} value={m.key}>
                                {m.short}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() =>
                              setOpenFormulaLineIdx(openFormulaLineIdx === idx ? null : idx)
                            }
                            className={`px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                              line.formulaExpression
                                ? "bg-[var(--brand-soft)] text-[var(--brand)] border-[var(--brand-line)]"
                                : "bg-[var(--bg)] text-[var(--text-2)] border-[var(--line)]"
                            }`}
                          >
                            f(x) Formül
                          </button>

                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                              title="Satırı sil"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Temel Sayısal Alanlar */}
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                        <div>
                          <label className="text-[var(--text-muted)] block mb-1">Miktar / Adet</label>
                          <input
                            type="number"
                            step="any"
                            min={0}
                            value={line.quantity}
                            onChange={(e) =>
                              updateLine(idx, {
                                quantity: Number(e.target.value) || 0,
                                ...(line.pricingModel === "time_based"
                                  ? { duration: Number(e.target.value) || 0 }
                                  : {}),
                              })
                            }
                            className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                          />
                        </div>

                        {line.pricingModel !== "cost_plus" && line.pricingModel !== "bundle" && (
                          <div>
                            <label className="text-[var(--text-muted)] block mb-1">
                              Birim Fiyat ({currency})
                            </label>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={line.unitPrice}
                              onChange={(e) =>
                                updateLine(idx, {
                                  unitPrice: Number(e.target.value) || 0,
                                  ...(line.rateCard
                                    ? { rateCard: { ...line.rateCard, standardRate: Number(e.target.value) || 0 } }
                                    : {}),
                                  ...(line.subscription
                                    ? { subscription: { ...line.subscription, recurringPrice: Number(e.target.value) || 0 } }
                                    : {}),
                                })
                              }
                              className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                            />
                          </div>
                        )}

                        {canViewCost && showColCost && line.pricingModel !== "bundle" && (
                          <div>
                            <label className="text-[var(--text-muted)] block mb-1">
                              Birim Maliyet ({line.costCurrency || costCurrency})
                            </label>
                            <input
                              type="number"
                              step="any"
                              min={0}
                              value={line.unitCost}
                              onChange={(e) =>
                                updateLine(idx, {
                                  unitCost: Number(e.target.value) || 0,
                                  ...(line.rateCard
                                    ? { rateCard: { ...line.rateCard, costRate: Number(e.target.value) || 0 } }
                                    : {}),
                                  ...(line.subscription
                                    ? { subscription: { ...line.subscription, recurringCost: Number(e.target.value) || 0 } }
                                    : {}),
                                })
                              }
                              className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                            />
                          </div>
                        )}

                        {showColDiscount && (
                          <div>
                            <label className="text-[var(--text-muted)] block mb-1">Satır İskonto (%)</label>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={100}
                              value={line.discountPercent ?? 0}
                              onChange={(e) =>
                                updateLine(idx, { discountPercent: Number(e.target.value) || 0 })
                              }
                              className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                            />
                          </div>
                        )}

                        <div>
                          <label className="text-[var(--text-muted)] block mb-1">KDV Oranı</label>
                          <select
                            value={String(line.taxRatePercent)}
                            onChange={(e) =>
                              updateLine(idx, { taxRatePercent: Number(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                          >
                            <option value="0">%0</option>
                            {(bootstrap?.taxRates || []).map((tr) => (
                              <option key={tr.id} value={String(tr.rate)}>
                                {tr.code} (%{tr.rate})
                              </option>
                            ))}
                          </select>
                        </div>

                        {showColWithholding && (
                          <div>
                            <label className="text-[var(--text-muted)] block mb-1">Tevkifat</label>
                            <select
                              value={line.withholdingRateId || ""}
                              onChange={(e) => {
                                const wr = bootstrap?.withholdingRates.find(
                                  (w) => w.id === e.target.value
                                )
                                updateLine(idx, {
                                  withholdingRateId: wr?.id ?? null,
                                  withholdingNumerator: wr?.numerator ?? null,
                                  withholdingDenominator: wr?.denominator ?? null,
                                })
                              }}
                              className="w-full px-2 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                            >
                              <option value="">Tevkifat Yok</option>
                              {(bootstrap?.withholdingRates || []).map((wr) => (
                                <option key={wr.id} value={wr.id}>
                                  {wr.numerator}/{wr.denominator} ({wr.name})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>

                      {/* ── Model-Spesifik Kontroller ── */}
                      {line.pricingModel === "tiered" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2 text-xs">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-semibold text-[var(--text-2)]">Kademe Modu:</span>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="radio"
                                checked={(line.tierMode ?? "volume") === "volume"}
                                onChange={() => updateLine(idx, { tierMode: "volume" })}
                              />
                              Tüm Miktara Kademe Fiyatı
                            </label>
                            <label className="flex items-center gap-1 cursor-pointer">
                              <input
                                type="radio"
                                checked={line.tierMode === "graduated"}
                                onChange={() => updateLine(idx, { tierMode: "graduated" })}
                              />
                              Dilimli (Graduated)
                            </label>
                            {tierGroups.length > 0 && (
                              <select
                                defaultValue=""
                                onChange={(e) => {
                                  if (!e.target.value) return
                                  const selectedTiers = (bootstrap?.tiers || [])
                                    .filter((t) => t.tierGroupCode === e.target.value)
                                    .map((t) => ({
                                      id: t.id,
                                      name: t.name ?? undefined,
                                      minQty: t.minQty,
                                      maxQty: t.maxQty ?? null,
                                      unitPrice: t.unitPrice ?? null,
                                      discountPercent: t.discountPercent ?? null,
                                    }))
                                  updateLine(idx, { tiers: selectedTiers })
                                }}
                                className="px-2 py-1 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              >
                                <option value="">Hazır Kademe Tablosu Yükle...</option>
                                {tierGroups.map((g) => (
                                  <option key={g} value={g}>
                                    {g}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                          {resLine?.modelDetails.tierBreakdown &&
                            resLine.modelDetails.tierBreakdown.length > 0 && (
                              <div className="flex flex-wrap gap-2 pt-1">
                                {resLine.modelDetails.tierBreakdown.map((tb, bi) => (
                                  <span
                                    key={bi}
                                    className="px-2 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] font-mono"
                                  >
                                    {tb.tierName}: {tb.appliedQty} × {tb.unitPrice} ={" "}
                                    {formatMoney(tb.subtotal, currency)}
                                  </span>
                                ))}
                              </div>
                            )}
                        </div>
                      )}

                      {line.pricingModel === "time_based" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2 text-xs">
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            <div className="col-span-2">
                              <label className="text-[var(--text-muted)] block mb-1">Tarife Kartı</label>
                              <select
                                value={line.rateCardId || ""}
                                onChange={(e) => {
                                  const rc = bootstrap?.rateCards.find((r) => r.id === e.target.value)
                                  if (!rc) return
                                  updateLine(idx, {
                                    rateCardId: rc.id,
                                    name: `${rc.name} (${rc.roleTitle})`,
                                    unitPrice: rc.standardRate,
                                    unitCost: rc.costRate,
                                    rateCard: { ...rc },
                                  })
                                }}
                                className="w-full px-2 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              >
                                <option value="">Serbest Tarife</option>
                                {(bootstrap?.rateCards || []).map((rc) => (
                                  <option key={rc.id} value={rc.id}>
                                    {rc.name} — {rc.standardRate} {rc.currency}/{rc.billingUnit}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Ekip Sayısı</label>
                              <input
                                type="number"
                                min={1}
                                value={line.teamSize ?? 1}
                                onChange={(e) =>
                                  updateLine(idx, { teamSize: Math.max(1, Number(e.target.value) || 1) })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Fazla Mesai</label>
                              <input
                                type="number"
                                min={0}
                                value={line.overtimeHours ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, { overtimeHours: Number(e.target.value) || 0 })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Hafta Sonu</label>
                              <input
                                type="number"
                                min={0}
                                value={line.weekendHours ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, { weekendHours: Number(e.target.value) || 0 })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Aşım Eşik (Gün)</label>
                              <input
                                type="number"
                                min={0}
                                value={line.rateCard?.overageThresholdDays ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    rateCard: {
                                      ...(line.rateCard || { billingUnit: "day", standardRate: line.unitPrice }),
                                      overageThresholdDays: Number(e.target.value) || null,
                                    },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                          </div>
                          {resLine?.modelDetails.timeBreakdown && (
                            <p className="text-xs font-mono text-[var(--text-muted)]">
                              Normal: {formatMoney(resLine.modelDetails.timeBreakdown.regularAmount, currency)} •
                              Mesai: {formatMoney(resLine.modelDetails.timeBreakdown.overtimeAmount, currency)} •
                              H.Sonu: {formatMoney(resLine.modelDetails.timeBreakdown.weekendAmount, currency)} •
                              Süre Aşımı: {formatMoney(resLine.modelDetails.timeBreakdown.overageAmount, currency)}
                            </p>
                          )}
                        </div>
                      )}

                      {line.pricingModel === "dimension_based" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2 text-xs">
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Ölçü Tipi</label>
                              <select
                                value={line.dimension?.mode || "area"}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), mode: e.target.value as any },
                                  })
                                }
                                className="w-full px-2 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              >
                                <option value="area">Alan (m²)</option>
                                <option value="volume">Hacim (m³)</option>
                                <option value="weight">Ağırlık (kg)</option>
                              </select>
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">En</label>
                              <input
                                type="number"
                                step="any"
                                value={line.dimension?.width ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), width: Number(e.target.value) || 0 },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Boy</label>
                              <input
                                type="number"
                                step="any"
                                value={line.dimension?.length ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), length: Number(e.target.value) || 0 },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Yükseklik</label>
                              <input
                                type="number"
                                step="any"
                                value={line.dimension?.height ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), height: Number(e.target.value) || 0 },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Fire (%)</label>
                              <input
                                type="number"
                                step="0.5"
                                value={line.dimension?.wasteFactorPercent ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), wasteFactorPercent: Number(e.target.value) || 0 },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                            <div>
                              <label className="text-[var(--text-muted)] block mb-1">Min Miktar</label>
                              <input
                                type="number"
                                step="any"
                                value={line.dimension?.minQuantity ?? 0}
                                onChange={(e) =>
                                  updateLine(idx, {
                                    dimension: { ...(line.dimension || { mode: "area" }), minQuantity: Number(e.target.value) || 0 },
                                  })
                                }
                                className="w-full px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              />
                            </div>
                          </div>
                          {resLine?.modelDetails.dimensionBreakdown && (
                            <p className="text-xs font-mono text-[var(--brand)]">
                              Ham Ölçü: {resLine.modelDetails.dimensionBreakdown.rawMeasure} → Fire Dahil Efektif:{" "}
                              <strong>
                                {resLine.modelDetails.dimensionBreakdown.effectiveMeasure}{" "}
                                {resLine.modelDetails.dimensionBreakdown.unitCode}
                              </strong>
                              {resLine.modelDetails.dimensionBreakdown.minQuantityApplied && " (Min miktar uygulandı)"}
                            </p>
                          )}
                        </div>
                      )}

                      {line.pricingModel === "bundle" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2.5 text-xs">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              value={line.bundleId || ""}
                              onChange={(e) => {
                                const b = bootstrap?.bundles.find((x) => x.id === e.target.value)
                                if (!b) return
                                updateLine(idx, {
                                  bundleId: b.id,
                                  name: b.name,
                                  bundle: {
                                    id: b.id,
                                    name: b.name,
                                    pricingMode: b.pricingMode,
                                    fixedPrice: b.fixedPrice ?? null,
                                    discountPercent: b.discountPercent,
                                    discountAmount: b.discountAmount,
                                    distributionMethod: b.distributionMethod,
                                    items: b.items.map((it) => ({
                                      ...it,
                                      isSelected: it.defaultSelected !== false,
                                    })),
                                  },
                                })
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            >
                              <option value="">Hazır Paket Seç...</option>
                              {(bootstrap?.bundles || []).map((b) => (
                                <option key={b.id} value={b.id}>
                                  {b.name} ({b.items.length} kalem)
                                </option>
                              ))}
                            </select>
                            <select
                              value={line.bundle?.pricingMode || "discount_percent"}
                              onChange={(e) =>
                                updateLine(idx, {
                                  bundle: {
                                    ...(line.bundle || { pricingMode: "discount_percent", items: [] }),
                                    pricingMode: e.target.value as any,
                                  },
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            >
                              <option value="discount_percent">Kalem Toplamından % İndirim</option>
                              <option value="fixed_price">Sabit Paket Fiyatı</option>
                              <option value="discount_amount">Sabit Tutar İndirimi</option>
                            </select>
                            <input
                              type="number"
                              step="any"
                              value={
                                line.bundle?.pricingMode === "fixed_price"
                                  ? line.bundle?.fixedPrice ?? 0
                                  : line.bundle?.pricingMode === "discount_amount"
                                    ? line.bundle?.discountAmount ?? 0
                                    : line.bundle?.discountPercent ?? 0
                              }
                              onChange={(e) => {
                                const val = Number(e.target.value) || 0
                                const cur = line.bundle || { pricingMode: "discount_percent", items: [] }
                                updateLine(idx, {
                                  bundle: {
                                    ...cur,
                                    ...(cur.pricingMode === "fixed_price"
                                      ? { fixedPrice: val }
                                      : cur.pricingMode === "discount_amount"
                                        ? { discountAmount: val }
                                        : { discountPercent: val }),
                                  },
                                })
                              }}
                              className="px-2.5 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                              placeholder="Paket Fiyatı / İndirimi"
                            />
                          </div>

                          <div className="space-y-1">
                            {(line.bundle?.items || []).map((bi, bIdx) => (
                              <div
                                key={bIdx}
                                className="flex items-center justify-between gap-2 bg-[var(--page)] rounded-lg px-2.5 py-1.5"
                              >
                                <label className="flex items-center gap-2 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    disabled={!bi.isOptional}
                                    checked={bi.isSelected !== false}
                                    onChange={(e) => {
                                      const nextItems = (line.bundle?.items || []).map((x, xi) =>
                                        xi === bIdx ? { ...x, isSelected: e.target.checked } : x
                                      )
                                      updateLine(idx, {
                                        bundle: { ...(line.bundle as any), items: nextItems },
                                      })
                                    }}
                                  />
                                  <span className="font-medium text-[var(--text)]">{bi.name}</span>
                                  {bi.isOptional && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)]">
                                      Seçmeli
                                    </span>
                                  )}
                                </label>
                                <span className="font-mono text-[var(--text-2)]">
                                  {bi.quantity} × {formatMoney(bi.unitPrice, currency)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {line.pricingModel === "subscription" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 space-y-2 text-xs">
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            <select
                              value={line.subscriptionPlanId || ""}
                              onChange={(e) => {
                                const sp = bootstrap?.subscriptionPlans.find((x) => x.id === e.target.value)
                                if (!sp) return
                                updateLine(idx, {
                                  subscriptionPlanId: sp.id,
                                  name: sp.name,
                                  unitPrice: sp.recurringPrice,
                                  unitCost: sp.recurringCost,
                                  subscription: { ...sp, seatCount: sp.includedSeats },
                                })
                              }}
                              className="col-span-2 px-2 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            >
                              <option value="">Abonelik Planı Seç...</option>
                              {(bootstrap?.subscriptionPlans || []).map((sp) => (
                                <option key={sp.id} value={sp.id}>
                                  {sp.name} ({sp.tier}) — {sp.recurringPrice} {sp.currency}/{sp.billingPeriod}
                                </option>
                              ))}
                            </select>
                            <select
                              value={line.subscription?.billingPeriod || "monthly"}
                              onChange={(e) =>
                                updateLine(idx, {
                                  subscription: {
                                    ...(line.subscription as any),
                                    billingPeriod: e.target.value as any,
                                  },
                                })
                              }
                              className="px-2 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            >
                              <option value="monthly">Aylık</option>
                              <option value="yearly">Yıllık</option>
                              <option value="custom">Özel Periyot</option>
                            </select>
                            <input
                              type="number"
                              min={1}
                              value={line.subscription?.seatCount ?? 1}
                              onChange={(e) =>
                                updateLine(idx, {
                                  subscription: {
                                    ...(line.subscription as any),
                                    seatCount: Math.max(1, Number(e.target.value) || 1),
                                  },
                                })
                              }
                              title="Kullanıcı / Koltuk Sayısı"
                              placeholder="Koltuk"
                              className="px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            />
                            <input
                              type="number"
                              min={0}
                              value={line.subscription?.setupFee ?? 0}
                              onChange={(e) =>
                                updateLine(idx, {
                                  subscription: {
                                    ...(line.subscription as any),
                                    setupFee: Number(e.target.value) || 0,
                                  },
                                })
                              }
                              title="Kurulum Bedeli"
                              placeholder="Kurulum"
                              className="px-2 py-1.5 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            />
                          </div>
                          {resLine?.modelDetails.subscriptionMetrics && (
                            <div className="rounded-lg bg-[var(--brand-soft)] border border-[var(--brand-line)] p-2.5 space-y-1">
                              <div className="flex flex-wrap gap-4 font-mono text-[var(--brand)] font-semibold">
                                <span>MRR: {formatMoney(resLine.modelDetails.subscriptionMetrics.mrr, currency)}</span>
                                <span>ARR: {formatMoney(resLine.modelDetails.subscriptionMetrics.arr, currency)}</span>
                                <span>
                                  LTV (Ciro): {formatMoney(resLine.modelDetails.subscriptionMetrics.ltvRevenue, currency)}
                                </span>
                                {canViewCost && (
                                  <span>
                                    LTV (Brüt Kâr):{" "}
                                    {formatMoney(resLine.modelDetails.subscriptionMetrics.ltvGrossProfit, currency)}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-[var(--text-2)]">
                                {resLine.modelDetails.subscriptionMetrics.ltvFormulaText}
                              </p>
                              <p className="text-xs text-[var(--text-muted)]">
                                {resLine.modelDetails.subscriptionMetrics.ltvAssumptionsText}
                              </p>
                            </div>
                          )}
                        </div>
                      )}

                      {line.pricingModel === "cost_plus" && (
                        <div className="rounded-lg bg-[var(--bg)] border border-[var(--line)] p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                          <div className="flex items-center gap-2">
                            <label className="text-[var(--text-2)] font-medium">Maliyet Katsayısı (×):</label>
                            <input
                              type="number"
                              step="0.05"
                              min={1}
                              value={line.costMultiplier ?? 1.35}
                              onChange={(e) =>
                                updateLine(idx, { costMultiplier: Number(e.target.value) || 1 })
                              }
                              className="w-24 px-2.5 py-1 font-mono rounded-lg border border-[var(--line)] bg-[var(--page)]"
                            />
                          </div>
                          <span className="font-mono text-[var(--brand)]">
                            Hesaplanan Birim Satış:{" "}
                            <strong>{formatMoney(resLine?.effectiveUnitPrice ?? 0, currency)}</strong>
                          </span>
                        </div>
                      )}

                      {/* Satır Formül Editörü */}
                      {openFormulaLineIdx === idx && (
                        <FormulaEditorBox
                          value={line.formulaExpression || ""}
                          onChange={(expr) => updateLine(idx, { formulaExpression: expr })}
                          availableVariables={availableFormulaVars}
                          label={`Satır #${idx + 1} Özel Tutar Formülü`}
                          compact
                        />
                      )}

                      {/* Satır Özeti */}
                      {resLine && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line-soft)] text-xs font-mono">
                          <span className="text-[var(--text-muted)]">
                            Efektif: {resLine.effectiveQuantity} {resLine.unitCode} • Net:{" "}
                            <strong className="text-[var(--text)]">
                              {formatMoney(resLine.netAmount, currency)}
                            </strong>{" "}
                            • KDV: {formatMoney(resLine.taxAmount, currency)}
                          </span>
                          <div className="flex items-center gap-3">
                            {canViewCost && (
                              <span
                                className={
                                  resLine.lineMarginPercent <
                                  (bootstrap?.settings.roundingConfig.marginWarningPercent ?? 15)
                                    ? "text-[var(--bad)] font-semibold"
                                    : "text-[var(--ok)]"
                                }
                              >
                                Marj: %{resLine.lineMarginPercent.toFixed(1)}
                              </span>
                            )}
                            <span className="font-semibold text-[var(--brand)]">
                              Satır Brüt: {formatMoney(resLine.grossAmount, currency)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Çoklu Maliyet Katmanları (Sadece Yetkililere) */}
            {canViewCost && (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text)]">
                      Ek Maliyet Katmanları ({costComponents.length})
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      İşçilik/operasyon, genel gider, satış/dağıtım (komisyon, ödeme altyapısı, kargo, pazarlama) ve diğer maliyetler.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const preset = bootstrap?.costComponents.find((c) => c.id === e.target.value)
                        if (!preset) return
                        setCostComponents((prev) => [
                          ...prev,
                          {
                            code: preset.code,
                            name: preset.name,
                            layer: preset.layer,
                            subCategory: preset.subCategory,
                            valueType: preset.valueType,
                            value: preset.value,
                            formula: preset.formula,
                            percentBase: preset.percentBase,
                            currency: preset.currency,
                          },
                        ])
                        e.target.value = ""
                      }}
                      className="px-3 py-1.5 rounded-full bg-[var(--page)] border border-[var(--line)]"
                    >
                      <option value="">+ Hazır Maliyet Kalemi Ekle...</option>
                      {(bootstrap?.costComponents || []).map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.layer}] {c.name} ({c.valueType === "percent" ? `%${c.value}` : c.value})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setCostComponents((prev) => [
                          ...prev,
                          {
                            name: "Özel Maliyet Kalemi",
                            layer: "overhead",
                            valueType: "fixed",
                            value: 500,
                            percentBase: "sales_net",
                            currency,
                          },
                        ])
                      }
                      className="px-3 py-1.5 rounded-full bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)] font-medium cursor-pointer"
                    >
                      + Özel Kalem
                    </button>
                  </div>
                </div>

                {costComponents.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">
                    Ek maliyet kalemi seçilmedi (yalnızca satır direkt maliyetleri hesaplanır).
                  </p>
                ) : (
                  <div className="space-y-2">
                    {costComponents.map((comp, cIdx) => (
                      <div
                        key={cIdx}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-[var(--page)] border border-[var(--line)] rounded-xl p-2.5 text-xs"
                      >
                        <input
                          value={comp.name}
                          onChange={(e) =>
                            setCostComponents((prev) =>
                              prev.map((x, i) => (i === cIdx ? { ...x, name: e.target.value } : x))
                            )
                          }
                          className="sm:col-span-3 px-2.5 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                        />
                        <select
                          value={comp.layer}
                          onChange={(e) =>
                            setCostComponents((prev) =>
                              prev.map((x, i) =>
                                i === cIdx ? { ...x, layer: e.target.value as CostLayerType } : x
                              )
                            )
                          }
                          className="sm:col-span-3 px-2 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                        >
                          {Object.entries(COST_LAYER_LABELS).map(([k, lbl]) => (
                            <option key={k} value={k}>
                              {lbl}
                            </option>
                          ))}
                        </select>
                        <select
                          value={comp.valueType}
                          onChange={(e) =>
                            setCostComponents((prev) =>
                              prev.map((x, i) =>
                                i === cIdx ? { ...x, valueType: e.target.value as any } : x
                              )
                            )
                          }
                          className="sm:col-span-2 px-2 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                        >
                          <option value="fixed">Sabit Tutar</option>
                          <option value="percent">Yüzde (%)</option>
                          <option value="formula">Formül</option>
                        </select>
                        {comp.valueType === "formula" ? (
                          <input
                            value={comp.formula || ""}
                            onChange={(e) =>
                              setCostComponents((prev) =>
                                prev.map((x, i) => (i === cIdx ? { ...x, formula: e.target.value } : x))
                              )
                            }
                            placeholder="direkt_maliyet * 0.05"
                            className="sm:col-span-3 px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                          />
                        ) : (
                          <div className="sm:col-span-3 flex gap-1.5">
                            <input
                              type="number"
                              step="any"
                              value={comp.value}
                              onChange={(e) =>
                                setCostComponents((prev) =>
                                  prev.map((x, i) =>
                                    i === cIdx ? { ...x, value: Number(e.target.value) || 0 } : x
                                  )
                                )
                              }
                              className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                            />
                            {comp.valueType === "percent" && (
                              <select
                                value={comp.percentBase || "sales_net"}
                                onChange={(e) =>
                                  setCostComponents((prev) =>
                                    prev.map((x, i) =>
                                      i === cIdx ? { ...x, percentBase: e.target.value as any } : x
                                    )
                                  )
                                }
                                className="px-2 py-1.5 rounded-lg bg-[var(--bg)] border border-[var(--line)]"
                              >
                                <option value="sales_net">Net Satış</option>
                                <option value="sales_gross">Brüt Satış</option>
                                <option value="direct_cost">Direkt Mal.</option>
                                <option value="subtotal_cost">Ara Mal.</option>
                              </select>
                            )}
                          </div>
                        )}
                        <div className="sm:col-span-1 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setCostComponents((prev) => prev.filter((_, i) => i !== cIdx))
                            }
                            className="p-1 text-[var(--text-muted)] hover:text-[var(--bad)] cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Sağ Panel (4 sütun): Canlı Özet, Kurallar, Maliyet/Marj, Ne-Olurdu, Ters Hesap, Kur Duyarlılığı */}
          <div className="xl:col-span-4 space-y-5">
            {displayedResult ? (
              <>
                {/* 1. Fiyat, Vergi, Tevkifat & Kural Özeti */}
                <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-[var(--line)] pb-2.5">
                    <h3 className="text-sm font-semibold text-[var(--text)]">
                      {whatIfResult ? "Ne-Olurdu Simülasyon Özeti" : "Canlı Hesaplama Özeti"}
                    </h3>
                    {displayedResult.exchangeRateUsed !== 1 && (
                      <span className="font-mono px-2 py-0.5 rounded-full bg-[var(--muted-bg)] text-[var(--text-2)]">
                        Kur: {displayedResult.exchangeRateUsed.toFixed(4)}
                      </span>
                    )}
                  </div>

                  {/* Uyarılar */}
                  {displayedResult.warnings.length > 0 && (
                    <div className="space-y-1.5">
                      {displayedResult.warnings.map((w, wi) => (
                        <div
                          key={wi}
                          className={`flex items-start gap-2 rounded-xl px-3 py-2 border ${
                            displayedResult.marginStatus === "critical"
                              ? "bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/25"
                              : "bg-[var(--warn-soft)] text-[var(--warn)] border-[var(--warn)]/25"
                          }`}
                        >
                          <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
                          <span>{w}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-1.5 font-mono">
                    <div className="flex justify-between text-[var(--text-2)]">
                      <span>İskonto Öncesi Ara Toplam</span>
                      <span>{formatMoney(displayedResult.subtotalBeforeDiscounts, currency)}</span>
                    </div>
                    {displayedResult.lineDiscountTotal > 0 && (
                      <div className="flex justify-between text-[var(--ok)]">
                        <span>Satır İskontoları</span>
                        <span>−{formatMoney(displayedResult.lineDiscountTotal, currency)}</span>
                      </div>
                    )}
                    {displayedResult.globalDiscountTotal > 0 && (
                      <div className="flex justify-between text-[var(--ok)]">
                        <span>Genel İskonto</span>
                        <span>−{formatMoney(displayedResult.globalDiscountTotal, currency)}</span>
                      </div>
                    )}
                    {displayedResult.ruleDiscountTotal > 0 && (
                      <div className="flex justify-between text-[var(--ok)]">
                        <span>Kural İndirimleri</span>
                        <span>−{formatMoney(displayedResult.ruleDiscountTotal, currency)}</span>
                      </div>
                    )}
                    {displayedResult.ruleSurchargeTotal > 0 && (
                      <div className="flex justify-between text-[var(--warn)]">
                        <span>Kural Ek Ücretleri</span>
                        <span>+{formatMoney(displayedResult.ruleSurchargeTotal, currency)}</span>
                      </div>
                    )}
                    {(displayedResult.shippingAmount > 0 || displayedResult.freeShippingApplied) && (
                      <div className="flex justify-between text-[var(--text-2)]">
                        <span>Kargo / Lojistik</span>
                        <span>
                          {displayedResult.freeShippingApplied
                            ? "Ücretsiz (Kural)"
                            : formatMoney(displayedResult.shippingAmount, currency)}
                        </span>
                      </div>
                    )}

                    <div className="flex justify-between pt-2 border-t border-[var(--line-soft)] font-semibold text-[var(--text)]">
                      <span>Net Satış (KDV Hariç)</span>
                      <span>{formatMoney(displayedResult.netRevenue, currency)}</span>
                    </div>
                    <div className="flex justify-between text-[var(--text-2)]">
                      <span>Hesaplanan KDV</span>
                      <span>{formatMoney(displayedResult.taxTotal, currency)}</span>
                    </div>
                    {displayedResult.withholdingBuyerVatTotal > 0 && (
                      <>
                        <div className="flex justify-between text-[var(--brand)]">
                          <span>Tevkifat — Alıcı KDV Payı</span>
                          <span>−{formatMoney(displayedResult.withholdingBuyerVatTotal, currency)}</span>
                        </div>
                        <div className="flex justify-between text-[var(--text-2)]">
                          <span>Tevkifat — Satıcı Tahsil KDV</span>
                          <span>{formatMoney(displayedResult.withholdingSellerVatTotal, currency)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between pt-2 border-t border-[var(--line)] text-sm font-semibold text-[var(--brand)]">
                      <span>Genel Toplam</span>
                      <span>{formatMoney(displayedResult.roundedGrandTotal, currency)}</span>
                    </div>
                    {displayedResult.withholdingBuyerVatTotal > 0 && (
                      <div className="flex justify-between font-semibold text-[var(--text)]">
                        <span>Müşteri Ödenecek</span>
                        <span>{formatMoney(displayedResult.payableByCustomerTotal, currency)}</span>
                      </div>
                    )}
                  </div>

                  {/* Uygulanan Fiyat Kuralları */}
                  {displayedResult.appliedRules.some((r) => r.applied) && (
                    <div className="pt-2 border-t border-[var(--line-soft)] space-y-1">
                      <p className="font-semibold text-[var(--text-2)]">Uygulanan Kurallar:</p>
                      {displayedResult.appliedRules
                        .filter((r) => r.applied)
                        .map((r) => (
                          <div
                            key={r.ruleId}
                            className="flex items-center justify-between rounded-lg bg-[var(--ok-soft)] text-[var(--ok)] px-2.5 py-1"
                          >
                            <span className="flex items-center gap-1">
                              <CheckCircle2 className="size-3" /> {r.name}
                            </span>
                            <span className="font-mono">
                              {r.effectType === "free_shipping"
                                ? "Ücretsiz Kargo"
                                : formatMoney(r.impactAmount, currency)}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* 2. Maliyet Katmanları & Kâr Analizi (Yalnızca Yetkililere) */}
                {canViewCost && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2">
                      <TrendingUp className="size-4 text-[var(--brand)]" />
                      Maliyet, Kâr, Marj ve Markup Analizi
                    </h3>

                    <div className="space-y-2">
                      {displayedResult.costLayers
                        .filter((cl) => cl.amount > 0)
                        .map((cl) => (
                          <div key={cl.layer} className="space-y-1">
                            <div className="flex justify-between text-[var(--text-2)]">
                              <span>{cl.label}</span>
                              <span className="font-mono">
                                {formatMoney(cl.amount, currency)} (%{cl.sharePercent.toFixed(1)})
                              </span>
                            </div>
                            <div className="h-1.5 rounded-full bg-[var(--muted-bg)] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[var(--brand)]"
                                style={{ width: `${Math.min(100, cl.sharePercent)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[var(--line-soft)]">
                      <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                        <p className="text-[var(--text-muted)]">Satış Üzerinden Marj</p>
                        <p
                          className={`text-xl font-light font-mono mt-0.5 ${
                            displayedResult.marginStatus === "critical"
                              ? "text-[var(--bad)]"
                              : displayedResult.marginStatus === "warning"
                                ? "text-[var(--warn)]"
                                : "text-[var(--ok)]"
                          }`}
                        >
                          %{displayedResult.marginPercent.toFixed(2)}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] mt-1">
                          {displayedResult.marginFormulaText}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[var(--page)] border border-[var(--line)] p-3">
                        <p className="text-[var(--text-muted)]">Maliyet Üzerinden Markup</p>
                        <p className="text-xl font-light font-mono text-[var(--brand)] mt-0.5">
                          %{displayedResult.markupPercent.toFixed(2)}
                        </p>
                        <p className="text-xs text-[var(--text-muted)] mt-1">
                          {displayedResult.markupFormulaText}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. Ne-Olurdu (What-If) Kaydırıcıları (Yetkililere) */}
                {canViewCost && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
                    <div className="flex items-center justify-between border-b border-[var(--line)] pb-2">
                      <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2">
                        <Sliders className="size-4 text-[var(--brand)]" />
                        Ne-Olurdu (What-If) Simülasyonu
                      </h3>
                      {(whatIfDiscountPct !== 0 || whatIfCostDeltaPct !== 0 || whatIfTargetPrice) && (
                        <button
                          type="button"
                          onClick={() => {
                            setWhatIfDiscountPct(0)
                            setWhatIfCostDeltaPct(0)
                            setWhatIfTargetPrice("")
                          }}
                          className="text-xs text-[var(--brand)] cursor-pointer"
                        >
                          Sıfırla
                        </button>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-[var(--text-2)]">Ek İskonto Etkisi</span>
                          <span className="font-mono font-semibold text-[var(--brand)]">
                            {whatIfDiscountPct >= 0 ? `+${whatIfDiscountPct}%` : `${whatIfDiscountPct}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={35}
                          step={0.5}
                          value={whatIfDiscountPct}
                          onChange={(e) => setWhatIfDiscountPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between mb-1">
                          <span className="text-[var(--text-2)]">Maliyet Değişimi</span>
                          <span className="font-mono font-semibold text-[var(--brand)]">
                            {whatIfCostDeltaPct >= 0 ? `+${whatIfCostDeltaPct}%` : `${whatIfCostDeltaPct}%`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-20}
                          max={40}
                          step={1}
                          value={whatIfCostDeltaPct}
                          onChange={(e) => setWhatIfCostDeltaPct(Number(e.target.value))}
                          className="w-full"
                        />
                      </div>

                      <div>
                        <label className="text-[var(--text-2)] block mb-1">
                          “Net Fiyatı Şuna Çekersem Kâr Ne Olur?” ({currency})
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={whatIfTargetPrice}
                          onChange={(e) => setWhatIfTargetPrice(e.target.value)}
                          placeholder={`Mevcut net: ${liveResult?.netRevenue.toFixed(2)}`}
                          className="w-full px-3 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. Ters Hesap & Başa Baş Kutusu (Yetkililere) */}
                {canViewCost && reverseAnalysis && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[var(--text)] flex items-center gap-2 border-b border-[var(--line)] pb-2">
                      <ArrowLeftRight className="size-4 text-[var(--brand)]" />
                      Ters Hesap ve Başa Baş Noktası
                    </h3>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[var(--text-muted)] block mb-1">Hedef Marj (%)</label>
                        <input
                          type="number"
                          step="1"
                          value={reverseTargetMargin}
                          onChange={(e) => setReverseTargetMargin(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                        />
                      </div>
                      <div>
                        <label className="text-[var(--text-muted)] block mb-1">Hedef Kâr ({currency})</label>
                        <input
                          type="number"
                          step="any"
                          value={reverseTargetProfit}
                          onChange={(e) => setReverseTargetProfit(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono rounded-lg bg-[var(--page)] border border-[var(--line)]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 rounded-xl bg-[var(--page)] border border-[var(--line)] p-3 font-mono">
                      {reverseAnalysis.targetMarginSolve.possible ? (
                        <div className="flex justify-between">
                          <span className="text-[var(--text-2)]">Hedef Marj Net Fiyatı:</span>
                          <strong className="text-[var(--brand)]">
                            {formatMoney(reverseAnalysis.targetMarginSolve.requiredNetPrice, currency)}
                          </strong>
                        </div>
                      ) : (
                        <p className="text-[var(--bad)]">{reverseAnalysis.targetMarginSolve.error}</p>
                      )}

                      <div className="flex justify-between">
                        <span className="text-[var(--text-2)]">Hedef Kâr İçin Fiyat/Birim:</span>
                        <strong className="text-[var(--text)]">
                          {formatMoney(
                            reverseAnalysis.targetProfitSolve.requiredUnitPriceAtCurrentQty,
                            currency
                          )}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[var(--text-2)]">Hedef Kâr İçin Miktar:</span>
                        <strong className="text-[var(--text)]">
                          {reverseAnalysis.targetProfitSolve.requiredQuantityAtCurrentPrice !== null
                            ? `${reverseAnalysis.targetProfitSolve.requiredQuantityAtCurrentPrice} birim`
                            : "Ulaşılamaz"}
                        </strong>
                      </div>
                      <div className="flex justify-between pt-1.5 border-t border-[var(--line-soft)]">
                        <span className="text-[var(--text-2)]">Başa Baş (Break-Even):</span>
                        <strong className="text-[var(--text)]">
                          {reverseAnalysis.breakEven.possible
                            ? `${reverseAnalysis.breakEven.breakEvenQuantity} birim (${formatMoney(
                                reverseAnalysis.breakEven.breakEvenRevenue,
                                currency
                              )})`
                            : "Katkı payı ≤ 0"}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. Kur Duyarlılığı Tablosu (Yetkililere) */}
                {canViewCost && displayedResult.fxSensitivity.length > 0 && (
                  <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-5 shadow-sm space-y-3 text-xs">
                    <h3 className="text-sm font-semibold text-[var(--text)] border-b border-[var(--line)] pb-2">
                      Kur Duyarlılığı Senaryosu (“Kur %X Değişirse”)
                    </h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-right font-mono">
                        <thead className="text-[var(--text-muted)] border-b border-[var(--line)]">
                          <tr>
                            <th className="py-1.5 text-left">Değişim</th>
                            <th className="py-1.5">Simüle Kur</th>
                            <th className="py-1.5">Net Kâr</th>
                            <th className="py-1.5">Marj</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--line-soft)]">
                          {displayedResult.fxSensitivity.map((row) => (
                            <tr
                              key={row.deltaPercent}
                              className={row.deltaPercent === 0 ? "bg-[var(--brand-soft)] font-semibold" : ""}
                            >
                              <td className="py-1.5 text-left">
                                {row.deltaPercent > 0 ? `+${row.deltaPercent}%` : `${row.deltaPercent}%`}
                              </td>
                              <td className="py-1.5">{row.simulatedRate.toFixed(4)}</td>
                              <td
                                className={`py-1.5 ${
                                  row.netProfit < 0 ? "text-[var(--bad)]" : "text-[var(--text)]"
                                }`}
                              >
                                {formatMoney(row.netProfit, currency)}
                              </td>
                              <td
                                className={`py-1.5 ${
                                  row.marginPercent < displayedResult.marginWarningThreshold
                                    ? "text-[var(--bad)]"
                                    : "text-[var(--ok)]"
                                }`}
                              >
                                %{row.marginPercent.toFixed(1)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-8 text-center text-xs text-[var(--text-muted)]">
                Hesaplama sonucu için en az bir kalem ekleyin.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── SEKME: TEKLİF AKIŞI (SÜRÜM, FARK, A/B/C, PDF, MÜŞTERİ ONAYI, DÖNÜŞÜM) ── */}
      {activeTab === "lifecycle" && bootstrap && (
        <QuoteLifecycleTab
          calculationId={editingId}
          bootstrap={bootstrap}
          onOpenVersion={handleOpenSavedV2}
          onStartRevisionFromVersion={async (verId) => {
            await handleOpenSavedV2(verId)
            setRevisionReason(`v${editingVersionNo} sürümünden yeni revizyon`)
            toast.info("Eski sürüm hesaplayıcıya yüklendi; değişiklik yapıp 'Yeni Sürüm Kaydet' ile revizyon oluşturabilirsiniz.")
          }}
          onStatusChanged={() => setHistoryRefreshKey((k) => k + 1)}
        />
      )}

      {/* ── SEKME: MOBİL / SAHA HIZLI TEKLİF & ÇEVRİMDIŞI EŞİTLEME ── */}
      {activeTab === "quick_offline" && bootstrap && (
        <QuickMobileAndOfflinePanel
          bootstrap={bootstrap}
          isOnline={isOnline}
          catalogCachedAt={catalogCachedAt}
          onRefreshCatalog={() => loadBootstrap(false)}
          onOpenSyncedQuote={handleOpenSavedV2}
        />
      )}

      {/* ── SEKME: RAPORLAR & YÖNETİCİ ONAY KUYRUĞU ── */}
      {activeTab === "reports" && bootstrap && (
        <ReportsAndApprovalsTab
          bootstrap={bootstrap}
          onOpenCalculation={handleOpenSavedV2}
        />
      )}

      {/* ── SEKME 2: ŞABLON KÜTÜPHANESİ & SORU FORMU ── */}
      {activeTab === "templates" && bootstrap && (
        <TemplatesAndQuestionnaireTab
          data={bootstrap}
          onApplyTemplate={handleApplyTemplate}
          onApplyQuestionnaireLines={({ template, lines: qLines, variables: qVars, answers: qAns }) => {
            setEditingId(null)
            setEditingCode(null)
            setTemplateId(template.id)
            setTitle(`${template.name} — Anket Hesabı`)
            setPricingModel((template.pricingModel as PricingModelType) || "mixed")
            setCurrency(template.currency || "TRY")
            setLines(qLines)
            setCustomVariables(qVars)
            setQuestionnaireAnswers(qAns)
            setActiveTab("calculator")
          }}
          onRefresh={() => loadBootstrap(false)}
        />
      )}

      {/* ── SEKME 3: FORMÜL, DEĞİŞKEN VE KURALLAR ── */}
      {activeTab === "rules_formulas" && bootstrap && (
        <RulesAndVariablesTab data={bootstrap} onRefresh={() => loadBootstrap(false)} />
      )}

      {/* ── SEKME 4: AYARLAR ── */}
      {activeTab === "settings" && bootstrap && (
        <SettingsTab data={bootstrap} onRefresh={() => loadBootstrap(false)} />
      )}

      {/* ── SEKME 5: KAYITLI HESAPLAMALAR & KLASİK V1 ── */}
      {activeTab === "history" && bootstrap && (
        <HistoryAndLegacyTab
          capabilities={bootstrap.capabilities}
          onOpenV2Calculation={handleOpenSavedV2}
          refreshTrigger={historyRefreshKey}
        />
      )}

      {/* ── BAĞLI TAKVİM ETKİNLİKLERİ ── */}
      <div className="mt-4">
        <RecordEventsPanel
          recordType="calculation"
          recordId={editingId || undefined}
          recordTitle={title}
          compact
        />
      </div>
    </div>
  )
}
