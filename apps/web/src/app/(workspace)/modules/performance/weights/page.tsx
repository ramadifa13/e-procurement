'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { Gauge, Scale } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';

const dimensions = [
  { key: 'quality', label: 'Quality', hint: 'Product or work quality' },
  { key: 'timeliness', label: 'Timeliness', hint: 'On-time delivery and response' },
  { key: 'price', label: 'Price alignment', hint: 'Value against agreed pricing' },
  { key: 'compliance', label: 'Contract compliance', hint: 'Adherence to contract terms' },
  { key: 'service', label: 'Service', hint: 'Communication and support' },
] as const;

type Policy = Record<(typeof dimensions)[number]['key'], string> & {
  continueMin: string;
  improveMin: string;
};

const policySchema = z.object({
  quality: z.number().min(0).max(100),
  timeliness: z.number().min(0).max(100),
  price: z.number().min(0).max(100),
  compliance: z.number().min(0).max(100),
  service: z.number().min(0).max(100),
  continueMin: z.number().min(0).max(100),
  improveMin: z.number().min(0).max(100),
});

export default function PerformanceWeightsPage() {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function loadPolicy() {
    setLoading(true);
    setLoadError('');
    try {
      setPolicy(await api<Policy | null>('/performance/weights'));
    } catch (cause) {
      setLoadError(cause instanceof Error ? cause.message : 'Unable to load scoring policy.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadPolicy();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = policySchema.safeParse(Object.fromEntries([
      ...dimensions.map((item) => [item.key, Number(data.get(item.key))] as const),
      ['continueMin', Number(data.get('continueMin'))] as const,
      ['improveMin', Number(data.get('improveMin'))] as const,
    ]));
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Review the scoring policy.');
      return;
    }
    const total = dimensions.reduce((sum, item) => sum + parsed.data[item.key], 0);
    if (Math.abs(total - 100) > 0.0001) {
      setError('Scoring weights must add up to exactly 100%.');
      return;
    }
    if (parsed.data.improveMin > parsed.data.continueMin) {
      setError('The improvement threshold must not exceed the continue-cooperation threshold.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const saved = await api<Policy>('/performance/weights', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      setPolicy(saved);
      toast.success('Scoring policy saved');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save policy.');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading scoring policy">
        <Skeleton className="h-24" />
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(16rem,.7fr)]"><Skeleton className="h-[30rem]" /><Skeleton className="h-64" /></div>
      </div>
    );
  }

  if (loadError) {
    return <LoadError title="Scoring policy could not load" message={loadError} backHref="/modules/performance" backLabel="Vendor performance" onRetry={() => void loadPolicy()} />;
  }

  return (
    <>
      <PageHeader eyebrow="Supplier assurance" title="Scoring policy" description="Set dimension weights and score thresholds used by vendor recommendations." actions={<Button variant="outline" asChild><Link href="/modules/performance">Back to performance</Link></Button>} />
      <form key={policy ? JSON.stringify(policy) : 'new'} onSubmit={submit} className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(16rem,.7fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Scale size={18} /></span>
              <div><CardTitle>Performance dimensions</CardTitle><CardDescription>The five dimension weights must add up to exactly 100%.</CardDescription></div>
            </div>
          </CardHeader>
          <CardContent className="space-y-5 pt-5">
            {!policy && <Alert><AlertDescription>No scoring policy is configured yet. Set the weights before creating vendor reviews.</AlertDescription></Alert>}
            <div className="grid gap-4 sm:grid-cols-2">
              {dimensions.map((item) => (
                <FormField key={item.key} id={`weight-${item.key}`} label={`${item.label} weight (%)`} hint={item.hint} required>
                  <Input id={`weight-${item.key}`} type="number" name={item.key} min="0" max="100" step="0.01" defaultValue={policy?.[item.key] ?? ''} required />
                </FormField>
              ))}
            </div>
            <div className="border-t border-slate-100 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">Recommendation thresholds</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">Set minimum total scores for continuing cooperation and requesting an improvement plan.</p>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <FormField id="continue-min" label="Continue cooperation at score ≥" required>
                  <Input id="continue-min" type="number" name="continueMin" min="0" max="100" step="0.01" defaultValue={policy?.continueMin ?? ''} required />
                </FormField>
                <FormField id="improve-min" label="Improvement plan at score ≥" required>
                  <Input id="improve-min" type="number" name="improveMin" min="0" max="100" step="0.01" defaultValue={policy?.improveMin ?? ''} required />
                </FormField>
              </div>
            </div>
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <div className="flex justify-end border-t border-slate-100 pt-5"><Button type="submit" disabled={busy}>{busy ? 'Saving policy…' : 'Save scoring policy'}</Button></div>
          </CardContent>
        </Card>
        <aside className="h-fit rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-white to-indigo-50/70 p-5 shadow-sm xl:sticky xl:top-24">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Gauge size={18} /></span>
          <h2 className="mt-4 font-semibold text-slate-900">How scoring is applied</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">Each review score is multiplied by its dimension weight. The combined score is compared with the thresholds to produce a recommendation.</p>
          <div className="mt-4 space-y-3 border-t border-indigo-100 pt-4 text-sm">
            <div><p className="font-medium text-slate-800">Continue cooperation</p><p className="mt-0.5 text-xs text-slate-500">For scores at or above the continue threshold.</p></div>
            <div><p className="font-medium text-slate-800">Improvement plan</p><p className="mt-0.5 text-xs text-slate-500">For scores at or above improvement and below continue.</p></div>
            <div><p className="font-medium text-slate-800">Discontinue</p><p className="mt-0.5 text-xs text-slate-500">For scores below the improvement threshold.</p></div>
          </div>
        </aside>
      </form>
    </>
  );
}
