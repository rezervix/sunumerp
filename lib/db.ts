import { PrismaClient } from "@prisma/client"
import fs from "fs"
import path from "path"
import { isDemoEnvironment } from "@/lib/config/production-feature-flags"

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

const rawPrisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["query"],
  })

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = rawPrisma

// Start the Content Cron Service automatically on boot (unless CLI script explicitly opts out)
if (process.env.SUNUM_DISABLE_CRON !== "1") {
  import("@/lib/services/cronService").catch((err) => {
    console.error("Content Cron Service startup failed:", err)
  })
}

// ═══════════════════════════════════════════════════════════════════════════════
// DEVRESILIENCE: YEREL HAFİF VERİTABANI VE İLİŞKİ SİMÜLATÖRÜ (JSON DB FALLBACK)
// ═══════════════════════════════════════════════════════════════════════════════

const JSON_DB_PATH = path.join(process.cwd(), "storage", "ajans-kutuphanesi", ".local-db.json")

interface JsonDbData {
  libraryFile: any[]
  libraryFolder: any[]
  libraryFilePermission: any[]
  libraryConversionJob: any[]
  libraryActivityLog: any[]
  libraryUploadChunk: any[]
  contentStore: any[]
  niche: any[]
  userBranchRole: any[]
  user: any[]
  role: any[]
  userSession: any[]
  passwordResetLog: any[]
  module: any[]
  customer: any[]
  project: any[]
  lead: any[]
  order: any[]
  file: any[]
  reminder: any[]
  product: any[]
  branchPrice: any[]
  stockRequest: any[]
  cargoTracking: any[]
  message: any[]
  announcement: any[]
  auditLog: any[]
  todo: any[]
  note: any[]
  calculationHistory: any[]
  notification: any[]
  finance: any[]
  customerNote: any[]
  customerChat: any[]
  customerDocument: any[]
  customerTask: any[]
  taskStatusHistory: any[]
  contentCalendar: any[]
  customerContact: any[]
  candidate: any[]
  candidateDocument: any[]
  candidateChat: any[]
  appointment: any[]
  branch: any[]
  contentItem: any[]
  productionShoot: any[]
  contentMedia: any[]
  contentStatusHistory: any[]
  contentChatLink: any[]
  revisionRequest: any[]
  internalTask: any[]
  internalTaskStatusLog: any[]
  activeTask: any[]
  eodReport: any[]
  eodReportAuditLog: any[]
  supportTicket: any[]
  supportTicketAttachment: any[]
  faq: any[]
  // ── WhatsApp Chat Models ────────────────────────────
  chatConversation: any[]
  chatParticipant: any[]
  messageReaction: any[]
  messageReadReceipt: any[]
  messageMention: any[]
  pinnedMessage: any[]
  voiceMessage: any[]
  messageForward: any[]
  messageStar: any[]
  chatMuteSettings: any[]
  userPresence: any[]
  userBlock: any[]
  broadcastList: any[]
  broadcastListMember: any[]
  chatWallpaper: any[]
  // ── WhatsApp AI Agent Tables ─────────────────────
  aiKnowledgeChunk: any[]
  aiConversationMemory: any[]
  aiAgentLog: any[]
  trashItem: any[]
  // ── Faz 1–6: Stok, WMS, Satın Alma, Omnichannel, AI & Ekosistem ──
  warehouse: any[]
  inventoryItem: any[]
  stockBalance: any[]
  unitConversion: any[]
  alternativeProduct: any[]
  lotSerialRecord: any[]
  traceabilityLog: any[]
  bomHeader: any[]
  bomComponent: any[]
  costLayer: any[]
  stockMovement: any[]
  warehouseZone: any[]
  storageBin: any[]
  locationDirective: any[]
  wmsTask: any[]
  wmsTaskLine: any[]
  warehouseTransferOrder: any[]
  licensePlate: any[]
  inventoryCountSession: any[]
  inventoryCountLine: any[]
  wmsOfflineSyncLog: any[]
  supplier: any[]
  reorderPolicy: any[]
  lowStockAlert: any[]
  purchaseRequisition: any[]
  consignmentStock: any[]
  salesChannel: any[]
  omnichannelOrder: any[]
  returnRmaRecord: any[]
  logisticsAdapterConfig: any[]
  eDocumentRecord: any[]
  demandForecastRecord: any[]
  aiNarrativeReport: any[]
  inventoryApiKey: any[]
  inventoryWebhook: any[]
  marketplacePlugin: any[]
  erpMigrationJob: any[]
  transferOrderLine: any[]
  purchaseRequisitionLine: any[]
  orderShipmentLine: any[]
  licensePlateContent: any[]
  // ── Üretim Modülleri: Ana Veriler ve 1-1 Stok Üretim Profili ──
  uretimWorkCalendar?: any[]
  uretimShift?: any[]
  uretimCalendarHoliday?: any[]
  uretimWorkCenter?: any[]
  uretimCalendarException?: any[]
  uretimMachineAsset?: any[]
  uretimParameters?: any[]
  uretimItemProfile?: any[]
  // ── Üretim Modülleri: Faz 3 BOM & Rotalar ──
  uretimBomHeader?: any[]
  uretimBomItem?: any[]
  uretimBomSubstitute?: any[]
  uretimBomRevisionLog?: any[]
  uretimRoutingHeader?: any[]
  uretimOperation?: any[]
  uretimOperationAlternativeWorkCenter?: any[]
  uretimOperationMaterial?: any[]
  // ── Üretim Modülleri: Faz 4 MRP & MPS ──
  uretimMpsPlan?: any[]
  uretimMpsPlanItem?: any[]
  uretimMrpRun?: any[]
  uretimMrpPlannedOrder?: any[]
  uretimMrpActionMessage?: any[]
  // ── Üretim Modülleri: Faz 5 İş Emri & Atölye İcra ──
  uretimWorkOrder?: any[]
  uretimWorkOrderOperation?: any[]
  uretimWorkOrderMaterial?: any[]
  uretimWorkOrderLabor?: any[]
  uretimWorkOrderStoppage?: any[]
  uretimIotStaging?: any[]
  // ── Üretim Modülleri: Faz 6 Kapasite Planlama & Çizelgeleme ──
  uretimCapacityPlan?: any[]
  uretimCapacityPlanItem?: any[]
  uretimScheduledTask?: any[]
  uretimCapacityAlert?: any[]
  uretimCtpSimulation?: any[]
  uretimOperationTimeVariance?: any[]
  // ── Üretim Modülleri: Faz 7 Kalite Kontrol & Muayene ──
  uretimQualityCalibration?: any[]
  uretimQualityPlan?: any[]
  uretimQualityPlanItem?: any[]
  uretimQualityInspection?: any[]
  uretimQualityInspectionResult?: any[]
  uretimQualityNcr?: any[]
  // ── Üretim Modülleri: Faz 8 Ekipman & Bakım Yönetimi ──
  uretimMachineSparePart?: any[]
  uretimMaintenancePlan?: any[]
  uretimMaintenancePlanChecklist?: any[]
  uretimMaintenanceWorkOrder?: any[]
  uretimMaintenanceWorkOrderSparePart?: any[]
  uretimMaintenanceChecklistResult?: any[]
  uretimMaintenanceConditionReading?: any[]
  // ── Üretim Modülleri: Faz 9 Entegrasyon, Bildirim & Dashboard ──
  uretimNotificationRule?: any[]
  uretimNotificationPreference?: any[]
  // ── Lojistik & Depo Modülleri (Faz 2–8 additive koleksiyonları) ──
  lojistikTelemetryLog?: any[]
  lojistikStockReservation?: any[]
  lojistikCrossDockOrder?: any[]
  lojistikKitOrder?: any[]
  lojistikKitOrderComponent?: any[]
  lojistikRfidTagEvent?: any[]
  lojistikSupplierItemLink?: any[]
  lojistikSupplierDocument?: any[]
  lojistikRfq?: any[]
  lojistikRfqItem?: any[]
  lojistikRfqQuote?: any[]
  lojistikRfqQuoteLine?: any[]
  lojistikPurchaseOrder?: any[]
  lojistikPurchaseOrderLine?: any[]
  lojistikPoApprovalStep?: any[]
  lojistikSupplierAsn?: any[]
  lojistikSupplierAsnLine?: any[]
  lojistikSupplierScoreConfig?: any[]
  lojistikSupplierScoreSnapshot?: any[]
  lojistikSupplierPortalInvite?: any[]
  lojistikRmaLine?: any[]
  lojistikRmaEventLog?: any[]
  lojistikRmaCreditNote?: any[]
  lojistikReturnPolicy?: any[]
  lojistikRmaWebhookLog?: any[]
  lojistikVehicle?: any[]
  lojistikVehicleLease?: any[]
  lojistikDriver?: any[]
  lojistikVehicleDocument?: any[]
  lojistikTrafficPenalty?: any[]
  lojistikVehicleMaintenancePlan?: any[]
  lojistikVehicleMaintenanceWorkOrder?: any[]
  lojistikVehicleMaintenanceSparePart?: any[]
  lojistikVehicleMaintenanceChecklistResult?: any[]
  lojistikVehicleFaultLog?: any[]
  lojistikVehicleTire?: any[]
  lojistikFuelLog?: any[]
  lojistikCo2EmissionFactor?: any[]
  lojistikTelematicConnection?: any[]
  lojistikVehicleTelematicMap?: any[]
  lojistikTelemetryEvent?: any[]
  lojistikTelematicErrorLog?: any[]
  lojistikShipmentTrip?: any[]
  lojistikShipmentStop?: any[]
  lojistikDeliveryProof?: any[]
  lojistikRouteOptimizationJob?: any[]
  lojistikTrackingEvent?: any[]
  // ── Turizm, Rent-a-Car, Otel PMS & B2B Partner Modülleri (Faz 1 & Faz 2 additive koleksiyonları) ──
  turizmPartnerCompany?: any[]
  turizmPartnership?: any[]
  turizmSharedResource?: any[]
  turizmCrossReservation?: any[]
  turizmRentVehicleClass?: any[]
  turizmRentTariff?: any[]
  turizmRentExtraService?: any[]
  turizmRentPolicyConfig?: any[]
  turizmRentReservation?: any[]
  turizmRentConflictAttemptLog?: any[]
  turizmRentContract?: any[]
  turizmRentInspectionForm?: any[]
  turizmRentDepositAndCharge?: any[]
  turizmRentTollPassLog?: any[]
  turizmRentKabisRecord?: any[]
  // ── Turizm Faz 3: Otel Yönetimi (Mini PMS) additive koleksiyonları ──
  turizmHotelRoomType?: any[]
  turizmHotelRoom?: any[]
  turizmHotelTariff?: any[]
  turizmHotelPolicyConfig?: any[]
  turizmHotelAllotment?: any[]
  turizmHotelReservation?: any[]
  turizmHotelConflictAttemptLog?: any[]
  turizmHotelFolioItem?: any[]
  turizmHotelHousekeepingTask?: any[]
  turizmHotelKbsRecord?: any[]
  // ── Turizm Faz 4: Tur Operatörlüğü additive koleksiyonları ──
  turizmTourGuide?: any[]
  turizmTourAgency?: any[]
  turizmTourSeatLayout?: any[]
  turizmTourPackage?: any[]
  turizmTourPickupStop?: any[]
  turizmTourBooking?: any[]
  turizmTourPassenger?: any[]
  turizmTourExpenseItem?: any[]
  turizmTourConflictLog?: any[]
  turizmTourFieldLog?: any[]
  // ── Turizm Faz 5: B2B Partner Ağı additive koleksiyonları ──
  turizmPartnershipHistoryLog?: any[]
  turizmPartnerSettlement?: any[]
  turizmPartnerLedgerEntry?: any[]
  turizmPartnerMessage?: any[]
  turizmPartnerConflictLog?: any[]
  // ── Notlar ve Yapılacaklar Faz 1: Ortak Temel koleksiyonları ──
  noteFolder?: any[]
  noteTemplate?: any[]
  noteVersion?: any[]
  noteAttachment?: any[]
  noteShare?: any[]
  tag?: any[]
  tagLink?: any[]
  follow?: any[]
  mention?: any[]
  activityEvent?: any[]
  taskStatusConfig?: any[]
  taskChecklist?: any[]
  checklistItem?: any[]
  taskDependency?: any[]
  taskComment?: any[]
  noteWorkspaceConfig?: any[]
  taskSavedView?: any[]
  taskAutomationRule?: any[]
  taskAutomationRunLog?: any[]
  taskTimeEntry?: any[]
  taskAnalyticsConfig?: any[]
  userNotesTasksPrefs?: any[]
  notesTasksAiConfig?: any[]
  notesTasksAiConsent?: any[]
  notesTasksAiUsageLog?: any[]
  notesTasksAiDemoOutput?: any[]
  // ── Hesaplama ve Teklif Motoru v2 (Parça 1 — Additive) ──
  calcEngineSetting?: any[]
  pricingModelConfig?: any[]
  priceTier?: any[]
  rateCard?: any[]
  unitOfMeasure?: any[]
  unitOfMeasureConversion?: any[]
  bundle?: any[]
  bundleItem?: any[]
  subscriptionPlan?: any[]
  costComponent?: any[]
  taxRate?: any[]
  withholdingRate?: any[]
  exchangeRate?: any[]
  calcVariable?: any[]
  pricingRule?: any[]
  templateCategory?: any[]
  calcTemplate?: any[]
  questionnaireForm?: any[]
  question?: any[]
  calcLine?: any[]
  // ── Hesaplama ve Teklif Motoru v2 (Parça 2 — Additive) ──
  quoteScenario?: any[]
  quoteTermsTemplate?: any[]
  quoteApprovalRequest?: any[]
  quoteShareToken?: any[]
  quoteCustomerResponse?: any[]
  quotePdfArchive?: any[]
  quoteConversionLog?: any[]
  subscriptionBillingSchedule?: any[]
  quoteActivityLog?: any[]
  // ── Takvim Modülü Parça 1 (Additive) ──
  calendarCategory?: any[]
  calendarAttendee?: any[]
  calendarResource?: any[]
  calendarResourceBooking?: any[]
  calendarRecurrenceException?: any[]
  calendarWorkingHours?: any[]
  calendarHoliday?: any[]
  calendarFeedToken?: any[]
  calendarSavedFilter?: any[]
  // ── Takvim Modülü Parça 2 (Additive) ──
  calendarShare?: any[]
  calendarApprovalRule?: any[]
  calendarReminder?: any[]
  calendarReminderLog?: any[]
  calendarMeetingTemplate?: any[]
  calendarAgendaItem?: any[]
  calendarSyncConfig?: any[]
  calendarWebhookSubscription?: any[]
  calendarWebhookDeliveryLog?: any[]
  // ── Kurumsal Finans & Muhasebe Paketi (Additive) ──
  finCompany?: any[]
  finFiscalPeriod?: any[]
  finAccount?: any[]
  finJournalEntry?: any[]
  finJournalLine?: any[]
  finCurrentAccount?: any[]
  finCurrentAccountMovement?: any[]
  finCashBankAccount?: any[]
  finCashBankTransaction?: any[]
  finBankStatementLine?: any[]
  finBankMatchingRule?: any[]
  finPaymentOrder?: any[]
  finCashCount?: any[]
  finCheckNote?: any[]
  finLoan?: any[]
  finLoanInstallment?: any[]
  finInvoice?: any[]
  finBudget?: any[]
  finCostCenter?: any[]
  finCostAllocation?: any[]
  finFixedAsset?: any[]
  finReconciliation?: any[]
  finApprovalRule?: any[]
  finApprovalRequest?: any[]
  finAnomalyAlert?: any[]
  finSimulationScenario?: any[]
  finSmartDocument?: any[]
  finPersonnelExpense?: any[]
  finAuditChain?: any[]
  finTeamMetric?: any[]
  finRecurringSchedule?: any[]
  // ── Akıllı Beyaz Tahta & Zihin Haritası Modülü (Additive) ──
  board?: any[]
  boardMember?: any[]
  boardPermission?: any[]
  boardObject?: any[]
  boardConnection?: any[]
  boardFrame?: any[]
  boardLayer?: any[]
  boardComment?: any[]
  boardTag?: any[]
  boardTemplate?: any[]
  boardVersion?: any[]
  boardHistory?: any[]
  boardErpLink?: any[]
  boardAttachment?: any[]
  boardPresence?: any[]
  // ── Çoklu Arayüz Tasarım Sistemi (Kullanıcı Arayüz Tercihleri — Additive) ──
  userUiPreference?: any[]
}

const initialData: JsonDbData = {
  libraryFile: [],
  libraryFolder: [],
  libraryFilePermission: [],
  libraryConversionJob: [],
  libraryActivityLog: [],
  libraryUploadChunk: [],
  contentStore: [],
  niche: [],
  faq: [],
  customer: [],
  userSession: [],
  passwordResetLog: [],
  module: [],
  project: [],
  lead: [],
  order: [],
  file: [],
  reminder: [],
  product: [],
  branchPrice: [],
  stockRequest: [],
  cargoTracking: [],
  message: [],
  announcement: [],
  auditLog: [],
  todo: [],
  note: [],
  calculationHistory: [],
  notification: [],
  finance: [],
  customerNote: [],
  customerChat: [],
  customerDocument: [],
  customerTask: [],
  taskStatusHistory: [],
  contentCalendar: [],
  customerContact: [],
  candidate: [],
  candidateDocument: [],
  candidateChat: [],
  appointment: [],
  contentItem: [],
  productionShoot: [],
  contentMedia: [],
  contentStatusHistory: [],
  contentChatLink: [],
  revisionRequest: [],
  internalTask: [],
  internalTaskStatusLog: [],
  activeTask: [],
  eodReport: [],
  eodReportAuditLog: [],
  branch: [
    { id: "local-debug-branch", name: "Merkez Şube", code: "HQ", themeColor: "#3B82F6" }
  ],
  userBranchRole: [
    { id: "mock-ubr-1", userId: "local-debug-user", branchId: "local-debug-branch", roleId: "mock-role-id" }
  ],
  user: [
    { id: "local-debug-user", username: "cicekana.dev", fullName: "Test Geliştirici", email: "dev@cicekana.local", avatarUrl: null, isActive: true }
  ],
  role: [],
  // ── WhatsApp Chat Initial Datasets ──────────────────
  chatConversation: [],
  chatParticipant: [],
  messageReaction: [],
  messageReadReceipt: [],
  messageMention: [],
  pinnedMessage: [],
  voiceMessage: [],
  messageForward: [],
  messageStar: [],
  chatMuteSettings: [],
  userPresence: [],
  userBlock: [],
  broadcastList: [],
  broadcastListMember: [],
  chatWallpaper: [],
  supportTicket: [],
  supportTicketAttachment: [],
  trashItem: [],
  // ── WhatsApp AI Agent Initial Datasets ──────────────
  aiKnowledgeChunk: [],
  aiConversationMemory: [],
  aiAgentLog: [],
  // ── Faz 1–6: Stok, WMS, Satın Alma, Omnichannel, AI & Ekosistem ──
  warehouse: [],
  inventoryItem: [],
  stockBalance: [],
  unitConversion: [],
  alternativeProduct: [],
  lotSerialRecord: [],
  traceabilityLog: [],
  bomHeader: [],
  bomComponent: [],
  costLayer: [],
  stockMovement: [],
  warehouseZone: [],
  storageBin: [],
  locationDirective: [],
  wmsTask: [],
  wmsTaskLine: [],
  warehouseTransferOrder: [],
  licensePlate: [],
  inventoryCountSession: [],
  inventoryCountLine: [],
  wmsOfflineSyncLog: [],
  supplier: [],
  reorderPolicy: [],
  lowStockAlert: [],
  purchaseRequisition: [],
  consignmentStock: [],
  salesChannel: [],
  omnichannelOrder: [],
  returnRmaRecord: [],
  logisticsAdapterConfig: [],
  eDocumentRecord: [],
  demandForecastRecord: [],
  aiNarrativeReport: [],
  inventoryApiKey: [],
  inventoryWebhook: [],
  marketplacePlugin: [],
  erpMigrationJob: [],
  transferOrderLine: [],
  purchaseRequisitionLine: [],
  orderShipmentLine: [],
  licensePlateContent: [],
  lojistikTelemetryLog: [],
  lojistikStockReservation: [],
  lojistikCrossDockOrder: [],
  lojistikKitOrder: [],
  lojistikKitOrderComponent: [],
  lojistikRfidTagEvent: [],
  lojistikSupplierItemLink: [],
  lojistikSupplierDocument: [],
  lojistikRfq: [],
  lojistikRfqItem: [],
  lojistikRfqQuote: [],
  lojistikRfqQuoteLine: [],
  lojistikPurchaseOrder: [],
  lojistikPurchaseOrderLine: [],
  lojistikPoApprovalStep: [],
  lojistikSupplierAsn: [],
  lojistikSupplierAsnLine: [],
  lojistikSupplierScoreConfig: [],
  lojistikSupplierScoreSnapshot: [],
  lojistikSupplierPortalInvite: [],
  lojistikRmaLine: [],
  lojistikRmaEventLog: [],
  lojistikRmaCreditNote: [],
  lojistikReturnPolicy: [],
  lojistikRmaWebhookLog: [],
  lojistikVehicle: [],
  lojistikVehicleLease: [],
  lojistikDriver: [],
  lojistikVehicleDocument: [],
  lojistikTrafficPenalty: [],
  lojistikVehicleMaintenancePlan: [],
  lojistikVehicleMaintenanceWorkOrder: [],
  lojistikVehicleMaintenanceSparePart: [],
  lojistikVehicleMaintenanceChecklistResult: [],
  lojistikVehicleFaultLog: [],
  lojistikVehicleTire: [],
  lojistikFuelLog: [],
  lojistikCo2EmissionFactor: [],
  lojistikTelematicConnection: [],
  lojistikVehicleTelematicMap: [],
  lojistikTelemetryEvent: [],
  lojistikTelematicErrorLog: [],
  turizmPartnerCompany: [],
  turizmPartnership: [],
  turizmSharedResource: [],
  turizmCrossReservation: [],
  turizmRentVehicleClass: [],
  turizmRentTariff: [],
  turizmRentExtraService: [],
  turizmRentPolicyConfig: [],
  turizmRentReservation: [],
  turizmRentConflictAttemptLog: [],
  turizmRentContract: [],
  turizmRentInspectionForm: [],
  turizmRentDepositAndCharge: [],
  turizmRentTollPassLog: [],
  turizmRentKabisRecord: [],
  turizmHotelRoomType: [],
  turizmHotelRoom: [],
  turizmHotelTariff: [],
  turizmHotelPolicyConfig: [],
  turizmHotelAllotment: [],
  turizmHotelReservation: [],
  turizmHotelConflictAttemptLog: [],
  turizmHotelFolioItem: [],
  turizmHotelHousekeepingTask: [],
  turizmHotelKbsRecord: [],
  turizmTourGuide: [],
  turizmTourAgency: [],
  turizmTourSeatLayout: [],
  turizmTourPackage: [],
  turizmTourPickupStop: [],
  turizmTourBooking: [],
  turizmTourPassenger: [],
  turizmTourExpenseItem: [],
  turizmTourConflictLog: [],
  turizmTourFieldLog: [],
  turizmPartnershipHistoryLog: [],
  turizmPartnerSettlement: [],
  turizmPartnerLedgerEntry: [],
  turizmPartnerMessage: [],
  turizmPartnerConflictLog: [],
  noteFolder: [],
  noteTemplate: [],
  noteVersion: [],
  noteAttachment: [],
  noteShare: [],
  tag: [],
  tagLink: [],
  follow: [],
  mention: [],
  activityEvent: [],
  taskStatusConfig: [],
  taskChecklist: [],
  checklistItem: [],
  taskDependency: [],
  taskComment: [],
  noteWorkspaceConfig: [],
  taskSavedView: [],
  taskAutomationRule: [],
  taskAutomationRunLog: [],
  taskTimeEntry: [],
  taskAnalyticsConfig: [],
  userNotesTasksPrefs: [],
  notesTasksAiConfig: [],
  notesTasksAiConsent: [],
  notesTasksAiUsageLog: [],
  notesTasksAiDemoOutput: [],
  // ── Hesaplama ve Teklif Motoru v2 (Parça 1 — Additive) ──
  calcEngineSetting: [],
  pricingModelConfig: [],
  priceTier: [],
  rateCard: [],
  unitOfMeasure: [],
  unitOfMeasureConversion: [],
  bundle: [],
  bundleItem: [],
  subscriptionPlan: [],
  costComponent: [],
  taxRate: [],
  withholdingRate: [],
  exchangeRate: [],
  calcVariable: [],
  pricingRule: [],
  templateCategory: [],
  calcTemplate: [],
  questionnaireForm: [],
  question: [],
  calcLine: [],
  // ── Hesaplama ve Teklif Motoru v2 (Parça 2 — Additive) ──
  quoteScenario: [],
  quoteTermsTemplate: [],
  quoteApprovalRequest: [],
  quoteShareToken: [],
  quoteCustomerResponse: [],
  quotePdfArchive: [],
  quoteConversionLog: [],
  subscriptionBillingSchedule: [],
  quoteActivityLog: [],
  // ── Takvim Modülü Parça 1 (Additive) ──
  calendarCategory: [],
  calendarAttendee: [],
  calendarResource: [],
  calendarResourceBooking: [],
  calendarRecurrenceException: [],
  calendarWorkingHours: [],
  calendarHoliday: [],
  calendarFeedToken: [],
  calendarSavedFilter: [],
  // ── Takvim Modülü Parça 2 (Additive) ──
  calendarShare: [],
  calendarApprovalRule: [],
  calendarReminder: [],
  calendarReminderLog: [],
  calendarMeetingTemplate: [],
  calendarAgendaItem: [],
  calendarSyncConfig: [],
  calendarWebhookSubscription: [],
  calendarWebhookDeliveryLog: [],
  // ── Kurumsal Finans & Muhasebe Paketi (Additive) ──
  finCompany: [],
  finFiscalPeriod: [],
  finAccount: [],
  finJournalEntry: [],
  finJournalLine: [],
  finCurrentAccount: [],
  finCurrentAccountMovement: [],
  finCashBankAccount: [],
  finCashBankTransaction: [],
  finBankStatementLine: [],
  finBankMatchingRule: [],
  finPaymentOrder: [],
  finCashCount: [],
  finCheckNote: [],
  finLoan: [],
  finLoanInstallment: [],
  finInvoice: [],
  finBudget: [],
  finCostCenter: [],
  finCostAllocation: [],
  finFixedAsset: [],
  finReconciliation: [],
  finApprovalRule: [],
  finApprovalRequest: [],
  finAnomalyAlert: [],
  finSimulationScenario: [],
  finSmartDocument: [],
  finPersonnelExpense: [],
  finAuditChain: [],
  finTeamMetric: [],
  finRecurringSchedule: [],
  // ── Akıllı Beyaz Tahta & Zihin Haritası Modülü (Additive) ──
  board: [],
  boardMember: [],
  boardPermission: [],
  boardObject: [],
  boardConnection: [],
  boardFrame: [],
  boardLayer: [],
  boardComment: [],
  boardTag: [],
  boardTemplate: [],
  boardVersion: [],
  boardHistory: [],
  boardErpLink: [],
  boardAttachment: [],
  boardPresence: [],
  // ── Çoklu Arayüz Tasarım Sistemi (Additive) ──
  userUiPreference: []
}

const globalForJsonDb = globalThis as unknown as {
  __sunumEphemeralJsonDb?: JsonDbData
  __sunumReadOnlyFs?: boolean
}

function isReadOnlyFsError(err: any): boolean {
  const code = err?.code
  return code === "EROFS" || code === "EACCES" || code === "EPERM"
}

// JSON DB Yardımcıları (Vercel salt-okunur dosya sistemi için bellek içi fallback destekli)
function readJsonDb(): JsonDbData {
  if (globalForJsonDb.__sunumReadOnlyFs && globalForJsonDb.__sunumEphemeralJsonDb) {
    return globalForJsonDb.__sunumEphemeralJsonDb
  }
  try {
    if (!fs.existsSync(JSON_DB_PATH)) {
      try {
        fs.mkdirSync(path.dirname(JSON_DB_PATH), { recursive: true })
        fs.writeFileSync(JSON_DB_PATH, JSON.stringify(initialData, null, 2), "utf8")
      } catch (writeErr: any) {
        if (isReadOnlyFsError(writeErr)) {
          globalForJsonDb.__sunumReadOnlyFs = true
          globalForJsonDb.__sunumEphemeralJsonDb = JSON.parse(JSON.stringify(initialData))
          return globalForJsonDb.__sunumEphemeralJsonDb!
        }
      }
      return initialData
    }
    const content = fs.readFileSync(JSON_DB_PATH, "utf8")
    const parsed = JSON.parse(content)
    let changed = false
    for (const key in initialData) {
      if (!(key in parsed)) {
        parsed[key] = (initialData as any)[key]
        changed = true
      }
    }
    if (changed && !globalForJsonDb.__sunumReadOnlyFs) {
      writeJsonDb(parsed)
    }
    return parsed
  } catch (err) {
    console.error("[DEVRESILIENCE] JSON DB okuma hatası, varsayılan veri dönüyor:", err)
    return globalForJsonDb.__sunumEphemeralJsonDb ?? initialData
  }
}

function writeJsonDb(data: JsonDbData) {
  if (globalForJsonDb.__sunumReadOnlyFs) {
    globalForJsonDb.__sunumEphemeralJsonDb = data
    return
  }
  try {
    fs.mkdirSync(path.dirname(JSON_DB_PATH), { recursive: true })
    fs.writeFileSync(JSON_DB_PATH, JSON.stringify(data, null, 2), "utf8")
  } catch (err: any) {
    if (isReadOnlyFsError(err)) {
      globalForJsonDb.__sunumReadOnlyFs = true
      globalForJsonDb.__sunumEphemeralJsonDb = data
      console.warn("[DEVRESILIENCE] Salt-okunur dosya sistemi tespit edildi; demo değişiklikleri oturum belleğinde tutuluyor.")
      return
    }
    console.error("[DEVRESILIENCE] JSON DB yazma hatası:", err)
  }
}

// Prisma metodlarını simüle eden nesne
class ModelSimulate {
  constructor(private modelName: keyof JsonDbData) { }

  private isLazyModuleCollection(): boolean {
    const name = String(this.modelName)
    return name.startsWith("uretim") || name.startsWith("lojistik") || name.startsWith("turizm")
  }

  private getCollection(): any[] {
    const db = readJsonDb()
    if (!db[this.modelName]) {
      if (this.isLazyModuleCollection()) {
        return []
      }
      db[this.modelName] = []
      writeJsonDb(db)
    }
    return db[this.modelName] as any[]
  }

  private saveCollection(collection: any[]) {
    const db = readJsonDb()
    if (this.isLazyModuleCollection() && collection.length === 0 && !(this.modelName in initialData)) {
      delete db[this.modelName]
    } else {
      db[this.modelName] = collection
    }
    writeJsonDb(db)
  }

  private filterByWhere(items: any[], where: any): any[] {
    if (!where) return items
    return items.filter((item) => {
      // Prisma OR koşulu kontrolü
      if (where.OR && Array.isArray(where.OR)) {
        const passesOr = where.OR.some((subWhere: any) => this.filterByWhere([item], subWhere).length > 0)
        if (!passesOr) return false
      }

      // Prisma AND koşulu kontrolü
      if (where.AND && Array.isArray(where.AND)) {
        const passesAnd = where.AND.every((subWhere: any) => this.filterByWhere([item], subWhere).length > 0)
        if (!passesAnd) return false
      }

      for (const [key, value] of Object.entries(where)) {
        if (value === undefined || key === "OR" || key === "AND") continue

        // nested objects like { in: [...] }, { contains: "text" }, { gte/lte }, veya bileşik anahtar { itemId, warehouseId, storageBinId }
        if (value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Date)) {
          const valObj = value as any
          if ("in" in valObj) {
            if (!Array.isArray(valObj.in)) return false
            if (!valObj.in.includes(item[key])) return false
            continue
          }
          if ("not" in valObj) {
            if (item[key] === valObj.not) return false
            continue
          }
          if ("contains" in valObj) {
            const query = String(valObj.contains).toLowerCase()
            const itemVal = String(item[key] ?? "").toLowerCase()
            if (!itemVal.includes(query)) return false
            continue
          }
          if ("startsWith" in valObj) {
            const query = String(valObj.startsWith).toLowerCase()
            const itemVal = String(item[key] ?? "").toLowerCase()
            if (!itemVal.startsWith(query)) return false
            continue
          }
          if ("gte" in valObj) {
            if (item[key] < valObj.gte) return false
            continue
          }
          if ("lte" in valObj) {
            if (item[key] > valObj.lte) return false
            continue
          }
          if ("gt" in valObj) {
            if (item[key] <= valObj.gt) return false
            continue
          }
          if ("lt" in valObj) {
            if (item[key] >= valObj.lt) return false
            continue
          }

          // Bileşik anahtar eşleşmesi kontrolü (Örn: itemId_warehouseId_storageBinId)
          let isCompoundMatch = true
          let hasCompoundKeys = false
          for (const [subKey, subVal] of Object.entries(valObj)) {
            if (subKey in item || subKey === "storageBinId" || subKey === "warehouseId" || subKey === "itemId") {
              hasCompoundKeys = true
              const actualVal = item[subKey] === undefined ? null : item[subKey]
              const expectedVal = subVal === undefined ? null : subVal
              if (actualVal !== expectedVal) {
                isCompoundMatch = false
                break
              }
            }
          }
          if (hasCompoundKeys) {
            if (!isCompoundMatch) return false
            continue
          }
        }

        // Normal eşleşme (Prisma'da NULL ile undefined yerel JSON eşleşmesini düzeltmek için)
        let itemVal = item[key]
        if (key === "isActive" && (itemVal === undefined || itemVal === null)) {
          itemVal = true
        } else if (typeof value === "boolean" && (itemVal === undefined || itemVal === null)) {
          itemVal = false
        } else if (itemVal === undefined) {
          itemVal = null
        }

        const queryVal = value === undefined ? null : value
        if (itemVal !== queryVal) return false
      }
      return true
    })
  }

  private enrichItem(item: any, include: any, preloadedDb?: JsonDbData): any {
    const db = preloadedDb ?? readJsonDb()
    const enriched = { ...item }

    // Dinamik _count hesaplamaları
    const fileVersions = db.libraryFile.filter((f) => f.parentFileId === item.id).length
    const derivedFiles = db.libraryFile.filter((f) => f.derivedFromFileId === item.id).length
    const filesCount = db.libraryFile.filter((f) => f.folderId === item.id).length
    const childFoldersCount = db.libraryFolder.filter((f) => f.parentFolderId === item.id).length

    enriched._count = {
      fileVersions,
      derivedFiles,
      files: filesCount,
      childFolders: childFoldersCount,
    }

    // İlişki dahil etme (include) simülasyonu
    if (include) {
      if (include.uploadedBy || include.user) {
        enriched.uploadedBy = db.user[0] ?? { fullName: "Test Geliştirici" }
        enriched.user = db.user[0] ?? { fullName: "Test Geliştirici" }
      }
      if (include.folder) {
        enriched.folder = db.libraryFolder.find((f) => f.id === item.folderId) ?? null
      }
      if (include.file && item.fileId) {
        enriched.file = db.libraryFile.find((f) => f.id === item.fileId)
      }
      if (include.fileVersions) {
        enriched.fileVersions = db.libraryFile.filter((f) => f.parentFileId === item.id)
      }
      if (include.derivedFiles) {
        enriched.derivedFiles = db.libraryFile.filter((f) => f.derivedFromFileId === item.id)
      }
    }

    if (this.modelName === "contentStore" && include) {
      if (include.niche) {
        enriched.niche = db.niche.find((n: any) => n.id === item.nicheId) ?? { id: item.nicheId, name: "Genel" }
      }
      if (include.uploadedBy) {
        enriched.uploadedBy = db.user[0] ?? { fullName: "Test Geliştirici" }
      }
    }

    if (this.modelName === "user" && include) {
      if (include.branches) {
        const ubrs = (db.userBranchRole || []).filter((ubr: any) => ubr.userId === item.id)
        enriched.branches = ubrs.map((ubr: any) => {
          const br = (db.branch || []).find((b: any) => b.id === ubr.branchId)
          const matchedRole = (db.role || []).find((r: any) => r.id === ubr.roleId)
          const roleName = matchedRole?.name ?? (ubr.roleId === "mock-role-id" ? "Super Admin" : "Personel")
          return {
            ...ubr,
            branch: br ?? { id: ubr.branchId, name: "Şube", themeColor: "#3B82F6" },
            role: matchedRole ?? { id: ubr.roleId, name: roleName, permissions: "{}" }
          }
        })
      }
    }

    if (this.modelName === "userBranchRole" && include) {
      if (include.role) {
        enriched.role = (db.role || []).find((r: any) => r.id === item.roleId) ?? null
      }
      if (include.branch) {
        enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
      }
      if (include.user) {
        enriched.user = (db.user || []).find((u: any) => u.id === item.userId) ?? null
      }
    }

    if (this.modelName === "contentItem" && include) {
      if (include.branch) {
        enriched.branch = db.branch.find((b: any) => b.id === item.branchId) ?? { id: item.branchId, name: "Merkez Şube", themeColor: "#3B82F6" }
      }
      if (include.shoot) {
        enriched.shoot = item.shootId ? (db.productionShoot.find((s: any) => s.id === item.shootId) ?? null) : null
      }
      if (include.media) {
        enriched.media = db.contentMedia.filter((m: any) => m.contentItemId === item.id)
      }
      if (include.statusHistory) {
        enriched.statusHistory = db.contentStatusHistory.filter((h: any) => h.entityId === item.id && h.entityType === "content_item")
      }
      if (include.chatLinks) {
        enriched.chatLinks = db.contentChatLink.filter((c: any) => c.contentItemId === item.id)
      }
      if (include.revisions) {
        enriched.revisions = db.revisionRequest.filter((r: any) => r.contentItemId === item.id)
      }
    }

    if (this.modelName === "revisionRequest" && include) {
      if (include.createdBy) {
        enriched.createdBy = db.user.find((u: any) => u.id === item.createdById) ?? db.user[0] ?? { id: item.createdById, fullName: "Test Geliştirici" }
      }
      if (include.completedBy) {
        enriched.completedBy = item.completedById ? (db.user.find((u: any) => u.id === item.completedById) ?? null) : null
      }
    }

    if (this.modelName === "internalTask" && include) {
      if (include.assignee) {
        enriched.assignee = db.user.find((u: any) => u.id === item.assigneeId) ?? db.user[0]
      }
      if (include.assigner) {
        enriched.assigner = db.user.find((u: any) => u.id === item.assignerId) ?? db.user[0]
      }
      if (include.branch) {
        enriched.branch = db.branch.find((b: any) => b.id === item.branchId) ?? null
      }
    }

    if (this.modelName === "eodReport" && include) {
      if (include.user) {
        enriched.user = db.user.find((u: any) => u.id === item.userId) ?? db.user[0]
      }
      if (include.auditLogs) {
        enriched.auditLogs = db.eodReportAuditLog.filter((l: any) => l.reportId === item.id)
      }
    }

    if (this.modelName === "eodReportAuditLog" && include) {
      if (include.report) {
        enriched.report = db.eodReport.find((r: any) => r.id === item.reportId) ?? null
      }
    }

    if (this.modelName === "activeTask" && include) {
      if (include.user) {
        enriched.user = db.user.find((u: any) => u.id === item.userId) ?? db.user[0]
      }
      if (include.task) {
        enriched.task = (db.internalTask || []).find((t: any) => t.id === item.taskId) ?? null
      }
    }

    if (this.modelName === "internalTaskStatusLog" && include) {
      if (include.user) {
        enriched.user = db.user.find((u: any) => u.id === item.userId) ?? db.user[0]
      }
      if (include.task) {
        enriched.task = (db.internalTask || []).find((t: any) => t.id === item.taskId) ?? null
      }
    }

    if (this.modelName === "supportTicket" && include) {
      if (include.reporter) {
        enriched.reporter = db.user.find((u: any) => u.id === item.reporterUserId) ?? db.user[0] ?? { id: item.reporterUserId, fullName: "Test Kullanıcı" }
      }
      if (include.assignedUser) {
        enriched.assignedUser = item.assignedTo ? (db.user.find((u: any) => u.id === item.assignedTo) ?? null) : null
      }
      if (include.attachments) {
        enriched.attachments = db.supportTicketAttachment.filter((a: any) => a.ticketId === item.id)
      }
    }

    if (this.modelName === "supportTicketAttachment" && include) {
      if (include.ticket) {
        enriched.ticket = db.supportTicket.find((t: any) => t.id === item.ticketId) ?? null
      }
    }

    if (this.modelName === "customer" && include) {
      if (include.branch) enriched.branch = db.branch.find((b: any) => b.id === item.branchId) ?? null
      if (include.notes) enriched.notes = (db.customerNote || []).filter((n: any) => n.customerId === item.id)
      if (include.chats) enriched.chats = (db.customerChat || []).filter((c: any) => c.customerId === item.id)
      if (include.documents) enriched.documents = (db.customerDocument || []).filter((d: any) => d.customerId === item.id)
      if (include.tasks) enriched.tasks = (db.customerTask || []).filter((t: any) => t.customerId === item.id)
      if (include.contacts) enriched.contacts = (db.customerContact || []).filter((c: any) => c.customerId === item.id)
      if (include.orders) enriched.orders = (db.order || []).filter((o: any) => o.customerId === item.id)
    }

    if (this.modelName === "order" && include) {
      if (include.customer) enriched.customer = (db.customer || []).find((c: any) => c.id === item.customerId) ?? null
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "lead" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
      if (include.createdBy) enriched.createdBy = (db.user || []).find((u: any) => u.id === item.createdById) ?? db.user[0] ?? null
    }

    if (this.modelName === "project" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "finance" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "cargoTracking" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "product" && include) {
      if (include.prices) {
        enriched.prices = (db.branchPrice || []).filter((bp: any) => bp.productId === item.id).map((bp: any) => ({
          ...bp,
          branch: (db.branch || []).find((b: any) => b.id === bp.branchId) ?? null
        }))
      }
      if (include.stockRequests) enriched.stockRequests = (db.stockRequest || []).filter((sr: any) => sr.productId === item.id)
    }

    if (this.modelName === "branchPrice" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
      if (include.product) enriched.product = (db.product || []).find((p: any) => p.id === item.productId) ?? null
    }

    if (this.modelName === "stockRequest" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
      if (include.product) enriched.product = (db.product || []).find((p: any) => p.id === item.productId) ?? null
    }

    if (this.modelName === "candidate" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
      if (include.documents) enriched.documents = (db.candidateDocument || []).filter((d: any) => d.candidateId === item.id)
      if (include.chats) enriched.chats = (db.candidateChat || []).filter((c: any) => c.candidateId === item.id)
    }

    if (this.modelName === "chatConversation" && include) {
      if (include.participants) {
        enriched.participants = (db.chatParticipant || []).filter((p: any) => p.conversationId === item.id).map((p: any) => ({
          ...p,
          user: (db.user || []).find((u: any) => u.id === p.userId) ?? { fullName: "Kullanıcı" }
        }))
      }
      if (include.messages) {
        const msgs = (db.message || []).filter((m: any) => m.conversationId === item.id && !m.isDeleted)
        enriched.messages = msgs.slice(-1).map((m: any) => ({
          ...m,
          fromUser: (db.user || []).find((u: any) => u.id === m.fromUserId) ?? { fullName: "Kullanıcı" },
          reactions: (db.messageReaction || []).filter((r: any) => r.messageId === m.id).map((r: any) => ({
            ...r,
            user: (db.user || []).find((u: any) => u.id === r.userId) ?? { fullName: "Kullanıcı" }
          })),
          readReceipts: (db.messageReadReceipt || []).filter((rr: any) => rr.messageId === m.id)
        }))
      }
      if (include.pinnedMessages) {
        enriched.pinnedMessages = (db.pinnedMessage || []).filter((pm: any) => pm.conversationId === item.id).map((pm: any) => ({
          ...pm,
          message: (db.message || []).find((m: any) => m.id === pm.messageId) ?? null
        }))
      }
      if (include.muteSettings) {
        enriched.muteSettings = (db.chatMuteSettings || []).filter((ms: any) => ms.conversationId === item.id)
      }
    }

    if (this.modelName === "message" && include) {
      if (include.fromUser) enriched.fromUser = (db.user || []).find((u: any) => u.id === item.fromUserId) ?? db.user[0] ?? { fullName: "Kullanıcı" }
      if (include.reactions) {
        enriched.reactions = (db.messageReaction || []).filter((r: any) => r.messageId === item.id).map((r: any) => ({
          ...r,
          user: (db.user || []).find((u: any) => u.id === r.userId) ?? { fullName: "Kullanıcı" }
        }))
      }
      if (include.readReceipts) enriched.readReceipts = (db.messageReadReceipt || []).filter((rr: any) => rr.messageId === item.id)
      if (include.replyToMessage && item.replyToMessageId) {
        enriched.replyToMessage = (db.message || []).find((m: any) => m.id === item.replyToMessageId) ?? null
      }
    }

    if (this.modelName === "trashItem" && include) {
      if (include.user) enriched.user = (db.user || []).find((u: any) => u.id === item.deletedByUserId) ?? db.user[0] ?? { fullName: item.deletedByFullName }
      if (include.branch) enriched.branch = item.branchId ? ((db.branch || []).find((b: any) => b.id === item.branchId) ?? null) : null
    }

    if (this.modelName === "todo" && include) {
      if (include.user) enriched.user = (db.user || []).find((u: any) => u.id === item.userId) ?? db.user[0]
    }

    if (this.modelName === "note" && include) {
      if (include.user) enriched.user = (db.user || []).find((u: any) => u.id === item.userId) ?? db.user[0]
    }

    if (this.modelName === "announcement" && include) {
      if (include.createdBy) enriched.createdBy = (db.user || []).find((u: any) => u.id === item.createdById) ?? db.user[0]
    }

    if (this.modelName === "appointment" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "reminder" && include) {
      if (include.branch) enriched.branch = (db.branch || []).find((b: any) => b.id === item.branchId) ?? null
    }

    if (this.modelName === "inventoryItem" && include) {
      if (include.variants) enriched.variants = (db.inventoryItem || []).filter((v: any) => v.parentItemId === item.id)
      if (include.parentItem && item.parentItemId) enriched.parentItem = (db.inventoryItem || []).find((p: any) => p.id === item.parentItemId) ?? null
      if (include.stockBalances) {
        enriched.stockBalances = (db.stockBalance || []).filter((sb: any) => sb.itemId === item.id).map((sb: any) => ({
          ...sb,
          warehouse: (db.warehouse || []).find((w: any) => w.id === sb.warehouseId) ?? null,
          storageBin: (db.storageBin || []).find((b: any) => b.id === sb.storageBinId) ?? null
        }))
      }
      if (include.unitConversions) enriched.unitConversions = (db.unitConversion || []).filter((u: any) => u.itemId === item.id)
      if (include.alternativesFrom) {
        enriched.alternativesFrom = (db.alternativeProduct || []).filter((a: any) => a.sourceItemId === item.id).map((a: any) => ({
          ...a,
          substituteItem: (db.inventoryItem || []).find((it: any) => it.id === a.substituteItemId) ?? null
        }))
      }
      if (include.lotSerials) enriched.lotSerials = (db.lotSerialRecord || []).filter((l: any) => l.itemId === item.id)
      if (include.costLayers) enriched.costLayers = (db.costLayer || []).filter((c: any) => c.itemId === item.id)
      if (include.bomHeaders) {
        enriched.bomHeaders = (db.bomHeader || []).filter((b: any) => b.finishedItemId === item.id).map((b: any) => ({
          ...b,
          components: (db.bomComponent || []).filter((c: any) => c.bomId === b.id).map((c: any) => ({
            ...c,
            componentItem: (db.inventoryItem || []).find((it: any) => it.id === c.componentItemId) ?? null
          }))
        }))
      }
      if (include.uretimProfile) {
        const prof = (db.uretimItemProfile || []).find((p: any) => p.itemId === item.id) ?? null
        enriched.uretimProfile = prof
          ? {
            ...prof,
            defaultBom: prof.defaultBomId ? ((db.bomHeader || []).find((b: any) => b.id === prof.defaultBomId) ?? null) : null,
            defaultWorkCenter: prof.defaultWorkCenterId ? ((db.uretimWorkCenter || []).find((wc: any) => wc.id === prof.defaultWorkCenterId) ?? null) : null
          }
          : null
      }
      if (include.uretimBomHeaders) enriched.uretimBomHeaders = (db.uretimBomHeader || []).filter((b: any) => b.finishedItemId === item.id)
      if (include.uretimBomComponents) enriched.uretimBomComponents = (db.uretimBomItem || []).filter((c: any) => c.componentItemId === item.id)
      if (include.uretimBomSubstitutes) enriched.uretimBomSubstitutes = (db.uretimBomSubstitute || []).filter((s: any) => s.substituteItemId === item.id)
      if (include.uretimRoutings) enriched.uretimRoutings = (db.uretimRoutingHeader || []).filter((r: any) => r.finishedItemId === item.id)
      if (include.uretimMpsPlanItems) enriched.uretimMpsPlanItems = (db.uretimMpsPlanItem || []).filter((pi: any) => pi.itemId === item.id)
      if (include.uretimMrpPlannedOrders) enriched.uretimMrpPlannedOrders = (db.uretimMrpPlannedOrder || []).filter((po: any) => po.itemId === item.id)
      if (include.uretimMrpActionMessages) enriched.uretimMrpActionMessages = (db.uretimMrpActionMessage || []).filter((m: any) => m.itemId === item.id)
      if (include.uretimWorkOrders) enriched.uretimWorkOrders = (db.uretimWorkOrder || []).filter((wo: any) => wo.itemId === item.id)
      if (include.uretimWorkOrderMaterials) enriched.uretimWorkOrderMaterials = (db.uretimWorkOrderMaterial || []).filter((wom: any) => wom.itemId === item.id)
    }

    if (this.modelName === "warehouse" && include) {
      if (include.zones) enriched.zones = (db.warehouseZone || []).filter((z: any) => z.warehouseId === item.id)
      if (include.bins) enriched.bins = (db.storageBin || []).filter((b: any) => b.warehouseId === item.id)
      if (include.stockBalances) enriched.stockBalances = (db.stockBalance || []).filter((sb: any) => sb.warehouseId === item.id)
    }

    if (this.modelName === "lotSerialRecord" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((it: any) => it.id === item.itemId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
      if (include.traceLogs) enriched.traceLogs = (db.traceabilityLog || []).filter((t: any) => t.lotSerialId === item.id)
    }

    if (this.modelName === "bomHeader" && include) {
      if (include.finishedItem) enriched.finishedItem = (db.inventoryItem || []).find((it: any) => it.id === item.finishedItemId) ?? null
      if (include.components) {
        enriched.components = (db.bomComponent || []).filter((c: any) => c.bomId === item.id).map((c: any) => ({
          ...c,
          componentItem: (db.inventoryItem || []).find((it: any) => it.id === c.componentItemId) ?? null
        }))
      }
    }

    if (this.modelName === "wmsTask" && include) {
      if (include.lines) enriched.lines = (db.wmsTaskLine || []).filter((l: any) => l.taskId === item.id)
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "warehouseTransferOrder" && include) {
      if (include.lines) enriched.lines = (db.transferOrderLine || []).filter((l: any) => l.transferOrderId === item.id)
      if (include.fromWarehouse) enriched.fromWarehouse = (db.warehouse || []).find((w: any) => w.id === item.fromWarehouseId) ?? null
      if (include.toWarehouse) enriched.toWarehouse = (db.warehouse || []).find((w: any) => w.id === item.toWarehouseId) ?? null
    }

    if (this.modelName === "storageBin" && include) {
      if (include.zone) enriched.zone = (db.warehouseZone || []).find((z: any) => z.id === item.zoneId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
      if (include.stockBalances) {
        enriched.stockBalances = (db.stockBalance || []).filter((sb: any) => sb.storageBinId === item.id).map((sb: any) => ({
          ...sb,
          item: (db.inventoryItem || []).find((it: any) => it.id === sb.itemId) ?? null
        }))
      }
    }

    if (this.modelName === "warehouseZone" && include) {
      if (include.bins) enriched.bins = (db.storageBin || []).filter((b: any) => b.zoneId === item.id)
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "inventoryCountSession" && include) {
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
      if (include.lines) enriched.lines = (db.inventoryCountLine || []).filter((l: any) => l.sessionId === item.id)
    }

    if (this.modelName === "purchaseRequisition" && include) {
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
      if (include.lines) {
        enriched.lines = (db.purchaseRequisitionLine || []).filter((l: any) => l.requisitionId === item.id).map((l: any) => ({
          ...l,
          item: (db.inventoryItem || []).find((it: any) => it.id === l.itemId) ?? null
        }))
      }
    }

    if (this.modelName === "purchaseRequisitionLine" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((it: any) => it.id === item.itemId) ?? null
      if (include.requisition) enriched.requisition = (db.purchaseRequisition || []).find((r: any) => r.id === item.requisitionId) ?? null
    }

    if (this.modelName === "consignmentStock" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((it: any) => it.id === item.itemId) ?? null
      if (include.supplier) enriched.supplier = (db.supplier || []).find((s: any) => s.id === item.supplierId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "omnichannelOrder" && include) {
      if (include.shipmentLines) {
        enriched.shipmentLines = (db.orderShipmentLine || []).filter((l: any) => l.orderId === item.id).map((l: any) => ({
          ...l,
          item: (db.inventoryItem || []).find((it: any) => it.id === l.itemId) ?? null
        }))
      }
    }

    if (this.modelName === "orderShipmentLine" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((it: any) => it.id === item.itemId) ?? null
      if (include.order) enriched.order = (db.omnichannelOrder || []).find((o: any) => o.id === item.orderId) ?? null
    }

    if (this.modelName === "uretimWorkCalendar" && include) {
      if (include.shifts) enriched.shifts = (db.uretimShift || []).filter((s: any) => s.calendarId === item.id)
      if (include.holidays) enriched.holidays = (db.uretimCalendarHoliday || []).filter((h: any) => h.calendarId === item.id)
      if (include.exceptions) {
        enriched.exceptions = (db.uretimCalendarException || []).filter((e: any) => e.calendarId === item.id).map((e: any) => ({
          ...e,
          workCenter: (db.uretimWorkCenter || []).find((wc: any) => wc.id === e.workCenterId) ?? null
        }))
      }
      if (include.workCenters) enriched.workCenters = (db.uretimWorkCenter || []).filter((wc: any) => wc.calendarId === item.id)
    }

    if (this.modelName === "uretimShift" && include) {
      if (include.calendar) enriched.calendar = (db.uretimWorkCalendar || []).find((c: any) => c.id === item.calendarId) ?? null
      if (include.workCenters) enriched.workCenters = (db.uretimWorkCenter || []).filter((wc: any) => wc.defaultShiftId === item.id)
    }

    if (this.modelName === "uretimWorkCenter" && include) {
      if (include.calendar) enriched.calendar = (db.uretimWorkCalendar || []).find((c: any) => c.id === item.calendarId) ?? null
      if (include.defaultShift) enriched.defaultShift = (db.uretimShift || []).find((s: any) => s.id === item.defaultShiftId) ?? null
      if (include.machines) enriched.machines = (db.uretimMachineAsset || []).filter((m: any) => m.workCenterId === item.id)
      if (include.calendarExceptions) enriched.calendarExceptions = (db.uretimCalendarException || []).filter((e: any) => e.workCenterId === item.id)
    }

    if (this.modelName === "uretimCalendarException" && include) {
      if (include.calendar) enriched.calendar = (db.uretimWorkCalendar || []).find((c: any) => c.id === item.calendarId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
    }

    if (this.modelName === "uretimMachineAsset" && include) {
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
      if (include.parentAsset) enriched.parentAsset = (db.uretimMachineAsset || []).find((ma: any) => ma.id === item.parentAssetId) ?? null
      if (include.subAssets) enriched.subAssets = (db.uretimMachineAsset || []).filter((ma: any) => ma.parentAssetId === item.id)
      if (include.spareParts) enriched.spareParts = (db.uretimMachineSparePart || []).filter((sp: any) => sp.machineAssetId === item.id)
      if (include.maintenancePlans) enriched.maintenancePlans = (db.uretimMaintenancePlan || []).filter((mp: any) => mp.machineAssetId === item.id)
      if (include.maintenanceWorkOrders) enriched.maintenanceWorkOrders = (db.uretimMaintenanceWorkOrder || []).filter((wo: any) => wo.machineAssetId === item.id)
      if (include.conditionReadings) enriched.conditionReadings = (db.uretimMaintenanceConditionReading || []).filter((cr: any) => cr.machineAssetId === item.id)
    }

    if (this.modelName === "uretimItemProfile" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((it: any) => it.id === item.itemId) ?? null
      if (include.defaultBom) enriched.defaultBom = (db.bomHeader || []).find((b: any) => b.id === item.defaultBomId) ?? null
      if (include.defaultWorkCenter) enriched.defaultWorkCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.defaultWorkCenterId) ?? null
    }

    if (this.modelName === "uretimBomHeader" && include) {
      if (include.finishedItem) enriched.finishedItem = (db.inventoryItem || []).find((it: any) => it.id === item.finishedItemId) ?? null
      if (include.components) {
        enriched.components = (db.uretimBomItem || []).filter((c: any) => c.bomId === item.id).map((c: any) => ({
          ...c,
          componentItem: (db.inventoryItem || []).find((it: any) => it.id === c.componentItemId) ?? null,
          substitutes: (db.uretimBomSubstitute || []).filter((s: any) => s.bomItemId === c.id).map((s: any) => ({
            ...s,
            substituteItem: (db.inventoryItem || []).find((it: any) => it.id === s.substituteItemId) ?? null
          }))
        }))
      }
      if (include.routings) enriched.routings = (db.uretimRoutingHeader || []).filter((r: any) => r.bomId === item.id)
      if (include.revisionLogs) enriched.revisionLogs = (db.uretimBomRevisionLog || []).filter((l: any) => l.bomId === item.id)
    }

    if (this.modelName === "uretimBomItem" && include) {
      if (include.bom) enriched.bom = (db.uretimBomHeader || []).find((b: any) => b.id === item.bomId) ?? null
      if (include.componentItem) enriched.componentItem = (db.inventoryItem || []).find((it: any) => it.id === item.componentItemId) ?? null
      if (include.substitutes) {
        enriched.substitutes = (db.uretimBomSubstitute || []).filter((s: any) => s.bomItemId === item.id).map((s: any) => ({
          ...s,
          substituteItem: (db.inventoryItem || []).find((it: any) => it.id === s.substituteItemId) ?? null
        }))
      }
    }

    if (this.modelName === "uretimRoutingHeader" && include) {
      if (include.finishedItem) enriched.finishedItem = (db.inventoryItem || []).find((it: any) => it.id === item.finishedItemId) ?? null
      if (include.bom) enriched.bom = (db.uretimBomHeader || []).find((b: any) => b.id === item.bomId) ?? null
      if (include.operations) {
        enriched.operations = (db.uretimOperation || []).filter((op: any) => op.routingId === item.id).map((op: any) => ({
          ...op,
          workCenter: (db.uretimWorkCenter || []).find((wc: any) => wc.id === op.workCenterId) ?? null,
          alternativeWorkCenters: (db.uretimOperationAlternativeWorkCenter || []).filter((alt: any) => alt.operationId === op.id).map((alt: any) => ({
            ...alt,
            workCenter: (db.uretimWorkCenter || []).find((wc: any) => wc.id === alt.workCenterId) ?? null
          })),
          materialAllocations: (db.uretimOperationMaterial || []).filter((m: any) => m.operationId === op.id)
        }))
      }
    }

    if (this.modelName === "uretimOperation" && include) {
      if (include.routing) enriched.routing = (db.uretimRoutingHeader || []).find((r: any) => r.id === item.routingId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
      if (include.alternativeWorkCenters) {
        enriched.alternativeWorkCenters = (db.uretimOperationAlternativeWorkCenter || []).filter((alt: any) => alt.operationId === item.id).map((alt: any) => ({
          ...alt,
          workCenter: (db.uretimWorkCenter || []).find((wc: any) => wc.id === alt.workCenterId) ?? null
        }))
      }
    }

    if (this.modelName === "uretimMpsPlan" && include) {
      if (include.items) {
        enriched.items = (db.uretimMpsPlanItem || []).filter((it: any) => it.mpsPlanId === item.id).map((pi: any) => ({
          ...pi,
          item: (db.inventoryItem || []).find((inv: any) => inv.id === pi.itemId) ?? null
        }))
      }
      if (include.mrpRuns) enriched.mrpRuns = (db.uretimMrpRun || []).filter((r: any) => r.mpsPlanId === item.id)
    }

    if (this.modelName === "uretimMpsPlanItem" && include) {
      if (include.mpsPlan) enriched.mpsPlan = (db.uretimMpsPlan || []).find((p: any) => p.id === item.mpsPlanId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((inv: any) => inv.id === item.itemId) ?? null
    }

    if (this.modelName === "uretimMrpRun" && include) {
      if (include.mpsPlan) enriched.mpsPlan = (db.uretimMpsPlan || []).find((p: any) => p.id === item.mpsPlanId) ?? null
      if (include.plannedOrders) {
        enriched.plannedOrders = (db.uretimMrpPlannedOrder || []).filter((po: any) => po.mrpRunId === item.id).map((po: any) => ({
          ...po,
          item: (db.inventoryItem || []).find((inv: any) => inv.id === po.itemId) ?? null
        }))
      }
      if (include.actionMessages) enriched.actionMessages = (db.uretimMrpActionMessage || []).filter((m: any) => m.mrpRunId === item.id)
    }

    if (this.modelName === "uretimMrpPlannedOrder" && include) {
      if (include.mrpRun) enriched.mrpRun = (db.uretimMrpRun || []).find((r: any) => r.id === item.mrpRunId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((inv: any) => inv.id === item.itemId) ?? null
      if (include.actionMessages) enriched.actionMessages = (db.uretimMrpActionMessage || []).filter((m: any) => m.plannedOrderId === item.id)
    }

    if (this.modelName === "uretimMrpActionMessage" && include) {
      if (include.mrpRun) enriched.mrpRun = (db.uretimMrpRun || []).find((r: any) => r.id === item.mrpRunId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((inv: any) => inv.id === item.itemId) ?? null
      if (include.plannedOrder) enriched.plannedOrder = (db.uretimMrpPlannedOrder || []).find((po: any) => po.id === item.plannedOrderId) ?? null
    }

    if (this.modelName === "uretimWorkOrder" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((inv: any) => inv.id === item.itemId) ?? null
      if (include.operations) {
        enriched.operations = (db.uretimWorkOrderOperation || [])
          .filter((op: any) => op.workOrderId === item.id)
          .map((op: any) => ({
            ...op,
            workCenter: (db.uretimWorkCenter || []).find((wc: any) => wc.id === op.workCenterId) ?? null,
            stoppages: (db.uretimWorkOrderStoppage || []).filter((s: any) => s.operationId === op.id),
            laborLogs: (db.uretimWorkOrderLabor || []).filter((l: any) => l.operationId === op.id),
            materials: (db.uretimWorkOrderMaterial || []).filter((m: any) => m.operationId === op.id)
          }))
      }
      if (include.materials) {
        enriched.materials = (db.uretimWorkOrderMaterial || [])
          .filter((m: any) => m.workOrderId === item.id)
          .map((m: any) => ({
            ...m,
            item: (db.inventoryItem || []).find((inv: any) => inv.id === m.itemId) ?? null
          }))
      }
      if (include.stoppages) enriched.stoppages = (db.uretimWorkOrderStoppage || []).filter((s: any) => s.workOrderId === item.id)
      if (include.laborLogs) enriched.laborLogs = (db.uretimWorkOrderLabor || []).filter((l: any) => l.workOrderId === item.id)
      if (include.iotRecords) enriched.iotRecords = (db.uretimIotStaging || []).filter((r: any) => r.workOrderId === item.id)
    }

    if (this.modelName === "uretimWorkOrderOperation" && include) {
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
      if (include.stoppages) enriched.stoppages = (db.uretimWorkOrderStoppage || []).filter((s: any) => s.operationId === item.id)
      if (include.laborLogs) enriched.laborLogs = (db.uretimWorkOrderLabor || []).filter((l: any) => l.operationId === item.id)
      if (include.materials) enriched.materials = (db.uretimWorkOrderMaterial || []).filter((m: any) => m.operationId === item.id)
    }

    if (this.modelName === "uretimWorkOrderMaterial" && include) {
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.operation) enriched.operation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.operationId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((inv: any) => inv.id === item.itemId) ?? null
    }

    if (this.modelName === "uretimWorkOrderLabor" && include) {
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.operation) enriched.operation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.operationId) ?? null
    }

    if (this.modelName === "uretimWorkOrderStoppage" && include) {
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.operation) enriched.operation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.operationId) ?? null
    }

    if (this.modelName === "uretimIotStaging" && include) {
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
    }

    if (this.modelName === "uretimCapacityPlan" && include) {
      if (include.items) enriched.items = (db.uretimCapacityPlanItem || []).filter((i: any) => i.planId === item.id)
      if (include.scheduledTasks) enriched.scheduledTasks = (db.uretimScheduledTask || []).filter((t: any) => t.planId === item.id)
    }

    if (this.modelName === "uretimCapacityPlanItem" && include) {
      if (include.plan) enriched.plan = (db.uretimCapacityPlan || []).find((p: any) => p.id === item.planId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
    }

    if (this.modelName === "uretimScheduledTask" && include) {
      if (include.plan) enriched.plan = (db.uretimCapacityPlan || []).find((p: any) => p.id === item.planId) ?? null
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.operation) enriched.operation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.operationId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
    }

    if (this.modelName === "uretimCapacityAlert" && include) {
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.operation) enriched.operation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.operationId) ?? null
    }

    if (this.modelName === "uretimCtpSimulation" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
    }

    if (this.modelName === "uretimOperationTimeVariance" && include) {
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
    }

    if (this.modelName === "uretimQualityPlan" && include) {
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
      if (include.items) enriched.items = (db.uretimQualityPlanItem || []).filter((i: any) => i.planId === item.id)
      if (include.inspections) enriched.inspections = (db.uretimQualityInspection || []).filter((ins: any) => ins.planId === item.id)
    }

    if (this.modelName === "uretimQualityPlanItem" && include) {
      if (include.plan) enriched.plan = (db.uretimQualityPlan || []).find((p: any) => p.id === item.planId) ?? null
      if (include.calibrationDevice) enriched.calibrationDevice = (db.uretimQualityCalibration || []).find((c: any) => c.id === item.calibrationDeviceId) ?? null
      if (include.results) enriched.results = (db.uretimQualityInspectionResult || []).filter((r: any) => r.planItemId === item.id)
    }

    if (this.modelName === "uretimQualityCalibration" && include) {
      if (include.planItems) enriched.planItems = (db.uretimQualityPlanItem || []).filter((i: any) => i.calibrationDeviceId === item.id)
      if (include.inspectionResults) enriched.inspectionResults = (db.uretimQualityInspectionResult || []).filter((r: any) => r.calibrationDeviceId === item.id)
    }

    if (this.modelName === "uretimQualityInspection" && include) {
      if (include.plan) enriched.plan = (db.uretimQualityPlan || []).find((p: any) => p.id === item.planId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.workOrderOperation) enriched.workOrderOperation = (db.uretimWorkOrderOperation || []).find((op: any) => op.id === item.workOrderOperationId) ?? null
      if (include.results) enriched.results = (db.uretimQualityInspectionResult || []).filter((r: any) => r.inspectionId === item.id)
      if (include.ncrs) enriched.ncrs = (db.uretimQualityNcr || []).filter((n: any) => n.inspectionId === item.id)
    }

    if (this.modelName === "uretimQualityInspectionResult" && include) {
      if (include.inspection) enriched.inspection = (db.uretimQualityInspection || []).find((i: any) => i.id === item.inspectionId) ?? null
      if (include.planItem) enriched.planItem = (db.uretimQualityPlanItem || []).find((pi: any) => pi.id === item.planItemId) ?? null
      if (include.calibrationDevice) enriched.calibrationDevice = (db.uretimQualityCalibration || []).find((c: any) => c.id === item.calibrationDeviceId) ?? null
    }

    if (this.modelName === "uretimQualityNcr" && include) {
      if (include.inspection) enriched.inspection = (db.uretimQualityInspection || []).find((i: any) => i.id === item.inspectionId) ?? null
      if (include.workOrder) enriched.workOrder = (db.uretimWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
    }

    // ── Üretim Modülleri: Faz 8 Ekipman & Bakım Yönetimi ──
    if (this.modelName === "uretimMachineSparePart" && include) {
      if (include.machineAsset) enriched.machineAsset = (db.uretimMachineAsset || []).find((ma: any) => ma.id === item.machineAssetId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
    }

    if (this.modelName === "uretimMaintenancePlan" && include) {
      if (include.machineAsset) enriched.machineAsset = (db.uretimMachineAsset || []).find((ma: any) => ma.id === item.machineAssetId) ?? null
      if (include.checklists) enriched.checklists = (db.uretimMaintenancePlanChecklist || []).filter((cl: any) => cl.planId === item.id)
      if (include.workOrders) enriched.workOrders = (db.uretimMaintenanceWorkOrder || []).filter((wo: any) => wo.planId === item.id)
    }

    if (this.modelName === "uretimMaintenancePlanChecklist" && include) {
      if (include.plan) enriched.plan = (db.uretimMaintenancePlan || []).find((p: any) => p.id === item.planId) ?? null
    }

    if (this.modelName === "uretimMaintenanceWorkOrder" && include) {
      if (include.plan) enriched.plan = (db.uretimMaintenancePlan || []).find((p: any) => p.id === item.planId) ?? null
      if (include.machineAsset) enriched.machineAsset = (db.uretimMachineAsset || []).find((ma: any) => ma.id === item.machineAssetId) ?? null
      if (include.workCenter) enriched.workCenter = (db.uretimWorkCenter || []).find((wc: any) => wc.id === item.workCenterId) ?? null
      if (include.sparePartsUsed) enriched.sparePartsUsed = (db.uretimMaintenanceWorkOrderSparePart || []).filter((sp: any) => sp.workOrderId === item.id)
      if (include.checklistResults) enriched.checklistResults = (db.uretimMaintenanceChecklistResult || []).filter((cr: any) => cr.workOrderId === item.id)
    }

    if (this.modelName === "uretimMaintenanceWorkOrderSparePart" && include) {
      if (include.maintenanceWorkOrder) enriched.maintenanceWorkOrder = (db.uretimMaintenanceWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
      if (include.item) enriched.item = (db.inventoryItem || []).find((i: any) => i.id === item.itemId) ?? null
    }

    if (this.modelName === "uretimMaintenanceChecklistResult" && include) {
      if (include.maintenanceWorkOrder) enriched.maintenanceWorkOrder = (db.uretimMaintenanceWorkOrder || []).find((wo: any) => wo.id === item.workOrderId) ?? null
    }

    if (this.modelName === "uretimMaintenanceConditionReading" && include) {
      if (include.machineAsset) enriched.machineAsset = (db.uretimMachineAsset || []).find((ma: any) => ma.id === item.machineAssetId) ?? null
    }

    if (this.modelName === "lojistikKitOrder" && include) {
      if (include.components) {
        enriched.components = (db.lojistikKitOrderComponent || [])
          .filter((c: any) => c.kitOrderId === item.id)
          .map((c: any) => ({
            ...c,
            componentItem: (db.inventoryItem || []).find((i: any) => i.id === c.componentItemId) ?? null,
          }))
      }
      if (include.kitItem) enriched.kitItem = (db.inventoryItem || []).find((i: any) => i.id === item.kitItemId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "lojistikRfq" && include) {
      if (include.items) {
        enriched.items = (db.lojistikRfqItem || []).filter((i: any) => i.rfqId === item.id)
      }
      if (include.quotes) {
        enriched.quotes = (db.lojistikRfqQuote || [])
          .filter((q: any) => q.rfqId === item.id)
          .map((q: any) => ({
            ...q,
            lines: (db.lojistikRfqQuoteLine || []).filter((l: any) => l.quoteId === q.id),
            supplier: (db.supplier || []).find((s: any) => s.id === q.supplierId) ?? null,
          }))
      }
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "lojistikRfqQuote" && include) {
      if (include.lines) enriched.lines = (db.lojistikRfqQuoteLine || []).filter((l: any) => l.quoteId === item.id)
      if (include.rfq) enriched.rfq = (db.lojistikRfq || []).find((r: any) => r.id === item.rfqId) ?? null
      if (include.supplier) enriched.supplier = (db.supplier || []).find((s: any) => s.id === item.supplierId) ?? null
    }

    if (this.modelName === "lojistikPurchaseOrder" && include) {
      if (include.lines) enriched.lines = (db.lojistikPurchaseOrderLine || []).filter((l: any) => l.poId === item.id)
      if (include.approvals) {
        enriched.approvals = (db.lojistikPoApprovalStep || [])
          .filter((a: any) => a.poId === item.id)
          .sort((a: any, b: any) => Number(a.stepOrder) - Number(b.stepOrder))
      }
      if (include.supplier) enriched.supplier = (db.supplier || []).find((s: any) => s.id === item.supplierId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "lojistikSupplierAsn" && include) {
      if (include.lines) enriched.lines = (db.lojistikSupplierAsnLine || []).filter((l: any) => l.asnId === item.id)
      if (include.supplier) enriched.supplier = (db.supplier || []).find((s: any) => s.id === item.supplierId) ?? null
      if (include.warehouse) enriched.warehouse = (db.warehouse || []).find((w: any) => w.id === item.warehouseId) ?? null
    }

    if (this.modelName === "supplier" && include) {
      if (include.documents) enriched.documents = (db.lojistikSupplierDocument || []).filter((d: any) => d.supplierId === item.id)
      if (include.itemLinks) enriched.itemLinks = (db.lojistikSupplierItemLink || []).filter((l: any) => l.supplierId === item.id)
      if (include.scoreSnapshots) enriched.scoreSnapshots = (db.lojistikSupplierScoreSnapshot || []).filter((s: any) => s.supplierId === item.id)
    }

    if (this.modelName === "returnRmaRecord" && include) {
      if (include.lines) {
        enriched.lines = (db.lojistikRmaLine || []).filter((l: any) => l.rmaId === item.id)
      }
      if (include.events) {
        enriched.events = (db.lojistikRmaEventLog || [])
          .filter((e: any) => e.rmaId === item.id)
          .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      }
      if (include.creditNotes) {
        enriched.creditNotes = (db.lojistikRmaCreditNote || []).filter((c: any) => c.rmaId === item.id)
      }
    }

    if (this.modelName === "lojistikRmaCreditNote" && include) {
      if (include.rma) {
        enriched.rma = (db.returnRmaRecord || []).find((r: any) => r.id === item.rmaId) ?? null
      }
    }

    if (this.modelName === "turizmRentTariff" && include) {
      if (include.vehicleClass) {
        enriched.vehicleClass =
          (db.turizmRentVehicleClass || []).find((c: any) => c.id === item.vehicleClassId) ?? null
      }
    }

    if (this.modelName === "turizmRentReservation" && include) {
      if (include.vehicle) {
        enriched.vehicle =
          (db.lojistikVehicle || []).find((v: any) => v.id === item.vehicleId) ?? null
      }
      if (include.vehicleClass) {
        enriched.vehicleClass =
          (db.turizmRentVehicleClass || []).find((c: any) => c.id === item.vehicleClassId) ?? null
      }
      if (include.tariff && item.tariffId) {
        enriched.tariff =
          (db.turizmRentTariff || []).find((t: any) => t.id === item.tariffId) ?? null
      }
      if (include.customer) {
        enriched.customer =
          (db.customer || []).find((c: any) => c.id === item.customerId) ?? null
      }
      if (include.contract) {
        enriched.contract =
          (db.turizmRentContract || []).find((c: any) => c.reservationId === item.id) ?? null
      }
      if (include.inspectionForms) {
        enriched.inspectionForms = (db.turizmRentInspectionForm || []).filter(
          (f: any) => f.reservationId === item.id
        )
      }
      if (include.depositCharges) {
        enriched.depositCharges = (db.turizmRentDepositAndCharge || []).filter(
          (d: any) => d.reservationId === item.id
        )
      }
      if (include.kabisRecords) {
        enriched.kabisRecords = (db.turizmRentKabisRecord || []).filter(
          (k: any) => k.reservationId === item.id
        )
      }
    }

    if (this.modelName === "turizmRentContract" && include) {
      if (include.reservation) {
        enriched.reservation =
          (db.turizmRentReservation || []).find((r: any) => r.id === item.reservationId) ?? null
      }
      if (include.vehicle) {
        enriched.vehicle =
          (db.lojistikVehicle || []).find((v: any) => v.id === item.vehicleId) ?? null
      }
      if (include.customer) {
        enriched.customer =
          (db.customer || []).find((c: any) => c.id === item.customerId) ?? null
      }
      if (include.inspectionForms) {
        enriched.inspectionForms = (db.turizmRentInspectionForm || []).filter(
          (f: any) => f.contractId === item.id || f.reservationId === item.reservationId
        )
      }
      if (include.depositCharges) {
        enriched.depositCharges = (db.turizmRentDepositAndCharge || []).filter(
          (d: any) => d.contractId === item.id || d.reservationId === item.reservationId
        )
      }
    }

    if (this.modelName === "turizmHotelRoom" && include) {
      if (include.roomType) {
        enriched.roomType =
          (db.turizmHotelRoomType || []).find((rt: any) => rt.id === item.roomTypeId) ?? null
      }
    }

    if (this.modelName === "turizmHotelTariff" && include) {
      if (include.roomType) {
        enriched.roomType =
          (db.turizmHotelRoomType || []).find((rt: any) => rt.id === item.roomTypeId) ?? null
      }
    }

    if (this.modelName === "turizmHotelAllotment" && include) {
      if (include.roomType) {
        enriched.roomType =
          (db.turizmHotelRoomType || []).find((rt: any) => rt.id === item.roomTypeId) ?? null
      }
    }

    if (this.modelName === "turizmHotelReservation" && include) {
      if (include.room) {
        enriched.room =
          (db.turizmHotelRoom || []).find((rm: any) => rm.id === item.roomId) ?? null
      }
      if (include.roomType) {
        enriched.roomType =
          (db.turizmHotelRoomType || []).find((rt: any) => rt.id === item.roomTypeId) ?? null
      }
      if (include.customer) {
        enriched.customer =
          (db.customer || []).find((c: any) => c.id === item.customerId) ?? null
      }
      if (include.allotment && item.allotmentId) {
        enriched.allotment =
          (db.turizmHotelAllotment || []).find((a: any) => a.id === item.allotmentId) ?? null
      }
      if (include.folioItems) {
        enriched.folioItems = (db.turizmHotelFolioItem || []).filter(
          (f: any) => f.reservationId === item.id
        )
      }
      if (include.housekeepingTasks) {
        enriched.housekeepingTasks = (db.turizmHotelHousekeepingTask || []).filter(
          (t: any) => t.reservationId === item.id
        )
      }
      if (include.kbsRecords) {
        enriched.kbsRecords = (db.turizmHotelKbsRecord || []).filter(
          (k: any) => k.reservationId === item.id
        )
      }
    }

    if (this.modelName === "turizmHotelHousekeepingTask" && include) {
      if (include.room) {
        enriched.room =
          (db.turizmHotelRoom || []).find((rm: any) => rm.id === item.roomId) ?? null
      }
    }

    if (this.modelName === "finJournalEntry" && include) {
      if (include.lines) {
        enriched.lines = (db.finJournalLine || [])
          .filter((l: any) => l.entryId === item.id)
          .sort((a: any, b: any) => Number(a.lineNo || 0) - Number(b.lineNo || 0))
      }
    }

    if (this.modelName === "finLoan" && include) {
      if (include.installments) {
        enriched.installments = (db.finLoanInstallment || [])
          .filter((i: any) => i.loanId === item.id)
          .sort((a: any, b: any) => Number(a.installmentNo || 0) - Number(b.installmentNo || 0))
      }
    }

    return enriched
  }

  async findMany(args: any = {}) {
    let items = [...this.getCollection()]
    items = this.filterByWhere(items, args.where)

    // Sıralama
    if (args.orderBy) {
      const orderKey = Object.keys(args.orderBy)[0]
      const orderDir = args.orderBy[orderKey]
      items.sort((a, b) => {
        let valA = a[orderKey]
        let valB = b[orderKey]
        if (valA instanceof Date) valA = valA.getTime()
        if (valB instanceof Date) valB = valB.getTime()

        if (valA < valB) return orderDir === "asc" ? -1 : 1
        if (valA > valB) return orderDir === "asc" ? 1 : -1
        return 0
      })
    }

    // Skip & Take
    const skip = args.skip ?? 0
    const take = args.take ?? items.length
    items = items.slice(skip, skip + take)

    // İlişki ve sayaç zenginleştirme (tek okuma ile O(N) disk G/Ç önlenir)
    const snapshotDb = items.length > 0 ? readJsonDb() : undefined
    return items.map((item) => this.enrichItem(item, args.include, snapshotDb))
  }

  async findUnique(args: any = {}) {
    const items = this.getCollection()
    const filtered = this.filterByWhere(items, args.where)
    const match = filtered[0] ?? null
    return match ? this.enrichItem(match, args.include) : null
  }

  async findFirst(args: any = {}) {
    const items = await this.findMany(args)
    return items.length > 0 ? items[0] : null
  }

  async count(args: any = {}) {
    const items = this.getCollection()
    const filtered = this.filterByWhere(items, args.where)
    return filtered.length
  }

  async aggregate(args: any = {}) {
    const items = this.getCollection()
    const filtered = this.filterByWhere(items, args.where)
    const sumBytes = filtered.reduce((acc, item) => acc + Number(item.sizeBytes ?? 0), 0)
    return {
      _sum: { sizeBytes: sumBytes }
    }
  }

  async groupBy(args: any = {}) {
    const items = this.getCollection()
    const filtered = this.filterByWhere(items, args.where)

    const groups: Record<string, any[]> = {}
    for (const item of filtered) {
      const keyObj: Record<string, any> = {}
      for (const field of args.by || []) {
        keyObj[field] = item[field]
      }
      const keyStr = JSON.stringify(keyObj)
      if (!groups[keyStr]) {
        groups[keyStr] = []
      }
      groups[keyStr].push(item)
    }

    const result = []
    for (const [keyStr, groupItems] of Object.entries(groups)) {
      const groupKey = JSON.parse(keyStr)
      const groupResult: any = { ...groupKey }

      if (args._count) {
        groupResult._count = {}
        for (const [field, shouldCount] of Object.entries(args._count)) {
          if (shouldCount) {
            if (field === "_all") {
              groupResult._count._all = groupItems.length
            } else {
              groupResult._count[field] = groupItems.filter(item => item[field] !== null && item[field] !== undefined).length
            }
          }
        }
      }

      if (args._sum) {
        groupResult._sum = {}
        for (const [field, shouldSum] of Object.entries(args._sum)) {
          if (shouldSum) {
            groupResult._sum[field] = groupItems.reduce((acc, item) => acc + Number(item[field] ?? 0), 0)
          }
        }
      }

      result.push(groupResult)
    }

    return result
  }

  private applyUpdateOperations(target: any, updateData: any) {
    if (!updateData) return target
    const result = { ...target }
    for (const [key, val] of Object.entries(updateData)) {
      if (val !== null && typeof val === "object" && !Array.isArray(val) && !(val instanceof Date)) {
        if (typeof (val as any).increment === "number") {
          result[key] = (Number(result[key]) || 0) + (val as any).increment
          continue
        }
        if (typeof (val as any).decrement === "number") {
          result[key] = (Number(result[key]) || 0) - (val as any).decrement
          continue
        }
        if (typeof (val as any).set !== "undefined") {
          result[key] = (val as any).set
          continue
        }
      }
      result[key] = val
    }
    return result
  }

  private persistNestedCreates(parentId: string, rawData: any): Record<string, any> {
    const relationMap: Record<string, Record<string, { childModel: keyof JsonDbData; fk: string }>> = {
      wmsTask: { lines: { childModel: "wmsTaskLine", fk: "taskId" } },
      warehouseTransferOrder: { lines: { childModel: "transferOrderLine", fk: "transferOrderId" } },
      inventoryCountSession: { lines: { childModel: "inventoryCountLine", fk: "sessionId" } },
      lojistikKitOrder: { components: { childModel: "lojistikKitOrderComponent", fk: "kitOrderId" } },
      lojistikRfq: { items: { childModel: "lojistikRfqItem", fk: "rfqId" } },
      lojistikRfqQuote: { lines: { childModel: "lojistikRfqQuoteLine", fk: "quoteId" } },
      lojistikPurchaseOrder: {
        lines: { childModel: "lojistikPurchaseOrderLine", fk: "poId" },
        approvals: { childModel: "lojistikPoApprovalStep", fk: "poId" },
      },
      lojistikSupplierAsn: { lines: { childModel: "lojistikSupplierAsnLine", fk: "asnId" } },
      purchaseRequisition: { lines: { childModel: "purchaseRequisitionLine", fk: "requisitionId" } },
      licensePlate: { contents: { childModel: "licensePlateContent", fk: "licensePlateId" } },
      omnichannelOrder: { shipmentLines: { childModel: "orderShipmentLine", fk: "orderId" } },
      returnRmaRecord: {
        lines: { childModel: "lojistikRmaLine", fk: "rmaId" },
        events: { childModel: "lojistikRmaEventLog", fk: "rmaId" },
      },
    }
    const modelRelations = relationMap[String(this.modelName)]
    if (!modelRelations || !rawData) return rawData

    const cleaned: Record<string, any> = {}
    const nowIso = new Date().toISOString()

    for (const [key, val] of Object.entries(rawData)) {
      const relSpec = modelRelations[key]
      if (relSpec && val && typeof val === "object" && "create" in (val as any)) {
        const rawChildren = Array.isArray((val as any).create)
          ? (val as any).create
          : [(val as any).create]
        if (rawChildren.length > 0) {
          const childSim = new ModelSimulate(relSpec.childModel)
          const childCol = childSim.getCollection()
          for (const childRow of rawChildren) {
            if (!childRow) continue
            childCol.push({
              id: childRow.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
              createdAt: nowIso,
              updatedAt: nowIso,
              ...childRow,
              [relSpec.fk]: parentId,
            })
          }
          childSim.saveCollection(childCol)
        }
        continue
      }
      cleaned[key] = val
    }

    return cleaned
  }

  async create(args: any = {}) {
    const collection = this.getCollection()
    const newId = args.data.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const cleanedData = this.persistNestedCreates(newId, args.data)
    const newItem = {
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isActive: args.data?.isActive ?? true,
      ...cleanedData,
      id: newId,
    }
    collection.push(newItem)
    this.saveCollection(collection)
    return args.include ? this.enrichItem(newItem, args.include) : newItem
  }

  async upsert(args: any = {}) {
    const collection = this.getCollection()
    const filtered = this.filterByWhere(collection, args.where)
    const match = filtered[0]

    if (match) {
      const idx = collection.findIndex((item) => item.id === match.id)
      collection[idx] = {
        ...this.applyUpdateOperations(collection[idx], args.update),
        updatedAt: new Date().toISOString()
      }
      this.saveCollection(collection)
      return args.include ? this.enrichItem(collection[idx], args.include) : collection[idx]
    } else {
      const newId = args.create.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
      const cleanedCreate = this.persistNestedCreates(newId, args.create)
      const newItem = {
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ...cleanedCreate,
        id: newId,
      }
      collection.push(newItem)
      this.saveCollection(collection)
      return args.include ? this.enrichItem(newItem, args.include) : newItem
    }
  }

  async update(args: any = {}) {
    const collection = this.getCollection()
    const filtered = this.filterByWhere(collection, args.where)
    const match = filtered[0]
    if (!match) throw new Error(`Kayıt bulunamadı: ${JSON.stringify(args.where)}`)

    const idx = collection.findIndex((item) => item.id === match.id)
    collection[idx] = {
      ...this.applyUpdateOperations(collection[idx], args.data),
      updatedAt: new Date().toISOString()
    }
    this.saveCollection(collection)
    return args.include ? this.enrichItem(collection[idx], args.include) : collection[idx]
  }

  async delete(args: any = {}) {
    const collection = this.getCollection()
    const filtered = this.filterByWhere(collection, args.where)
    const match = filtered[0]
    if (!match) throw new Error(`Kayıt bulunamadı: ${JSON.stringify(args.where)}`)
    const idx = collection.findIndex((item) => item.id === match.id)
    const deleted = collection.splice(idx, 1)[0]
    this.saveCollection(collection)
    return deleted
  }

  async updateMany(args: any = {}) {
    const collection = this.getCollection()
    let count = 0
    const updated = collection.map((item) => {
      // Eşleşiyorsa güncelle
      const isMatch = Object.entries(args.where ?? {}).every(([k, v]) => item[k] === v)
      if (isMatch) {
        count++
        return { ...item, ...args.data, updatedAt: new Date().toISOString() }
      }
      return item
    })
    this.saveCollection(updated)
    return { count }
  }

  async createMany(args: any = {}) {
    const collection = this.getCollection()
    const newItems = (args.data || []).map((item: any) => ({
      id: item.id ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...item
    }))
    collection.push(...newItems)
    this.saveCollection(collection)
    return { count: newItems.length }
  }

  async deleteMany(args: any = {}) {
    const collection = this.getCollection()
    const initialCount = collection.length
    const remaining = this.filterByWhere(collection, args.where)
    const matchingIds = new Set(remaining.map(item => item.id))
    const kept = collection.filter(item => !matchingIds.has(item.id))
    this.saveCollection(kept)
    return { count: initialCount - kept.length }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PRISMA CLIENT PROXY INTERCEPTOR
// ═══════════════════════════════════════════════════════════════════════════════

let isDbOfflineCached = !process.env.DATABASE_URL
let lastOfflineCheck = isDbOfflineCached ? Date.now() : 0
const OFFLINE_CACHE_MS = 60000

/**
 * Veritabanı bağlantı hatalarını, eksik tabloları (P2021) veya DATABASE_URL eksikliği/uyumsuzluğu
 * durumunu yakalar ve DEVRESILIENCE JSON DB katmanına güvenli geçiş sağlar.
 */
function isPrismaOfflineError(err: any): boolean {
  if (!process.env.DATABASE_URL) return true
  const name = String(err?.name ?? "")
  const code = String(err?.errorCode ?? err?.code ?? "")
  const message = String(err?.message ?? "")
  return (
    name === "PrismaClientInitializationError" ||
    name === "PrismaClientKnownRequestError" ||
    code === "P1001" ||
    code === "P1002" ||
    code === "P1003" ||
    code === "P2021" || // Table does not exist in the current database
    code === "P2022" || // Column does not exist
    code === "P2010" || // Raw query failed
    message.includes("P1001") ||
    message.includes("P2021") ||
    message.includes("does not exist in the current database") ||
    message.includes("Can't reach database") ||
    message.includes("Environment variable not found: DATABASE_URL") ||
    message.includes("connection") ||
    message.includes("ECONNREFUSED") ||
    message.includes("ETIMEDOUT") ||
    message.includes("ENOTFOUND")
  )
}

function simulateQueryRawFallback(args: any[]) {
  const sql = args[0] ? String(args[0]) : ""
  if (sql.includes("LibraryFile") && sql.includes("mimeType")) {
    const db = readJsonDb()
    const activeFiles = db.libraryFile.filter((f) => !f.isTrashed)
    const breakdown: Record<string, { count: number; total_size: number }> = {}
    for (const f of activeFiles) {
      let cat = "other"
      const mime = f.mimeType ?? ""
      if (mime.startsWith("image/")) cat = "image"
      else if (mime.startsWith("video/")) cat = "video"
      else if (mime.startsWith("audio/")) cat = "audio"
      else if (mime === "application/pdf" || mime.includes("vnd") || mime.includes("ms") || mime.startsWith("text/")) cat = "document"
      else if (mime.includes("zip") || mime.includes("rar") || mime.includes("7z")) cat = "archive"

      if (!breakdown[cat]) breakdown[cat] = { count: 0, total_size: 0 }
      breakdown[cat].count++
      breakdown[cat].total_size += Number(f.sizeBytes ?? 0)
    }
    return Object.entries(breakdown).map(([cat, val]) => ({
      mime_prefix: cat,
      count: BigInt(val.count),
      total_size: BigInt(val.total_size)
    }))
  }
  return []
}

export const prisma = new Proxy(rawPrisma, {
  get(target, prop) {
    const propStr = String(prop)
    const fallbackModels = [
      "supportTicket",
      "supportTicketAttachment",
      "libraryFile",
      "libraryFolder",
      "libraryFilePermission",
      "libraryConversionJob",
      "libraryActivityLog",
      "libraryUploadChunk",
      "userBranchRole",
      "user",
      "role",
      "userSession",
      "passwordResetLog",
      "module",
      "contentStore",
      "niche",
      "customer",
      "project",
      "lead",
      "order",
      "file",
      "reminder",
      "product",
      "branchPrice",
      "stockRequest",
      "cargoTracking",
      "message",
      "announcement",
      "auditLog",
      "todo",
      "note",
      "calculationHistory",
      "notification",
      "finance",
      "customerNote",
      "customerChat",
      "customerDocument",
      "customerTask",
      "taskStatusHistory",
      "contentCalendar",
      "customerContact",
      "candidate",
      "candidateDocument",
      "candidateChat",
      "appointment",
      "branch",
      "contentItem",
      "productionShoot",
      "contentMedia",
      "contentStatusHistory",
      "contentChatLink",
      "revisionRequest",
      "internalTask",
      "internalTaskStatusLog",
      "activeTask",
      "eodReport",
      "eodReportAuditLog",
      "faq",
      "trashItem",
      // ── WhatsApp Chat Models ────────────────────────────
      "chatConversation",
      "chatParticipant",
      "messageReaction",
      "messageReadReceipt",
      "messageMention",
      "pinnedMessage",
      "voiceMessage",
      "messageForward",
      "messageStar",
      "chatMuteSettings",
      "userPresence",
      "userBlock",
      "broadcastList",
      "broadcastListMember",
      "chatWallpaper",
      // ── Faz 1–6: Stok, WMS, Satın Alma, Omnichannel, AI & Ekosistem ──
      "warehouse",
      "inventoryItem",
      "stockBalance",
      "unitConversion",
      "alternativeProduct",
      "lotSerialRecord",
      "traceabilityLog",
      "bomHeader",
      "bomComponent",
      "costLayer",
      "stockMovement",
      "warehouseZone",
      "storageBin",
      "locationDirective",
      "wmsTask",
      "wmsTaskLine",
      "warehouseTransferOrder",
      "licensePlate",
      "inventoryCountSession",
      "inventoryCountLine",
      "wmsOfflineSyncLog",
      "supplier",
      "reorderPolicy",
      "lowStockAlert",
      "purchaseRequisition",
      "consignmentStock",
      "salesChannel",
      "omnichannelOrder",
      "returnRmaRecord",
      "logisticsAdapterConfig",
      "eDocumentRecord",
      "demandForecastRecord",
      "aiNarrativeReport",
      "inventoryApiKey",
      "inventoryWebhook",
      "marketplacePlugin",
      "erpMigrationJob",
      "transferOrderLine",
      "purchaseRequisitionLine",
      "orderShipmentLine",
      "licensePlateContent",
      // ── Üretim Modülleri: Ana Veriler ve 1-1 Stok Üretim Profili ──
      "uretimWorkCalendar",
      "uretimShift",
      "uretimCalendarHoliday",
      "uretimWorkCenter",
      "uretimCalendarException",
      "uretimMachineAsset",
      "uretimParameters",
      "uretimItemProfile",
      // ── Üretim Modülleri: Faz 3 BOM & Rotalar ──
      "uretimBomHeader",
      "uretimBomItem",
      "uretimBomSubstitute",
      "uretimBomRevisionLog",
      "uretimRoutingHeader",
      "uretimOperation",
      "uretimOperationAlternativeWorkCenter",
      "uretimOperationMaterial",
      // ── Üretim Modülleri: Faz 4 MRP & MPS ──
      "uretimMpsPlan",
      "uretimMpsPlanItem",
      "uretimMrpRun",
      "uretimMrpPlannedOrder",
      "uretimMrpActionMessage",
      // ── Üretim Modülleri: Faz 5 İş Emri & Atölye İcra ──
      "uretimWorkOrder",
      "uretimWorkOrderOperation",
      "uretimWorkOrderMaterial",
      "uretimWorkOrderLabor",
      "uretimWorkOrderStoppage",
      "uretimIotStaging",
      // ── Üretim Modülleri: Faz 6 Kapasite Planlama & Çizelgeleme ──
      "uretimCapacityPlan",
      "uretimCapacityPlanItem",
      "uretimScheduledTask",
      "uretimCapacityAlert",
      "uretimCtpSimulation",
      "uretimOperationTimeVariance",
      // ── Üretim Modülleri: Faz 7 Kalite Kontrol & Muayene ──
      "uretimQualityCalibration",
      "uretimQualityPlan",
      "uretimQualityPlanItem",
      "uretimQualityInspection",
      "uretimQualityInspectionResult",
      "uretimQualityNcr",
      // ── Üretim Modülleri: Faz 8 Ekipman & Bakım Yönetimi ──
      "uretimMachineSparePart",
      "uretimMaintenancePlan",
      "uretimMaintenancePlanChecklist",
      "uretimMaintenanceWorkOrder",
      "uretimMaintenanceWorkOrderSparePart",
      "uretimMaintenanceChecklistResult",
      "uretimMaintenanceConditionReading",
      // ── Üretim Modülleri: Faz 9 Entegrasyon, Bildirim & Dashboard ──
      "uretimNotificationRule",
      "uretimNotificationPreference",
      // ── Lojistik & Depo Modülleri (Faz 2–8 additive modelleri) ──
      "lojistikTelemetryLog",
      "lojistikStockReservation",
      "lojistikCrossDockOrder",
      "lojistikKitOrder",
      "lojistikKitOrderComponent",
      "lojistikRfidTagEvent",
      "lojistikSupplierItemLink",
      "lojistikSupplierDocument",
      "lojistikRfq",
      "lojistikRfqItem",
      "lojistikRfqQuote",
      "lojistikRfqQuoteLine",
      "lojistikPurchaseOrder",
      "lojistikPurchaseOrderLine",
      "lojistikPoApprovalStep",
      "lojistikSupplierAsn",
      "lojistikSupplierAsnLine",
      "lojistikSupplierScoreConfig",
      "lojistikSupplierScoreSnapshot",
      "lojistikSupplierPortalInvite",
      "lojistikRmaLine",
      "lojistikRmaEventLog",
      "lojistikRmaCreditNote",
      "lojistikReturnPolicy",
      "lojistikRmaWebhookLog",
      "lojistikVehicle",
      "lojistikVehicleLease",
      "lojistikDriver",
      "lojistikVehicleDocument",
      "lojistikTrafficPenalty",
      "lojistikVehicleMaintenancePlan",
      "lojistikVehicleMaintenanceWorkOrder",
      "lojistikVehicleMaintenanceSparePart",
      "lojistikVehicleMaintenanceChecklistResult",
      "lojistikVehicleFaultLog",
      "lojistikVehicleTire",
      "lojistikFuelLog",
      "lojistikCo2EmissionFactor",
      "lojistikTelematicConnection",
      "lojistikVehicleTelematicMap",
      "lojistikTelemetryEvent",
      "lojistikTelematicErrorLog",
      "lojistikShipmentTrip",
      "lojistikShipmentStop",
      "lojistikDeliveryProof",
      "lojistikRouteOptimizationJob",
      "lojistikTrackingEvent",
      // ── Turizm, Rent-a-Car, Otel PMS & B2B Partner Modülleri (Faz 1 & Faz 2 additive modelleri) ──
      "turizmPartnerCompany",
      "turizmPartnership",
      "turizmSharedResource",
      "turizmCrossReservation",
      "turizmRentVehicleClass",
      "turizmRentTariff",
      "turizmRentExtraService",
      "turizmRentPolicyConfig",
      "turizmRentReservation",
      "turizmRentConflictAttemptLog",
      "turizmRentContract",
      "turizmRentInspectionForm",
      "turizmRentDepositAndCharge",
      "turizmRentTollPassLog",
      "turizmRentKabisRecord",
      "turizmHotelRoomType",
      "turizmHotelRoom",
      "turizmHotelTariff",
      "turizmHotelPolicyConfig",
      "turizmHotelAllotment",
      "turizmHotelReservation",
      "turizmHotelConflictAttemptLog",
      "turizmHotelFolioItem",
      "turizmHotelHousekeepingTask",
      "turizmHotelKbsRecord",
      "turizmTourGuide",
      "turizmTourAgency",
      "turizmTourSeatLayout",
      "turizmTourPackage",
      "turizmTourPickupStop",
      "turizmTourBooking",
      "turizmTourPassenger",
      "turizmTourExpenseItem",
      "turizmTourConflictLog",
      "turizmTourFieldLog",
      "turizmPartnershipHistoryLog",
      "turizmPartnerSettlement",
      "turizmPartnerLedgerEntry",
      "turizmPartnerMessage",
      "turizmPartnerConflictLog",
      // ── Notlar ve Yapılacaklar Faz 1 additive modelleri ──
      "noteFolder",
      "noteTemplate",
      "noteVersion",
      "noteAttachment",
      "noteShare",
      "tag",
      "tagLink",
      "follow",
      "mention",
      "activityEvent",
      "taskStatusConfig",
      "taskChecklist",
      "checklistItem",
      "taskDependency",
      "taskComment",
      "noteWorkspaceConfig",
      "taskSavedView",
      "taskAutomationRule",
      "taskAutomationRunLog",
      "taskTimeEntry",
      "taskAnalyticsConfig",
      "userNotesTasksPrefs",
      "notesTasksAiConfig",
      "notesTasksAiConsent",
      "notesTasksAiUsageLog",
      "notesTasksAiDemoOutput",
      "calcEngineSetting",
      "pricingModelConfig",
      "priceTier",
      "rateCard",
      "unitOfMeasure",
      "unitOfMeasureConversion",
      "bundle",
      "bundleItem",
      "subscriptionPlan",
      "costComponent",
      "taxRate",
      "withholdingRate",
      "exchangeRate",
      "calcVariable",
      "pricingRule",
      "templateCategory",
      "calcTemplate",
      "questionnaireForm",
      "question",
      "calcLine",
      "quoteScenario",
      "quoteTermsTemplate",
      "quoteApprovalRequest",
      "quoteShareToken",
      "quoteCustomerResponse",
      "quotePdfArchive",
      "quoteConversionLog",
      "subscriptionBillingSchedule",
      "quoteActivityLog",
      "calendarCategory",
      "calendarAttendee",
      "calendarResource",
      "calendarResourceBooking",
      "calendarRecurrenceException",
      "calendarWorkingHours",
      "calendarHoliday",
      "calendarFeedToken",
      "calendarSavedFilter",
      "calendarShare",
      "calendarApprovalRule",
      "calendarReminder",
      "calendarReminderLog",
      "calendarMeetingTemplate",
      "calendarAgendaItem",
      "calendarSyncConfig",
      "calendarWebhookSubscription",
      "calendarWebhookDeliveryLog",
      "finCompany",
      "finFiscalPeriod",
      "finAccount",
      "finJournalEntry",
      "finJournalLine",
      "finCurrentAccount",
      "finCurrentAccountMovement",
      "finCashBankAccount",
      "finCashBankTransaction",
      "finBankStatementLine",
      "finBankMatchingRule",
      "finPaymentOrder",
      "finCashCount",
      "finCheckNote",
      "finLoan",
      "finLoanInstallment",
      "finInvoice",
      "finBudget",
      "finCostCenter",
      "finCostAllocation",
      "finFixedAsset",
      "finReconciliation",
      "finApprovalRule",
      "finApprovalRequest",
      "finAnomalyAlert",
      "finSimulationScenario",
      "finSmartDocument",
      "finPersonnelExpense",
      "finAuditChain",
      "finTeamMetric",
      "finRecurringSchedule",
      // ── Akıllı Beyaz Tahta & Zihin Haritası Modülü ──
      "board",
      "boardMember",
      "boardPermission",
      "boardObject",
      "boardConnection",
      "boardFrame",
      "boardLayer",
      "boardComment",
      "boardTag",
      "boardTemplate",
      "boardVersion",
      "boardHistory",
      "boardErpLink",
      "boardAttachment",
      "boardPresence",
      // ── Çoklu Arayüz Tasarım Sistemi ──
      "userUiPreference"
    ]

    // $queryRaw stats simülasyonu (yerel test için veritabanı kapalıyken istatistik grafiklerini çalıştırır)
    if (propStr === "$queryRaw" || propStr === "$queryRawUnsafe") {
      return async function (...args: any[]) {
        if (!process.env.DATABASE_URL) {
          return simulateQueryRawFallback(args)
        }
        try {
          return await (target as any)[prop].apply(target, args)
        } catch (err: any) {
          if (isPrismaOfflineError(err)) {
            return simulateQueryRawFallback(args)
          }
          throw err
        }
      }
    }

    if (fallbackModels.includes(propStr)) {
      const dbProp = target[propStr as keyof typeof target]

      // Şemada tanımlı değilse doğrudan local simülasyona yönlendir
      if (dbProp === undefined) {
        console.warn(`[DEVRESILIENCE] '${propStr}' şemada bulunamadı, yerel JSON DB kullanılıyor.`)
        return new ModelSimulate(propStr as keyof JsonDbData)
      }

      // Şemada varsa bile, bir metot çağrıldığında DB bağlantısı kopuksa (P1001) otomatik yakalamak için metotları sarmalayalım
      return new Proxy(dbProp as any, {
        get(modelTarget, modelProp) {
          const originalMethod = modelTarget[modelProp]
          if (typeof originalMethod !== "function") return originalMethod

          return async function (...args: any[]) {
            const now = Date.now()
            // Canlı demo ortamında veya veritabanı kapalı/eksik tabloluyken doğrudan JSON DB simülatörünü kullan
            if (
              !process.env.DATABASE_URL ||
              (isDbOfflineCached && now - lastOfflineCheck < OFFLINE_CACHE_MS) ||
              (isDemoEnvironment() && isDbOfflineCached)
            ) {
              const simulator = new ModelSimulate(propStr as keyof JsonDbData)
              const simMethod = (simulator as any)[modelProp]
              if (typeof simMethod === "function") {
                return await simMethod.apply(simulator, args)
              }
            }

            try {
              // 1. Orijinal Prisma çağrısını dene
              const result = await originalMethod.apply(modelTarget, args)
              isDbOfflineCached = false
              return result
            } catch (err: any) {
              if (isPrismaOfflineError(err) || isDemoEnvironment()) {
                isDbOfflineCached = true
                lastOfflineCheck = Date.now()
                console.warn(
                  `[DEVRESILIENCE] Veritabanı sorgusu başarısız veya tablo eksik (${err?.code || err?.name || "P1001/P2021"}). ` +
                  `'${propStr}.${String(modelProp)}' isteği güvenli yerel JSON DB'ye yönlendirildi.`
                )
                const simulator = new ModelSimulate(propStr as keyof JsonDbData)
                const simMethod = (simulator as any)[modelProp]
                if (typeof simMethod === "function") {
                  return await simMethod.apply(simulator, args)
                }
              }
              throw err // Diğer hataları normal fırlat
            }
          }
        }
      })
    }

    // Diğer tüm Prisma özellikleri/metotları için genel kurtarıcı proxy
    const originalValue = (target as any)[prop]
    if (typeof originalValue === "function") {
      return function (...args: any[]) {
        try {
          const res = originalValue.apply(target, args)
          if (res && typeof res.then === "function") {
            return res.catch((err: any) => {
              if (isPrismaOfflineError(err)) {
                console.warn("[DEVRESILIENCE] Ham Prisma raw sorgusu veritabanı kapalıyken yoksayıldı veya simüle edildi.")
                return []
              }
              throw err
            })
          }
          return res
        } catch (err: any) {
          if (isPrismaOfflineError(err)) {
            return []
          }
          throw err
        }
      }
    }

    return originalValue
  }
})

export const db = prisma

/**
 * Atomik çoklu koleksiyon okuma/yazma yardımcısı (Beyaz Tahta toplu kayıt/senkronizasyon için).
 * Tek bir JSON okuma ve tek bir disk yazma ile N nesne güncellemesini yüksek performansla kaydeder.
 */
export function runLocalDbBatch<T>(mutator: (data: JsonDbData) => { result: T; dirty?: boolean }): T {
  const data = readJsonDb()
  const { result, dirty } = mutator(data)
  if (dirty) {
    writeJsonDb(data)
  }
  return result
}


