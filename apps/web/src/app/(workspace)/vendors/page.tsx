'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Building2, MoreHorizontal, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Table } from '@/components/ui/table';
type Vendor = { id: string; name: string; email: string; status: string; active: boolean; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[] };
export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [canCreate, setCanCreate] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [phone, setPhone] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'name', desc: false }]);
  useEffect(() => { void api<{ role: string }>('/operations/me').then((profile) => setCanCreate(['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role))).catch(() => setCanCreate(false)); }, []);
  useEffect(() => { let active = true; setLoading(true); setError(''); api<Vendor[]>(`/operations/vendors?search=${encodeURIComponent(search)}`).then((data) => { if (active) setVendors(data); }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load vendors'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [search, refreshKey]);
  async function createVendor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (name.trim().length < 2 || !email.includes('@')) return;
    setCreating(true);
    try { const vendor = await api<{ id: string }>('/operations/vendors', { method: 'POST', body: JSON.stringify({ name: name.trim(), email: email.trim(), ...(taxId.trim() ? { taxId: taxId.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) }) }); window.location.assign(`/vendors/${vendor.id}`); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to create vendor'); }
    finally { setCreating(false); }
  }
  const columns = useMemo<ColumnDef<Vendor>[]>(() => [
    { accessorKey: 'name', header: 'Vendor', cell: ({ row }) => <span className="font-semibold text-slate-900">{row.original.name}</span> },
    { accessorKey: 'email', header: 'Email', cell: ({ row }) => <span className="text-slate-600">{row.original.email}</span> },
    { id: 'categories', accessorFn: vendor => vendor.categories.map(item => item.category.name).join(', '), header: 'Categories', enableSorting: false, cell: ({ row }) => <span className="block max-w-64 truncate text-xs text-slate-500">{row.original.categories.map(item => item.category.name).join(', ') || '—'}</span> },
    { id: 'status', accessorFn: vendor => !vendor.active ? 'INACTIVE' : vendor.blacklisted ? 'BLACKLISTED' : vendor.status === 'APPROVED' && !vendor.eligible ? 'NOT_ELIGIBLE' : vendor.status, header: 'Status', filterFn: (row, _columnId, value) => value === 'all' || row.getValue('status') === value, cell: ({ row }) => { const status = row.getValue<string>('status'); const variant = status === 'INACTIVE' || status === 'BLACKLISTED' ? 'destructive' : status === 'APPROVED' ? 'success' : status === 'IN_REVIEW' ? 'warning' : 'secondary'; const label = status === 'INACTIVE' ? 'Inactive' : status === 'BLACKLISTED' ? 'Blacklisted' : status === 'NOT_ELIGIBLE' ? 'Not eligible' : status.replaceAll('_', ' '); return <Badge variant={variant}>{label}</Badge>; } },
    { id: 'actions', enableSorting: false, header: 'Actions', cell: ({ row }) => <DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${row.original.name}`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><a href={`/vendors/${row.original.id}`}>Review vendor</a></DropdownMenuItem></DropdownMenuContent></DropdownMenu> },
  ], []);
  const table = useReactTable({ data: vendors, columns, state: { sorting, columnFilters: [{ id: 'status', value: statusFilter }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  return (
    <>
      <Dialog open={createOpen} onOpenChange={nextOpen => { if (!creating) setCreateOpen(nextOpen); }}>
        <PageHeader eyebrow="Supplier network" title="Vendors" description="Review company profiles, documents, categories, and eligibility." actions={canCreate ? <DialogTrigger asChild><Button type="button"><Plus size={16} />Add vendor</Button></DialogTrigger> : undefined} />
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add vendor</DialogTitle>
            <DialogDescription>Create a supplier profile, then add categories and review its documents before approval.</DialogDescription>
          </DialogHeader>
          <form onSubmit={event => void createVendor(event)} className="space-y-4">
            <div className="grid gap-3">
              <FormField id="new-vendor-name" label="Company name" required><Input id="new-vendor-name" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={200} required /></FormField>
              <FormField id="new-vendor-email" label="Email" required><Input id="new-vendor-email" type="email" value={email} onChange={event => setEmail(event.target.value)} required /></FormField>
              <div className="grid gap-3 sm:grid-cols-2"><FormField id="new-vendor-tax" label="Tax ID"><Input id="new-vendor-tax" value={taxId} onChange={event => setTaxId(event.target.value)} maxLength={100} /></FormField><FormField id="new-vendor-phone" label="Phone"><Input id="new-vendor-phone" value={phone} onChange={event => setPhone(event.target.value)} maxLength={50} /></FormField></div>
            </div>
            <DialogFooter className="border-t border-slate-100 pt-4">
              <Button type="button" variant="outline" disabled={creating} onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating || name.trim().length < 2 || !email.includes('@')}>{creating ? 'Creating vendor…' : 'Create vendor'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Card className="overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4">
          <label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input className="bg-white pl-9" aria-label="Search vendors" placeholder="Search vendors…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label>
          <Select value={statusFilter} onValueChange={value => { setStatusFilter(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter vendors by status" className="w-full bg-white sm:w-48"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All statuses</SelectItem><SelectItem value="APPROVED">Approved</SelectItem><SelectItem value="IN_REVIEW">In review</SelectItem><SelectItem value="PENDING">Pending</SelectItem><SelectItem value="REJECTED">Rejected</SelectItem><SelectItem value="INACTIVE">Inactive</SelectItem><SelectItem value="BLACKLISTED">Blacklisted</SelectItem><SelectItem value="NOT_ELIGIBLE">Not eligible</SelectItem></SelectContent></Select>
          <p className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} vendors</p>
        </div>
        {loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading vendors">{[1, 2, 3].map(item => <div key={item} className="skeleton h-12" />)}</div> : error ? <LoadError title="Vendor list could not load" message={error} onRetry={() => setRefreshKey(value => value + 1)} /> : table.getFilteredRowModel().rows.length === 0 ? <EmptyState icon={Building2} title="No vendors found" description={search || statusFilter !== 'all' ? 'Try adjusting the search or status filter.' : 'Vendor profiles will appear here after onboarding.'} action={(search || statusFilter !== 'all') ? <Button variant="outline" size="sm" onClick={() => { setSearch(''); setStatusFilter('all'); }}>Clear filters</Button> : undefined} /> : <Table className="min-w-[720px]"><thead className="bg-slate-50/70 text-[10px] uppercase tracking-[.14em] text-slate-400"><tr>{table.getHeaderGroups().flatMap(group => group.headers).map(header => <th key={header.id} className="px-4 py-3 text-left font-bold"><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></th>)}</tr></thead><tbody className="divide-y divide-slate-100">{table.getRowModel().rows.map(row => <tr key={row.id} className="transition-colors hover:bg-teal-50/30">{row.getVisibleCells().map(cell => <td key={cell.id} className="px-4 py-3.5">{flexRender(cell.column.columnDef.cell, cell.getContext())}</td>)}</tr>)}</tbody></Table>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} vendors · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>
      </Card>
    </>
  );
}
