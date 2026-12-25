'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MoreHorizontal, Search } from 'lucide-react';
import { api } from '@/lib/api';

type Vendor = { id: string; name: string; email: string; status: string; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[] };

export default function VendorsPage() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<string | null>(null);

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
    <div className="mb-8"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Supplier network</p><h1 className="mt-1 text-3xl font-bold">Vendors</h1><p className="mt-2 text-slate-500">Review company profiles, documents and eligibility.</p></div>
    <div className="card overflow-hidden">
      <div className="border-b p-4"><label className="relative block max-w-md"><Search className="absolute left-3 top-2.5 text-slate-400" size={18} /><input className="field pl-10" aria-label="Search vendors" placeholder="Search vendors" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
      {loading ? <div className="space-y-3 p-6">{[1, 2, 3].map(item => <div key={item} className="h-12 animate-pulse rounded bg-slate-100" />)}</div> : error ? <p role="alert" className="p-6 text-red-600">{error}</p> : vendors.length === 0 ? <p className="p-8 text-center text-slate-500">No vendors found.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Vendor</th><th className="p-4">Email</th><th className="p-4">Categories</th><th className="p-4">Status</th><th className="p-4"><span className="sr-only">Actions</span></th></tr></thead><tbody className="divide-y">{vendors.map(vendor => <tr key={vendor.id}><td className="p-4 font-medium">{vendor.name}</td><td className="p-4">{vendor.email}</td><td className="p-4">{vendor.categories.map(item => item.category.name).join(', ') || '—'}</td><td className="p-4">{vendor.blacklisted ? 'Blacklisted' : vendor.status === 'APPROVED' && !vendor.eligible ? 'Not eligible' : vendor.status.replaceAll('_', ' ')}</td><td className="relative p-4"><button aria-label={`Actions for ${vendor.name}`} onClick={() => setMenu(current => current === vendor.id ? null : vendor.id)}><MoreHorizontal size={19} /></button>{menu === vendor.id && <div className="absolute right-4 z-10 w-36 rounded-lg border bg-white p-1 shadow-lg"><Link href={`/vendors/${vendor.id}`} className="block rounded px-3 py-2 hover:bg-slate-100">Review vendor</Link></div>}</td></tr>)}</tbody></table></div>}
    </div>
  </>;
}
