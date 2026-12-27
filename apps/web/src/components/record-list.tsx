'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { flexRender, getCoreRowModel, useReactTable, type ColumnDef } from '@tanstack/react-table';
import { MoreHorizontal, Plus, Search, X, FileSearch2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ModuleSlug } from '@/lib/modules';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { LoadError } from './ui/load-error';
import { Badge, type BadgeProps } from './ui/badge';
import { Card } from './ui/card';
import { EmptyState } from './ui/empty-state';
import { PageHeader } from './ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from './ui/pagination';

type RecordItem = {
  id: string;
  number: string;
  title: string;
  status: string;
  amount: string | null;
  createdAt: string;
};
const statuses = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'REVISION_REQUIRED',
  'PUBLISHED',
  'OPEN',
  'CLOSED',
  'AWARDED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
  'PAID',
];
const creatableModules: ModuleSlug[] = ['planning', 'requisitions', 'rfqs', 'tenders', 'contracts', 'invoices', 'performance'];
const statusVariant = (status: string): BadgeProps['variant'] =>
  ['APPROVED', 'PAID', 'COMPLETED', 'AWARDED', 'ACTIVE'].includes(status) ? 'success' :
    ['REJECTED', 'CANCELLED'].includes(status) ? 'destructive' :
      ['IN_REVIEW', 'OPEN', 'SUBMITTED', 'REVISION_REQUIRED'].includes(status) ? 'warning' :
        ['PUBLISHED'].includes(status) ? 'info' : 'secondary';

export function RecordList({ module, title }: { module: ModuleSlug; title: string }) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('created-desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    api<Record<string, { read: boolean; write: boolean }>>('/operations/capabilities')
      .then((data) => setCanWrite(Boolean(data[module]?.write)))
      .catch(() => setCanWrite(false));
  }, [module]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ items: RecordItem[]; total: number }>(
      `/records/${module}?page=${page}&pageSize=20&search=${encodeURIComponent(search)}&status=${status}&sort=${sort}`
    )
      .then((data) => {
        if (active) {
          setItems(data.items);
          setTotal(data.total);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load records');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [module, page, search, status, sort, retryKey]);
  const columns = useMemo<ColumnDef<RecordItem>[]>(() => [
    { accessorKey: 'number', header: 'Reference', cell: ({ row }) => <span className="font-semibold text-teal-800">{row.original.number}</span> },
    { accessorKey: 'title', header: 'Record', cell: ({ row }) => <div className="max-w-sm"><p className="truncate font-semibold text-slate-900">{row.original.title}</p><p className="mt-0.5 text-xs text-slate-400">Created {formatDateTime(row.original.createdAt)}</p></div> },
    { accessorKey: 'status', header: 'Status', cell: ({ row }) => <Badge variant={statusVariant(row.original.status)}>{row.original.status.replaceAll('_', ' ')}</Badge> },
    { accessorKey: 'amount', header: 'Amount', cell: ({ row }) => <span className="whitespace-nowrap text-slate-700">{row.original.amount ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(row.original.amount)) : '—'}</span> },
    { id: 'actions', header: '', enableHiding: false, cell: ({ row }) => <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="h-9 w-9" aria-label={`Actions for ${row.original.number}`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><a href={`/modules/${module}/${row.original.id}`}>View details</a></DropdownMenuItem></DropdownMenuContent></DropdownMenu> },
  ], [module]);
  const table = useReactTable({ data: items, columns, getCoreRowModel: getCoreRowModel() });
  return (
    <>
      <PageHeader eyebrow="Procurement workspace" title={title} description="Find, review, and manage procurement records across your workflow." actions={canWrite && creatableModules.includes(module) ? <Button asChild><Link href={`/modules/${module}/new`}><Plus size={17} />New record</Link></Button> : undefined} />
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:p-4 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <Input
              aria-label="Search records"
              className="h-10 rounded-xl bg-white pl-9 pr-10"
              placeholder="Search reference or title…"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            {search && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                onClick={() => { setSearch(''); setPage(1); }}
              >
                <X size={16} />
              </Button>
            )}
          </label>
          <Select value={status || 'all'} onValueChange={(value) => { setStatus(value === 'all' ? '' : value); setPage(1); }}><SelectTrigger aria-label="Filter status" className="w-full bg-white lg:w-44"><SelectValue placeholder="All statuses" /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem>{statuses.map((value) => <SelectItem value={value} key={value}>{value.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select>
          <Select value={sort} onValueChange={(value) => { setSort(value); setPage(1); }}><SelectTrigger aria-label="Sort records" className="w-full bg-white lg:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="created-desc">Newest first</SelectItem><SelectItem value="created-asc">Oldest first</SelectItem><SelectItem value="title-asc">Title A–Z</SelectItem><SelectItem value="title-desc">Title Z–A</SelectItem><SelectItem value="number-asc">Number A–Z</SelectItem></SelectContent></Select>
        </div>
        {loading ? (
          <div className="space-y-3 p-5" aria-label="Loading records" role="status">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="grid grid-cols-3 gap-4"><div className="skeleton h-12" /><div className="skeleton h-12" /><div className="skeleton h-12" /></div>
            ))}
          </div>
        ) : error ? (
          <LoadError title="Records could not load" message={error} onRetry={() => setRetryKey(value => value + 1)} />
        ) : items.length === 0 ? (
          <EmptyState icon={FileSearch2} title="No records found" description="Try changing the search or status filter to find what you need." action={(search || status) ? <Button variant="outline" size="sm" onClick={() => { setSearch(''); setStatus(''); setPage(1); }}>Clear filters</Button> : undefined} />
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50/70 text-[10px] uppercase tracking-[.14em] text-slate-400"><tr>{table.getHeaderGroups().map((group) => group.headers.map((header) => <th key={header.id} className="px-5 py-3 font-bold">{header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}</th>))}</tr></thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map((row) => <tr key={row.id} className="transition-colors hover:bg-teal-50/30">{row.getVisibleCells().map((cell) => <td key={cell.id} className="px-5 py-4">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></table></div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm">
          <span>
            {total} records · Page {page}
          </span>
          <Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={page === 1} onClick={() => setPage(page - 1)} /></PaginationItem><PaginationItem><PaginationNext disabled={page * 20 >= total} onClick={() => setPage(page + 1)} /></PaginationItem></PaginationContent></Pagination>
        </div>
      </Card>
    </>
  );
}
