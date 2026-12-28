'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  DISPATCH_STOP_STATUS_LABELS,
  type DispatchStopStatus,
} from '@/lib/logistics/dispatch/constantsAndHelpers';

function SvgIcon({
  className = 'w-4 h-4',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {children}
    </svg>
  );
}

const Truck = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
    <path d="M15 18H9" />
    <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
    <circle cx="17" cy="18" r="2" />
    <circle cx="7" cy="18" r="2" />
  </SvgIcon>
);

const ShieldCheck = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </SvgIcon>
);

const Clock = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </SvgIcon>
);

const AlertTriangle = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3" />
    <path d="M12 9v4" />
    <path d="M12 17h.01" />
  </SvgIcon>
);

const CheckCircle2 = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <circle cx="12" cy="12" r="10" />
    <path d="m9 12 2 2 4-4" />
  </SvgIcon>
);

const PackageCheck = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <path d="m16 16 2 2 4-4" />
    <path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14" />
    <path d="m7.5 4.27 9 5.15" />
    <polyline points="3.29 7 12 12 20.71 7" />
    <line x1="12" x2="12" y1="22" y2="12" />
  </SvgIcon>
);

const MapPin = ({ className }: { className?: string }) => (
  <SvgIcon className={className}>
    <path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0" />
    <circle cx="12" cy="10" r="3" />
  </SvgIcon>
);

export default function MusteriTakipPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token || '';
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState<{
    status: 'ok' | 'expired' | 'not_found' | 'error';
    tracking?: any;
    message?: string;
    orderRef?: string;
  }>({ status: 'not_found' });

  useEffect(() => {
    if (!token) return;
    fetch(`/api/takip/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json().catch(() => ({}));
        if (res.status === 410) {
          setState({ status: 'expired', message: json.error, orderRef: json.orderRef });
        } else if (res.ok && json.success) {
          setState({ status: 'ok', tracking: json.tracking });
        } else {
          setState({ status: 'not_found', message: json.error });
        }
      })
      .catch(() => {
        setState({ status: 'error', message: 'Bağlantı hatası.' });
      })
      .finally(() => setLoading(false));
  }, [token]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white/95 border border-[var(--line)] rounded-[24px] p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[var(--brand)]/15 border border-[var(--brand-line)] flex items-center justify-center text-[#1267E6]">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Canlı Teslimat Takibi</h1>
              <p className="text-xs text-[var(--text-muted)]">Sunum Lojistik Müşteri Bilgilendirme</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1267E6]" /> Süreli Güvenli Bağlantı
          </span>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-[var(--text-muted)]">Teslimat bilgileri yükleniyor...</div>
        ) : state.status === 'expired' ? (
          <div className="py-8 text-center space-y-3">
            <Clock className="w-10 h-10 text-[var(--warn)] mx-auto" />
            <h2 className="text-base font-semibold">Takip Bağlantısının Süresi Dolmuş</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {state.orderRef ? `${state.orderRef} numaralı gönderi için takip süresi sona ermiştir.` : state.message}
            </p>
          </div>
        ) : state.status !== 'ok' || !state.tracking ? (
          <div className="py-8 text-center space-y-3">
            <AlertTriangle className="w-10 h-10 text-[var(--bad)] mx-auto" />
            <h2 className="text-base font-semibold">Geçersiz Takip Bağlantısı</h2>
            <p className="text-xs text-[var(--text-muted)]">
              Bu bağlantıya ait aktif teslimat kaydı bulunamadı.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[var(--line)] rounded-2xl p-4">
              <div>
                <div className="text-xs text-[var(--text-muted)]">Sipariş / Referans</div>
                <div className="text-base font-bold text-[var(--text)]">{state.tracking.orderRef}</div>
                <div className="text-xs text-[var(--text-2)] mt-0.5">{state.tracking.customerName}</div>
              </div>
              <div className="text-right">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--brand)]/15 border border-[var(--brand-line)] text-[#1267E6] text-xs font-semibold">
                  {state.tracking.status === 'TESLIM_EDILDI' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <PackageCheck className="w-3.5 h-3.5" />
                  )}
                  {DISPATCH_STOP_STATUS_LABELS[state.tracking.status as DispatchStopStatus] ||
                    state.tracking.status}
                </span>
                <div className="text-[11px] text-[var(--text-muted)] mt-1 flex items-center justify-end gap-1">
                  <MapPin className="w-3 h-3" /> {state.tracking.cityDistrict}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-white border border-[var(--line)]">
                <div className="text-[var(--text-muted)]">Tahmini Teslim Zamanı (ETA)</div>
                <div className="text-sm font-semibold text-[var(--text)] mt-1">
                  {state.tracking.plannedEtaAt
                    ? new Date(state.tracking.plannedEtaAt).toLocaleString('tr-TR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '-'}
                </div>
                {state.tracking.timeWindowStart && (
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Pencere: {state.tracking.timeWindowStart}–{state.tracking.timeWindowEnd}
                  </div>
                )}
              </div>
              <div className="p-3.5 rounded-xl bg-white border border-[var(--line)]">
                <div className="text-[var(--text-muted)]">Araç &amp; Sıra Durumu</div>
                <div className="text-sm font-semibold text-[var(--text)] mt-1">
                  {state.tracking.vehiclePlate || 'Planlanıyor'} ·{' '}
                  {state.tracking.driverShortName || ''}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {state.tracking.status === 'TESLIM_EDILDI'
                    ? 'Teslimat tamamlandı'
                    : `Önünüzde ${state.tracking.stopsRemainingBeforeYou} teslimat durağı var`}
                </div>
              </div>
            </div>

            {state.tracking.delayMinutes > 10 && state.tracking.status !== 'TESLIM_EDILDI' && (
              <div className="p-3 rounded-xl bg-[var(--warn-soft)] border border-amber-500/25 text-xs text-[var(--warn)] flex items-center gap-2">
                <Clock className="w-4 h-4 shrink-0" />
                Trafik / rota kaynaklı yaklaşık +{state.tracking.delayMinutes} dk gecikme öngörülüyor.
              </div>
            )}

            {state.tracking.podSummary && (
              <div className="p-4 rounded-xl bg-[var(--brand)]/10 border border-[var(--brand-line)] text-xs space-y-1">
                <div className="font-semibold text-[#1267E6]">Teslimat Onayı Kaydedildi</div>
                <div className="text-[var(--text-2)]">
                  Teslim Alan: <strong>{state.tracking.podSummary.recipientName}</strong> ·{' '}
                  {new Date(state.tracking.podSummary.capturedAt).toLocaleString('tr-TR')}
                </div>
              </div>
            )}

            {Array.isArray(state.tracking.timeline) && state.tracking.timeline.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-[var(--text-2)]">Sevkiyat Hareketleri</div>
                <div className="space-y-2">
                  {state.tracking.timeline.map((ev: any, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 text-xs p-2.5 rounded-xl bg-[var(--page)] border border-[var(--line-soft)]"
                    >
                      <span className="text-[var(--text-2)]">{ev.message}</span>
                      <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                        {new Date(ev.createdAt).toLocaleTimeString('tr-TR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
