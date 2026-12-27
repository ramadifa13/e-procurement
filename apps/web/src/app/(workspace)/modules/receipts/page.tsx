'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, PackageCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Order = { id: string; number: string; title: string; status: string; amount: string | null };
export default function ReceiptsPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => { api<{ items: Order[] }>('/records/orders?pageSize=100').then((result) => setOrders(result.items.filter((item) => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.status)))).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load eligible purchase orders')).finally(() => setLoading(false)); }, []);
  return <><PageHeader eyebrow="Fulfillment" title="Goods and service receipt" description="Record partial or complete delivery against an approved purchase order." /><Card className="overflow-hidden">{loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading purchase orders">{[1, 2, 3].map((item) => <div key={item} className="skeleton h-12" />)}</div> : error ? <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : orders.length === 0 ? <EmptyState icon={PackageCheck} title="No eligible purchase orders" description="Approved orders will appear here when delivery can be received." /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Purchase order</TableHead><TableHead>Order title</TableHead><TableHead>Value</TableHead><TableHead>Status</TableHead><TableHead className="w-12"><span className="sr-only">Open</span></TableHead></TableRow></TableHeader><TableBody>{orders.map((order) => <TableRow key={order.id}><TableCell><Link className="font-semibold text-teal-800 hover:underline" href={`/modules/receipts/${order.id}`}>{order.number}</Link></TableCell><TableCell className="font-medium text-slate-800">{order.title}</TableCell><TableCell className="whitespace-nowrap">{Number(order.amount ?? 0).toLocaleString('id-ID')} IDR</TableCell><TableCell><Badge variant={order.status === 'COMPLETED' ? 'success' : 'info'}>{order.status.replaceAll('_', ' ')}</Badge></TableCell><TableCell><Link aria-label={`Open receipt for ${order.number}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-teal-50 hover:text-teal-800" href={`/modules/receipts/${order.id}`}><ArrowUpRight size={16} /></Link></TableCell></TableRow>)}</TableBody></Table>}</Card></>;
}
