"use client"

import { useRouter } from "next/navigation"
import { useLanguage } from "@/lib/context/LanguageContext"
import { useState, useEffect } from "react"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import { FilePicker } from "@/components/shared/file-picker"
import { AnimatedNumber } from "@/components/ui/motion-primitives"
import { 
  FileText, Send, Inbox, Clock, CheckCircle2, Search, Plus, 
  Trash, ArrowRight, User, Building, Paperclip, X, RefreshCw 
} from "lucide-react"

interface Branch {
  id: string
  name: string
}

interface FileDelivery {
  id: string
  fromBranchId?: string
  fromBranchName?: string
  fromUserId?: string
  fromUserName?: string
  toBranchId?: string
  toBranchName?: string
  toUserId?: string
  toUserName?: string
  trackingNumber: string
  title: string
  description?: string
  fileUrls: string[]
  status: "sent" | "received" | "acknowledged" | "completed"
  priority: "low" | "normal" | "high" | "urgent"
  sentAt: string
  receivedAt?: string
  completedAt?: string
}

interface User {
  id: string
  name: string
}

interface CreateDeliveryInput {
  fromBranchId?: string
  fromUserId?: string
  toBranchId?: string
  toUserId?: string
  title: string
  description: string
  fileUrls: string[]
  priority: string
}

export default function FilesPage() {
  const { t, tText } = useLanguage()
  const { hasPermission, isSuperAdmin, loading: authLoading, currentBranch, userBranches } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!authLoading && !hasPermission("dosyalar", "read") && !isSuperAdmin) {
      router.replace("/dashboard")
    }
  }, [authLoading, hasPermission, isSuperAdmin, router])
  
  const [deliveries, setDeliveries] = useState<FileDelivery[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [activeTab, setActiveTab] = useState("all")
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false)
  const [isStatusDialogOpen, setIsStatusDialogOpen] = useState(false)
  const [selectedDelivery, setSelectedDelivery] = useState<FileDelivery | null>(null)
  const [loading, setLoading] = useState(false)
  const [targetType, setTargetType] = useState<"branch" | "user">("branch")

  const [formData, setFormData] = useState<CreateDeliveryInput>({
    fromBranchId: "",
    toBranchId: "",
    toUserId: "",
    title: "",
    description: "",
    fileUrls: [],
    priority: "normal",
  })

  const [statusUpdate, setStatusUpdate] = useState({
    status: "" as FileDelivery["status"],
    notes: "",
  })

  useEffect(() => {
    if (currentBranch) {
      loadData()
      loadBranches()
      loadUsers()
    }
  }, [currentBranch])

  const loadBranches = async () => {
    try {
      const res = await fetch("/api/branches")
      if (res.ok) {
        const data = await res.json()
        setBranches(Array.isArray(data) ? data : [])
      }
    } catch (error) {
      console.error("Error loading branches:", error)
    }
  }

  const loadUsers = async () => {
    try {
      const res = await fetch("/api/users")
      if (res.ok) {
        const data = await res.json()
        setUsers(Array.isArray(data) ? data : [])
      }
    } catch (error) {
      console.error("Error loading users:", error)
    }
  }

  const loadData = async () => {
    if (!currentBranch) return
    setLoading(true)
    try {
      const res = await fetch(`/api/files?branchId=${currentBranch.id}`)
      if (res.ok) {
        const data = await res.json()
        setDeliveries(Array.isArray(data) ? data : [])
      }
    } catch (error) {
      console.error("Error loading deliveries:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleCreate = async () => {
    if (!formData.title || (!formData.toBranchId && !formData.toUserId) || formData.fileUrls.length === 0) {
      toast.error("Lütfen gerekli alanları doldurun")
      return
    }

    setLoading(true)
    try {
      const payload = {
        ...formData,
        fromBranchId: currentBranch?.id,
        toBranchId: targetType === "branch" ? formData.toBranchId : undefined,
        toUserId: targetType === "user" ? formData.toUserId : undefined,
      }

      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      if (res.ok) {
        await loadData()
        setIsCreateDialogOpen(false)
        resetForm()
        toast.success("Dosya gönderimi başarıyla başlatıldı")
      }
    } catch (error) {
      console.error("Error creating delivery:", error)
      toast.error("Dosya gönderilemedi")
    } finally {
      setLoading(false)
    }
  }

  const handleStatusUpdate = async () => {
    if (!selectedDelivery || !statusUpdate.status) return

    setLoading(true)
    try {
      const res = await fetch("/api/files", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedDelivery.id,
          status: statusUpdate.status,
        }),
      })

      if (res.ok) {
        await loadData()
        setIsStatusDialogOpen(false)
        setSelectedDelivery(null)
        setStatusUpdate({ status: "" as FileDelivery["status"], notes: "" })
        toast.success("Teslimat durumu güncellendi")
      }
    } catch (error) {
      console.error("Error updating delivery:", error)
      toast.error("Durum güncellenemedi")
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      fromBranchId: currentBranch?.id || "",
      toBranchId: "",
      toUserId: "",
      title: "",
      description: "",
      fileUrls: [],
      priority: "normal",
    })
    setTargetType("branch")
  }

  const filteredDeliveries = deliveries.filter((delivery) => {
    const matchesSearch =
      delivery.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      delivery.trackingNumber.toLowerCase().includes(searchQuery.toLowerCase())

    if (activeTab === "sent") {
      return matchesSearch && delivery.fromBranchId === currentBranch?.id
    } else if (activeTab === "received") {
      return matchesSearch && (delivery.toBranchId === currentBranch?.id || delivery.toUserId)
    }

    return matchesSearch
  })

  const stats = {
    sent: deliveries.filter((d) => d.fromBranchId === currentBranch?.id).length,
    received: deliveries.filter((d) => d.toBranchId === currentBranch?.id || d.toUserId).length,
    pending: deliveries.filter((d) => d.status === "sent" && (d.toBranchId === currentBranch?.id || d.toUserId)).length,
  }

  const getStatusBadge = (status: FileDelivery["status"]) => {
    switch (status) {
      case "sent":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--muted-bg)] text-[var(--text-2)] border border-[var(--line)]">
            <Send className="w-3 h-3 text-[var(--text-muted)]" /> Gönderildi
          </span>
        )
      case "received":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--warn-soft)] text-[var(--warn)] border border-[var(--warn-line)]">
            <Inbox className="w-3 h-3 text-[var(--warn)]" /> Alındı
          </span>
        )
      case "acknowledged":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
            <Clock className="w-3 h-3 text-[var(--brand)]" /> Onaylandı
          </span>
        )
      case "completed":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[var(--brand-soft)] text-[var(--brand)] border border-[var(--brand-line)]">
            <CheckCircle2 className="w-3 h-3 text-[var(--brand)]" /> Tamamlandı
          </span>
        )
    }
  }

  const getPriorityBadge = (priority: FileDelivery["priority"]) => {
    switch (priority) {
      case "urgent":
        return <span className="text-[10px] font-medium text-[var(--bad)] bg-[var(--bad-soft)] border border-[var(--bad-line)] px-2 py-0.5 rounded-full uppercase">Acil</span>
      case "high":
        return <span className="text-[10px] font-medium text-[var(--warn)] bg-[var(--warn-soft)] border border-[var(--warn-line)] px-2 py-0.5 rounded-full uppercase">Yüksek</span>
      case "normal":
        return <span className="text-[10px] font-medium text-[var(--brand)] bg-[var(--brand-soft)] border border-[var(--brand-line)] px-2 py-0.5 rounded-full uppercase">Normal</span>
      default:
        return <span className="text-[10px] font-medium text-[var(--text-muted)] bg-[var(--muted-bg)] border border-[var(--line)] px-2 py-0.5 rounded-full uppercase">Düşük</span>
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 max-w-[1600px] mx-auto text-[var(--text)]">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text)] flex items-center gap-2.5">
            <FileText className="w-7 h-7 text-[var(--brand)]" />
            Dosya Teslimatı
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">Şubeler ve personeller arası güvenli dosya transferi ve takip sistemi</p>
        </div>
      </div>

      {/* Kutusuz (Borderless) Üst KPI Şeridi */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 py-4 border-b border-[var(--line)]">
        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-xs font-medium uppercase tracking-wider">
            <Send className="w-3.5 h-3.5 text-[var(--brand)]" />
            Gönderilen Dosyalar
          </div>
          <div className="text-4xl font-light text-[var(--text)] tracking-tight mt-1">
            <AnimatedNumber value={stats.sent} />
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-xs font-medium uppercase tracking-wider">
            <Inbox className="w-3.5 h-3.5 text-[var(--brand)]" />
            Alınan Dosyalar
          </div>
          <div className="text-4xl font-light text-[var(--text)] tracking-tight mt-1">
            <AnimatedNumber value={stats.received} />
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-[var(--text-muted)] text-xs font-medium uppercase tracking-wider">
            <Clock className="w-3.5 h-3.5 text-[var(--warn)]" />
            Bekleyen Teslimatlar
          </div>
          <div className="text-4xl font-light text-[var(--warn)] tracking-tight mt-1">
            <AnimatedNumber value={stats.pending} />
          </div>
        </div>
      </div>

      {/* Tablo Konteyneri */}
      <div className="bg-white/80 backdrop-blur-xl rounded-[20px] border border-[var(--line)] shadow-xl flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--line)] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex gap-1 p-1 bg-[var(--muted-bg)] border border-[var(--line)] rounded-full">
              <button
                onClick={() => setActiveTab("all")}
                className={`px-4 py-1.5 text-xs font-medium rounded-full transition-all ${activeTab === 'all' ? 'bg-[var(--muted-bg)] text-[var(--text)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'}`}
              >
                Tümü
              </button>
              <button
                onClick={() => setActiveTab("sent")}
                className={`px-4 py-1.5 text-xs font-medium rounded-full transition-all ${activeTab === 'sent' ? 'bg-[var(--muted-bg)] text-[var(--text)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'}`}
              >
                Gönderilen
              </button>
              <button
                onClick={() => setActiveTab("received")}
                className={`px-4 py-1.5 text-xs font-medium rounded-full transition-all ${activeTab === 'received' ? 'bg-[var(--muted-bg)] text-[var(--text)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text)]'}`}
              >
                Alınan
              </button>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] w-4 h-4" />
              <input
                type="text"
                placeholder="Dosya veya takip no ara..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full sm:w-64 pl-9 pr-4 py-2 bg-white border border-[var(--line)] rounded-full text-xs text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] transition-all"
              />
            </div>
            <button
              onClick={() => setIsCreateDialogOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] text-white font-semibold px-5 py-2 rounded-full text-xs transition shadow-sm active:scale-95"
            >
              <Plus className="w-4 h-4" />
              Yeni Gönderim
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[var(--page)] border-b border-[var(--line)] text-[var(--text-muted)] uppercase text-[11px] tracking-wider">
                <th className="px-6 py-4 font-medium">Takip No</th>
                <th className="px-6 py-4 font-medium">Başlık</th>
                <th className="px-6 py-4 font-medium">Gönderen → Alan</th>
                <th className="px-6 py-4 font-medium">Dosyalar</th>
                <th className="px-6 py-4 font-medium">Öncelik</th>
                <th className="px-6 py-4 font-medium">Durum</th>
                <th className="px-6 py-4 text-right font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeliveries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-[var(--text-muted)]">
                    <FileText className="w-8 h-8 mx-auto mb-2 text-zinc-600" />
                    Kayıtlı dosya transferi bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredDeliveries.map((delivery) => (
                  <tr key={delivery.id} className="border-b border-[var(--line-soft)] border-l-2 border-l-transparent hover:border-l-[var(--brand)] hover:bg-[var(--page)] transition-colors group">
                    <td className="px-6 py-4">
                      <div className="font-mono text-xs text-[var(--text-muted)] bg-[var(--muted-bg)] py-1 px-2.5 rounded-lg border border-[var(--line)] inline-block">{delivery.trackingNumber}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-[var(--text)]">{delivery.title}</div>
                      {delivery.description && (
                        <div className="text-[11px] text-[var(--text-muted)] line-clamp-1 mt-0.5 italic">{delivery.description}</div>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-2)]">
                        <span>{delivery.fromUserName || delivery.fromBranchName}</span>
                        <ArrowRight className="w-3 h-3 text-zinc-600" />
                        <span className="text-[var(--brand)] font-medium">{delivery.toUserName || delivery.toBranchName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                        <Paperclip className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        {delivery.fileUrls.length} Dosya
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      {getPriorityBadge(delivery.priority)}
                    </td>
                    <td className="px-6 py-4">
                      {getStatusBadge(delivery.status)}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 max-lg:opacity-100 transition-opacity">
                        <button
                          onClick={() => {
                            setSelectedDelivery(delivery)
                            setStatusUpdate({ status: delivery.status, notes: "" })
                            setIsStatusDialogOpen(true)
                          }}
                          className="px-3 py-1 bg-[var(--muted-bg)] hover:bg-[var(--muted-bg)] text-[var(--text-2)] border border-[var(--line)] rounded-full text-xs font-medium transition"
                        >
                          Durum
                        </button>
                        <button
                          onClick={async () => {
                            if (confirm("Bu teslimatı silmek istediğinize emin misiniz?")) {
                              try {
                                const res = await fetch(`/api/files?id=${delivery.id}`, { method: "DELETE" })
                                if (res.ok) {
                                  loadData()
                                  toast.success("Teslimat silindi")
                                }
                              } catch (error) {
                                console.error("Error deleting delivery:", error)
                                toast.error("Silinemedi")
                              }
                            }
                          }}
                          className="p-1.5 text-[var(--text-muted)] hover:text-[var(--bad)] rounded-full transition"
                        >
                          <Trash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Delivery Modal */}
      {isCreateDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-white border border-[var(--line)] rounded-[20px] w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[90vh] text-[var(--text)]">
            <div className="px-6 py-4 border-b border-[var(--line)] flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--text)]">Yeni Dosya Gönderimi</h3>
                <p className="text-xs text-[var(--text-muted)]">Şubeye veya personele güvenli dosya paylaşımı başlatın</p>
              </div>
              <button onClick={() => setIsCreateDialogOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text)] p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="space-y-2">
                <label className="text-xs font-medium text-[var(--text-muted)]">Alıcı Türü</label>
                <div className="flex gap-2">
                  <button
                    onClick={() => setTargetType("branch")}
                    className={`flex-1 py-2 px-4 rounded-xl text-xs font-medium transition-all border ${targetType === 'branch' ? 'bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)]' : 'bg-[var(--page)] border-[var(--line)] text-[var(--text-muted)]'}`}
                  >
                    <Building className="w-3.5 h-3.5 inline mr-1.5" />
                    Şube
                  </button>
                  <button
                    onClick={() => setTargetType("user")}
                    className={`flex-1 py-2 px-4 rounded-xl text-xs font-medium transition-all border ${targetType === 'user' ? 'bg-[var(--brand-soft)] border-[var(--brand-line)] text-[var(--brand)]' : 'bg-[var(--page)] border-[var(--line)] text-[var(--text-muted)]'}`}
                  >
                    <User className="w-3.5 h-3.5 inline mr-1.5" />
                    Personel
                  </button>
                </div>
              </div>

              {targetType === "branch" ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-muted)]">Hedef Şube *</label>
                  <select
                    value={formData.toBranchId}
                    onChange={(e) => setFormData({ ...formData, toBranchId: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
                  >
                    <option value="">Şube seçin</option>
                    {branches
                      .filter((b) => b.id !== currentBranch?.id)
                      .map((branch) => (
                        <option key={branch.id} value={branch.id}>
                          {branch.name}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-muted)]">Hedef Personel *</label>
                  <select
                    value={formData.toUserId}
                    onChange={(e) => setFormData({ ...formData, toUserId: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
                  >
                    <option value="">Personel seçin</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-muted)]">Başlık *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Gönderim konusu..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-muted)]">Açıklama</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Ek detaylar ve talimatlar..."
                  rows={2}
                  className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <FilePicker
                  label="Dosyalar *"
                  maxFiles={5}
                  onFilesSelected={(urls) => setFormData(prev => ({ ...prev, fileUrls: urls }))}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-muted)]">Öncelik</label>
                <select
                  value={formData.priority}
                  onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                  className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
                >
                  <option value="low">Düşük</option>
                  <option value="normal">Normal</option>
                  <option value="high">Yüksek</option>
                  <option value="urgent">Acil</option>
                </select>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[var(--line)] bg-[var(--bg)] flex justify-end gap-3 mt-auto">
              <button
                onClick={() => setIsCreateDialogOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line)] bg-[var(--muted-bg)] rounded-full transition-colors"
              >
                Vazgeç
              </button>
              <button
                onClick={handleCreate}
                disabled={loading || !formData.title || (!formData.toBranchId && !formData.toUserId) || formData.fileUrls.length === 0}
                className="px-5 py-2 text-xs font-medium text-white bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] rounded-full transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? "Hazırlanıyor..." : "Gönderimi Başlat"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status Update Modal */}
      {isStatusDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in">
          <div className="bg-white border border-[var(--line)] rounded-[20px] w-full max-w-md overflow-hidden shadow-2xl text-[var(--text)]">
            <div className="px-6 py-4 border-b border-[var(--line)] flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-[var(--text)]">Durum Güncelle</h3>
                <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">
                  {selectedDelivery?.trackingNumber}
                </p>
              </div>
              <button onClick={() => setIsStatusDialogOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text)] p-1">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-muted)]">Yeni Durum</label>
                <select
                  value={statusUpdate.status}
                  onChange={(e) => setStatusUpdate({ ...statusUpdate, status: e.target.value as FileDelivery["status"] })}
                  className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
                >
                  <option value="sent">Gönderildi</option>
                  <option value="received">Alındı</option>
                  <option value="acknowledged">Onaylandı</option>
                  <option value="completed">Tamamlandı</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--text-muted)]">İşlem Notu</label>
                <textarea
                  value={statusUpdate.notes}
                  onChange={(e) => setStatusUpdate({ ...statusUpdate, notes: e.target.value })}
                  placeholder="Değişiklik sebebi veya transfer notu..."
                  rows={3}
                  className="w-full px-3.5 py-2.5 bg-white border border-[var(--line)] rounded-xl text-xs text-[var(--text)] placeholder-zinc-500 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] resize-none"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[var(--line)] bg-[var(--bg)] flex justify-end gap-3">
              <button
                onClick={() => setIsStatusDialogOpen(false)}
                className="px-4 py-2 text-xs font-medium text-[var(--text-2)] hover:text-[var(--text)] border border-[var(--line)] bg-[var(--muted-bg)] rounded-full transition-colors"
              >
                Vazgeç
              </button>
              <button
                onClick={handleStatusUpdate}
                disabled={loading || !statusUpdate.status}
                className="px-5 py-2 text-xs font-medium text-white bg-gradient-to-r from-[var(--brand)] to-[var(--blue)] hover:from-[var(--brand-hover)] hover:to-[var(--brand)] rounded-full transition shadow-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loading ? "Kaydediliyor..." : "Durumu Kaydet"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
