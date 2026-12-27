'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { Banknote, CalendarDays, FileClock, ShoppingCart } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { DocumentPanel } from '@/components/document-panel';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DetailHeader } from '@/components/ui/detail-header';
import { DetailStat } from '@/components/ui/detail-stat';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';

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

const statusVariant = (status: string) =>
  ['PAID', 'APPROVED'].includes(status)
    ? 'success' as const
    : status === 'REJECTED'
      ? 'destructive' as const
      : ['IN_REVIEW', 'SUBMITTED', 'VERIFIED'].includes(status)
        ? 'warning' as const
        : 'secondary' as const;

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>()!;
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [pendingAction, setPendingAction] = useState<'verify' | 'approve' | null>(null);

  async function loadPage() {
    setError('');
    setInvoice(null);
    setRole('');
    try {
      const [invoiceResult, profile] = await Promise.all([
        api<Invoice>(`/fulfillment/invoices/${id}`),
        api<{ role: string }>('/operations/me'),
      ]);
      setInvoice(invoiceResult);
      setRole(profile.role);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load invoice details.');
    }
  }

  async function reloadInvoice() {
    try {
      setInvoice(await api<Invoice>(`/fulfillment/invoices/${id}`));
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to refresh invoice details.');
    }
  }

  useEffect(() => {
    void loadPage();
  }, [id]);

  async function action(kind: 'verify' | 'approve' | 'paid') {
    const reference = paymentReference.trim();
    if (kind === 'paid' && !reference) {
      toast.error('Payment reference is required');
      return;
    }
    setBusy(true);
    try {
      await api(`/fulfillment/invoices/${id}/${kind}`, {
        method: 'POST',
        body: kind === 'paid' ? JSON.stringify({ paymentReference: reference }) : undefined,
      });
      setConfirmPaid(false);
      setPendingAction(null);
      toast.success('Invoice updated');
      await reloadInvoice();
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  if (error) {
    return <LoadError title="Invoice details could not load" message={error} backHref="/modules/invoices" backLabel="Invoices" onRetry={() => void loadPage()} />;
  }

  if (!invoice) {
    return (
      <div className="space-y-4" role="status" aria-label="Loading invoice details">
        <div className="skeleton h-36" />
        <div className="grid gap-3 sm:grid-cols-3"><div className="skeleton h-28" /><div className="skeleton h-28" /><div className="skeleton h-28" /></div>
        <div className="grid gap-4 xl:grid-cols-2"><div className="skeleton h-64" /><div className="skeleton h-64" /></div>
      </div>
    );
  }

  const finance = ['SUPER_ADMIN', 'FINANCE'].includes(role);
  const approver = finance || role === 'MANAGEMENT';
  const purpose = invoice.status === 'SUBMITTED' && (role === 'VENDOR' || finance)
    ? 'INVOICE'
    : invoice.status === 'APPROVED' && finance
      ? 'PAYMENT_PROOF'
      : undefined;
  const canVerify = invoice.status === 'SUBMITTED' && finance;
  const canApprove = invoice.status === 'IN_REVIEW' && approver;
  const canMarkPaid = invoice.status === 'APPROVED' && finance;

  return (
    <>
      <DetailHeader
        backHref="/modules/invoices"
        backLabel="Invoices"
        eyebrow={`Accounts payable · ${invoice.number}`}
        title={invoice.number}
        description="Invoice record, purchase order reference, and payment workflow."
        status={<Badge variant={statusVariant(invoice.status)}>{invoice.status.replaceAll('_', ' ')}</Badge>}
      />

      <section aria-label="Invoice summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <DetailStat icon={Banknote} label="Invoice amount" value={`${Number(invoice.amount).toLocaleString('id-ID')} IDR`} detail="Submitted amount" tone="teal" />
        <DetailStat icon={CalendarDays} label="Due date" value={formatDate(invoice.dueAt)} detail="Payment due" tone="amber" />
        <DetailStat icon={FileClock} label="Payment reference" value={invoice.paymentReference || 'Not recorded'} detail={invoice.paymentReference ? 'Recorded by finance' : 'Added when payment is marked complete'} tone="indigo" />
      </section>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(19rem,.75fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><ShoppingCart size={18} /></span>
              <div><CardTitle>Purchase order</CardTitle><CardDescription>Source order linked to this supplier invoice</CardDescription></div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 pt-5 sm:grid-cols-2">
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Order number</p>
              <a className="mt-2 block break-words font-semibold text-teal-800 hover:underline" href={`/modules/orders/${invoice.record.id}`}>{invoice.record.number}</a>
            </div>
            <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Order title</p>
              <p className="mt-2 break-words font-medium text-slate-800">{invoice.record.title}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:col-span-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Purchase order value</p>
              <p className="mt-2 font-semibold text-slate-900">{invoice.record.amount ? `${Number(invoice.record.amount).toLocaleString('id-ID')} IDR` : 'Not provided'}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit overflow-hidden border-teal-100/80 xl:sticky xl:top-24">
          <CardHeader className="border-b border-teal-100 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/70">
            <p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Finance workflow</p>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>Next action</CardTitle>
              <Badge variant={statusVariant(invoice.status)}>{invoice.status.replaceAll('_', ' ')}</Badge>
            </div>
            <CardDescription>Available actions depend on your role and the current invoice state.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-5">
            {canVerify && <Button className="w-full" disabled={busy} onClick={() => setPendingAction('verify')}>{busy ? 'Verifying invoice…' : 'Verify three-way match'}</Button>}
            {canApprove && <Button className="w-full" disabled={busy} onClick={() => setPendingAction('approve')}>{busy ? 'Approving invoice…' : 'Approve invoice'}</Button>}
            {canMarkPaid && <Button className="w-full" disabled={busy} onClick={() => setConfirmPaid(true)}>Mark as paid</Button>}
            {!canVerify && !canApprove && !canMarkPaid && <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm leading-relaxed text-slate-600">No action is available for your role at this stage. The invoice remains visible for review.</p>}
          </CardContent>
        </Card>
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white">
            <div className="flex items-start gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><FileClock size={18} /></span><div><CardTitle>Payment and verification history</CardTitle><CardDescription>Audited status changes for this invoice</CardDescription></div></div>
          </CardHeader>
          <CardContent className="pt-2">
            {invoice.history.length === 0 ? (
              <p className="py-5 text-sm text-slate-500">No status changes have been recorded yet.</p>
            ) : (
              <ol className="divide-y divide-slate-100">
                {invoice.history.map((item, index) => (
                  <li key={item.id} className="flex gap-3 py-4">
                    <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${index === 0 ? 'bg-teal-50 text-teal-700' : 'bg-slate-100 text-slate-500'}`}><span className="text-xs font-bold">{invoice.history.length - index}</span></span>
                    <div className="min-w-0 flex-1"><p className="font-medium text-slate-800">{item.action.replaceAll('_', ' ')}</p><time className="mt-1 block text-xs text-slate-500">{formatDateTime(item.createdAt)}</time></div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
        <DocumentPanel target={{ invoiceId: id }} editable={!!purpose} purpose={purpose} />
      </div>

      <ConfirmationDialog open={Boolean(pendingAction)} title={pendingAction === 'verify' ? 'Verify this invoice?' : 'Approve this invoice?'} description={pendingAction === 'verify' ? 'Confirm that the purchase order, accepted receipt, and invoice match.' : 'The invoice will advance to the payment stage and the decision will be audited.'} confirmLabel={pendingAction === 'verify' ? 'Verify invoice' : 'Approve invoice'} busy={busy} onCancel={() => setPendingAction(null)} onConfirm={() => { if (pendingAction) void action(pendingAction); }} />
      <ConfirmationDialog
        open={confirmPaid}
        title="Mark invoice as paid?"
        description="Enter the payment reference. This change will be added to the audit history."
        confirmLabel="Confirm payment"
        busy={busy}
        confirmDisabled={!paymentReference.trim()}
        onCancel={() => setConfirmPaid(false)}
        onConfirm={() => void action('paid')}
      >
        <FormField id="payment-reference" label="Payment reference" required>
          <Input id="payment-reference" value={paymentReference} onChange={(event) => setPaymentReference(event.target.value)} required />
        </FormField>
      </ConfirmationDialog>
    </>
  );
}
