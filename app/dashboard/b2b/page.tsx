"use client"

import { useRouter } from "next/navigation"
import { useLanguage } from "@/lib/context/LanguageContext"


import { useState, useEffect } from "react"
import { motion } from "framer-motion"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth/context"
import { mockDatabase } from "@/lib/data/mockDatabase"
import { AnimatedNumber, StaggerContainer, StaggerItem } from "@/components/ui/motion-primitives"

const reqStatusConfig = {
    pending: { label: "Bekliyor", bg: "bg-[var(--warn-soft)] border border-[var(--warn)]/30", text: "text-[var(--warn)]", icon: "schedule" },
    approved: { label: "Onaylandı", bg: "bg-[var(--brand-soft)] border border-[var(--brand-line)]", text: "text-[var(--brand)]", icon: "check_circle" },
    rejected: { label: "Reddedildi", bg: "bg-[var(--bad-soft)] border border-[var(--bad)]/30", text: "text-[var(--bad)]", icon: "cancel" },
    delivered: { label: "Teslim Edildi", bg: "bg-[var(--ok-soft)] border border-[var(--ok)]/30", text: "text-[var(--ok)]", icon: "inventory_2" },
}

export default function B2BPage() {
  const { t, tText } = useLanguage()
    const { hasPermission, currentBranch, isSuperAdmin, loading: authLoading } = useAuth()
    const router = useRouter()

    const [products, setProducts] = useState<any[]>(() => mockDatabase.getProducts())
    const [requests, setRequests] = useState<any[]>(() => mockDatabase.getStockRequests())
    const [isProductOpen, setIsProductOpen] = useState(false)
    const [isRequestOpen, setIsRequestOpen] = useState(false)
    const [editProduct, setEditProduct] = useState<any | null>(null)
    const [loading, setLoading] = useState(false)
    const [productForm, setProductForm] = useState({ name: "", description: "", unit: "Adet" })
    const [requestForm, setRequestForm] = useState({ productId: "", customProduct: "", quantity: 1, notes: "" })

    const [activeTab, setActiveTab] = useState("requests")

    useEffect(() => {
        const handleDbChange = () => {
            setProducts(mockDatabase.getProducts())
            setRequests(mockDatabase.getStockRequests())
        }
        window.addEventListener("sunum-mockdb-change", handleDbChange)
        return () => window.removeEventListener("sunum-mockdb-change", handleDbChange)
    }, [])

    useEffect(() => {
        if (!authLoading && !hasPermission("magaza", "read") && !isSuperAdmin) {
            router.replace("/dashboard")
        }
    }, [authLoading, hasPermission, isSuperAdmin, router])

    useEffect(() => {
        if (isSuperAdmin !== undefined) {
            setActiveTab(isSuperAdmin ? "products" : "requests")
        }
    }, [isSuperAdmin])

    useEffect(() => { loadProducts(); loadRequests() }, [currentBranch])

    const loadProducts = async () => {
        try {
            const res = await fetch("/api/b2b/products?includeInactive=true")
            if (res.ok) {
                const data = await res.json()
                setProducts(Array.isArray(data) && data.length > 0 ? data : mockDatabase.getProducts())
            } else {
                setProducts(mockDatabase.getProducts())
            }
        } catch {
            setProducts(mockDatabase.getProducts())
        }
    }

    const loadRequests = async () => {
        try {
            const branchParam = currentBranch?.id ? `?branchId=${currentBranch.id}` : ""
            const url = isSuperAdmin ? "/api/b2b/requests" : `/api/b2b/requests${branchParam}`
            const res = await fetch(url)
            if (res.ok) {
                const data = await res.json()
                setRequests(Array.isArray(data) && data.length > 0 ? data : mockDatabase.getStockRequests())
            } else {
                setRequests(mockDatabase.getStockRequests())
            }
        } catch {
            setRequests(mockDatabase.getStockRequests())
        }
    }

    const handleSaveProduct = async () => {
        if (!productForm.name) return
        setLoading(true)
        try {
            const method = editProduct ? "PUT" : "POST"
            const body = editProduct ? { ...productForm, id: editProduct.id } : productForm
            const res = await fetch("/api/b2b/products", {
                method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
            })
            if (res.ok) { await loadProducts(); setIsProductOpen(false); setEditProduct(null); setProductForm({ name: "", description: "", unit: "Adet" }) }
        } finally { setLoading(false) }
    }

    const handleCreateRequest = async () => {
        if ((!requestForm.productId && !requestForm.customProduct) || !currentBranch) return
        setLoading(true)
        try {
            const res = await fetch("/api/b2b/requests", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ branchId: currentBranch.id, ...requestForm }),
            })
            if (res.ok) { await loadRequests(); setIsRequestOpen(false); setRequestForm({ productId: "", customProduct: "", quantity: 1, notes: "" }) }
        } finally { setLoading(false) }
    }

    const handleApprove = async (id: string, status: string) => {
        await fetch("/api/b2b/requests", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id, status }),
        })
        loadRequests()
    }

    const openEditProduct = (p: any) => {
        setEditProduct(p)
        setProductForm({ name: p.name, description: p.description || "", unit: p.unit || "Adet" })
        setIsProductOpen(true)
    }

    return (
        <StaggerContainer className="space-y-6">
            <StaggerItem>
                <h1 className="text-2xl lg:text-3xl font-semibold text-[var(--text)] mb-1 tracking-tight">B2B Mağaza</h1>
                <p className="text-sm text-[var(--text-muted)]">Ürün yönetimi, stok talebi ve hizmetler</p>
            </StaggerItem>

            {/* Borderless KPI Strip */}
            <StaggerItem className="grid grid-cols-2 md:grid-cols-4 gap-8 py-4 border-b border-[var(--line)]">
                <div>
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-medium mb-2">
                        <span className="material-symbols-outlined text-[15px] text-[var(--text-muted)]">inventory_2</span>
                        <span>TOPLAM ÜRÜN</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                        <span className="text-4xl font-light text-[var(--text)] tracking-tight">
                            <AnimatedNumber value={products.length} />
                        </span>
                        <span className="bg-[var(--brand)]/10 text-[var(--brand)] text-xs px-2 py-0.5 rounded-full whitespace-nowrap font-medium">
                            Katalog
                        </span>
                    </div>
                </div>

                <div>
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-medium mb-2">
                        <span className="material-symbols-outlined text-[15px] text-[var(--brand)]">check_circle</span>
                        <span>AKTİF ÜRÜN</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                        <span className="text-4xl font-light text-[var(--text)] tracking-tight">
                            <AnimatedNumber value={products.filter(p => p.isActive).length} />
                        </span>
                        <span className="bg-[var(--brand)]/10 text-[var(--brand)] text-xs px-2 py-0.5 rounded-full whitespace-nowrap font-medium">
                            Siparişe Açık
                        </span>
                    </div>
                </div>

                <div>
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-medium mb-2">
                        <span className="material-symbols-outlined text-[15px] text-[var(--text-muted)]">schedule</span>
                        <span>BEKLEYEN TALEP</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                        <span className="text-4xl font-light text-[var(--text)] tracking-tight">
                            <AnimatedNumber value={requests.filter(r => r.status === "pending").length} />
                        </span>
                        <span className="bg-[var(--muted-bg)] text-[var(--text-2)] text-xs px-2 py-0.5 rounded-full whitespace-nowrap font-medium">
                            İnceleniyor
                        </span>
                    </div>
                </div>

                <div>
                    <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--text-muted)] font-medium mb-2">
                        <span className="material-symbols-outlined text-[15px] text-[var(--text-muted)]">shopping_bag</span>
                        <span>TOPLAM TALEP</span>
                    </div>
                    <div className="flex items-baseline gap-3">
                        <span className="text-4xl font-light text-[var(--text)] tracking-tight">
                            <AnimatedNumber value={requests.length} />
                        </span>
                        <span className="bg-[var(--brand)]/10 text-[var(--brand)] text-xs px-2 py-0.5 rounded-full whitespace-nowrap font-medium">
                            Kayıtlı
                        </span>
                    </div>
                </div>
            </StaggerItem>

            {/* Animated Tabs */}
            <StaggerItem>
                <div className="inline-flex flex-wrap gap-1 bg-[var(--bg)] shadow-sm p-1 rounded-full border border-[var(--line)]">
                    {isSuperAdmin && (
                        <button
                            onClick={() => setActiveTab("products")}
                            className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors ${activeTab === "products" ? "text-[var(--brand)] font-semibold" : "text-[var(--text-muted)] hover:text-[var(--brand)]"}`}
                        >
                            {activeTab === "products" && (
                                <motion.span
                                    layoutId="activeTab"
                                    className="absolute inset-0 bg-[var(--brand-soft)] rounded-full border border-[var(--brand-line)]"
                                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                />
                            )}
                            <span className="relative z-10">Ürünler</span>
                        </button>
                    )}
                    <button
                        onClick={() => setActiveTab("requests")}
                        className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors ${activeTab === "requests" ? "text-[var(--brand)] font-semibold" : "text-[var(--text-muted)] hover:text-[var(--brand)]"}`}
                    >
                        {activeTab === "requests" && (
                            <motion.span
                                layoutId="activeTab"
                                className="absolute inset-0 bg-[var(--brand-soft)] rounded-full border border-[var(--brand-line)]"
                                transition={{ type: "spring", stiffness: 380, damping: 30 }}
                            />
                        )}
                        <span className="relative z-10">{isSuperAdmin ? "Tüm Talepler" : "Taleplerim"}</span>
                    </button>
                    {!isSuperAdmin && (
                        <button
                            onClick={() => setActiveTab("catalog")}
                            className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors ${activeTab === "catalog" ? "text-[var(--brand)] font-semibold" : "text-[var(--text-muted)] hover:text-[var(--brand)]"}`}
                        >
                            {activeTab === "catalog" && (
                                <motion.span
                                    layoutId="activeTab"
                                    className="absolute inset-0 bg-[var(--brand-soft)] rounded-full border border-[var(--brand-line)]"
                                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                />
                            )}
                            <span className="relative z-10">Ürün Kataloğu</span>
                        </button>
                    )}
                    {!isSuperAdmin && (
                        <button
                            onClick={() => setActiveTab("services")}
                            className={`relative px-4 py-2 text-sm font-medium rounded-full transition-colors ${activeTab === "services" ? "text-[var(--brand)] font-semibold" : "text-[var(--text-muted)] hover:text-[var(--brand)]"}`}
                        >
                            {activeTab === "services" && (
                                <motion.span
                                    layoutId="activeTab"
                                    className="absolute inset-0 bg-[var(--brand-soft)] rounded-full border border-[var(--brand-line)]"
                                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                />
                            )}
                            <span className="relative z-10">Hizmetlerimiz</span>
                        </button>
                    )}
                </div>
            </StaggerItem>

            {/* Products Tab */}
            {isSuperAdmin && activeTab === "products" && (
                <StaggerItem className="space-y-4">
                    <div className="flex justify-end">
                        <button
                            onClick={() => { setEditProduct(null); setProductForm({ name: "", description: "", unit: "Adet" }); setIsProductOpen(true) }}
                            className="bg-[var(--brand)] hover:bg-[var(--brand)] text-white px-5 py-2.5 rounded-full text-sm font-medium flex items-center gap-2 transition-all"
                        >
                            <span className="material-symbols-outlined text-[18px]">add</span>
                            Yeni Ürün
                        </button>
                    </div>
                    <div className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl overflow-hidden flex flex-col">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-[var(--muted-bg)] text-[var(--text-muted)] font-semibold border-b border-[var(--line)] text-[11px]">
                                    <tr>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Ürün Adı</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Açıklama</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Birim</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Durum</th>
                                        <th className="px-6 py-4 font-semibold text-right uppercase tracking-wider">İşlem</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {products.map(p => (
                                        <tr key={p.id} className="border-b border-[var(--line-soft)] border-l-2 border-l-transparent hover:border-l-[var(--brand)] hover:bg-[var(--brand-soft)] transition-all group">
                                            <td className="px-6 py-4 font-medium text-[var(--text)]">{p.name}</td>
                                            <td className="px-6 py-4 text-[var(--text-muted)]">{p.description || "-"}</td>
                                            <td className="px-6 py-4 text-[var(--text-2)]">{p.unit}</td>
                                            <td className="px-6 py-4">
                                                <span className={`inline-flex px-3 py-0.5 rounded-full text-xs font-medium ${p.isActive ? "bg-[var(--brand)]/15 text-[var(--brand)] border border-[var(--brand-line)]" : "bg-[var(--muted-bg)]/15 text-[var(--text-muted)] border border-[var(--line)]"}`}>
                                                    {p.isActive ? "Aktif" : "Pasif"}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-right">
                                                <button
                                                    onClick={() => openEditProduct(p)}
                                                    className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--brand)]/15 transition-colors"
                                                    title="Düzenle"
                                                >
                                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                    {products.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="px-6 py-8 text-center text-[var(--text-muted)]">Henüz ürün eklenmedi</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </StaggerItem>
            )}

            {/* Requests Tab */}
            {activeTab === "requests" && (
                <StaggerItem className="space-y-4">
                    {!isSuperAdmin && (
                        <div className="flex justify-end">
                            <button
                                onClick={() => setIsRequestOpen(true)}
                                className="bg-[var(--brand)] hover:bg-[var(--brand)] text-white px-5 py-2.5 rounded-full text-sm font-medium flex items-center gap-2 transition-all"
                            >
                                <span className="material-symbols-outlined text-[18px]">add</span>
                                Stok Talebi
                            </button>
                        </div>
                    )}
                    <div className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl overflow-hidden flex flex-col">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-[var(--muted-bg)] text-[var(--text-muted)] font-semibold border-b border-[var(--line)] text-[11px]">
                                    <tr>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Ürün</th>
                                        {isSuperAdmin && <th className="px-6 py-4 font-semibold uppercase tracking-wider">Şube</th>}
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Miktar</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Notlar</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Durum</th>
                                        <th className="px-6 py-4 font-semibold uppercase tracking-wider">Tarih</th>
                                        {isSuperAdmin && <th className="px-6 py-4 font-semibold text-right uppercase tracking-wider">İşlem</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {requests.map(r => {
                                        const cfg = reqStatusConfig[r.status as keyof typeof reqStatusConfig]
                                        return (
                                            <tr key={r.id} className="border-b border-[var(--line-soft)] border-l-2 border-l-transparent hover:border-l-[var(--brand)] hover:bg-[var(--brand-soft)] transition-all group">
                                                <td className="px-6 py-4 font-medium text-[var(--text)]">
                                                    {r.product?.name || r.customProduct}
                                                    {!r.product && r.customProduct && <span className="ml-2 text-[10px] bg-[var(--brand)]/15 text-[var(--brand)] border border-[var(--brand-line)] px-2 py-0.5 rounded-full uppercase font-semibold">Özel İletim</span>}
                                                </td>
                                                {isSuperAdmin && <td className="px-6 py-4 text-[var(--text-2)]">{r.branch?.name}</td>}
                                                <td className="px-6 py-4 text-[var(--text-2)]">{r.quantity} {r.product?.unit || "Adet"}</td>
                                                <td className="px-6 py-4 text-[var(--text-muted)]">{r.notes || "-"}</td>
                                                <td className="px-6 py-4">
                                                    <span className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-medium ${cfg.bg} ${cfg.text}`}>
                                                        <span className="material-symbols-outlined text-[14px]">{cfg.icon}</span>
                                                        {cfg.label}
                                                    </span>
                                                </td>
                                                <td className="px-6 py-4 text-[var(--text-muted)]">{new Date(r.createdAt).toLocaleDateString("tr-TR")}</td>
                                                {isSuperAdmin && (
                                                    <td className="px-6 py-4 text-right space-x-2">
                                                        {r.status === "pending" && (
                                                            <>
                                                                <button onClick={() => handleApprove(r.id, "approved")} className="px-3 py-1.5 bg-[var(--brand)]/15 text-[var(--brand)] border border-[var(--brand-line)] hover:bg-[var(--brand)]/25 rounded-full text-xs font-medium transition-colors">Onayla</button>
                                                                <button onClick={() => handleApprove(r.id, "rejected")} className="px-3 py-1.5 bg-[var(--bad-soft)] text-[var(--bad)] border border-[var(--bad-line)] hover:bg-rose-500/25 rounded-full text-xs font-medium transition-colors">Reddet</button>
                                                            </>
                                                        )}
                                                    </td>
                                                )}
                                            </tr>
                                        )
                                    })}
                                    {requests.length === 0 && (
                                        <tr>
                                            <td colSpan={isSuperAdmin ? 7 : 5} className="px-6 py-8 text-center text-[var(--text-muted)]">Henüz talep yok</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </StaggerItem>
            )}

            {/* Catalog Tab */}
            {!isSuperAdmin && activeTab === "catalog" && (
                <StaggerItem className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {products.filter(p => p.isActive).map(p => (
                        <motion.div
                            key={p.id}
                            whileHover={{ y: -4 }}
                            className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl overflow-hidden group flex flex-col"
                        >
                            {/* Top Visual / Icon Header Area with Unit/Price Badge */}
                            <div className="relative h-32 bg-gradient-to-br from-[var(--brand-soft)] via-[var(--page)] to-[var(--brand-soft)] border-b border-[var(--line)] flex items-center justify-center overflow-hidden">
                                <div className="w-14 h-14 rounded-2xl bg-[var(--muted-bg)] backdrop-blur-md border border-[var(--line)] text-[var(--brand)] flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg">
                                    <span className="material-symbols-outlined text-3xl">inventory_2</span>
                                </div>
                                <span className="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-medium bg-[var(--brand)]/15 text-[var(--brand)] border border-[var(--brand-line)] backdrop-blur-md">
                                    {p.price ? `${Number(p.price).toLocaleString("tr-TR")} ₺ / ${p.unit}` : `Birim: ${p.unit}`}
                                </span>
                            </div>

                            <div className="p-5 flex-1 flex flex-col">
                                <h3 className="text-lg font-semibold text-[var(--text)] group-hover:text-[var(--brand)] transition-colors">{p.name}</h3>
                                {p.description && <p className="text-sm text-[var(--text-muted)] mt-1.5 line-clamp-2">{p.description}</p>}
                                <div className="mt-auto pt-4 flex items-center justify-between text-xs text-[var(--text-muted)]">
                                    <span>Stok Birimi</span>
                                    <span className="font-semibold text-[var(--text-2)]">{p.unit}</span>
                                </div>
                            </div>

                            <div className="p-4 border-t border-[var(--line)] bg-[var(--muted-bg)]">
                                <button
                                    onClick={() => { setRequestForm({ ...requestForm, productId: p.id, customProduct: "" }); setIsRequestOpen(true) }}
                                    className="w-full py-2.5 bg-[var(--muted-bg)] border border-[var(--line)] hover:bg-[var(--brand)]/15 hover:border-[var(--brand-line)] hover:text-[var(--brand)] text-[var(--text)] rounded-full text-sm font-medium transition-all flex items-center justify-center gap-2"
                                >
                                    <span className="material-symbols-outlined text-[18px]">shopping_bag</span>
                                    Talep Et
                                </button>
                            </div>
                        </motion.div>
                    ))}
                </StaggerItem>
            )}

            {/* Services Tab */}
            {!isSuperAdmin && activeTab === "services" && (
                <StaggerItem className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Web Design */}
                    <motion.div
                        whileHover={{ y: -4 }}
                        className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl p-6 group"
                    >
                        <div className="w-12 h-12 rounded-2xl bg-[var(--brand)]/10 border border-[var(--brand-line)] text-[var(--brand)] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-[24px]">language</span>
                        </div>
                        <h3 className="text-xl font-semibold text-[var(--text)] mb-2">Web Tasarım & Yazılım</h3>
                        <p className="text-sm text-[var(--text-muted)] mb-4">
                            İşletmenize özel, modern, mobil uyumlu ve SEO dostu web siteleri tasarlıyoruz. E-ticaret, kurumsal siteler ve özel yazılım çözümleri.
                        </p>
                        <ul className="text-sm text-[var(--text-2)] space-y-2 mb-6">
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Kurumsal Web Sitesi</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> E-Ticaret Sistemleri</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Özel Web Uygulamaları</li>
                        </ul>
                    </motion.div>

                    {/* Social Media */}
                    <motion.div
                        whileHover={{ y: -4 }}
                        className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl p-6 group"
                    >
                        <div className="w-12 h-12 rounded-2xl bg-[var(--brand-soft)] border border-[var(--brand-line)] text-[var(--brand)] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-[24px]">campaign</span>
                        </div>
                        <h3 className="text-xl font-semibold text-[var(--text)] mb-2">Sosyal Medya Yönetimi</h3>
                        <p className="text-sm text-[var(--text-muted)] mb-4">
                            Markanızın dijital dünyadaki sesini güçlendiriyoruz. Stratejik içerik planlaması, görsel tasarım ve etkileşim yönetimi.
                        </p>
                        <ul className="text-sm text-[var(--text-2)] space-y-2 mb-6">
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> İçerik Üretimi</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Sayfa Yönetimi</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Reklam Optimizasyonu</li>
                        </ul>
                    </motion.div>

                    {/* Digital Marketing & SEO */}
                    <motion.div
                        whileHover={{ y: -4 }}
                        className="bg-[var(--bg)] shadow-sm/90 backdrop-blur-xl border border-[var(--line)] rounded-[20px] shadow-2xl p-6 group"
                    >
                        <div className="w-12 h-12 rounded-2xl bg-[var(--brand)]/10 border border-[var(--brand-line)] text-[var(--brand)] flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                            <span className="material-symbols-outlined text-[24px]">trending_up</span>
                        </div>
                        <h3 className="text-xl font-semibold text-[var(--text)] mb-2">Dijital Pazarlama & SEO</h3>
                        <p className="text-sm text-[var(--text-muted)] mb-4">
                            Arama motorlarında üst sıralara çıkın. Veriye dayalı Google Ads, Meta Ads ve SEO stratejileri ile satışlarınızı artırın.
                        </p>
                        <ul className="text-sm text-[var(--text-2)] space-y-2 mb-6">
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> SEO Danışmanlığı</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Google / Meta Reklamları</li>
                            <li className="flex items-center gap-2"><span className="material-symbols-outlined text-[16px] text-[var(--brand)]">check</span> Dönüşüm Optimizasyonu</li>
                        </ul>
                    </motion.div>
                </StaggerItem>
            )}

            {/* Product Modal (Admin only) */}
            {isProductOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
                    <div className="backdrop-blur-xl bg-[var(--bg)] shadow-sm border border-[var(--line)] rounded-[20px] w-full max-w-md overflow-hidden shadow-2xl">
                        <div className="px-6 py-4 border-b border-[var(--line)] bg-[var(--page)]/60 flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-[var(--text)]">{editProduct ? "Ürün Düzenle" : "Yeni Ürün"}</h3>
                            <button onClick={() => setIsProductOpen(false)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--brand-soft)] rounded-lg transition-colors">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Ürün Adı *</label>
                                <input type="text" value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} placeholder="Ürün adı" className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Açıklama</label>
                                <textarea value={productForm.description} onChange={e => setProductForm({ ...productForm, description: e.target.value })} rows={3} placeholder="Ürün açıklaması..." className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all resize-none" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Birim</label>
                                <select value={productForm.unit} onChange={e => setProductForm({ ...productForm, unit: e.target.value })} className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all">
                                    <option value="Adet" className="bg-[var(--bg)] text-[var(--text)]">Adet</option>
                                    <option value="Kg" className="bg-[var(--bg)] text-[var(--text)]">Kg</option>
                                    <option value="Litre" className="bg-[var(--bg)] text-[var(--text)]">Litre</option>
                                    <option value="Kutu" className="bg-[var(--bg)] text-[var(--text)]">Kutu</option>
                                    <option value="Paket" className="bg-[var(--bg)] text-[var(--text)]">Paket</option>
                                </select>
                            </div>
                        </div>
                        <div className="px-6 py-4 border-t border-[var(--line)] bg-[var(--muted-bg)] flex justify-end gap-3">
                            <button onClick={() => setIsProductOpen(false)} className="px-4 py-2 text-sm font-medium text-[var(--text-2)] bg-[var(--muted-bg)] border border-[var(--line)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] rounded-full transition-colors">{tText("common.cancel", "İptal")}</button>
                            <button onClick={handleSaveProduct} disabled={loading || !productForm.name} className="px-5 py-2 text-sm font-medium text-white bg-[var(--brand)] hover:bg-[var(--brand-hover)] rounded-full transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                                {loading ? "Kaydediliyor..." : "Kaydet"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Request Modal (Branch users) */}
            {isRequestOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md">
                    <div className="backdrop-blur-xl bg-[var(--bg)] shadow-sm border border-[var(--line)] rounded-[20px] w-full max-w-md overflow-hidden shadow-2xl">
                        <div className="px-6 py-4 border-b border-[var(--line)] bg-[var(--page)]/60 flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-semibold text-[var(--text)]">Stok / Hizmet Talebi Oluştur</h3>
                                <p className="text-sm text-[var(--text-muted)]">Talep etmek istediğiniz ürün veya hizmeti seçin</p>
                            </div>
                            <button onClick={() => setIsRequestOpen(false)} className="p-1.5 text-[var(--text-muted)] hover:text-[var(--brand)] hover:bg-[var(--brand-soft)] rounded-lg transition-colors">
                                <span className="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Ürün / Hizmet *</label>
                                <select 
                                    value={requestForm.productId === "" && requestForm.customProduct ? "custom" : requestForm.productId} 
                                    onChange={e => {
                                        if (e.target.value === "custom") {
                                            setRequestForm({ ...requestForm, productId: "", customProduct: "" })
                                        } else {
                                            setRequestForm({ ...requestForm, productId: e.target.value, customProduct: "" })
                                        }
                                    }} 
                                    className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all">
                                    <option value="" className="bg-[var(--bg)] text-[var(--text)]">Seçiniz</option>
                                    <option value="custom" className="bg-[var(--bg)] text-[var(--text)]">Diğer (Serbest Metin)</option>
                                    {products.filter(p => p.isActive).map(p => <option key={p.id} value={p.id} className="bg-[var(--bg)] text-[var(--text)]">{p.name}</option>)}
                                </select>
                            </div>
                            {requestForm.productId === "" && (requestForm.customProduct !== undefined) && (
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-[var(--text-2)]">Özel Ürün/Hizmet Adı *</label>
                                    <input 
                                        type="text" 
                                        value={requestForm.customProduct} 
                                        onChange={e => setRequestForm({ ...requestForm, customProduct: e.target.value })} 
                                        placeholder="Örn: Google Reklam Danışmanlığı" 
                                        className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all" 
                                    />
                                </div>
                            )}
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Miktar *</label>
                                <input type="number" min={1} value={requestForm.quantity} onChange={e => setRequestForm({ ...requestForm, quantity: parseInt(e.target.value) || 1 })} className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all" />
                            </div>
                            <div className="space-y-2">
                                <label className="text-sm font-medium text-[var(--text-2)]">Notlar</label>
                                <textarea value={requestForm.notes} onChange={e => setRequestForm({ ...requestForm, notes: e.target.value })} rows={2} placeholder="Ek bilgi..." className="glass-input w-full px-4 py-2.5 text-sm focus:outline-none transition-all resize-none" />
                            </div>
                        </div>
                        <div className="px-6 py-4 border-t border-[var(--line)] bg-[var(--muted-bg)] flex justify-end gap-3">
                            <button onClick={() => setIsRequestOpen(false)} className="px-4 py-2 text-sm font-medium text-[var(--text-2)] bg-[var(--muted-bg)] border border-[var(--line)] hover:bg-[var(--brand-soft)] hover:text-[var(--brand)] rounded-full transition-colors">{tText("common.cancel", "İptal")}</button>
                            <button onClick={handleCreateRequest} disabled={loading || (!requestForm.productId && !requestForm.customProduct)} className="px-5 py-2 text-sm font-medium text-white bg-[var(--brand)] hover:bg-[var(--brand)] rounded-full transition-all disabled:opacity-50 disabled:cursor-not-allowed">
                                {loading ? "Gönderiliyor..." : "Talep Gönder"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </StaggerContainer>
    )
}
