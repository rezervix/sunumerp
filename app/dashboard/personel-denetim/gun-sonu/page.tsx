"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth/context"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { 
  ClipboardCheck, Send, CheckCircle2, AlertTriangle, ArrowLeft, Plus, 
  Trash2, Edit, Check, X, RefreshCw, Clock, History 
} from "lucide-react"

interface ReportItem {
  branchId: string | null
  branchName: string
  items: string[]
}

interface EodReportData {
  id?: string
  status: "draft" | "submitted"
  autoContent: ReportItem[]
  manualContent: string
  submittedAt?: string
  isExisting?: boolean
  auditLogs?: Array<{
    id: string
    action: string
    createdAt: string
    details?: string
  }>
}

export default function GunSonuRaporuPage() {
  const { session } = useAuth()
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [report, setReport] = useState<EodReportData | null>(null)
  
  // Inline editing state
  const [editingIndex, setEditingIndex] = useState<{ branchIdx: number; itemIdx: number } | null>(null)
  const [editingText, setEditingText] = useState("")
  
  // Custom new item state per branch
  const [newItemTexts, setNewItemTexts] = useState<Record<number, string>>({})

  const fetchReport = async (regenerate = false) => {
    try {
      if (regenerate) setRegenerating(true)
      else setLoading(true)
      
      const res = await fetch(`/api/eod/draft${regenerate ? "?regenerate=true" : ""}`)
      if (res.ok) {
        const data = await res.json()
        setReport(data)
      } else {
        toast.error("Rapor taslağı alınamadı.")
      }
    } catch (error) {
      console.error("Error loading EOD report:", error)
      toast.error("Bir ağ hatası oluştu.")
    } finally {
      setLoading(false)
      setRegenerating(false)
    }
  }

  useEffect(() => {
    fetchReport()
  }, [])

  const handleUpdateBullet = (branchIdx: number, itemIdx: number, text: string) => {
    if (!report) return
    const updated = { ...report }
    updated.autoContent[branchIdx].items[itemIdx] = text
    setReport(updated)
  }

  const handleDeleteBullet = (branchIdx: number, itemIdx: number) => {
    if (!report) return
    const updated = { ...report }
    updated.autoContent[branchIdx].items.splice(itemIdx, 1)
    setReport(updated)
    toast.info("Madde silindi.")
  }

  const handleAddBullet = (branchIdx: number) => {
    if (!report) return
    const text = newItemTexts[branchIdx]?.trim()
    if (!text) return

    const updated = { ...report }
    updated.autoContent[branchIdx].items.push(text)
    setReport(updated)

    setNewItemTexts(prev => ({ ...prev, [branchIdx]: "" }))
    toast.success("Yeni madde eklendi.")
  }

  const handleSubmit = async () => {
    if (!report || !report.id) return
    setSubmitting(true)

    try {
      const res = await fetch("/api/eod", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportId: report.id,
          autoContent: report.autoContent,
          manualContent: report.manualContent,
        }),
      })

      if (res.ok) {
        const result = await res.json()
        toast.success("Gün Sonu Raporunuz başarıyla gönderildi!")
        setReport(result.data)
      } else {
        const errorData = await res.json()
        toast.error(errorData.error || "Rapor gönderilemedi.")
      }
    } catch (error) {
      console.error("Error submitting EOD report:", error)
      toast.error("Sunucu ile iletişim kurulamadı.")
    } finally {
      setSubmitting(false)
    }
  }

  const startEditing = (branchIdx: number, itemIdx: number, currentText: string) => {
    setEditingIndex({ branchIdx, itemIdx })
    setEditingText(currentText)
  }

  const saveEditing = (branchIdx: number, itemIdx: number) => {
    if (editingText.trim()) {
      handleUpdateBullet(branchIdx, itemIdx, editingText.trim())
    }
    setEditingIndex(null)
    setEditingText("")
  }

  const cancelEditing = () => {
    setEditingIndex(null)
    setEditingText("")
  }

  const todayStr = new Date().toLocaleDateString("tr-TR", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  })

  if (loading) {
    return (
      <div className="h-[calc(100vh-4rem)] flex flex-col items-center justify-center space-y-4">
        <RefreshCw className="h-8 w-8 text-[var(--brand)] animate-spin" />
        <p className="text-[var(--text-muted)] font-medium animate-pulse text-xs">Gün Sonu Raporunuz hazırlanıyor...</p>
        <span className="text-[11px] text-[var(--text-muted)] max-w-xs text-center">
          Bugünkü görevleriniz, içerik takvimi değişiklikleriniz ve chat aktiviteleriniz taranıyor.
        </span>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="p-6 text-center space-y-4">
        <AlertTriangle className="h-10 w-10 text-[var(--bad)] mx-auto" />
        <h2 className="text-lg font-semibold text-[var(--text)]">Rapor Yüklenemedi</h2>
        <Button onClick={() => fetchReport()} className="rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white font-semibold">Tekrar Dene</Button>
      </div>
    )
  }

  const isSubmitted = report.status === "submitted"

  return (
    <div className="min-h-full p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto text-[var(--text)]">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--line)] pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={() => router.push("/dashboard/personel-denetim")}
              className="h-8 w-8 text-[var(--text-muted)] hover:text-[var(--text)] rounded-full"
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight flex items-center gap-2 text-[var(--text)]">
              <ClipboardCheck className="h-5 w-5 text-[var(--brand)]" />
              Gün Sonu Raporu
            </h1>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${ isSubmitted ? "bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]" : "bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-line)]" }`}>
              <span className={`h-1.5 w-1.5 rounded-full ${isSubmitted ? "bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white" : "bg-amber-400"}`} />
              {isSubmitted ? "Gönderildi" : "Taslak"}
            </span>
          </div>
          <p className="text-xs text-[var(--text-muted)] font-medium pl-10 font-mono">
            {todayStr}
          </p>
        </div>

        <div className="flex items-center gap-2 pl-10 md:pl-0">
          {!isSubmitted && (
            <Button
              variant="outline"
              onClick={() => fetchReport(true)}
              disabled={regenerating || submitting}
              className="gap-2 border-[var(--line)] bg-[var(--muted-bg)] hover:bg-[var(--muted-bg)] text-[var(--text-2)] rounded-full text-xs h-9"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${regenerating ? "animate-spin" : ""}`} />
              Yeniden Derle
            </Button>
          )}
          
          <Button
            onClick={handleSubmit}
            disabled={submitting || isSubmitted}
            className="gap-2 bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white hover:from-[var(--brand-hover)] hover:to-[var(--brand)] font-semibold rounded-full text-xs h-9 shadow-sm disabled:opacity-50"
          >
            {isSubmitted ? (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Yönetime İletildi
              </>
            ) : (
              <>
                <Send className="h-4 w-4" />
                {submitting ? "Gönderiliyor..." : "Onayla ve Gönder"}
              </>
            )}
          </Button>
        </div>
      </div>

      {isSubmitted && (
        <Card className="bg-[var(--brand-soft)] border border-[var(--brand-line)] rounded-[20px]">
          <CardContent className="p-4 flex items-center gap-3">
            <CheckCircle2 className="h-5 w-5 text-[var(--brand)] shrink-0" />
            <div className="text-xs text-[var(--brand)]">
              <span className="font-semibold text-[var(--brand)]">Harika iş!</span> Bugünün raporu kaydedildi ve ilgili yöneticilere bildirim gönderildi. Raporunuz artık salt okunur moddadır.
              {report.submittedAt && (
                <span className="block text-[11px] text-[var(--text-muted)] mt-1 font-mono">
                  Gönderilme saati: {new Date(report.submittedAt).toLocaleTimeString("tr-TR")}
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Columns: Auto generated items */}
        <div className="lg:col-span-2 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--text)]">Bugün Yapılan İşler (Otomatik)</h2>
            <span className="text-xs text-[var(--text-muted)]">ERP sistemindeki hareketlerinizden derlenmiştir.</span>
          </div>

          {report.autoContent.length === 0 ? (
            <Card className="bg-white/80 backdrop-blur-xl border border-[var(--line)] rounded-[20px]">
              <CardContent className="py-8 text-center text-[var(--text-muted)] text-xs">
                Bugün için herhangi bir otomatik aktivite bulunamadı. Lütfen sağ taraftaki ERP dışı notlar alanını kullanın veya yeniden derlemeyi deneyin.
              </CardContent>
            </Card>
          ) : (
            report.autoContent.map((branch, bIdx) => (
              <Card key={bIdx} className="overflow-hidden border border-[var(--line)] bg-white/80 backdrop-blur-xl rounded-[20px] shadow-xl">
                <CardHeader className="bg-[var(--bg)] py-3 px-4 flex flex-row items-center justify-between border-b border-[var(--line)]">
                  <div className="flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] text-white" />
                    <CardTitle className="text-sm font-semibold text-[var(--text)]">
                      {branch.branchName}
                    </CardTitle>
                  </div>
                  <span className="text-[10px] bg-[var(--muted-bg)] text-[var(--text-muted)] border border-[var(--line)] py-0.5 px-2.5 rounded-full font-mono font-medium">
                    {branch.items.length} Madde
                  </span>
                </CardHeader>
                <CardContent className="p-4 space-y-3">
                  <ul className="space-y-2">
                    {branch.items.map((item, iIdx) => {
                      const isEditing = editingIndex?.branchIdx === bIdx && editingIndex?.itemIdx === iIdx
                      
                      return (
                        <li 
                          key={iIdx} 
                          className={`group flex items-start gap-3 p-2.5 rounded-xl transition-all ${ isEditing ? "bg-[var(--muted-bg)] border border-[var(--brand-line)]" : "hover:bg-[var(--muted-bg)]" }`}
                        >
                          <span className="text-[var(--brand)] font-bold text-xs mt-0.5 shrink-0">•</span>
                          
                          {isEditing ? (
                            <div className="flex-1 flex gap-2">
                              <Input 
                                value={editingText} 
                                onChange={(e) => setEditingText(e.target.value)}
                                className="h-8 py-1 text-xs bg-[var(--muted-bg)] border-[var(--line)] text-[var(--text)] rounded-lg"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") saveEditing(bIdx, iIdx)
                                  if (e.key === "Escape") cancelEditing()
                                }}
                              />
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-8 w-8 text-[var(--brand)] hover:bg-[var(--brand-soft)] shrink-0 rounded-lg"
                                onClick={() => saveEditing(bIdx, iIdx)}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button 
                                size="icon" 
                                variant="ghost" 
                                className="h-8 w-8 text-[var(--bad)] hover:bg-[var(--bad-soft)] shrink-0 rounded-lg"
                                onClick={cancelEditing}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            <>
                              <span className="flex-1 text-xs text-[var(--text-2)] leading-relaxed">
                                {item}
                              </span>
                              {!isSubmitted && (
                                <div className="opacity-0 group-hover:opacity-100 max-lg:opacity-100 flex items-center gap-1 shrink-0 transition-opacity">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-[var(--text-muted)] hover:text-[var(--text)] rounded-lg"
                                    onClick={() => startEditing(bIdx, iIdx, item)}
                                  >
                                    <Edit className="h-3.5 w-3.5" />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    className="h-7 w-7 text-[var(--text-muted)] hover:text-[var(--bad)] rounded-lg"
                                    onClick={() => handleDeleteBullet(bIdx, iIdx)}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              )}
                            </>
                          )}
                        </li>
                      )
                    })}
                  </ul>

                  {/* Add manual achievement bullet inside this branch card */}
                  {!isSubmitted && (
                    <div className="pt-3 border-t border-[var(--line)] flex gap-2">
                      <Input
                        placeholder={`${branch.branchName} için ek madde ekleyin...`}
                        value={newItemTexts[bIdx] || ""}
                        onChange={(e) => setNewItemTexts(prev => ({ ...prev, [bIdx]: e.target.value }))}
                        className="h-8 text-xs bg-[var(--muted-bg)] border-[var(--line)] rounded-xl text-[var(--text)] placeholder-zinc-500"
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleAddBullet(bIdx)
                        }}
                      />
                      <Button
                        size="sm"
                        onClick={() => handleAddBullet(bIdx)}
                        className="h-8 gap-1.5 px-3 shrink-0 rounded-full bg-[var(--muted-bg)] hover:bg-[var(--muted-bg)] border border-[var(--line)] text-xs text-[var(--text-2)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Ekle
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>

        {/* Right 1 Column: Manual Non-ERP notes */}
        <div className="space-y-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[var(--text)]">ERP Dışı Gelişmeler</h2>
            <p className="text-xs text-[var(--text-muted)]">Sistem dışı bağımlılıkları ve IT taleplerini kaydedin.</p>
          </div>

          <Card className="border border-[var(--line)] bg-white/80 backdrop-blur-xl rounded-[20px] shadow-xl">
            <CardHeader className="bg-[var(--bg)] border-b border-[var(--line)] py-3 px-4">
              <CardTitle className="text-xs font-semibold flex items-center gap-1.5 text-[var(--warn)]">
                <AlertTriangle className="h-4 w-4" />
                Dış Bağımlılık & Özel Notlar
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-4">
              <p className="text-xs text-[var(--text-muted)] leading-relaxed bg-[var(--muted-bg)] p-3 rounded-xl border border-[var(--line)]">
                <strong className="text-[var(--text)]">Dikkat:</strong> Buraya sadece ERP sisteminde karşılığı olmayan (VPS sunucu sorunları, WhatsApp müşteri onay beklemeleri, IT ekibinden beklenen yetkiler gibi) konuları not edin.
              </p>
              
              <Textarea
                placeholder="Örn: IT ekibinden VPS sunucusu için SSH anahtar erişimi bekleniyor. Tasarım için müşteriden görsel onayı bekleniyor."
                value={report.manualContent}
                onChange={(e) => {
                  if (report) {
                    setReport({ ...report, manualContent: e.target.value })
                  }
                }}
                disabled={isSubmitted}
                className="min-h-[220px] text-xs leading-relaxed bg-[var(--muted-bg)] border-[var(--line)] rounded-xl text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              />
            </CardContent>
          </Card>

          {/* Audit History / logs */}
          {report.auditLogs && report.auditLogs.length > 0 && (
            <Card className="border border-[var(--line)] bg-white/80 backdrop-blur-xl rounded-[20px] shadow-xl">
              <CardHeader className="py-3 px-4 border-b border-[var(--line)] flex flex-row items-center gap-2">
                <History className="h-4 w-4 text-[var(--text-muted)]" />
                <CardTitle className="text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Değişiklik Geçmişi
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4">
                <div className="space-y-3">
                  {report.auditLogs.map((log) => (
                    <div key={log.id} className="flex gap-2 text-xs">
                      <Clock className="h-3.5 w-3.5 text-[var(--text-muted)] shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <span className="font-medium text-[var(--text-2)]">
                          {log.action === "create_draft" ? "Taslak Oluşturuldu" : 
                           log.action === "update_draft" ? "Taslak Güncellendi" : 
                           log.action === "submit" ? "Rapor Gönderildi" : log.action}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] font-mono">
                          {new Date(log.createdAt).toLocaleString("tr-TR")}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
