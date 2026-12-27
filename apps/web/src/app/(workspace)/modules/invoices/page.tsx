'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { ArrowUpRight, ReceiptText, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table } from '@/components/ui/table';

type Invoice = { id: string; number: string; amount: string; dueAt: string; status: string; record: { number: string; title: string } };
const statusVariant = (status: string): BadgeProps['variant'] => ['PAID', 'APPROVED'].includes(status) ? 'success' : ['REJECTED', 'CANCELLED'].includes(status) ? 'destructive' : ['IN_REVIEW', 'SUBMITTED', 'VERIFIED'].includes(status) ? 'warning' : 'secondary';

export default function InvoicesPage() {
  const [items, setItems] = useState<Invoice[]>([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'dueAt', desc: false }]);
  useEffect(() => { let active = true; setLoading(true); void Promise.all([api<Invoice[]>('/fulfillment/invoices'), api<{ role: string }>('/operations/me')]).then(([data, profile]) => { if (active) { setItems(data); setRole(profile.role); setError(''); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load invoices'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [retryKey]);

  const columns = useMemo<ColumnDef<Invoice>[]>(() => [
    { accessorKey: 'number', header: 'Invoice', cell: ({ row }) => <a className="font-semibold text-teal-800 hover:underline" href={`/modules/invoices/${row.original.id}`}>{row.original.number}</a> },
    { id: 'purchaseOrder', accessorFn: invoice => `${invoice.record.number} ${invoice.record.title}`, header: 'Purchase order', enableSorting: false, cell: ({ row }) => <p className="max-w-sm truncate font-medium text-slate-800">{row.original.record.number} · {row.original.record.title}</p> },
    { id: 'amount', accessorFn: invoice => Number(invoice.amount), header: 'Amount', cell: ({ row }) => <span className="whitespace-nowrap font-medium">{row.original.amount ? `${Number(row.original.amount).toLocaleString('id-ID')} IDR` : '—'}</span> },
    { accessorKey: 'dueAt', header: 'Due date', cell: ({ row }) => <span className="whitespace-nowrap text-slate-600">{formatDate(row.original.dueAt)}</span> },
    { accessorKey: 'status', header: 'Status', filterFn: (row, _columnId, value) => value === 'all' || row.getValue('status') === value, cell: ({ row }) => <Badge variant={statusVariant(row.original.status)}>{row.original.status.replaceAll('_', ' ')}</Badge> },
    { id: 'actions', header: 'Actions', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <a className={buttonVariants({ variant: 'ghost', size: 'sm' })} href={`/modules/invoices/${row.original.id}`}>Open<ArrowUpRight size={14} /></a> },
  ], []);
  const table = useReactTable({ data: items, columns, state: { sorting, globalFilter: search, columnFilters: [{ id: 'status', value: status }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });

  return <>
    <PageHeader eyebrow="Accounts payable" title="Invoices" description="Verify and track supplier invoices, due dates, and payment status." actions={['VENDOR', 'FINANCE', 'SUPER_ADMIN'].includes(role) ? <Button asChild><Link href="/modules/invoices/new">Submit invoice<ArrowUpRight size={15} /></Link></Button> : undefined} />
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4">
        <label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search invoices" className="bg-white pl-9" placeholder="Search invoice or purchase order…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label>
        <Select value={status} onValueChange={value => { setStatus(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter invoices by status" className="w-full bg-white sm:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{['DRAFT', 'SUBMITTED', 'VERIFIED', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'PAID', 'CANCELLED'].map(value => <SelectItem key={value} value={value}>{value.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select>
        <span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} invoices</span>
      </div>
      {loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading invoices">{[1, 2, 3].map(item => <div key={item} className="skeleton h-12" />)}</div> : error ? <LoadError title="Invoices could not load" message={error} onRetry={() => setRetryKey(value => value + 1)} /> : table.getFilteredRowModel().rows.length === 0 ? <EmptyState icon={ReceiptText} title="No invoices found" description={search || status !== 'all' ? 'Try adjusting the search or status filter.' : 'Invoices linked to purchase orders will appear here.'} action={(search || status !== 'all') ? <Button variant="outline" size="sm" onClick={() => { setSearch(''); setStatus('all'); }}>Clear filters</Button> : undefined} /> : <Table className="min-w-[760px]"><thead className="bg-slate-50/70 text-[10px] uppercase tracking-[.14em] text-slate-400"><tr>{table.getHeaderGroups().flatMap(group => group.headers).map(header => <th key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined} className="px-4 py-3 text-left font-bold"><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></th>)}</tr></thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map(row => <tr key={row.id} className="transition-colors hover:bg-teal-50/30">{row.getVisibleCells().map(cell => <td key={cell.id} className="px-4 py-3.5">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></Table>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} invoices · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
    </Card>
  </>;
}
