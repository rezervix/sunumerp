import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"

export async function GET(req: Request) {
    const auth = await requirePermission("notes", "read")
    if (auth instanceof NextResponse) {
        return auth
    }
    const userId = auth.payload.userId

    try {
        const { searchParams } = new URL(req.url)
        const search = (searchParams.get("search") || searchParams.get("q") || "").trim().toLowerCase()

        const notes = await prisma.note.findMany({
            where: { userId, isDeleted: false },
            orderBy: { updatedAt: "desc" },
        })

        if (!search) {
            return NextResponse.json(notes)
        }

        const filtered = notes.filter((n: any) => {
            const hay = `${n.title || ""} ${String(n.content || "").replace(/<[^>]+>/g, " ")}`.toLowerCase()
            return hay.includes(search)
        })
        return NextResponse.json(filtered)
    } catch (error) {
        console.error("Error fetching notes:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

export async function POST(req: Request) {
    const auth = await requirePermission("notes", "create")
    if (auth instanceof NextResponse) {
        return auth
    }
    const userId = auth.payload.userId

    try {
        const body = await req.json()
        const { title, content } = body

        if (!title || !content) {
            return NextResponse.json({ error: "Title and content are required" }, { status: 400 })
        }

        const note = await prisma.note.create({
            data: {
                userId,
                title,
                content,
            },
        })

        return NextResponse.json(note, { status: 201 })
    } catch (error) {
        console.error("Error creating note:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

