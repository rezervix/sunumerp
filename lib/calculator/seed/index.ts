/**
 * Hesaplama ve Teklif Motoru v2 — Demo Seed Kayıt Defteri
 *
 * Mevcut `lib/logistics/seed/framework.ts` demo kilidi, yedekleme ve bütünlük
 * doğrulama altyapısını yeniden kullanır.
 */

import {
  executeLogisticsDemoRollback,
  executeLogisticsDemoSeed,
  type LogisticsSeedModule,
} from "@/lib/logistics/seed/framework"
import { faz1HesaplamaMotoruSeedModule } from "./faz1-hesaplama-motoru"
import { faz2TeklifYasamDongusuSeedModule } from "./faz2-teklif-yasam-dongusu"

export const ALL_HESAPLAMA_SEED_MODULES: readonly LogisticsSeedModule[] = [
  faz1HesaplamaMotoruSeedModule,
  faz2TeklifYasamDongusuSeedModule,
] as const

export async function runAllHesaplamaDemoSeeds(options?: {
  createBackup?: boolean
  backupLabel?: string
}) {
  return await executeLogisticsDemoSeed(ALL_HESAPLAMA_SEED_MODULES, {
    createBackup: options?.createBackup,
    backupLabel: options?.backupLabel ?? "pre-hesaplama-v2-seed",
  })
}

export function rollbackAllHesaplamaDemoSeeds(options?: {
  createSafetyBackup?: boolean
  backupLabel?: string
}) {
  return executeLogisticsDemoRollback(ALL_HESAPLAMA_SEED_MODULES, {
    createSafetyBackup: options?.createSafetyBackup,
    backupLabel: options?.backupLabel ?? "pre-hesaplama-v2-rollback",
  })
}

export { faz1HesaplamaMotoruSeedModule }
