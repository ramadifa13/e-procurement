'use client';
import { useEffect, useMemo, useState } from 'react';
import { getCoreRowModel, getFilteredRowModel, getPaginationRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from '@tanstack/react-table';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Bell, CheckCheck, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from '@/components/ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
type Notice = {
  id: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
};
export default function NotificationsPage() {
  const [items, setItems] = useState<Notice[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'createdAt', desc: true }]);
  useEffect(() => {
    api<Notice[]>('/operations/notifications')
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load notifications'))
      .finally(() => setLoading(false));
  }, []);
  const columns = useMemo<ColumnDef<Notice>[]>(() => [
    { accessorKey: 'title', header: 'Title' },
    { accessorKey: 'message', header: 'Message' },
    { id: 'status', accessorFn: item => item.readAt ? 'READ' : 'UNREAD', header: 'Status', filterFn: (row, _id, value) => value === 'all' || row.getValue('status') === value },
    { id: 'createdAt', accessorFn: item => new Date(item.createdAt).getTime(), header: 'Received' },
  ], []);
  const table = useReactTable({ data: items, columns, state: { sorting, globalFilter: search, columnFilters: [{ id: 'status', value: status }] }, onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(), getPaginationRowModel: getPaginationRowModel(), initialState: { pagination: { pageSize: 10 } } });
  async function markRead(id: string) {
    try {
      await api(`/operations/notifications/${id}/read`, { method: 'PATCH' });
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item
        )
      );
      window.dispatchEvent(new Event('notifications:changed'));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update notification');
    }
  }
  async function markAllRead() {
    try { await api('/operations/notifications/read-all', { method: 'PATCH' }); setItems(current => current.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }))); window.dispatchEvent(new Event('notifications:changed')); toast.success('All notifications marked as read'); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Unable to update notifications'); }
  }
  return (
    <>
      <PageHeader eyebrow="Workspace activity" title="Notifications" description="Stay up to date on approvals, supplier activity, and procurement workflow changes." actions={items.some(item => !item.readAt) ? <Button variant="outline" onClick={() => void markAllRead()}><CheckCheck size={15} />Mark all as read</Button> : undefined} />
      <Card className="divide-y divide-slate-100 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search notifications" className="bg-white pl-9" placeholder="Search title or message…" value={search} onChange={event => { setSearch(event.target.value); table.setPageIndex(0); }} /></label><Select value={status} onValueChange={value => { setStatus(value); table.setPageIndex(0); }}><SelectTrigger aria-label="Filter notifications by read status" className="w-full bg-white sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All notifications</SelectItem><SelectItem value="UNREAD">Unread</SelectItem><SelectItem value="READ">Read</SelectItem></SelectContent></Select><Select value={sorting[0]?.id === 'title' ? 'title' : sorting[0]?.desc ? 'newest' : 'oldest'} onValueChange={value => { setSorting(value === 'title' ? [{ id: 'title', desc: false }] : [{ id: 'createdAt', desc: value === 'newest' }]); table.setPageIndex(0); }}><SelectTrigger aria-label="Sort notifications" className="w-full bg-white sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem><SelectItem value="title">Title A–Z</SelectItem></SelectContent></Select><span className="text-xs text-slate-500">{table.getFilteredRowModel().rows.length} notifications</span></div>
        {loading ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading notifications">{[1, 2, 3].map(item => <div key={item} className="skeleton h-16" />)}</div>
        ) : error ? (
          <div role="alert" className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => { setLoading(true); setError(''); api<Notice[]>('/operations/notifications').then(setItems).catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load notifications')).finally(() => setLoading(false)); }}>Retry</Button></div>
        ) : items.length === 0 ? (
          <EmptyState icon={Bell} title="You are all caught up" description="New workflow updates and reminders will appear here." />
        ) : table.getFilteredRowModel().rows.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications match" description="Try a different search or read status." action={<Button type="button" variant="outline" size="sm" onClick={() => { setSearch(''); setStatus('all'); }}>Clear filters</Button>} />
        ) : (
          table.getRowModel().rows.map(({ original: item }) => (
            <article
              key={item.id}
              className={`flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5 ${item.readAt ? '' : 'bg-gradient-to-r from-teal-50/80 to-white'}`}
            >
              <div>
                <h2 className="font-semibold text-slate-900">{item.title}{!item.readAt && <span className="ml-2 inline-block h-2 w-2 rounded-full bg-teal-600 align-middle" aria-hidden="true" />}</h2>
                <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                <time className="mt-2 block text-xs text-slate-400">
                  {formatDateTime(item.createdAt)}
                </time>
              </div>
              {!item.readAt && (
                <Button type="button" variant="outline" size="sm" onClick={() => void markRead(item.id)}>Mark read</Button>
              )}
            </article>
          ))
        )}
        {!loading && !error && table.getFilteredRowModel().rows.length > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{table.getFilteredRowModel().rows.length} notifications · Page {table.getState().pagination.pageIndex + 1} of {Math.max(1, table.getPageCount())}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={!table.getCanPreviousPage()} onClick={() => table.previousPage()} /></PaginationItem><PaginationItem><PaginationNext disabled={!table.getCanNextPage()} onClick={() => table.nextPage()} /></PaginationItem></PaginationContent></Pagination></div>}
      </Card>
    </>
  );
}
