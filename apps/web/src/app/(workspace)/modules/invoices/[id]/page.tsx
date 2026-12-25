'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { DocumentPanel } from '@/components/document-panel';
type Invoice = { id: string; number: string; amount: string; dueAt: string; status: string; paymentReference: string | null; record: { id: string; number: string; title: string; amount: string | null; vendorId: string | null } };
export default function InvoicePage() {
  const { id } = useParams<{ id: string }>()!; const [invoice, setInvoice] = useState<Invoice | null>(null); const [role, setRole] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const reload = () => api<Invoice>(`/fulfillment/invoices/${id}`).then(setInvoice).catch(e => setError(e.message));
  useEffect(() => { void reload(); void api<{ role: string }>('/operations/me').then(profile => setRole(profile.role)).catch(e => setError(e.message)); }, [id]);
  async function action(kind: 'verify' | 'approve' | 'paid') { setBusy(true); try { const body = kind === 'paid' ? { paymentReference: prompt('Payment reference') } : undefined; if (kind === 'paid' && !body?.paymentReference) return; await api(`/fulfillment/invoices/${id}/${kind}`, { method: 'POST', body: body ? JSON.stringify(body) : undefined }); toast.success('Invoice updated'); await reload(); } catch (err) { toast.error(err instanceof Error ? err.message : 'Action failed'); } finally { setBusy(false); } }
  if (error) return <div role="alert" className="card p-8 text-red-600">{error}</div>;
  if (!invoice) return <div className="card h-52 animate-pulse bg-slate-100" />;
  const finance = ['SUPER_ADMIN', 'FINANCE'].includes(role); const approver = finance || role === 'MANAGEMENT';
  const purpose = invoice.status === 'SUBMITTED' && (role === 'VENDOR' || finance) ? 'INVOICE' : invoice.status === 'APPROVED' && finance ? 'PAYMENT_PROOF' : undefined;
  return <><Link href="/modules/invoices" className="text-sm text-teal-700">← Invoices</Link><div className="mt-4 flex flex-wrap items-start justify-between gap-4"><div><p className="text-sm font-semibold text-teal-700">{invoice.number}</p><h1 className="mt-1 text-3xl font-bold">Invoice details</h1></div><span className="rounded-full bg-teal-50 px-4 py-2 text-sm text-teal-700">{invoice.status.replaceAll('_', ' ')}</span></div><div className="mt-8 grid gap-6 lg:grid-cols-3"><section className="card p-6 lg:col-span-2"><h2 className="text-lg font-semibold">Invoice</h2><dl className="mt-5 grid gap-5 sm:grid-cols-2"><div><dt className="text-sm text-slate-500">Purchase order</dt><dd><Link className="text-teal-700 hover:underline" href={`/modules/orders/${invoice.record.id}`}>{invoice.record.number} · {invoice.record.title}</Link></dd></div><div><dt className="text-sm text-slate-500">Amount</dt><dd className="font-semibold">{Number(invoice.amount).toLocaleString('id-ID')} IDR</dd></div><div><dt className="text-sm text-slate-500">Due date</dt><dd>{new Date(invoice.dueAt).toLocaleDateString('id-ID')}</dd></div><div><dt className="text-sm text-slate-500">Payment reference</dt><dd>{invoice.paymentReference ?? '—'}</dd></div></dl></section><section className="card space-y-3 p-6"><h2 className="mb-4 text-lg font-semibold">Actions</h2>{invoice.status === 'SUBMITTED' && finance && <button className="btn w-full" disabled={busy} onClick={() => action('verify')}>Verify three-way match</button>}{invoice.status === 'IN_REVIEW' && approver && <button className="btn w-full" disabled={busy} onClick={() => action('approve')}>Approve invoice</button>}{invoice.status === 'APPROVED' && finance && <button className="btn w-full" disabled={busy} onClick={() => action('paid')}>Mark paid</button>}</section></div><DocumentPanel target={{ invoiceId: id }} editable={!!purpose} purpose={purpose} /></>;
}
