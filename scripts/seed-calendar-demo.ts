/**
 * Sunum ERP — Takvim Modülü Parça 1 Demo Verisi Ekleme ve Geri Alma CLI Aracı
 *
 * NOT: Mevcut scripts/seed-demo-database.js dosyasına DOKUNMAZ; yalnızca Takvim
 * modülünün eklemeli (additive), demo kilitli ve geri alınabilir verisini yönetir.
 *
 * Kullanım:
 *   cross-env SUNUM_DISABLE_CRON=1 npx tsx scripts/seed-calendar-demo.ts seed
 *   cross-env SUNUM_DISABLE_CRON=1 npx tsx scripts/seed-calendar-demo.ts rollback
 */

process.env.SUNUM_DISABLE_CRON = "1"

import { rollbackCalendarDemoSeeds, runCalendarDemoSeeds } from "../lib/calendar/seed"

async function main() {
  const args = process.argv.slice(2)
  const noBackup = args.includes("--no-backup")
  const command = args.find((a) => !a.startsWith("--")) ?? "seed"

  if (command === "seed") {
    const report = await runCalendarDemoSeeds({
      createBackup: !noBackup,
      backupLabel: "cli-calendar-seed",
    })
    console.log("✅ Takvim Parça 1 + Parça 2 demo seed işlemi tamamlandı.")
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
    const res = rollbackCalendarDemoSeeds({
      createSafetyBackup: !noBackup,
      backupLabel: "cli-calendar-rollback",
    })
    console.log("↩️  Takvim Parça 1 + Parça 2 demo seed kayıtları geri alındı.")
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
  console.error("❌ Takvim demo seed hatası:", err instanceof Error ? err.message : err)
  process.exit(1)
})
