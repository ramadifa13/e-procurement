'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { DocumentPanel } from '@/components/document-panel';
import { ConfirmationDialog } from '@/components/confirmation-dialog';

type Category = { id: string; name: string };
type Vendor = {
  id: string;
  name: string;
  email: string;
  taxId: string | null;
  address: string | null;
  phone: string | null;
  status: string;
  active: boolean;
  blacklisted: boolean;
  eligible: boolean;
  categories: { categoryId: string; category: Category }[];
  records: { id: string; number: string; type: string; status: string; amount: string | null }[];
};
type VendorHistory = { id: string; action: string; createdAt: string; before: unknown; after: unknown };

export default function VendorDetailPage() {
  const id = useParams<{ id: string }>()?.id;
  const [vendor, setVendor] = useState<Vendor | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [role, setRole] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<VendorHistory[]>([]);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    description: string;
    changes: Record<string, unknown>;
    message: string;
  } | null>(null);

  async function reload() {
    if (!id) return;
    const result = await api<Vendor>(`/operations/vendors/${id}`);
    setVendor(result);
    setCategoryIds(result.categories.map((item) => item.categoryId));
    setError('');
  }

  useEffect(() => {
    if (!id) return;
    void Promise.all([
      api<Vendor>(`/operations/vendors/${id}`),
      api<Category[]>('/operations/categories'),
      api<{ role: string }>('/operations/me'),
      api<VendorHistory[]>(`/operations/vendors/${id}/history`),
    ])
      .then(([vendorResult, categoryResult, profile, historyResult]) => {
        setVendor(vendorResult);
        setCategoryIds(vendorResult.categories.map((item) => item.categoryId));
        setCategories(categoryResult);
        setRole(profile.role);
        setHistory(historyResult);
      })
      .catch((cause) => setError(cause.message));
  }, [id]);

  async function update(changes: Record<string, unknown>, message: string) {
    if (!id) return;
    setBusy(true);
    try {
      await api(`/operations/vendors/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ categoryIds, reviewNote: reviewNote || undefined, ...changes }),
      });
      await reload();
      setReviewNote('');
      toast.success(message);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to update vendor');
    } finally {
      setBusy(false);
    }
  }

  const canReview = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(role);
  const canUpload = ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(role);
  if (error)
    return (
      <div role="alert" className="card p-6 text-red-600">
        {error}
      </div>
    );
  if (!vendor || !id) return <div className="card h-48 animate-pulse bg-slate-100" />;

  return (
    <>
      <ConfirmationDialog
        open={Boolean(confirmation)}
        title={confirmation?.title ?? ''}
        description={confirmation?.description ?? ''}
        confirmLabel="Continue"
        danger={
          confirmation?.changes.blacklisted === true || confirmation?.changes.status === 'REJECTED' || confirmation?.changes.active === false
        }
        busy={busy}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          if (!confirmation) return;
          const action = confirmation;
          setConfirmation(null);
          void update(action.changes, action.message);
        }}
      />
      <Link className="text-sm text-teal-700" href="/vendors">
        ← Vendors
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">
            Vendor review
          </p>
          <h1 className="mt-1 text-3xl font-bold">{vendor.name}</h1>
          <p className="mt-2 text-slate-500">{vendor.email}</p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-sm">
          {!vendor.active
            ? 'Inactive'
            : vendor.blacklisted
            ? 'Blacklisted'
            : vendor.status === 'APPROVED' && !vendor.eligible
              ? 'Not eligible: renew documents'
              : vendor.status.replaceAll('_', ' ')}
        </span>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-6">
          <h2 className="text-lg font-semibold">Company details</h2>
          <dl className="mt-4 grid gap-3 text-sm">
            <div>
              <dt className="text-slate-500">Tax ID</dt>
              <dd>{vendor.taxId || 'Not provided'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Phone</dt>
              <dd>{vendor.phone || 'Not provided'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Address</dt>
              <dd>{vendor.address || 'Not provided'}</dd>
            </div>
          </dl>
        </section>
        <section className="card p-6">
          <h2 className="text-lg font-semibold">Categories and decision</h2>
          <fieldset className="mt-4" disabled={!canReview || busy}>
            <legend className="text-sm font-medium">Eligible categories</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {categories.map((category) => (
                <label key={category.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={categoryIds.includes(category.id)}
                    onChange={(event) =>
                      setCategoryIds((current) =>
                        event.target.checked
                          ? [...current, category.id]
                          : current.filter((id) => id !== category.id)
                      )
                    }
                  />
                  {category.name}
                </label>
              ))}
            </div>
          </fieldset>
          {canReview && (
            <>
              <label className="mt-5 block text-sm font-medium">
                Review note
                <textarea
                  className="field mt-1"
                  value={reviewNote}
                  onChange={(event) => setReviewNote(event.target.value)}
                  placeholder="Required for approval, rejection or blacklisting"
                />
              </label>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() => void update({}, 'Categories saved')}
                >
                  Save categories
                </button>
                <button
                  className="btn"
                  disabled={busy || vendor.blacklisted || reviewNote.trim().length < 3}
                  onClick={() => void update({ status: 'APPROVED' }, 'Vendor approved')}
                >
                  Approve
                </button>
                <button
                  className="rounded-xl border px-4 py-2 disabled:opacity-50"
                  disabled={busy || reviewNote.trim().length < 3}
                  onClick={() => void update({ status: 'REJECTED' }, 'Vendor rejected')}
                >
                  Reject
                </button>
                <button
                  className="rounded-xl border border-red-200 px-4 py-2 text-red-700 disabled:opacity-50"
                  disabled={busy || (!vendor.blacklisted && reviewNote.trim().length < 3)}
                  onClick={() =>
                    void update(
                      { blacklisted: !vendor.blacklisted },
                      vendor.blacklisted ? 'Blacklist removed' : 'Vendor blacklisted'
                    )
                  }
                >
                  {vendor.blacklisted ? 'Remove blacklist' : 'Blacklist'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={busy || reviewNote.trim().length < 3}
                  onClick={() => setConfirmation({
                    title: vendor.active ? 'Deactivate vendor?' : 'Reactivate vendor?',
                    description: vendor.active ? 'The vendor will lose sourcing eligibility until reactivated.' : 'The vendor may become eligible again after document and approval checks.',
                    changes: { active: !vendor.active },
                    message: vendor.active ? 'Vendor deactivated' : 'Vendor reactivated',
                  })}
                >{vendor.active ? 'Deactivate' : 'Reactivate'}</button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Approval requires a category and at least one current, verified legal, tax or license
                document. Verify the file below before approving.
              </p>
            </>
          )}
        </section>
      </div>
      <DocumentPanel target={{ vendorId: vendor.id }} editable={canUpload} vendorReview={canUpload} onUploaded={reload} />
      <section className="card mt-6 overflow-hidden">
        <h2 className="border-b p-5 text-lg font-semibold">Recent transactions</h2>
        <ul className="divide-y">
          {vendor.records.length ? (
            vendor.records.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
              >
                <Link
                  className="font-medium text-teal-700"
                  href={`/modules/${record.type}/${record.id}`}
                >
                  {record.number}
                </Link>
                <span>{record.status.replaceAll('_', ' ')}</span>
              </li>
            ))
          ) : (
            <li className="p-5 text-sm text-slate-500">No transactions yet.</li>
          )}
        </ul>
      </section>
      <section className="card mt-6 p-6">
        <h2 className="text-lg font-semibold">Vendor history</h2>
        {history.length === 0 ? <p className="mt-4 text-sm text-slate-500">No audit history yet.</p> : <ol className="mt-4 divide-y">{history.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span className="font-medium">{item.action.replaceAll('_', ' ')}</span><time className="text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}</ol>}
      </section>
    </>
  );
}
