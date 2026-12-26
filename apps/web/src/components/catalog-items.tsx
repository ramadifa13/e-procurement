'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';

export type CatalogItem = { id: string; code: string; name: string; kind: 'GOODS' | 'SERVICE'; unit: string; categoryId: string; active: boolean; category: { name: string } };
type Category = { id: string; name: string; kind: string };
type Draft = { id?: string; code: string; name: string; kind: 'GOODS' | 'SERVICE'; unit: string; categoryId: string; active: boolean };
const blank: Draft = { code: '', name: '', kind: 'GOODS', unit: 'PCS', categoryId: '', active: true };

export function CatalogItems({ items, categories, onChanged }: { items: CatalogItem[]; categories: Category[]; onChanged: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const matchingCategories = categories.filter(category => category.kind === draft?.kind);
  function set<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft(current => current ? { ...current, [key]: value } : null); }
  async function save() {
    if (!draft) return;
    setBusy(true);
    try {
      await api(draft.id ? `/admin/items/${draft.id}` : '/admin/items', { method: draft.id ? 'PATCH' : 'POST', body: JSON.stringify({ code: draft.code.trim().toUpperCase(), name: draft.name.trim(), kind: draft.kind, unit: draft.unit.trim(), categoryId: draft.categoryId, active: draft.active }) });
      toast.success(draft.id ? 'Catalog item updated' : 'Catalog item created');
      await onChanged(); setDraft(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to save catalog item'); }
    finally { setBusy(false); }
  }
  return <section className="card mt-6 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="text-lg font-semibold">Goods and services catalog</h2><p className="mt-1 text-sm text-slate-500">Maintain standard items for requisitions.</p></div><button type="button" className="btn text-sm" onClick={() => setDraft({ ...blank, categoryId: categories.find(category => category.kind === 'GOODS')?.id ?? '' })}>Add item</button></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Code', 'Name', 'Kind', 'Category', 'Unit', 'Status', 'Action'].map(label => <th className="p-4" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y">{items.length === 0 ? <tr><td colSpan={7} className="p-5 text-slate-500">No catalog items yet.</td></tr> : items.map(item => <tr key={item.id}><td className="p-4 font-medium">{item.code}</td><td className="p-4">{item.name}</td><td className="p-4">{item.kind}</td><td className="p-4">{item.category.name}</td><td className="p-4">{item.unit}</td><td className="p-4">{item.active ? 'Active' : 'Inactive'}</td><td className="p-4"><button type="button" className="text-teal-700 hover:underline" onClick={() => setDraft({ id: item.id, code: item.code, name: item.name, kind: item.kind, unit: item.unit, categoryId: item.categoryId, active: item.active })}>Edit</button></td></tr>)}</tbody></table></div>
    <ConfirmationDialog open={Boolean(draft)} title={draft?.id ? 'Edit catalog item' : 'Add catalog item'} description="The category kind must match the item kind. Changes are recorded in the audit history." confirmLabel="Save item" busy={busy} confirmDisabled={!draft || draft.code.trim().length < 2 || draft.name.trim().length < 2 || !draft.unit.trim() || !draft.categoryId} onCancel={() => setDraft(null)} onConfirm={() => void save()}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Code<input className="field mt-1" value={draft?.code ?? ''} onChange={event => set('code', event.target.value.toUpperCase())} maxLength={40} required /></label>
        <label className="text-sm font-medium">Name<input className="field mt-1" value={draft?.name ?? ''} onChange={event => set('name', event.target.value)} maxLength={200} required /></label>
        <label className="text-sm font-medium">Kind<select className="field mt-1" value={draft?.kind ?? 'GOODS'} onChange={event => setDraft(current => current ? { ...current, kind: event.target.value as Draft['kind'], categoryId: categories.find(category => category.kind === event.target.value)?.id ?? '' } : null)}><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></label>
        <label className="text-sm font-medium">Unit<input className="field mt-1" value={draft?.unit ?? ''} onChange={event => set('unit', event.target.value)} maxLength={30} required /></label>
        <label className="text-sm font-medium sm:col-span-2">Category<select className="field mt-1" value={draft?.categoryId ?? ''} onChange={event => set('categoryId', event.target.value)} required><option value="">Select category</option>{matchingCategories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><input type="checkbox" checked={draft?.active ?? true} onChange={event => set('active', event.target.checked)} />Active</label>
      </div>
    </ConfirmationDialog>
  </section>;
}
