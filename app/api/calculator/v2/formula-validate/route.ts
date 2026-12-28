import { NextResponse } from "next/server"
import { z } from "zod"
import { requirePermission } from "@/lib/auth/server-permission"
import {
  evaluateFormula,
  FormulaError,
  validateFormula,
} from "@/lib/calculator/engine"

const schema = z.object({
  expression: z.string().max(1200),
  sampleVariables: z.record(z.string(), z.number()).optional(),
})

export async function POST(req: Request) {
  const guard = await requirePermission("hesaplama", "read")
  if (guard instanceof NextResponse) return guard

  try {
    const body = await req.json()
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ valid: false, error: { message: "Geçersiz formül isteği." } }, { status: 400 })
    }

    const { expression, sampleVariables } = parsed.data
    const validation = validateFormula(expression)
    if (!validation.valid) {
      return NextResponse.json({
        valid: false,
        referencedVariables: validation.referencedVariables,
        error: validation.error,
        previewValue: null,
      })
    }

    try {
      const vars: Record<string, number> = {}
      for (const v of validation.referencedVariables) {
        vars[v] = sampleVariables && typeof sampleVariables[v] === "number" ? sampleVariables[v] : 1
      }
      if (sampleVariables) {
        Object.assign(vars, sampleVariables)
      }
      const evalRes = evaluateFormula(expression, vars)
      return NextResponse.json({
        valid: true,
        referencedVariables: validation.referencedVariables,
        error: null,
        previewValue: Number(evalRes.value.toFixed(4)),
        usedSampleVariables: vars,
      })
    } catch (err) {
      if (err instanceof FormulaError) {
        return NextResponse.json({
          valid: false,
          referencedVariables: validation.referencedVariables,
          error: {
            code: err.code,
            message: err.message,
            position: err.position,
            token: err.token,
          },
          previewValue: null,
        })
      }
      throw err
    }
  } catch (error) {
    console.error("[calculator/v2/formula-validate] Error:", error)
    return NextResponse.json(
      { valid: false, error: { message: "Formül doğrulama sırasında sunucu hatası oluştu." } },
      { status: 500 }
    )
  }
}
