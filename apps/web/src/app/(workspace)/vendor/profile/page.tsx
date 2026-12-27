'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { DocumentPanel } from '@/components/document-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';

type Vendor = {
  id: string; name: string; email: string; taxId: string | null; address: string | null; phone: string | null;
  status: string; active: boolean; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[];
};

export default function VendorProfilePage() {
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; void api<Vendor>('/operations/vendors/me').then(result => { if (active) { setVendor(result); setError(''); } }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load vendor profile'); }); return () => { active = false; }; }, [retryKey]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const data = new FormData(event.currentTarget);
    try {
      await api('/operations/vendors/me', { method: 'PATCH', body: JSON.stringify({
        name: String(data.get('name')),
        taxId: String(data.get('taxId')) || undefined,
        address: String(data.get('address')) || undefined,
        phone: String(data.get('phone')) || undefined,
      }) });
      setVendor(await api<Vendor>('/operations/vendors/me'));
      toast.success('Profile submitted for review');
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to save profile'); }
    finally { setBusy(false); }
  }

  if (error) return <LoadError title="Vendor profile could not load" message={error} backHref="/dashboard" backLabel="Dashboard" onRetry={() => { setError(''); setRetryKey(value => value + 1); }} />;
  if (!vendor) return <Skeleton className="h-40" role="status" aria-label="Loading vendor profile" />;
  const status = !vendor.active ? 'Inactive' : vendor.blacklisted ? 'Blacklisted' : vendor.status === 'APPROVED' && !vendor.eligible ? 'Not eligible: renew documents' : vendor.status.replaceAll('_', ' ');

  return <>
    <PageHeader eyebrow="Vendor portal" title="Company profile" description="Keep your company details current for procurement teams and compliance review." />
    <Card className="mb-5 bg-gradient-to-r from-indigo-50 via-white to-cyan-50"><CardContent className="flex flex-wrap items-center justify-between gap-4 p-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Account status</p><p className="mt-1 font-semibold text-slate-900">{status}</p></div><Badge variant={vendor.status === 'APPROVED' && vendor.active && !vendor.blacklisted ? 'success' : 'secondary'}>{vendor.status.replaceAll('_', ' ')}</Badge><div className="min-w-0 flex-1 basis-full text-sm text-slate-600"><span className="font-medium text-slate-800">Categories:</span> {vendor.categories.map(item => item.category.name).join(', ') || 'None assigned'}</div></CardContent></Card>
    <Card className="max-w-3xl"><CardContent className="p-5 sm:p-6"><form onSubmit={submit} className="space-y-5">
      <FormField id="vendor-name" label="Company name" required><Input id="vendor-name" name="name" required minLength={2} defaultValue={vendor.name} /></FormField>
      <FormField id="vendor-email" label="Account email" hint="Contact support to change the account email."><Input id="vendor-email" value={vendor.email} readOnly aria-readonly="true" /></FormField>
      <div className="grid gap-5 sm:grid-cols-2"><FormField id="vendor-tax-id" label="Tax ID"><Input id="vendor-tax-id" name="taxId" defaultValue={vendor.taxId ?? ''} /></FormField><FormField id="vendor-phone" label="Phone"><Input id="vendor-phone" name="phone" type="tel" defaultValue={vendor.phone ?? ''} /></FormField></div>
      <FormField id="vendor-address" label="Address"><Textarea id="vendor-address" name="address" rows={4} defaultValue={vendor.address ?? ''} /></FormField>
      <div className="flex justify-end border-t pt-4"><Button disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</Button></div>
    </form></CardContent></Card>
    <DocumentPanel target={{ vendorId: vendor.id }} editable onUploaded={async () => setVendor(await api<Vendor>('/operations/vendors/me'))} />
  </>;
}
