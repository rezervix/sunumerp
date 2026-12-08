import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/db"
import { requirePermission } from "@/lib/auth/server-permission"
import { createAuditLog } from "@/lib/audit"
import { getCalcCapabilities } from "@/lib/calculator/server/authAndMasking"
import {
  assertAllFormulasSafe,
  loadActiveEngineReferenceData,
} from "@/lib/calculator/server/calcServerService"

export const dynamic = "force-dynamic"
const dbAny = prisma as any

const templateCreateSchema = z.object({
  action: z.enum(["create", "duplicate", "save_questionnaire"]).default("create"),
  sourceTemplateId: z.string().optional(),
  code: z.string().min(2).max(64).optional(),
  name: z.string().min(2).max(200).optional(),
  description: z.string().max(1000).nullable().optional(),
  categoryId: z.string().nullable().optional(),
  sector: z.string().max(100).optional(),
  pricingModel: z.string().max(40).optional(),
  currency: z.string().max(8).optional(),
  isPublic: z.boolean().optional(),
  defaultLines: z.array(z.any()).optional(),
  defaultCostComponents: z.array(z.any()).optional(),
  defaultVariables: z.array(z.any()).optional(),
  formulas: z.record(z.string(), z.string()).optional(),
  roundingConfig: z.any().optional(),
  notes: z.string().max(2000).nullable().optional(),
  // Questionnaire alanları
  questionnaire: z
    .object({
      id: z.string().optional(),
      templateId: z.string(),
      code: z.string().optional(),
      name: z.string().min(2).max(200),
      description: z.string().max(1000).nullable().optional(),
      questions: z.array(
        z.object({
          id: z.string().optional(),
          code: z.string().min(1).max(64),
          label: z.string().min(1).max(240),
          helpText: z.string().max(500).nullable().optional(),
          questionType: z.enum(["number", "select", "multi_select", "boolean", "dimension"]),
          variableKey: z.string().min(1).max(64),
          options: z.array(z.any()).optional(),
          conditionalLogic: z.any().nullable().optional(),
          lineMapping: z.any().nullable().optional(),
          unit: z.string().max(32).nullable().optional(),
          minValue: z.number().nullable().optional(),
          maxValue: z.number().nullable().optional(),
          defaultValue: z.string().nullable().optional(),
          isRequired: z.boolean().optional(),
          sortOrder: z.number().int().optional(),
        })
      ),
    })
    .optional(),
})

export async function GET() {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const capabilities = await getCalcCapabilities(payload)
    const refData = await loadActiveEngineReferenceData(payload.branchId)
    const visible = refData.templates.filter(
      (t: any) =>
        t.isActive !== false &&
        (t.isPublic || t.ownerUserId === payload.userId || capabilities.canManageSettings)
    )
    return NextResponse.json({
      categories: refData.templateCategories,
      templates: visible,
    })
  } catch (error) {
    console.error("[calculator/v2/templates GET] Error:", error)
    return NextResponse.json({ error: "Şablonlar yüklenemedi." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "create")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const parsed = templateCreateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Geçersiz şablon verisi.", details: parsed.error.flatten() },
        { status: 400 }
      )
    }

    const data = parsed.data
    const capabilities = await getCalcCapabilities(payload)

    // 1. Soru Formu Tasarımı (yalnızca yönetici)
    if (data.action === "save_questionnaire" && data.questionnaire) {
      if (!capabilities.canManageSettings) {
        return NextResponse.json(
          { error: "Soru formu tasarlamak için yönetici yetkisi gereklidir." },
          { status: 403 }
        )
      }

      const qf = data.questionnaire
      // Soru formundaki tüm formülleri doğrula
      const formulaCheck = assertAllFormulasSafe(
        qf.questions.flatMap((q) => [
          { label: `Soru (${q.label}) miktar formülü`, expr: q.lineMapping?.quantityFormula },
          { label: `Soru (${q.label}) fiyat formülü`, expr: q.lineMapping?.unitPriceFormula },
        ])
      )
      if (!formulaCheck.valid) {
        return NextResponse.json({ error: formulaCheck.error }, { status: 400 })
      }

      let formRecord: any
      if (qf.id) {
        formRecord = await dbAny.questionnaireForm.update({
          where: { id: qf.id },
          data: {
            name: qf.name,
            description: qf.description ?? null,
            updatedAt: new Date(),
          },
        })
        await dbAny.question.deleteMany({ where: { formId: qf.id } }).catch(() => null)
      } else {
        formRecord = await dbAny.questionnaireForm.create({
          data: {
            templateId: qf.templateId,
            code: qf.code || `ANK-${String(Date.now()).slice(-6)}`,
            name: qf.name,
            description: qf.description ?? null,
            isActive: true,
            createdById: payload.userId,
          },
        })
      }

      const savedQuestions: any[] = []
      for (let i = 0; i < qf.questions.length; i++) {
        const q = qf.questions[i]
        const createdQ = await dbAny.question.create({
          data: {
            formId: formRecord.id,
            code: q.code,
            label: q.label,
            helpText: q.helpText ?? null,
            questionType: q.questionType,
            variableKey: q.variableKey,
            optionsJson: q.options ? JSON.stringify(q.options) : null,
            conditionalLogicJson: q.conditionalLogic ? JSON.stringify(q.conditionalLogic) : null,
            lineMappingJson: q.lineMapping ? JSON.stringify(q.lineMapping) : null,
            unit: q.unit ?? null,
            minValue: q.minValue ?? null,
            maxValue: q.maxValue ?? null,
            defaultValue: q.defaultValue ?? null,
            isRequired: Boolean(q.isRequired),
            sortOrder: q.sortOrder ?? i + 1,
          },
        })
        savedQuestions.push(createdQ)
      }

      await createAuditLog({
        userId: payload.userId,
        action: "CALCULATOR_QUESTIONNAIRE_SAVE",
        resource: "hesaplama",
        resourceId: formRecord.id,
        details: { templateId: qf.templateId, questionCount: savedQuestions.length },
      })

      return NextResponse.json({ form: formRecord, questions: savedQuestions }, { status: 201 })
    }

    // 2. Şablon Kopyalama
    if (data.action === "duplicate" && data.sourceTemplateId) {
      const src = await dbAny.calcTemplate.findUnique({ where: { id: data.sourceTemplateId } })
      if (!src) {
        return NextResponse.json({ error: "Kopyalanacak şablon bulunamadı." }, { status: 404 })
      }
      const copyCode = `${src.code}-KPY-${String(Date.now()).slice(-4)}`
      const created = await dbAny.calcTemplate.create({
        data: {
          code: copyCode,
          name: data.name?.trim() || `${src.name} (Kopya)`,
          description: src.description,
          categoryId: data.categoryId ?? src.categoryId,
          sector: src.sector,
          pricingModel: src.pricingModel,
          currency: src.currency,
          isPublic: false,
          isSystem: false,
          ownerUserId: payload.userId,
          branchId: payload.branchId ?? null,
          defaultLinesJson: src.defaultLinesJson,
          defaultCostComponentsJson: src.defaultCostComponentsJson,
          defaultVariablesJson: src.defaultVariablesJson,
          formulasJson: src.formulasJson,
          roundingConfigJson: src.roundingConfigJson,
          notes: src.notes,
          usageCount: 0,
          isActive: true,
        },
      })

      await createAuditLog({
        userId: payload.userId,
        action: "CALCULATOR_TEMPLATE_DUPLICATE",
        resource: "hesaplama",
        resourceId: created.id,
        details: { sourceTemplateId: src.id, code: copyCode },
      })

      return NextResponse.json({ template: created }, { status: 201 })
    }

    // 3. Yeni Şablon Oluşturma
    if (!data.name) {
      return NextResponse.json({ error: "Şablon adı zorunludur." }, { status: 400 })
    }

    // Ortak yayınlama yalnızca yönetici yetkisiyle
    const wantsPublic = Boolean(data.isPublic)
    if (wantsPublic && !capabilities.canPublishTemplates) {
      return NextResponse.json(
        { error: "Ortak şablon yayınlamak için yönetici yetkisi gereklidir." },
        { status: 403 }
      )
    }

    const formulaCheck = assertAllFormulasSafe([
      ...(data.defaultLines || []).map((l: any, idx: number) => ({
        label: `Şablon satırı #${idx + 1}`,
        expr: l?.formulaExpression,
      })),
      ...(data.defaultCostComponents || []).map((c: any) => ({
        label: `Şablon maliyet kalemi (${c?.name || "?"})`,
        expr: c?.formula,
      })),
      ...Object.entries(data.formulas || {}).map(([k, expr]) => ({
        label: `Şablon formülü (${k})`,
        expr,
      })),
    ])
    if (!formulaCheck.valid) {
      return NextResponse.json({ error: formulaCheck.error }, { status: 400 })
    }

    const code = data.code?.trim() || `SBL-${String(Date.now()).slice(-6)}`
    const created = await dbAny.calcTemplate.create({
      data: {
        code,
        name: data.name.trim(),
        description: data.description ?? null,
        categoryId: data.categoryId ?? null,
        sector: data.sector || "Genel",
        pricingModel: data.pricingModel || "fixed",
        currency: data.currency || "TRY",
        isPublic: wantsPublic,
        isSystem: false,
        publishedById: wantsPublic ? payload.userId : null,
        ownerUserId: payload.userId,
        branchId: payload.branchId ?? null,
        defaultLinesJson: JSON.stringify(data.defaultLines || []),
        defaultCostComponentsJson: JSON.stringify(data.defaultCostComponents || []),
        defaultVariablesJson: JSON.stringify(data.defaultVariables || []),
        formulasJson: JSON.stringify(data.formulas || {}),
        roundingConfigJson: data.roundingConfig ? JSON.stringify(data.roundingConfig) : null,
        notes: data.notes ?? null,
        usageCount: 0,
        isActive: true,
      },
    })

    await createAuditLog({
      userId: payload.userId,
      action: "CALCULATOR_TEMPLATE_CREATE",
      resource: "hesaplama",
      resourceId: created.id,
      details: { code, name: created.name, isPublic: wantsPublic },
    })

    return NextResponse.json({ template: created }, { status: 201 })
  } catch (error) {
    console.error("[calculator/v2/templates POST] Error:", error)
    return NextResponse.json({ error: "Şablon kaydedilemedi." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const guard = await requirePermission("hesaplama", "update")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const body = await req.json()
    const id = String(body?.id || "")
    if (!id) return NextResponse.json({ error: "Şablon ID zorunludur." }, { status: 400 })

    const capabilities = await getCalcCapabilities(payload)
    const existing = await dbAny.calcTemplate.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Şablon bulunamadı." }, { status: 404 })
    if (existing.ownerUserId !== payload.userId && !capabilities.canManageSettings) {
      return NextResponse.json({ error: "Bu şablonu düzenleme yetkiniz yok." }, { status: 403 })
    }

    if (typeof body.isPublic === "boolean" && body.isPublic && !capabilities.canPublishTemplates) {
      return NextResponse.json(
        { error: "Ortak şablon yayınlamak için yönetici yetkisi gereklidir." },
        { status: 403 }
      )
    }

    const updateData: Record<string, any> = { updatedAt: new Date() }
    if (typeof body.name === "string") updateData.name = body.name.trim()
    if (body.description !== undefined) updateData.description = body.description
    if (body.categoryId !== undefined) updateData.categoryId = body.categoryId
    if (typeof body.sector === "string") updateData.sector = body.sector
    if (typeof body.isPublic === "boolean") {
      updateData.isPublic = body.isPublic
      if (body.isPublic) updateData.publishedById = payload.userId
    }
    if (body.defaultLines) updateData.defaultLinesJson = JSON.stringify(body.defaultLines)
    if (body.defaultCostComponents) {
      updateData.defaultCostComponentsJson = JSON.stringify(body.defaultCostComponents)
    }
    if (body.defaultVariables) {
      updateData.defaultVariablesJson = JSON.stringify(body.defaultVariables)
    }
    if (body.formulas) {
      const check = assertAllFormulasSafe(
        Object.entries(body.formulas).map(([k, expr]) => ({
          label: `Formül (${k})`,
          expr: String(expr),
        }))
      )
      if (!check.valid) return NextResponse.json({ error: check.error }, { status: 400 })
      updateData.formulasJson = JSON.stringify(body.formulas)
    }

    const updated = await dbAny.calcTemplate.update({ where: { id }, data: updateData })

    await createAuditLog({
      userId: payload.userId,
      action: "CALCULATOR_TEMPLATE_UPDATE",
      resource: "hesaplama",
      resourceId: id,
      details: { name: updated.name, isPublic: updated.isPublic },
    })

    return NextResponse.json({ template: updated })
  } catch (error) {
    console.error("[calculator/v2/templates PATCH] Error:", error)
    return NextResponse.json({ error: "Şablon güncellenemedi." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const guard = await requirePermission("hesaplama", "delete")
  if (guard instanceof NextResponse) return guard
  const { payload } = guard

  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    if (!id) return NextResponse.json({ error: "Şablon ID zorunludur." }, { status: 400 })

    const capabilities = await getCalcCapabilities(payload)
    const existing = await dbAny.calcTemplate.findUnique({ where: { id } })
    if (!existing) return NextResponse.json({ error: "Şablon bulunamadı." }, { status: 404 })
    if (existing.ownerUserId !== payload.userId && !capabilities.canManageSettings) {
      return NextResponse.json({ error: "Bu şablonu silme yetkiniz yok." }, { status: 403 })
    }

    await dbAny.calcTemplate.delete({ where: { id } })
    await createAuditLog({
      userId: payload.userId,
      action: "CALCULATOR_TEMPLATE_DELETE",
      resource: "hesaplama",
      resourceId: id,
      details: { code: existing.code, name: existing.name },
    })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("[calculator/v2/templates DELETE] Error:", error)
    return NextResponse.json({ error: "Şablon silinemedi." }, { status: 500 })
  }
}
