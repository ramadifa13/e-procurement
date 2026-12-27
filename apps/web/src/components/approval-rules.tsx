'use client';

import { FormEvent, useMemo, useState } from 'react';
import Link from 'next/link';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from './ui/pagination';

export type ApprovalRule = { id: string; recordType: string; divisionId: string | null; step: number; role: string; minAmount: string; maxAmount: string | null; active: boolean };
type Division = { id: string; name: string };

export function ApprovalRules({ rules, divisions, onChanged }: { rules: ApprovalRule[]; divisions: Division[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<ApprovalRule | null>(null);
  const [toggle, setToggle] = useState<ApprovalRule | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'module', desc: false }]);
  const columns = useMemo<ColumnDef<ApprovalRule>[]>(() => [
    { id: 'module', accessorKey: 'recordType', header: 'Module', cell: ({ row }) => <span className="capitalize">{row.original.recordType}</span> },
    { id: 'division', accessorFn: rule => divisions.find(item => item.id === rule.divisionId)?.name ?? 'All divisions', header: 'Division' },
    { id: 'amount', accessorFn: rule => Number(rule.minAmount), header: 'Amount range', cell: ({ row }) => <span className="whitespace-nowrap">{Number(row.original.minAmount).toLocaleString('id-ID')} – {row.original.maxAmount == null ? 'No maximum' : Number(row.original.maxAmount).toLocaleString('id-ID')} IDR</span> },
    { id: 'approver', accessorFn: rule => `${rule.step} ${rule.role.replaceAll('_', ' ')}`, header: 'Step / role', cell: ({ row }) => <>{row.original.step} · {row.original.role.replaceAll('_', ' ')}</> },
    { id: 'status', accessorFn: rule => rule.active ? 'ACTIVE' : 'INACTIVE', header: 'Status', filterFn: (row, _id, value) => value === 'all' || row.getValue('status') === value, cell: ({ row }) => <span className={row.original.active ? 'font-medium text-emerald-700' : 'text-slate-500'}>{row.original.active ? 'Active' : 'Inactive'}</span> },
    { id: 'actions', header: 'Actions', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => { setEditing(row.original); setError(''); }}>Edit</Button><Button type="button" variant="ghost" size="sm" onClick={() => { setToggle(row.original); setError(''); }}>{row.original.active ? 'Deactivate' : 'Activate'}</Button></div> },
  ], [divisions]);
  const table = useReactTable({ data: rules, columns, state: { sorting, globalFilter: search, columnFilters: [{ id: 'status', value: status }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  async function update(id: string, body: Record<string, unknown>) {
    setBusy(true); setError('');
    try {
      await api(`/admin/approval-rules/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success('Approval rule updated'); await onChanged(); setEditing(null); setToggle(null);
    } catch (cause) { const message = cause instanceof Error ? cause.message : 'Unable to update approval rule'; setError(message); toast.error(message); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    const fields = new FormData(event.currentTarget);
    await update(editing.id, {
      recordType: editing.recordType,
      divisionId: String(fields.get('divisionId') ?? '') === 'all' ? null : String(fields.get('divisionId') ?? '') || null,
      step: Number(fields.get('step')),
      role: String(fields.get('role')),
      minAmount: Number(fields.get('minAmount')),
      maxAmount: fields.get('maxAmount') ? Number(fields.get('maxAmount')) : null,
      active: editing.active,
    });
  }
  return <Card className="overflow-hidden lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Approval rules</h2><p className="mt-1 text-sm text-slate-500">Routing by module, division, amount and step.</p></div><Button asChild size="sm"><Link href="/admin/approval-rules/new">Add rule</Link></Button></div>
    <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search approval rules" className="bg-white pl-9" placeholder="Search module, division, amount, or role…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><Select value={status} onValueChange={value => { setStatus(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter approval rules by status" className="w-full bg-white sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem></SelectContent></Select><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} rules</span></div>
    {table.getFilteredRowModel().rows.length === 0 ? <p className="p-5 text-sm text-slate-500">{rules.length ? 'No approval rules match these filters.' : 'No approval rules configured.'}</p> : <div className="overflow-x-auto"><Table className="min-w-[760px]"><TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => <TableHead key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined}><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></TableHead>)}</TableRow>)}</TableHeader><TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}</TableBody></Table></div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4"><span>{table.getFilteredRowModel().rows.length} rules · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
    {editing && <form key={editing.id} onSubmit={event => void save(event)} className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-5"><h3 className="font-semibold">Edit {editing.recordType} rule</h3><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><FormField id="approval-division" label="Division"><Select name="divisionId" defaultValue={editing.divisionId ?? 'all'}><SelectTrigger id="approval-division"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All divisions</SelectItem>{divisions.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></FormField><FormField id="approval-step" label="Step" required><Input id="approval-step" name="step" type="number" min="1" defaultValue={editing.step} required /></FormField><FormField id="approval-role" label="Approver role" required><Select name="role" defaultValue={editing.role}><SelectTrigger id="approval-role"><SelectValue /></SelectTrigger><SelectContent>{['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'].map(role => <SelectItem value={role} key={role}>{role.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField><FormField id="approval-minimum" label="Minimum amount" required><Input id="approval-minimum" name="minAmount" type="number" min="0" step="0.01" defaultValue={editing.minAmount} required /></FormField><FormField id="approval-maximum" label="Maximum amount"><Input id="approval-maximum" name="maxAmount" type="number" min="0" step="0.01" defaultValue={editing.maxAmount ?? ''} /></FormField></div>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save rule'}</Button></div></form>}
    {error && !editing && <Alert className="m-4" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <ConfirmationDialog open={Boolean(toggle)} title={`${toggle?.active ? 'Deactivate' : 'Activate'} approval rule?`} description="This changes which approval steps are assigned to future submissions. Existing submissions keep their current steps." confirmLabel={toggle?.active ? 'Deactivate' : 'Activate'} danger={Boolean(toggle?.active)} busy={busy} onCancel={() => setToggle(null)} onConfirm={() => { if (toggle) void update(toggle.id, { recordType: toggle.recordType, divisionId: toggle.divisionId, step: toggle.step, role: toggle.role, minAmount: Number(toggle.minAmount), maxAmount: toggle.maxAmount == null ? null : Number(toggle.maxAmount), active: !toggle.active }); }} />
  </Card>;
}
