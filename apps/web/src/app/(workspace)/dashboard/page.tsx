'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ClipboardList, FileCheck2, Gavel, HandCoins, RefreshCw, Sparkles, Store } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
const Chart = dynamic(() => import('echarts-for-react'), { ssr: false });
type Summary = {
  totalProcurementValue: number; budgetAllocation: number; budgetSpent: number; requisitions: number; orders: number; activeTenders: number; expiringContracts: number; pendingApprovals: number; vendors: number;
  timeline: { month: string; value: number; count: number }[]; yearlyTimeline: { year: number; value: number; count: number }[]; statusCounts: { type: string; status: string; count: number }[];
  recent: { id: string; type: string; number: string; title: string; status: string; updatedAt: string }[];
};
const money = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
const statusStyle = (value: string) => ['APPROVED', 'PAID', 'COMPLETED', 'AWARDED'].includes(value) ? 'success' as const : ['REJECTED', 'CANCELLED'].includes(value) ? 'destructive' as const : ['IN_REVIEW', 'SUBMITTED', 'OPEN'].includes(value) ? 'warning' as const : 'secondary' as const;

export default function DashboardPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [capabilities, setCapabilities] = useState<Record<string, { read: boolean; write: boolean }>>({});
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    Promise.all([api<Summary>('/dashboard/summary'), api<{ role: string }>('/operations/me'), api<Record<string, { read: boolean; write: boolean }>>('/operations/capabilities')])
      .then(([summary, profile, permissions]) => { setData(summary); setRole(profile.role); setCapabilities(permissions); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard'));
  };
  useEffect(() => { load(); }, []);
  if (!data) return error ? <Card className="mx-auto mt-8 max-w-xl border-rose-200"><CardContent className="flex flex-col items-center p-8 text-center"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-rose-50 text-rose-600"><RefreshCw size={20} /></span><h1 className="mt-4 text-lg font-semibold text-slate-900">Dashboard could not load</h1><p role="alert" className="mt-2 text-sm text-rose-700">{error}</p><Button variant="outline" className="mt-5" onClick={load}><RefreshCw size={15} />Try again</Button></CardContent></Card> : <div className="space-y-5" role="status" aria-label="Loading dashboard"><div className="skeleton h-24" /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton h-36" />)}</div><div className="grid gap-4 xl:grid-cols-2"><div className="skeleton h-80" /><div className="skeleton h-80" /></div></div>;
  const metrics = [
    { label: 'Procurement value', value: money(data.totalProcurementValue), icon: HandCoins, href: '/modules/orders', module: 'orders', color: 'from-teal-50 to-cyan-50 text-teal-700' },
    { label: 'Purchase requisitions', value: String(data.requisitions), icon: ClipboardList, href: '/modules/requisitions', module: 'requisitions', color: 'from-indigo-50 to-violet-50 text-indigo-700' },
    { label: 'Purchase orders', value: String(data.orders), icon: FileCheck2, href: '/modules/orders', module: 'orders', color: 'from-sky-50 to-blue-50 text-sky-700' },
    { label: 'Active tenders', value: String(data.activeTenders), icon: Gavel, href: '/modules/tenders', module: 'tenders', color: 'from-amber-50 to-orange-50 text-amber-700' },
    { label: 'Contracts expiring soon', value: String(data.expiringContracts), icon: FileCheck2, href: '/modules/contracts', module: 'contracts', color: 'from-rose-50 to-pink-50 text-rose-700' },
    { label: 'Approved vendors', value: String(data.vendors), icon: Store, href: '/vendors', module: 'vendors', color: 'from-emerald-50 to-lime-50 text-emerald-700' },
  ];
  const statusSummary = data.statusCounts.reduce<Record<string, number>>((result, item) => { result[item.status] = (result[item.status] ?? 0) + item.count; return result; }, {});
  const chart = (yearly = false) => ({
    color: ['#0d9488'], tooltip: { trigger: 'axis', backgroundColor: '#0f172a', borderWidth: 0, textStyle: { color: '#fff' } },
    grid: { left: 12, right: 18, top: 18, bottom: 16, containLabel: true },
    xAxis: { type: 'category', boundaryGap: yearly, data: yearly ? data.yearlyTimeline.map((item) => String(item.year)) : data.timeline.map((item) => item.month), axisLine: { lineStyle: { color: '#e2e8f0' } }, axisLabel: { color: '#94a3b8' } },
    yAxis: { type: 'value', axisLabel: { color: '#94a3b8', formatter: (value: number) => value >= 1000000000 ? `${(value / 1000000000).toFixed(1)}B` : value >= 1000000 ? `${(value / 1000000).toFixed(0)}M` : String(value) }, splitLine: { lineStyle: { color: '#f1f5f9' } } },
    series: [{ type: yearly ? 'bar' : 'line', smooth: !yearly, symbolSize: 7, areaStyle: yearly ? undefined : { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(13,148,136,.22)' }, { offset: 1, color: 'rgba(13,148,136,.01)' }] } }, lineStyle: { color: '#0d9488', width: 3 }, itemStyle: { color: '#0d9488', borderRadius: yearly ? [5, 5, 0, 0] : undefined }, data: yearly ? data.yearlyTimeline.map((item) => item.value) : data.timeline.map((item) => item.value) }],
  });
  const canSeeVendors = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR'].includes(role);
  return <div className="space-y-6">
    <PageHeader eyebrow="Good to see you" title="Procurement overview" description="Current activity, spend, and work that needs your attention." actions={<Badge variant="info" className="normal-case tracking-normal"><Sparkles size={13} className="mr-1.5" />Live workspace</Badge>} />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">{metrics.map(({ label, value, icon: Icon, href, module, color }, index) => { const allowed = module === 'vendors' ? canSeeVendors : capabilities[module]?.read; const content = <><div className="flex items-start justify-between"><span className={`grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br ${color}`}><Icon size={19} /></span><span className="rounded-full bg-slate-50 p-1.5 text-slate-400">{index % 3 === 1 ? <ArrowDownRight size={14} /> : <ArrowUpRight size={14} />}</span></div><p className="mt-4 text-xs font-medium text-slate-500">{label}</p><p className="mt-1 truncate text-xl font-bold tracking-tight text-slate-900">{value}</p></>; return allowed ? <Link className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500" href={href} key={label}><Card className="h-full p-4 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-teal-200 group-hover:shadow-md">{content}</Card></Link> : <Card className="p-4" key={label}>{content}</Card>; })}</div>
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <Card className="overflow-hidden"><CardHeader className="flex-row items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-teal-700">Spend activity</p><CardTitle className="mt-1">Purchase order value · 12 months</CardTitle></div><Badge variant="secondary">Monthly</Badge></CardHeader><CardContent className="pt-0"><Chart option={chart()} style={{ height: 280, width: '100%' }} /></CardContent></Card>
      <Card className="overflow-hidden"><CardHeader className="flex-row items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-indigo-700">Yearly overview</p><CardTitle className="mt-1">Annual purchase value</CardTitle></div><Badge variant="secondary">Yearly</Badge></CardHeader><CardContent className="pt-0"><Chart option={chart(true)} style={{ height: 280, width: '100%' }} /></CardContent></Card>
    </div>
    <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr]">
      <Card><CardHeader><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Attention</p><CardTitle>Budget and approvals</CardTitle></CardHeader><CardContent><div className="space-y-4"><div className="rounded-xl bg-gradient-to-br from-teal-50 to-cyan-50 p-4"><p className="text-xs font-medium text-teal-800">Budget utilization</p><p className="mt-1 text-2xl font-bold text-slate-900">{data.budgetAllocation ? `${Math.min(100, Math.round((data.budgetSpent / data.budgetAllocation) * 100))}%` : '0%'}</p><div className="mt-3 h-2 overflow-hidden rounded-full bg-white"><div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500" style={{ width: `${data.budgetAllocation ? Math.min(100, Math.max(0, (data.budgetSpent / data.budgetAllocation) * 100)) : 0}%` }} /></div></div><dl className="grid grid-cols-3 gap-2 text-sm"><div><dt className="text-xs text-slate-400">Allocated</dt><dd className="mt-1 font-semibold text-slate-800">{money(data.budgetAllocation)}</dd></div><div><dt className="text-xs text-slate-400">Spent</dt><dd className="mt-1 font-semibold text-slate-800">{money(data.budgetSpent)}</dd></div><div><dt className="text-xs text-slate-400">Pending</dt><dd className="mt-1 font-semibold text-slate-800">{data.pendingApprovals}</dd></div></dl></div></CardContent></Card>
      <Card><CardHeader className="flex-row items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Across procurement</p><CardTitle className="mt-1">Status distribution</CardTitle></div><ClipboardList size={18} className="text-slate-300" /></CardHeader><CardContent className="pt-0"><div className="flex flex-wrap gap-2">{Object.entries(statusSummary).length === 0 ? <p className="text-sm text-slate-500">No status data yet.</p> : Object.entries(statusSummary).map(([status, count]) => <Badge key={status} variant={statusStyle(status)} className="gap-2 px-3 py-1.5">{status.replaceAll('_', ' ')}<span className="rounded-full bg-white/70 px-1.5 py-0.5 text-[10px]">{count}</span></Badge>)}</div></CardContent></Card>
    </div>
    <Card className="overflow-hidden"><CardHeader className="flex-row items-center justify-between border-b border-slate-100"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Latest updates</p><CardTitle className="mt-1">Recent records</CardTitle></div><Button variant="outline" size="sm" asChild><Link href="/modules/requisitions">Browse records<ArrowUpRight size={14} /></Link></Button></CardHeader>{data.recent.length === 0 ? <p className="p-6 text-sm text-slate-500">No recent activity.</p> : <ul className="divide-y divide-slate-100">{data.recent.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition hover:bg-slate-50/80 sm:px-6"><div className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-500"><FileCheck2 size={16} /></span><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{item.number} · {item.title}</p><p className="mt-1 text-xs text-slate-400">{item.type} · Updated {formatDate(item.updatedAt)}</p></div></div><div className="flex items-center gap-3"><Badge variant={statusStyle(item.status)}>{item.status.replaceAll('_', ' ')}</Badge>{capabilities[item.type]?.read && <Button asChild variant="ghost" size="sm"><Link href={`/modules/${item.type}/${item.id}`}>Open<ArrowUpRight size={14} /></Link></Button>}</div></li>)}</ul>}</Card>
  </div>;
}
