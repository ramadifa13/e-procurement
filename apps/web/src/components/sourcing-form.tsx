'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api, apiAllRecordPages } from '@/lib/api';
import { Button } from './ui/button';
import { VendorEligibilitySelector } from './vendor-eligibility-selector';
import { Card } from './ui/card';
import { Combobox } from './ui/combobox';
import { DateField } from './ui/date-field';
import { EmptyState } from './ui/empty-state';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { LoadError } from './ui/load-error';
import { PageHeader } from './ui/page-header';
import { Skeleton } from './ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Textarea } from './ui/textarea';

type Module = 'rfqs' | 'tenders';
type Requisition = {
  id: string;
  number: string;
  title: string;
  categoryId: string | null;
  amount: string | null;
};
type Vendor = {
  id: string;
  name: string;
  status: string;
  blacklisted: boolean;
  categories: { categoryId: string }[];
};
export function SourcingForm({ module }: { module: Module }) {
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState<'OPEN' | 'RESTRICTED'>(
    module === 'rfqs' ? 'RESTRICTED' : 'OPEN'
  );
  const [vendorIds, setVendorIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    void Promise.all([
      apiAllRecordPages<Requisition>('/records/requisitions?status=APPROVED', controller.signal),
      api<Vendor[]>('/operations/vendors'),
    ])
      .then(([records, vendorRows]) => {
        if (active) { setRequisitions(records); setVendors(vendorRows); setLoadError(''); }
      })
      .catch((cause) => { if (active) setLoadError(cause instanceof Error ? cause.message : 'Unable to load sourcing options'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; controller.abort(); };
  }, [retryKey]);
  const requisition = requisitions.find((item) => item.id === selected);
  const eligible = vendors.filter(
    (vendor) =>
      vendor.status === 'APPROVED' &&
      !vendor.blacklisted &&
      vendor.categories.some((item) => item.categoryId === requisition?.categoryId)
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requisitions.some((item) => item.id === selected)) {
      setError('Select an approved requisition before continuing.');
      document.getElementById('requisition')?.focus();
      return;
    }
    if (mode === 'RESTRICTED' && vendorIds.length === 0) {
      setError('Select at least one eligible vendor for a restricted opportunity.');
      return;
    }
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      const record = await api<{ id: string }>(`/records/${module}`, {
        method: 'POST',
        body: JSON.stringify({
          title: String(data.get('title')),
          description: String(data.get('description')),
          parentId: selected,
          startsAt: module === 'tenders' ? new Date(String(data.get('startsAt'))).toISOString() : undefined,
          dueAt: new Date(String(data.get('dueAt'))).toISOString(),
          data: { mode },
          vendorIds,
        }),
      });
      toast.success('Opportunity created');
      window.location.assign(`/modules/${module}/${record.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create opportunity');
    } finally {
      setBusy(false);
    }
  }
  const title = module === 'rfqs' ? 'New request for quotation' : 'New tender package';
  if (loading) return <div className="space-y-4" role="status" aria-label="Loading sourcing options"><Skeleton className="h-20" /><Skeleton className="h-72" /></div>;
  if (loadError) return <LoadError title="Sourcing options could not load" message={loadError} backHref={`/modules/${module}`} backLabel={module === 'rfqs' ? 'RFQs' : 'Tenders'} onRetry={() => setRetryKey(value => value + 1)} />;
  if (requisitions.length === 0) return <Card><EmptyState title="No approved requisitions available" description="Approve a requisition before creating a sourcing opportunity." action={<Button asChild variant="outline"><Link href={`/modules/${module}`}>Back to opportunities</Link></Button>} /></Card>;
  return (
    <>
      <Link href={`/modules/${module}`} className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-teal-800">← {module === 'rfqs' ? 'RFQs' : 'Tenders'}</Link>
      <PageHeader eyebrow={module === 'rfqs' ? 'Supplier sourcing' : 'Competitive tender'} title={title} description="Choose an approved requisition, set the bid window, and invite eligible suppliers." />
      <form onSubmit={submit} className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,20rem)]">
        <div className="min-w-0 space-y-5">
        <Card className="space-y-5 p-5 sm:p-6">
        <FormField id="requisition" label="Approved requisition" required hint="Only approved requisitions can start a sourcing process."><Combobox id="requisition" required options={requisitions.map((item) => ({ value: item.id, label: `${item.number} · ${item.title} · ${Number(item.amount ?? 0).toLocaleString('id-ID')} IDR` }))} value={selected} onValueChange={(value) => { setSelected(value); setVendorIds([]); }} placeholder="Select a requisition" searchPlaceholder="Find a requisition…" emptyText="No approved requisitions found." /></FormField>
        <div className="grid gap-5 sm:grid-cols-2"><FormField id="opportunity-title" label="Opportunity title" required><Input id="opportunity-title" name="title" minLength={3} maxLength={200} required placeholder="Enter a clear, descriptive title" /></FormField>
        {module === 'tenders' && (
          <FormField id="tender-mode" label="Tender type"><Select value={mode} onValueChange={(value) => setMode(value as 'OPEN' | 'RESTRICTED')}><SelectTrigger id="tender-mode"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="OPEN">Open to all eligible vendors</SelectItem><SelectItem value="RESTRICTED">Invite selected vendors</SelectItem></SelectContent></Select></FormField>
        )}</div>
        <FormField id="opportunity-description" label="Description and specifications" hint="Include scope, deliverables, and any supplier instructions."><Textarea id="opportunity-description" name="description" maxLength={10000} rows={5} placeholder="Describe the work, specifications, and expected outcomes" /></FormField>
        <div className="grid gap-5 sm:grid-cols-2">{module === 'tenders' && <FormField id="tender-starts" label="Registration and bidding opens" required><DateField id="tender-starts" name="startsAt" type="datetime-local" required /></FormField>}
        <FormField id="bid-deadline" label="Bid deadline" required><DateField id="bid-deadline" name="dueAt" type="datetime-local" required /></FormField></div>
        {mode === 'RESTRICTED' && <VendorEligibilitySelector vendors={eligible} selectedIds={vendorIds} onChange={setVendorIds} />}
        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-5"><Button type="button" variant="outline" asChild><Link href={`/modules/${module}`}>Cancel</Link></Button><Button type="submit" disabled={busy || !selected || (mode === 'RESTRICTED' && vendorIds.length === 0)}>{busy ? 'Saving…' : 'Create opportunity'}</Button></div>
        </Card>
        </div>
        <Card className="h-fit p-5 text-sm xl:sticky xl:top-24" aria-label="Opportunity summary"><h2 className="font-semibold text-slate-900">Package summary</h2><dl className="mt-4 space-y-4"><div><dt className="text-xs font-medium text-slate-400">Requisition</dt><dd className="mt-1 font-medium text-slate-800">{requisition ? `${requisition.number} · ${requisition.title}` : 'Select a requisition'}</dd></div><div><dt className="text-xs font-medium text-slate-400">Estimated value</dt><dd className="mt-1 font-semibold text-slate-900">{requisition ? `${Number(requisition.amount ?? 0).toLocaleString('id-ID')} IDR` : '—'}</dd></div><div><dt className="text-xs font-medium text-slate-400">Access</dt><dd className="mt-1 font-medium">{mode === 'OPEN' ? 'Open tender' : `Restricted · ${vendorIds.length} invited`}</dd></div><div><dt className="text-xs font-medium text-slate-400">Eligible suppliers</dt><dd className="mt-1 font-medium">{requisition ? eligible.length : '—'}</dd></div></dl><p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-5 text-slate-500">Publication and supplier access follow the approval and document workflow after this draft is created.</p></Card>
        {error && (
          <p role="alert" className="text-sm text-red-600 lg:col-span-2">
            {error}
          </p>
        )}
      </form>
    </>
  );
}
