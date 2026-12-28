import { NextResponse } from "next/server"
import { requireCalendarActor } from "@/lib/calendar/server/authHelper"
import { enforceCalendarRateLimit } from "@/lib/calendar/server/rateLimit"
import { commitIcsImport, previewIcsImport } from "@/lib/calendar/server/calendarService"

const MAX_ICS_BYTES = 5 * 1024 * 1024 // 5MB

export async function POST(req: Request) {
  try {
    const contentType = req.headers.get("content-type") || ""
    let icsText = ""
    let mode: "preview" | "commit" = "preview"
    let categoryId: string | null = null
    let branchId: string | null = null
    let defaultTimezone = "Europe/Istanbul"

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData()
      const file = formData.get("file")
      if (!file || !(file instanceof File)) {
        return NextResponse.json({ error: "Lütfen bir .ics dosyası yükleyin." }, { status: 400 })
      }
      if (file.size > MAX_ICS_BYTES) {
        return NextResponse.json({ error: "ICS dosyası en fazla 5 MB olabilir." }, { status: 400 })
      }
      icsText = await file.text()
      mode = formData.get("mode") === "commit" ? "commit" : "preview"
      categoryId = (formData.get("categoryId") as string) || null
      branchId = (formData.get("branchId") as string) || null
      defaultTimezone = (formData.get("timezone") as string) || "Europe/Istanbul"
    } else {
      const body = await req.json()
      icsText = typeof body.icsText === "string" ? body.icsText : ""
      mode = body.mode === "commit" ? "commit" : "preview"
      categoryId = typeof body.categoryId === "string" ? body.categoryId : null
      branchId = typeof body.branchId === "string" ? body.branchId : null
      defaultTimezone = typeof body.timezone === "string" ? body.timezone : "Europe/Istanbul"
    }

    if (!icsText.trim() || !icsText.includes("BEGIN:VCALENDAR")) {
      return NextResponse.json(
        { error: "Geçerli bir iCalendar (.ics) içeriği bulunamadı (BEGIN:VCALENDAR eksik)." },
        { status: 400 }
      )
    }

    const auth = await requireCalendarActor(mode === "commit" ? "create" : "read", branchId)
    if (auth instanceof NextResponse) return auth

    const rateRes = enforceCalendarRateLimit(`ics-import:${auth.actor.userId}`, 15, 60_000)
    if (rateRes) return rateRes

    if (mode === "preview") {
      const preview = await previewIcsImport(icsText, auth.actor.branchId, defaultTimezone)
      return NextResponse.json(preview)
    }

    const result = await commitIcsImport(icsText, auth.actor, {
      categoryId,
      defaultTimezone,
    })
    return NextResponse.json(result, { status: 201 })
  } catch (error) {
    console.error("POST /api/calendar/ics/import hatası:", error)
    return NextResponse.json({ error: "ICS içe aktarma işlenemedi." }, { status: 500 })
  }
}
