'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { Checkbox } from './ui/checkbox';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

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
  return <Card className="mt-6 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Goods and services catalog</h2><p className="mt-1 text-sm text-slate-500">Maintain standard items for requisitions.</p></div><Button type="button" size="sm" onClick={() => setDraft({ ...blank, categoryId: categories.find(category => category.kind === 'GOODS')?.id ?? '' })}>Add item</Button></div>
    <div className="overflow-x-auto"><Table className="min-w-[650px]"><TableHeader><TableRow>{['Code', 'Name', 'Kind', 'Category', 'Unit', 'Status', 'Action'].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{items.length === 0 ? <TableRow><TableCell colSpan={7} className="text-slate-500">No catalog items yet.</TableCell></TableRow> : items.map(item => <TableRow key={item.id}><TableCell className="font-medium">{item.code}</TableCell><TableCell>{item.name}</TableCell><TableCell><Badge variant="outline">{item.kind}</Badge></TableCell><TableCell>{item.category.name}</TableCell><TableCell>{item.unit}</TableCell><TableCell><Badge variant={item.active ? 'success' : 'secondary'}>{item.active ? 'Active' : 'Inactive'}</Badge></TableCell><TableCell><Button type="button" variant="outline" size="sm" onClick={() => setDraft({ id: item.id, code: item.code, name: item.name, kind: item.kind, unit: item.unit, categoryId: item.categoryId, active: item.active })}>Edit</Button></TableCell></TableRow>)}</TableBody></Table></div>
    <ConfirmationDialog open={Boolean(draft)} title={draft?.id ? 'Edit catalog item' : 'Add catalog item'} description="The category kind must match the item kind. Changes are recorded in the audit history." confirmLabel="Save item" busy={busy} confirmDisabled={!draft || draft.code.trim().length < 2 || draft.name.trim().length < 2 || !draft.unit.trim() || !draft.categoryId} onCancel={() => setDraft(null)} onConfirm={() => void save()}>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <FormField id="catalog-code" label="Code" required><Input id="catalog-code" value={draft?.code ?? ''} onChange={event => set('code', event.target.value.toUpperCase())} maxLength={40} required /></FormField>
        <FormField id="catalog-name" label="Name" required><Input id="catalog-name" value={draft?.name ?? ''} onChange={event => set('name', event.target.value)} maxLength={200} required /></FormField>
        <FormField id="catalog-kind" label="Kind" required><Select value={draft?.kind ?? 'GOODS'} onValueChange={value => setDraft(current => current ? { ...current, kind: value as Draft['kind'], categoryId: categories.find(category => category.kind === value)?.id ?? '' } : null)}><SelectTrigger id="catalog-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="GOODS">Goods</SelectItem><SelectItem value="SERVICE">Service</SelectItem></SelectContent></Select></FormField>
        <FormField id="catalog-unit" label="Unit" required><Input id="catalog-unit" value={draft?.unit ?? ''} onChange={event => set('unit', event.target.value)} maxLength={30} required /></FormField>
        <FormField id="catalog-category" className="sm:col-span-2" label="Category" required><Select value={draft?.categoryId || 'none'} onValueChange={value => set('categoryId', value === 'none' ? '' : value)} required><SelectTrigger id="catalog-category"><SelectValue placeholder="Select category" /></SelectTrigger><SelectContent><SelectItem value="none">Select category</SelectItem>{matchingCategories.map(category => <SelectItem key={category.id} value={category.id}>{category.name}</SelectItem>)}</SelectContent></Select></FormField>
        <label className="flex items-center gap-2 text-sm font-medium sm:col-span-2"><Checkbox checked={draft?.active ?? true} onCheckedChange={checked => set('active', checked === true)} />Active</label>
      </div>
    </ConfirmationDialog>
  </Card>;
}
