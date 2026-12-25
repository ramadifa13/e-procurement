'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';

export type ManagedBudget = { id: string; year: number; source: string; allocation: string; committed: string; spent: string; division: { name: string } };

export function BudgetManagement({ budgets, onChanged }: { budgets: ManagedBudget[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<ManagedBudget | null>(null);
  const [allocation, setAllocation] = useState('');
  const [busy, setBusy] = useState(false);
  const format = (value: string | number) => Number(value).toLocaleString('id-ID');
  async function save() {
    if (!editing || !allocation.trim() || !Number.isFinite(Number(allocation)) || Number(allocation) < 0) return;
    setBusy(true);
    try {
      await api(`/admin/budgets/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ allocation: Number(allocation) }) });
      toast.success('Budget allocation updated'); await onChanged(); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update budget'); }
    finally { setBusy(false); }
  }
  return <section className="card mt-6 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="text-lg font-semibold">Budgets</h2><p className="mt-1 text-sm text-slate-500">Allocation, commitments, and paid realization by division.</p></div><Link href="/admin/budgets/new" className="btn text-sm">Add budget</Link></div><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Division / source', 'Year', 'Allocation', 'Committed', 'Spent', 'Action'].map(label => <th className="p-4 font-medium" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y">{budgets.length === 0 ? <tr><td colSpan={6} className="p-5 text-slate-500">No budgets configured.</td></tr> : budgets.map(item => <tr key={item.id}><td className="p-4"><strong>{item.division.name}</strong><span className="block text-slate-500">{item.source}</span></td><td className="p-4">{item.year}</td><td className="p-4">{format(item.allocation)} IDR</td><td className="p-4">{format(item.committed)} IDR</td><td className="p-4">{format(item.spent)} IDR</td><td className="p-4"><button type="button" className="text-teal-700 hover:underline" onClick={() => { setEditing(item); setAllocation(String(item.allocation)); }}>Adjust</button></td></tr>)}</tbody></table></div><ConfirmationDialog open={Boolean(editing)} title="Adjust budget allocation?" description="The new allocation must cover all existing plans, commitments, and paid amounts." confirmLabel="Save allocation" busy={busy} confirmDisabled={!allocation.trim() || !Number.isFinite(Number(allocation)) || Number(allocation) < 0} onCancel={() => setEditing(null)} onConfirm={() => void save()}><label className="mt-4 block text-sm font-medium">Allocation (IDR)<input className="field mt-1" type="number" min="0" step="0.01" value={allocation} onChange={event => setAllocation(event.target.value)} required /></label></ConfirmationDialog></section>;
}
