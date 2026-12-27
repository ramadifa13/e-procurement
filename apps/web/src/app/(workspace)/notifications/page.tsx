'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Bell, CheckCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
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
  useEffect(() => {
    api<Notice[]>('/operations/notifications')
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load notifications'))
      .finally(() => setLoading(false));
  }, []);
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
        {loading ? (
          <div className="space-y-3 p-4" role="status" aria-label="Loading notifications">{[1, 2, 3].map(item => <div key={item} className="skeleton h-16" />)}</div>
        ) : error ? (
          <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
            {error}
          </div>
        ) : items.length === 0 ? (
          <EmptyState icon={Bell} title="You are all caught up" description="New workflow updates and reminders will appear here." />
        ) : (
          items.map((item) => (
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
      </Card>
    </>
  );
}
