'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { DocumentPanel } from '@/components/document-panel';

type Vendor = {
  id: string; name: string; email: string; taxId: string | null; address: string | null; phone: string | null;
  status: string; active: boolean; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[];
};

export default function VendorProfilePage() {
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { void api<Vendor>('/operations/vendors/me').then(setVendor).catch(cause => setError(cause.message)); }, []);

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

  if (error) return <div role="alert" className="card p-6 text-red-600">{error}</div>;
  if (!vendor) return <div className="card h-40 animate-pulse bg-slate-100" />;
  const status = !vendor.active ? 'Inactive' : vendor.blacklisted ? 'Blacklisted' : vendor.status === 'APPROVED' && !vendor.eligible ? 'Not eligible: renew documents' : vendor.status.replaceAll('_', ' ');

  return <>
    <div className="mb-8"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Vendor portal</p><h1 className="mt-1 text-3xl font-bold">Company profile</h1></div>
    <div className="card mb-6 p-5 text-sm"><strong>Status:</strong> {status} · <strong>Categories:</strong> {vendor.categories.map(item => item.category.name).join(', ') || 'None assigned'}</div>
    <form onSubmit={submit} className="card max-w-3xl space-y-5 p-6">
      <label className="block text-sm font-medium">Company name<input className="field mt-1" name="name" required defaultValue={vendor.name} /></label>
      <label className="block text-sm font-medium">Email<input className="field mt-1 bg-slate-50" value={vendor.email} readOnly /></label>
      <div className="grid gap-5 sm:grid-cols-2"><label className="block text-sm font-medium">Tax ID<input className="field mt-1" name="taxId" defaultValue={vendor.taxId ?? ''} /></label><label className="block text-sm font-medium">Phone<input className="field mt-1" name="phone" defaultValue={vendor.phone ?? ''} /></label></div>
      <label className="block text-sm font-medium">Address<textarea className="field mt-1" name="address" defaultValue={vendor.address ?? ''} /></label>
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button>
    </form>
    <DocumentPanel target={{ vendorId: vendor.id }} editable onUploaded={async () => setVendor(await api<Vendor>('/operations/vendors/me'))} />
  </>;
}
