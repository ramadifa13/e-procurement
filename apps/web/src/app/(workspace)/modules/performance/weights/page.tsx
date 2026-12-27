'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
const dimensions = [{ key: 'quality', label: 'Quality' }, { key: 'timeliness', label: 'Timeliness' }, { key: 'price', label: 'Price alignment' }, { key: 'compliance', label: 'Contract compliance' }, { key: 'service', label: 'Service' }] as const;
type Policy = Record<(typeof dimensions)[number]['key'], string> & { continueMin: string; improveMin: string };
const policySchema = z.object({ quality: z.number().min(0).max(100), timeliness: z.number().min(0).max(100), price: z.number().min(0).max(100), compliance: z.number().min(0).max(100), service: z.number().min(0).max(100), continueMin: z.number().min(0).max(100), improveMin: z.number().min(0).max(100) });
export default function PerformanceWeightsPage() {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Policy | null>('/performance/weights').then(setPolicy).catch((cause) => setError(cause instanceof Error ? cause.message : 'Unable to load scoring policy')); }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const parsed = policySchema.safeParse(Object.fromEntries([...dimensions.map((item) => [item.key, Number(data.get(item.key))] as const), ['continueMin', Number(data.get('continueMin'))] as const, ['improveMin', Number(data.get('improveMin'))] as const]));
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? 'Review the scoring policy.'); return; }
    const total = dimensions.reduce((sum, item) => sum + parsed.data[item.key], 0);
    if (Math.abs(total - 100) > 0.0001) { setError('Scoring weights must add up to exactly 100%.'); return; }
    if (parsed.data.improveMin > parsed.data.continueMin) { setError('The improvement threshold must not exceed the continue-cooperation threshold.'); return; }
    setBusy(true); setError('');
    try { const saved = await api<Policy>('/performance/weights', { method: 'POST', body: JSON.stringify(parsed.data) }); setPolicy(saved); toast.success('Scoring policy saved'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save policy'); }
    finally { setBusy(false); }
  }
  return <><Link href="/modules/performance" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Vendor performance</Link><PageHeader eyebrow="Supplier assurance" title="Scoring policy" description="Set dimension weights and score thresholds used by vendor recommendations." /><form key={policy ? JSON.stringify(policy) : 'new'} onSubmit={submit} className="max-w-3xl"><Card className="space-y-5 p-5 sm:p-6"><div><h2 className="font-semibold text-slate-900">Performance dimensions</h2><p className="mt-1 text-sm text-slate-500">The five dimension weights must total exactly 100%.</p></div><div className="grid gap-4 sm:grid-cols-2">{dimensions.map((item) => <FormField key={item.key} id={`weight-${item.key}`} label={`${item.label} weight (%)`} required><Input id={`weight-${item.key}`} type="number" name={item.key} min="0" max="100" step="0.01" defaultValue={policy?.[item.key] ?? ''} required /></FormField>)}</div><div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2"><FormField id="continue-min" label="Continue cooperation at score ≥" required><Input id="continue-min" type="number" name="continueMin" min="0" max="100" step="0.01" defaultValue={policy?.continueMin ?? ''} required /></FormField><FormField id="improve-min" label="Improvement plan at score ≥" required><Input id="improve-min" type="number" name="improveMin" min="0" max="100" step="0.01" defaultValue={policy?.improveMin ?? ''} required /></FormField></div>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end border-t border-slate-100 pt-5"><Button type="submit" disabled={busy}>{busy ? 'Saving policy…' : 'Save scoring policy'}</Button></div></Card></form></>;
}
