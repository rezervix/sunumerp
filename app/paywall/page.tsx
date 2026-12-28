"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { CreditCard, Check, Shield, Award, HelpCircle, ArrowLeft, Sparkles, CheckCircle2, Lock } from "lucide-react"

export default function PaywallPage() {
  const router = useRouter()
  const [selectedPlan, setSelectedPlan] = useState<"free" | "pro" | "enterprise">("pro")
  const [cardHolder, setCardHolder] = useState("")
  const [cardNumber, setCardNumber] = useState("")
  const [expMonth, setExpMonth] = useState("")
  const [expYear, setExpYear] = useState("")
  const [cvc, setCvc] = useState("")

  const [isLoading, setIsLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")
  const [successMsg, setSuccessMsg] = useState("")

  // Dynamic formatting for card number
  const handleCardNumberChange = (value: string) => {
    const clean = value.replace(/\D/g, "")
    const formatted = clean.match(/.{1,4}/g)?.join(" ") || clean
    setCardNumber(formatted.substring(0, 19))
  }

  // Handle Checkout / Payment
  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setErrorMsg("")
    setSuccessMsg("")

    try {
      let payload = {}
      if (selectedPlan === "free") {
        payload = {
          planName: "free",
          cardHolderName: "Free User",
          cardNumber: "0000000000000000",
          expireMonth: "12",
          expireYear: "30",
          cvc: "000"
        }
      } else {
        if (!cardHolder || !cardNumber || !expMonth || !expYear || !cvc) {
          setErrorMsg("Lütfen tüm kart alanlarını doldurunuz.")
          setIsLoading(false)
          return
        }
        payload = {
          planName: selectedPlan,
          cardHolderName: cardHolder,
          cardNumber: cardNumber.replace(/\s+/g, ""),
          expireMonth: expMonth,
          expireYear: expYear,
          cvc
        }
      }

      const res = await fetch("/api/iyzico/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })

      const data = await res.json()

      if (res.ok) {
        setSuccessMsg("Aboneliğiniz başarıyla etkinleştirildi! Yönlendiriliyorsunuz...")
        setTimeout(() => {
          router.push("/dashboard")
        }, 1500)
      } else {
        setErrorMsg(data.error || "Ödeme işlemi gerçekleştirilemedi.")
      }
    } catch (err) {
      setErrorMsg("Bağlantı hatası oluştu.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[var(--text)] p-6 md:p-12 flex flex-col justify-center items-center relative overflow-hidden">
      
      {/* Ambient Glows */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_60%_at_50%_-20%,rgba(16,185,129,0.12),transparent)]" />
      <div className="fixed -bottom-40 -right-40 size-[500px] rounded-full bg-[var(--brand)]/5 blur-[120px] pointer-events-none" />

      <div className="w-full max-w-5xl space-y-8 z-10">
        
        {/* Header */}
        <div className="text-center space-y-3">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[var(--brand)]/10 text-[var(--brand)] border border-[var(--brand-line)] rounded-full text-xs font-semibold uppercase tracking-wider">
            <Sparkles size={14} /> Sunum ERP SaaS Lisanslama
          </span>
          <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[var(--text)]">Kullanım Planınızı Seçin</h1>
          <p className="text-sm text-[var(--text-muted)] max-w-lg mx-auto font-light">
            İşletmeniz için en uygun abonelik paketini seçerek tüm ERP ve operasyon modüllerini kesintisiz kullanın.
          </p>
        </div>

        {/* Pricing Tiers */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Paket 1: Ücretsiz */}
          <div
            onClick={() => setSelectedPlan("free")}
            className={`border rounded-[24px] p-6 cursor-pointer transition-all flex flex-col justify-between h-80 relative bg-white/90 ${ selectedPlan === "free" ? "border-[var(--brand)] ring-1 ring-[var(--brand-line)] shadow-[0_0_20px_rgba(52,211,153,0.15)] scale-[1.02]" : "border-[var(--line)] hover:border-[var(--line)]" }`}
          >
            <div className="space-y-4">
              <div className="flex justify-between items-start">
                <span className="px-3 py-1 bg-[var(--muted-bg)] text-[var(--text-muted)] border border-[var(--line)] rounded-full text-xs font-semibold">Başlangıç</span>
                {selectedPlan === "free" && (
                  <div className="size-5 rounded-full bg-[var(--brand)] flex items-center justify-center text-white">
                    <Check size={12} className="stroke-[3]" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--text)]">Paket 1 (Ücretsiz)</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">Temel özelliklerin ücretsiz kullanımı</p>
              </div>
              <div className="text-2xl font-light text-[var(--text)]">0 TL <span className="text-xs font-normal text-[var(--text-muted)]">/ Süresiz</span></div>
              <ul className="text-xs space-y-2 text-[var(--text-muted)]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Dashboard İzleme</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Temel Ayarlar</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Teknik Destek</li>
              </ul>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium flex items-center gap-1.5"><Shield size={12} className="text-[var(--text-muted)]" /> Sadece 3 temel ekran</div>
          </div>

          {/* Paket 2: Profesyonel */}
          <div
            onClick={() => setSelectedPlan("pro")}
            className={`border rounded-[24px] p-6 cursor-pointer transition-all flex flex-col justify-between h-80 relative bg-white/90 ${ selectedPlan === "pro" ? "border-[var(--brand)] ring-1 ring-[var(--brand-line)] shadow-[0_0_20px_rgba(52,211,153,0.2)] scale-[1.02]" : "border-[var(--line)] hover:border-[var(--line)]" }`}
          >
            <div className="absolute -top-3 right-6 px-3 py-0.5 bg-[var(--brand)] text-white rounded-full text-[10px] font-bold uppercase tracking-wider shadow-sm">
              Popüler
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-start">
                <span className="px-3 py-1 bg-[var(--brand)]/10 text-[var(--brand)] border border-[var(--brand-line)] rounded-full text-xs font-semibold">Önerilen</span>
                {selectedPlan === "pro" && (
                  <div className="size-5 rounded-full bg-[var(--brand)] flex items-center justify-center text-white">
                    <Check size={12} className="stroke-[3]" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--text)]">Paket 2 (Profesyonel)</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">Gelişmiş ERP modülleri ve tüm ekranlar</p>
              </div>
              <div className="space-y-0.5">
                <div className="text-2xl font-light text-[var(--text)]">15.000 TL <span className="text-xs font-normal text-[var(--text-muted)]">/ Ay</span></div>
                <div className="text-[11px] text-[var(--brand)] font-semibold">İlk 3 Ay Sadece 10.000 TL / Ay</div>
              </div>
              <ul className="text-xs space-y-2 text-[var(--text-muted)]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Sınırsız CRM &amp; Proje Takibi</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Finansal Analiz &amp; Raporlar</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Detaylı Personel Denetim</li>
              </ul>
            </div>
            <div className="text-[11px] text-[var(--brand)] font-medium flex items-center gap-1.5"><Award size={12} /> Tüm modüller tam açık</div>
          </div>

          {/* Paket 3: Enterprise */}
          <div
            onClick={() => setSelectedPlan("enterprise")}
            className={`border rounded-[24px] p-6 cursor-pointer transition-all flex flex-col justify-between h-80 relative bg-white/90 ${ selectedPlan === "enterprise" ? "border-[var(--brand)] ring-1 ring-[var(--brand-line)] shadow-[0_0_20px_rgba(52,211,153,0.15)] scale-[1.02]" : "border-[var(--line)] hover:border-[var(--line)]" }`}
          >
            <div className="space-y-4">
              <div className="flex justify-between items-start">
                <span className="px-3 py-1 bg-[var(--muted-bg)] text-[var(--text-muted)] border border-[var(--line)] rounded-full text-xs font-semibold">Özel</span>
                {selectedPlan === "enterprise" && (
                  <div className="size-5 rounded-full bg-[var(--brand)] flex items-center justify-center text-white">
                    <Check size={12} className="stroke-[3]" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-[var(--text)]">Paket 3 (Enterprise)</h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">Özel altyapı ve genişletilmiş yetkiler</p>
              </div>
              <div className="text-2xl font-light text-[var(--text)]">30.000 TL <span className="text-xs font-normal text-[var(--text-muted)]">/ Ay</span></div>
              <ul className="text-xs space-y-2 text-[var(--text-muted)]">
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Özel Domain Desteği</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> 7/24 Özel Destek Hattı</li>
                <li className="flex items-center gap-2"><CheckCircle2 size={14} className="text-[var(--brand)]" /> Özel Sunucu &amp; API Erişimi</li>
              </ul>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] font-medium flex items-center gap-1.5"><HelpCircle size={12} className="text-[var(--text-muted)]" /> Şirkete özel altyapı</div>
          </div>

        </div>

        {/* Payment Checkout Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-8 items-start">
          
          {/* Left info column */}
          <div className="lg:col-span-2 space-y-6 bg-white/90 border border-[var(--line)] rounded-[24px] p-6 shadow-md">
            <h4 className="font-bold text-base text-[var(--text)]">Ödeme Detayları</h4>
            <div className="space-y-4 text-xs">
              <div className="flex justify-between border-b border-[var(--line)] pb-2.5">
                <span className="text-[var(--text-muted)]">Seçilen Plan</span>
                <span className="font-bold capitalize text-[var(--text)]">{selectedPlan}</span>
              </div>
              <div className="flex justify-between border-b border-[var(--line)] pb-2.5">
                <span className="text-[var(--text-muted)]">Birim Fiyat</span>
                <span className="text-[var(--text-2)]">
                  {selectedPlan === "free" ? "0 TL" : selectedPlan === "pro" ? "15.000 TL" : "30.000 TL"}
                </span>
              </div>
              {selectedPlan === "pro" && (
                <div className="text-xs text-[var(--brand)] bg-[var(--brand)]/10 p-3 rounded-xl border border-[var(--brand-line)] font-medium">
                  Kampanya Kapsamında ilk 3 ay için sadece 10.000 TL faturalandırılacaktır.
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-[var(--brand)] pt-1">
                <span>Toplam Tutar</span>
                <span>
                  {selectedPlan === "free" ? "0 TL" : selectedPlan === "pro" ? "10.000 TL (Kampanya)" : "30.000 TL"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)] bg-[var(--page)] p-3 rounded-xl border border-[var(--line)]">
              <Lock size={15} className="text-[var(--brand)] shrink-0" />
              <span>Ödemeleriniz PCI-DSS uyumlu 256-bit SSL korumasıyla şifrelenir.</span>
            </div>
          </div>

          {/* Right credit card checkout form */}
          <form onSubmit={handleCheckout} className="lg:col-span-3 bg-white/90 border border-[var(--line)] rounded-[24px] p-8 space-y-6 shadow-md">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-[var(--brand)]/10 border border-[var(--brand-line)] flex items-center justify-center text-[var(--brand)]">
                <CreditCard size={18} />
              </div>
              <div>
                <h4 className="font-bold text-sm text-[var(--text)]">Güvenli Kart Ödeme</h4>
                <p className="text-xs text-[var(--text-muted)]">Kart bilgilerinizi girerek aboneliğinizi başlatın</p>
              </div>
            </div>

            {selectedPlan === "free" ? (
              <div className="p-6 bg-[var(--page)] border border-[var(--line)] rounded-2xl text-center space-y-2">
                <Check className="size-8 text-[var(--brand)] mx-auto" />
                <p className="text-sm font-semibold text-[var(--text)]">Ücretsiz paket için kredi kartı gerekmemektedir.</p>
                <p className="text-xs text-[var(--text-muted)]">Onayladığınızda sadece Dashboard, Ayarlar ve Teknik Destek paneline erişebileceksiniz.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Card holder */}
                <div className="space-y-1.5">
                  <label className="text-xs text-[var(--text-muted)] font-medium uppercase tracking-wider">KART ÜZERİNDEKİ İSİM</label>
                  <input
                    type="text"
                    required
                    placeholder="Ad Soyad"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="w-full h-11 bg-white border border-[var(--line)] rounded-xl px-4 text-xs focus:outline-none focus:border-[var(--brand-line)] text-[var(--text)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                {/* Card number */}
                <div className="space-y-1.5">
                  <label className="text-xs text-[var(--text-muted)] font-medium uppercase tracking-wider">KART NUMARASI</label>
                  <input
                    type="text"
                    required
                    placeholder="0000 0000 0000 0000"
                    value={cardNumber}
                    onChange={(e) => handleCardNumberChange(e.target.value)}
                    className="w-full h-11 bg-white border border-[var(--line)] rounded-xl px-4 text-xs font-mono focus:outline-none focus:border-[var(--brand-line)] text-[var(--text)] placeholder:text-[var(--text-muted)]"
                  />
                </div>

                {/* Expiry and CVV */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs text-[var(--text-muted)] font-medium uppercase tracking-wider">AY</label>
                    <input
                      type="text"
                      required
                      placeholder="MM"
                      maxLength={2}
                      value={expMonth}
                      onChange={(e) => setExpMonth(e.target.value.replace(/\D/g, ""))}
                      className="w-full h-11 bg-white border border-[var(--line)] rounded-xl px-3 text-xs text-center focus:outline-none focus:border-[var(--brand-line)] text-[var(--text)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-[var(--text-muted)] font-medium uppercase tracking-wider">YIL</label>
                    <input
                      type="text"
                      required
                      placeholder="YY"
                      maxLength={2}
                      value={expYear}
                      onChange={(e) => setExpYear(e.target.value.replace(/\D/g, ""))}
                      className="w-full h-11 bg-white border border-[var(--line)] rounded-xl px-3 text-xs text-center focus:outline-none focus:border-[var(--brand-line)] text-[var(--text)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-[var(--text-muted)] font-medium uppercase tracking-wider">CVC</label>
                    <input
                      type="password"
                      required
                      placeholder="000"
                      maxLength={3}
                      value={cvc}
                      onChange={(e) => setCvc(e.target.value.replace(/\D/g, ""))}
                      className="w-full h-11 bg-white border border-[var(--line)] rounded-xl px-3 text-xs text-center focus:outline-none focus:border-[var(--brand-line)] text-[var(--text)] placeholder:text-[var(--text-muted)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-[var(--bad)] font-semibold bg-[var(--bad-soft)] border border-[var(--bad-line)] p-3 rounded-xl">
                {errorMsg}
              </p>
            )}

            {successMsg && (
              <p className="text-xs text-[var(--brand)] font-semibold bg-[var(--brand)]/10 border border-[var(--brand-line)] p-3 rounded-xl">
                {successMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 rounded-xl bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white shadow-sm font-semibold text-xs transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              {isLoading ? "İşleniyor..." : selectedPlan === "free" ? "Ücretsiz Planı Başlat" : "Ödeme Yap ve Planı Başlat"}
            </button>
          </form>

        </div>

      </div>
    </div>
  )
}
