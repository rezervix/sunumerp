/**
 * Sunum ERP — Notlar ve Yapılacaklar Demo Verisi Ekleme ve Geri Alma CLI Aracı
 *
 * NOT: Mevcut scripts/seed-demo-database.js dosyasına DOKUNMAZ; yalnızca Notlar ve
 * Yapılacaklar modüllerinin eklemeli (additive), demo kilitli ve geri alınabilir verisini yönetir.
 *
 * Kullanım:
 *   cross-env SUNUM_DISABLE_CRON=1 npx tsx scripts/seed-notes-tasks-demo.ts seed
 *   cross-env SUNUM_DISABLE_CRON=1 npx tsx scripts/seed-notes-tasks-demo.ts rollback
 */

process.env.SUNUM_DISABLE_CRON = "1"

import {
  rollbackAllNotesTasksDemoSeeds,
  runAllNotesTasksDemoSeeds,
} from "../lib/notes-tasks/seed"

async function main() {
  const args = process.argv.slice(2)
  const noBackup = args.includes("--no-backup")
  const command = args.find((a) => !a.startsWith("--")) ?? "seed"

  if (command === "seed") {
    const report = await runAllNotesTasksDemoSeeds({
      createBackup: !noBackup,
      backupLabel: "cli-notes-tasks-seed",
    })
    console.log("✅ Notlar & Yapılacaklar demo seed işlemi tamamlandı.")
    console.log(`   Ortam                : ${report.environment}`)
    console.log(`   Alınan Yedek ID      : ${report.backupId ?? "YOK"}`)
    console.log(
      `   Mevcut Veri Bütünlüğü: ${report.preExistingIntegrityIntact ? "TAM (%100 korundu)" : "HATA"}`
    )
    for (const step of report.modulesExecuted) {
      const totalInserted = Object.values(step.inserted).reduce((a, b) => a + b, 0)
      console.log(
        `   - ${step.moduleKey}: toplam_eklenen=${totalInserted}, atlanan=${step.skippedExisting}, detay=${JSON.stringify(step.inserted)}`
      )
    }
    return
  }

  if (command === "rollback") {
    const res = rollbackAllNotesTasksDemoSeeds({
      createSafetyBackup: !noBackup,
      backupLabel: "cli-notes-tasks-rollback",
    })
    console.log("↩️  Notlar & Yapılacaklar demo seed kayıtları geri alındı.")
    console.log(`   Güvenlik Yedeği      : ${res.backupId ?? "YOK"}`)
    console.log(`   Kaldırılan Kayıtlar  : ${JSON.stringify(res.removedByCollection)}`)
    console.log(
      `   Mevcut Veri Bütünlüğü: ${res.preExistingIntegrityIntact ? "TAM (%100 korundu)" : "HATA"}`
    )
    return
  }

  console.error(`❌ Bilinmeyen komut: ${command}. Kullanım: seed | rollback`)
  process.exit(1)
}

main().catch((err) => {
  console.error("❌ Notlar & Yapılacaklar seed hatası:", err instanceof Error ? err.message : err)
  process.exit(1)
})
