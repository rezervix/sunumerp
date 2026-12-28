"use client"

import React, { useEffect, useState } from "react"
import { useLanguage } from "@/lib/context/LanguageContext"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { HelpCircle, Loader2 } from "lucide-react"

interface Faq {
  id: string
  question: string
  answer: string
  category: string
  order: number
}

export default function SssPage() {
  const [faqs, setFaqs] = useState<Faq[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const { t } = useLanguage()

  useEffect(() => {
    async function fetchFaqs() {
      try {
        const response = await fetch("/api/faqs")
        if (!response.ok) {
          throw new Error("SSS verileri alınamadı.")
        }
        const data = await response.json()
        setFaqs(data)
      } catch (err: any) {
        setError(err.message || "Bilinmeyen bir hata oluştu.")
      } finally {
        setLoading(false)
      }
    }
    
    fetchFaqs()
  }, [])

  // Kategorilere göre gruplama
  const faqsByCategory = faqs.reduce((acc, faq) => {
    if (!acc[faq.category]) {
      acc[faq.category] = []
    }
    acc[faq.category].push(faq)
    return acc
  }, {} as Record<string, Faq[]>)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-center">
        <HelpCircle className="h-16 w-16 text-muted-foreground mb-4" />
        <h2 className="text-xl font-semibold mb-2">SSS Yüklenemedi</h2>
        <p className="text-muted-foreground max-w-md">
          {error} Lütfen sistem yöneticinizle iletişime geçin veya veritabanı bağlantınızı kontrol edin.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-light text-[var(--text)] tracking-tight">Sıkça Sorulan Sorular &amp; Modül Rehberleri</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Sistem kullanımı, modül rehberleri ve kullanıcı kılavuzları.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent("relaunch-onboarding", { detail: { guideId: "welcome-overview" } }))
          }}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white shadow-sm rounded-full text-xs font-medium shadow-sm transition-all shrink-0 cursor-pointer"
        >
          <HelpCircle size={15} />
          <span>Platform Rehberini Başlat</span>
        </button>
      </div>

      {Object.keys(faqsByCategory).length === 0 ? (
        <Card className="bg-white/80 backdrop-blur-xl border-[var(--line)] rounded-[20px] shadow-2xl">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center text-[var(--text-muted)]">
            <HelpCircle className="h-12 w-12 text-[var(--text-muted)] mb-3" />
            <p className="text-base font-medium text-[var(--text-2)]">Henüz soru eklenmemiş</p>
            <p className="text-xs text-[var(--text-muted)] mt-1">Şu anda gösterilecek SSS kaydı bulunmamaktadır.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.entries(faqsByCategory).map(([category, items]) => (
            <Card key={category} className="bg-white/80 backdrop-blur-xl border-[var(--line)] rounded-[20px] shadow-2xl overflow-hidden">
              <CardHeader className="border-b border-[var(--line)] pb-4">
                <CardTitle className="text-lg font-medium text-[var(--text)] tracking-tight">{category}</CardTitle>
                <CardDescription className="text-xs text-[var(--text-muted)]">{category} ile ilgili sıkça sorulan sorular</CardDescription>
              </CardHeader>
              <CardContent className="pt-4">
                <Accordion type="single" collapsible className="w-full">
                  {items.map((faq) => (
                    <AccordionItem key={faq.id} value={faq.id} className="border-[var(--line)]">
                      <AccordionTrigger className="text-left font-medium text-sm text-[var(--text-2)] hover:text-[var(--brand)] transition-colors">
                        {faq.question}
                      </AccordionTrigger>
                      <AccordionContent className="text-[var(--text-muted)] text-xs leading-relaxed">
                        {faq.answer}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
