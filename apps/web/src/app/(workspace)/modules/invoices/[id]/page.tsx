'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { DocumentPanel } from '@/components/document-panel';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
type Invoice = {
  id: string;
  number: string;
  amount: string;
  dueAt: string;
  status: string;
  paymentReference: string | null;
  history: { id: string; action: string; createdAt: string }[];
  record: {
    id: string;
    number: string;
    title: string;
    amount: string | null;
    vendorId: string | null;
  };
};
export default function InvoicePage() {
  const { id } = useParams<{ id: string }>()!;
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [confirmPaid, setConfirmPaid] = useState(false);
  const reload = () =>
    api<Invoice>(`/fulfillment/invoices/${id}`)
      .then(setInvoice)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void reload();
    void api<{ role: string }>('/operations/me')
      .then((profile) => setRole(profile.role))
      .catch((e) => setError(e.message));
  }, [id]);
  async function action(kind: 'verify' | 'approve' | 'paid') {
    setBusy(true);
    try {
      const body = kind === 'paid' ? { paymentReference: paymentReference.trim() } : undefined;
      if (kind === 'paid' && !body?.paymentReference) {
        toast.error('Payment reference is required');
        return;
      }
      await api(`/fulfillment/invoices/${id}/${kind}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      setConfirmPaid(false);
      toast.success('Invoice updated');
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }
  if (error)
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-rose-700">
        {error}
      </div>
    );
  if (!invoice) return <div className="space-y-4" role="status" aria-label="Loading invoice"><div className="skeleton h-24" /><div className="skeleton h-64" /></div>;
  const finance = ['SUPER_ADMIN', 'FINANCE'].includes(role);
  const approver = finance || role === 'MANAGEMENT';
  const purpose =
    invoice.status === 'SUBMITTED' && (role === 'VENDOR' || finance)
      ? 'INVOICE'
      : invoice.status === 'APPROVED' && finance
        ? 'PAYMENT_PROOF'
        : undefined;
  return (
    <>
      <Link href="/modules/invoices" className="mb-4 inline-flex text-sm font-medium text-slate-500 hover:text-teal-800">← Invoices</Link>
      <PageHeader eyebrow={invoice.number} title="Invoice details" description={`Due ${formatDate(invoice.dueAt)} · Purchase order ${invoice.record.number}`} actions={<Badge variant={invoice.status === 'PAID' || invoice.status === 'APPROVED' ? 'success' : invoice.status === 'REJECTED' ? 'destructive' : invoice.status === 'IN_REVIEW' || invoice.status === 'SUBMITTED' ? 'warning' : 'secondary'}>{invoice.status.replaceAll('_', ' ')}</Badge>} />
      <div className="mt-6 grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,.8fr)]">
        <Card className="p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Invoice summary</h2>
          <dl className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-slate-500">Purchase order</dt>
              <dd>
                <Link
                  className="text-teal-700 hover:underline"
                  href={`/modules/orders/${invoice.record.id}`}
                >
                  {invoice.record.number} · {invoice.record.title}
                </Link>
              </dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Amount</dt>
              <dd className="font-semibold">
                {Number(invoice.amount).toLocaleString('id-ID')} IDR
              </dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Due date</dt>
              <dd>{formatDate(invoice.dueAt)}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Payment reference</dt>
              <dd>{invoice.paymentReference ?? '—'}</dd>
            </div>
          </dl>
        </Card>
        <Card className="h-fit space-y-3 p-5 sm:p-6 xl:sticky xl:top-24">
          <h2 className="mb-4 text-lg font-semibold">Available actions</h2>
          {invoice.status === 'SUBMITTED' && finance && (
            <Button className="w-full" disabled={busy} onClick={() => void action('verify')}>
              Verify three-way match
            </Button>
          )}
          {invoice.status === 'IN_REVIEW' && approver && (
            <Button className="w-full" disabled={busy} onClick={() => void action('approve')}>
              Approve invoice
            </Button>
          )}
          {invoice.status === 'APPROVED' && finance && (
            <Button className="w-full" disabled={busy} onClick={() => setConfirmPaid(true)}>
              Mark paid
            </Button>
          )}
          {!((invoice.status === 'SUBMITTED' && finance) || (invoice.status === 'IN_REVIEW' && approver) || (invoice.status === 'APPROVED' && finance)) && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">No actions are available for your role and this invoice status.</p>}
        </Card>
      </div>
      <Card className="mt-4 p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Payment and verification history</h2>
        <ul className="mt-4 divide-y text-sm">
          {invoice.history.length === 0 ? <li className="py-3 text-slate-500">No history yet.</li> : invoice.history.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-3 py-3"><span>{item.action.replaceAll('_', ' ')}</span><time className="text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}
        </ul>
      </Card>
      <DocumentPanel target={{ invoiceId: id }} editable={!!purpose} purpose={purpose} />
      <ConfirmationDialog
        open={confirmPaid}
        title="Mark invoice as paid"
        description="Enter the payment reference before recording this irreversible payment transition."
        confirmLabel="Mark paid"
        busy={busy}
        onCancel={() => setConfirmPaid(false)}
        onConfirm={() => void action('paid')}
      >
        <FormField id="payment-reference" label="Payment reference" required><Input id="payment-reference" value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} required /></FormField>
      </ConfirmationDialog>
    </>
  );
}
