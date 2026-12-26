'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useFieldArray, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { api } from '@/lib/api';

type Item = { catalogItemId?: string; description: string; unit: string; quantity: number; unitPrice: number; taxRate: number; discount: number };
type CatalogItem = { id: string; code: string; name: string; unit: string; categoryId: string };
type Values = { title: string; description: string; priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'; dueAt: string; lines: Item[] };
type Requisition = { id: string; number: string; ownerId: string; categoryId: string | null; status: string; title: string; description: string | null; priority: Values['priority'] | null; dueAt: string | null; lines: (Item & { id: string })[] };

export default function EditRequisitionPage() {
  const { id } = useParams<{ id: string }>()!;
  const router = useRouter();
  const [record, setRecord] = useState<Requisition | null>(null);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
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
  }, [id, reset]);

  const lines = watch('lines') ?? [];
  const total = lines.reduce((sum, line) => sum + Number(line.quantity || 0) * Number(line.unitPrice || 0) * (1 + Number(line.taxRate || 0) / 100) - Number(line.discount || 0), 0);
  async function save(values: Values) {
    if (!values.lines.length || total <= 0) { setError('Add at least one item with a positive total.'); return; }
    setBusy(true); setError('');
    try {
      await api(`/records/requisitions/${id}`, { method: 'PATCH', body: JSON.stringify({ ...values, dueAt: values.dueAt ? new Date(values.dueAt).toISOString() : undefined }) });
      toast.success('Requisition updated'); router.push(`/modules/requisitions/${id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update requisition'); }
    finally { setBusy(false); }
  }

  if (error && !record) return <p role="alert" className="card p-6 text-red-700">{error}</p>;
  if (!record) return <div className="card h-52 animate-pulse bg-slate-100" role="status" aria-label="Loading requisition" />;
  if (!authorized || !['DRAFT', 'REVISION_REQUIRED'].includes(record.status)) return <p className="card p-6 text-slate-700">This requisition is not editable. <Link className="text-teal-700 underline" href={`/modules/requisitions/${id}`}>View requisition</Link></p>;

  return <>
    <Link href={`/modules/requisitions/${id}`} className="text-sm text-teal-700">← Back to requisition</Link>
    <h1 className="mb-6 mt-4 text-3xl font-bold">Edit {record.number}</h1>
    <form onSubmit={handleSubmit(save)} className="space-y-6">
      <section className="card max-w-4xl space-y-4 p-6">
        <label className="block text-sm font-medium">Title<input className="field mt-1" {...register('title')} minLength={3} maxLength={200} required /></label>
        <label className="block text-sm font-medium">Specifications and purpose<textarea className="field mt-1" {...register('description')} maxLength={10000} /></label>
        <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Priority<select className="field mt-1" {...register('priority')}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></select></label><label className="text-sm font-medium">Required by<input className="field mt-1" type="date" {...register('dueAt')} /></label></div>
      </section>
      <section className="card max-w-4xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Requested items</h2><button type="button" className="btn-secondary" onClick={() => append({ description: '', unit: 'PCS', quantity: 1, unitPrice: 0, taxRate: 0, discount: 0 })}>Add item</button></div>
        <div className="mt-5 space-y-4">{fields.map((field, index) => <div className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2 lg:grid-cols-6" key={field.id}>
          <label className="text-xs font-medium lg:col-span-6">Catalog item (optional)<select className="field mt-1" value={lines[index]?.catalogItemId ?? ''} onChange={event => { const item = catalog.find(entry => entry.id === event.target.value); setValue(`lines.${index}.catalogItemId`, item?.id || undefined); if (item) { setValue(`lines.${index}.description`, item.name); setValue(`lines.${index}.unit`, item.unit); } }}><option value="">Custom item</option>{catalog.filter(item => item.categoryId === record.categoryId).map(item => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}</select></label>
          <label className="text-xs font-medium lg:col-span-2">Specification<input className="field mt-1" {...register(`lines.${index}.description`)} required /></label>
          <label className="text-xs font-medium">Unit<input className="field mt-1" {...register(`lines.${index}.unit`)} readOnly={Boolean(lines[index]?.catalogItemId)} required /></label>
          <label className="text-xs font-medium">Quantity<input className="field mt-1" type="number" min="0.001" step="0.001" {...register(`lines.${index}.quantity`, { valueAsNumber: true })} required /></label>
          <label className="text-xs font-medium">Unit price<input className="field mt-1" type="number" min="0" step="0.01" {...register(`lines.${index}.unitPrice`, { valueAsNumber: true })} required /></label>
          <label className="text-xs font-medium">Tax %<input className="field mt-1" type="number" min="0" max="100" step="0.01" {...register(`lines.${index}.taxRate`, { valueAsNumber: true })} required /></label>
          <label className="text-xs font-medium">Discount<input className="field mt-1" type="number" min="0" step="0.01" {...register(`lines.${index}.discount`, { valueAsNumber: true })} required /></label>
          <button type="button" className="self-end rounded-lg border border-red-200 px-3 py-2 text-sm text-red-700" onClick={() => remove(index)}>Remove</button>
        </div>)}</div>
        <p className="mt-5 border-t pt-5 text-right font-semibold">Revised total: {total.toLocaleString('id-ID')} IDR</p>
      </section>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex max-w-4xl justify-end gap-3"><Link href={`/modules/requisitions/${id}`} className="btn-secondary">Cancel</Link><button className="btn" disabled={busy || total <= 0}>{busy ? 'Saving…' : 'Save changes'}</button></div>
    </form>
  </>;
}
