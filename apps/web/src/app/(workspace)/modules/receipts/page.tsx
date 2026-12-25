'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
type Order = { id: string; number: string; title: string; status: string; amount: string | null };
export default function ReceiptsPage() {
  const [orders, setOrders] = useState<Order[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { api<{ items: Order[] }>('/records/orders?pageSize=100').then(result => setOrders(result.items.filter(item => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.status)))).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  return <><div className="mb-8"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Fulfillment</p><h1 className="mt-1 text-3xl font-bold">Goods & service receipt</h1><p className="mt-2 text-slate-500">Record partial or complete delivery against approved purchase orders.</p></div><section className="card overflow-hidden">{loading ? <div className="h-52 animate-pulse bg-slate-100" /> : error ? <div role="alert" className="p-8 text-red-600">{error}</div> : orders.length === 0 ? <div className="p-8 text-center text-slate-500">No approved orders available.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Order</th><th className="p-4">Title</th><th className="p-4">Value</th><th className="p-4">Status</th></tr></thead><tbody className="divide-y">{orders.map(order => <tr key={order.id}><td className="p-4 font-medium"><Link className="text-teal-700 hover:underline" href={`/modules/receipts/${order.id}`}>{order.number}</Link></td><td className="p-4">{order.title}</td><td className="p-4">{Number(order.amount ?? 0).toLocaleString('id-ID')} IDR</td><td className="p-4">{order.status}</td></tr>)}</tbody></table></div>}</section></>;
}
