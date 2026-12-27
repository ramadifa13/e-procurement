'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { TemplatePrint } from './template-print';
import Link from 'next/link';
import { formatDate } from '@/lib/format';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { DateField } from './ui/date-field';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';
import { Textarea } from './ui/textarea';

type Milestone = { id: string; title: string; dueAt: string; amount: string; status: string; note: string | null };
type Obligation = { id: string; title: string; dueAt: string; status: string; note: string | null };
type Addendum = { id: string; number: string; description: string; deltaAmount: string; newDueAt: string | null; status: string; note: string | null };
type Contract = { id: string; number: string; title: string; description: string | null; status: string; startsAt: string | null; dueAt: string | null; amount: string | null; vendor: { name: string } | null; milestones: Milestone[]; obligations: Obligation[]; addenda: Addendum[]; children: { id: string; number: string; status: string; startsAt: string | null; dueAt: string | null }[] };
type FormKind = 'milestone' | 'obligation' | 'addendum';
type NoteAction = { title: string; description: string; path: string; method: 'POST' | 'PATCH'; body?: Record<string, string> };

export function ContractPanel({ id }: { id: string }) {
  const [contract, setContract] = useState<Contract | null>(null);
  const [role, setRole] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<FormKind | null>(null);
  const [noteAction, setNoteAction] = useState<NoteAction | null>(null);
  const [note, setNote] = useState('');
  const [terminateOpen, setTerminateOpen] = useState(false);
  const [terminationReason, setTerminationReason] = useState('');
  const [renewOpen, setRenewOpen] = useState(false);

  const reload = useCallback(async () => {
    try { setContract(await api<Contract>(`/contracts/${id}`)); setError(''); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load contract'); }
  }, [id]);
  useEffect(() => {
    void reload();
    void api<{ role: string }>('/operations/me').then(profile => setRole(profile.role)).catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load profile'));
  }, [reload]);

  async function act(path: string, method: 'POST' | 'PATCH', body?: object): Promise<boolean> {
    setBusy(true);
    try {
      await api(`/contracts/${id}/${path}`, { method, body: body ? JSON.stringify(body) : undefined });
      toast.success('Contract updated');
      await reload();
      return true;
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Action failed');
      return false;
    } finally { setBusy(false); }
  }
  function openNote(action: NoteAction) { setNoteAction(action); setNote(''); }
  async function confirmNote() {
    if (!noteAction || note.trim().length < 3) return;
    if (await act(noteAction.path, noteAction.method, { ...noteAction.body, note: note.trim() })) { setNoteAction(null); setNote(''); }
  }
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;
    const fields = new FormData(event.currentTarget);
    const body = form === 'addendum'
      ? { description: String(fields.get('description')), deltaAmount: Number(fields.get('deltaAmount')), newDueAt: fields.get('newDueAt') ? new Date(String(fields.get('newDueAt'))).toISOString() : undefined }
      : { title: String(fields.get('title')), dueAt: new Date(String(fields.get('dueAt'))).toISOString(), ...(form === 'milestone' ? { amount: Number(fields.get('amount')) } : {}) };
    if (await act(form === 'addendum' ? 'addenda' : `${form}s`, 'POST', body)) setForm(null);
  }
  async function renew(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const startsAt = String(fields.get('startsAt'));
    const dueAt = String(fields.get('dueAt'));
    if (!startsAt || !dueAt) return;
    if (await act('renew', 'POST', { title: String(fields.get('title')), description: String(fields.get('description')), startsAt: new Date(startsAt).toISOString(), dueAt: new Date(dueAt).toISOString() })) setRenewOpen(false);
  }
  if (error) return <Alert className="mt-6" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>;
  if (!contract) return <Skeleton className="mt-6 h-52" role="status" aria-label="Loading contract" />;

  const legal = role === 'LEGAL' || role === 'SUPER_ADMIN';
  const manager = role === 'PROCUREMENT_MANAGER' || role === 'SUPER_ADMIN';
  const vendor = role === 'VENDOR';
  const editable = legal && ['DRAFT', 'APPROVED', 'ACTIVE'].includes(contract.status);
  const date = (value: string | null) => value ? formatDate(value) : '—';
  return <div className="mt-5 space-y-5">
    <Card className="overflow-hidden border-violet-100 p-0">
      <div className="border-b border-slate-100 bg-gradient-to-r from-violet-50/70 via-white to-teal-50/50 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="text-lg font-semibold">Contract period and value</h2><p className="mt-2 text-sm text-slate-600">{contract.vendor?.name ?? 'Vendor'} · {date(contract.startsAt)} to {date(contract.dueAt)} · {Number(contract.amount ?? 0).toLocaleString('id-ID')} IDR</p></div>
        <div className="flex flex-wrap gap-2">{legal && contract.status === 'APPROVED' && <Button size="sm" disabled={busy} onClick={() => void act('activate', 'POST')}>Activate</Button>}{legal && ['ACTIVE', 'EXPIRED'].includes(contract.status) && <Button variant="outline" size="sm" disabled={busy} onClick={() => setRenewOpen(true)}>Renew</Button>}{manager && contract.status === 'ACTIVE' && <Button variant="destructive" size="sm" disabled={busy} onClick={() => setTerminateOpen(true)}>Terminate</Button>}</div>
      </div>
      </div>
      <div className="p-5 sm:p-6">
      <div className="mt-4 max-w-xs"><TemplatePrint kind="CONTRACT" label="Print contract" values={{ number: contract.number, title: contract.title, vendor: contract.vendor?.name ?? '—', amount: `${Number(contract.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: contract.dueAt ? date(contract.dueAt) : '—', description: contract.description ?? '—' }} /></div>
      {contract.children.length > 0 && <div className="mt-4 border-t pt-4"><h3 className="text-sm font-semibold">Renewals</h3><ul className="mt-2 space-y-2 text-sm">{contract.children.map(item => <li key={item.id}><Link className="text-teal-700 underline" href={`/modules/contracts/${item.id}`}>{item.number}</Link> · {date(item.startsAt)} to {date(item.dueAt)} · {item.status}</li>)}</ul></div>}
      </div>
    </Card>
    <Card className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Delivery tracking</p><h2 className="mt-1 text-lg font-semibold">Milestones</h2></div>{editable && <Button variant="outline" size="sm" onClick={() => setForm('milestone')}>Add milestone</Button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.milestones.length === 0 ? <li className="py-4 text-slate-500">No milestones.</li> : contract.milestones.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{item.title} · {date(item.dueAt)} · {Number(item.amount).toLocaleString('id-ID')} IDR</span><span className="flex items-center gap-3">{item.status}{legal && item.status === 'OPEN' && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void act(`milestones/${item.id}/complete`, 'PATCH', {})}>Complete</Button>}</span></li>)}</ul>
    </Card>
    <Card className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Compliance</p><h2 className="mt-1 text-lg font-semibold">Vendor obligations</h2></div>{editable && <Button variant="outline" size="sm" onClick={() => setForm('obligation')}>Add obligation</Button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.obligations.length === 0 ? <li className="py-4 text-slate-500">No obligations.</li> : contract.obligations.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{item.title} · {date(item.dueAt)}{item.note ? ` · ${item.note}` : ''}</span><span className="flex items-center gap-2">{item.status}{(vendor || legal) && contract.status === 'ACTIVE' && item.status === 'OPEN' && <Button variant="ghost" size="sm" disabled={busy} onClick={() => openNote({ title: 'Submit obligation', description: 'Describe how this obligation was fulfilled.', path: `obligations/${item.id}/submit`, method: 'PATCH' })}>Submit</Button>}{legal && item.status === 'SUBMITTED' && <Button variant="ghost" size="sm" disabled={busy} onClick={() => void act(`obligations/${item.id}/verify`, 'PATCH')}>Verify</Button>}</span></li>)}</ul>
    </Card>
    <Card className="p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Contract changes</p><h2 className="mt-1 text-lg font-semibold">Addenda</h2></div>{legal && contract.status === 'ACTIVE' && <Button variant="outline" size="sm" onClick={() => setForm('addendum')}>Propose addendum</Button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.addenda.length === 0 ? <li className="py-4 text-slate-500">No addenda.</li> : contract.addenda.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><strong>{item.number}</strong> · {item.description} · {Number(item.deltaAmount).toLocaleString('id-ID')} IDR{item.note ? ` · ${item.note}` : ''}</span><span className="flex items-center gap-2">{item.status}{manager && item.status === 'SUBMITTED' && <><Button variant="ghost" size="sm" disabled={busy} onClick={() => openNote({ title: 'Approve addendum', description: 'Record the approval reason.', path: `addenda/${item.id}/decision`, method: 'POST', body: { decision: 'APPROVED' } })}>Approve</Button><Button variant="ghost" size="sm" className="text-rose-700" disabled={busy} onClick={() => openNote({ title: 'Reject addendum', description: 'Record the rejection reason.', path: `addenda/${item.id}/decision`, method: 'POST', body: { decision: 'REJECTED' } })}>Reject</Button></>}</span></li>)}</ul>
    </Card>
    <Dialog open={Boolean(form)} onOpenChange={open => { if (!open) setForm(null); }}><DialogContent><DialogHeader><DialogTitle>{form === 'addendum' ? 'Propose addendum' : `Add ${form ?? 'contract item'}`}</DialogTitle></DialogHeader><form onSubmit={event => void create(event)} className="space-y-4">{form === 'addendum' ? <><FormField id="contract-addendum-description" label="Description" required><Textarea id="contract-addendum-description" name="description" required minLength={5} /></FormField><FormField id="contract-addendum-amount" label="Value change (IDR)" required><Input id="contract-addendum-amount" type="number" name="deltaAmount" defaultValue="0" step="0.01" required /></FormField><FormField id="contract-addendum-due" label="New end date"><DateField id="contract-addendum-due" type="date" name="newDueAt" /></FormField></> : <><FormField id="contract-item-title" label="Title" required><Input id="contract-item-title" name="title" required minLength={3} /></FormField><FormField id="contract-item-due" label="Due date" required><DateField id="contract-item-due" type="date" name="dueAt" required /></FormField>{form === 'milestone' && <FormField id="contract-item-amount" label="Amount (IDR)" required><Input id="contract-item-amount" type="number" name="amount" defaultValue="0" min="0" step="0.01" required /></FormField>}</>}<div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={() => setForm(null)} disabled={busy}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div></form></DialogContent></Dialog>
    <Dialog open={renewOpen} onOpenChange={setRenewOpen}><DialogContent><DialogHeader><DialogTitle>Renew contract</DialogTitle></DialogHeader><form onSubmit={event => void renew(event)} className="space-y-4"><p className="text-sm text-slate-600">The renewal starts after {date(contract.dueAt)} and follows the normal approval workflow.</p><FormField id="contract-renew-title" label="Title" required><Input id="contract-renew-title" name="title" defaultValue={`${contract.title} — renewal`} required minLength={3} maxLength={200} /></FormField><FormField id="contract-renew-description" label="Description"><Textarea id="contract-renew-description" name="description" defaultValue={contract.description ?? ''} maxLength={10000} /></FormField><div className="grid gap-3 sm:grid-cols-2"><FormField id="contract-renew-start" label="Start date" required><DateField id="contract-renew-start" type="date" name="startsAt" required /></FormField><FormField id="contract-renew-due" label="End date" required><DateField id="contract-renew-due" type="date" name="dueAt" required /></FormField></div><div className="flex justify-end gap-2 border-t pt-4"><Button type="button" variant="outline" onClick={() => setRenewOpen(false)} disabled={busy}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Create renewal'}</Button></div></form></DialogContent></Dialog>
    <ConfirmationDialog open={Boolean(noteAction)} title={noteAction?.title ?? ''} description={noteAction?.description ?? ''} confirmLabel="Submit" danger={noteAction?.body?.decision === 'REJECTED'} busy={busy} confirmDisabled={note.trim().length < 3} onCancel={() => { setNoteAction(null); setNote(''); }} onConfirm={() => void confirmNote()}><FormField id="contract-action-note" className="mt-4" label="Note" required><Textarea id="contract-action-note" value={note} onChange={event => setNote(event.target.value)} minLength={3} required /></FormField></ConfirmationDialog>
    <ConfirmationDialog open={terminateOpen} title="Terminate contract?" description="Provide a reason before terminating this active contract." confirmLabel="Terminate" danger busy={busy} confirmDisabled={terminationReason.trim().length < 3} onCancel={() => { setTerminateOpen(false); setTerminationReason(''); }} onConfirm={() => { void act('terminate', 'POST', { reason: terminationReason.trim() }).then(success => { if (success) { setTerminateOpen(false); setTerminationReason(''); } }); }}><FormField id="contract-termination-reason" className="mt-4" label="Termination reason" required><Textarea id="contract-termination-reason" value={terminationReason} onChange={event => setTerminationReason(event.target.value)} minLength={3} required /></FormField></ConfirmationDialog>
  </div>;
}
