'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateField } from '@/components/ui/date-field';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Textarea } from '@/components/ui/textarea';

type Plan = { id: string; title: string; description: string | null; amount: string | null; startsAt: string | null; dueAt: string | null; status: string };
const dateValue = (value: string | null) => value ? value.slice(0, 10) : '';

export default function EditPlanPage() {
  const { id } = useParams<{ id: string }>()!;
  const router = useRouter();
  const [plan, setPlan] = useState<Plan | null>(null);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    Promise.all([api<Plan>(`/records/planning/${id}`), api<{ role: string }>('/operations/me')])
      .then(([item, profile]) => { setPlan(item); setAuthorized(['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role)); })
      .catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load plan'));
  }, [id, retryKey]);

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

  if (error && !plan) return <LoadError title="Plan could not load" message={error} backHref="/modules/planning" backLabel="Planning" onRetry={() => { setError(''); setRetryKey(value => value + 1); }} />;
  if (!plan) return <div className="skeleton h-52" role="status" aria-label="Loading plan" />;
  if (!authorized || !['DRAFT', 'REVISION_REQUIRED'].includes(plan.status)) return <Card className="p-6 text-slate-700">This plan is not editable. <Link className="text-teal-700 underline" href={`/modules/planning/${id}`}>View plan</Link></Card>;

  return <>
    <Link href={`/modules/planning/${id}`} className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Back to plan</Link>
    <PageHeader eyebrow={plan.status.replaceAll('_', ' ')} title="Edit procurement plan" description="Update the schedule, estimate, and scope before submitting the plan again." />
    <form onSubmit={event => void save(event)} className="max-w-3xl">
      <Card className="space-y-5 p-5 sm:p-6">
      <FormField id="edit-plan-title" label="Title" required><Input id="edit-plan-title" name="title" defaultValue={plan.title} minLength={3} maxLength={200} required /></FormField>
      <FormField id="edit-plan-description" label="Description"><Textarea id="edit-plan-description" name="description" defaultValue={plan.description ?? ''} maxLength={10000} rows={4} /></FormField>
      <FormField id="edit-plan-amount" label="Estimated value (IDR)" required><Input id="edit-plan-amount" name="amount" type="number" min="0.01" step="0.01" defaultValue={plan.amount ?? ''} required /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="edit-plan-start" label="Planned start" required><DateField id="edit-plan-start" name="startsAt" defaultValue={dateValue(plan.startsAt)} required /></FormField>
        <FormField id="edit-plan-due" label="Planned completion" required><DateField id="edit-plan-due" name="dueAt" defaultValue={dateValue(plan.dueAt)} min={dateValue(plan.startsAt)} required /></FormField>
      </div>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <div className="flex justify-end gap-3 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href={`/modules/planning/${id}`}>Cancel</Link></Button><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button></div>
      </Card>
    </form>
  </>;
}
