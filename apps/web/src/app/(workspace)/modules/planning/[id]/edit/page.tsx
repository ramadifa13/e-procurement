'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';

type Plan = { id: string; title: string; description: string | null; amount: string | null; startsAt: string | null; dueAt: string | null; status: string };
const dateValue = (value: string | null) => value ? value.slice(0, 10) : '';

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>()!;
  const router = useRouter();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api<Plan>(`/records/planning/${id}`), api<{ role: string }>('/operations/me')])
      .then(([item, profile]) => { setPlan(item); setAuthorized(['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role)); })
      .catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load plan'));
  }, [id]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const amount = Number(values.get('amount'));
    const startsAt = String(values.get('startsAt'));
    const dueAt = String(values.get('dueAt'));
    if (amount <= 0 || !startsAt || !dueAt || startsAt >= dueAt) { setError('Enter a positive estimate and a completion date after the start date.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/records/planning/${id}`, { method: 'PATCH', body: JSON.stringify({
        title: String(values.get('title')).trim(),
        description: String(values.get('description')).trim(),
        amount,
        startsAt: new Date(startsAt).toISOString(),
        dueAt: new Date(dueAt).toISOString(),
      }) });
      toast.success('Plan updated');
      router.push(`/modules/planning/${id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update plan'); }
    finally { setBusy(false); }
  }

  if (error && !plan) return <p className="card p-6 text-red-700" role="alert">{error}</p>;
  if (!plan) return <div className="card h-52 animate-pulse bg-slate-100" role="status" aria-label="Loading plan" />;
  if (!authorized || !['DRAFT', 'REVISION_REQUIRED'].includes(plan.status)) return <p className="card p-6 text-slate-700">This plan is not editable. <Link className="text-teal-700 underline" href={`/modules/planning/${id}`}>View plan</Link></p>;

  return <>
    <Link href={`/modules/planning/${id}`} className="text-sm text-teal-700">← Back to plan</Link>
    <h1 className="mb-6 mt-4 text-3xl font-bold">Edit procurement plan</h1>
    <form onSubmit={event => void save(event)} className="card max-w-3xl space-y-5 p-6">
      <label className="block text-sm font-medium">Title<input className="field mt-1" name="title" defaultValue={plan.title} minLength={3} maxLength={200} required /></label>
      <label className="block text-sm font-medium">Description<textarea className="field mt-1" name="description" defaultValue={plan.description ?? ''} maxLength={10000} /></label>
      <label className="block text-sm font-medium">Estimated value (IDR)<input className="field mt-1" name="amount" type="number" min="0.01" step="0.01" defaultValue={plan.amount ?? ''} required /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">Planned start<input className="field mt-1" name="startsAt" type="date" defaultValue={dateValue(plan.startsAt)} required /></label>
        <label className="block text-sm font-medium">Planned completion<input className="field mt-1" name="dueAt" type="date" defaultValue={dateValue(plan.dueAt)} required /></label>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex justify-end gap-3 border-t pt-5"><Link className="btn-secondary" href={`/modules/planning/${id}`}>Cancel</Link><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  </>;
}
