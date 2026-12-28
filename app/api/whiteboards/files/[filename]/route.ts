import { NextRequest, NextResponse } from "next/server"
import { readFile } from "fs/promises"
import path from "path"
import { requireWhiteboardAuth } from "@/lib/whiteboard/permissions"

export const dynamic = "force-dynamic"

const MIME_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  json: "application/json",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const auth = await requireWhiteboardAuth("read")
  if (auth instanceof NextResponse) return auth
  const { filename } = await context.params

  // Path traversal koruması
  const cleanName = path.basename(filename)
  if (cleanName !== filename || !/^wb-[a-zA-Z0-9._-]+$/.test(cleanName)) {
    return NextResponse.json({ error: "Geçersiz dosya adı." }, { status: 400 })
  }

  try {
    const filePath = path.join(process.cwd(), "public", "uploads", "whiteboard", cleanName)
    const buf = await readFile(filePath)
    const ext = (cleanName.split(".").pop() || "").toLowerCase()
    const contentType = MIME_MAP[ext] || "application/octet-stream"
    const download = new URL(req.url).searchParams.get("download") === "1"

    return new NextResponse(buf, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${cleanName}"`,
        "Cache-Control": "private, max-age=3600",
      },
    })
  } catch {
    return NextResponse.json({ error: "Dosya bulunamadı." }, { status: 404 })
  }
}
