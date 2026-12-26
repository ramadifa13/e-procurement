'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, supabase } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ConfirmationDialog } from './confirmation-dialog';

type Document = { id: string; name: string; size: number; purpose: string | null; createdAt: string; expiresAt: string | null; verifiedAt: string | null; rejectedAt: string | null; verificationNote: string | null };
type Target = { recordId: string; vendorId?: never; invoiceId?: never; bidId?: never } | { vendorId: string; recordId?: never; invoiceId?: never; bidId?: never } | { invoiceId: string; recordId?: never; vendorId?: never; bidId?: never } | { bidId: string; recordId?: never; vendorId?: never; invoiceId?: never };

export function DocumentPanel({ target, editable, purpose, onUploaded, contractDocument = false, contractReview = false, vendorReview = false, heading = 'Documents' }: { target: Target; editable: boolean; purpose?: 'INVOICE' | 'PAYMENT_PROOF'; onUploaded?: () => void | Promise<void>; contractDocument?: boolean; contractReview?: boolean; vendorReview?: boolean; heading?: string }) {
  const [items, setItems] = useState<Document[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expiresOn, setExpiresOn] = useState('');
  const [vendorPurpose, setVendorPurpose] = useState<'LEGAL' | 'TAX' | 'LICENSE'>('LEGAL');
  const [review, setReview] = useState<{ id: string; decision: 'VERIFIED' | 'REJECTED' } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const path = target.recordId ? `/documents/record/${target.recordId}` : target.vendorId ? `/documents/vendor/${target.vendorId}` : target.invoiceId ? `/documents/invoice/${target.invoiceId}` : `/documents/bid/${target.bidId}`;
  const reload = () => api<Document[]>(path).then(data => { setItems(data); setError(''); }).catch(error => setError(error.message));
  useEffect(() => { void reload(); }, [path]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const meta = { name: file.name, mimeType: file.type, size: file.size, purpose: target.vendorId ? vendorPurpose : target.bidId ? 'BID' : purpose, ...target, ...(target.vendorId && expiresOn ? { expiresAt: new Date(`${expiresOn}T23:59:59`).toISOString() } : {}) };
      const intent = await api<{ path: string; token: string; bucket: string }>('/documents/upload-intent', { method: 'POST', body: JSON.stringify(meta) });
      const result = await supabase().storage.from(intent.bucket).uploadToSignedUrl(intent.path, intent.token, file, { contentType: file.type });
      if (result.error) throw result.error;
      await api('/documents/complete', { method: 'POST', body: JSON.stringify({ ...meta, path: intent.path }) });
      toast.success('Document uploaded');
      setExpiresOn('');
      await reload();
      await onUploaded?.();
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Upload failed'); }
    finally { setBusy(false); }
  }

  async function download(id: string) {
    const tab = window.open('about:blank', '_blank');
    if (tab) tab.opener = null;
    try {
      const result = await api<{ url: string }>(`/documents/${id}/download`);
      if (tab) tab.location.href = result.url;
      else window.location.assign(result.url);
    } catch (error) { tab?.close(); toast.error(error instanceof Error ? error.message : 'Download failed'); }
  }

  async function submitReview() {
    if (!review || reviewNote.trim().length < 3) return;
    setBusy(true);
    try {
      await api(`/documents/${review.id}/${vendorReview ? 'verify-vendor' : 'verify-contract'}`, { method: 'POST', body: JSON.stringify({ decision: review.decision, note: reviewNote.trim() }) });
      toast.success(`Document ${review.decision.toLowerCase()}`);
      setReview(null); setReviewNote(''); await reload(); await onUploaded?.();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to review document'); }
    finally { setBusy(false); }
  }

  return <section className="card mt-6 p-6">
    <ConfirmationDialog open={Boolean(review)} title={review?.decision === 'VERIFIED' ? 'Verify document?' : 'Reject document?'} description="Record the review reason for the audit trail." confirmLabel={review?.decision === 'VERIFIED' ? 'Verify' : 'Reject'} danger={review?.decision === 'REJECTED'} busy={busy} confirmDisabled={reviewNote.trim().length < 3} onCancel={() => { setReview(null); setReviewNote(''); }} onConfirm={() => void submitReview()}><label className="mt-4 block text-sm font-medium">Review note<textarea className="field mt-1" value={reviewNote} onChange={event => setReviewNote(event.target.value)} minLength={3} maxLength={2000} required /></label></ConfirmationDialog>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-lg font-semibold">{heading}</h2>
      {editable && <div className="flex flex-wrap items-end gap-3">
        {target.vendorId && <><label className="text-sm">Document type<select aria-label="Vendor document type" className="field mt-1" value={vendorPurpose} onChange={event => setVendorPurpose(event.target.value as 'LEGAL' | 'TAX' | 'LICENSE')}><option value="LEGAL">Legal</option><option value="TAX">Tax</option><option value="LICENSE">License</option></select></label><label className="text-sm">Expiry date (optional)<input aria-label="Document expiry date" className="field mt-1" type="date" value={expiresOn} onChange={event => setExpiresOn(event.target.value)} /></label></>}
        <label className={`btn cursor-pointer text-sm ${busy ? 'opacity-50' : ''}`}>Upload document<input className="sr-only" type="file" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} /></label>
      </div>}
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
    <ul className="mt-4 divide-y">{items.length === 0 ? <li className="py-5 text-sm text-slate-500">No documents uploaded.</li> : items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div><p className="font-medium">{item.name}</p><p className="text-slate-500">{item.purpose ? `${item.purpose} · ` : ''}{Math.round(item.size / 1024)} KB · {formatDate(item.createdAt)}{item.expiresAt ? ` · Expires ${formatDate(item.expiresAt)}` : ''}{item.expiresAt && new Date(item.expiresAt) <= new Date() ? ' · Expired' : ''}</p>{(contractDocument || target.vendorId) && <p className="mt-1 text-xs text-slate-600">{item.verifiedAt ? 'Verified' : item.rejectedAt ? 'Rejected' : 'Pending review'}{item.verificationNote ? ` · ${item.verificationNote}` : ''}</p>}</div>
      <div className="flex flex-wrap gap-3"><button type="button" className="text-teal-700 hover:underline" onClick={() => void download(item.id)}>Download</button>{(contractReview || vendorReview) && <><button type="button" className="text-teal-700 hover:underline" onClick={() => setReview({ id: item.id, decision: 'VERIFIED' })}>Verify</button><button type="button" className="text-red-700 hover:underline" onClick={() => setReview({ id: item.id, decision: 'REJECTED' })}>Reject</button></>}</div>
    </li>)}</ul>
  </section>;
}
