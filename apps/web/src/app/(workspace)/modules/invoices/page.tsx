'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, ReceiptText } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Invoice = { id: string; number: string; amount: string; dueAt: string; status: string; record: { number: string; title: string } };
const statusVariant = (status: string): BadgeProps['variant'] => ['PAID', 'APPROVED'].includes(status) ? 'success' : ['REJECTED', 'CANCELLED'].includes(status) ? 'destructive' : ['IN_REVIEW', 'SUBMITTED', 'VERIFIED'].includes(status) ? 'warning' : 'secondary';
export default function InvoicesPage() {
  const [items, setItems] = useState<Invoice[]>([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([api<Invoice[]>('/fulfillment/invoices'), api<{ role: string }>('/operations/me')]).then(([data, profile]) => { setItems(data); setRole(profile.role); }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load invoices')).finally(() => setLoading(false)); }, []);
  return <><PageHeader eyebrow="Accounts payable" title="Invoices" description="Verify and track supplier invoices, due dates, and payment status." actions={['VENDOR', 'FINANCE', 'SUPER_ADMIN'].includes(role) ? <Button asChild><Link href="/modules/invoices/new">Submit invoice<ArrowUpRight size={15} /></Link></Button> : undefined} /><Card className="overflow-hidden">{loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading invoices">{[1, 2, 3, 4].map((item) => <div key={item} className="skeleton h-12" />)}</div> : error ? <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : items.length === 0 ? <EmptyState icon={ReceiptText} title="No invoices found" description="Invoices linked to purchase orders will appear here." /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Invoice</TableHead><TableHead>Purchase order</TableHead><TableHead>Amount</TableHead><TableHead>Due date</TableHead><TableHead>Status</TableHead></TableRow></TableHeader><TableBody>{items.map((item) => <TableRow key={item.id}><TableCell><Link className="font-semibold text-teal-800 hover:underline" href={`/modules/invoices/${item.id}`}>{item.number}</Link></TableCell><TableCell><p className="max-w-sm truncate font-medium text-slate-800">{item.record.number} · {item.record.title}</p></TableCell><TableCell className="whitespace-nowrap font-medium">{Number(item.amount).toLocaleString('id-ID')} IDR</TableCell><TableCell className="whitespace-nowrap text-slate-600">{formatDate(item.dueAt)}</TableCell><TableCell><Badge variant={statusVariant(item.status)}>{item.status.replaceAll('_', ' ')}</Badge></TableCell></TableRow>)}</TableBody></Table>}</Card></>;
}
