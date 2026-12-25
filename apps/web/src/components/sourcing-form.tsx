'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';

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
  const router = useRouter();
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selected, setSelected] = useState('');
  const [mode, setMode] = useState<'OPEN' | 'RESTRICTED'>(
    module === 'rfqs' ? 'RESTRICTED' : 'OPEN'
  );
  const [vendorIds, setVendorIds] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    Promise.all([
      api<{ items: Requisition[] }>('/records/requisitions?status=APPROVED&pageSize=100'),
      api<Vendor[]>('/operations/vendors'),
    ])
      .then(([records, vendorRows]) => {
        setRequisitions(records.items);
        setVendors(vendorRows);
      })
      .catch((e) => setError(e.message));
  }, []);
  const requisition = requisitions.find((item) => item.id === selected);
  const eligible = vendors.filter(
    (vendor) =>
      vendor.status === 'APPROVED' &&
      !vendor.blacklisted &&
      vendor.categories.some((item) => item.categoryId === requisition?.categoryId)
  );
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      router.push(`/modules/${module}/${record.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create opportunity');
    } finally {
      setBusy(false);
    }
  }
  const title = module === 'rfqs' ? 'New request for quotation' : 'New tender package';
  return (
    <>
      <Link href={`/modules/${module}`} className="text-sm text-teal-700">
        ← {module === 'rfqs' ? 'RFQs' : 'Tenders'}
      </Link>
      <div className="mb-6 mt-3"><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1><p className="mt-2 text-sm text-slate-600">Choose an approved requisition, set the bid window, and invite eligible suppliers.</p></div>
      <form onSubmit={submit} className="card grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,18rem)] lg:gap-8">
        <div className="min-w-0 space-y-5">
        <label className="block text-sm font-medium">
          Approved requisition
          <select
            className="field mt-1"
            required
            value={selected}
            onChange={(event) => {
              setSelected(event.target.value);
              setVendorIds([]);
            }}
          >
            <option value="">Select requisition</option>
            {requisitions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.number} · {item.title} · {Number(item.amount ?? 0).toLocaleString('id-ID')}{' '}
                IDR
              </option>
            ))}
          </select>
        </label>
        <div className="grid gap-5 sm:grid-cols-2"><label className="block text-sm font-medium">
          Title
          <input className="field mt-1" name="title" minLength={3} maxLength={200} required />
        </label>
        {module === 'tenders' && (
          <label className="block text-sm font-medium">
            Tender type
            <select
              className="field mt-1"
              value={mode}
              onChange={(event) => setMode(event.target.value as 'OPEN' | 'RESTRICTED')}
            >
              <option value="OPEN">Open</option>
              <option value="RESTRICTED">Restricted</option>
            </select>
          </label>
        )}</div>
        <label className="block text-sm font-medium">
          Description and specifications
          <textarea className="field mt-1 min-h-28" name="description" maxLength={10000} />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">{module === 'tenders' && <label className="block text-sm font-medium">
          Registration and bidding opens
          <input className="field mt-1" name="startsAt" type="datetime-local" required />
        </label>}
        <label className="block text-sm font-medium">
          Bid deadline
          <input className="field mt-1" name="dueAt" type="datetime-local" required />
        </label></div>
        {mode === 'RESTRICTED' && (
          <fieldset className="rounded-xl border p-4">
            <legend className="px-2 text-sm font-semibold">Invite approved vendors</legend>
            {eligible.length === 0 ? (
              <p className="text-sm text-slate-500">
                No approved vendors match this requisition category.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {eligible.map((vendor) => (
                  <label className="flex items-center gap-2 text-sm" key={vendor.id}>
                    <input
                      type="checkbox"
                      checked={vendorIds.includes(vendor.id)}
                      onChange={(event) =>
                        setVendorIds(
                          event.target.checked
                            ? [...vendorIds, vendor.id]
                            : vendorIds.filter((id) => id !== vendor.id)
                        )
                      }
                    />
                    {vendor.name}
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        )}
        </div>
        <aside className="self-start rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm lg:sticky lg:top-6" aria-label="Opportunity summary"><h2 className="font-semibold text-slate-900">Package summary</h2><dl className="mt-4 space-y-3"><div><dt className="text-slate-500">Requisition</dt><dd className="mt-1 font-medium">{requisition ? `${requisition.number} · ${requisition.title}` : 'Select a requisition'}</dd></div><div><dt className="text-slate-500">Estimated value</dt><dd className="mt-1 font-medium">{requisition ? `${Number(requisition.amount ?? 0).toLocaleString('id-ID')} IDR` : '—'}</dd></div><div><dt className="text-slate-500">Access</dt><dd className="mt-1 font-medium">{mode === 'OPEN' ? 'Open tender' : `Restricted · ${vendorIds.length} invited`}</dd></div><div><dt className="text-slate-500">Eligible suppliers</dt><dd className="mt-1 font-medium">{requisition ? eligible.length : '—'}</dd></div></dl><p className="mt-5 border-t pt-4 text-xs leading-5 text-slate-600">Publication and supplier access follow the approval and document workflow after this draft is created.</p></aside>
        {error && (
          <p role="alert" className="text-sm text-red-600 lg:col-span-2">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3 border-t pt-5 lg:col-span-2">
          <Link href={`/modules/${module}`} className="btn-secondary">
            Cancel
          </Link>
          <button
            className="btn"
            disabled={busy || !selected || (mode === 'RESTRICTED' && vendorIds.length === 0)}
          >
            {busy ? 'Saving...' : 'Create opportunity'}
          </button>
        </div>
      </form>
    </>
  );
}
