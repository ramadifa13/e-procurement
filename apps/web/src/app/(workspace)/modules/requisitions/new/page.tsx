'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { api, apiAllRecordPages } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LineItemEditor, type LineItemDraft } from '@/components/line-item-editor';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type Plan = { id: string; number: string; title: string; amount: string | null; status: string; categoryId: string | null };
type CatalogItem = { id: string; code: string; name: string; unit: string; categoryId: string };
type Item = LineItemDraft;
type Values = { title: string; description: string; parentId: string; priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; dueAt: string; lines: Item[] };
const requisitionSchema = z.object({
  title: z.string().trim().min(3, 'Title must contain at least 3 characters.').max(200),
  description: z.string().max(10000),
  parentId: z.string().uuid('Select an approved procurement plan.'),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']),
  dueAt: z.string(),
  lines: z.array(z.object({ catalogItemId: z.string().optional(), description: z.string().trim().min(1, 'Each item needs a specification.'), unit: z.string().trim().min(1), quantity: z.number().positive('Quantity must be greater than zero.'), unitPrice: z.number().nonnegative(), taxRate: z.number().min(0).max(100), discount: z.number().nonnegative() })).min(1, 'Add at least one requested item.'),
});

export default function NewRequisitionPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  const { register, handleSubmit, control, watch, setValue } = useForm<Values>({ defaultValues: { title: '', description: '', parentId: '', priority: 'NORMAL', dueAt: '', lines: [{ description: '', unit: 'PCS', quantity: 1, unitPrice: 0, taxRate: 0, discount: 0 }] } });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  useEffect(() => { let active = true; const controller = new AbortController(); setLoading(true); void Promise.all([apiAllRecordPages<Plan>('/records/planning?status=APPROVED', controller.signal), api<CatalogItem[]>('/admin/items')]).then(([result, items]) => { if (active) { setPlans(result); setCatalog(items); setLoadError(''); } }).catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load procurement options'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; controller.abort(); }; }, [retryKey]);
  const lines = watch('lines');
  const total = lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitPrice || 0) * (1 + Number(line.taxRate || 0) / 100) - Number(line.discount || 0), 0);
  const selectedPlan = plans.find((plan) => plan.id === watch('parentId'));
  const eligibleCatalog = catalog.filter((item) => !selectedPlan?.categoryId || item.categoryId === selectedPlan.categoryId);
  async function submit(values: Values) {
    const parsed = requisitionSchema.safeParse(values);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the form fields.'); return; }
    setBusy(true); setError('');
    try {
      const record = await api<{ id: string }>('/records/requisitions', { method: 'POST', body: JSON.stringify({ ...parsed.data, amount: total, dueAt: values.dueAt ? new Date(values.dueAt).toISOString() : undefined }) });
      toast.success('Requisition created'); window.location.assign(`/modules/requisitions/${record.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create requisition'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading approved plans"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Procurement options could not load" message={loadError} backHref="/modules/requisitions" backLabel="Requisitions" onRetry={() => setRetryKey(value => value + 1)} />;
  if (plans.length === 0) return <Card><EmptyState title="No approved plans available" description="An approved procurement plan is required before creating a requisition." action={<Button asChild variant="outline"><Link href="/modules/requisitions">Back to requisitions</Link></Button>} /></Card>;
  return <>
    <Link href="/modules/requisitions" className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-teal-800">← Requisitions</Link>
    <PageHeader eyebrow="Procurement request" title="New purchase requisition" description="Describe what your team needs, add estimated line items, and route the request for approval." />
    <form onSubmit={handleSubmit(submit)} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(17rem,21rem)]">
      <div className="space-y-4">
        <Card className="space-y-5 p-5 sm:p-6">
          <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-700">01</span><div><h2 className="font-semibold text-slate-900">Request details</h2><p className="text-xs text-slate-500">Choose the approved plan and explain the purpose.</p></div></div>
          <FormField id="approved-plan" label="Approved procurement plan" required><Select value={watch('parentId') || undefined} onValueChange={(value) => setValue('parentId', value, { shouldValidate: true })}><SelectTrigger id="approved-plan"><SelectValue placeholder="Choose a procurement plan" /></SelectTrigger><SelectContent>{plans.map((plan) => <SelectItem key={plan.id} value={plan.id}>{plan.number} · {plan.title} · {Number(plan.amount ?? 0).toLocaleString('id-ID')} IDR</SelectItem>)}</SelectContent></Select></FormField>
          <FormField id="request-title" label="Request title" required><Input id="request-title" {...register('title')} minLength={3} maxLength={200} placeholder="Example: Workstation equipment for finance team" /></FormField>
          <FormField id="request-description" label="Specifications and purpose" hint="Add context that helps approvers and procurement understand this request."><Textarea id="request-description" {...register('description')} maxLength={10000} rows={4} placeholder="What is needed, why it is needed, and any constraints…" /></FormField>
          <div className="grid gap-4 sm:grid-cols-2"><FormField id="request-priority" label="Priority"><Select value={watch('priority')} onValueChange={(value) => setValue('priority', value as Values['priority'])}><SelectTrigger id="request-priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="LOW">Low</SelectItem><SelectItem value="NORMAL">Normal</SelectItem><SelectItem value="HIGH">High</SelectItem><SelectItem value="URGENT">Urgent</SelectItem></SelectContent></Select></FormField><FormField id="request-due-date" label="Required by"><DateField id="request-due-date" {...register('dueAt')} /></FormField></div>
        </Card>
        <Card className="p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-50 text-sm font-bold text-indigo-700">02</span><div><h2 className="font-semibold text-slate-900">Requested items</h2><p className="text-xs text-slate-500">Add specifications and estimated costs.</p></div></div>
          <LineItemEditor lines={lines} catalog={eligibleCatalog} onAdd={() => append({ description: '', unit: 'PCS', quantity: 1, unitPrice: 0, taxRate: 0, discount: 0 })} onRemove={remove} onChange={(index, patch) => { const next = lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line) as LineItemDraft[]; setValue('lines', next, { shouldDirty: true, shouldValidate: true }); }} />
          <div className="mt-5 flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3"><span className="text-sm font-medium text-slate-500">Estimated total</span><strong className="text-lg text-slate-950">{total.toLocaleString('id-ID')} IDR</strong></div>
        </Card>
      </div>
      <aside className="h-fit xl:sticky xl:top-24"><Card className="overflow-hidden"><div className="bg-gradient-to-br from-teal-700 via-teal-700 to-cyan-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.16em] text-teal-100">Review before submit</p><h2 className="mt-2 text-lg font-semibold">Request summary</h2><p className="mt-1 text-sm text-teal-50/80">This request will enter the configured approval workflow.</p></div><div className="space-y-4 p-5 text-sm"><div><p className="text-xs text-slate-400">Procurement plan</p><p className="mt-1 font-medium text-slate-800">{selectedPlan ? `${selectedPlan.number} · ${selectedPlan.title}` : 'Select a plan'}</p></div><div className="flex justify-between border-t border-slate-100 pt-3"><span className="text-slate-500">Line items</span><span className="font-medium">{fields.length}</span></div><div className="flex justify-between border-t border-slate-100 pt-3"><span className="text-slate-500">Priority</span><span className="font-medium">{watch('priority')}</span></div><div className="flex justify-between border-t border-slate-100 pt-3"><span className="text-slate-500">Estimated total</span><span className="font-semibold text-slate-900">{total.toLocaleString('id-ID')} IDR</span></div></div>{error && <p role="alert" className="mx-5 mb-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}<div className="flex flex-col gap-2 border-t border-slate-100 p-4"><Button type="submit" disabled={busy || plans.length === 0 || total <= 0}>{busy ? 'Saving request…' : 'Create requisition'}</Button><Button type="button" variant="ghost" asChild><Link href="/modules/requisitions">Cancel</Link></Button></div></Card></aside>
    </form>
  </>;
}
