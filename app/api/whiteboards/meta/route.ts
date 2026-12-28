import { NextResponse } from "next/server"
import { requireWhiteboardAuth, canUserAccessErpResource } from "@/lib/whiteboard/permissions"
import { getWhiteboardMetaLookups } from "@/lib/whiteboard/persistence"
import { ALL_ERP_ENTITY_TYPES, ERP_ENTITY_REGISTRY } from "@/lib/whiteboard/constants"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth

  try {
    const meta = await getWhiteboardMetaLookups(auth.ctx)
    const accessibleErpTypes = []
    for (const type of ALL_ERP_ENTITY_TYPES) {
      const def = ERP_ENTITY_REGISTRY[type]
      const canRead = await canUserAccessErpResource(auth.ctx, def.permissionResource, "read")
      if (canRead) {
        const canCreate = def.supportsCreate
          ? await canUserAccessErpResource(auth.ctx, def.permissionResource, "create")
          : false
        accessibleErpTypes.push({ ...def, canCreate })
      }
    }

    return NextResponse.json({
      ...meta,
      accessibleErpTypes,
    })
  } catch (err) {
    console.error("[GET /api/whiteboards/meta]", err)
    return NextResponse.json({ error: "Meta veriler alınamadı." }, { status: 500 })
  }
}
