/**
 * Notlar ve Yapılacaklar — Sunucu Route Yetki & Bağlam Yardımcısı
 *
 * Tüm yeni API uçları oturum + izin + UserAccessContext çözümlemesini bu yardımcıdan geçirir.
 */

import { NextResponse } from "next/server"
import { requirePermission } from "@/lib/auth/server-permission"
import { getUserAccessContext, type UserAccessContext } from "./accessControl"

export type AuthContextResult = { ctx: UserAccessContext } | NextResponse

export async function requireNotesContext(action: string): Promise<AuthContextResult> {
  const auth = await requirePermission("notes", action)
  if (auth instanceof NextResponse) return auth
  const ctx = await getUserAccessContext(auth.payload.userId, auth.payload.branchId)
  return { ctx }
}

export async function requireTodosContext(action: string): Promise<AuthContextResult> {
  const auth = await requirePermission("todos", action)
  if (auth instanceof NextResponse) return auth
  const ctx = await getUserAccessContext(auth.payload.userId, auth.payload.branchId)
  return { ctx }
}

export async function requireNotesOrTodosContext(action: string): Promise<AuthContextResult> {
  const notesAuth = await requirePermission("notes", action)
  if (!(notesAuth instanceof NextResponse)) {
    const ctx = await getUserAccessContext(notesAuth.payload.userId, notesAuth.payload.branchId)
    return { ctx }
  }
  if (notesAuth.status === 401) return notesAuth

  const todosAuth = await requirePermission("todos", action)
  if (todosAuth instanceof NextResponse) return todosAuth
  const ctx = await getUserAccessContext(todosAuth.payload.userId, todosAuth.payload.branchId)
  return { ctx }
}
