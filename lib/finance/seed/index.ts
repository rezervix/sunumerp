import {
  executeLogisticsDemoRollback,
  executeLogisticsDemoSeed,
  type LogisticsSeedModule,
} from "@/lib/logistics/seed/framework"
import { financeEnterpriseDemoSeedModule } from "./financeDemoSeed"

export const ALL_FINANCE_SEED_MODULES: readonly LogisticsSeedModule[] = [
  financeEnterpriseDemoSeedModule,
] as const

export async function runFinanceDemoSeeds(options?: {
  createBackup?: boolean
  backupLabel?: string
}) {
  return await executeLogisticsDemoSeed(ALL_FINANCE_SEED_MODULES, {
    createBackup: options?.createBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-finance-enterprise-seed",
  })
}

export function rollbackFinanceDemoSeeds(options?: {
  createSafetyBackup?: boolean
  backupLabel?: string
}) {
  return executeLogisticsDemoRollback(ALL_FINANCE_SEED_MODULES, {
    createSafetyBackup: options?.createSafetyBackup ?? true,
    backupLabel: options?.backupLabel ?? "pre-finance-enterprise-rollback",
  })
}
