'use client';
import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { ClipboardCheck, PackageCheck, PackageOpen, Truck } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { BastPanel } from '@/components/bast-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateField } from '@/components/ui/date-field';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { DetailHeader } from '@/components/ui/detail-header';
import { DetailStat } from '@/components/ui/detail-stat';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { LoadError } from '@/components/ui/load-error';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
type Line = { id: string; description: string; unit: string; quantity: string };
type Order = { id: string; number: string; title: string; lines: Line[] };
type Receipt = { id: string; lineId: string; quantity: string; accepted: boolean; returned: boolean; returnReason: string | null; discrepancy: string | null; trackingNumber: string | null; deliveredAt: string | null; receivedAt: string; returnedAt: string | null; line: Line };
export default function ReceiptPage() {
  const { id } = useParams<{ id: string }>()!; const [order, setOrder] = useState<Order | null>(null); const [receipts, setReceipts] = useState<Receipt[]>([]); const [hasBast, setHasBast] = useState(false); const [role, setRole] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [returning, setReturning] = useState<Receipt | null>(null); const [returnReason, setReturnReason] = useState('');
  const reload = () => Promise.all([api<Order>(`/records/orders/${id}`), api<Receipt[]>(`/fulfillment/orders/${id}/receipts`), api<{ id: string } | null>(`/fulfillment/orders/${id}/bast`)]).then(([o, r, bast]) => { setOrder(o); setReceipts(r); setHasBast(Boolean(bast)); setError(''); }).catch(e => setError(e.message));
  useEffect(() => { void reload(); void api<{ role: string }>('/operations/me').then(p => setRole(p.role)).catch(e => setError(e.message)); }, [id]);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = event.currentTarget; setBusy(true); setError(''); const data = new FormData(form); try { await api(`/fulfillment/orders/${id}/receipts`, { method: 'POST', body: JSON.stringify({ lineId: String(data.get('lineId')), quantity: Number(data.get('quantity')), accepted: String(data.get('accepted')) === 'true', discrepancy: String(data.get('discrepancy')) || undefined, trackingNumber: String(data.get('trackingNumber')) || undefined, deliveredAt: data.get('deliveredAt') ? new Date(String(data.get('deliveredAt'))).toISOString() : undefined }) }); toast.success('Receipt recorded'); form.reset(); await reload(); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to record receipt'); } finally { setBusy(false); } }
  async function confirmReturn() { if (!returning || returnReason.trim().length < 3) return; setBusy(true); try { await api(`/fulfillment/orders/${id}/receipts/${returning.id}/return`, { method: 'POST', body: JSON.stringify({ reason: returnReason.trim() }) }); toast.success('Receipt returned'); setReturning(null); setReturnReason(''); await reload(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Unable to return receipt'); } finally { setBusy(false); } }
  if (error && !order) return <LoadError title="Receipt details could not load" message={error} backHref="/modules/receipts" backLabel="Receipts" />; if (!order) return <div className="space-y-4" role="status" aria-label="Loading receipt"><div className="skeleton h-24" /><div className="skeleton h-72" /></div>;
  const canReturn = !hasBast && ['WAREHOUSE', 'PROCUREMENT_MANAGER', 'SUPER_ADMIN'].includes(role);
  const canReceive = ['WAREHOUSE', 'SUPER_ADMIN'].includes(role);
  const accepted = receipts.filter(item => item.accepted && !item.returned);
  const acceptedQuantity = accepted.reduce((sum, item) => sum + Number(item.quantity), 0);
  const pendingLines = order.lines.filter(line => accepted.filter(item => item.lineId === line.id).reduce((sum, item) => sum + Number(item.quantity), 0) < Number(line.quantity)).length;

  return <>
    <ConfirmationDialog open={Boolean(returning)} title="Return accepted goods?" description="This receipt will no longer count toward accepted quantity or invoice matching." confirmLabel="Return goods" danger busy={busy} confirmDisabled={returnReason.trim().length < 3} onCancel={() => { setReturning(null); setReturnReason(''); }} onConfirm={() => void confirmReturn()}>
      <FormField id="return-reason" label="Return reason" required><Textarea id="return-reason" value={returnReason} onChange={event => setReturnReason(event.target.value)} minLength={3} required /></FormField>
    </ConfirmationDialog>
    <DetailHeader backHref="/modules/receipts" backLabel="Receipts" eyebrow="Fulfillment · Goods and services receipt" title={order.number} description={order.title} status={<Badge variant={hasBast ? 'success' : pendingLines ? 'warning' : 'info'}>{hasBast ? 'Handover issued' : pendingLines ? 'Receiving in progress' : 'Ready for handover'}</Badge>} />
    {error && <Alert variant="destructive" className="mb-5"><AlertDescription>{error}</AlertDescription></Alert>}
    <div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <DetailStat icon={PackageOpen} label="Ordered items" value={order.lines.length} detail="Purchase order lines" tone="indigo" />
      <DetailStat icon={PackageCheck} label="Accepted quantity" value={acceptedQuantity.toLocaleString('id-ID')} detail="Excludes returned goods" tone="teal" />
      <DetailStat icon={Truck} label="Receipt records" value={receipts.length} detail="Delivery and inspection entries" tone="sky" />
      <DetailStat icon={ClipboardCheck} label="Pending items" value={pendingLines} detail={hasBast ? 'Handover complete' : 'Awaiting full acceptance'} tone="amber" />
    </div>
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(20rem,1fr)]">
      <div className="min-w-0 space-y-5">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-100 bg-gradient-to-r from-teal-50/80 to-white px-5 py-4 sm:px-6"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Purchase order</p><h2 className="mt-1 text-lg font-semibold text-slate-900">Ordered items</h2><p className="mt-1 text-sm text-slate-600">Accepted quantities compared with the order.</p></div>
          <ul className="divide-y divide-slate-100 px-5 sm:px-6">{order.lines.map(line => { const received = accepted.filter(item => item.lineId === line.id).reduce((sum, item) => sum + Number(item.quantity), 0); const percent = Number(line.quantity) > 0 ? Math.min(100, received / Number(line.quantity) * 100) : 0; return <li className="py-4" key={line.id}><div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-900">{line.description}</p><p className="mt-1 text-xs text-slate-500">{line.unit} · {Math.round(percent)}% accepted</p></div><Badge variant={percent >= 100 ? 'success' : 'info'}>{received.toLocaleString('id-ID')} / {Number(line.quantity).toLocaleString('id-ID')}</Badge></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`${line.description} received`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}><div className="h-full rounded-full bg-gradient-to-r from-teal-600 to-cyan-500" style={{ width: `${percent}%` }} /></div></li>; })}</ul>
        </Card>
        <Card className="overflow-hidden p-0"><div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6"><h2 className="text-lg font-semibold text-slate-900">Receipt activity</h2><p className="mt-1 text-sm text-slate-600">Delivery, inspection and return history.</p></div>
          {receipts.length === 0 ? <p className="px-5 py-8 text-center text-sm text-slate-500 sm:px-6">No receipts have been recorded yet.</p> : <ol className="divide-y divide-slate-100 px-5 sm:px-6">{receipts.map(item => <li className="py-4" key={item.id}><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="break-words text-sm font-semibold text-slate-900">{item.line.description}</p><p className="mt-1 text-xs text-slate-500">{Number(item.quantity).toLocaleString('id-ID')} {item.line.unit} · {formatDateTime(item.returnedAt ?? item.deliveredAt ?? item.receivedAt)}</p></div><div className="flex items-center gap-2"><Badge variant={item.returned || !item.accepted ? 'destructive' : 'success'}>{item.returned ? 'Returned' : item.accepted ? 'Accepted' : 'Rejected'}</Badge>{canReturn && item.accepted && !item.returned && <Button type="button" variant="outline" size="sm" className="border-rose-200 text-rose-700 hover:bg-rose-50" disabled={busy} onClick={() => setReturning(item)}>Return</Button>}</div></div>{(item.trackingNumber || item.discrepancy || item.returnReason) && <div className="mt-3 grid gap-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600 sm:grid-cols-2">{item.trackingNumber && <p><span className="font-semibold text-slate-800">Tracking:</span> {item.trackingNumber}</p>}{item.discrepancy && <p><span className="font-semibold text-slate-800">Discrepancy:</span> {item.discrepancy}</p>}{item.returnReason && <p className="sm:col-span-2"><span className="font-semibold text-slate-800">Return reason:</span> {item.returnReason}</p>}</div>}</li>)}</ol>}
        </Card>
      </div>
      <div className="min-w-0 space-y-5">
        {canReceive && <Card className="overflow-hidden border-teal-100 p-0"><div className="bg-gradient-to-r from-teal-700 to-cyan-700 px-5 py-4 text-white sm:px-6"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-100">Warehouse workflow</p><h2 className="mt-1 text-lg font-semibold">Record receipt</h2><p className="mt-1 text-sm text-teal-50">Capture delivery and quality information.</p></div><form onSubmit={submit} className="space-y-4 p-5 sm:p-6"><FormField id="receipt-line" label="Order item" required><Select name="lineId" required><SelectTrigger id="receipt-line"><SelectValue placeholder="Select item" /></SelectTrigger><SelectContent>{order.lines.map(line => <SelectItem key={line.id} value={line.id}>{line.description}</SelectItem>)}</SelectContent></Select></FormField><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><FormField id="receipt-quantity" label="Quantity received" required><Input id="receipt-quantity" name="quantity" type="number" min="0.001" step="0.001" required /></FormField><FormField id="receipt-quality" label="Quality check"><Select name="accepted" defaultValue="true"><SelectTrigger id="receipt-quality"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="true">Accepted</SelectItem><SelectItem value="false">Rejected / discrepancy</SelectItem></SelectContent></Select></FormField></div><FormField id="receipt-discrepancy" label="Discrepancy note"><Textarea id="receipt-discrepancy" name="discrepancy" rows={3} /></FormField><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"><FormField id="receipt-tracking" label="Tracking number"><Input id="receipt-tracking" name="trackingNumber" /></FormField><FormField id="receipt-delivered" label="Delivered at"><DateField id="receipt-delivered" name="deliveredAt" type="datetime-local" /></FormField></div><Button type="submit" className="w-full" disabled={busy || order.lines.length === 0}>{busy ? 'Saving receipt…' : 'Save receipt'}</Button></form></Card>}
        <BastPanel orderId={id} onIssued={() => setHasBast(true)} />
      </div>
    </div>
  </>;
}
