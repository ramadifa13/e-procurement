'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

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
  return <Card className="mt-6 overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Budgets</h2><p className="mt-1 text-sm text-slate-500">Allocation, commitments, and paid realization by division.</p></div><Button asChild size="sm"><Link href="/admin/budgets/new">Add budget</Link></Button></div><div className="overflow-x-auto"><Table className="min-w-[720px]"><TableHeader><TableRow>{['Division / source', 'Year', 'Allocation', 'Committed', 'Spent', 'Action'].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{budgets.length === 0 ? <TableRow><TableCell colSpan={6} className="text-slate-500">No budgets configured.</TableCell></TableRow> : budgets.map(item => <TableRow key={item.id}><TableCell><strong>{item.division.name}</strong><span className="block text-xs text-slate-500">{item.source}</span></TableCell><TableCell><Badge variant="outline">{item.year}</Badge></TableCell><TableCell className="whitespace-nowrap">{format(item.allocation)} IDR</TableCell><TableCell className="whitespace-nowrap">{format(item.committed)} IDR</TableCell><TableCell className="whitespace-nowrap">{format(item.spent)} IDR</TableCell><TableCell><Button type="button" variant="outline" size="sm" onClick={() => { setEditing(item); setAllocation(String(item.allocation)); }}>Adjust</Button></TableCell></TableRow>)}</TableBody></Table></div><ConfirmationDialog open={Boolean(editing)} title="Adjust budget allocation?" description="The new allocation must cover all existing plans, commitments, and paid amounts." confirmLabel="Save allocation" busy={busy} confirmDisabled={!allocation.trim() || !Number.isFinite(Number(allocation)) || Number(allocation) < 0} onCancel={() => setEditing(null)} onConfirm={() => void save()}><FormField id="budget-adjust-allocation" className="mt-4" label="Allocation (IDR)" required><Input id="budget-adjust-allocation" type="number" min="0" step="0.01" value={allocation} onChange={event => setAllocation(event.target.value)} required /></FormField></ConfirmationDialog></Card>;
}
