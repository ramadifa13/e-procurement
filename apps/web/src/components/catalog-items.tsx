'use client';

import { useMemo, useState } from 'react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from './ui/pagination';

export type CatalogItem = { id: string; code: string; name: string; kind: 'GOODS' | 'SERVICE'; unit: string; categoryId: string; active: boolean; category: { name: string } };
type Category = { id: string; name: string; kind: string };
type Draft = { id?: string; code: string; name: string; kind: 'GOODS' | 'SERVICE'; unit: string; categoryId: string; active: boolean };
const blank: Draft = { code: '', name: '', kind: 'GOODS', unit: 'PCS', categoryId: '', active: true };

export function CatalogItems({ items, categories, onChanged }: { items: CatalogItem[]; categories: Category[]; onChanged: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  const matchingCategories = categories.filter(category => category.kind === draft?.kind);
  function set<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft(current => current ? { ...current, [key]: value } : null); }
  const columns = useMemo<ColumnDef<CatalogItem>[]>(() => [
    { accessorKey: 'code', header: 'Code', cell: ({ row }) => <span className="font-medium">{row.original.code}</span> },
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'kind', header: 'Kind', cell: ({ row }) => <Badge variant="outline">{row.original.kind}</Badge> },
    { id: 'category', accessorFn: item => item.category.name, header: 'Category' },
    { accessorKey: 'unit', header: 'Unit' },
    { id: 'status', accessorFn: item => item.active ? 'ACTIVE' : 'INACTIVE', header: 'Status', filterFn: (row, _id, value) => value === 'all' || row.getValue('status') === value, cell: ({ row }) => <Badge variant={row.original.active ? 'success' : 'secondary'}>{row.original.active ? 'Active' : 'Inactive'}</Badge> },
    { id: 'actions', header: 'Action', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <Button type="button" variant="outline" size="sm" onClick={() => setDraft({ id: row.original.id, code: row.original.code, name: row.original.name, kind: row.original.kind, unit: row.original.unit, categoryId: row.original.categoryId, active: row.original.active })}>Edit</Button> },
  ], []);
  const table = useReactTable({ data: items, columns, state: { sorting, globalFilter: search, columnFilters: [{ id: 'status', value: status }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      await api(draft.id ? `/admin/items/${draft.id}` : '/admin/items', { method: draft.id ? 'PATCH' : 'POST', body: JSON.stringify({ code: draft.code.trim().toUpperCase(), name: draft.name.trim(), kind: draft.kind, unit: draft.unit.trim(), categoryId: draft.categoryId, active: draft.active }) });
      toast.success(draft.id ? 'Catalog item updated' : 'Catalog item created');
      await onChanged(); setDraft(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to save catalog item'); }
    finally { setBusy(false); }
  }
  return <Card className="mt-6 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Goods and services catalog</h2><p className="mt-1 text-sm text-slate-500">Maintain standard items for requisitions.</p></div><Button type="button" size="sm" onClick={() => setDraft({ ...blank, categoryId: categories.find(category => category.kind === 'GOODS')?.id ?? '' })}>Add item</Button></div>
    <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search catalog items" className="bg-white pl-9" placeholder="Search code, name, kind, category, or unit…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><Select value={status} onValueChange={value => { setStatus(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter catalog items by status" className="w-full bg-white sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem></SelectContent></Select><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} items</span></div>
    {table.getFilteredRowModel().rows.length === 0 ? <p className="p-5 text-sm text-slate-500">{items.length ? 'No catalog items match these filters.' : 'No catalog items yet.'}</p> : <div className="overflow-x-auto"><Table className="min-w-[650px]"><TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => <TableHead key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined}><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></TableHead>)}</TableRow>)}</TableHeader><TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}</TableBody></Table></div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} items · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
    <ConfirmationDialog open={Boolean(draft)} title={draft?.id ? 'Edit catalog item' : 'Add catalog item'} description="The category kind must match the item kind. Changes are recorded in the audit history." confirmLabel="Save item" busy={busy} confirmDisabled={!draft || draft.code.trim().length < 2 || draft.name.trim().length < 2 || !draft.unit.trim() || !draft.categoryId} onCancel={() => setDraft(null)} onConfirm={() => void save()}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <FormField id="catalog-code" label="Code" required><Input id="catalog-code" value={draft?.code ?? ''} onChange={event => set('code', event.target.value.toUpperCase())} maxLength={40} required /></FormField>
        <FormField id="catalog-name" label="Name" required><Input id="catalog-name" value={draft?.name ?? ''} onChange={event => set('name', event.target.value)} maxLength={200} required /></FormField>
        <FormField id="catalog-kind" label="Kind" required><Select value={draft?.kind ?? 'GOODS'} onValueChange={value => setDraft(current => current ? { ...current, kind: value as Draft['kind'], categoryId: categories.find(category => category.kind === value)?.id ?? '' } : null)}><SelectTrigger id="catalog-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="GOODS">Goods</SelectItem><SelectItem value="SERVICE">Service</SelectItem></SelectContent></Select></FormField>
        <FormField id="catalog-unit" label="Unit" required><Input id="catalog-unit" value={draft?.unit ?? ''} onChange={event => set('unit', event.target.value)} maxLength={30} required /></FormField>
        <FormField id="catalog-category" className="sm:col-span-2" label="Category" required><Select value={draft?.categoryId || 'none'} onValueChange={value => set('categoryId', value === 'none' ? '' : value)} required><SelectTrigger id="catalog-category"><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent><SelectItem value="none">Select category</SelectItem>{matchingCategories.map(category => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select></FormField>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><Checkbox checked={draft?.active ?? true} onCheckedChange={checked => set('active', checked === true)} />Active</label>
      </div>
    </ConfirmationDialog>
  </Card>;
}
