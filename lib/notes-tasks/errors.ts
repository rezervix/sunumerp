/**
 * Notlar ve Yapılacaklar — Sunucu İçi Hata Sınıfı ve API Yardımcıları
 */

import { NextResponse } from "next/server"

export class NotesTasksDomainError extends Error {
  public readonly statusCode: number
  public readonly code: string
  public readonly details?: Record<string, unknown>

  constructor(
    message: string,
    statusCode = 400,
    code = "VALIDATION_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message)
    this.name = "NotesTasksDomainError"
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export function handleNotesTasksError(error: unknown, fallbackMessage = "İşlem sırasında bir hata oluştu.") {
  if (error instanceof NotesTasksDomainError) {
    return NextResponse.json(
      {
        error: error.message,
        code: error.code,
        ...(error.details ?? {}),
      },
      { status: error.statusCode }
    )
  }
  console.error("[NotesTasksAPI] Unexpected error:", error)
  return NextResponse.json(
    { error: fallbackMessage, code: "INTERNAL_ERROR" },
    { status: 500 }
  )
}

export function parseIntParam(value: string | null, fallback: number, min = 0, max = 500): number {
  if (value === null || value === "") return fallback
  const parsed = Number.parseInt(value, 10)
  if (!Number.isFinite(parsed)) return fallback
  return Math.max(min, Math.min(max, parsed))
}

export function parseBoolParam(value: string | null): boolean | undefined {
  if (value === null || value === "") return undefined
  if (value === "true" || value === "1") return true
  if (value === "false" || value === "0") return false
  return undefined
}

export function parseOptionalDate(value: unknown, fieldName: string): Date | null | undefined {
  if (value === undefined) return undefined
  if (value === null || value === "") return null
  const date = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(date.getTime())) {
    throw new NotesTasksDomainError(`Geçersiz tarih formatı: ${fieldName}`, 400, "INVALID_DATE")
  }
  return date
}
