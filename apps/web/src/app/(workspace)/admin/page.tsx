'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { flexRender, getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { UserManagement } from '@/components/user-management';
import { DocumentTemplates } from '@/components/document-templates';
import { ApprovalRules, type ApprovalRule } from '@/components/approval-rules';
import { BudgetManagement, type ManagedBudget } from '@/components/budget-management';
import { CatalogItems, type CatalogItem } from '@/components/catalog-items';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';

type Profile = { id: string; name: string; email: string; role: string; active: boolean };
type Audit = { id: string; action: string; entity: string; entityId: string; createdAt: string };
type Division = { id: string; code: string; name: string };
type Category = { id: string; kind: string; name: string };

export default function AdminPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [budgets, setBudgets] = useState<ManagedBudget[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const [editing, setEditing] = useState<{ type: 'divisions' | 'categories'; id: string; name: string; code?: string; kind?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const me = await api<Profile>('/operations/me');
        if (me.role === 'SUPER_ADMIN') {
          const [nextUsers, nextDivisions, nextCategories, nextRules, nextBudgets, nextItems] = await Promise.all([api<Profile[]>('/identity/users'), api<Division[]>('/admin/divisions'), api<Category[]>('/admin/categories'), api<ApprovalRule[]>('/admin/approval-rules'), api<ManagedBudget[]>('/admin/budgets'), api<CatalogItem[]>('/admin/items')]);
          if (active) { setUsers(nextUsers); setDivisions(nextDivisions); setCategories(nextCategories); setRules(nextRules); setBudgets(nextBudgets); setItems(nextItems); }
        } else if (me.role === 'FINANCE') {
          const nextBudgets = await api<ManagedBudget[]>('/admin/budgets');
          if (active) setBudgets(nextBudgets);
        } else if (me.role === 'AUDITOR') {
          const nextUsers = await api<Profile[]>('/identity/users');
          if (active) { setUsers(nextUsers); }
        }
        if (active) { setProfile(me); setError(''); }
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load administration'); }
    })();
    return () => { active = false; };
  }, [retryKey]);

  const refreshUsers = () => { void api<Profile[]>('/identity/users').then(setUsers).catch(cause => toast.error(cause instanceof Error ? cause.message : 'Unable to refresh users')); };
  async function saveCatalog() {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/admin/${editing.type}/${editing.id}`, { method: 'PATCH', body: JSON.stringify(editing.type === 'divisions' ? { name: editing.name, code: editing.code } : { name: editing.name, kind: editing.kind }) });
      if (editing.type === 'divisions') setDivisions(await api<Division[]>('/admin/divisions'));
      else setCategories(await api<Category[]>('/admin/categories'));
      toast.success('Updated successfully'); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update'); }
    finally { setSaving(false); }
  }

  if (profile && !['SUPER_ADMIN', 'FINANCE', 'AUDITOR'].includes(profile.role))
    return <Alert variant="destructive"><AlertDescription>You do not have permission to view administration.</AlertDescription></Alert>;
  if (error) return <LoadError title="Administration could not load" message={error} backHref="/dashboard" backLabel="Dashboard" onRetry={() => { setError(''); setRetryKey(value => value + 1); }} />;

  return <>
    <PageHeader eyebrow="System workspace" title="Administration" description="Manage identity, organization, procurement controls, and audit history." />
    {!profile && !error && <div className="skeleton mb-5 h-24" role="status" aria-label="Loading administration" />}
    {profile && <Card className="mb-5 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Signed in as</p><h2 className="mt-1 font-semibold text-slate-900">{profile.name}</h2><p className="text-sm text-slate-500">{profile.email}</p></div><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700">{profile.role.replaceAll('_', ' ')}</span></div></Card>}
    {profile?.role === 'SUPER_ADMIN' && <Tabs defaultValue="organization" className="space-y-4"><TabsList className="h-auto max-w-full flex-wrap justify-start"><TabsTrigger value="organization">Organization</TabsTrigger><TabsTrigger value="approvals">Approvals</TabsTrigger><TabsTrigger value="budgets">Budgets</TabsTrigger><TabsTrigger value="users">Users and access</TabsTrigger><TabsTrigger value="catalog">Catalog</TabsTrigger><TabsTrigger value="templates">Document templates</TabsTrigger><TabsTrigger value="audit">Audit history</TabsTrigger></TabsList><TabsContent value="organization" className="grid gap-4 xl:grid-cols-2"><Resource title="Divisions" href="/admin/divisions/new" action="Add division" columns={['Code', 'Name']} rows={divisions.map(item => [item.code, item.name])} onEdit={index => { const item = divisions[index]; if (item) setEditing({ type: 'divisions', id: item.id, name: item.name, code: item.code }); }} /><Resource title="Categories" href="/admin/categories/new" action="Add category" columns={['Name', 'Kind']} rows={categories.map(item => [item.name, item.kind])} onEdit={index => { const item = categories[index]; if (item) setEditing({ type: 'categories', id: item.id, name: item.name, kind: item.kind }); }} /></TabsContent><TabsContent value="approvals"><ApprovalRules rules={rules} divisions={divisions} onChanged={async () => setRules(await api<ApprovalRule[]>('/admin/approval-rules'))} /></TabsContent><TabsContent value="budgets"><BudgetManagement budgets={budgets} onChanged={async () => setBudgets(await api<ManagedBudget[]>('/admin/budgets'))} /></TabsContent><TabsContent value="users"><UserManagement users={users} divisions={divisions} onChanged={refreshUsers} /></TabsContent><TabsContent value="catalog"><CatalogItems items={items} categories={categories} onChanged={async () => setItems(await api<CatalogItem[]>('/admin/items'))} /></TabsContent><TabsContent value="templates"><DocumentTemplates /></TabsContent><TabsContent value="audit"><AuditPanel /></TabsContent></Tabs>}
    {profile?.role === 'FINANCE' && <BudgetManagement budgets={budgets} onChanged={async () => setBudgets(await api<ManagedBudget[]>('/admin/budgets'))} />}
    {profile?.role === 'AUDITOR' && <div className="space-y-4"><Resource title="Users" columns={['Name', 'Role', 'Status']} rows={users.map(item => [item.name, item.role.replaceAll('_', ' '), item.active ? 'Active' : 'Inactive'])} /><AuditPanel /></div>}
    <ConfirmationDialog open={Boolean(editing)} title={`Edit ${editing?.type === 'divisions' ? 'division' : 'category'}`} description="Changes to this catalog entry will be recorded in the audit history." confirmLabel="Save changes" busy={saving} confirmDisabled={!editing || editing.name.trim().length < 2 || (editing.type === 'divisions' && !editing.code?.trim())} onCancel={() => setEditing(null)} onConfirm={() => void saveCatalog()}><div className="mt-4 space-y-3"><FormField id="admin-edit-name" label="Name" required><Input id="admin-edit-name" value={editing?.name ?? ''} onChange={event => setEditing(current => current ? { ...current, name: event.target.value } : null)} minLength={2} required /></FormField>{editing?.type === 'divisions' ? <FormField id="admin-edit-code" label="Code" required><Input id="admin-edit-code" value={editing.code ?? ''} onChange={event => setEditing(current => current ? { ...current, code: event.target.value.toUpperCase() } : null)} pattern="[A-Z0-9_-]+" required /></FormField> : <FormField id="admin-edit-kind" label="Kind"><Select value={editing?.kind ?? 'GOODS'} onValueChange={value => setEditing(current => current ? { ...current, kind: value } : null)}><SelectTrigger id="admin-edit-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="GOODS">Goods</SelectItem><SelectItem value="SERVICE">Service</SelectItem></SelectContent></Select></FormField>}</div></ConfirmationDialog>
  </>;
}

function AuditPanel() {
  const [entries, setEntries] = useState<Audit[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => { const timeout = window.setTimeout(() => setQuerySearch(search), 250); return () => window.clearTimeout(timeout); }, [search]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '10', search: querySearch, sort });
    void api<{ items: Audit[]; total: number }>(`/operations/audit?${params}`)
      .then(result => { if (active) { setEntries(result.items); setTotal(result.total); if (page > 1 && result.items.length === 0) setPage(Math.max(1, Math.ceil(result.total / 10))); } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load audit history'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, querySearch, sort, retryKey]);
  return <Card className="overflow-hidden">
    <div className="border-b border-slate-100 p-5"><h2 className="text-lg font-semibold">Audit history</h2><p className="mt-1 text-sm text-slate-500">Search recorded actions across the full history.</p></div>
    <div className="flex flex-col gap-3 border-b border-slate-100 p-3 sm:flex-row sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search audit history" className="bg-white pl-9" placeholder="Search action, record type, or ID…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label><Select value={sort} onValueChange={value => { setSort(value); setPage(1); }}><SelectTrigger aria-label="Sort audit history" className="w-full bg-white sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem></SelectContent></Select><span className="self-center text-xs text-slate-500">{total} entries</span></div>
    {loading ? <div className="space-y-2 p-4" role="status" aria-label="Loading audit history"><div className="skeleton h-12" /><div className="skeleton h-12" /></div> : error ? <div className="flex flex-wrap items-center gap-3 p-5 text-sm text-rose-700" role="alert"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setRetryKey(value => value + 1)}>Retry</Button></div> : entries.length === 0 ? <p className="p-5 text-sm text-slate-500">{search ? 'No audit entries match this search.' : 'No audit activity is available.'}</p> : <ul className="divide-y divide-slate-100">{entries.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 p-4 text-sm"><div className="min-w-0"><span className="font-medium text-slate-800">{item.action.replaceAll('_', ' ')} · {item.entity}</span><span className="block break-all text-xs text-slate-500">{item.entityId}</span></div><time className="text-xs text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}</ul>}
    {!loading && !error && total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4"><span>{total} entries · Page {page} of {Math.max(1, Math.ceil(total / 10))}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={page <= 1} onClick={() => setPage(value => value - 1)} /></PaginationItem><PaginationItem><PaginationNext disabled={page * 10 >= total} onClick={() => setPage(value => value + 1)} /></PaginationItem></PaginationContent></Pagination></div>}
  </Card>;
}
function Resource({ title, href, action, columns, rows, onEdit }: { title: string; href?: string; action?: string; columns: string[]; rows: string[][]; onEdit?: (index: number) => void }) {
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const tableColumns = useMemo<ColumnDef<string[]>[]>(() => {
    const result: ColumnDef<string[]>[] = columns.map((label, index) => ({ id: `value-${index}`, accessorFn: row => row[index] ?? '', header: label }));
    if (onEdit) result.push({ id: 'actions', header: 'Action', enableSorting: false, enableGlobalFilter: false, cell: context => <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(context.row.index)}>Edit</Button> });
    return result;
  }, [columns, onEdit]);
  const table = useReactTable({ data: rows, columns: tableColumns, state: { sorting, globalFilter: search }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 8 } } });
  return <Card className="overflow-hidden"><div className="flex items-center justify-between gap-3 border-b border-slate-100 p-5"><h2 className="text-lg font-semibold">{title}</h2>{href && <Button asChild variant="outline" size="sm"><Link href={href}>{action}</Link></Button>}</div><div className="border-b border-slate-100 p-3 sm:p-4"><label className="relative block"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label={`Search ${title.toLowerCase()}`} className="bg-white pl-9" placeholder={`Search ${title.toLowerCase()}…`} value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label></div>{table.getFilteredRowModel().rows.length === 0 ? <p className="p-5 text-sm text-slate-500">{rows.length ? 'No records match this search.' : 'No records yet.'}</p> : <div className="overflow-x-auto"><Table className="min-w-[480px]"><TableHeader>{table.getHeaderGroups().map(group => <TableRow key={group.id}>{group.headers.map(header => <TableHead key={header.id} aria-sort={header.column.getCanSort() ? header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : 'none' : undefined}><button type="button" disabled={!header.column.getCanSort()} onClick={header.column.getToggleSortingHandler()} className="inline-flex items-center gap-1 disabled:cursor-default">{flexRender(header.column.columnDef.header, header.getContext())}{header.column.getIsSorted() === 'asc' ? ' ↑' : header.column.getIsSorted() === 'desc' ? ' ↓' : ''}</button></TableHead>)}</TableRow>)}</TableHeader><TableBody>{table.getRowModel().rows.map(row => <TableRow key={row.id}>{row.getVisibleCells().map(cell => <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>)}</TableRow>)}</TableBody></Table></div>}<div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4"><span>{table.getFilteredRowModel().rows.length} records · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div></Card>;
}
