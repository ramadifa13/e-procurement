'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useFieldArray, useForm } from 'react-hook-form';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { LineItemEditor, type LineItemDraft } from '@/components/line-item-editor';
import { DateField } from '@/components/ui/date-field';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type Item = LineItemDraft;
type CatalogItem = { id: string; code: string; name: string; unit: string; categoryId: string };
type Values = { title: string; description: string; priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; dueAt: string; lines: Item[] };
type Requisition = { id: string; number: string; ownerId: string; categoryId: string | null; status: string; title: string; description: string | null; priority: Values['priority'] | null; dueAt: string | null; lines: (Item & { id: string })[] };
const editSchema = z.object({ title: z.string().trim().min(3, 'Title must contain at least 3 characters.').max(200), description: z.string().max(10000), priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']), dueAt: z.string(), lines: z.array(z.object({ catalogItemId: z.string().optional(), description: z.string().trim().min(1, 'Each requested item needs a specification.'), unit: z.string().trim().min(1), quantity: z.number().positive('Quantity must be greater than zero.'), unitPrice: z.number().nonnegative(), taxRate: z.number().min(0).max(100), discount: z.number().nonnegative() })).min(1, 'Add at least one requested item.') });

export default function EditRequisitionPage() {
  const { id } = useParams<{ id: string }>()!;
  const router = useRouter();
  const [record, setRecord] = useState<Requisition | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const { register, handleSubmit, control, watch, reset, setValue } = useForm<Values>({ defaultValues: { title: '', description: '', priority: 'NORMAL', dueAt: '', lines: [] } });
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });

  useEffect(() => {
    Promise.all([api<Requisition>(`/records/requisitions/${id}`), api<{ id: string; role: string }>('/operations/me'), api<CatalogItem[]>('/admin/items')])
      .then(([item, profile, catalogItems]) => {
        setRecord(item);
        setCatalog(catalogItems);
        setAuthorized(profile.role === 'SUPER_ADMIN' || (profile.role === 'REQUESTER' && item.ownerId === profile.id));
        reset({ title: item.title, description: item.description ?? '', priority: item.priority ?? 'NORMAL', dueAt: item.dueAt?.slice(0, 10) ?? '', lines: item.lines.map(line => ({ catalogItemId: catalogItems.some(entry => entry.id === line.catalogItemId) ? line.catalogItemId : undefined, description: line.description, unit: line.unit, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice), taxRate: Number(line.taxRate), discount: Number(line.discount) })) });
      }).catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load requisition'));
  }, [id, reset, retryKey]);

  const lines = watch('lines') ?? [];
  const total = lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitPrice || 0) * (1 + Number(line.taxRate || 0) / 100) - Number(line.discount || 0), 0);
  async function save(values: Values) {
    const parsed = editSchema.safeParse(values);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the requisition fields.'); return; }
    if (total <= 0) { setError('The total must be greater than zero.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/records/requisitions/${id}`, { method: 'PATCH', body: JSON.stringify({ ...parsed.data, dueAt: parsed.data.dueAt ? new Date(parsed.data.dueAt).toISOString() : undefined }) });
      toast.success('Requisition updated'); router.push(`/modules/requisitions/${id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update requisition'); }
    finally { setBusy(false); }
  }

  if (error && !record) return <LoadError title="Requisition could not load" message={error} backHref="/modules/requisitions" backLabel="Requisitions" onRetry={() => { setError(''); setRetryKey(value => value + 1); }} />;
  if (!record) return <div className="skeleton h-52" role="status" aria-label="Loading requisition" />;
  if (!authorized || !['DRAFT', 'REVISION_REQUIRED'].includes(record.status)) return <Card className="p-6 text-slate-700">This requisition is not editable. <Link className="text-teal-700 underline" href={`/modules/requisitions/${id}`}>View requisition</Link></Card>;

  return <>
    <Link href={`/modules/requisitions/${id}`} className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Back to requisition</Link>
    <PageHeader eyebrow={`${record.number} · ${record.status.replaceAll('_', ' ')}`} title="Edit requisition" description="Update the business need and estimated line items before resubmitting for approval." />
    <form onSubmit={handleSubmit(save)} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]"><div className="space-y-4">
      <Card className="space-y-5 p-5 sm:p-6"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-teal-50 text-sm font-bold text-teal-700">01</span><div><h2 className="font-semibold text-slate-900">Request details</h2><p className="text-xs text-slate-500">Core scope and requested delivery priority.</p></div></div>
        <FormField id="edit-requisition-title" label="Title" required><Input id="edit-requisition-title" {...register('title')} minLength={3} maxLength={200} required /></FormField><FormField id="edit-requisition-purpose" label="Specifications and purpose"><Textarea id="edit-requisition-purpose" {...register('description')} maxLength={10000} rows={4} /></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="edit-requisition-priority" label="Priority"><Select value={watch('priority')} onValueChange={value => setValue('priority', value as Values['priority'])}><SelectTrigger id="edit-requisition-priority"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="LOW">Low</SelectItem><SelectItem value="NORMAL">Normal</SelectItem><SelectItem value="HIGH">High</SelectItem><SelectItem value="URGENT">Urgent</SelectItem></SelectContent></Select></FormField><FormField id="edit-requisition-due" label="Required by"><DateField id="edit-requisition-due" {...register('dueAt')} /></FormField></div>
      </Card>
      <Card className="p-5 sm:p-6"><LineItemEditor lines={lines} catalog={catalog.filter(item => item.categoryId === record.categoryId)} catalogLabel="Catalog item (optional)" onAdd={() => append({ description: '', unit: 'PCS', quantity: 1, unitPrice: 0, taxRate: 0, discount: 0 })} onRemove={remove} onChange={(index, patch) => { const next = lines.map((line, lineIndex) => lineIndex === index ? { ...line, ...patch } : line) as LineItemDraft[]; setValue('lines', next, { shouldDirty: true, shouldValidate: true }); }} />
      </Card>
    </div><aside className="h-fit xl:sticky xl:top-24"><Card className="overflow-hidden"><div className="bg-gradient-to-br from-teal-700 to-cyan-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.15em] text-teal-100">Updated estimate</p><h2 className="mt-2 text-xl font-bold">{total.toLocaleString('id-ID')} IDR</h2></div><div className="space-y-3 p-5 text-sm"><div className="flex justify-between"><span className="text-slate-500">Line items</span><span className="font-medium">{fields.length}</span></div><div className="flex justify-between border-t border-slate-100 pt-3"><span className="text-slate-500">Previous request</span><span className="font-medium">{record.number}</span></div></div>{error && <Alert variant="destructive" className="mx-4 mb-2"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex flex-col gap-2 border-t border-slate-100 p-4"><Button type="submit" disabled={busy || total <= 0}>{busy ? 'Saving changes…' : 'Save requisition'}</Button><Button type="button" variant="ghost" asChild><Link href={`/modules/requisitions/${id}`}>Cancel</Link></Button></div></Card></aside></form>
  </>;
}
