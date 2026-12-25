'use client';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
type Notice = { id: string; title: string; message: string; readAt: string | null; createdAt: string };
export default function NotificationsPage() {
  const [items, setItems] = useState<Notice[]>([]); const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { api<Notice[]>('/operations/notifications').then(setItems).catch(e => setError(e.message)).finally(() => setLoading(false)); }, []);
  async function markRead(id: string) { try { await api(`/operations/notifications/${id}/read`, { method: 'PATCH' }); setItems(items.map(item => item.id === id ? { ...item, readAt: new Date().toISOString() } : item)); } catch (err) { toast.error(err instanceof Error ? err.message : 'Unable to update notification'); } }
  return <><h1 className="mb-8 text-3xl font-bold">Notifications</h1><section className="card divide-y">{loading ? <div className="p-8 text-slate-500">Loading…</div> : error ? <div role="alert" className="p-8 text-red-600">{error}</div> : items.length === 0 ? <div className="p-8 text-center text-slate-500">No notifications.</div> : items.map(item => <article key={item.id} className={`flex flex-wrap items-start justify-between gap-4 p-5 ${item.readAt ? '' : 'bg-teal-50/50'}`}><div><h2 className="font-semibold">{item.title}</h2><p className="mt-1 text-sm text-slate-600">{item.message}</p><time className="mt-2 block text-xs text-slate-400">{new Date(item.createdAt).toLocaleString('id-ID')}</time></div>{!item.readAt && <button onClick={() => markRead(item.id)} className="rounded-lg border bg-white px-3 py-1.5 text-sm">Mark read</button>}</article>)}</section></>;
}
