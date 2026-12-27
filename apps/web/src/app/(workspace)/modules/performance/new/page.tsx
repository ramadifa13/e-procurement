'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
type Order = { id: string; number: string; title: string; vendor: { name: string } | null };
const dimensions = [{ key: 'quality', label: 'Quality' }, { key: 'timeliness', label: 'Timeliness' }, { key: 'price', label: 'Price alignment' }, { key: 'compliance', label: 'Contract compliance' }, { key: 'service', label: 'Service' }] as const;
const reviewSchema = z.object({ orderId: z.string().uuid('Select an eligible purchase order.'), period: z.string().min(1, 'Select the review period.'), notes: z.string().max(3000), quality: z.number().min(0).max(100), timeliness: z.number().min(0).max(100), price: z.number().min(0).max(100), compliance: z.number().min(0).max(100), service: z.number().min(0).max(100) });
export default function NewPerformancePage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; setLoading(true); void api<Order[]>('/performance/eligible-orders').then(result => { if (active) { setOrders(result); setLoadError(''); } }).catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load eligible orders'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [retryKey]);
  const selected = orders.find((order) => order.id === orderId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const parsed = reviewSchema.safeParse({ orderId, period: String(data.get('period') ?? ''), notes: String(data.get('notes') ?? ''), ...Object.fromEntries(dimensions.map((item) => [item.key, Number(data.get(item.key))] as const)) });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the form fields.'); return; }
    setBusy(true); setError('');
    try { const review = await api<{ vendorId: string }>('/performance/reviews', { method: 'POST', body: JSON.stringify({ ...parsed.data, notes: parsed.data.notes || undefined }) }); toast.success('Review saved'); window.location.assign(`/modules/performance/${review.vendorId}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save review'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading eligible orders"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Eligible orders could not load" message={loadError} backHref="/modules/performance" backLabel="Vendor performance" onRetry={() => setRetryKey(value => value + 1)} />;
  if (orders.length === 0) return <Card><EmptyState title="No deliveries ready for review" description="A completed eligible order is required before you can score vendor performance." action={<Button asChild variant="outline"><Link href="/modules/performance">Back to scorecards</Link></Button>} /></Card>;
  return <><Link href="/modules/performance" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Vendor performance</Link><PageHeader eyebrow="Supplier assurance" title="New vendor review" description="Score a completed delivery across the configured performance dimensions." /><form onSubmit={submit} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]"><Card className="space-y-5 p-5 sm:p-6"><FormField id="performance-order" label="Received purchase order" required><Select value={orderId || undefined} onValueChange={setOrderId}><SelectTrigger id="performance-order"><SelectValue placeholder="Select an eligible order" /></SelectTrigger><SelectContent>{orders.map((order) => <SelectItem key={order.id} value={order.id}>{order.number} · {order.vendor?.name ?? 'Vendor'} · {order.title}</SelectItem>)}</SelectContent></Select></FormField><FormField id="performance-period" label="Review period" required><Input id="performance-period" type="month" name="period" defaultValue={new Date().toISOString().slice(0, 7)} required /></FormField><div className="grid gap-4 sm:grid-cols-2">{dimensions.map((item) => <FormField key={item.key} id={`score-${item.key}`} label={`${item.label} (0–100)`} required><Input id={`score-${item.key}`} type="number" name={item.key} min="0" max="100" step="0.01" required placeholder="Enter a score" /></FormField>)}</div><FormField id="performance-notes" label="Review notes" hint="Summarize evidence or context for the selected scores."><Textarea id="performance-notes" name="notes" maxLength={3000} rows={4} /></FormField>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href="/modules/performance">Cancel</Link></Button><Button type="submit" disabled={busy || orders.length === 0}>{busy ? 'Saving review…' : 'Save review'}</Button></div></Card><Card className="h-fit overflow-hidden xl:sticky xl:top-24"><div className="bg-gradient-to-br from-emerald-700 to-teal-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.15em] text-emerald-100">Review context</p><h2 className="mt-2 font-semibold">Selected delivery</h2></div><dl className="space-y-4 p-5 text-sm"><div><dt className="text-xs text-slate-400">Purchase order</dt><dd className="mt-1 font-medium text-slate-800">{selected ? `${selected.number} · ${selected.title}` : 'Select an eligible order'}</dd></div><div className="border-t border-slate-100 pt-3"><dt className="text-xs text-slate-400">Vendor</dt><dd className="mt-1 font-medium text-slate-800">{selected?.vendor?.name ?? '—'}</dd></div><p className="border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">The score and recommendation will be calculated from the active scoring policy.</p></dl></Card></form></>;
}
