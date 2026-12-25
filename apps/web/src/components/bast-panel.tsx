'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { TemplatePrint } from './template-print';

type Certificate = { number: string; note: string | null; issuedAt: string };
type Order = { number: string; title: string; description: string | null; amount: string | null; dueAt: string | null; vendor: { name: string } | null };

export function BastPanel({ orderId, onIssued }: { orderId: string; onIssued?: () => void }) {
  const [role, setRole] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    void Promise.all([
      api<{ role: string }>('/operations/me'),
      api<Order>(`/records/orders/${orderId}`),
      api<Certificate | null>(`/fulfillment/orders/${orderId}/bast`),
    ]).then(([profile, record, result]) => {
      setRole(profile.role); setOrder(record); setCertificate(result);
    }).catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load BAST'));
  }, [orderId]);
  const canIssue = ['WAREHOUSE', 'PROCUREMENT_MANAGER', 'SUPER_ADMIN'].includes(role);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const note = String(new FormData(event.currentTarget).get('note') || '');
      const result = await api<Certificate>(`/fulfillment/orders/${orderId}/bast`, { method: 'POST', body: JSON.stringify({ note: note || undefined }) });
      setCertificate(result); setOpen(false); onIssued?.(); toast.success('BAST issued');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to issue BAST'); }
    finally { setBusy(false); }
  }
  if (!order && !error) return <div className="card mt-6 h-32 animate-pulse bg-slate-100" />;
  return <section className="card mt-6 p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">BAST</h2><p className="mt-1 text-sm text-slate-500">Berita Acara Serah Terima is available after all ordered quantities are accepted.</p></div>
      {certificate && order ? <div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-teal-50 px-3 py-1 text-sm text-teal-700">{certificate.number}</span><TemplatePrint kind="BAST" label="Print BAST" values={{ number: certificate.number, title: order.title, vendor: order.vendor?.name ?? '—', amount: `${Number(order.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: order.dueAt ? formatDateTime(order.dueAt) : '—', description: certificate.note ?? order.description ?? '—' }} /></div> : canIssue && <button className="btn" type="button" onClick={() => setOpen(value => !value)}>{open ? 'Close' : 'Issue BAST'}</button>}
    </div>
    {certificate && <p className="mt-3 text-sm text-slate-600">Issued {formatDateTime(certificate.issuedAt)}{certificate.note ? ` · ${certificate.note}` : ''}</p>}
    {open && canIssue && <form onSubmit={event => void submit(event)} className="mt-4 space-y-3"><label className="block text-sm font-medium">Note<textarea className="field mt-1" name="note" maxLength={2000} /></label><button className="btn" disabled={busy}>{busy ? 'Issuing…' : 'Issue BAST'}</button></form>}
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
  </section>;
}
