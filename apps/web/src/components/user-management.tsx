'use client';

import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from './confirmation-dialog';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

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
        <FormField id="user-name" label="Name" required><Input id="user-name" value={name} onChange={event => setName(event.target.value)} minLength={2} required /></FormField>
        <FormField id="user-role" label="Role" required><Select value={role} onValueChange={setRole}><SelectTrigger id="user-role"><SelectValue /></SelectTrigger><SelectContent>{staffRoles.map(item => <SelectItem key={item} value={item}>{item.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField>
        <FormField id="user-division" label="Division" required={role === 'REQUESTER'} hint={role === 'REQUESTER' ? 'Requesters must belong to a division.' : 'Optional for this role.'}><Select value={divisionId || 'none'} onValueChange={value => setDivisionId(value === 'none' ? '' : value)}><SelectTrigger id="user-division"><SelectValue placeholder="No division" /></SelectTrigger><SelectContent><SelectItem value="none">No division</SelectItem>{divisions.map(item => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectContent></Select></FormField>
      </div>
    </ConfirmationDialog>
    <Card className="mt-6 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5"><div><h2 className="text-lg font-semibold">User access</h2><p className="mt-1 text-sm text-slate-500">Manage workspace roles and account access.</p></div><Button asChild size="sm"><Link href="/admin/users/new">Invite user</Link></Button></div>
      <div className="overflow-x-auto"><Table className="min-w-[720px]"><TableHeader><TableRow>{['Name', 'Email', 'Role', 'Division', 'Status', 'Actions'].map(label => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader><TableBody>{users.length === 0 ? <TableRow><TableCell colSpan={6} className="text-slate-500">No users yet.</TableCell></TableRow> : users.map(user => <TableRow key={user.id}><TableCell className="font-medium">{user.name}</TableCell><TableCell>{user.email}</TableCell><TableCell>{user.role.replaceAll('_', ' ')}</TableCell><TableCell>{divisions.find(item => item.id === user.divisionId)?.name ?? '—'}</TableCell><TableCell><Badge variant={user.active ? 'success' : 'secondary'}>{user.active ? 'Active' : 'Inactive'}</Badge></TableCell><TableCell><div className="flex gap-2">{staffRoles.includes(user.role) && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => edit(user)}>Edit</Button>}<Button type="button" variant={user.active ? 'ghost' : 'outline'} size="sm" disabled={busy || user.role === 'SUPER_ADMIN'} onClick={() => setPending(user)}>{user.active ? 'Deactivate' : 'Activate'}</Button></div></TableCell></TableRow>)}</TableBody></Table></div>
    </Card>
  </>;
}
