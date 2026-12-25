'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, supabase } from '@/lib/api';

type Document = { id: string; name: string; size: number; purpose: string | null; createdAt: string; expiresAt: string | null };
type Target = { recordId: string; vendorId?: never; invoiceId?: never } | { vendorId: string; recordId?: never; invoiceId?: never } | { invoiceId: string; recordId?: never; vendorId?: never };

export function DocumentPanel({ target, editable, purpose, onUploaded }: { target: Target; editable: boolean; purpose?: 'INVOICE' | 'PAYMENT_PROOF'; onUploaded?: () => void | Promise<void> }) {
  const [items, setItems] = useState<Document[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [expiresOn, setExpiresOn] = useState('');
  const [vendorPurpose, setVendorPurpose] = useState<'LEGAL' | 'TAX' | 'LICENSE'>('LEGAL');
  const path = target.recordId ? `/documents/record/${target.recordId}` : target.vendorId ? `/documents/vendor/${target.vendorId}` : `/documents/invoice/${target.invoiceId}`;
  const reload = () => api<Document[]>(path).then(data => { setItems(data); setError(''); }).catch(error => setError(error.message));
  useEffect(() => { void reload(); }, [path]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const meta = { name: file.name, mimeType: file.type, size: file.size, purpose: target.vendorId ? vendorPurpose : purpose, ...target, ...(target.vendorId && expiresOn ? { expiresAt: new Date(`${expiresOn}T23:59:59`).toISOString() } : {}) };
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
    try {
      const result = await api<{ url: string }>(`/documents/${id}/download`);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Download failed'); }
  }

  return <section className="card mt-6 p-6">
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h2 className="text-lg font-semibold">Documents</h2>
      {editable && <div className="flex flex-wrap items-end gap-3">
        {target.vendorId && <><label className="text-sm">Document type<select aria-label="Vendor document type" className="field mt-1" value={vendorPurpose} onChange={event => setVendorPurpose(event.target.value as 'LEGAL' | 'TAX' | 'LICENSE')}><option value="LEGAL">Legal</option><option value="TAX">Tax</option><option value="LICENSE">License</option></select></label><label className="text-sm">Expiry date (optional)<input aria-label="Document expiry date" className="field mt-1" type="date" value={expiresOn} onChange={event => setExpiresOn(event.target.value)} /></label></>}
        <label className={`btn cursor-pointer text-sm ${busy ? 'opacity-50' : ''}`}>Upload document<input className="sr-only" type="file" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" onChange={event => { const file = event.target.files?.[0]; if (file) void upload(file); event.target.value = ''; }} /></label>
      </div>}
    </div>
    {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
    <ul className="mt-4 divide-y">{items.length === 0 ? <li className="py-5 text-sm text-slate-500">No documents uploaded.</li> : items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
      <div><p className="font-medium">{item.name}</p><p className="text-slate-500">{item.purpose ? `${item.purpose} · ` : ''}{Math.round(item.size / 1024)} KB · {new Date(item.createdAt).toLocaleDateString('id-ID')}{item.expiresAt ? ` · Expires ${new Date(item.expiresAt).toLocaleDateString('id-ID')}` : ''}{item.expiresAt && new Date(item.expiresAt) <= new Date() ? ' · Expired' : ''}</p></div>
      <button className="text-teal-700 hover:underline" onClick={() => download(item.id)}>Download</button>
    </li>)}</ul>
  </section>;
}
