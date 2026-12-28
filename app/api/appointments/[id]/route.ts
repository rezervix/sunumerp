import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { jwtVerify } from "jose"
import { prisma } from "@/lib/db"
import { z } from "zod"

const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-change-this"

async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get("auth-token")?.value
  if (!token) return null
  try {
    const secret = new TextEncoder().encode(JWT_SECRET)
    const { payload } = await jwtVerify(token, secret)
    return payload as { userId: string }
  } catch {
    return null
  }
}

const updateSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  customerName: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  allDay: z.boolean().optional(),
  color: z.string().optional(),
  location: z.string().optional(),
  status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
})

// GET — Tekil randevu getir
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  try {
    const appointment = await prisma.appointment.findUnique({ where: { id } })
    if (!appointment) return NextResponse.json({ error: "Bulunamadı" }, { status: 404 })
    return NextResponse.json(appointment)
  } catch {
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 })
  }
}

// PATCH — Randevuyu güncelle
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  try {
    const body = await req.json()
    const parsed = updateSchema.safeParse(body)

    if (!parsed.success) return NextResponse.json({ error: "Geçersiz veri" }, { status: 400 })

    const { startDate, endDate, ...rest } = parsed.data

    const appointment = await prisma.appointment.update({
      where: { id },
      data: {
        ...rest,
        ...(startDate ? { startDate: new Date(startDate) } : {}),
        ...(endDate ? { endDate: new Date(endDate) } : {}),
      },
    })

    if (rest.status === "completed") {
      try {
        const { publishActivityEvent } = await import("@/lib/notes-tasks/eventPublisher")
        await publishActivityEvent({
          eventType: "MeetingCompleted",
          entityType: "record",
          entityId: appointment.id,
          actorUserId: session.userId,
          branchId: appointment.branchId ?? null,
          title: `Toplantı tamamlandı: ${appointment.title}`,
          summary: appointment.customerName ? `Müşteri: ${appointment.customerName}` : null,
          metadata: { appointmentId: appointment.id, completedAt: new Date().toISOString() },
          followerNotificationChannel: "none",
          link: "/dashboard/takvim",
          moduleType: "notes",
        })
      } catch (hookErr) {
        console.warn("[Appointments] MeetingCompleted olay kancası hatası (ana işlem korundu):", hookErr)
      }
    }

    // Çift yönlü Beyaz Tahta senkronizasyonu (Takvim → Pano)
    import("@/lib/whiteboard/erpIntegration")
      .then(({ syncErpRecordToBoards }) =>
        syncErpRecordToBoards("calendar_event", id, {
          title: appointment.title,
          description: (appointment as any).notes ?? appointment.description,
          status: appointment.status,
          startDate: appointment.startDate ? String(appointment.startDate) : (appointment as any).startTime,
          dueDate: appointment.endDate ? String(appointment.endDate) : (appointment as any).endTime,
        })
      )
      .catch(() => {})

    return NextResponse.json(appointment)
  } catch {
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 })
  }
}

// DELETE — Randevuyu sil
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const { id } = await params

  try {
    await prisma.appointment.delete({ where: { id } })
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Sunucu hatası" }, { status: 500 })
  }
}
