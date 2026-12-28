/**
 * Kullanıcı Arayüz Tercihi API (Multi-Interface Design System)
 * GET /api/user/appearance — Oturum açmış kullanıcının kayıtlı arayüz preset'ini döner
 * PUT /api/user/appearance — Yalnızca oturum açmış kullanıcının arayüz tercihini günceller
 */

import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { createAuditLog } from "@/lib/audit"
import { getAuthPayload } from "@/lib/auth/server-permission"
import {
  DEFAULT_INTERFACE_PRESET,
  isValidInterfacePresetId,
  normalizeInterfacePresetId,
} from "@/lib/appearance/presets"

export async function GET() {
  try {
    const payload = await getAuthPayload()
    if (!payload) {
      return NextResponse.json(
        { error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      )
    }

    const dbAny = prisma as any
    const row = await dbAny.userUiPreference
      ?.findUnique({ where: { userId: payload.userId } })
      .catch(() => null)

    return NextResponse.json({
      userId: payload.userId,
      interfacePreset: normalizeInterfacePresetId(row?.interfacePreset),
      sidebarCollapsed: Boolean(row?.sidebarCollapsed ?? false),
      density: typeof row?.density === "string" ? row.density : "comfortable",
      updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    })
  } catch (error) {
    console.error("[api/user/appearance] GET failed:", error)
    return NextResponse.json({
      interfacePreset: DEFAULT_INTERFACE_PRESET,
      sidebarCollapsed: false,
      density: "comfortable",
      updatedAt: null,
    })
  }
}

export async function PUT(req: Request) {
  try {
    const payload = await getAuthPayload()
    if (!payload) {
      return NextResponse.json(
        { error: "Oturum açmanız gerekiyor." },
        { status: 401 }
      )
    }

    const body = await req.json().catch(() => ({}))
    const requestedPreset = body?.interfacePreset

    if (requestedPreset !== undefined && !isValidInterfacePresetId(requestedPreset)) {
      return NextResponse.json(
        { error: "Geçersiz arayüz tasarımı seçimi." },
        { status: 400 }
      )
    }

    const dbAny = prisma as any
    const existing = await dbAny.userUiPreference
      ?.findUnique({ where: { userId: payload.userId } })
      .catch(() => null)

    const nextPreset =
      requestedPreset !== undefined
        ? normalizeInterfacePresetId(requestedPreset)
        : normalizeInterfacePresetId(existing?.interfacePreset)

    const nextSidebarCollapsed =
      typeof body?.sidebarCollapsed === "boolean"
        ? body.sidebarCollapsed
        : Boolean(existing?.sidebarCollapsed ?? false)

    const nextDensity =
      body?.density === "compact" || body?.density === "comfortable"
        ? body.density
        : typeof existing?.density === "string"
          ? existing.density
          : "comfortable"

    let saved: any = null
    if (existing) {
      saved = await dbAny.userUiPreference.update({
        where: { userId: payload.userId },
        data: {
          interfacePreset: nextPreset,
          sidebarCollapsed: nextSidebarCollapsed,
          density: nextDensity,
        },
      })
    } else {
      saved = await dbAny.userUiPreference.create({
        data: {
          userId: payload.userId,
          interfacePreset: nextPreset,
          sidebarCollapsed: nextSidebarCollapsed,
          density: nextDensity,
        },
      })
    }

    await createAuditLog({
      userId: payload.userId,
      action: "UPDATE_UI_APPEARANCE",
      resource: "SETTINGS",
      resourceId: payload.userId,
      details: {
        interfacePreset: nextPreset,
        sidebarCollapsed: nextSidebarCollapsed,
      },
    }).catch(() => undefined)

    return NextResponse.json({
      ok: true,
      userId: payload.userId,
      interfacePreset: nextPreset,
      sidebarCollapsed: nextSidebarCollapsed,
      density: nextDensity,
      updatedAt: saved?.updatedAt
        ? new Date(saved.updatedAt).toISOString()
        : new Date().toISOString(),
    })
  } catch (error) {
    console.error("[api/user/appearance] PUT failed:", error)
    return NextResponse.json(
      { error: "Arayüz tercihi kaydedilirken bir hata oluştu." },
      { status: 500 }
    )
  }
}

