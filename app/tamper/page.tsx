"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ShieldAlert, AlertTriangle, ShieldCheck, ArrowRight, LifeBuoy } from "lucide-react"
import Link from "next/link"

export default function TamperPage() {
  const router = useRouter()
  const [isTestMode, setIsTestMode] = useState<boolean | null>(null)

  useEffect(() => {
    async function checkStatus() {
      try {
        const res = await fetch("/api/system-config")
        if (res.ok) {
          const config = await res.json()
          setIsTestMode(!!config.securityDisabled)
        }
      } catch (err) {
        setIsTestMode(false)
      }
    }
    checkStatus()
  }, [])

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[var(--text)] flex flex-col items-center justify-center p-6 select-none relative overflow-hidden">
      {/* Dynamic Background Glows */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(16,185,129,0.12),transparent)]" />
      <div className="fixed top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 size-[500px] rounded-full bg-[var(--brand)]/5 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-lg bg-white/90 backdrop-blur-2xl border border-[var(--line)] rounded-[24px] p-8 text-center space-y-6 shadow-2xl relative overflow-hidden z-10">
        
        {isTestMode ? (
          /* TEST MODE ACTIVE BANNER */
          <>
            <div className="size-16 rounded-2xl bg-[var(--brand)]/10 border border-[var(--brand-line)] flex items-center justify-center mx-auto text-[var(--brand)] shadow-[0_0_20px_rgba(52,211,153,0.2)]">
              <ShieldCheck size={36} />
            </div>

            <div className="space-y-2">
              <span className="px-3 py-1 bg-[var(--brand)]/10 text-[var(--brand)] border border-[var(--brand-line)] rounded-full text-xs font-semibold uppercase tracking-wider">
                Test Modu Aktif
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text)]">Güvenlik Koruması Devre Dışı</h1>
              <p className="text-xs text-[var(--text-muted)]">
                <code className="bg-[var(--muted-bg)] px-1.5 py-0.5 rounded text-[var(--text-2)] font-mono">storage/TEST_MODE</code> dosyası bulundu.
              </p>
            </div>

            <div className="bg-[var(--page)] border border-[var(--line)] p-4 rounded-xl text-xs text-left leading-relaxed text-[var(--text-muted)] font-mono space-y-2">
              <p className="text-[var(--brand)] font-bold">[✓] TEST MODU BİLGİSİ</p>
              <p>&gt; Test bayrak dosyası silinmediği sürece güvenlik kilidi kapalı kalacaktır.</p>
              <p>&gt; Dosyayı sildiğinizde (storage/TEST_MODE) güvenlik koruması tekrar aktifleşecektir.</p>
            </div>

            <div className="pt-2">
              <button
                onClick={() => router.push("/dashboard")}
                className="w-full h-12 rounded-xl bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white shadow-sm font-semibold text-xs transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                Dashboard&apos;a Dön <ArrowRight size={16} />
              </button>
            </div>
          </>
        ) : (
          /* PRODUCTION SECURITY BREACH SCREEN */
          <>
            <div className="absolute top-0 left-0 w-full h-1 bg-red-500" />

            <div className="size-16 rounded-2xl bg-[var(--bad-soft)] border border-[var(--bad-line)] flex items-center justify-center mx-auto text-[var(--bad)] animate-pulse shadow-[0_0_20px_rgba(239,68,68,0.2)]">
              <ShieldAlert size={36} />
            </div>

            <div className="space-y-2">
              <h1 className="text-lg font-bold tracking-tight text-[var(--bad)] flex items-center justify-center gap-2">
                <AlertTriangle size={18} /> GÜVENLİK İHLALİ ALGILANDI
              </h1>
              <p className="text-xs text-[var(--text-muted)]">Sunum ERP Otonom Lisans Koruma Sistemi</p>
            </div>

            <div className="bg-red-500/[0.03] border border-[var(--bad-line)] p-5 rounded-xl text-xs text-left leading-relaxed text-[var(--text-muted)] font-mono space-y-2">
              <p className="text-[var(--bad)] font-bold">[!] SİSTEM KORUMASI DEVREDE</p>
              <p>&gt; İzinsiz kod veya bellek manipülasyonu algılandı.</p>
              <p>&gt; Güvenlik politikası gereği kullanıcı oturumu askıya alınmıştır.</p>
              <p>&gt; Veritabanı önbelleği emniyet amacıyla kilitlenmiştir.</p>
              <p className="text-[var(--text-2)] mt-2 font-sans font-medium">&gt; Lütfen sistem yöneticinizle irtibata geçin.</p>
            </div>

            <div className="flex items-center justify-between pt-2 text-[10px] text-[var(--text-muted)] font-mono border-t border-[var(--line)]">
              <span>KOD: 0x800F_TAMPER_DETECTED</span>
              <Link 
                href="/dashboard/support-tickets"
                className="text-[var(--brand)] hover:underline font-sans font-semibold flex items-center gap-1 cursor-pointer"
              >
                <LifeBuoy size={12} /> Destek Talebi
              </Link>
            </div>
          </>
        )}

      </div>
    </div>
  )
}
