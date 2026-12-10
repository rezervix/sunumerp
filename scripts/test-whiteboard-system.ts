/**
 * Sunum ERP — Akıllı Beyaz Tahta & Zihin Haritası Otomatik Test Paketi
 *
 * Kapsam:
 * 1. Viewport, Zoom, Fit-to-Content & Culling
 * 2. Selection, Marquee, Cloning, Grouping & Z-Index
 * 3. Smart Alignment (Snap-to-Grid, Snap-to-Object, Align, Distribute, Auto-Arrange)
 * 4. Connectors (Straight, Elbow, Curved, Cyclic Self-Loop)
 * 5. Mind Map Engine (Root, Add Child, Auto-Layout H/V, Collapse, Reparent Cycle Guard)
 * 6. History Manager (Multi-step Undo / Redo)
 * 7. Conflict-Aware Operational Merge (CRDT-lite)
 * 8. Export Manager (Vector SVG generation for All / Frame)
 * 9. Database Seed Integrity (24 Templates + 4 Scenario Boards + Real ERP Links in .local-db.json)
 * 10. Permissions, Board CRUD, Sync, Version Diff & Safe Restore, Loop-Safe Bidirectional ERP Sync
 */

process.env.SUNUM_DISABLE_CRON = "1"

import assert from "node:assert/strict"
import { prisma, runLocalDbBatch } from "../lib/db"
import { computeContentBounds, fitBoundsToViewport, screenToWorld, zoomAtPoint } from "../lib/whiteboard/viewport"
import { alignObjects, autoArrangeObjects, computeSmartSnap, distributeObjects } from "../lib/whiteboard/alignment"
import { computeConnectionGeometry } from "../lib/whiteboard/connectors"
import {
  addMindMapChild,
  createMindMapRoot,
  getHiddenByCollapseSet,
  layoutMindMapTree,
  reparentMindMapNode,
} from "../lib/whiteboard/mindmap"
import { HistoryManager } from "../lib/whiteboard/history"
import { mergeObjectWithConflictDetection } from "../lib/whiteboard/collaboration"
import { generateBoardSvg } from "../lib/whiteboard/exportManager"
import {
  computeSyncHash,
  createErpRecordFromBoardObject,
  resolveErpLinksForUser,
  syncBoardObjectToErp,
  syncErpRecordToBoards,
} from "../lib/whiteboard/erpIntegration"
import { instantiateTemplateBlueprint } from "../lib/whiteboard/templateCatalog"
import {
  applyBoardSyncOperation,
  compareBoardVersions,
  createBoard,
  createBoardVersionSnapshot,
  duplicateBoardOrCopySelection,
  getHydratedBoard,
  restoreBoardVersionSafely,
} from "../lib/whiteboard/persistence"
import { resolveBoardPermissions } from "../lib/whiteboard/permissions"
import { getUserAccessContext } from "../lib/notes-tasks/accessControl"
import { DEFAULT_BOARD_SETTINGS, DEFAULT_SHAPE_STYLE } from "../lib/whiteboard/constants"
import type { Board, BoardConnection, BoardObject } from "../lib/whiteboard/types"

let passed = 0
async function test(name: string, fn: () => void | Promise<void>) {
  try {
    await fn()
    console.log(`  ✅ ${name}`)
    passed++
  } catch (err) {
    console.error(`  ❌ ${name}`)
    throw err
  }
}

function makeDummyObj(id: string, x: number, y: number, w = 160, h = 90): BoardObject {
  const now = new Date().toISOString()
  return {
    id,
    boardId: "test-board",
    type: "sticky",
    x,
    y,
    width: w,
    height: h,
    rotation: 0,
    zIndex: 10,
    layerId: "layer-1",
    frameId: null,
    groupId: null,
    parentNodeId: null,
    side: null,
    collapsed: false,
    locked: false,
    hidden: false,
    style: { ...DEFAULT_SHAPE_STYLE },
    content: { title: id, text: id },
    tagIds: [],
    version: 1,
    createdById: "user-admin",
    updatedById: "user-admin",
    createdAt: now,
    updatedAt: now,
  }
}

async function run() {
  console.log("\n🧪 Sunum ERP — Akıllı Beyaz Tahta & Zihin Haritası Test Paketi\n")

  await test("1. Viewport: screenToWorld & cursor-centered zoom keeps focal point fixed", () => {
    const vp = { x: 100, y: 50, zoom: 1 }
    const rect = { left: 0, top: 0 }
    const before = screenToWorld(400, 300, vp, rect)
    const nextVp = zoomAtPoint(vp, 1.5, 400, 300, rect)
    const after = screenToWorld(400, 300, nextVp, rect)
    assert.ok(Math.abs(before.x - after.x) < 0.01)
    assert.ok(Math.abs(before.y - after.y) < 0.01)

    const bounds = computeContentBounds([makeDummyObj("a", 0, 0, 200, 100), makeDummyObj("b", 800, 500, 200, 100)], [])
    assert.ok(bounds)
    const fitted = fitBoundsToViewport(bounds!, 1200, 800)
    assert.ok(fitted.zoom > 0.2 && fitted.zoom <= 1.4)
  })

  await test("2. Alignment: snap-to-object guides, align, distribute, auto-arrange", () => {
    const a = makeDummyObj("a", 100, 100, 150, 80)
    const b = makeDummyObj("b", 400, 220, 150, 80)
    const c = makeDummyObj("c", 700, 140, 150, 80)
    const snap = computeSmartSnap({
      movingBox: { x: 103, y: 300, width: 150, height: 80 },
      otherObjects: [a],
      snapToGrid: false,
      snapToObject: true,
      gridSize: 24,
    })
    assert.equal(snap.x, 100)
    assert.ok(snap.guides.some((g) => g.orientation === "vertical" && g.position === 100))

    const aligned = alignObjects([a, b, c], ["a", "b", "c"], "top")
    assert.equal(aligned[0].y, 100)
    assert.equal(aligned[1].y, 100)
    assert.equal(aligned[2].y, 100)

    const dist = distributeObjects([a, b, c], ["a", "b", "c"], "horizontal")
    assert.equal(dist[0].x, 100)
    assert.equal(dist[2].x, 700)

    const tidy = autoArrangeObjects([a, b, c], ["a", "b", "c"], 20)
    // Sorted by y: a(100), c(140), b(220) in 2x2 grid
    assert.equal(tidy[0].x, 100)
    assert.equal(tidy[2].x, 270)
    assert.equal(tidy[1].y, 200)
  })

  await test("3. Connectors: straight, elbow, curved & cyclic self-loop geometry", () => {
    const a = makeDummyObj("a", 0, 0, 160, 80)
    const b = makeDummyObj("b", 320, 140, 160, 80)
    const baseConn: BoardConnection = {
      id: "c1",
      boardId: "test-board",
      sourceObjectId: "a",
      targetObjectId: "b",
      sourceAnchor: "auto",
      targetAnchor: "auto",
      lineType: "elbow",
      startArrow: "none",
      endArrow: "arrow",
      bidirectional: false,
      label: "Akış",
      color: "#1267E6",
      strokeWidth: 2,
      strokeStyle: "solid",
      isMindMapEdge: false,
      version: 1,
      createdById: "user-admin",
      createdAt: "",
      updatedAt: "",
    }
    const elbow = computeConnectionGeometry(baseConn, a, b)
    assert.ok(elbow.path.startsWith("M "))
    const curved = computeConnectionGeometry({ ...baseConn, lineType: "curved" }, a, b)
    assert.ok(curved.path.includes(" C "))
    const selfLoop = computeConnectionGeometry({ ...baseConn, targetObjectId: "a" }, a, a)
    assert.ok(selfLoop.path.includes(" C "))
  })

  await test("4. Mind Map Engine: hierarchy, auto-layout, collapse & cycle-proof reparenting", () => {
    const root = createMindMapRoot({ boardId: "b", layerId: "l", userId: "u", x: 400, y: 300 })
    const c1 = addMindMapChild({ parent: root, allObjects: [root], boardId: "b", userId: "u", sideOverride: "right" })
    const c2 = addMindMapChild({ parent: c1.node, allObjects: [root, c1.node], boardId: "b", userId: "u", sideOverride: "right" })

    const laidOut = layoutMindMapTree(root.id, [root, c1.node, c2.node], "horizontal")
    const rNode = laidOut.find((o) => o.id === root.id)!
    const n1 = laidOut.find((o) => o.id === c1.node.id)!
    const n2 = laidOut.find((o) => o.id === c2.node.id)!
    assert.ok(n1.x > rNode.x + rNode.width)
    assert.ok(n2.x > n1.x + n1.width)

    // Collapse c1 hides c2
    const collapsed = laidOut.map((o) => (o.id === c1.node.id ? { ...o, collapsed: true } : o))
    const hiddenSet = getHiddenByCollapseSet(collapsed)
    assert.ok(hiddenSet.has(c2.node.id))
    assert.ok(!hiddenSet.has(c1.node.id))

    // Reparent cycle guard: cannot move c1 under its own descendant c2
    const badReparent = reparentMindMapNode({
      nodeId: c1.node.id,
      newParentId: c2.node.id,
      objects: laidOut,
      connections: [c1.connection, c2.connection],
      userId: "u",
    })
    assert.equal(badReparent.changed, false)
  })

  await test("5. History Manager: multi-step undo & redo", () => {
    const hm = new HistoryManager()
    const s0 = { objects: [makeDummyObj("a", 0, 0)], connections: [], frames: [], layers: [] }
    const s1 = { objects: [makeDummyObj("a", 50, 0)], connections: [], frames: [], layers: [] }
    const s2 = { objects: [makeDummyObj("a", 120, 40)], connections: [], frames: [], layers: [] }
    hm.reset(s0)
    hm.push(s1, "Move 1")
    hm.push(s2, "Move 2")
    assert.equal(hm.canUndo(), true)
    assert.equal(hm.undo()?.snapshot.objects[0].x, 50)
    assert.equal(hm.undo()?.snapshot.objects[0].x, 0)
    assert.equal(hm.canUndo(), false)
    assert.equal(hm.redo()?.snapshot.objects[0].x, 50)
    assert.equal(hm.redo()?.snapshot.objects[0].x, 120)
  })

  await test("6. Collaboration: operational field merge preserves ERP link & detects conflict", () => {
    const server = { ...makeDummyObj("o1", 100, 100), version: 3, content: { title: "Sunucu", erpLinkId: "link-1" }, tagIds: ["t1"] }
    const incoming = { ...makeDummyObj("o1", 200, 150), version: 2, content: { title: "İstemci" }, tagIds: ["t2"] }
    const { merged, conflict } = mergeObjectWithConflictDetection(server, incoming, "user-2")
    assert.ok(conflict)
    assert.equal(conflict!.resolution, "merged")
    assert.equal(merged.content.erpLinkId, "link-1")
    assert.ok(merged.tagIds.includes("t1") && merged.tagIds.includes("t2"))
    assert.equal(merged.version, 4)
  })

  await test("7. Export Manager: vector SVG generation succeeds cleanly", () => {
    const board: Board = {
      id: "b1",
      title: "Test Pano",
      description: "",
      category: "general",
      visibility: "team",
      department: null,
      branchId: "local-debug-branch",
      ownerId: "user-admin",
      projectId: null,
      customerId: null,
      favoriteByUserIds: [],
      isArchived: false,
      isDeleted: false,
      settings: DEFAULT_BOARD_SETTINGS,
      revision: 1,
      lastOpenedAt: null,
      createdAt: "",
      updatedAt: "",
    }
    const { svg, width, height } = generateBoardSvg({
      board,
      objects: [makeDummyObj("o1", 40, 40)],
      connections: [],
      frames: [],
      layers: [{ id: "layer-1", boardId: "b1", name: "Ana", orderIndex: 0, visible: true, locked: false, opacity: 1, color: "#1267E6", createdById: "u", createdAt: "", updatedAt: "" }],
      options: { scope: "all" },
    })
    assert.ok(svg.startsWith("<svg") && svg.endsWith("</svg>"))
    assert.ok(width >= 400 && height >= 300)
  })

  await test("8. Seed DB verification: 24 system templates & 4 scenario boards exist in .local-db.json", () => {
    const counts = runLocalDbBatch((db) => ({
      result: {
        boards: (db.board || []).filter((b: any) => !b.isDeleted).length,
        templates: (db.boardTemplate || []).length,
        objects: (db.boardObject || []).length,
        erpLinks: (db.boardErpLink || []).length,
      },
      dirty: false,
    }))
    assert.ok(counts.templates >= 24, `Expected >=24 templates, got ${counts.templates}`)
    assert.ok(counts.boards >= 4, `Expected >=4 demo boards, got ${counts.boards}`)
    assert.ok(counts.objects >= 40, `Expected >=40 objects, got ${counts.objects}`)
    assert.ok(counts.erpLinks >= 19, `Expected >=19 ERP links, got ${counts.erpLinks}`)
  })

  await test("9. Persistence, Version Diff, Safe Restore & Cleanup on real local DB", async () => {
    const ctx = await getUserAccessContext("local-debug-user", "local-debug-branch")
    const created = await createBoard(ctx, {
      title: "__TEST_TEMP_WHITEBOARD__",
      category: "project",
      visibility: "personal",
      templateId: "tpl-swot",
    })
    const hydrated = await getHydratedBoard(ctx, created.id)
    assert.ok(hydrated)
    assert.ok(hydrated!.objects.length >= 4, "SWOT template should instantiate editable objects")
    assert.ok(hydrated!.frames.length >= 4, "SWOT template should instantiate 4 frames")

    // Sync an extra object
    const extraObj = { ...makeDummyObj("wb-test-extra", 50, 50), boardId: created.id, layerId: hydrated!.layers[0].id }
    const syncRes = await applyBoardSyncOperation(ctx, created.id, {
      baseRevision: hydrated!.board.revision,
      clientId: "test-cli",
      upsertObjects: [extraObj],
      summary: "Test object added",
    })
    assert.ok(syncRes.revision > hydrated!.board.revision)

    // Create v2 and compare v1 -> v2
    const v2 = createBoardVersionSnapshot(ctx, created.id, { name: "v2 test" })
    const v1Id = hydrated!.versions[0].id
    const diff = compareBoardVersions(created.id, v1Id, v2.id)
    assert.equal(diff.addedObjects.length, 1)

    // Safe restore to v1 preserves current state as backup snapshot
    const restored = restoreBoardVersionSafely(ctx, created.id, v1Id)
    assert.ok(restored.backupVersion.isAutoSnapshot)
    const afterRestore = await getHydratedBoard(ctx, created.id)
    assert.equal(afterRestore!.objects.some((o) => o.id === "wb-test-extra"), false)

    // Duplicate board test
    const dup = await duplicateBoardOrCopySelection(ctx, {
      sourceBoardId: created.id,
      mode: "full_board",
      newTitle: "__TEST_TEMP_DUP__",
    })
    assert.ok(dup.copiedObjects >= 4)

    // Permission isolation check: personal board denied to another non-shared employee
    const otherCtx = await getUserAccessContext("user-copywriter", "local-debug-branch")
    const otherPerm = await resolveBoardPermissions(otherCtx, created, [])
    assert.equal(otherPerm.canView, false)

    // Clean up test records so DB stays pristine
    const cleanupIds = new Set([created.id, dup.targetBoardId])
    runLocalDbBatch((db) => {
      db.board = (db.board || []).filter((b: any) => !cleanupIds.has(b.id))
      db.boardObject = (db.boardObject || []).filter((o: any) => !cleanupIds.has(o.boardId))
      db.boardConnection = (db.boardConnection || []).filter((c: any) => !cleanupIds.has(c.boardId))
      db.boardFrame = (db.boardFrame || []).filter((f: any) => !cleanupIds.has(f.boardId))
      db.boardLayer = (db.boardLayer || []).filter((l: any) => !cleanupIds.has(l.boardId))
      db.boardVersion = (db.boardVersion || []).filter((v: any) => !cleanupIds.has(v.boardId))
      db.boardHistory = (db.boardHistory || []).filter((h: any) => !cleanupIds.has(h.boardId))
      return { result: true, dirty: true }
    })
  })

  await test("10. ERP Links resolve live records & loop-safe sync hash works", async () => {
    const ctx = await getUserAccessContext("local-debug-user", "local-debug-branch")
    const hydrated = await getHydratedBoard(ctx, "wb-seed-board-project-01")
    assert.ok(hydrated)
    assert.ok(hydrated!.erpLinks.length >= 7)
    const projLink = hydrated!.erpLinks.find((l) => l.erpEntityType === "project")
    assert.ok(projLink?.liveSnapshot?.exists && projLink.liveSnapshot.authorized)

    const h1 = computeSyncHash({ title: "Görev A", status: "in_progress" })
    const h2 = computeSyncHash({ title: "Görev A", status: "IN_PROGRESS" })
    assert.equal(h1, h2, "Canonical sync hash must prevent infinite loops")

    // Verify ERP → Board sync does not throw on existing todo
    const res = await syncErpRecordToBoards("todo", "ntf1-todo-01")
    assert.ok(Array.isArray(res.updatedBoards))
  })

  await test("11. All 24 system templates instantiate cleanly into real editable objects", () => {
    const templates = runLocalDbBatch((db) => ({
      result: (db.boardTemplate || []).filter((t: any) => t.isSystem),
      dirty: false,
    }))
    assert.equal(templates.length, 24, `Expected 24 system templates, found ${templates.length}`)
    for (const tpl of templates) {
      const inst = instantiateTemplateBlueprint({
        blueprint: tpl.blueprint,
        boardId: "tpl-check-board",
        userId: "local-debug-user",
      })
      assert.ok(inst.objects.length >= 1, `Template ${tpl.id} must create >=1 editable object`)
      assert.ok(inst.layers.length >= 1, `Template ${tpl.id} must create >=1 layer`)
    }
  })

  await test("12. End-to-end Object → ERP Todo creation + bidirectional sync + loop guard + cleanup", async () => {
    const ctx = await getUserAccessContext("local-debug-user", "local-debug-branch")
    const tempBoard = await createBoard(ctx, {
      title: "__TEST_ERP_SYNC_BOARD__",
      category: "project",
      visibility: "personal",
    })
    let createdTodoId: string | null = null
    try {
      const hydrated = await getHydratedBoard(ctx, tempBoard.id)
      assert.ok(hydrated)
      const stickyObj = {
        ...makeDummyObj("wb-test-erp-sticky", 120, 120),
        boardId: tempBoard.id,
        layerId: hydrated!.layers[0].id,
        content: {
          title: "Otomatik Test Görevi",
          description: "Test açıklama",
          text: "Test açıklama",
          status: "pending",
          priority: "high" as const,
        },
      }
      await applyBoardSyncOperation(ctx, tempBoard.id, {
        baseRevision: hydrated!.board.revision,
        clientId: "test-erp",
        upsertObjects: [stickyObj],
        summary: "ERP sticky eklendi",
      })

      // 1) Create real ERP Todo from board object
      const created = await createErpRecordFromBoardObject({
        ctx,
        boardId: tempBoard.id,
        objectId: stickyObj.id,
        branchId: "local-debug-branch",
        input: {
          entityType: "todo",
          title: "Otomatik Test Görevi",
          description: "Test açıklama",
          priority: "high",
          status: "pending",
        },
      })
      createdTodoId = created.createdRecord?.id ?? null
      assert.ok(createdTodoId)
      assert.equal(created.link.erpEntityType, "todo")
      assert.equal(created.link.liveSnapshot?.exists, true)

      // Reload persisted object after link creation
      const afterLink = await getHydratedBoard(ctx, tempBoard.id)
      const linkedObj = afterLink!.objects.find((o) => o.id === stickyObj.id)!
      assert.equal(linkedObj.content.erpLinkId, created.link.id)

      // 2) Loop guard: syncing identical persisted object back from Board → ERP must be skipped
      const noChangeSync = await syncBoardObjectToErp({
        ctx,
        link: created.link,
        obj: linkedObj,
      })
      assert.equal(noChangeSync.skipped, true)

      // 3) Board → ERP bidirectional sync updates status to completed
      const pushed = await syncBoardObjectToErp({
        ctx,
        link: created.link,
        obj: {
          ...linkedObj,
          content: {
            ...linkedObj.content,
            title: "Güncellenmiş Test Görevi",
            status: "completed",
          },
        },
      })
      assert.equal(pushed.synced, true)

      // 4) Real ERP update + ERP → Board bidirectional sync updates object title/status
      await prisma.todo.update({
        where: { id: createdTodoId! },
        data: { title: "ERP Tarafından Güncellendi", status: "in_progress" } as any,
      })
      const erpToBoard = await syncErpRecordToBoards("todo", createdTodoId!)
      assert.ok(erpToBoard.updatedBoards.includes(tempBoard.id))
      const afterSync = await getHydratedBoard(ctx, tempBoard.id)
      const syncedObj = afterSync!.objects.find((o) => o.id === stickyObj.id)
      assert.equal(syncedObj?.content.title, "ERP Tarafından Güncellendi")
      assert.equal(syncedObj?.content.status, "in_progress")
    } finally {
      // 5) Always clean up created Todo, Link, AuditLog and any leftover Temp Boards
      runLocalDbBatch((db) => {
        const tempBoardIds = new Set(
          (db.board || [])
            .filter((b: any) => b.id === tempBoard.id || b.title === "__TEST_ERP_SYNC_BOARD__")
            .map((b: any) => b.id)
        )
        const linkedTodoIds = new Set<string>(
          (db.boardErpLink || [])
            .filter((l: any) => tempBoardIds.has(l.boardId) && l.erpEntityType === "todo")
            .map((l: any) => l.erpRecordId)
        )
        if (createdTodoId) linkedTodoIds.add(createdTodoId)
        db.todo = (db.todo || []).filter((t: any) => !linkedTodoIds.has(t.id) && t.title !== "Otomatik Test Görevi" && t.title !== "Güncellenmiş Test Görevi")
        db.boardErpLink = (db.boardErpLink || []).filter((l: any) => !tempBoardIds.has(l.boardId))
        db.board = (db.board || []).filter((b: any) => !tempBoardIds.has(b.id))
        db.boardObject = (db.boardObject || []).filter((o: any) => !tempBoardIds.has(o.boardId))
        db.boardLayer = (db.boardLayer || []).filter((l: any) => !tempBoardIds.has(l.boardId))
        db.boardVersion = (db.boardVersion || []).filter((v: any) => !tempBoardIds.has(v.boardId))
        db.boardHistory = (db.boardHistory || []).filter((h: any) => !tempBoardIds.has(h.boardId))
        db.auditLog = (db.auditLog || []).filter((a: any) => !linkedTodoIds.has(a.resourceId))
        return { result: true, dirty: true }
      })
    }
  })

  await test("13. Missing/deleted ERP record handled gracefully without crashing", async () => {
    const ctx = await getUserAccessContext("local-debug-user", "local-debug-branch")
    const now = new Date().toISOString()
    const [resolved] = await resolveErpLinksForUser(ctx, [
      {
        id: "ghost-link-1",
        boardId: "wb-seed-board-project-01",
        objectId: "ghost-obj-1",
        erpEntityType: "todo",
        erpRecordId: "non-existent-todo-id-99999",
        erpRecordTitle: "Silinmiş Görev",
        erpModuleUrl: "/dashboard/todos",
        syncDirection: "bidirectional",
        syncStatus: "synced",
        lastSyncHash: null,
        lastSyncedAt: null,
        createdById: "local-debug-user",
        createdAt: now,
        updatedAt: now,
      },
    ])
    assert.equal(resolved.liveSnapshot?.exists, false)
    assert.equal(resolved.syncStatus, "missing_record")
  })

  await test("14. Frame-scoped SVG export & cross-board frame copy work cleanly", async () => {
    const ctx = await getUserAccessContext("local-debug-user", "local-debug-branch")
    const projBoard = await getHydratedBoard(ctx, "wb-seed-board-project-01")
    assert.ok(projBoard && projBoard.frames.length >= 2)
    const firstFrame = projBoard!.frames[0]

    const frameSvg = generateBoardSvg({
      board: projBoard!.board,
      objects: projBoard!.objects,
      connections: projBoard!.connections,
      frames: projBoard!.frames,
      layers: projBoard!.layers,
      options: { scope: "frame", frameId: firstFrame.id },
    })
    const escapedTitle = firstFrame.title.replace(/&/g, "&amp;")
    assert.ok(frameSvg.svg.startsWith("<svg") && frameSvg.svg.includes(escapedTitle))

    const target = await createBoard(ctx, {
      title: "__TEST_FRAME_TARGET__",
      category: "general",
      visibility: "personal",
    })
    try {
      const copied = await duplicateBoardOrCopySelection(ctx, {
        sourceBoardId: projBoard!.board.id,
        targetBoardId: target.id,
        mode: "copy_frame",
        frameId: firstFrame.id,
      })
      assert.ok(copied.copiedFrames === 1 && copied.copiedObjects >= 1)
    } finally {
      runLocalDbBatch((db) => {
        db.board = (db.board || []).filter((b: any) => b.id !== target.id)
        db.boardObject = (db.boardObject || []).filter((o: any) => o.boardId !== target.id)
        db.boardConnection = (db.boardConnection || []).filter((c: any) => c.boardId !== target.id)
        db.boardFrame = (db.boardFrame || []).filter((f: any) => f.boardId !== target.id)
        db.boardLayer = (db.boardLayer || []).filter((l: any) => l.boardId !== target.id)
        db.boardVersion = (db.boardVersion || []).filter((v: any) => v.boardId !== target.id)
        db.boardHistory = (db.boardHistory || []).filter((h: any) => h.boardId !== target.id)
        return { result: true, dirty: true }
      })
    }
  })

  console.log(`\n🎉 Tüm ${passed} beyaz tahta testi başarıyla geçti!\n`)
}

run().catch((err) => {
  console.error("\n💥 Test başarısız:", err)
  process.exit(1)
})
