'use client';
import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
type Certificate = { number: string; note: string | null; issuedAt: string };
export function BastPanel({ orderId }: { orderId: string }) {
  const [role, setRole] = useState(''); const [certificate, setCertificate] = useState<Certificate | null>(null); const [open, setOpen] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => { void Promise.all([api<{ role: string }>('/operations/me'), api<Certificate | null>(`/fulfillment/orders/${orderId}/bast`)]).then(([profile, result]) => { setRole(profile.role); setCertificate(result); }).catch(e => setError(e.message)); }, [orderId]);
  if (!['WAREHOUSE', 'PROCUREMENT_MANAGER', 'SUPER_ADMIN'].includes(role)) return null;
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setBusy(true); try { const note = String(new FormData(event.currentTarget).get('note') || ''); const result = await api<Certificate>(`/fulfillment/orders/${orderId}/bast`, { method: 'POST', body: JSON.stringify({ note: note || undefined }) }); setCertificate(result); setOpen(false); toast.success('BAST issued'); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to issue BAST'); } finally { setBusy(false); } }
  return <section className="card mt-6 p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">BAST</h2><p className="mt-1 text-sm text-slate-500">Berita Acara Serah Terima is available after all ordered quantities are accepted.</p></div>{certificate ? <span className="rounded-full bg-teal-50 px-3 py-1 text-sm text-teal-700">{certificate.number}</span> : <button className="btn" type="button" onClick={() => setOpen(value => !value)}>{open ? 'Close' : 'Issue BAST'}</button>}</div>{certificate && <p className="mt-3 text-sm text-slate-600">Issued {formatDateTime(certificate.issuedAt)}{certificate.note ? ` · ${certificate.note}` : ''}</p>}{open && <form onSubmit={submit} className="mt-4 space-y-3"><label className="block text-sm font-medium">Note<textarea className="field mt-1" name="note" maxLength={2000} /></label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<button className="btn" disabled={busy}>{busy ? 'Issuing…' : 'Issue BAST'}</button></form>}{error && !open && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}</section>;
}
