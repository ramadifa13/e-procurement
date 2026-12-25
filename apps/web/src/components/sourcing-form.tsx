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
      <h1 className="mb-8 mt-4 text-3xl font-bold">{title}</h1>
      <form onSubmit={submit} className="card max-w-3xl space-y-5 p-6">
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
        <label className="block text-sm font-medium">
          Title
          <input className="field mt-1" name="title" minLength={3} required />
        </label>
        <label className="block text-sm font-medium">
          Description and specifications
          <textarea className="field mt-1" name="description" />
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
        )}
        {module === 'tenders' && <label className="block text-sm font-medium">
          Registration and bidding opens
          <input className="field mt-1" name="startsAt" type="datetime-local" required />
        </label>}
        <label className="block text-sm font-medium">
          Bid deadline
          <input className="field mt-1" name="dueAt" type="datetime-local" required />
        </label>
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
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t pt-5">
          <Link href={`/modules/${module}`} className="rounded-xl border px-4 py-2">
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
