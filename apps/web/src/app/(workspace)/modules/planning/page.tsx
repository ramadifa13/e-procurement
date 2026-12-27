'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { RecordList } from '@/components/record-list';
import { Card, CardContent } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type BudgetRow = { id: string; division: string; source: string; year: number; allocation: number; planned: number; approvedPlanned: number; committed: number; spent: number; available: number; planCount: number };
type CategoryRow = { id: string; name: string; planned: number; approvedPlanned: number };
type Totals = Pick<BudgetRow, 'allocation' | 'planned' | 'approvedPlanned' | 'committed' | 'spent' | 'available'>;
type Overview = { year: number; budgets: BudgetRow[]; byCategory: CategoryRow[]; totals: Totals };
const money = (amount: number) => `${amount.toLocaleString('id-ID', { maximumFractionDigits: 2 })} IDR`;

export default function PlanningPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setOverview(null);
    api<Overview>(`/planning/overview?year=${year}`)
      .then(result => { if (active) { setOverview(result); setError(''); } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load budget overview'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [year, retryKey]);
  const metrics: { label: string; key: keyof Totals }[] = [
    { label: 'Allocation', key: 'allocation' }, { label: 'Planned', key: 'planned' },
    { label: 'Approved plans', key: 'approvedPlanned' }, { label: 'Committed', key: 'committed' },
    { label: 'Paid realization', key: 'spent' }, { label: 'Available', key: 'available' },
  ];
  return <div className="space-y-6">
    <PageHeader eyebrow="Procurement lifecycle" title="Procurement planning" description="Review annual allocations and planned commitments by division, source, and category." />
    <Card><CardContent className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-lg font-semibold">Annual budget and realization</h2><p className="mt-1 text-sm text-slate-500">Allocation by division and funding source, with approved commitments and paid spending.</p></div><FormField id="planning-year" label="Fiscal year"><Input id="planning-year" className="w-36" type="number" min="2020" max="2100" value={year} onChange={event => { const value = Number(event.target.value); if (value >= 2020 && value <= 2100) setYear(value); }} /></FormField></div>
      {loading ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="status" aria-label="Loading budget overview">{metrics.map(metric => <Skeleton key={metric.key} className="h-24" />)}</div> : error ? <LoadError title="Budget overview could not load" message={error} onRetry={() => setRetryKey(value => value + 1)} /> : overview && <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map((metric, index) => <Card key={metric.key} className={`border-0 ${['bg-indigo-50','bg-cyan-50','bg-violet-50','bg-amber-50','bg-emerald-50','bg-rose-50'][index]} shadow-none`}><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{metric.label}</p><p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{money(overview.totals[metric.key])}</p></CardContent></Card>)}</div>
        <div className="overflow-hidden rounded-xl border"><div className="overflow-x-auto"><Table className="min-w-[860px]"><TableHeader><TableRow><TableHead>Division / source</TableHead><TableHead className="text-right">Allocation</TableHead><TableHead className="text-right">Plans</TableHead><TableHead className="text-right">Committed</TableHead><TableHead className="text-right">Paid</TableHead><TableHead className="text-right">Available</TableHead></TableRow></TableHeader><TableBody>{overview.budgets.map(row => <TableRow key={row.id}><TableCell className="font-medium">{row.division}<span className="block text-xs font-normal text-slate-500">{row.source} · {row.planCount} plans</span></TableCell><TableCell className="text-right tabular-nums">{money(row.allocation)}</TableCell><TableCell className="text-right tabular-nums">{money(row.planned)}</TableCell><TableCell className="text-right tabular-nums">{money(row.committed)}</TableCell><TableCell className="text-right tabular-nums">{money(row.spent)}</TableCell><TableCell className="text-right tabular-nums">{money(row.available)}</TableCell></TableRow>)}</TableBody></Table></div>{overview.budgets.length === 0 && <p className="p-5 text-center text-sm text-slate-500">No budget allocation for {overview.year}.</p>}</div>
        {overview.byCategory.length > 0 && <section><h3 className="font-semibold">Plans by category</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{overview.byCategory.map((row, index) => <Card key={row.id} className={`border-0 ${index % 2 ? 'bg-cyan-50' : 'bg-violet-50'} shadow-none`}><CardContent className="p-4 text-sm"><p className="font-semibold">{row.name}</p><p className="mt-2 text-slate-700">Planned {money(row.planned)}</p><p className="text-slate-500">Approved {money(row.approvedPlanned)}</p></CardContent></Card>)}</div></section>}
      </>}
    </CardContent></Card>
    <RecordList module="planning" title="Procurement planning" />
  </div>;
}
