'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
type Invoice = { id: string; number: string; amount: string; dueAt: string; status: string; record: { number: string; title: string } };
export default function InvoicesPage() {
  const [items, setItems] = useState<Invoice[]>([]); const [role, setRole] = useState(''); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([api<Invoice[]>('/fulfillment/invoices'), api<{ role: string }>('/operations/me')]).then(([data, profile]) => { setItems(data); setRole(profile.role); }).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  return <><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Finance</p><h1 className="mt-1 text-3xl font-bold">Invoices</h1><p className="mt-2 text-slate-500">Verify and track supplier invoices and payments.</p></div>{['VENDOR', 'FINANCE', 'SUPER_ADMIN'].includes(role) && <Link href="/modules/invoices/new" className="btn">Submit invoice</Link>}</div><section className="card overflow-hidden">{loading ? <div className="h-52 animate-pulse bg-slate-100" /> : error ? <div role="alert" className="p-8 text-red-600">{error}</div> : items.length === 0 ? <div className="p-8 text-center text-slate-500">No invoices found.</div> : <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Invoice</th><th className="p-4">Purchase order</th><th className="p-4">Amount</th><th className="p-4">Due</th><th className="p-4">Status</th></tr></thead><tbody className="divide-y">{items.map(item => <tr key={item.id} className="hover:bg-slate-50"><td className="p-4 font-medium"><Link className="text-teal-700 hover:underline" href={`/modules/invoices/${item.id}`}>{item.number}</Link></td><td className="p-4">{item.record.number} · {item.record.title}</td><td className="p-4">{Number(item.amount).toLocaleString('id-ID')} IDR</td><td className="p-4">{formatDate(item.dueAt)}</td><td className="p-4">{item.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div>}</section></>;
}
