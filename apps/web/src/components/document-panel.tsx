'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, supabase } from '@/lib/api';

type Document = { id: string; name: string; mimeType: string; size: number; createdAt: string; expiresAt: string | null };
type Target = { recordId: string; vendorId?: never; invoiceId?: never } | { vendorId: string; recordId?: never; invoiceId?: never } | { invoiceId: string; recordId?: never; vendorId?: never };

export function DocumentPanel({ target, editable, purpose }: { target: Target; editable: boolean; purpose?: 'INVOICE' | 'PAYMENT_PROOF' }) {
  const [items, setItems] = useState<Document[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const path = target.recordId ? `/documents/record/${target.recordId}` : target.vendorId ? `/documents/vendor/${target.vendorId}` : `/documents/invoice/${target.invoiceId}`;
  const reload = () => api<Document[]>(path).then(setItems).catch(e => setError(e.message));
  useEffect(() => { void reload(); }, [path]);

  async function upload(file: File) {
    setBusy(true);
    try {
      const meta = { name: file.name, mimeType: file.type, size: file.size, purpose, ...target };
      const intent = await api<{ path: string; token: string; bucket: string }>('/documents/upload-intent', { method: 'POST', body: JSON.stringify(meta) });
      const result = await supabase().storage.from(intent.bucket).uploadToSignedUrl(intent.path, intent.token, file, { contentType: file.type });
      if (result.error) throw result.error;
      await api('/documents/complete', { method: 'POST', body: JSON.stringify({ ...meta, path: intent.path }) });
      toast.success('Document uploaded'); await reload();
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Upload failed'); }
    finally { setBusy(false); }
  }

  async function download(id: string) { try { const result = await api<{ url: string }>(`/documents/${id}/download`); window.open(result.url, '_blank', 'noopener,noreferrer'); } catch (err) { toast.error(err instanceof Error ? err.message : 'Download failed'); } }

  return <section className="card mt-6 p-6"><div className="flex flex-wrap items-center justify-between gap-4"><h2 className="text-lg font-semibold">Documents</h2>{editable && <label className={`btn cursor-pointer text-sm ${busy ? 'opacity-50' : ''}`}>Upload document<input className="sr-only" type="file" disabled={busy} accept=".pdf,.jpg,.jpeg,.png,.docx,.xlsx" onChange={e => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} /></label>}</div>{error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}<ul className="mt-4 divide-y">{items.length === 0 ? <li className="py-5 text-sm text-slate-500">No documents uploaded.</li> : items.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-medium">{item.name}</p><p className="text-slate-500">{Math.round(item.size / 1024)} KB · {new Date(item.createdAt).toLocaleDateString('id-ID')}</p></div><button className="text-teal-700 hover:underline" onClick={() => download(item.id)}>Download</button></li>)}</ul></section>;
}
