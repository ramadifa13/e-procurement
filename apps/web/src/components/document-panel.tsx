'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Download, FileCheck2, FileText, FileX2 } from 'lucide-react';
import { api, supabase } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { ConfirmationDialog } from './confirmation-dialog';
import { Card } from './ui/card';
import { DateField } from './ui/date-field';
import { FileDropzone } from './ui/file-dropzone';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Textarea } from './ui/textarea';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { EmptyState } from './ui/empty-state';

type Document = { id: string; name: string; size: number; purpose: string | null; createdAt: string; expiresAt: string | null; verifiedAt: string | null; rejectedAt: string | null; verificationNote: string | null };
type Target = { recordId: string; vendorId?: never; invoiceId?: never; bidId?: never } | { vendorId: string; recordId?: never; invoiceId?: never; bidId?: never } | { invoiceId: string; recordId?: never; vendorId?: never; bidId?: never } | { bidId: string; recordId?: never; vendorId?: never; invoiceId?: never };

export function DocumentPanel({ target, editable, purpose, onUploaded, contractDocument = false, contractReview = false, vendorReview = false, heading = 'Documents' }: { target: Target; editable: boolean; purpose?: 'INVOICE' | 'PAYMENT_PROOF'; onUploaded?: () => void | Promise<void>; contractDocument?: boolean; contractReview?: boolean; vendorReview?: boolean; heading?: string }) {
  const [items, setItems] = useState<Document[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [expiresOn, setExpiresOn] = useState('');
  const [vendorPurpose, setVendorPurpose] = useState<'LEGAL' | 'TAX' | 'LICENSE'>('LEGAL');
  const [review, setReview] = useState<{ id: string; decision: 'VERIFIED' | 'REJECTED' } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const path = target.recordId ? `/documents/record/${target.recordId}` : target.vendorId ? `/documents/vendor/${target.vendorId}` : target.invoiceId ? `/documents/invoice/${target.invoiceId}` : `/documents/bid/${target.bidId}`;
  const reload = () => { setLoading(true); return api<Document[]>(path).then(data => { setItems(data); setError(''); }).catch(cause => { setItems([]); setError(cause instanceof Error ? cause.message : 'Unable to load documents'); }).finally(() => setLoading(false)); };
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

  return <Card className="mt-5 overflow-hidden p-0">
    <ConfirmationDialog open={Boolean(review)} title={review?.decision === 'VERIFIED' ? 'Verify document?' : 'Reject document?'} description="Record the review reason for the audit trail." confirmLabel={review?.decision === 'VERIFIED' ? 'Verify' : 'Reject'} danger={review?.decision === 'REJECTED'} busy={busy} confirmDisabled={reviewNote.trim().length < 3} onCancel={() => { setReview(null); setReviewNote(''); }} onConfirm={() => void submitReview()}><label className="mt-4 block text-sm font-medium">Review note<Textarea className="mt-1" value={reviewNote} onChange={event => setReviewNote(event.target.value)} minLength={3} maxLength={2000} required /></label></ConfirmationDialog>
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white px-5 py-4 sm:px-6">
      <div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Secure files</p><h2 className="mt-1 text-lg font-semibold">{heading}</h2><p className="mt-1 text-sm text-slate-500">Private documents, review status, and expiry information</p></div>
      {editable && <Badge variant="info">Uploads enabled</Badge>}
    </div>
    {editable && <div className="grid gap-3 border-b border-slate-100 bg-white p-5 sm:grid-cols-2 sm:p-6">{target.vendorId && <><label className="grid gap-2 text-sm font-medium text-slate-700">Document type<Select value={vendorPurpose} onValueChange={value => setVendorPurpose(value as 'LEGAL' | 'TAX' | 'LICENSE')}><SelectTrigger aria-label="Vendor document type"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="LEGAL">Legal</SelectItem><SelectItem value="TAX">Tax</SelectItem><SelectItem value="LICENSE">License</SelectItem></SelectContent></Select></label><label className="grid gap-2 text-sm font-medium text-slate-700">Expiry date (optional)<DateField aria-label="Document expiry date" value={expiresOn} onChange={event => setExpiresOn(event.target.value)} /></label></>}<FileDropzone className="sm:col-span-2" files={selectedFiles} onFilesChange={files => { setSelectedFiles(files); const file = files.at(-1); if (file) void upload(file).finally(() => setSelectedFiles([])); }} accept={['.pdf', '.jpg', '.jpeg', '.png', '.docx', '.xlsx']} multiple={false} busy={busy} /></div>}
    <div className="p-5 sm:p-6">{loading ? <div className="space-y-3" role="status" aria-label="Loading documents"><div className="skeleton h-14" /><div className="skeleton h-14" /></div> : error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void reload()}>Retry documents</Button></div> : items.length === 0 ? <EmptyState className="min-h-36" icon={FileText} title="No documents uploaded" description="Add a supporting document when one is available." /> : <ul className="grid gap-2">{items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 text-sm transition hover:border-slate-300">
      <div className="flex min-w-0 items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><FileText size={16} /></span><div className="min-w-0"><p className="truncate font-semibold text-slate-800">{item.name}</p><p className="mt-1 text-xs text-slate-500">{item.purpose ? `${item.purpose} · ` : ''}{Math.round(item.size / 1024)} KB · {formatDate(item.createdAt)}{item.expiresAt ? ` · Expires ${formatDate(item.expiresAt)}` : ''}{item.expiresAt && new Date(item.expiresAt) <= new Date() ? ' · Expired' : ''}</p>{(contractDocument || target.vendorId) && <div className="mt-2 flex flex-wrap items-center gap-2"><Badge variant={item.verifiedAt ? 'success' : item.rejectedAt ? 'destructive' : 'warning'}>{item.verifiedAt ? <><FileCheck2 size={12} className="mr-1" />Verified</> : item.rejectedAt ? <><FileX2 size={12} className="mr-1" />Rejected</> : 'Pending review'}</Badge>{item.verificationNote && <span className="text-xs text-slate-500">{item.verificationNote}</span>}</div>}</div></div>
      <div className="flex flex-wrap gap-1"><Button type="button" variant="ghost" size="sm" aria-label={`Download ${item.name}`} onClick={() => void download(item.id)}><Download size={14} />Download</Button>{(contractReview || vendorReview) && <><Button type="button" variant="ghost" size="sm" className="text-emerald-700 hover:bg-emerald-50" onClick={() => setReview({ id: item.id, decision: 'VERIFIED' })}>Verify</Button><Button type="button" variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" onClick={() => setReview({ id: item.id, decision: 'REJECTED' })}>Reject</Button></>}</div>
    </li>)}</ul>}</div>
  </Card>;
}
