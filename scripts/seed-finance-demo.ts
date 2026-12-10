/**
 * Sunum ERP — Kurumsal Finans Modülü Demo Verisi Ekleme ve Geri Alma CLI Aracı
 * Kullanım:
 *   npm run seed:finance
 *   npm run seed:finance:rollback
 */

process.env.SUNUM_DISABLE_CRON = "1"

import { rollbackFinanceDemoSeeds, runFinanceDemoSeeds } from "../lib/finance/seed"

async function main() {
  const args = process.argv.slice(2)
  const noBackup = args.includes("--no-backup")
  const command = args.find((a) => !a.startsWith("--")) ?? "seed"

  if (command === "seed") {
    const report = await runFinanceDemoSeeds({
      createBackup: !noBackup,
      backupLabel: "cli-finance-enterprise-seed",
    })
    console.log("✅ Kurumsal Finans demo seed başarıyla tamamlandı.")
    console.log(`   Alınan Yedek ID      : ${report.backupId ?? "YOK"}`)
    console.log(`   Mevcut Veri Bütünlüğü: ${report.preExistingIntegrityIntact ? "TAM (%100 korundu)" : "HATA"}`)
    for (const step of report.modulesExecuted) {
      console.log(`   - ${step.moduleKey}: eklendi=${JSON.stringify(step.inserted)}, atlandı=${step.skippedExisting}`)
    }
    return
  }

  if (command === "rollback") {
    const res = rollbackFinanceDemoSeeds({
      createSafetyBackup: true,
      backupLabel: "cli-finance-enterprise-rollback",
    })
    console.log("↩️  Kurumsal Finans demo seed geri alındı.")
    console.log(`   Kaldırılan Kayıtlar  : ${JSON.stringify(res.removedByCollection)}`)
    return
  }

  console.error(`❌ Bilinmeyen komut: ${command}. Kullanım: seed | rollback`)
  process.exit(1)
}

main().catch((err) => {
  console.error("❌ Finans seed hatası:", err instanceof Error ? err.message : err)
  process.exit(1)
})
