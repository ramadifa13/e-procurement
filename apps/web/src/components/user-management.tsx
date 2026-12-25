'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';

type User = { id: string; name: string; email: string; role: string; active: boolean; divisionId?: string | null };
type Division = { id: string; name: string };
const staffRoles = ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'];

export function UserManagement({ users, divisions, onChanged }: { users: User[]; divisions: Division[]; onChanged: () => void }) {
  const [pending, setPending] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [divisionId, setDivisionId] = useState('');
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!pending) return;
    setBusy(true);
    try {
      await api(`/identity/users/${pending.id}`, { method: 'PATCH', body: JSON.stringify({ active: !pending.active }) });
      toast.success(`${pending.name} ${pending.active ? 'deactivated' : 'activated'}`);
      onChanged(); setPending(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update user'); }
    finally { setBusy(false); }
  }

  function edit(user: User) { setEditing(user); setName(user.name); setRole(user.role); setDivisionId(user.divisionId ?? ''); }
  async function save() {
    if (!editing) return;
    setBusy(true);
    try {
      await api(`/identity/users/${editing.id}`, { method: 'PATCH', body: JSON.stringify({ name: name.trim(), role, divisionId: divisionId || null }) });
      toast.success('User access updated'); onChanged(); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update user'); }
    finally { setBusy(false); }
  }

  return <>
    <ConfirmationDialog open={Boolean(pending)} title={`${pending?.active ? 'Deactivate' : 'Activate'} user?`} description={`${pending?.name ?? 'This user'} will ${pending?.active ? 'lose access to' : 'regain access to'} the workspace.`} confirmLabel={pending?.active ? 'Deactivate' : 'Activate'} danger={Boolean(pending?.active)} busy={busy} onCancel={() => setPending(null)} onConfirm={() => void toggle()} />
    <ConfirmationDialog open={Boolean(editing)} title="Edit user access" description="Changes to role and division take effect on the user's next API request." confirmLabel="Save changes" busy={busy} confirmDisabled={name.trim().length < 2 || (role === 'REQUESTER' && !divisionId)} onCancel={() => setEditing(null)} onConfirm={() => void save()}>
      <div className="mt-4 space-y-3">
        <label className="block text-sm font-medium">Name<input className="field mt-1" value={name} onChange={event => setName(event.target.value)} minLength={2} required /></label>
        <label className="block text-sm font-medium">Role<select className="field mt-1" value={role} onChange={event => setRole(event.target.value)}>{staffRoles.map(item => <option key={item} value={item}>{item.replaceAll('_', ' ')}</option>)}</select></label>
        <label className="block text-sm font-medium">Division {role === 'REQUESTER' ? '*' : '(optional)'}<select className="field mt-1" value={divisionId} onChange={event => setDivisionId(event.target.value)} required={role === 'REQUESTER'}><option value="">No division</option>{divisions.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      </div>
    </ConfirmationDialog>
    <section className="card mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5"><h2 className="text-lg font-semibold">User access</h2><Link className="btn text-sm" href="/admin/users/new">Invite user</Link></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Name', 'Email', 'Role', 'Division', 'Status', 'Actions'].map(label => <th key={label} className="p-4">{label}</th>)}</tr></thead><tbody className="divide-y">{users.length === 0 ? <tr><td colSpan={6} className="p-5 text-slate-500">No users yet.</td></tr> : users.map(user => <tr key={user.id}><td className="p-4 font-medium">{user.name}</td><td className="p-4">{user.email}</td><td className="p-4">{user.role.replaceAll('_', ' ')}</td><td className="p-4">{divisions.find(item => item.id === user.divisionId)?.name ?? '—'}</td><td className="p-4">{user.active ? 'Active' : 'Inactive'}</td><td className="p-4"><div className="flex gap-2">{staffRoles.includes(user.role) && <button type="button" className="btn-secondary text-sm" disabled={busy} onClick={() => edit(user)}>Edit</button>}<button type="button" className="btn-secondary text-sm" disabled={busy || user.role === 'SUPER_ADMIN'} onClick={() => setPending(user)}>{user.active ? 'Deactivate' : 'Activate'}</button></div></td></tr>)}</tbody></table></div>
    </section>
  </>;
}
