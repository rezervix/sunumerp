'use client';

import React, { useState } from 'react';
import {
  ClipboardList,
  Layers,
  ArrowDownToLine,
  Search,
  Truck,
  X
} from 'lucide-react';
import { toast } from 'sonner';

interface Warehouse {
  id: string;
  name: string;
  code: string;
}

interface Bin {
  id: string;
  binCode: string;
  warehouseId: string;
  zone?: { name: string };
}

interface ItemOption {
  id: string;
  name: string;
  sku: string;
  unit: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  warehouses: Warehouse[];
  bins: Bin[];
  items: ItemOption[];
  onCreated: () => void;
}

export function CreateWmsTaskModal({
  isOpen,
  onClose,
  warehouses,
  bins,
  items,
  onCreated
}: Props) {
  const [taskType, setTaskType] = useState<
    'GOODS_RECEIPT' | 'PUTAWAY' | 'WAVE_PICK' | 'TRANSFER_DISPATCH'
  >('GOODS_RECEIPT');
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id || '');
  const [selectedItemId, setSelectedItemId] = useState(items[0]?.id || '');
  const [quantity, setQuantity] = useState('20');
  const [targetBinId, setTargetBinId] = useState('');
  const [assignedTo, setAssignedTo] = useState('Depo Sorumlusu');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const relevantBins = bins.filter((b) => !warehouseId || b.warehouseId === warehouseId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warehouseId) {
      toast.error('Lütfen bir depo seçin');
      return;
    }
    if (!selectedItemId) {
      toast.error('Lütfen bir ürün seçin');
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch('/api/wms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_task',
          warehouseId,
          taskType,
          priority,
          assignedTo,
          notes,
          items: [
            {
              itemId: selectedItemId,
              quantity: parseFloat(quantity) || 1,
              targetBinId: targetBinId || undefined
            }
          ]
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Görev oluşturulamadı');
      }

      toast.success(`WMS Görevi oluşturuldu: ${data.data?.taskNumber || ''}`);
      onCreated();
      onClose();
    } catch (err: any) {
      toast.error(err.message || 'Hata oluştu');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--navy)]/40 backdrop-blur-sm animate-in fade-in">
      <div className="bg-white border border-[var(--line)] rounded-2xl w-full max-w-lg p-6 shadow-2xl relative text-[var(--text)]">
        <div className="flex items-center justify-between pb-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-5 h-5 text-[var(--brand)]" />
            <h3 className="text-base font-semibold text-[var(--text)]">
              Yeni Depo Görevi (WMS Emri) Tanımla
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[var(--text-muted)] hover:text-[var(--text)] p-1 cursor-pointer transition rounded-lg hover:bg-[var(--muted-bg)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Task Type selector tabs */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              İşlem Türü *
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTaskType('GOODS_RECEIPT')}
                className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${ taskType === 'GOODS_RECEIPT' ? 'border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold' : 'border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)] hover:bg-white hover:text-[var(--text)]' }`}
              >
                <ArrowDownToLine className="w-4 h-4 text-[var(--brand)]" />
                Mal Kabul & Kalite
              </button>

              <button
                type="button"
                onClick={() => setTaskType('PUTAWAY')}
                className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${ taskType === 'PUTAWAY' ? 'border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold' : 'border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)] hover:bg-white hover:text-[var(--text)]' }`}
              >
                <Layers className="w-4 h-4 text-[var(--brand)]" />
                Rafa İstifleme (Putaway)
              </button>

              <button
                type="button"
                onClick={() => setTaskType('WAVE_PICK')}
                className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${ taskType === 'WAVE_PICK' ? 'border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold' : 'border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)] hover:bg-white hover:text-[var(--text)]' }`}
              >
                <Search className="w-4 h-4 text-[var(--brand)]" />
                Sipariş Toplama (Pick)
              </button>

              <button
                type="button"
                onClick={() => setTaskType('TRANSFER_DISPATCH')}
                className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition cursor-pointer ${ taskType === 'TRANSFER_DISPATCH' ? 'border-[var(--brand-line)] bg-[var(--brand-soft)] text-[var(--brand)] font-semibold' : 'border-[var(--line)] bg-[var(--page)] text-[var(--text-muted)] hover:bg-white hover:text-[var(--text)]' }`}
              >
                <Truck className="w-4 h-4 text-[var(--brand)]" />
                Sevk / Paketleme
              </button>
            </div>
          </div>

          {/* Warehouse & Priority */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Depo *
              </label>
              <select
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
                required
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              >
                {warehouses.map((wh) => (
                  <option key={wh.id} value={wh.id} className="bg-white text-[var(--text)]">
                    {wh.name} ({wh.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Öncelik
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              >
                <option value="LOW" className="bg-white text-[var(--text)]">Düşük</option>
                <option value="NORMAL" className="bg-white text-[var(--text)]">Normal</option>
                <option value="HIGH" className="bg-white text-[var(--text)]">Yüksek</option>
                <option value="URGENT" className="bg-white text-[var(--text)]">Acil / Kritik</option>
              </select>
            </div>
          </div>

          {/* Item & Quantity */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Ürün Seçimi *
              </label>
              <select
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                required
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              >
                {items.map((it) => (
                  <option key={it.id} value={it.id} className="bg-white text-[var(--text)]">
                    {it.name} ({it.sku})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Miktar *
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)] font-semibold"
              />
            </div>
          </div>

          {/* Target Bin & Operator */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Hedef Raf / Hücre (Opsiyonel)
              </label>
              <select
                value={targetBinId}
                onChange={(e) => setTargetBinId(e.target.value)}
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              >
                <option value="" className="bg-white text-[var(--text)]">Otomatik / Atanmamış</option>
                {relevantBins.map((bin) => (
                  <option key={bin.id} value={bin.id} className="bg-white text-[var(--text)]">
                    {bin.binCode} ({bin.zone?.name || 'Genel'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
                Atanan Personel / Operatör
              </label>
              <input
                type="text"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
              />
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-[var(--text-muted)] mb-1.5">
              Görev Notu / Talimatı
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Örn: Isı kontrolü yapılarak A-01-01 hücresine yerleştirilsin"
              className="w-full text-xs bg-[var(--page)] border border-[var(--line)] text-[var(--text)] rounded-xl p-2.5 focus:outline-none focus:border-[var(--brand)] focus:ring-1 focus:ring-[var(--brand)]"
            />
          </div>

          {/* Modal Actions */}
          <div className="pt-3 border-t border-[var(--line)] flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-[var(--line)] bg-white text-[var(--text-2)] hover:bg-[var(--muted-bg)] text-xs font-medium rounded-full transition cursor-pointer"
            >
              Vazgeç
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[var(--brand)] hover:bg-[var(--brand-hover)] text-white text-xs font-semibold rounded-full transition shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Oluşturuluyor...' : 'Görevi Başlat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
