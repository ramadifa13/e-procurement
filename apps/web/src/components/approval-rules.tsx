'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';

export type ApprovalRule = { id: string; recordType: string; divisionId: string | null; step: number; role: string; minAmount: string; maxAmount: string | null; active: boolean };
type Division = { id: string; name: string };

export function ApprovalRules({ rules, divisions, onChanged }: { rules: ApprovalRule[]; divisions: Division[]; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState<ApprovalRule | null>(null);
  const [toggle, setToggle] = useState<ApprovalRule | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function update(id: string, body: Record<string, unknown>) {
    setBusy(true); setError('');
    try {
      await api(`/admin/approval-rules/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      toast.success('Approval rule updated'); await onChanged(); setEditing(null); setToggle(null);
    } catch (cause) { const message = cause instanceof Error ? cause.message : 'Unable to update approval rule'; setError(message); toast.error(message); }
    finally { setBusy(false); }
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!editing) return;
    const fields = new FormData(event.currentTarget);
    await update(editing.id, {
      recordType: editing.recordType,
      divisionId: String(fields.get('divisionId')) || null,
      step: Number(fields.get('step')),
      role: String(fields.get('role')),
      minAmount: Number(fields.get('minAmount')),
      maxAmount: fields.get('maxAmount') ? Number(fields.get('maxAmount')) : null,
      active: editing.active,
    });
  }
  return <section className="card overflow-hidden lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><div><h2 className="text-lg font-semibold">Approval rules</h2><p className="mt-1 text-sm text-slate-500">Routing by module, division, amount and step.</p></div><Link href="/admin/approval-rules/new" className="btn text-sm">Add rule</Link></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Module', 'Division', 'Amount range', 'Step / role', 'Status', 'Actions'].map(label => <th className="px-4 py-3 font-medium" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y">{rules.length === 0 ? <tr><td colSpan={6} className="p-5 text-slate-500">No approval rules configured.</td></tr> : rules.map(rule => <tr key={rule.id}><td className="p-4 capitalize">{rule.recordType}</td><td className="p-4">{divisions.find(item => item.id === rule.divisionId)?.name ?? 'All divisions'}</td><td className="p-4">{Number(rule.minAmount).toLocaleString('id-ID')} – {rule.maxAmount == null ? 'No maximum' : Number(rule.maxAmount).toLocaleString('id-ID')} IDR</td><td className="p-4">{rule.step} · {rule.role.replaceAll('_', ' ')}</td><td className="p-4">{rule.active ? 'Active' : 'Inactive'}</td><td className="p-4"><div className="flex gap-3"><button type="button" className="text-teal-700 hover:underline" onClick={() => { setEditing(rule); setError(''); }}>Edit</button><button type="button" className="text-slate-700 hover:underline" onClick={() => { setToggle(rule); setError(''); }}>{rule.active ? 'Deactivate' : 'Activate'}</button></div></td></tr>)}</tbody></table></div>
    {editing && <form key={editing.id} onSubmit={event => void save(event)} className="border-t bg-slate-50 p-5"><h3 className="font-semibold">Edit {editing.recordType} rule</h3><div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><label className="text-sm font-medium">Division<select className="field mt-1" name="divisionId" defaultValue={editing.divisionId ?? ''}><option value="">All divisions</option>{divisions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="text-sm font-medium">Step<input className="field mt-1" name="step" type="number" min="1" defaultValue={editing.step} required /></label><label className="text-sm font-medium">Approver role<select className="field mt-1" name="role" defaultValue={editing.role}>{['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'].map(role => <option value={role} key={role}>{role.replaceAll('_', ' ')}</option>)}</select></label><label className="text-sm font-medium">Minimum amount<input className="field mt-1" name="minAmount" type="number" min="0" step="0.01" defaultValue={editing.minAmount} required /></label><label className="text-sm font-medium">Maximum amount<input className="field mt-1" name="maxAmount" type="number" min="0" step="0.01" defaultValue={editing.maxAmount ?? ''} /></label></div>{error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}<div className="mt-5 flex justify-end gap-3"><button type="button" className="btn-secondary" onClick={() => setEditing(null)} disabled={busy}>Cancel</button><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save rule'}</button></div></form>}
    {error && !editing && <p role="alert" className="p-4 text-sm text-red-700">{error}</p>}
    <ConfirmationDialog open={Boolean(toggle)} title={`${toggle?.active ? 'Deactivate' : 'Activate'} approval rule?`} description="This changes which approval steps are assigned to future submissions. Existing submissions keep their current steps." confirmLabel={toggle?.active ? 'Deactivate' : 'Activate'} danger={Boolean(toggle?.active)} busy={busy} onCancel={() => setToggle(null)} onConfirm={() => { if (toggle) void update(toggle.id, { recordType: toggle.recordType, divisionId: toggle.divisionId, step: toggle.step, role: toggle.role, minAmount: Number(toggle.minAmount), maxAmount: toggle.maxAmount == null ? null : Number(toggle.maxAmount), active: !toggle.active }); }} />
  </section>;
}
