'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { TemplatePrint } from './template-print';
import Link from 'next/link';
import { formatDate } from '@/lib/format';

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
  if (error) return <div role="alert" className="card mt-6 p-6 text-red-700">{error}</div>;
  if (!contract) return <div className="card mt-6 h-52 animate-pulse bg-slate-100" />;

  const legal = role === 'LEGAL' || role === 'SUPER_ADMIN';
  const manager = role === 'PROCUREMENT_MANAGER' || role === 'SUPER_ADMIN';
  const vendor = role === 'VENDOR';
  const editable = legal && ['DRAFT', 'APPROVED', 'ACTIVE'].includes(contract.status);
  const date = (value: string | null) => value ? formatDate(value) : '—';
  return <div className="mt-6 space-y-6">
    <section className="card p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h2 className="text-lg font-semibold">Contract period and value</h2><p className="mt-2 text-sm text-slate-600">{contract.vendor?.name ?? 'Vendor'} · {date(contract.startsAt)} to {date(contract.dueAt)} · {Number(contract.amount ?? 0).toLocaleString('id-ID')} IDR</p></div>
        <div className="flex gap-2">{legal && contract.status === 'APPROVED' && <button className="btn text-sm" disabled={busy} onClick={() => void act('activate', 'POST')}>Activate</button>}{legal && ['ACTIVE', 'EXPIRED'].includes(contract.status) && <button className="btn-secondary text-sm" disabled={busy} onClick={() => setRenewOpen(true)}>Renew</button>}{manager && contract.status === 'ACTIVE' && <button className="rounded-xl border border-red-200 px-4 py-2 text-sm text-red-700" disabled={busy} onClick={() => setTerminateOpen(true)}>Terminate</button>}</div>
      </div>
      <div className="mt-4 max-w-xs"><TemplatePrint kind="CONTRACT" label="Print contract" values={{ number: contract.number, title: contract.title, vendor: contract.vendor?.name ?? '—', amount: `${Number(contract.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: contract.dueAt ? date(contract.dueAt) : '—', description: contract.description ?? '—' }} /></div>
      {contract.children.length > 0 && <div className="mt-4 border-t pt-4"><h3 className="text-sm font-semibold">Renewals</h3><ul className="mt-2 space-y-2 text-sm">{contract.children.map(item => <li key={item.id}><Link className="text-teal-700 underline" href={`/modules/contracts/${item.id}`}>{item.number}</Link> · {date(item.startsAt)} to {date(item.dueAt)} · {item.status}</li>)}</ul></div>}
    </section>
    <section className="card p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Milestones</h2>{editable && <button className="btn-secondary text-sm" onClick={() => setForm('milestone')}>Add milestone</button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.milestones.length === 0 ? <li className="py-4 text-slate-500">No milestones.</li> : contract.milestones.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{item.title} · {date(item.dueAt)} · {Number(item.amount).toLocaleString('id-ID')} IDR</span><span className="flex items-center gap-3">{item.status}{legal && item.status === 'OPEN' && <button className="text-teal-700" disabled={busy} onClick={() => void act(`milestones/${item.id}/complete`, 'PATCH', {})}>Complete</button>}</span></li>)}</ul>
    </section>
    <section className="card p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Vendor obligations</h2>{editable && <button className="btn-secondary text-sm" onClick={() => setForm('obligation')}>Add obligation</button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.obligations.length === 0 ? <li className="py-4 text-slate-500">No obligations.</li> : contract.obligations.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span>{item.title} · {date(item.dueAt)}{item.note ? ` · ${item.note}` : ''}</span><span className="flex items-center gap-3">{item.status}{(vendor || legal) && contract.status === 'ACTIVE' && item.status === 'OPEN' && <button className="text-teal-700" disabled={busy} onClick={() => openNote({ title: 'Submit obligation', description: 'Describe how this obligation was fulfilled.', path: `obligations/${item.id}/submit`, method: 'PATCH' })}>Submit</button>}{legal && item.status === 'SUBMITTED' && <button className="text-teal-700" disabled={busy} onClick={() => void act(`obligations/${item.id}/verify`, 'PATCH')}>Verify</button>}</span></li>)}</ul>
    </section>
    <section className="card p-6"><div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">Addenda</h2>{legal && contract.status === 'ACTIVE' && <button className="btn-secondary text-sm" onClick={() => setForm('addendum')}>Propose addendum</button>}</div>
      <ul className="mt-4 divide-y text-sm">{contract.addenda.length === 0 ? <li className="py-4 text-slate-500">No addenda.</li> : contract.addenda.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><strong>{item.number}</strong> · {item.description} · {Number(item.deltaAmount).toLocaleString('id-ID')} IDR{item.note ? ` · ${item.note}` : ''}</span><span className="flex items-center gap-3">{item.status}{manager && item.status === 'SUBMITTED' && <><button className="text-teal-700" disabled={busy} onClick={() => openNote({ title: 'Approve addendum', description: 'Record the approval reason.', path: `addenda/${item.id}/decision`, method: 'POST', body: { decision: 'APPROVED' } })}>Approve</button><button className="text-red-700" disabled={busy} onClick={() => openNote({ title: 'Reject addendum', description: 'Record the rejection reason.', path: `addenda/${item.id}/decision`, method: 'POST', body: { decision: 'REJECTED' } })}>Reject</button></>}</span></li>)}</ul>
    </section>
    {form && <div role="dialog" aria-modal="true" aria-label={`Add ${form}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={event => void create(event)} className="card w-full max-w-lg space-y-4 p-6"><h2 className="text-xl font-semibold">{form === 'addendum' ? 'Propose addendum' : `Add ${form}`}</h2>{form === 'addendum' ? <><label className="block text-sm font-medium">Description<textarea className="field mt-1" name="description" required minLength={5} /></label><label className="block text-sm font-medium">Value change (IDR)<input className="field mt-1" type="number" name="deltaAmount" defaultValue="0" step="0.01" required /></label><label className="block text-sm font-medium">New end date (optional)<input className="field mt-1" type="date" name="newDueAt" /></label></> : <><label className="block text-sm font-medium">Title<input className="field mt-1" name="title" required minLength={3} /></label><label className="block text-sm font-medium">Due date<input className="field mt-1" type="date" name="dueAt" required /></label>{form === 'milestone' && <label className="block text-sm font-medium">Amount (IDR)<input className="field mt-1" type="number" name="amount" defaultValue="0" min="0" step="0.01" required /></label>}</>}<div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setForm(null)} disabled={busy}>Cancel</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div></form></div>}
    {renewOpen && <div role="dialog" aria-modal="true" aria-label="Renew contract" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><form onSubmit={event => void renew(event)} className="card w-full max-w-lg space-y-4 p-6"><h2 className="text-xl font-semibold">Renew contract</h2><p className="text-sm text-slate-600">The renewal starts after {date(contract.dueAt)} and follows the normal approval workflow.</p><label className="block text-sm font-medium">Title<input className="field mt-1" name="title" defaultValue={`${contract.title} — renewal`} required minLength={3} maxLength={200} /></label><label className="block text-sm font-medium">Description<textarea className="field mt-1" name="description" defaultValue={contract.description ?? ''} maxLength={10000} /></label><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm font-medium">Start date<input className="field mt-1" type="date" name="startsAt" required /></label><label className="block text-sm font-medium">End date<input className="field mt-1" type="date" name="dueAt" required /></label></div><div className="flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setRenewOpen(false)} disabled={busy}>Cancel</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Create renewal'}</button></div></form></div>}
    <ConfirmationDialog open={Boolean(noteAction)} title={noteAction?.title ?? ''} description={noteAction?.description ?? ''} confirmLabel="Submit" danger={noteAction?.body?.decision === 'REJECTED'} busy={busy} confirmDisabled={note.trim().length < 3} onCancel={() => { setNoteAction(null); setNote(''); }} onConfirm={() => void confirmNote()}><label className="mt-4 block text-sm font-medium">Note<textarea className="field mt-1" value={note} onChange={event => setNote(event.target.value)} minLength={3} required /></label></ConfirmationDialog>
    <ConfirmationDialog open={terminateOpen} title="Terminate contract?" description="Provide a reason before terminating this active contract." confirmLabel="Terminate" danger busy={busy} confirmDisabled={terminationReason.trim().length < 3} onCancel={() => { setTerminateOpen(false); setTerminationReason(''); }} onConfirm={() => { void act('terminate', 'POST', { reason: terminationReason.trim() }).then(success => { if (success) { setTerminateOpen(false); setTerminationReason(''); } }); }}><label className="mt-4 block text-sm font-medium">Termination reason<textarea className="field mt-1" value={terminationReason} onChange={event => setTerminationReason(event.target.value)} minLength={3} required /></label></ConfirmationDialog>
  </div>;
}
