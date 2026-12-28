/**
 * Sunum ERP — Finans Yetkilendirme, Çok Aşamalı Onay (Maker-Checker)
 * ve SHA-256 Değişiklik Kanıt Zinciri Servisi
 */

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import {
  checkPermission,
  isSuperAdminUser,
  requirePermission,
  type AuthPayload,
} from "@/lib/auth/server-permission"
import { createNotification } from "@/lib/services/notificationService"
import {
  computeAuditChainHash,
  GENESIS_AUDIT_HASH,
  verifyAuditChain,
} from "../engines/cashFlowSimulationAndIntelligenceEngine"
import { FinanceDomainError } from "../types"

const dbAny = prisma as any

export interface FinanceActor {
  userId: string
  username: string
  fullName: string
  branchId: string
  companyId: string
  isAdmin: boolean
  canApprove: boolean
  roleNames: string[]
}

export async function resolveDefaultCompanyId(preferredCompanyId?: string | null): Promise<string> {
  if (preferredCompanyId) {
    const found = await dbAny.finCompany.findUnique({ where: { id: preferredCompanyId } }).catch(() => null)
    if (found) return found.id
  }
  const companies: any[] = (await dbAny.finCompany.findMany().catch(() => [])) || []
  const def = companies.find((c) => c.isDefault) || companies[0]
  return def?.id || "fin-comp-main"
}

export async function resolveFinanceActorFromPayload(
  payload: AuthPayload,
  requestedBranchId?: string | null,
  requestedCompanyId?: string | null
): Promise<FinanceActor> {
  const user = await prisma.user.findUnique({ where: { id: payload.userId } }).catch(() => null)
  const isAdmin = await isSuperAdminUser(payload.userId).catch(() => payload.roleName === "Super Admin")

  let roleNames: string[] = []
  try {
    const ubrs = await prisma.userBranchRole.findMany({
      where: { userId: payload.userId },
      include: { role: true },
    })
    roleNames = ubrs.map((u: any) => String(u?.role?.name || "").trim()).filter(Boolean)
  } catch {
    if (payload.roleName) roleNames = [payload.roleName]
  }
  if (roleNames.length === 0 && payload.roleName) roleNames = [payload.roleName]

  const branchId = requestedBranchId || payload.branchId || "local-debug-branch"
  const companyId = await resolveDefaultCompanyId(requestedCompanyId)

  const hasApprovePerm =
    isAdmin ||
    (await checkPermission(payload.userId, branchId, "financial", "approve").catch(() => false)) ||
    roleNames.some((r) =>
      ["super admin", "şube müdürü", "genel müdür", "muhasebe & finans"].includes(
        r.toLocaleLowerCase("tr-TR")
      )
    )

  return {
    userId: payload.userId,
    username: payload.username || user?.username || "admin",
    fullName: user?.fullName || payload.username || "Finans Kullanıcısı",
    branchId,
    companyId,
    isAdmin,
    canApprove: hasApprovePerm,
    roleNames,
  }
}

export async function requireFinanceActor(
  action: "read" | "view" | "create" | "update" | "delete" | "approve",
  requestedBranchId?: string | null,
  requestedCompanyId?: string | null
): Promise<{ actor: FinanceActor } | NextResponse> {
  const permAction = action === "read" ? "view" : action
  const auth = await requirePermission("financial", permAction, requestedBranchId || undefined)
  if (auth instanceof NextResponse) return auth
  const actor = await resolveFinanceActorFromPayload(auth.payload, requestedBranchId, requestedCompanyId)
  return { actor }
}

/**
 * SHA-256 hash zincirli değiştirilemez finansal denetim kaydı oluşturur.
 */
export async function recordFinanceAuditChain(params: {
  actor: Pick<FinanceActor, "userId" | "fullName" | "branchId" | "companyId">
  entityType: string
  entityId: string
  action: string
  before?: unknown
  after?: unknown
  metadata?: Record<string, unknown>
}) {
  try {
    const existing: any[] = (await dbAny.finAuditChain.findMany().catch(() => [])) || []
    const last = existing.sort((a, b) => Number(b.seqNo || 0) - Number(a.seqNo || 0))[0]
    const nextSeq = last ? Number(last.seqNo || 0) + 1 : 1
    const prevHash = last?.currHash || GENESIS_AUDIT_HASH
    const createdAtIso = new Date().toISOString()

    const beforeJson = params.before !== undefined ? JSON.stringify(params.before) : null
    const afterJson = params.after !== undefined ? JSON.stringify(params.after) : null
    const metadataJson = params.metadata ? JSON.stringify(params.metadata) : null

    const currHash = computeAuditChainHash({
      seqNo: nextSeq,
      entityType: params.entityType,
      entityId: params.entityId,
      action: params.action,
      actorUserId: params.actor.userId,
      beforeJson,
      afterJson,
      createdAtIso,
      prevHash,
    })

    const created = await dbAny.finAuditChain.create({
      data: {
        seqNo: nextSeq,
        companyId: params.actor.companyId,
        branchId: params.actor.branchId,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        actorUserId: params.actor.userId,
        actorName: params.actor.fullName,
        beforeJson,
        afterJson,
        metadataJson,
        prevHash,
        currHash,
        createdAt: createdAtIso,
      },
    })

    await createAuditLog({
      userId: params.actor.userId,
      action: params.action,
      resource: `FINANCE_${params.entityType.toUpperCase()}`,
      resourceId: params.entityId,
      details: {
        seqNo: nextSeq,
        currHash: currHash.slice(0, 16),
        ...(params.metadata || {}),
      },
    })

    return created
  } catch (err) {
    console.error("[recordFinanceAuditChain] Error:", err)
    return null
  }
}

export async function getAuditChainWithVerification(limit = 150) {
  const all: any[] = (await dbAny.finAuditChain.findMany().catch(() => [])) || []
  const verification = verifyAuditChain(all)
  const sortedDesc = [...all]
    .sort((a, b) => Number(b.seqNo || 0) - Number(a.seqNo || 0))
    .slice(0, limit)
  return {
    verification,
    totalCount: all.length,
    entries: sortedDesc,
  }
}

// ── ÇOK AŞAMALI ONAY & HAZIRLAYAN/ONAYLAYAN (MAKER-CHECKER) ──────────────────

export async function listApprovalRules() {
  const rules: any[] = (await dbAny.finApprovalRule.findMany().catch(() => [])) || []
  return rules.sort((a, b) => Number(a.minAmount || 0) - Number(b.minAmount || 0))
}

export async function upsertApprovalRule(input: Record<string, any>, actor: FinanceActor) {
  if (!actor.isAdmin) {
    throw new FinanceDomainError("FORBIDDEN", "Onay limit kurallarını yalnızca yöneticiler düzenleyebilir.", 403)
  }
  if (!input.name || !input.entityType) {
    throw new FinanceDomainError("VALIDATION_ERROR", "Kural adı ve işlem türü zorunludur.", 400)
  }

  const payload = {
    name: String(input.name).trim(),
    entityType: String(input.entityType).toUpperCase(),
    minAmount: Number(input.minAmount || 0),
    maxAmount: input.maxAmount !== undefined && input.maxAmount !== null && input.maxAmount !== "" ? Number(input.maxAmount) : null,
    requiredSteps: Math.max(1, Math.min(3, Number(input.requiredSteps || 1))),
    approverRolesJson: JSON.stringify(
      Array.isArray(input.approverRoles) ? input.approverRoles : ["Super Admin", "Muhasebe & Finans"]
    ),
    enforceMakerCheck: input.enforceMakerCheck !== false,
    isActive: input.isActive !== false,
  }

  const existing = input.id
    ? await dbAny.finApprovalRule.findUnique({ where: { id: input.id } }).catch(() => null)
    : null

  const saved = existing
    ? await dbAny.finApprovalRule.update({ where: { id: existing.id }, data: payload })
    : await dbAny.finApprovalRule.create({ data: payload })

  await recordFinanceAuditChain({
    actor,
    entityType: "APPROVAL_RULE",
    entityId: saved.id,
    action: existing ? "UPDATE_RULE" : "CREATE_RULE",
    before: existing,
    after: saved,
  })
  return saved
}

export async function findMatchingApprovalRule(entityType: string, amount: number) {
  const rules = await listApprovalRules()
  const active = rules.filter((r) => r.isActive !== false && r.entityType === entityType.toUpperCase())
  const matched = active.find((r) => {
    const min = Number(r.minAmount || 0)
    const max = r.maxAmount !== null && r.maxAmount !== undefined ? Number(r.maxAmount) : Number.POSITIVE_INFINITY
    return amount >= min && amount <= max
  })
  return matched || null
}

export async function createFinanceApprovalRequest(params: {
  entityType: string
  entityId: string
  entityRefNo: string
  amount: number
  currency?: string
  actor: FinanceActor
  reason?: string
}) {
  const rule = await findMatchingApprovalRule(params.entityType, params.amount)
  const requiredSteps = rule ? Number(rule.requiredSteps || 1) : params.amount >= 50000 ? 2 : 1

  const req = await dbAny.finApprovalRequest.create({
    data: {
      entityType: params.entityType.toUpperCase(),
      entityId: params.entityId,
      entityRefNo: params.entityRefNo,
      amount: params.amount,
      currency: params.currency || "TRY",
      companyId: params.actor.companyId,
      branchId: params.actor.branchId,
      requestedBy: params.actor.userId,
      requestedByName: params.actor.fullName,
      currentStep: 1,
      requiredSteps,
      status: "PENDING",
      reason: params.reason || null,
      historyJson: JSON.stringify([
        {
          step: 0,
          action: "SUBMITTED",
          actorId: params.actor.userId,
          actorName: params.actor.fullName,
          at: new Date().toISOString(),
          note: params.reason || "Onaya gönderildi",
        },
      ]),
    },
  })

  await createNotification({
    userId: "user-admin",
    title: `Finans Onayı Bekliyor: ${params.entityRefNo}`,
    message: `${params.actor.fullName}, ${params.amount.toLocaleString("tr-TR")} ${params.currency || "TRY"} tutarında ${params.entityType} onayı talep etti.`,
    type: "warning",
    moduleType: "finance",
    link: "/dashboard/finance",
  }).catch(() => null)

  return req
}

export async function listApprovalRequests(filters?: { status?: string; companyId?: string }) {
  const all: any[] = (await dbAny.finApprovalRequest.findMany().catch(() => [])) || []
  return all
    .filter((r) => {
      if (filters?.status && r.status !== filters.status) return false
      if (filters?.companyId && r.companyId !== filters.companyId) return false
      return true
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
}

export async function decideFinanceApprovalRequest(params: {
  requestId: string
  decision: "APPROVE" | "REJECT"
  note?: string
  actor: FinanceActor
  allowSelfApproveForDemoAdmin?: boolean
}) {
  if (!params.actor.canApprove) {
    throw new FinanceDomainError("FORBIDDEN", "Bu finansal onay talebini sonuçlandırma yetkiniz yok.", 403)
  }
  const existing = await dbAny.finApprovalRequest.findUnique({ where: { id: params.requestId } })
  if (!existing) {
    throw new FinanceDomainError("NOT_FOUND", "Onay talebi bulunamadı.", 404)
  }
  if (existing.status !== "PENDING") {
    throw new FinanceDomainError("CONFLICT", "Bu onay talebi daha önce sonuçlandırılmış.", 409)
  }

  // Hazırlayan / Onaylayan ayrımı (Maker-Checker)
  const rule = await findMatchingApprovalRule(existing.entityType, Number(existing.amount || 0))
  const enforceMakerChecker = rule ? rule.enforceMakerCheck !== false : true
  if (
    enforceMakerChecker &&
    params.decision === "APPROVE" &&
    existing.requestedBy === params.actor.userId &&
    !params.allowSelfApproveForDemoAdmin
  ) {
    throw new FinanceDomainError(
      "MAKER_CHECKER_VIOLATION",
      "Hazırlayan ve onaylayan ayrımı (Maker-Checker) kuralı gereği kendi oluşturduğunuz yüksek tutarlı işlemi onaylayamazsınız.",
      403
    )
  }

  const history: any[] = (() => {
    try {
      return JSON.parse(existing.historyJson || "[]")
    } catch {
      return []
    }
  })()

  history.push({
    step: existing.currentStep,
    action: params.decision,
    actorId: params.actor.userId,
    actorName: params.actor.fullName,
    at: new Date().toISOString(),
    note: params.note || (params.decision === "APPROVE" ? "Onaylandı" : "Reddedildi"),
  })

  let nextStatus = existing.status
  let nextStep = existing.currentStep

  if (params.decision === "REJECT") {
    nextStatus = "REJECTED"
  } else if (existing.currentStep >= existing.requiredSteps) {
    nextStatus = "APPROVED"
  } else {
    nextStep = existing.currentStep + 1
  }

  const updated = await dbAny.finApprovalRequest.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      currentStep: nextStep,
      historyJson: JSON.stringify(history),
    },
  })

  await recordFinanceAuditChain({
    actor: params.actor,
    entityType: "APPROVAL_REQUEST",
    entityId: updated.id,
    action: params.decision === "APPROVE" ? "APPROVE_STEP" : "REJECT_REQUEST",
    before: { status: existing.status, currentStep: existing.currentStep },
    after: { status: updated.status, currentStep: updated.currentStep },
    metadata: { targetEntityType: existing.entityType, targetEntityId: existing.entityId, note: params.note },
  })

  return updated
}

export function handleFinanceApiError(err: unknown): NextResponse {
  if (err instanceof FinanceDomainError) {
    return NextResponse.json(
      { error: err.message, code: err.code, details: err.details },
      { status: err.status }
    )
  }
  console.error("[Finance API Error]:", err)
  return NextResponse.json(
    { error: err instanceof Error ? err.message : "Finans işlemi sırasında sunucu hatası oluştu." },
    { status: 500 }
  )
}
