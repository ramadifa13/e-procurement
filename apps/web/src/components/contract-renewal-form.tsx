'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

export function ContractRenewalForm({ contractId, currentDueAt, onRenewed }: { contractId: string; currentDueAt: string | null; onRenewed?: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [role, setRole] = useState('');
  useEffect(() => { void api<{ role: string }>('/operations/me').then(profile => setRole(profile.role)); }, []);
  if (!['LEGAL', 'SUPER_ADMIN'].includes(role)) return null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const startsAt = String(data.get('startsAt'));
    const dueAt = String(data.get('dueAt'));
    if (currentDueAt && new Date(startsAt) <= new Date(currentDueAt)) { setError('Renewal must start after the current contract end date.'); return; }
    if (new Date(dueAt) <= new Date(startsAt)) { setError('The renewal end date must be after its start date.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/contracts/${contractId}/renew`, { method: 'POST', body: JSON.stringify({ title: String(data.get('title')), description: String(data.get('description') || ''), startsAt: new Date(startsAt).toISOString(), dueAt: new Date(dueAt).toISOString() }) });
      toast.success('Contract renewal created'); setOpen(false); onRenewed?.();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to renew contract'); } finally { setBusy(false); }
  }
  return <section className="card mt-6 p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Renewal</h2><p className="mt-1 text-sm text-slate-500">Create a successor contract while preserving the current contract history.</p></div><button className="btn" type="button" onClick={() => setOpen(value => !value)}>{open ? 'Close renewal form' : 'Start renewal'}</button></div>{open && <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium sm:col-span-2">Title<input className="field mt-1" name="title" minLength={3} required placeholder="Renewed service contract" /></label><label className="text-sm font-medium sm:col-span-2">Description<textarea className="field mt-1" name="description" maxLength={10000} /></label><label className="text-sm font-medium">New start date<input className="field mt-1" type="date" name="startsAt" required /></label><label className="text-sm font-medium">New end date<input className="field mt-1" type="date" name="dueAt" required /></label>{error && <p role="alert" className="sm:col-span-2 text-sm text-red-700">{error}</p>}<div className="flex justify-end sm:col-span-2"><button className="btn" disabled={busy}>{busy ? 'Creating…' : 'Create renewal'}</button></div></form>}</section>;
}
