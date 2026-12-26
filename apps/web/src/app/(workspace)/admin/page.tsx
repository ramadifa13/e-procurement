'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { UserManagement } from '@/components/user-management';
import { DocumentTemplates } from '@/components/document-templates';
import { ApprovalRules, type ApprovalRule } from '@/components/approval-rules';
import { BudgetManagement, type ManagedBudget } from '@/components/budget-management';
import { CatalogItems, type CatalogItem } from '@/components/catalog-items';
import { ConfirmationDialog } from '@/components/confirmation-dialog';

type Profile = { id: string; name: string; email: string; role: string; active: boolean };
type Audit = { id: string; action: string; entity: string; entityId: string; createdAt: string };
type Division = { id: string; code: string; name: string };
type Category = { id: string; kind: string; name: string };

export default function AdminPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<ApprovalRule[]>([]);
  const [budgets, setBudgets] = useState<ManagedBudget[]>([]);
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ type: 'divisions' | 'categories'; id: string; name: string; code?: string; kind?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Profile>('/operations/me').then(async me => {
      setProfile(me);
      if (me.role === 'SUPER_ADMIN') {
        const results = await Promise.all([api<Profile[]>('/identity/users'), api<Division[]>('/admin/divisions'), api<Category[]>('/admin/categories'), api<ApprovalRule[]>('/admin/approval-rules'), api<ManagedBudget[]>('/admin/budgets'), api<CatalogItem[]>('/admin/items')]);
        setUsers(results[0]); setDivisions(results[1]); setCategories(results[2]); setRules(results[3]); setBudgets(results[4]); setItems(results[5]);
      } else if (me.role === 'FINANCE') setBudgets(await api<ManagedBudget[]>('/admin/budgets'));
      else if (me.role === 'AUDITOR') setUsers(await api<Profile[]>('/identity/users'));
      if (['SUPER_ADMIN', 'AUDITOR'].includes(me.role)) setAudit(await api<Audit[]>('/operations/audit'));
    }).catch(e => setError(e.message));
  }, []);

  const refreshUsers = () => { void api<Profile[]>('/identity/users').then(setUsers); };
  async function saveCatalog() {
    if (!editing) return;
    setSaving(true);
    try {
      await api(`/admin/${editing.type}/${editing.id}`, { method: 'PATCH', body: JSON.stringify(editing.type === 'divisions' ? { name: editing.name, code: editing.code } : { name: editing.name, kind: editing.kind }) });
      if (editing.type === 'divisions') setDivisions(await api<Division[]>('/admin/divisions'));
      else setCategories(await api<Category[]>('/admin/categories'));
      toast.success('Updated successfully'); setEditing(null);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to update'); }
    finally { setSaving(false); }
  }

  if (profile && !['SUPER_ADMIN', 'FINANCE', 'AUDITOR'].includes(profile.role))
    return <p role="alert" className="card p-6 text-red-700">You do not have permission to view administration.</p>;

  return <>
    <div className="mb-8"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">System</p><h1 className="mt-1 text-3xl font-bold">Administration</h1><p className="mt-2 text-slate-500">Manage identities, organization and approval routing.</p></div>
    {error && <p role="alert" className="card p-6 text-red-600">{error}</p>}
    {profile && <section className="card p-6"><h2 className="text-lg font-semibold">Your account</h2><dl className="mt-4 grid gap-4 sm:grid-cols-3"><div><dt className="text-sm text-slate-500">Name</dt><dd>{profile.name}</dd></div><div><dt className="text-sm text-slate-500">Email</dt><dd>{profile.email}</dd></div><div><dt className="text-sm text-slate-500">Role</dt><dd>{profile.role.replaceAll('_', ' ')}</dd></div></dl></section>}
    {profile?.role === 'SUPER_ADMIN' && <div className="mt-6 grid gap-6 lg:grid-cols-2"><Resource title="Divisions" href="/admin/divisions/new" action="Add division" columns={['Code', 'Name']} rows={divisions.map(item => [item.code, item.name])} onEdit={index => { const item = divisions[index]; if (item) setEditing({ type: 'divisions', id: item.id, name: item.name, code: item.code }); }} /><Resource title="Categories" href="/admin/categories/new" action="Add category" columns={['Name', 'Kind']} rows={categories.map(item => [item.name, item.kind])} onEdit={index => { const item = categories[index]; if (item) setEditing({ type: 'categories', id: item.id, name: item.name, kind: item.kind }); }} /><ApprovalRules rules={rules} divisions={divisions} onChanged={async () => setRules(await api<ApprovalRule[]>('/admin/approval-rules'))} /></div>}
    <ConfirmationDialog open={Boolean(editing)} title={`Edit ${editing?.type === 'divisions' ? 'division' : 'category'}`} description="Changes to this catalog entry will be recorded in the audit history." confirmLabel="Save changes" busy={saving} confirmDisabled={!editing || editing.name.trim().length < 2 || (editing.type === 'divisions' && !editing.code?.trim())} onCancel={() => setEditing(null)} onConfirm={() => void saveCatalog()}><div className="mt-4 space-y-3"><label className="block text-sm font-medium">Name<input className="field mt-1" value={editing?.name ?? ''} onChange={event => setEditing(current => current ? { ...current, name: event.target.value } : null)} minLength={2} required /></label>{editing?.type === 'divisions' ? <label className="block text-sm font-medium">Code<input className="field mt-1" value={editing.code ?? ''} onChange={event => setEditing(current => current ? { ...current, code: event.target.value.toUpperCase() } : null)} pattern="[A-Z0-9_-]+" required /></label> : <label className="block text-sm font-medium">Kind<select className="field mt-1" value={editing?.kind ?? 'GOODS'} onChange={event => setEditing(current => current ? { ...current, kind: event.target.value } : null)}><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></label>}</div></ConfirmationDialog>
    {['SUPER_ADMIN', 'FINANCE'].includes(profile?.role ?? '') && <BudgetManagement budgets={budgets} onChanged={async () => setBudgets(await api<ManagedBudget[]>('/admin/budgets'))} />}
    {profile?.role === 'SUPER_ADMIN' && <UserManagement users={users} divisions={divisions} onChanged={refreshUsers} />}
    {profile?.role === 'SUPER_ADMIN' && <CatalogItems items={items} categories={categories} onChanged={async () => setItems(await api<CatalogItem[]>('/admin/items'))} />}
    {profile?.role === 'SUPER_ADMIN' && <DocumentTemplates />}
    {profile?.role === 'AUDITOR' && <Resource title="Users" columns={['Name', 'Role', 'Status']} rows={users.map(item => [item.name, item.role.replaceAll('_', ' '), item.active ? 'Active' : 'Inactive'])} />}
    {audit.length > 0 && <section className="card mt-6 p-6"><h2 className="text-lg font-semibold">Recent audit activity</h2><ul className="mt-4 divide-y text-sm">{audit.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3"><span>{item.action} · {item.entity}</span><time className="text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}</ul></section>}
  </>;
}

function Resource({ title, href, action, columns, rows, onEdit }: { title: string; href?: string; action?: string; columns: string[]; rows: string[][]; onEdit?: (index: number) => void }) { return <section className="card overflow-hidden"><div className="flex items-center justify-between gap-3 border-b p-5"><h2 className="text-lg font-semibold">{title}</h2>{href && <Link className="btn text-sm" href={href}>{action}</Link>}</div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{columns.map(column => <th className="px-5 py-3 font-medium" key={column}>{column}</th>)}{onEdit && <th className="px-5 py-3 font-medium">Action</th>}</tr></thead><tbody className="divide-y">{rows.length === 0 ? <tr><td className="p-5 text-slate-500" colSpan={columns.length + (onEdit ? 1 : 0)}>No records yet.</td></tr> : rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td className="px-5 py-3" key={i}>{cell}</td>)}{onEdit && <td className="px-5 py-3"><button type="button" className="text-teal-700 hover:underline" onClick={() => onEdit(index)}>Edit</button></td>}</tr>)}</tbody></table></div></section>; }
