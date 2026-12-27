'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Award, Settings2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Scorecard = { rank: number; vendorId: string; vendorName: string; average: string | null; reviews: number };
export default function PerformancePage() {
  const [rows, setRows] = useState<Scorecard[]>([]);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => { Promise.all([api<Scorecard[]>('/performance/scorecards'), api<{ role: string }>('/operations/me')]).then(([data, profile]) => { setRows(data); setRole(profile.role); }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load scorecards')).finally(() => setLoading(false)); }, []);
  const canWrite = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(role);
  return <><PageHeader eyebrow="Supplier assurance" title="Vendor performance" description="Review quality, timeliness, price, compliance, and service scorecards." actions={<>{['SUPER_ADMIN', 'PROCUREMENT_MANAGER'].includes(role) && <Button variant="outline" asChild><Link href="/modules/performance/weights"><Settings2 size={15} />Scoring policy</Link></Button>}{canWrite && <Button asChild><Link href="/modules/performance/new">New review<ArrowUpRight size={15} /></Link></Button>}</>} /><Card className="overflow-hidden">{loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading performance scorecards">{[1, 2, 3, 4].map((item) => <div key={item} className="skeleton h-12" />)}</div> : error ? <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : rows.length === 0 ? <EmptyState icon={Award} title="No performance reviews yet" description="Vendor rankings will appear after eligible purchase orders receive a review." /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Rank</TableHead><TableHead>Vendor</TableHead><TableHead>Average score</TableHead><TableHead>Reviews</TableHead><TableHead /></TableRow></TableHeader><TableBody>{rows.map((row) => <TableRow key={row.vendorId}><TableCell><Badge variant={row.rank === 1 ? 'warning' : 'secondary'}>#{row.rank}</Badge></TableCell><TableCell><Link className="font-semibold text-teal-800 hover:underline" href={`/modules/performance/${row.vendorId}`}>{row.vendorName}</Link></TableCell><TableCell><div className="flex items-center gap-2"><span className="font-semibold text-slate-800">{Number(row.average ?? 0).toFixed(2)}</span><span className="text-xs text-slate-400">/ 100</span><div className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-slate-100 sm:block"><div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500" style={{ width: `${Math.max(0, Math.min(100, Number(row.average ?? 0)))}%` }} /></div></div></TableCell><TableCell>{row.reviews}</TableCell><TableCell><Button variant="ghost" size="sm" asChild><Link href={`/modules/performance/${row.vendorId}`}>Review details<ArrowUpRight size={14} /></Link></Button></TableCell></TableRow>)}</TableBody></Table>}</Card></>;
}
