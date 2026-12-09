/**
 * Sunum ERP — Takvim Modülü Demo Seed Kayıt Defteri
 *
 * Mevcut `lib/logistics/seed/framework.ts` demo kilidi, otomatik yedekleme,
 * bütünlük doğrulama ve geri alma altyapısını yeniden kullanır.
 */

import {
  executeLogisticsDemoRollback,
  executeLogisticsDemoSeed,
  type LogisticsSeedModule,
} from "@/lib/logistics/seed/framework"
import { parca1TakvimDemoSeedModule } from "./parca1-takvim-demo"

export const ALL_CALENDAR_SEED_MODULES: readonly LogisticsSeedModule[] = [
  parca1TakvimDemoSeedModule,
] as const

export async function runCalendarDemoSeeds(options?: {
  createBackup?: boolean
  backupLabel?: string
}) {
  return await executeLogisticsDemoSeed(ALL_CALENDAR_SEED_MODULES, {
    createBackup: options?.createBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-calendar-parca1-seed",
  })
}

export function rollbackCalendarDemoSeeds(options?: {
  createSafetyBackup?: boolean
  backupLabel?: string
}) {
  return executeLogisticsDemoRollback(ALL_CALENDAR_SEED_MODULES, {
    createSafetyBackup: options?.createSafetyBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-calendar-parca1-rollback",
  })
}

export { parca1TakvimDemoSeedModule }
