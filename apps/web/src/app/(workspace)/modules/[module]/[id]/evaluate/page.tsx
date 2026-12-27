'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BadgeCheck, Scale } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { BidComparisonTable } from '@/components/bid-comparison-table';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';

type Bid = { id: string; amount: string; vendor: { name: string } };
export default function EvaluatePage() {
  const params = useParams<{ module: string; id: string }>()!;
  const router = useRouter();
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (!['rfqs', 'tenders'].includes(params.module)) { setLoading(false); return; }
    setLoading(true);
    api<Bid[]>(`/workflow/${params.module}/${params.id}/bids`).then(result => { if (active) setBids(result); }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load bids'); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [params.module, params.id]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true); setError('');
    const weights = { administrative: Number(data.get('administrativeWeight')), technical: Number(data.get('technicalWeight')), price: Number(data.get('priceWeight')) };
    if (weights.administrative + weights.technical + weights.price !== 100) { setError('Scoring weights must add up to exactly 100%.'); setBusy(false); return; }
    const scores = bids.map((bid) => ({ bidId: bid.id, administrative: Number(data.get(`admin-${bid.id}`)), technical: Number(data.get(`technical-${bid.id}`)) }));
    if (scores.some((score) => !Number.isFinite(score.administrative) || !Number.isFinite(score.technical) || score.administrative < 0 || score.administrative > 100 || score.technical < 0 || score.technical > 100)) { setError('Each administrative and technical score must be between 0 and 100.'); setBusy(false); return; }
    const minutes = String(data.get('minutes') ?? '').trim();
    if (minutes.length < 10) { setError('Evaluation minutes must contain at least 10 characters.'); setBusy(false); return; }
    try { const result = await api<{ id: string }>(`/workflow/${params.module}/${params.id}/evaluate`, { method: 'POST', body: JSON.stringify({ weights, scores, minutes }) }); toast.success('Evaluation submitted for approval'); router.push(`/modules/evaluations/${result.id}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to submit evaluation'); }
    finally { setBusy(false); }
  }
  if (!['rfqs', 'tenders'].includes(params.module)) return <Card className="p-8 text-sm text-slate-600">Evaluation is available for sourcing opportunities.</Card>;
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading evaluation"><Skeleton className="h-20" /><Skeleton className="h-80" /></div>;
  if (error && bids.length === 0) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>;
  return <><Link href={`/modules/${params.module}/${params.id}`} className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Back to opportunity</Link><PageHeader eyebrow="Tender committee" title="Bid evaluation" description="Apply transparent scoring weights, review each offer, and document the committee recommendation." actions={<span className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700"><Scale size={14} />Scoring workspace</span>} /><form onSubmit={submit} className="space-y-4"><Card className="p-5 sm:p-6"><div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Scale size={18} /></span><div><h2 className="font-semibold text-slate-900">Scoring weights</h2><p className="text-sm text-slate-500">All three weights must total 100%. Price score is calculated from the lowest bid.</p></div></div><div className="mt-5 grid gap-4 sm:grid-cols-3"><FormField id="admin-weight" label="Administrative weight (%)" required><Input id="admin-weight" type="number" name="administrativeWeight" min="0" max="100" defaultValue="20" required /></FormField><FormField id="technical-weight" label="Technical weight (%)" required><Input id="technical-weight" type="number" name="technicalWeight" min="0" max="100" defaultValue="50" required /></FormField><FormField id="price-weight" label="Price weight (%)" required><Input id="price-weight" type="number" name="priceWeight" min="0" max="100" defaultValue="30" required /></FormField></div></Card>{bids.length === 0 ? <Card><EmptyState icon={BadgeCheck} title="No bids to evaluate" description="Submitted vendor bids will appear here after the opportunity closes." /></Card> : <BidComparisonTable bids={bids} />}<Card className="p-5 sm:p-6"><FormField id="evaluation-minutes" label="Evaluation minutes" required hint="Record the assessment, clarifications, and the committee recommendation. Supporting files can be added to the evaluation record before approval."><Textarea id="evaluation-minutes" name="minutes" rows={6} minLength={10} maxLength={10000} required placeholder="Document how the committee assessed each offer and explain its recommendation…" /></FormField></Card>{error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}<div className="flex justify-end"><Button type="submit" disabled={busy || bids.length === 0}>{busy ? 'Submitting evaluation…' : 'Submit for approval'}</Button></div></form></>;
}
