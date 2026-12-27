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
type Order = { id: string; number: string; title: string; amount: string | null; status: string };
export default function NewInvoicePage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderId, setOrderId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; const controller = new AbortController(); setLoading(true); void apiAllRecordPages<Order>('/records/orders', controller.signal).then((result) => { if (active) { setOrders(result.filter((order) => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(order.status))); setLoadError(''); } }).catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load purchase orders'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; controller.abort(); }; }, [retryKey]);
  const selectedOrder = orders.find((order) => order.id === orderId);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orders.some((order) => order.id === orderId)) { setError('Select an eligible purchase order before submitting.'); document.getElementById('invoice-order')?.focus(); return; }
    setBusy(true); setError(''); const data = new FormData(event.currentTarget);
    try { const invoice = await api<{ id: string }>('/fulfillment/invoices', { method: 'POST', body: JSON.stringify({ orderId, number: String(data.get('number')), amount: Number(data.get('amount')), dueAt: new Date(String(data.get('dueAt'))).toISOString() }) }); toast.success('Invoice submitted'); window.location.assign(`/modules/invoices/${invoice.id}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to submit invoice'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading eligible purchase orders"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Purchase orders could not load" message={loadError} backHref="/modules/invoices" backLabel="Invoices" onRetry={() => setRetryKey(value => value + 1)} />;
  if (orders.length === 0) return <Card><EmptyState title="No eligible purchase orders" description="An approved purchase order is required before submitting an invoice." action={<Button asChild variant="outline"><Link href="/modules/invoices">Back to invoices</Link></Button>} /></Card>;
  return <><Link href="/modules/invoices" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Invoices</Link><PageHeader eyebrow="Accounts payable" title="Submit invoice" description="Link your invoice to a purchase order so Finance can verify the three-way match." /><form onSubmit={submit} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]"><Card className="space-y-5 p-5 sm:p-6"><FormField id="invoice-order" label="Purchase order" required><Combobox id="invoice-order" required options={orders.map((order) => ({ value: order.id, label: `${order.number} · ${order.title} · ${Number(order.amount ?? 0).toLocaleString('id-ID')} IDR` }))} value={orderId} onValueChange={setOrderId} placeholder="Select a purchase order" searchPlaceholder="Find purchase order…" emptyText="No eligible purchase orders found." /></FormField><FormField id="invoice-number" label="Invoice number" required><Input id="invoice-number" name="number" minLength={3} maxLength={80} required placeholder="Enter the supplier invoice number" /></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="invoice-amount" label="Invoice amount (IDR)" required><Input id="invoice-amount" type="number" name="amount" min="0.01" step="0.01" required placeholder="0" /></FormField><FormField id="invoice-due" label="Due date" required><DateField id="invoice-due" type="date" name="dueAt" required /></FormField></div>{error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href="/modules/invoices">Cancel</Link></Button><Button type="submit" disabled={busy || !orderId}>{busy ? 'Submitting invoice…' : 'Submit invoice'}</Button></div></Card><Card className="h-fit overflow-hidden xl:sticky xl:top-24"><div className="bg-gradient-to-br from-sky-700 to-indigo-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.15em] text-sky-100">Before you submit</p><h2 className="mt-2 font-semibold">Invoice matching</h2></div><div className="space-y-4 p-5 text-sm"><p className="leading-relaxed text-slate-600">Finance will compare the invoice against the order and accepted receipts before approving payment.</p><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-400">Selected purchase order</p><p className="mt-1 font-medium text-slate-800">{selectedOrder ? `${selectedOrder.number} · ${selectedOrder.title}` : 'Select an order above'}</p></div><div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-400">Order amount</p><p className="mt-1 font-semibold text-slate-900">{selectedOrder ? `${Number(selectedOrder.amount ?? 0).toLocaleString('id-ID')} IDR` : '—'}</p></div></div></Card></form></>;
}
