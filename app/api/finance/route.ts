import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createAuditLog } from "@/lib/audit";
import { requirePermission, isSuperAdminUser } from "@/lib/auth/server-permission";
import { isDemoModeActive } from "@/lib/data-controller";
import { mockDatabase } from "@/lib/data/mockDatabase";

export async function GET(req: Request) {
    const { searchParams } = new URL(req.url);
    const branchId = searchParams.get("branchId");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    const auth = await requirePermission("finance", "view", branchId || undefined);
    if (auth instanceof NextResponse) return auth;

    try {
        const allFinances: any[] = await prisma.finance.findMany({
            where: branchId && branchId !== "ALL" ? { branchId } : undefined,
            orderBy: { date: 'desc' },
            include: { branch: true }
        });

        const startMs = startDate ? new Date(startDate).getTime() : null;
        const endMs = endDate ? new Date(endDate).setHours(23, 59, 59, 999) : null;

        const filtered = allFinances.filter((f) => {
            const ms = new Date(f.date).getTime();
            if (startMs !== null && !Number.isNaN(startMs) && ms < startMs) return false;
            if (endMs !== null && !Number.isNaN(endMs) && ms > endMs) return false;
            return true;
        });

        if (filtered.length === 0 && allFinances.length === 0 && isDemoModeActive()) {
            return NextResponse.json(mockDatabase.getFinances());
        }

        return NextResponse.json(filtered);
    } catch (error) {
        console.error("Error fetching finances:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { branchId, type, amount, category, description, receiptUrl, date } = body;

        if (!branchId || !type || amount === undefined || !category) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const auth = await requirePermission("finance", "create", branchId);
        if (auth instanceof NextResponse) return auth;

        const validTypes = ["INCOME", "EXPENSE", "DEBT", "EXPECTED_PAYMENT"];
        if (!validTypes.includes(type)) {
            return NextResponse.json({ error: "Invalid transaction type" }, { status: 400 });
        }

        const isSuperAdmin = await isSuperAdminUser(auth.payload.userId);

        const finance = await prisma.finance.create({
            data: {
                branchId,
                type,
                amount: parseFloat(amount),
                category,
                description,
                receiptUrl,
                status: isSuperAdmin ? "approved" : "pending",
                approvedBy: isSuperAdmin ? auth.payload.userId : null,
                date: date ? new Date(date) : new Date()
            }
        });

        return NextResponse.json(finance, { status: 201 });
    } catch (error) {
        console.error("Error creating finance:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

export async function PUT(req: Request) {
    try {
        const body = await req.json();
        const { id, status } = body;

        if (!id || !status) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const financeRecord = await prisma.finance.findUnique({ where: { id } });
        if (!financeRecord) return NextResponse.json({ error: "Not found" }, { status: 404 });

        const auth = await requirePermission("finance", "update", financeRecord.branchId);
        if (auth instanceof NextResponse) return auth;

        const isSuperAdmin = await isSuperAdminUser(auth.payload.userId);
        if (!isSuperAdmin) {
            return NextResponse.json({ error: "Sadece Super Admin onay verebilir" }, { status: 403 });
        }

        const finance = await prisma.finance.update({
            where: { id },
            data: {
                status,
                approvedBy: status === 'approved' ? auth.payload.userId : null
            }
        });

        await createAuditLog({
            userId: auth.payload.userId,
            action: status === 'approved' ? 'APPROVE' : 'REJECT',
            resource: 'FINANCE',
            resourceId: id,
            details: { previousStatus: 'pending', newStatus: status }
        });

        return NextResponse.json(finance);
    } catch (error) {
        console.error("Error updating finance:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}

export async function DELETE(req: Request) {
    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");

        if (!id) {
            return NextResponse.json({ error: "Finance ID required" }, { status: 400 });
        }

        const finance = await prisma.finance.findUnique({ where: { id } });
        if (!finance) return NextResponse.json({ error: "Not found" }, { status: 404 });

        const auth = await requirePermission("finance", "delete", finance.branchId);
        if (auth instanceof NextResponse) return auth;

        await prisma.finance.delete({ where: { id } });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error deleting finance:", error);
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
    }
}

