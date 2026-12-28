import { NextRequest, NextResponse } from "next/server"
import { prisma, runLocalDbBatch } from "@/lib/db"
import { requireWhiteboardAuth, resolveBoardPermissions, canUserAccessErpResource } from "@/lib/whiteboard/permissions"
import {
  createErpRecordFromBoardObject,
  resolveErpLinksForUser,
  searchAccessibleErpRecords,
  syncBoardObjectToErp,
} from "@/lib/whiteboard/erpIntegration"
import { broadcastBoardEvent } from "@/lib/whiteboard/collaboration"
import { DEFAULT_SHAPE_STYLE, ERP_ENTITY_REGISTRY } from "@/lib/whiteboard/constants"
import type { Board, BoardErpLink, BoardObject, ChecklistItemData, ErpEntityType } from "@/lib/whiteboard/types"

export const dynamic = "force-dynamic"

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const { searchParams } = new URL(req.url)
  const mode = searchParams.get("mode") || "search"

  if (mode === "search") {
    const entityType = (searchParams.get("entityType") || "all") as ErpEntityType | "all"
    const query = searchParams.get("q") || ""
    const limit = Number(searchParams.get("limit") || 40)
    const items = await searchAccessibleErpRecords({
      ctx: auth.ctx,
      entityType,
      query,
      limit,
    })
    return NextResponse.json({ data: items, total: items.length })
  }

  // Board's resolved ERP links
  const raw = runLocalDbBatch((db) => ({
    result: (db.boardErpLink || []).filter((l: any) => l.boardId === id) as BoardErpLink[],
    dirty: false,
  }))
  const resolved = await resolveErpLinksForUser(auth.ctx, raw)
  return NextResponse.json({ data: resolved })
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("update")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const check = runLocalDbBatch((db) => {
    const board = (db.board || []).find((b: Board) => b.id === id && !b.isDeleted)
    if (!board) return { result: null, dirty: false }
    return {
      result: {
        board,
        permissions: (db.boardPermission || []).filter((p: any) => p.boardId === id),
      },
      dirty: false,
    }
  })

  if (!check) return NextResponse.json({ error: "Pano bulunamadı." }, { status: 404 })
  const eff = await resolveBoardPermissions(auth.ctx, check.board, check.permissions)
  if (!eff.canEdit) {
    return NextResponse.json({ error: "Bu panoda ERP bağlantısı düzenleme yetkiniz yok." }, { status: 403 })
  }

  try {
    const body = await req.json()
    const action = body.action || "link_existing"

    // 1. Mevcut ERP kaydına bağla
    if (action === "link_existing") {
      const entityType = body.entityType as ErpEntityType
      const recordId = String(body.recordId || "")
      const objectId = String(body.objectId || "")
      const meta = ERP_ENTITY_REGISTRY[entityType]
      if (!meta || !recordId || !objectId) {
        return NextResponse.json({ error: "entityType, recordId ve objectId gereklidir." }, { status: 400 })
      }
      const allowed = await canUserAccessErpResource(auth.ctx, meta.permissionResource, "read")
      if (!allowed) {
        return NextResponse.json({ error: "Bu ERP modülüne erişim yetkiniz yok." }, { status: 403 })
      }

      const now = new Date().toISOString()
      const linkId = `wb-link-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
      const linkRecord: BoardErpLink = {
        id: linkId,
        boardId: id,
        objectId,
        erpEntityType: entityType,
        erpRecordId: recordId,
        erpRecordTitle: body.recordTitle || meta.label,
        erpModuleUrl: body.moduleUrl || meta.baseUrl,
        syncDirection: meta.supportsBidirectionalSync ? "bidirectional" : "reference",
        syncStatus: "synced",
        lastSyncHash: null,
        lastSyncedAt: now,
        createdById: auth.ctx.userId,
        createdAt: now,
        updatedAt: now,
      }

      const [hydrated] = await resolveErpLinksForUser(auth.ctx, [linkRecord])
      if (hydrated.liveSnapshot && !hydrated.liveSnapshot.authorized) {
        return NextResponse.json({ error: "Bu ERP kaydına erişim yetkiniz bulunmamaktadır." }, { status: 403 })
      }

      runLocalDbBatch((db) => {
        if (!Array.isArray(db.boardErpLink)) db.boardErpLink = []
        db.boardErpLink = db.boardErpLink.filter(
          (l: any) => !(l.boardId === id && l.objectId === objectId)
        )
        const { liveSnapshot: _snap, ...persistedLink } = hydrated
        db.boardErpLink.push(persistedLink)

        if (Array.isArray(db.boardObject)) {
          db.boardObject = db.boardObject.map((o: any) => {
            if (o.id !== objectId) return o
            return {
              ...o,
              content: {
                ...o.content,
                title: hydrated.liveSnapshot?.title || o.content?.title,
                status: hydrated.liveSnapshot?.status ?? o.content?.status,
                erpLinkId: linkId,
              },
              version: (o.version || 1) + 1,
              updatedAt: now,
            }
          })
        }
        return { result: true, dirty: true }
      })

      broadcastBoardEvent({ boardId: id, event: "erp_synced", payload: { boardId: id, link: hydrated } })
      return NextResponse.json({ data: hydrated }, { status: 201 })
    }

    // 2. Nesneden yeni gerçek ERP kaydı oluştur
    if (action === "create_record") {
      const { link, createdRecord } = await createErpRecordFromBoardObject({
        ctx: auth.ctx,
        boardId: id,
        objectId: String(body.objectId),
        branchId: check.board.branchId,
        input: body.input,
      })
      return NextResponse.json({ data: link, record: createdRecord }, { status: 201 })
    }

    // 3. Kontrol listesi maddelerini topluca ERP görevlerine dönüştür
    if (action === "convert_checklist") {
      const objectId = String(body.objectId || "")
      const obj = runLocalDbBatch((db) => ({
        result: (db.boardObject || []).find((o: BoardObject) => o.id === objectId && o.boardId === id) as BoardObject | undefined,
        dirty: false,
      }))
      if (!obj || !Array.isArray(obj.content.checklistItems)) {
        return NextResponse.json({ error: "Kontrol listesi nesnesi bulunamadı." }, { status: 404 })
      }
      const canCreateTodo = await canUserAccessErpResource(auth.ctx, "todos", "create")
      if (!canCreateTodo) {
        return NextResponse.json({ error: "ERP görevi oluşturma yetkiniz yok." }, { status: 403 })
      }

      const createdTodos: any[] = []
      const updatedItems: ChecklistItemData[] = []
      for (const item of obj.content.checklistItems) {
        if (item.linkedTodoId || !item.text.trim()) {
          updatedItems.push(item)
          continue
        }
        const todo = await prisma.todo.create({
          data: {
            userId: auth.ctx.userId,
            branchId: check.board.branchId,
            assigneeId: item.assigneeId || obj.content.assigneeId || auth.ctx.userId,
            title: item.text,
            description: `${obj.content.title || "Kontrol Listesi"} listesinden oluşturuldu`,
            priority: item.priority || obj.content.priority || "medium",
            status: item.done ? "completed" : "pending",
            dueDate: item.dueDate || obj.content.dueDate || null,
            recordType: check.board.projectId ? "project" : check.board.customerId ? "customer" : null,
            recordId: check.board.projectId || check.board.customerId || null,
            sourceBoardId: id,
            sourceObjectId: objectId,
            visibility: "workspace",
            isDeleted: false,
          } as any,
        })
        createdTodos.push(todo)
        updatedItems.push({ ...item, linkedTodoId: todo.id })
      }

      runLocalDbBatch((db) => {
        db.boardObject = (db.boardObject || []).map((o: any) =>
          o.id === objectId
            ? { ...o, content: { ...o.content, checklistItems: updatedItems }, version: (o.version || 1) + 1 }
            : o
        )
        return { result: true, dirty: true }
      })

      return NextResponse.json({ createdCount: createdTodos.length, checklistItems: updatedItems, todos: createdTodos })
    }

    // 4. Proje görevlerini panoya ERP kartları olarak aktar (Bölüm 5.4)
    if (action === "import_project_tasks") {
      const projectId = String(body.projectId || check.board.projectId || "")
      if (!projectId) return NextResponse.json({ error: "Proje ID gereklidir." }, { status: 400 })
      const canReadProj = await canUserAccessErpResource(auth.ctx, "projects", "read")
      if (!canReadProj) return NextResponse.json({ error: "Proje okuma yetkiniz yok." }, { status: 403 })

      const [project, todos] = await Promise.all([
        prisma.project.findUnique({ where: { id: projectId } }),
        prisma.todo.findMany({ take: 150 }),
      ])
      if (!project) return NextResponse.json({ error: "Proje bulunamadı." }, { status: 404 })

      const projNameLower = String(project.name || "").toLowerCase().split(" ")[0] || ""
      const relatedTodos = (todos as any[])
        .filter(
          (t) =>
            !t.isDeleted &&
            ((t.recordType === "project" && t.recordId === projectId) ||
              (projNameLower.length >= 4 && String(t.title || "").toLowerCase().includes(projNameLower)))
        )
        .slice(0, 6)

      const now = new Date().toISOString()
      const startX = typeof body.x === "number" ? body.x : 120
      const startY = typeof body.y === "number" ? body.y : 120

      const createdObjects: BoardObject[] = []
      const createdLinks: BoardErpLink[] = []

      runLocalDbBatch((db) => {
        const layer = (db.boardLayer || []).find((l: any) => l.boardId === id)
        const layerId = layer?.id || "layer-default"

        relatedTodos.forEach((t, idx) => {
          const objId = `wb-imp-${Date.now().toString(36)}-${idx}`
          const linkId = `wb-link-imp-${Date.now().toString(36)}-${idx}`
          const col = idx % 3
          const row = Math.floor(idx / 3)
          const obj: BoardObject = {
            id: objId,
            boardId: id,
            type: "erp_card",
            x: startX + col * 310,
            y: startY + row * 175,
            width: 285,
            height: 148,
            rotation: 0,
            zIndex: 20 + idx,
            layerId,
            frameId: null,
            groupId: null,
            parentNodeId: null,
            side: null,
            collapsed: false,
            locked: false,
            hidden: false,
            style: { ...DEFAULT_SHAPE_STYLE, backgroundColor: "#FFFFFF", borderColor: "#1267E6", borderWidth: 2, borderRadius: 16 },
            content: {
              title: t.title,
              description: t.description || "",
              status: t.status || "pending",
              priority: t.priority || "medium",
              assigneeId: t.assigneeId ?? null,
              dueDate: t.dueDate ?? null,
              erpLinkId: linkId,
            },
            tagIds: [],
            version: 1,
            createdById: auth.ctx.userId,
            updatedById: auth.ctx.userId,
            createdAt: now,
            updatedAt: now,
          }
          const link: BoardErpLink = {
            id: linkId,
            boardId: id,
            objectId: objId,
            erpEntityType: "todo",
            erpRecordId: t.id,
            erpRecordTitle: t.title,
            erpModuleUrl: `/dashboard/todos?id=${encodeURIComponent(t.id)}`,
            syncDirection: "bidirectional",
            syncStatus: "synced",
            lastSyncHash: null,
            lastSyncedAt: now,
            createdById: auth.ctx.userId,
            createdAt: now,
            updatedAt: now,
          }
          createdObjects.push(obj)
          createdLinks.push(link)
          db.boardObject!.push(obj)
          db.boardErpLink!.push(link)
        })
        return { result: true, dirty: createdObjects.length > 0 }
      })

      const resolved = await resolveErpLinksForUser(auth.ctx, createdLinks)
      return NextResponse.json({
        importedCount: createdObjects.length,
        objects: createdObjects.map((o, i) => ({
          ...o,
          content: { ...o.content, erpSnapshot: resolved[i]?.liveSnapshot ?? null },
        })),
        links: resolved,
      })
    }

    // 5. Manuel çift yönlü senkronizasyon
    if (action === "sync_now") {
      const objectId = body.objectId ? String(body.objectId) : null
      const { links, objects } = runLocalDbBatch((db) => ({
        result: {
          links: (db.boardErpLink || []).filter(
            (l: any) => l.boardId === id && (!objectId || l.objectId === objectId)
          ) as BoardErpLink[],
          objects: (db.boardObject || []).filter((o: any) => o.boardId === id) as BoardObject[],
        },
        dirty: false,
      }))

      if (body.direction === "board_to_erp") {
        for (const l of links) {
          const obj = objects.find((o) => o.id === l.objectId)
          if (obj) await syncBoardObjectToErp({ ctx: auth.ctx, link: l, obj })
        }
      }

      const resolved = await resolveErpLinksForUser(auth.ctx, links)
      return NextResponse.json({ data: resolved })
    }

    return NextResponse.json({ error: "Bilinmeyen ERP işlemi." }, { status: 400 })
  } catch (err: any) {
    console.error("[POST /api/whiteboards/[id]/erp]", err)
    return NextResponse.json({ error: err?.message || "ERP işlemi başarısız." }, { status: 500 })
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireWhiteboardAuth("update")
  if (auth instanceof NextResponse) return auth
  const { id } = await context.params

  const { searchParams } = new URL(req.url)
  const objectId = searchParams.get("objectId")
  const linkId = searchParams.get("linkId")
  if (!objectId && !linkId) {
    return NextResponse.json({ error: "objectId veya linkId gereklidir." }, { status: 400 })
  }

  runLocalDbBatch((db) => {
    db.boardErpLink = (db.boardErpLink || []).filter(
      (l: any) =>
        !(l.boardId === id && ((objectId && l.objectId === objectId) || (linkId && l.id === linkId)))
    )
    if (objectId && Array.isArray(db.boardObject)) {
      db.boardObject = db.boardObject.map((o: any) => {
        if (o.id !== objectId) return o
        const nextContent = { ...(o.content || {}) }
        delete nextContent.erpLinkId
        delete nextContent.erpSnapshot
        return { ...o, content: nextContent, version: (o.version || 1) + 1 }
      })
    }
    return { result: true, dirty: true }
  })

  return NextResponse.json({ success: true })
}
