/**
 * Sunum ERP — Finans Sunucu Servisleri Canlı E2E Entegrasyon Doğrulaması
 *
 * Doğrular (veritabanı yedeğini bozmadan test sonrası temizler):
 * 1. İdempotency koruması (aynı idempotencyKey ile 2. fiş açılmaz)
 * 2. Kilitli döneme (2026-09) sunucu tarafı kayıt engeli
 * 3. Hazırlayan/Onaylayan (Maker-Checker) ayrımı engeli
 * 4. Banka ekstresi mevcut hareketle eşleştirildiğinde çift muhasebe fişi oluşmaz
 * 5. Fatura ödemesinde bağlı Sipariş (`order`) ödeme durumunun geri yazılması
 */

process.env.SUNUM_DISABLE_CRON = "1"

import fs from "fs"
import path from "path"
import { prisma } from "../lib/db"
import { createJournalEntry } from "../lib/finance/server/accountingService"
import {
  createFinanceApprovalRequest,
  decideFinanceApprovalRequest,
} from "../lib/finance/server/financeAuthAndAudit"
import { confirmBankStatementMatch } from "../lib/finance/server/treasuryService"
import { createInvoice, recordInvoicePayment } from "../lib/finance/server/invoicingAndCurrentAccountService"

const DB_PATH = path.join(process.cwd(), "storage", "ajans-kutuphanesi", ".local-db.json")

let passed = 0
let failed = 0
function assert(name: string, cond: boolean, detail?: string) {
  if (cond) passed++
  else {
    failed++
    console.error(`❌ BAŞARISIZ [${name}]${detail ? `: ${detail}` : ""}`)
  }
}

async function main() {
  // Çalışma öncesi .local-db.json snapshot'ı al; test sonunda birebir geri yükle
  const originalDbSnapshot = fs.readFileSync(DB_PATH, "utf8")
  const actorA = {
    userId: "user-developer",
    username: "emre.yildirim",
    fullName: "Emre Yıldırım",
    branchId: "local-debug-branch",
    companyId: "fin-comp-main",
    isAdmin: false,
    canApprove: true,
    roleNames: ["Muhasebe & Finans"],
  }
  const actorB = {
    userId: "local-debug-user",
    username: "cicekana.dev",
    fullName: "Murat Çiçek",
    branchId: "local-debug-branch",
    companyId: "fin-comp-main",
    isAdmin: true,
    canApprove: true,
    roleNames: ["Super Admin"],
  }

  try {
    console.log("🧪 Sunum ERP Finans Servisleri E2E Doğrulama Başlatılıyor...\n")

    // 1. Kilitli Dönem (2026-09) Engeli
    let lockedBlocked = false
    try {
      await createJournalEntry(
        {
          companyId: "fin-comp-main",
          branchId: "local-debug-branch",
          entryType: "MAHSUP",
          entryDate: "2026-09-15T10:00:00.000Z",
          description: "Kilitli dönem testi",
          autoPost: true,
          lines: [
            { accountId: "fin-acc-100-01", debit: 500, credit: 0 },
            { accountId: "fin-acc-600-01", debit: 0, credit: 500 },
          ],
        },
        actorB
      )
    } catch (e: any) {
      lockedBlocked = e?.code === "FISCAL_PERIOD_LOCKED"
    }
    assert("E01 Kilitli muhasebe dönemine kayıt sunucuda reddedildi", lockedBlocked)

    // 2. İdempotency (Tekrarlanan Fiş Engeli)
    const idemKey = "e2e-test-idem-001"
    const first = await createJournalEntry(
      {
        companyId: "fin-comp-main",
        branchId: "local-debug-branch",
        entryType: "MAHSUP",
        entryDate: "2026-12-09T10:00:00.000Z",
        description: "İdempotency 1",
        idempotencyKey: idemKey,
        autoPost: true,
        lines: [
          { accountId: "fin-acc-100-01", debit: 750, credit: 0 },
          { accountId: "fin-acc-600-01", debit: 0, credit: 750 },
        ],
      },
      actorB
    )
    const second = await createJournalEntry(
      {
        companyId: "fin-comp-main",
        branchId: "local-debug-branch",
        entryType: "MAHSUP",
        entryDate: "2026-12-09T10:00:00.000Z",
        description: "İdempotency 2",
        idempotencyKey: idemKey,
        autoPost: true,
        lines: [
          { accountId: "fin-acc-100-01", debit: 750, credit: 0 },
          { accountId: "fin-acc-600-01", debit: 0, credit: 750 },
        ],
      },
      actorB
    )
    assert("E02 Aynı idempotencyKey ile ikinci fiş oluşturulmadı", first.id === second.id && Boolean(second.deduplicated))

    // 3. Maker-Checker (Hazırlayan kendi talebini onaylayamaz; 2. kişi onaylayabilir)
    const apr = await createFinanceApprovalRequest({
      entityType: "PAYMENT_ORDER",
      entityId: "test-po-99",
      entityRefNo: "ODM-TEST-99",
      amount: 25000,
      actor: actorA,
      reason: "Maker-checker testi",
    })
    let selfBlocked = false
    try {
      await decideFinanceApprovalRequest({ requestId: apr.id, decision: "APPROVE", actor: actorA })
    } catch (e: any) {
      selfBlocked = e?.code === "MAKER_CHECKER_VIOLATION"
    }
    assert("E03 Maker-Checker: Hazırlayan kendi onayını veremedi", selfBlocked)
    const approvedByB = await decideFinanceApprovalRequest({ requestId: apr.id, decision: "APPROVE", actor: actorB })
    assert("E04 Maker-Checker: İkinci yetkili onaylayabildi", approvedByB.status === "APPROVED")

    // 4. Banka Ekstresi Eşleştirmede Çift Muhasebeleştirme Engeli
    const jeCountBefore = ((await (prisma as any).finJournalEntry.findMany()) || []).length
    const matchRes = await confirmBankStatementMatch(
      { statementLineId: "fin-bsl-02", matchedTxId: "fin-tx-02" },
      actorB
    )
    const jeCountAfter = ((await (prisma as any).finJournalEntry.findMany()) || []).length
    assert("E05 Mevcut hareketle eşleştirme ikinci muhasebe fişi oluşturmadı", !matchRes.createdJournal && jeCountBefore === jeCountAfter)

    // 5. Fatura Tahsilatı -> Bağlı Sipariş (`order`) Ödeme Durumu Çift Yönlü Geri Yazımı
    const invRes = await createInvoice(
      {
        invoiceType: "SALES",
        currentAccountId: "fin-ca-ciceksepeti",
        orderId: "ord-02",
        currency: "TRY",
        lines: [{ name: "E2E Test Hizmet", quantity: 1, unitPrice: 10000, vatRate: 20 }],
      },
      actorB
    )
    await recordInvoicePayment(
      {
        invoiceId: invRes.invoice.id,
        cashBankAccountId: "fin-cb-garanti-tl",
        amount: 12000,
      },
      actorB
    )
    const updatedOrder = await prisma.order.findUnique({ where: { id: "ord-02" } })
    assert("E06 Fatura tam tahsilatında bağlı sipariş paymentStatus=paid güncellendi", updatedOrder?.paymentStatus === "paid")

    console.log(`\n✅ E2E GEÇEN: ${passed} | ❌ KALAN: ${failed}`)
    if (failed > 0) process.exitCode = 1
  } finally {
    // Test sonrası .local-db.json'ı tertemiz orijinal haline geri döndür
    fs.writeFileSync(DB_PATH, originalDbSnapshot, "utf8")
  }
}

main().catch((err) => {
  console.error("E2E test hatası:", err)
  process.exit(1)
})
