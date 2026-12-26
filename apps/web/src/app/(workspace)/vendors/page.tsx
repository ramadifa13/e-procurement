'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MoreHorizontal, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from '@/components/confirmation-dialog';

type Vendor = { id: string; name: string; email: string; status: string; active: boolean; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[] };

export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<string | null>(null);
  const [canCreate, setCanCreate] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [phone, setPhone] = useState('');

  useEffect(() => { void api<{ role: string }>('/operations/me').then(profile => setCanCreate(['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role))).catch(() => setCanCreate(false)); }, []);
  async function createVendor() {
    if (name.trim().length < 2 || !email.includes('@')) return;
    setCreating(true);
    try {
      const vendor = await api<{ id: string }>('/operations/vendors', { method: 'POST', body: JSON.stringify({ name: name.trim(), email: email.trim(), ...(taxId.trim() ? { taxId: taxId.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) }) });
      toast.success('Vendor created'); setCreateOpen(false); router.push(`/vendors/${vendor.id}`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to create vendor'); }
    finally { setCreating(false); }
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<Vendor[]>(`/operations/vendors?search=${encodeURIComponent(search)}`)
      .then(data => { if (active) { setVendors(data); setError(''); } })
      .catch(cause => { if (active) setError(cause.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [search]);

  return <>
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Supplier network</p><h1 className="mt-1 text-3xl font-bold">Vendors</h1><p className="mt-2 text-slate-500">Review company profiles, documents and eligibility.</p></div>{canCreate && <button className="btn" type="button" onClick={() => setCreateOpen(true)}>Add vendor</button>}</div>
    <ConfirmationDialog open={createOpen} title="Add vendor" description="Create a supplier profile, then add categories and review its documents before approval." confirmLabel="Create vendor" busy={creating} confirmDisabled={name.trim().length < 2 || !email.includes('@')} onCancel={() => setCreateOpen(false)} onConfirm={() => void createVendor()}><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Company name<input className="field mt-1" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={200} required /></label><label className="block text-sm font-medium">Email<input className="field mt-1" type="email" value={email} onChange={event => setEmail(event.target.value)} required /></label><label className="block text-sm font-medium">Tax ID (optional)<input className="field mt-1" value={taxId} onChange={event => setTaxId(event.target.value)} maxLength={100} /></label><label className="block text-sm font-medium">Phone (optional)<input className="field mt-1" value={phone} onChange={event => setPhone(event.target.value)} maxLength={50} /></label></div></ConfirmationDialog>
    <div className="card overflow-hidden">
      <div className="border-b p-4"><label className="relative block max-w-md"><Search className="absolute left-3 top-2.5 text-slate-400" size={18} /><input className="field pl-10" aria-label="Search vendors" placeholder="Search vendors" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      {loading ? <div className="space-y-3 p-6">{[1, 2, 3].map(item => <div key={item} className="h-12 animate-pulse rounded bg-slate-100" />)}</div> : error ? <p role="alert" className="p-6 text-red-600">{error}</p> : vendors.length === 0 ? <p className="p-8 text-center text-slate-500">No vendors found.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Vendor</th><th className="p-4">Email</th><th className="p-4">Categories</th><th className="p-4">Status</th><th className="p-4"><span className="sr-only">Actions</span></th></tr></thead><tbody className="divide-y">{vendors.map(vendor => <tr key={vendor.id}><td className="p-4 font-medium">{vendor.name}</td><td className="p-4">{vendor.email}</td><td className="p-4">{vendor.categories.map(item => item.category.name).join(', ') || '—'}</td><td className="p-4">{!vendor.active ? 'Inactive' : vendor.blacklisted ? 'Blacklisted' : vendor.status === 'APPROVED' && !vendor.eligible ? 'Not eligible' : vendor.status.replaceAll('_', ' ')}</td><td className="relative p-4"><button aria-label={`Actions for ${vendor.name}`} onClick={() => setMenu(current => current === vendor.id ? null : vendor.id)}><MoreHorizontal size={19} /></button>{menu === vendor.id && <div className="absolute right-4 z-10 w-36 rounded-lg border bg-white p-1 shadow-lg"><Link href={`/vendors/${vendor.id}`} className="block rounded px-3 py-2 hover:bg-slate-100">Review vendor</Link></div>}</td></tr>)}</tbody></table></div>}
    </div>
  </>;
}
