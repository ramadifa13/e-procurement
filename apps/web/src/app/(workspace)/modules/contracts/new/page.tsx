'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api, apiAllRecordPages } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
type Order = { id: string; number: string; title: string; amount: string | null; status: string };
export default function NewContractPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; const controller = new AbortController(); setLoading(true); void apiAllRecordPages<Order>('/records/orders', controller.signal).then((result) => { if (active) { setOrders(result.filter((item) => ['APPROVED', 'ACTIVE'].includes(item.status))); setLoadError(''); } }).catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load purchase orders'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; controller.abort(); }; }, [retryKey]);
  const selectedOrder = orders.find((order) => order.id === orderId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orders.some((order) => order.id === orderId)) { setError('Select an approved purchase order before creating the contract.'); document.getElementById('source-order')?.focus(); return; }
    setBusy(true); setError(''); const data = new FormData(event.currentTarget);
    try { const contract = await api<{ id: string }>('/contracts/from-order', { method: 'POST', body: JSON.stringify({ orderId, title: String(data.get('title')), description: String(data.get('description')), paymentTerms: String(data.get('paymentTerms')), startsAt: new Date(String(data.get('startsAt'))).toISOString(), dueAt: new Date(String(data.get('dueAt'))).toISOString() }) }); toast.success('Contract created'); window.location.assign(`/modules/contracts/${contract.id}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create contract'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading eligible purchase orders"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Purchase orders could not load" message={loadError} backHref="/modules/contracts" backLabel="Contracts" onRetry={() => setRetryKey(value => value + 1)} />;
  if (orders.length === 0) return <Card><EmptyState title="No approved orders available" description="A purchase order must be approved before you can register a contract." action={<Button asChild variant="outline"><Link href="/modules/contracts">Back to contracts</Link></Button>} /></Card>;
  return <><Link href="/modules/contracts" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Contracts</Link><PageHeader eyebrow="Legal and fulfillment" title="Register contract" description="Create a contract record from an approved purchase order and capture the agreed terms." /><form onSubmit={submit} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]"><Card className="space-y-5 p-5 sm:p-6"><FormField id="source-order" label="Approved purchase order" required><Combobox id="source-order" required options={orders.map((order) => ({ value: order.id, label: `${order.number} · ${order.title} · ${Number(order.amount ?? 0).toLocaleString('id-ID')} IDR` }))} value={orderId} onValueChange={setOrderId} placeholder="Select a purchase order" searchPlaceholder="Find purchase order…" emptyText="No approved purchase orders found." /></FormField><FormField id="contract-title" label="Contract title" required><Input id="contract-title" name="title" minLength={3} maxLength={200} required placeholder="Enter the agreement title" /></FormField><FormField id="contract-description" label="Description"><Textarea id="contract-description" name="description" maxLength={10000} rows={4} placeholder="Describe the scope of work and key deliverables" /></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="contract-start" label="Start date" required><DateField id="contract-start" name="startsAt" required /></FormField><FormField id="contract-end" label="End date" required><DateField id="contract-end" name="dueAt" required /></FormField></div><FormField id="payment-terms" label="Payment terms" hint="Add invoice cadence and payment conditions."><Textarea id="payment-terms" name="paymentTerms" minLength={3} maxLength={5000} required rows={3} placeholder="Payment milestones, invoice requirements, and due terms" /></FormField>{error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href="/modules/contracts">Cancel</Link></Button><Button type="submit" disabled={busy || orders.length === 0}>{busy ? 'Saving contract…' : 'Create contract'}</Button></div></Card><Card className="h-fit overflow-hidden xl:sticky xl:top-24"><div className="bg-gradient-to-br from-indigo-700 to-violet-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.15em] text-indigo-100">Contract summary</p><h2 className="mt-2 font-semibold">Linked commitment</h2></div><dl className="space-y-4 p-5 text-sm"><div><dt className="text-xs text-slate-400">Purchase order</dt><dd className="mt-1 font-medium text-slate-800">{selectedOrder ? `${selectedOrder.number} · ${selectedOrder.title}` : 'Choose a purchase order'}</dd></div><div className="border-t border-slate-100 pt-3"><dt className="text-xs text-slate-400">Order value</dt><dd className="mt-1 font-semibold text-slate-900">{selectedOrder ? `${Number(selectedOrder.amount ?? 0).toLocaleString('id-ID')} IDR` : '—'}</dd></div><p className="border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">The contract will follow the configured legal review and approval workflow.</p></dl></Card></form></>;
}
