'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { DateField } from '@/components/ui/date-field';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
type Budget = { id: string; year: number; source: string; allocation: string; committed: string; spent: string; divisionId: string; division: { name: string } };
type Category = { id: string; name: string; kind: string };
const planSchema = z.object({ title: z.string().trim().min(3, 'Title must contain at least 3 characters.').max(200), description: z.string().max(10000), budgetId: z.string().uuid('Select a budget allocation.'), categoryId: z.string().uuid('Select a category.'), amount: z.number().positive('Estimated value must be greater than zero.'), startsAt: z.string().min(1, 'Select a planned start date.'), dueAt: z.string().min(1, 'Select a planned completion date.') });
export default function NewPlanPage() {
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [budgetId, setBudgetId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; setLoading(true); void Promise.all([api<Budget[]>('/admin/budgets'), api<Category[]>('/operations/categories')]).then(([budgetRows, categoryRows]) => { if (active) { setBudgets(budgetRows); setCategories(categoryRows); setLoadError(''); } }).catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load budget and category options'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [retryKey]);
  const selectedBudget = budgets.find((item) => item.id === budgetId);
  const available = selectedBudget ? Number(selectedBudget.allocation) - Number(selectedBudget.committed) - Number(selectedBudget.spent) : 0;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const parsed = planSchema.safeParse({ title: String(data.get('title') ?? ''), description: String(data.get('description') ?? ''), budgetId, categoryId, amount: Number(data.get('amount')), startsAt: String(data.get('startsAt') ?? ''), dueAt: String(data.get('dueAt') ?? '') });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the form fields.'); return; }
    if (parsed.data.startsAt >= parsed.data.dueAt) { setError('Planned completion must be after the start date.'); return; }
    if (parsed.data.amount > available) { setError('Estimated value exceeds the selected budget allocation.'); return; }
    setBusy(true); setError('');
    try { const plan = await api<{ id: string }>('/records/planning', { method: 'POST', body: JSON.stringify({ ...parsed.data, divisionId: selectedBudget?.divisionId, startsAt: new Date(parsed.data.startsAt).toISOString(), dueAt: new Date(parsed.data.dueAt).toISOString() }) }); toast.success('Plan created'); window.location.assign(`/modules/planning/${plan.id}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to create plan'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading planning options"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Planning options could not load" message={loadError} backHref="/modules/planning" backLabel="Planning" onRetry={() => setRetryKey(value => value + 1)} />;
  if (budgets.length === 0 || categories.length === 0) return <Card><EmptyState title="Planning setup is incomplete" description={budgets.length === 0 ? 'A budget allocation is required before creating a plan.' : 'A procurement category is required before creating a plan.'} action={<Button asChild variant="outline"><Link href="/modules/planning">Back to planning</Link></Button>} /></Card>;
  return <><Link href="/modules/planning" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Procurement plans</Link><PageHeader eyebrow="Annual procurement plan" title="New procurement plan" description="Reserve budget for a planned procurement and define the category and delivery period." /><form onSubmit={submit} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]"><Card className="space-y-5 p-5 sm:p-6"><FormField id="plan-title" label="Plan title" required><Input id="plan-title" name="title" minLength={3} maxLength={200} required placeholder="Name the procurement initiative" /></FormField><FormField id="plan-description" label="Description"><Textarea id="plan-description" name="description" maxLength={10000} rows={4} placeholder="Scope, context, and expected outcome" /></FormField><FormField id="plan-budget" label="Budget allocation" required><Combobox id="plan-budget" required invalid={Boolean(error && !budgetId)} options={budgets.map((item) => ({ value: item.id, label: `${item.division.name} · ${item.year} · ${item.source} · Available ${Math.max(0, Number(item.allocation) - Number(item.committed) - Number(item.spent)).toLocaleString('id-ID')} IDR` }))} value={budgetId} onValueChange={setBudgetId} placeholder="Select a budget" searchPlaceholder="Find budget by division or year…" /></FormField><FormField id="plan-category" label="Category" required><Combobox id="plan-category" required invalid={Boolean(error && !categoryId)} options={categories.map((item) => ({ value: item.id, label: `${item.name} · ${item.kind}` }))} value={categoryId} onValueChange={setCategoryId} placeholder="Select a procurement category" searchPlaceholder="Search categories…" /></FormField><div className="grid gap-4 sm:grid-cols-3"><FormField id="plan-amount" label="Estimated value (IDR)" required><Input id="plan-amount" name="amount" type="number" min="0.01" step="0.01" max={available || undefined} required placeholder="0" /></FormField><FormField id="plan-start" label="Planned start" required><DateField id="plan-start" name="startsAt" required /></FormField><FormField id="plan-due" label="Planned completion" required><DateField id="plan-due" name="dueAt" required min={undefined} /></FormField></div>{error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}<div className="flex justify-end gap-2 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href="/modules/planning">Cancel</Link></Button><Button type="submit" disabled={busy || budgets.length === 0}>{busy ? 'Saving plan…' : 'Create plan'}</Button></div></Card><Card className="h-fit overflow-hidden xl:sticky xl:top-24"><div className="bg-gradient-to-br from-violet-700 to-indigo-700 p-5 text-white"><p className="text-xs font-semibold uppercase tracking-[.15em] text-violet-100">Budget snapshot</p><h2 className="mt-2 font-semibold">Available commitment</h2></div><dl className="space-y-4 p-5 text-sm"><div><dt className="text-xs text-slate-400">Division and year</dt><dd className="mt-1 font-medium text-slate-800">{selectedBudget ? `${selectedBudget.division.name} · ${selectedBudget.year}` : 'Choose an allocation'}</dd></div><div className="border-t border-slate-100 pt-3"><dt className="text-xs text-slate-400">Available</dt><dd className="mt-1 text-lg font-bold text-slate-900">{selectedBudget ? `${Math.max(0, available).toLocaleString('id-ID')} IDR` : '—'}</dd></div><div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3"><div><dt className="text-xs text-slate-400">Committed</dt><dd className="mt-1 font-medium">{selectedBudget ? `${Number(selectedBudget.committed).toLocaleString('id-ID')} IDR` : '—'}</dd></div><div><dt className="text-xs text-slate-400">Spent</dt><dd className="mt-1 font-medium">{selectedBudget ? `${Number(selectedBudget.spent).toLocaleString('id-ID')} IDR` : '—'}</dd></div></div></dl></Card></form></>;
}
