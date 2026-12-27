'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Award } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { DetailHeader } from '@/components/ui/detail-header';
import { LoadError } from '@/components/ui/load-error';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Review = { id: string; period: string; orderId: string; quality: string; timeliness: string; price: string; compliance: string; service: string; total: string; recommendation: string; notes: string | null; createdAt: string };
type Scorecard = { vendor: { name: string; status: string; blacklisted: boolean }; reviews: Review[]; average: string | null; count: number };
export default function VendorScorecardPage() {
  const { vendorId } = useParams<{ vendorId: string }>()!;
  const [data, setData] = useState<Scorecard | null>(null);
  const [error, setError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; void api<Scorecard>(`/performance/vendors/${vendorId}`).then(result => { if (active) { setData(result); setError(''); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load vendor scorecard'); }); return () => { active = false; }; }, [vendorId, retryKey]);
  if (error) return <LoadError title="Vendor scorecard could not load" message={error} backHref="/modules/performance" backLabel="Vendor performance" onRetry={() => { setError(''); setRetryKey(value => value + 1); }} />;
  if (!data) return <div className="space-y-4" role="status" aria-label="Loading vendor scorecard"><div className="skeleton h-24" /><div className="skeleton h-64" /></div>;
  const score = Number(data.average ?? 0);
  return <><DetailHeader backHref="/modules/performance" backLabel="Vendor performance" eyebrow="Supplier scorecard" title={data.vendor.name} description={`${data.count} reviews · Average score ${score.toFixed(2)} out of 100`} status={<Badge variant={data.vendor.blacklisted ? 'destructive' : data.vendor.status === 'APPROVED' ? 'success' : 'secondary'}>{data.vendor.blacklisted ? 'Blacklisted' : data.vendor.status.replaceAll('_', ' ')}</Badge>} /><Card className="mb-5 overflow-hidden border-amber-100"><div className="grid gap-4 p-5 sm:grid-cols-[auto_1fr] sm:items-center sm:p-6"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-50 text-amber-700"><Award size={22} /></span><div><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.14em] text-slate-400">Overall performance</p><p className="mt-1 text-3xl font-bold tracking-tight text-slate-900">{score.toFixed(2)}<span className="ml-1 text-sm font-medium text-slate-400">/ 100</span></p></div><p className="text-sm text-slate-500">Across {data.count} recorded reviews</p></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-amber-400 via-teal-500 to-cyan-500" style={{ width: `${Math.max(0, Math.min(100, score))}%` }} /></div></div></div></Card><Card className="overflow-hidden"><div className="border-b border-slate-100 bg-slate-50/70 p-5 sm:p-6"><h2 className="text-lg font-semibold">Review history</h2><p className="mt-1 text-sm text-slate-500">Scores, recommendation, and reviewer notes by period.</p></div>{data.reviews.length === 0 ? <EmptyState icon={Award} title="No reviews yet" description="Performance reviews for this vendor will appear here." /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Period</TableHead><TableHead>Quality</TableHead><TableHead>Timeliness</TableHead><TableHead>Price</TableHead><TableHead>Compliance</TableHead><TableHead>Service</TableHead><TableHead>Total</TableHead><TableHead>Recommendation</TableHead></TableRow></TableHeader><TableBody>{data.reviews.map((review) => <TableRow key={review.id}><TableCell><div className="font-semibold">{review.period}</div><div className="mt-1 text-[10px] text-slate-400">{formatDateTime(review.createdAt)}</div></TableCell><TableCell>{Number(review.quality).toFixed(1)}</TableCell><TableCell>{Number(review.timeliness).toFixed(1)}</TableCell><TableCell>{Number(review.price).toFixed(1)}</TableCell><TableCell>{Number(review.compliance).toFixed(1)}</TableCell><TableCell>{Number(review.service).toFixed(1)}</TableCell><TableCell className="font-bold text-slate-900">{Number(review.total).toFixed(2)}</TableCell><TableCell><Badge variant={review.recommendation === 'CONTINUE' ? 'success' : review.recommendation === 'IMPROVE' ? 'warning' : 'destructive'}>{review.recommendation.replaceAll('_', ' ')}</Badge>{review.notes && <p className="mt-1 max-w-56 text-xs text-slate-500">{review.notes}</p>}</TableCell></TableRow>)}</TableBody></Table>}</Card></>;
}
