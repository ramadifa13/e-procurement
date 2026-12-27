'use client';
import { useEffect, useState } from 'react';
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
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [querySearch, setQuerySearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  useEffect(() => { const timeout = window.setTimeout(() => setQuerySearch(search), 250); return () => window.clearTimeout(timeout); }, [search]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: '10', search: querySearch, status, sort });
    void api<{ items: Notice[]; total: number; unreadCount: number }>(`/operations/notifications?${params}`)
      .then(result => { if (active) { setItems(result.items); setTotal(result.total); setUnreadCount(result.unreadCount); if (page > 1 && result.items.length === 0) setPage(Math.max(1, Math.ceil(result.total / 10))); } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : 'Unable to load notifications'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, querySearch, status, sort, retryKey]);
  async function markRead(id: string) {
    try {
      await api(`/operations/notifications/${id}/read`, { method: 'PATCH' });
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, readAt: new Date().toISOString() } : item
        )
      );
      setUnreadCount(current => Math.max(0, current - 1));
      window.dispatchEvent(new Event('notifications:changed'));
      setRetryKey(value => value + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update notification');
    }
  }
  async function markAllRead() {
    try { await api('/operations/notifications/read-all', { method: 'PATCH' }); setItems(current => current.map(item => ({ ...item, readAt: item.readAt ?? new Date().toISOString() }))); setUnreadCount(0); window.dispatchEvent(new Event('notifications:changed')); setRetryKey(value => value + 1); toast.success('All notifications marked as read'); }
    catch (err) { toast.error(err instanceof Error ? err.message : 'Unable to update notifications'); }
  }
  return (
    <>
      <PageHeader eyebrow="Workspace activity" title="Notifications" description="Stay up to date on approvals, supplier activity, and procurement workflow changes." actions={unreadCount > 0 ? <Button variant="outline" onClick={() => void markAllRead()}><CheckCheck size={15} />Mark all as read</Button> : undefined} />
      <Card className="divide-y divide-slate-100 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4">
          <label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input aria-label="Search notifications" className="bg-white pl-9" placeholder="Search title or message…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label>
          <Select value={status} onValueChange={value => { setStatus(value); setPage(1); }}><SelectTrigger aria-label="Filter notifications by read status" className="w-full bg-white sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All notifications</SelectItem><SelectItem value="UNREAD">Unread</SelectItem><SelectItem value="READ">Read</SelectItem></SelectContent></Select>
          <Select value={sort} onValueChange={value => { setSort(value); setPage(1); }}><SelectTrigger aria-label="Sort notifications" className="w-full bg-white sm:w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="newest">Newest first</SelectItem><SelectItem value="oldest">Oldest first</SelectItem><SelectItem value="title">Title A–Z</SelectItem></SelectContent></Select>
          <span className="text-xs text-slate-500">{total} notifications</span>
        </div>
        {loading ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading notifications">{[1, 2, 3].map(item => <div key={item} className="skeleton h-16" />)}</div>
        ) : error ? (
          <div role="alert" className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => setRetryKey(value => value + 1)}>Retry</Button></div>
        ) : items.length === 0 && !search && status === 'all' ? (
          <EmptyState icon={Bell} title="You are all caught up" description="New workflow updates and reminders will appear here." />
        ) : items.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications match" description="Try a different search or read status." action={<Button type="button" variant="outline" size="sm" onClick={() => { setSearch(''); setStatus('all'); setPage(1); }}>Clear filters</Button>} />
        ) : (
          items.map(item => (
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
        {!loading && !error && total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 p-3 text-xs text-slate-500 sm:p-4 sm:text-sm"><span>{total} notifications · Page {page} of {Math.max(1, Math.ceil(total / 10))}</span><Pagination className="mx-0 w-auto"><PaginationContent><PaginationItem><PaginationPrevious disabled={page <= 1} onClick={() => setPage(value => value - 1)} /></PaginationItem><PaginationItem><PaginationNext disabled={page * 10 >= total} onClick={() => setPage(value => value + 1)} /></PaginationItem></PaginationContent></Pagination></div>}
      </Card>
    </>
  );
}
