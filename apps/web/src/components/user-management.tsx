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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from './ui/pagination';

type User = { id: string; name: string; email: string; role: string; active: boolean; divisionId?: string | null };
type Division = { id: string; name: string };
const staffRoles = ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'];

export function UserManagement({ users, divisions, onChanged }: { users: User[]; divisions: Division[]; onChanged: () => void }) {
  const [pending, setPending] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);

  async function toggle() {
    if (!pending) return;
    setBusy(true);
    try {
      await api(`/identity/users/${pending.id}`, { method: 'PATCH', body: JSON.stringify({ active: !pending.active }) });
      toast.success(`${pending.name} ${pending.active ? 'deactivated' : 'activated'}`);
      onChanged(); setPending(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update user'); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!editing) return;
    setBusy(true);
    try {
      await api(`/identity/users/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ name: name.trim(), role, divisionId: divisionId || null }) });
      toast.success('User access updated'); onChanged(); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update user'); }
    finally { setBusy(false); }
  }

  const columns = useMemo<ColumnDef<User>[]>(() => [
    { accessorKey: 'name', header: 'Name', cell: ({ row }) => <span className="font-medium">{row.original.name}</span> },
    { accessorKey: 'email', header: 'Email' },
    { accessorKey: 'role', header: 'Role', cell: ({ row }) => row.original.role.replaceAll('_', ' ') },
    { id: 'division', accessorFn: user => divisions.find(item => item.id === user.divisionId)?.name ?? '—', header: 'Division' },
    { id: 'status', accessorFn: user => user.active ? 'ACTIVE' : 'INACTIVE', header: 'Status', filterFn: (row, _id, value) => value === 'all' || row.getValue('status') === value, cell: ({ row }) => <Badge variant={row.original.active ? 'success' : 'secondary'}>{row.original.active ? 'Active' : 'Inactive'}</Badge> },
    { id: 'actions', header: 'Actions', enableSorting: false, enableGlobalFilter: false, cell: ({ row }) => <div className="flex gap-2">{staffRoles.includes(row.original.role) && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => { setEditing(row.original); setName(row.original.name); setRole(row.original.role); setDivisionId(row.original.divisionId ?? ''); }}>Edit</Button>}<Button type="button" variant={row.original.active ? 'ghost' : 'outline'} size="sm" disabled={busy || row.original.role === 'SUPER_ADMIN'} onClick={() => setPending(row.original)}>{row.original.active ? 'Deactivate' : 'Activate'}</Button></div> },
  ], [busy, divisions]);
  const table = useReactTable({ data: users, columns, state: { sorting, globalFilter: search, columnFilters: [{ id: 'status', value: statusFilter }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });

  return <>
    <ConfirmationDialog open={Boolean(pending)} title={`${pending?.active ? 'Deactivate' : 'Activate'} user?`} description={`${pending?.name ?? 'This user'} will ${pending?.active ? 'lose access to' : 'regain access to'} the workspace.`} confirmLabel={pending?.active ? 'Deactivate' : 'Activate'} danger={Boolean(pending?.active)} busy={busy} onCancel={() => setPending(null)} onConfirm={() => void toggle()} />
    <ConfirmationDialog open={Boolean(editing)} title="Edit user access" description="Changes to role and division take effect on the user's next API request." confirmLabel="Save changes" busy={busy} confirmDisabled={name.trim().length < 2 || (role === 'REQUESTER' && !divisionId)} onCancel={() => setEditing(null)} onConfirm={() => void save()}>
      <div className="mt-4 space-y-3">
        <FormField id="user-name" label="Name" required><Input id="user-name" value={name} onChange={event => setName(event.target.value)} minLength={2} required /></FormField>
        <FormField id="user-role" label="Role" required><Select value={role} onValueChange={setRole}><SelectTrigger id="user-role"><SelectValue /></SelectTrigger><SelectContent>{staffRoles.map(item => <SelectItem key={item} value={item}>{item.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField>
        <FormField id="user-division" label="Division" required={role === 'REQUESTER'} hint={role === 'REQUESTER' ? 'Requesters must belong to a division.' : 'Optional for this role.'}><Select value={divisionId || 'none'} onValueChange={value => setDivisionId(value === 'none' ? '' : value)}><SelectTrigger id="user-division"><SelectValue placeholder="No division" /></SelectTrigger><SelectContent><SelectItem value="none">No division</SelectItem>{divisions.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></FormField>
      </div>
    </ConfirmationDialog>
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4"><div className="min-w-0 flex-1"><h2 className="text-lg font-semibold">User access</h2><p className="mt-1 text-sm text-slate-500">Manage workspace roles and account access.</p></div><Button asChild size="sm"><Link href="/admin/users/new">Invite user</Link></Button></div>
      <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search users" className="bg-white pl-9" placeholder="Search name, email, role, or division…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><Select value={statusFilter} onValueChange={value => { setStatusFilter(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter users by status" className="w-full sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="ACTIVE">Active</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem></SelectContent></Select><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} users</span></div>
      {table.getFilteredRowModel().rows.length === 0 ? <p className="p-5 text-sm text-slate-500">{search || statusFilter !== 'all' ? 'No users match these filters.' : 'No users yet.'}</p> : <div className="overflow-x-auto"><Table className="min-w-[760px]"><TableHeader><TableRow>{table.getHeaderGroups().flatMap(group => group.headers).map(header => <TableHead key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined}><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></TableHead>)}</TableRow></TableHeader><TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}</TableBody></Table></div>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} users · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
    </Card>
  </>;
}
