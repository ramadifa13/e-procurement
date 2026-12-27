'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Alert, AlertDescription } from './ui/alert';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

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
      divisionId: String(fields.get('divisionId') ?? '') === 'all' ? null : String(fields.get('divisionId') ?? '') || null,
      step: Number(fields.get('step')),
      role: String(fields.get('role')),
      minAmount: Number(fields.get('minAmount')),
      maxAmount: fields.get('maxAmount') ? Number(fields.get('maxAmount')) : null,
      active: editing.active,
    });
  }
  return <Card className="overflow-hidden lg:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">Approval rules</h2><p className="mt-1 text-sm text-slate-500">Routing by module, division, amount and step.</p></div><Button asChild size="sm"><Link href="/admin/approval-rules/new">Add rule</Link></Button></div>
    <div className="overflow-x-auto"><Table className="min-w-[760px]"><TableHeader><TableRow>{['Module', 'Division', 'Amount range', 'Step / role', 'Status', 'Actions'].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{rules.length === 0 ? <TableRow><TableCell colSpan={6} className="text-slate-500">No approval rules configured.</TableCell></TableRow> : rules.map(rule => <TableRow key={rule.id}><TableCell className="capitalize">{rule.recordType}</TableCell><TableCell>{divisions.find(item => item.id === rule.divisionId)?.name ?? 'All divisions'}</TableCell><TableCell className="whitespace-nowrap">{Number(rule.minAmount).toLocaleString('id-ID')} – {rule.maxAmount == null ? 'No maximum' : Number(rule.maxAmount).toLocaleString('id-ID')} IDR</TableCell><TableCell>{rule.step} · {rule.role.replaceAll('_', ' ')}</TableCell><TableCell><span className={rule.active ? 'font-medium text-emerald-700' : 'text-slate-500'}>{rule.active ? 'Active' : 'Inactive'}</span></TableCell><TableCell><div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => { setEditing(rule); setError(''); }}>Edit</Button><Button type="button" variant="ghost" size="sm" onClick={() => { setToggle(rule); setError(''); }}>{rule.active ? 'Deactivate' : 'Activate'}</Button></div></TableCell></TableRow>)}</TableBody></Table></div>
    {editing && <form key={editing.id} onSubmit={event => void save(event)} className="space-y-4 border-t border-slate-100 bg-slate-50/70 p-5"><h3 className="font-semibold">Edit {editing.recordType} rule</h3><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><FormField id="approval-division" label="Division"><Select name="divisionId" defaultValue={editing.divisionId ?? 'all'}><SelectTrigger id="approval-division"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All divisions</SelectItem>{divisions.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></FormField><FormField id="approval-step" label="Step" required><Input id="approval-step" name="step" type="number" min="1" defaultValue={editing.step} required /></FormField><FormField id="approval-role" label="Approver role" required><Select name="role" defaultValue={editing.role}><SelectTrigger id="approval-role"><SelectValue /></SelectTrigger><SelectContent>{['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'].map(role => <SelectItem value={role} key={role}>{role.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField><FormField id="approval-minimum" label="Minimum amount" required><Input id="approval-minimum" name="minAmount" type="number" min="0" step="0.01" defaultValue={editing.minAmount} required /></FormField><FormField id="approval-maximum" label="Maximum amount"><Input id="approval-maximum" name="maxAmount" type="number" min="0" step="0.01" defaultValue={editing.maxAmount ?? ''} /></FormField></div>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)} disabled={busy}>Cancel</Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save rule'}</Button></div></form>}
    {error && !editing && <Alert className="m-4" variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
    <ConfirmationDialog open={Boolean(toggle)} title={`${toggle?.active ? 'Deactivate' : 'Activate'} approval rule?`} description="This changes which approval steps are assigned to future submissions. Existing submissions keep their current steps." confirmLabel={toggle?.active ? 'Deactivate' : 'Activate'} danger={Boolean(toggle?.active)} busy={busy} onCancel={() => setToggle(null)} onConfirm={() => { if (toggle) void update(toggle.id, { recordType: toggle.recordType, divisionId: toggle.divisionId, step: toggle.step, role: toggle.role, minAmount: Number(toggle.minAmount), maxAmount: toggle.maxAmount == null ? null : Number(toggle.maxAmount), active: !toggle.active }); }} />
  </Card>;
}
