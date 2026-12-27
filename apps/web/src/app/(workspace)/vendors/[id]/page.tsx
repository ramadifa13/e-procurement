'use client';

import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { DocumentPanel } from '@/components/document-panel';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { MultiSelect } from '@/components/ui/multi-select';
import { DetailHeader } from '@/components/ui/detail-header';
import { LoadError } from '@/components/ui/load-error';
import { Textarea } from '@/components/ui/textarea';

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
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyMoreBusy, setHistoryMoreBusy] = useState(false);
  const [historyError, setHistoryError] = useState('');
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

  async function reloadHistory() {
    if (!id) return;
    setHistoryLoading(true);
    try {
      const result = await api<{ items: VendorHistory[]; total: number }>(`/operations/vendors/${id}/history?page=1`);
      setHistory(result.items);
      setHistoryTotal(result.total);
      setHistoryPage(1);
      setHistoryError('');
    } catch (cause) {
      setHistoryError(cause instanceof Error ? cause.message : 'Unable to load vendor history');
    } finally {
      setHistoryLoading(false);
    }
  }

  async function loadMoreHistory() {
    if (!id || historyMoreBusy) return;
    setHistoryMoreBusy(true);
    try {
      const page = historyPage + 1;
      const result = await api<{ items: VendorHistory[]; total: number }>(`/operations/vendors/${id}/history?page=${page}`);
      setHistory(current => [...current, ...result.items.filter(item => !current.some(existing => existing.id === item.id))]);
      setHistoryTotal(result.total);
      setHistoryPage(page);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to load older history');
    } finally {
      setHistoryMoreBusy(false);
    }
  }

  useEffect(() => {
    if (!id) return;
    let active = true;
    setError('');
    setVendor(null);
    setRole('');
    setHistory([]);
    setHistoryTotal(0);
    setHistoryPage(1);
    setHistoryError('');
    setHistoryLoading(true);
    void Promise.all([
      api<Vendor>(`/operations/vendors/${id}`),
      api<Category[]>('/operations/categories'),
      api<{ role: string }>('/operations/me'),
    ])
      .then(([vendorResult, categoryResult, profile]) => {
        if (!active) return;
        setVendor(vendorResult);
        setCategoryIds(vendorResult.categories.map((item) => item.categoryId));
        setCategories(categoryResult);
        setRole(profile.role);
      })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load vendor'); });
    void api<{ items: VendorHistory[]; total: number }>(`/operations/vendors/${id}/history?page=1`)
      .then((result) => { if (active) { setHistory(result.items); setHistoryTotal(result.total); setHistoryPage(1); setHistoryError(''); } })
      .catch((cause) => { if (active) setHistoryError(cause instanceof Error ? cause.message : 'Unable to load vendor history'); })
      .finally(() => { if (active) setHistoryLoading(false); });
    return () => { active = false; };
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
      void reloadHistory();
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
  if (error) return <LoadError title="Vendor details could not load" message={error} backHref="/vendors" backLabel="Vendors" />;
  if (!vendor || !id) return <div className="space-y-4" role="status" aria-label="Loading vendor"><div className="skeleton h-24" /><div className="skeleton h-64" /></div>;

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
      <DetailHeader backHref="/vendors" backLabel="Vendors" eyebrow="Supplier workspace · Vendor profile and review" title={vendor.name} description={vendor.email} status={<Badge variant={!vendor.active || vendor.blacklisted || vendor.status === 'REJECTED' ? 'destructive' : vendor.status === 'APPROVED' && vendor.eligible ? 'success' : 'warning'}>{!vendor.active
            ? 'Inactive'
            : vendor.blacklisted
            ? 'Blacklisted'
            : vendor.status === 'APPROVED' && !vendor.eligible
              ? 'Not eligible: renew documents'
              : vendor.status.replaceAll('_', ' ')}</Badge>} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6"><h2 className="text-lg font-semibold">Company details</h2><p className="mt-1 text-sm text-slate-500">Registration and contact information</p></div>
          <dl className="grid gap-3 p-5 text-sm sm:grid-cols-2 sm:p-6">
            <div className="rounded-2xl border border-slate-100 bg-white p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tax ID</dt>
              <dd className="mt-1 break-words font-medium text-slate-800">{vendor.taxId || 'Not provided'}</dd>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</dt>
              <dd className="mt-1 font-medium text-slate-800">{vendor.phone || 'Not provided'}</dd>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-white p-4 sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Address</dt>
              <dd className="mt-1 whitespace-pre-wrap font-medium text-slate-800">{vendor.address || 'Not provided'}</dd>
            </div>
          </dl>
        </Card>
        <Card className="p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Vendor review</p><h2 className="mt-1 text-lg font-semibold">Categories and decision</h2>
          <label className="mt-4 grid gap-2 text-sm font-medium">Eligible categories<MultiSelect options={categories.map(category => ({ value: category.id, label: category.name }))} value={categoryIds} onValueChange={setCategoryIds} disabled={!canReview || busy} placeholder="Choose eligible categories" searchPlaceholder="Search categories…" /></label>
          {canReview && (
            <>
              <label className="mt-5 block text-sm font-medium">Review note<Textarea className="mt-1" value={reviewNote} onChange={(event) => setReviewNote(event.target.value)} placeholder="Required for approval, rejection or blacklisting" /></label>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => void update({}, 'Categories saved')}
                >
                  Save categories
                </Button>
                <Button
                  disabled={busy || vendor.blacklisted || reviewNote.trim().length < 3}
                  onClick={() => setConfirmation({ title: 'Approve vendor?', description: 'The vendor will be eligible for sourcing if its verified documents and categories are current.', changes: { status: 'APPROVED' }, message: 'Vendor approved' })}
                >
                  Approve
                </Button>
                <Button variant="outline"
                  disabled={busy || reviewNote.trim().length < 3}
                  onClick={() => setConfirmation({ title: 'Reject vendor?', description: 'The vendor profile will be marked as rejected. Record a clear review note before continuing.', changes: { status: 'REJECTED' }, message: 'Vendor rejected' })}
                >
                  Reject
                </Button>
                <Button variant="outline"
                  className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  disabled={busy || (!vendor.blacklisted && reviewNote.trim().length < 3)}
                  onClick={() => setConfirmation({ title: vendor.blacklisted ? 'Remove vendor blacklist?' : 'Blacklist vendor?', description: vendor.blacklisted ? 'This vendor may become eligible again after approval and document checks.' : 'This vendor will be blocked from sourcing opportunities. Record the reason in the review note.', changes: { blacklisted: !vendor.blacklisted }, message: vendor.blacklisted ? 'Blacklist removed' : 'Vendor blacklisted' })}
                >
                  {vendor.blacklisted ? 'Remove blacklist' : 'Blacklist'}
                </Button>
                <Button type="button"
                  variant="secondary"
                  disabled={busy || reviewNote.trim().length < 3}
                  onClick={() => setConfirmation({
                    title: vendor.active ? 'Deactivate vendor?' : 'Reactivate vendor?',
                    description: vendor.active ? 'The vendor will lose sourcing eligibility until reactivated.' : 'The vendor may become eligible again after document and approval checks.',
                    changes: { active: !vendor.active },
                    message: vendor.active ? 'Vendor deactivated' : 'Vendor reactivated',
                  })}
                >{vendor.active ? 'Deactivate' : 'Reactivate'}</Button>
              </div>
              <p className="mt-3 text-xs text-slate-500">
                Approval requires a category and at least one current, verified legal, tax or license
                document. Verify the file below before approving.
              </p>
            </>
          )}
        </Card>
      </div>
      <DocumentPanel target={{ vendorId: vendor.id }} editable={canUpload} vendorReview={canUpload} onUploaded={reload} />
      <Card className="mt-4 overflow-hidden">
        <h2 className="border-b p-5 text-lg font-semibold">Recent transactions</h2>
        <ul className="divide-y">
          {vendor.records.length ? (
            vendor.records.map((record) => (
              <li
                key={record.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
              >
                <a
                  className="font-medium text-teal-700"
                  href={`/modules/${record.type}/${record.id}`}
                >
                  {record.number}
                </a>
                <Badge variant={record.status === 'APPROVED' || record.status === 'AWARDED' ? 'success' : record.status === 'REJECTED' ? 'destructive' : 'secondary'}>{record.status.replaceAll('_', ' ')}</Badge>
              </li>
            ))
          ) : (
            <li className="p-5 text-sm text-slate-500">No transactions yet.</li>
          )}
        </ul>
      </Card>
      <Card className="mt-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Vendor history</h2>
        {historyLoading ? <div className="skeleton mt-4 h-16" role="status" aria-label="Loading vendor history" /> : historyError ? <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-rose-700" role="alert"><span>{historyError}</span><Button type="button" variant="outline" size="sm" onClick={() => void reloadHistory()}>Retry history</Button></div> : history.length === 0 ? <p className="mt-4 text-sm text-slate-500">No audit history yet.</p> : <ol className="mt-4 divide-y">{history.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><span className="font-medium">{item.action.replaceAll('_', ' ')}</span><time className="text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}</ol>}
        {!historyLoading && !historyError && history.length > 0 && historyPage * 100 < historyTotal && <Button type="button" variant="outline" size="sm" className="mt-4" disabled={historyMoreBusy} onClick={() => void loadMoreHistory()}>{historyMoreBusy ? 'Loading…' : 'Load older history'}</Button>}
      </Card>
    </>
  );
}
