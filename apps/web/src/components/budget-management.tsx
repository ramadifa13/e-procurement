'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from './ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

export type ManagedBudget = { id: string; year: number; source: string; allocation: string; committed: string; spent: string; division: { name: string } };
const formatIdr = (value: string | number) => Number(value).toLocaleString('id-ID');

export function BudgetManagement({ budgets, onChanged }: { budgets: ManagedBudget[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<ManagedBudget | null>(null);
  const [allocation, setAllocation] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'year', desc: true }]);
  const columns = useMemo<ColumnDef<ManagedBudget>[]>(() => [
    { id: 'division', accessorFn: item => `${item.division.name} ${item.source}`, header: 'Division / source', cell: ({ row }) => <><strong>{row.original.division.name}</strong><span className="block text-xs text-slate-500">{row.original.source}</span></> },
    { accessorKey: 'year', header: 'Year', cell: ({ row }) => <Badge variant="outline">{row.original.year}</Badge> },
    { id: 'allocation', accessorFn: item => Number(item.allocation), header: 'Allocation', cell: ({ row }) => <span className="whitespace-nowrap">{formatIdr(row.original.allocation)} IDR</span> },
    { id: 'committed', accessorFn: item => Number(item.committed), header: 'Committed', cell: ({ row }) => <span className="whitespace-nowrap">{formatIdr(row.original.committed)} IDR</span> },
    { id: 'spent', accessorFn: item => Number(item.spent), header: 'Spent', cell: ({ row }) => <span className="whitespace-nowrap">{formatIdr(row.original.spent)} IDR</span> },
    { id: 'actions', header: 'Action', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <Button type="button" variant="outline" size="sm" onClick={() => { setEditing(row.original); setAllocation(String(row.original.allocation)); }}>Adjust</Button> },
  ], []);
  const table = useReactTable({ data: budgets, columns, state: { sorting, globalFilter: search }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  async function save() {
    if (!editing || !allocation.trim() || !Number.isFinite(Number(allocation)) || Number(allocation) < 0) return;
    setBusy(true);
    try {
      await api(`/admin/budgets/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ allocation: Number(allocation) }) });
      toast.success('Budget allocation updated'); await onChanged(); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update budget'); }
    finally { setBusy(false); }
  }
  return <Card className="mt-6 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Budgets</h2><p className="mt-1 text-sm text-slate-500">Allocation, commitments, and paid realization by division.</p></div><Button asChild size="sm"><Link href="/admin/budgets/new">Add budget</Link></Button></div><div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search budgets" className="bg-white pl-9" placeholder="Search division, funding source, or year…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><Select value={String(table.getState().pagination.pageSize)} onValueChange={value => { table.setPageSize(Number(value)); table.setPageIndex(0); }}><SelectTrigger aria-label="Budgets per page" className="w-full bg-white sm:w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="10">10 per page</SelectItem><SelectItem value="25">25 per page</SelectItem><SelectItem value="50">50 per page</SelectItem></SelectContent></Select><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} budgets</span></div>{table.getFilteredRowModel().rows.length === 0 ? <p className="p-5 text-sm text-slate-500">{budgets.length ? 'No budgets match this search.' : 'No budgets configured.'}</p> : <div className="overflow-x-auto"><Table className="min-w-[720px]"><TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => <TableHead key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined}><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></TableHead>)}</TableRow>)}</TableHeader><TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}</TableBody></Table></div>}<div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} budgets · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div><ConfirmationDialog open={Boolean(editing)} title="Adjust budget allocation?" description="The new allocation must cover all existing plans, commitments, and paid amounts." confirmLabel="Save allocation" busy={busy} confirmDisabled={!allocation.trim() || !Number.isFinite(Number(allocation)) || Number(allocation) < 0} onCancel={() => setEditing(null)} onConfirm={() => void save()}><FormField id="budget-adjust-allocation" className="mt-4" label="Allocation (IDR)" required><Input id="budget-adjust-allocation" type="number" min="0" step="0.01" value={allocation} onChange={event => setAllocation(event.target.value)} required /></FormField></ConfirmationDialog></Card>;
}
