/**
 * Sunum ERP — Akıllı Beyaz Tahta ve Zihin Haritası Sistemi
 * Kapsamlı Tip Tanımları (Tüm 15 Veri Varlığı, Araçlar, ERP Bağlantıları, İş Birliği, Export)
 */

export type BoardVisibility =
  | "personal"
  | "team"
  | "department"
  | "project"
  | "shared"
  | "private"

export type BoardCategory =
  | "general"
  | "project"
  | "sales"
  | "operation"
  | "strategy"
  | "mindmap"
  | "meeting"
  | "planning"

export type BoardObjectType =
  | "sticky"
  | "text"
  | "shape"
  | "mindmap_node"
  | "table"
  | "checklist"
  | "image"
  | "file"
  | "drawing"
  | "erp_card"

export type ShapeKind =
  | "rectangle"
  | "rounded_rectangle"
  | "circle"
  | "ellipse"
  | "diamond"
  | "triangle"
  | "hexagon"
  | "bracket_left"
  | "bracket_right"
  | "arrow_right"
  | "arrow_left"
  | "arrow_double"
  | "speech_bubble"
  | "line"
  | "flow_start_end"
  | "flow_decision"
  | "flow_process"
  | "flow_data"
  | "flow_document"
  | "flow_database"

export type ConnectorLineType = "straight" | "elbow" | "curved"
export type ConnectorArrowType = "none" | "arrow" | "diamond" | "circle"
export type ConnectorAnchorSide = "auto" | "top" | "right" | "bottom" | "left" | "custom"
export type ConnectorStrokeStyle = "solid" | "dashed" | "dotted"

export type MindMapDirection = "horizontal" | "vertical" | "radial" | "manual"
export type MindMapSide = "root" | "left" | "right" | "top" | "bottom"

export type ToolMode =
  | "select"
  | "pan"
  | "sticky"
  | "text"
  | "shape"
  | "connector"
  | "mindmap"
  | "drawing"
  | "table"
  | "checklist"
  | "image"
  | "file"
  | "frame"
  | "section"

export type ErpEntityType =
  | "task"
  | "todo"
  | "note"
  | "calendar_event"
  | "customer"
  | "project"
  | "operation"
  | "quote"
  | "calculation"
  | "finance"
  | "income_expense"
  | "inventory"
  | "product"
  | "department"
  | "personnel"
  | "support_ticket"
  | "file"

export type ErpSyncDirection = "bidirectional" | "board_to_erp" | "erp_to_board" | "reference"
export type ErpSyncStatus = "synced" | "pending" | "conflict" | "missing_record" | "unauthorized"

export type BoardPermissionRole = "viewer" | "commenter" | "editor" | "manager" | "admin"
export type ShareTargetType = "user" | "department" | "role"

export interface ViewportState {
  x: number
  y: number
  zoom: number
}

export interface BoardSettings {
  gridEnabled: boolean
  snapToGrid: boolean
  snapToObject: boolean
  gridSize: number
  backgroundPattern: "dots" | "grid" | "plain"
  defaultViewport?: ViewportState
  minimapCorner?: "bottom-right" | "bottom-left" | "top-right"
}

export interface Board {
  id: string
  title: string
  description: string
  category: BoardCategory
  visibility: BoardVisibility
  department: string | null
  branchId: string
  ownerId: string
  ownerName?: string
  projectId: string | null
  customerId: string | null
  favoriteByUserIds: string[]
  isArchived: boolean
  isDeleted: boolean
  settings: BoardSettings
  revision: number
  lastOpenedAt: string | null
  createdAt: string
  updatedAt: string
  // Hydrated summary counts (computed by API)
  objectCount?: number
  erpLinkCount?: number
  memberCount?: number
  isFavorite?: boolean
  effectivePermissions?: EffectiveBoardPermissions
}

export interface EffectiveBoardPermissions {
  canView: boolean
  canEdit: boolean
  canComment: boolean
  canShare: boolean
  canDelete: boolean
  isAdmin: boolean
  role: BoardPermissionRole | "owner"
}

export interface BoardMember {
  id: string
  boardId: string
  targetType: ShareTargetType
  targetId: string
  targetLabel: string
  role: BoardPermissionRole
  addedById: string
  createdAt: string
  updatedAt: string
}

export interface BoardPermission {
  id: string
  boardId: string
  targetType: ShareTargetType
  targetId: string
  targetLabel?: string
  canView: boolean
  canEdit: boolean
  canComment: boolean
  canShare: boolean
  canDelete: boolean
  isAdmin: boolean
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}

export interface BoardObjectStyle {
  backgroundColor: string
  borderColor: string
  borderWidth: number
  borderStyle: "solid" | "dashed" | "dotted"
  textColor: string
  fontSize: number
  fontWeight: "normal" | "medium" | "semibold" | "bold"
  fontStyle?: "normal" | "italic"
  textAlign: "left" | "center" | "right"
  opacity: number
  borderRadius: number
  shadow?: "none" | "sm" | "md"
  shapeKind?: ShapeKind
  iconName?: string
  strokeColor?: string
  strokeWidth?: number
  headerColor?: string
}

export interface TableCellData {
  text: string
  bgColor?: string
  textColor?: string
  bold?: boolean
  italic?: boolean
  align?: "left" | "center" | "right"
  rowSpan?: number
  colSpan?: number
  hiddenByMerge?: boolean
}

export interface TableData {
  rows: number
  cols: number
  headerRow: boolean
  cells: TableCellData[][]
}

export interface ChecklistItemData {
  id: string
  text: string
  done: boolean
  assigneeId?: string | null
  assigneeName?: string | null
  dueDate?: string | null
  priority?: "low" | "medium" | "high" | "urgent"
  linkedTodoId?: string | null
}

export interface DrawingStroke {
  points: Array<{ x: number; y: number }>
  color: string
  width: number
}

export interface ImageCropRect {
  x: number // 0..100 percentage
  y: number
  width: number
  height: number
}

export interface ErpLiveSnapshot {
  entityType: ErpEntityType
  entityLabel: string
  moduleLabel: string
  recordId: string
  title: string
  subtitle?: string | null
  status?: string | null
  priority?: string | null
  assigneeId?: string | null
  assigneeName?: string | null
  dueDate?: string | null
  startDate?: string | null
  amount?: number | null
  currency?: string | null
  url: string
  exists: boolean
  authorized: boolean
  syncStatus: ErpSyncStatus
  lastSyncedAt?: string | null
}

export interface BoardObjectContent {
  title?: string
  text?: string
  description?: string
  category?: string
  assigneeId?: string | null
  assigneeName?: string | null
  dueDate?: string | null
  startDate?: string | null
  priority?: "low" | "medium" | "high" | "urgent"
  status?: string | null
  linkUrl?: string | null
  // Table
  tableData?: TableData
  // Checklist
  checklistItems?: ChecklistItemData[]
  // Drawing
  strokes?: DrawingStroke[]
  // Image / File
  attachmentId?: string | null
  fileUrl?: string | null
  fileName?: string | null
  mimeType?: string | null
  sizeBytes?: number | null
  crop?: ImageCropRect | null
  // Mind Map
  mindMapDirection?: MindMapDirection
  mindMapOrder?: number
  // Group collapse metadata
  collapsedGroupLabel?: string
  // ERP link reference
  erpLinkId?: string | null
  erpSnapshot?: ErpLiveSnapshot | null
}

export interface BoardObject {
  id: string
  boardId: string
  type: BoardObjectType
  x: number
  y: number
  width: number
  height: number
  rotation: number
  zIndex: number
  layerId: string
  frameId: string | null
  groupId: string | null
  parentNodeId: string | null // For Mind Map tree hierarchy
  side: MindMapSide | null
  collapsed: boolean // Mind map branch collapse OR group collapse marker
  groupCollapsed?: boolean
  locked: boolean
  hidden: boolean
  style: BoardObjectStyle
  content: BoardObjectContent
  tagIds: string[]
  version: number
  createdById: string
  updatedById: string
  createdAt: string
  updatedAt: string
}

export interface BoardConnection {
  id: string
  boardId: string
  sourceObjectId: string
  targetObjectId: string
  sourceAnchor: ConnectorAnchorSide
  targetAnchor: ConnectorAnchorSide
  sourceAnchorOffset?: { x: number; y: number } | null
  targetAnchorOffset?: { x: number; y: number } | null
  lineType: ConnectorLineType
  startArrow: ConnectorArrowType
  endArrow: ConnectorArrowType
  bidirectional: boolean
  label: string
  color: string
  strokeWidth: number
  strokeStyle: ConnectorStrokeStyle
  isMindMapEdge: boolean
  version: number
  createdById: string
  createdAt: string
  updatedAt: string
}

export interface BoardFrame {
  id: string
  boardId: string
  title: string
  sectionType: "frame" | "section"
  description: string
  x: number
  y: number
  width: number
  height: number
  color: string
  borderColor: string
  headerBg: string
  zIndex: number
  layerId: string
  orderIndex: number
  locked: boolean
  hidden: boolean
  collapsed: boolean
  version: number
  createdById: string
  createdAt: string
  updatedAt: string
}

export interface BoardLayer {
  id: string
  boardId: string
  name: string
  orderIndex: number
  visible: boolean
  locked: boolean
  opacity: number
  color: string
  createdById: string
  createdAt: string
  updatedAt: string
}

export interface BoardComment {
  id: string
  boardId: string
  objectId: string | null
  frameId: string | null
  parentCommentId: string | null
  authorId: string
  authorName: string
  authorAvatar: string | null
  content: string
  mentions: string[]
  resolved: boolean
  resolvedById: string | null
  resolvedAt: string | null
  x: number | null
  y: number | null
  createdAt: string
  updatedAt: string
}

export interface BoardTag {
  id: string
  boardId: string | null
  name: string
  color: string
  category: string | null
  createdById: string
  createdAt: string
}

export interface BoardTemplateBlueprint {
  layers: Array<Omit<BoardLayer, "boardId" | "createdById" | "createdAt" | "updatedAt">>
  frames: Array<Omit<BoardFrame, "boardId" | "createdById" | "createdAt" | "updatedAt" | "version">>
  objects: Array<Omit<BoardObject, "boardId" | "createdById" | "updatedById" | "createdAt" | "updatedAt" | "version">>
  connections: Array<Omit<BoardConnection, "boardId" | "createdById" | "createdAt" | "updatedAt" | "version">>
}

export interface BoardTemplate {
  id: string
  name: string
  description: string
  category:
    | "brainstorming"
    | "mindmap"
    | "planning"
    | "strategy"
    | "process"
    | "org"
    | "meeting"
    | "sales"
    | "risk"
  scope: "system" | "personal" | "team"
  isSystem: boolean
  icon: string
  previewColor: string
  tags: string[]
  ownerId: string | null
  branchId: string | null
  blueprint: BoardTemplateBlueprint
  usageCount: number
  createdAt: string
  updatedAt: string
}

export interface BoardSnapshotPayload {
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
  settings: BoardSettings
}

export interface BoardVersion {
  id: string
  boardId: string
  versionNumber: number
  name: string
  description: string
  snapshot: BoardSnapshotPayload
  objectCount: number
  connectionCount: number
  frameCount: number
  createdById: string
  createdByName: string
  isAutoSnapshot: boolean
  restoredFromVersionId: string | null
  createdAt: string
}

export interface BoardVersionDiff {
  fromVersion: Pick<BoardVersion, "id" | "versionNumber" | "name" | "createdAt" | "createdByName">
  toVersion: Pick<BoardVersion, "id" | "versionNumber" | "name" | "createdAt" | "createdByName">
  addedObjects: Array<{ id: string; type: BoardObjectType; title: string }>
  removedObjects: Array<{ id: string; type: BoardObjectType; title: string }>
  modifiedObjects: Array<{ id: string; type: BoardObjectType; title: string; changedFields: string[] }>
  addedFrames: number
  removedFrames: number
  addedConnections: number
  removedConnections: number
}

export interface BoardHistory {
  id: string
  boardId: string
  actionType: string
  summary: string
  entityType: "board" | "object" | "connection" | "frame" | "layer" | "comment" | "version" | "erp_link" | "permission"
  entityId: string | null
  actorId: string
  actorName: string
  details?: Record<string, unknown> | null
  createdAt: string
}

export interface BoardErpLink {
  id: string
  boardId: string
  objectId: string
  erpEntityType: ErpEntityType
  erpRecordId: string
  erpRecordTitle: string
  erpModuleUrl: string
  syncDirection: ErpSyncDirection
  syncStatus: ErpSyncStatus
  lastSyncHash: string | null
  lastSyncedAt: string | null
  metadata?: Record<string, unknown> | null
  createdById: string
  createdAt: string
  updatedAt: string
  liveSnapshot?: ErpLiveSnapshot | null
}

export interface BoardAttachment {
  id: string
  boardId: string
  objectId: string | null
  fileName: string
  originalName: string
  mimeType: string
  sizeBytes: number
  storageUrl: string
  libraryFileId: string | null
  description: string
  uploadedById: string
  createdAt: string
}

export interface BoardPresence {
  id: string
  boardId: string
  userId: string
  fullName: string
  avatarUrl: string | null
  color: string
  cursorX: number
  cursorY: number
  selectedObjectIds: string[]
  activeTool: ToolMode | null
  lastSeenAt: string
  isOnline: boolean
}

export interface HydratedBoardPayload {
  board: Board
  objects: BoardObject[]
  connections: BoardConnection[]
  frames: BoardFrame[]
  layers: BoardLayer[]
  comments: BoardComment[]
  tags: BoardTag[]
  members: BoardMember[]
  permissions: BoardPermission[]
  versions: Array<Omit<BoardVersion, "snapshot">>
  history: BoardHistory[]
  erpLinks: BoardErpLink[]
  attachments: BoardAttachment[]
  presence: BoardPresence[]
  effectivePermissions: EffectiveBoardPermissions
}

export interface BoardSyncOperation {
  baseRevision: number
  clientId: string
  summary?: string
  upsertObjects?: BoardObject[]
  deleteObjectIds?: string[]
  upsertConnections?: BoardConnection[]
  deleteConnectionIds?: string[]
  upsertFrames?: BoardFrame[]
  deleteFrameIds?: string[]
  upsertLayers?: BoardLayer[]
  deleteLayerIds?: string[]
  upsertTags?: BoardTag[]
  deleteTagIds?: string[]
  boardMeta?: Partial<Pick<Board, "title" | "description" | "category" | "visibility" | "settings" | "projectId" | "customerId">>
}

export interface BoardConflictItem {
  entityType: "object" | "frame" | "connection"
  entityId: string
  localVersion: number
  serverVersion: number
  resolution: "merged" | "server_newer"
  changedFields: string[]
}

export interface BoardSyncResult {
  revision: number
  savedAt: string
  conflicts: BoardConflictItem[]
  mergedObjects: BoardObject[]
  mergedConnections: BoardConnection[]
  mergedFrames: BoardFrame[]
  mergedLayers: BoardLayer[]
}

export interface ErpEntityMeta {
  type: ErpEntityType
  label: string
  pluralLabel: string
  moduleLabel: string
  permissionResource: string
  baseUrl: string
  supportsCreate: boolean
  supportsBidirectionalSync: boolean
  requiresApprovalForCreate?: boolean
}

export interface AlignmentGuide {
  orientation: "vertical" | "horizontal"
  position: number
  start: number
  end: number
  kind: "edge" | "center" | "spacing"
  label?: string
}
