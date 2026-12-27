'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { ArrowUpRight, Award, Search, Settings2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';

type Scorecard = { rank: number; vendorId: string; vendorName: string; average: string | null; reviews: number };
export default function PerformancePage() {
  const [rows, setRows] = useState<Scorecard[]>([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [retryKey, setRetryKey] = useState(0);
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'average', desc: true }]);
  useEffect(() => { let active = true; setLoading(true); void Promise.all([api<Scorecard[]>('/performance/scorecards'), api<{ role: string }>('/operations/me')]).then(([data, profile]) => { if (active) { setRows(data); setRole(profile.role); setError(''); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load scorecards'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [retryKey]);
  const canWrite = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(role);
  const columns = useMemo<ColumnDef<Scorecard>[]>(() => [
    { accessorKey: 'rank', header: 'Rank', cell: ({ row }) => <Badge variant={row.original.rank === 1 ? 'warning' : 'secondary'}>#{row.original.rank}</Badge> },
    { accessorKey: 'vendorName', header: 'Vendor', cell: ({ row }) => <a className="font-semibold text-teal-800 hover:underline" href={`/modules/performance/${row.original.vendorId}`}>{row.original.vendorName}</a> },
    { id: 'average', accessorFn: item => Number(item.average ?? 0), header: 'Average score', cell: ({ row }) => { const score = Number(row.original.average ?? 0); return <div className="flex items-center gap-2"><span className="font-semibold text-slate-800">{score.toFixed(2)}</span><span className="text-xs text-slate-400">/ 100</span><div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 sm:block"><div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} /></div></div>; } },
    { accessorKey: 'reviews', header: 'Reviews' },
    { id: 'actions', header: 'Actions', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <Button variant="ghost" size="sm" asChild><a href={`/modules/performance/${row.original.vendorId}`}>Review details<ArrowUpRight size={14} /></a></Button> },
  ], []);
  const table = useReactTable({ data: rows, columns, state: { sorting, globalFilter: search }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  return <>
    <PageHeader eyebrow="Supplier assurance" title="Vendor performance" description="Review quality, timeliness, price, compliance, and service scorecards." actions={<>{['SUPER_ADMIN', 'PROCUREMENT_MANAGER'].includes(role) && <Button variant="outline" asChild><Link href="/modules/performance/weights"><Settings2 size={15} />Scoring policy</Link></Button>}{canWrite && <Button asChild><Link href="/modules/performance/new">New review<ArrowUpRight size={15} /></Link></Button>}</>} />
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search vendor scorecards" className="bg-white pl-9" placeholder="Search vendor…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} vendors</span></div>
      {loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading performance scorecards">{[1, 2, 3].map(item => <div key={item} className="skeleton h-12" />)}</div> : error ? <LoadError title="Performance scorecards could not load" message={error} onRetry={() => setRetryKey(value => value + 1)} /> : table.getFilteredRowModel().rows.length === 0 ? <EmptyState icon={Award} title="No performance reviews found" description={search ? 'Try another vendor name.' : 'Vendor rankings will appear after eligible purchase orders receive a review.'} action={search ? <Button variant="outline" size="sm" onClick={() => setSearch('')}>Clear search</Button> : undefined} /> : <Table className="min-w-[680px]"><thead className="bg-slate-50/70 text-[10px] uppercase tracking-[.14em] text-slate-400"><tr>{table.getHeaderGroups().flatMap(group => group.headers).map(header => <th key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined} className="px-4 py-3 text-left font-bold"><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></th>)}</tr></thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map(row => <tr key={row.id} className="transition-colors hover:bg-teal-50/30">{row.getVisibleCells().map(cell => <td key={cell.id} className="px-4 py-3.5">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></Table>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} vendors · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
    </Card>
  </>;
}
