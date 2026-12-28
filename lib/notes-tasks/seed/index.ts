/**
 * Notlar ve Yapılacaklar — Demo Seed Kayıt Defteri
 *
 * Mevcut `lib/logistics/seed/framework.ts` demo kilidi, yedekleme ve bütünlük doğrulama
 * altyapısını yeniden kullanır.
 */

import {
  executeLogisticsDemoRollback,
  executeLogisticsDemoSeed,
  type LogisticsSeedModule,
} from "@/lib/logistics/seed/framework"
import { faz1NotesTasksFoundationSeedModule } from "./faz1-temel-notlar-ve-gorevler"
import { faz2ComprehensiveNotesSeedModule } from "./faz2-kapsamli-notlar"
import { faz3ComprehensiveTasksSeedModule } from "./faz3-kapsamli-gorevler"
import { faz4GanttAutomationTimeReportSeedModule } from "./faz4-gantt-otomasyon-zaman-rapor"
import { faz5ContextNotificationsPrefsSeedModule } from "./faz5-baglam-bildirim-tercih"
import { faz6AiAssistantsDemoSeedModule } from "./faz6-yapay-zeka-demo"

export const ALL_NOTES_TASKS_SEED_MODULES: readonly LogisticsSeedModule[] = [
  faz1NotesTasksFoundationSeedModule,
  faz2ComprehensiveNotesSeedModule,
  faz3ComprehensiveTasksSeedModule,
  faz4GanttAutomationTimeReportSeedModule,
  faz5ContextNotificationsPrefsSeedModule,
  faz6AiAssistantsDemoSeedModule,
] as const

function filterModules(onlyModuleKeys?: string[]): readonly LogisticsSeedModule[] {
  if (!onlyModuleKeys || onlyModuleKeys.length === 0) return ALL_NOTES_TASKS_SEED_MODULES
  const keySet = new Set(onlyModuleKeys)
  return ALL_NOTES_TASKS_SEED_MODULES.filter((m) => keySet.has(m.moduleKey))
}

export async function runAllNotesTasksDemoSeeds(options?: {
  onlyModuleKeys?: string[]
  createBackup?: boolean
  backupLabel?: string
}) {
  return await executeLogisticsDemoSeed(filterModules(options?.onlyModuleKeys), {
    createBackup: options?.createBackup,
    backupLabel: options?.backupLabel ?? "pre-notes-tasks-seed",
  })
}

export function rollbackAllNotesTasksDemoSeeds(options?: {
  onlyModuleKeys?: string[]
  createSafetyBackup?: boolean
  backupLabel?: string
}) {
  return executeLogisticsDemoRollback(filterModules(options?.onlyModuleKeys), {
    createSafetyBackup: options?.createSafetyBackup,
    backupLabel: options?.backupLabel ?? "pre-notes-tasks-rollback",
  })
}

export {
  faz1NotesTasksFoundationSeedModule,
  faz2ComprehensiveNotesSeedModule,
  faz3ComprehensiveTasksSeedModule,
  faz4GanttAutomationTimeReportSeedModule,
  faz5ContextNotificationsPrefsSeedModule,
  faz6AiAssistantsDemoSeedModule,
}
