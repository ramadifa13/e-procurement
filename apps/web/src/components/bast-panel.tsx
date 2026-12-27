'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { TemplatePrint } from './template-print';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { FormField } from './ui/form-field';
import { Skeleton } from './ui/skeleton';
import { Textarea } from './ui/textarea';

type Certificate = { number: string; note: string | null; issuedAt: string };
type Order = { number: string; title: string; description: string | null; amount: string | null; dueAt: string | null; vendor: { name: string } | null };

export function BastPanel({ orderId, onIssued }: { orderId: string; onIssued?: () => void }) {
  const [role, setRole] = useState('');
  const [order, setOrder] = useState<Order | null>(null);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    setOrder(null);
    setCertificate(null);
    setRole('');
    void Promise.all([
      api<{ role: string }>('/operations/me'),
      api<Order>(`/records/orders/${orderId}`),
      api<Certificate | null>(`/fulfillment/orders/${orderId}/bast`),
    ]).then(([profile, record, result]) => {
      if (active) { setRole(profile.role); setOrder(record); setCertificate(result); }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load BAST'); });
    return () => { active = false; };
  }, [orderId, retryKey]);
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
  if (!order && !error) return <Skeleton className="h-32" role="status" aria-label="Loading BAST" />;
  return <Card><CardContent className="p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="text-lg font-semibold">BAST</h2><p className="mt-1 text-sm text-slate-500">Berita Acara Serah Terima is available after all ordered quantities are accepted.</p></div>
      {certificate && order ? <div className="flex flex-wrap items-center gap-2"><Badge variant="success">{certificate.number}</Badge><TemplatePrint kind="BAST" label="Print BAST" values={{ number: certificate.number, title: order.title, vendor: order.vendor?.name ?? '—', amount: `${Number(order.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: order.dueAt ? formatDateTime(order.dueAt) : '—', description: certificate.note ?? order.description ?? '—' }} /></div> : canIssue && <Button type="button" variant="outline" onClick={() => setOpen(value => !value)}>{open ? 'Close' : 'Issue BAST'}</Button>}
    </div>
    {certificate && <p className="mt-3 text-sm text-slate-600">Issued {formatDateTime(certificate.issuedAt)}{certificate.note ? ` · ${certificate.note}` : ''}</p>}
    {open && canIssue && <form onSubmit={event => void submit(event)} className="mt-4 space-y-3"><FormField id="bast-note" label="Note" hint="Optional handover details for the record."><Textarea id="bast-note" name="note" maxLength={2000} /></FormField><Button disabled={busy}>{busy ? 'Issuing…' : 'Issue BAST'}</Button></form>}
    {error && <Alert className="mt-3" variant="destructive"><AlertDescription>{error}</AlertDescription>{!order && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setRetryKey(value => value + 1)}>Retry</Button>}</Alert>}
  </CardContent></Card>;
}
