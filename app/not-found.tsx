import Link from "next/link"

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--page)] text-[var(--text)] px-4">
      <div className="text-center">
        <h1 className="text-[120px] font-bold text-[var(--text)] mb-2 leading-none tracking-tighter">404</h1>
        <h2 className="text-3xl font-bold text-[var(--text)] mb-4">Sayfa Bulunamadı</h2>
        <p className="text-[var(--text-muted)] mb-8 max-w-md mx-auto">Aradığınız sayfa mevcut değil veya taşınmış olabilir.</p>
        <Link
          href="/dashboard"
          className="inline-flex items-center justify-center gap-2 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white px-6 py-3 rounded-xl text-sm font-medium transition-all shadow-sm"
        >
          <span className="material-symbols-outlined text-[20px]">home</span>
          Ana Sayfaya Dön
        </Link>
      </div>
    </div>
  )
}
