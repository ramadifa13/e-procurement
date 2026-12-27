'use client';

import { Plus, Trash2 } from 'lucide-react';
import { Button } from './ui/button';
import { Combobox } from './ui/combobox';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';

export type LineItemDraft = {
  catalogItemId?: string;
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discount: number;
};
export type LineItemCatalogOption = { id: string; code: string; name: string; unit: string };

export function LineItemEditor({ lines, catalog, onAdd, onRemove, onChange, catalogLabel = 'Catalog item' }: {
  lines: LineItemDraft[];
  catalog: LineItemCatalogOption[];
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, updates: Partial<LineItemDraft>) => void;
  catalogLabel?: string;
}) {
  const money = (amount: number) => `${amount.toLocaleString('id-ID', { maximumFractionDigits: 2 })} IDR`;
  return <section className="space-y-4" aria-label="Requested line items">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold text-slate-900">Requested items</h3><p className="mt-1 text-xs text-slate-500">Search the catalog or describe a custom item. Estimated totals update as you edit.</p></div><Button type="button" variant="outline" size="sm" onClick={onAdd}><Plus className="h-4 w-4" />Add item</Button></div>
    {lines.map((line, index) => {
      const lineTotal = Number(line.quantity || 0) * Number(line.unitPrice || 0) * (1 + Number(line.taxRate || 0) / 100) - Number(line.discount || 0);
      return <div key={`${index}-${line.catalogItemId ?? 'custom'}`} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
        <div className="mb-4 flex items-center justify-between gap-3"><p className="text-xs font-bold uppercase tracking-[.14em] text-slate-400">Item {index + 1}</p><Button type="button" variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" disabled={lines.length <= 1} onClick={() => onRemove(index)}><Trash2 className="h-4 w-4" />Remove</Button></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <FormField id={`line-${index}-catalog`} label={catalogLabel} className="sm:col-span-2 xl:col-span-6"><Combobox id={`line-${index}-catalog`} options={catalog.map(item => ({ value: item.id, label: `${item.code} · ${item.name}` }))} value={line.catalogItemId ?? ''} onValueChange={value => { const item = catalog.find(entry => entry.id === value); onChange(index, item ? { catalogItemId: item.id, description: item.name, unit: item.unit } : { catalogItemId: undefined }); }} placeholder="Custom item or choose from catalog" searchPlaceholder="Search catalog…" emptyText="No matching catalog items." /></FormField>
          <FormField id={`line-${index}-description`} label="Specification" className="sm:col-span-2 xl:col-span-3" required><Input id={`line-${index}-description`} value={line.description} onChange={event => onChange(index, { description: event.target.value })} minLength={1} required placeholder="Describe the item or service" /></FormField>
          <FormField id={`line-${index}-unit`} label="Unit" required><Input id={`line-${index}-unit`} value={line.unit} onChange={event => onChange(index, { unit: event.target.value })} readOnly={Boolean(line.catalogItemId)} required /></FormField>
          <FormField id={`line-${index}-quantity`} label="Quantity" required><Input id={`line-${index}-quantity`} type="number" min="0.001" step="0.001" value={line.quantity} onChange={event => onChange(index, { quantity: Number(event.target.value) })} required /></FormField>
          <FormField id={`line-${index}-price`} label="Est. unit price" required><Input id={`line-${index}-price`} type="number" min="0" step="0.01" value={line.unitPrice} onChange={event => onChange(index, { unitPrice: Number(event.target.value) })} required /></FormField>
          <FormField id={`line-${index}-tax`} label="Tax %" required><Input id={`line-${index}-tax`} type="number" min="0" max="100" step="0.01" value={line.taxRate} onChange={event => onChange(index, { taxRate: Number(event.target.value) })} required /></FormField>
          <FormField id={`line-${index}-discount`} label="Discount" required><Input id={`line-${index}-discount`} type="number" min="0" step="0.01" value={line.discount} onChange={event => onChange(index, { discount: Number(event.target.value) })} required /></FormField>
        </div>
        <div className="mt-4 flex justify-end border-t border-slate-200 pt-3 text-sm"><span className="mr-2 text-slate-500">Estimated line total</span><strong className="tabular-nums text-slate-900">{money(lineTotal)}</strong></div>
      </div>;
    })}
  </section>;
}
