import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { logCalendarAudit, requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { listCalendarCategories } from "@/lib/calendar/server/metaService"

const colorEnum = z.enum(["brand", "sky", "navy", "ok", "warn", "bad", "teal", "indigo", "rose", "slate"])
const iconEnum = z.enum([
  "calendar",
  "users",
  "briefcase",
  "truck",
  "wrench",
  "wallet",
  "graduation-cap",
  "video",
  "lock",
  "star",
  "building",
  "flag",
])

const createCategorySchema = z.object({
  branchId: z.string().optional(),
  name: z.string().min(1).max(80),
  colorKey: colorEnum.default("brand"),
  icon: iconEnum.default("calendar"),
  scope: z.enum(["system", "personal"]).default("personal"),
  sortOrder: z.number().int().min(0).max(999).optional(),
})

const patchCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80).optional(),
  colorKey: colorEnum.optional(),
  icon: iconEnum.optional(),
  sortOrder: z.number().int().min(0).max(999).optional(),
  isActive: z.boolean().optional(),
})

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const auth = await requireCalendarActor("read", searchParams.get("branchId"))
  if (auth instanceof NextResponse) return auth

  const items = await listCalendarCategories(auth.actor.branchId, auth.actor.userId)
  return NextResponse.json({ items })
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const parsed = createCategorySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz kategori verisi", details: parsed.error.flatten() }, { status: 400 })
    }

    const auth = await requireCalendarActor("create", parsed.data.branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`categories:${auth.actor.userId}`, 30, 60_000)
    if (rateRes) return rateRes

    if (parsed.data.scope === "system" && !auth.actor.isAdmin) {
      return NextResponse.json({ error: "Sistem kategorisi eklemek için yönetici yetkisi gerekir." }, { status: 403 })
    }

    const created = await prisma.calendarCategory.create({
      data: {
        branchId: parsed.data.scope === "system" ? auth.actor.branchId : null,
        ownerId: parsed.data.scope === "personal" ? auth.actor.userId : null,
        name: parsed.data.name.trim(),
        slug: parsed.data.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9çğıöşü]+/gi, "-"),
        colorKey: parsed.data.colorKey,
        icon: parsed.data.icon,
        scope: parsed.data.scope,
        sortOrder: parsed.data.sortOrder ?? 50,
        createdById: auth.actor.userId,
      },
    })

    await logCalendarAudit({
      actor: auth.actor,
      action: "CREATE_CALENDAR_CATEGORY",
      resourceId: created.id,
      summary: `Takvim kategorisi oluşturuldu: ${created.name}`,
    })

    return NextResponse.json({ item: created }, { status: 201 })
  } catch (error) {
    console.error("POST /api/calendar/categories hatası:", error)
    return NextResponse.json({ error: "Kategori oluşturulamadı." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    const parsed = patchCategorySchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: "Geçersiz kategori güncelleme verisi" }, { status: 400 })
    }

    const auth = await requireCalendarActor("update")
    if (auth instanceof NextResponse) return auth

    const existing = await prisma.calendarCategory.findUnique({ where: { id: parsed.data.id } }).catch(() => null)
    if (!existing) return NextResponse.json({ error: "Kategori bulunamadı." }, { status: 404 })

    if (existing.scope === "system" && !auth.actor.isAdmin) {
      return NextResponse.json({ error: "Sistem kategorilerini yalnızca yöneticiler düzenleyebilir." }, { status: 403 })
    }
    if (existing.scope === "personal" && existing.ownerId !== auth.actor.userId && !auth.actor.isAdmin) {
      return NextResponse.json({ error: "Bu kategoriyi düzenleme yetkiniz yok." }, { status: 403 })
    }

    const { id, ...rest } = parsed.data
    const updated = await prisma.calendarCategory.update({ where: { id }, data: rest })

    await logCalendarAudit({
      actor: auth.actor,
      action: "UPDATE_CALENDAR_CATEGORY",
      resourceId: id,
      summary: `Takvim kategorisi güncellendi: ${updated.name}`,
    })

    return NextResponse.json({ item: updated })
  } catch (error) {
    console.error("PATCH /api/calendar/categories hatası:", error)
    return NextResponse.json({ error: "Kategori güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url)
  const id = searchParams.get("id")
  if (!id) return NextResponse.json({ error: "id gerekli" }, { status: 400 })

  const auth = await requireCalendarActor("delete")
  if (auth instanceof NextResponse) return auth

  const existing = await prisma.calendarCategory.findUnique({ where: { id } }).catch(() => null)
  if (!existing) return NextResponse.json({ error: "Kategori bulunamadı." }, { status: 404 })

  if (existing.scope === "system" && !auth.actor.isAdmin) {
    return NextResponse.json({ error: "Sistem kategorilerini yalnızca yöneticiler silebilir." }, { status: 403 })
  }
  if (existing.scope === "personal" && existing.ownerId !== auth.actor.userId && !auth.actor.isAdmin) {
    return NextResponse.json({ error: "Bu kategoriyi silme yetkiniz yok." }, { status: 403 })
  }

  await prisma.calendarCategory.update({ where: { id }, data: { isActive: false } })
  await logCalendarAudit({
    actor: auth.actor,
    action: "DELETE_CALENDAR_CATEGORY",
    resourceId: id,
    summary: `Takvim kategorisi pasifleştirildi: ${existing.name}`,
  })
  return NextResponse.json({ success: true })
}
