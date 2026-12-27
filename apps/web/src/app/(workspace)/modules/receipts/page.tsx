'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, PackageCheck } from 'lucide-react';
import { api, apiAllRecordPages } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Order = { id: string; number: string; title: string; status: string; amount: string | null };
export default function ReceiptsPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; const controller = new AbortController(); setLoading(true); void apiAllRecordPages<Order>('/records/orders', controller.signal).then((result) => { if (active) { setOrders(result.filter((item) => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(item.status))); setError(''); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load eligible purchase orders'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; controller.abort(); }; }, [retryKey]);
  return <><PageHeader eyebrow="Fulfillment" title="Goods and service receipt" description="Record partial or complete delivery against an approved purchase order." /><Card className="overflow-hidden">{loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading purchase orders">{[1, 2, 3].map((item) => <div key={item} className="skeleton h-12" />)}</div> : error ? <LoadError title="Eligible orders could not load" message={error} onRetry={() => setRetryKey(value => value + 1)} /> : orders.length === 0 ? <EmptyState icon={PackageCheck} title="No eligible purchase orders" description="Approved orders will appear here when delivery can be received." /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Purchase order</TableHead><TableHead>Order title</TableHead><TableHead>Value</TableHead><TableHead>Status</TableHead><TableHead className="w-12"><span className="sr-only">Open</span></TableHead></TableRow></TableHeader><TableBody>{orders.map((order) => <TableRow key={order.id}><TableCell><a className="font-semibold text-teal-800 hover:underline" href={`/modules/receipts/${order.id}`}>{order.number}</a></TableCell><TableCell className="font-medium text-slate-800">{order.title}</TableCell><TableCell className="whitespace-nowrap">{Number(order.amount ?? 0).toLocaleString('id-ID')} IDR</TableCell><TableCell><Badge variant={order.status === 'COMPLETED' ? 'success' : 'info'}>{order.status.replaceAll('_', ' ')}</Badge></TableCell><TableCell><a aria-label={`Open receipt for ${order.number}`} className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-teal-50 hover:text-teal-800" href={`/modules/receipts/${order.id}`}><ArrowUpRight size={16} /></a></TableCell></TableRow>)}</TableBody></Table>}</Card></>;
}
