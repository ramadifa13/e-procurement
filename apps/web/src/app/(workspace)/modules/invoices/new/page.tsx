'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
type Order = { id: string; number: string; title: string; amount: string | null; status: string };
export default function NewInvoicePage() {
  const router = useRouter(); const [orders, setOrders] = useState<Order[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ items: Order[] }>('/records/orders?pageSize=100').then(result => setOrders(result.items.filter(order => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(order.status)))).catch(e => setError(e.message)); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); setError(''); const data = new FormData(event.currentTarget); try { const invoice = await api<{ id: string }>('/fulfillment/invoices', { method: 'POST', body: JSON.stringify({ orderId: String(data.get('orderId')), number: String(data.get('number')), amount: Number(data.get('amount')), dueAt: new Date(String(data.get('dueAt'))).toISOString() }) }); toast.success('Invoice submitted'); router.push(`/modules/invoices/${invoice.id}`); } catch (err) { setError(err instanceof Error ? err.message : 'Unable to submit invoice'); } finally { setBusy(false); } }
  return <><Link href="/modules/invoices" className="text-sm text-teal-700">← Invoices</Link><h1 className="mb-8 mt-4 text-3xl font-bold">Submit invoice</h1><form onSubmit={submit} className="card max-w-2xl space-y-5 p-6"><label className="block text-sm font-medium">Purchase order<select className="field mt-1" name="orderId" required><option value="">Select purchase order</option>{orders.map(order => <option value={order.id} key={order.id}>{order.number} · {order.title} · {Number(order.amount ?? 0).toLocaleString('id-ID')} IDR</option>)}</select></label><label className="block text-sm font-medium">Invoice number<input className="field mt-1" name="number" required minLength={3} maxLength={80} /></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Amount (IDR)<input className="field mt-1" type="number" name="amount" min="0.01" step="0.01" required /></label><label className="block text-sm font-medium">Due date<input className="field mt-1" type="date" name="dueAt" required /></label></div>{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<div className="flex justify-end gap-3 border-t pt-5"><Link href="/modules/invoices" className="rounded-xl border px-4 py-2">Cancel</Link><button className="btn" disabled={busy || orders.length === 0}>{busy ? 'Submitting…' : 'Submit invoice'}</button></div></form></>;
}
