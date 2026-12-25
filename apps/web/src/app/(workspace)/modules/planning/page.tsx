'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { RecordList } from '@/components/record-list';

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
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<Overview>(`/planning/overview?year=${year}`)
      .then(result => { if (active) { setOverview(result); setError(''); } })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load budget overview'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [year]);
  const metrics: { label: string; key: keyof Totals }[] = [
    { label: 'Allocation', key: 'allocation' }, { label: 'Planned', key: 'planned' },
    { label: 'Approved plans', key: 'approvedPlanned' }, { label: 'Committed', key: 'committed' },
    { label: 'Paid realization', key: 'spent' }, { label: 'Available', key: 'available' },
  ];
  return <div className="space-y-6">
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4"><div><h2 className="text-lg font-semibold">Annual budget and realization</h2><p className="mt-1 text-sm text-slate-500">Allocation by division and funding source, with approved commitments and paid spending.</p></div><label className="text-sm font-medium">Year<input className="field mt-1 w-32" type="number" min="2020" max="2100" value={year} onChange={event => { const value = Number(event.target.value); if (value >= 2020 && value <= 2100) setYear(value); }} /></label></div>
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <div className="mt-5 h-48 animate-pulse rounded-xl bg-slate-100" aria-label="Loading budget overview" /> : overview && <>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{metrics.map(metric => <div key={metric.key} className="rounded-xl border border-slate-200 bg-slate-50 p-4"><p className="text-xs font-medium uppercase tracking-wide text-slate-500">{metric.label}</p><p className="mt-2 text-xl font-semibold tabular-nums text-slate-900">{money(overview.totals[metric.key])}</p></div>)}</div>
        <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm"><thead className="bg-slate-50 text-slate-600"><tr><th className="p-3">Division / source</th><th className="p-3 text-right">Allocation</th><th className="p-3 text-right">Plans</th><th className="p-3 text-right">Committed</th><th className="p-3 text-right">Paid</th><th className="p-3 text-right">Available</th></tr></thead><tbody className="divide-y">{overview.budgets.map(row => <tr key={row.id}><td className="p-3 font-medium">{row.division}<span className="block text-xs font-normal text-slate-500">{row.source} · {row.planCount} plans</span></td><td className="p-3 text-right tabular-nums">{money(row.allocation)}</td><td className="p-3 text-right tabular-nums">{money(row.planned)}</td><td className="p-3 text-right tabular-nums">{money(row.committed)}</td><td className="p-3 text-right tabular-nums">{money(row.spent)}</td><td className="p-3 text-right tabular-nums">{money(row.available)}</td></tr>)}</tbody></table>{overview.budgets.length === 0 && <p className="p-5 text-center text-sm text-slate-500">No budget allocation for {overview.year}.</p>}</div>
        {overview.byCategory.length > 0 && <div className="mt-6"><h3 className="font-semibold">Plans by category</h3><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{overview.byCategory.map(row => <div key={row.id} className="rounded-xl border p-3 text-sm"><p className="font-medium">{row.name}</p><p className="mt-1 text-slate-600">Planned {money(row.planned)}</p><p className="text-slate-500">Approved {money(row.approvedPlanned)}</p></div>)}</div></div>}
      </>}
    </section>
    <RecordList module="planning" title="Procurement planning" />
  </div>;
}
