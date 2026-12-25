'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import { UserManagement } from '@/components/user-management';
import { DocumentTemplates } from '@/components/document-templates';

type Profile = { id: string; name: string; email: string; role: string; active: boolean };
type Audit = { id: string; action: string; entity: string; entityId: string; createdAt: string };
type Division = { id: string; code: string; name: string };
type Category = { id: string; kind: string; name: string };
type Rule = { id: string; recordType: string; step: number; role: string; minAmount: string; maxAmount: string | null; active: boolean };
type Budget = { id: string; year: number; source: string; allocation: string; division: { name: string } };

export default function AdminPage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [users, setUsers] = useState<Profile[]>([]);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [divisions, setDivisions] = useState<Division[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Profile>('/operations/me').then(async me => {
      setProfile(me);
      if (me.role === 'SUPER_ADMIN') {
        const results = await Promise.all([api<Profile[]>('/identity/users'), api<Division[]>('/admin/divisions'), api<Category[]>('/admin/categories'), api<Rule[]>('/admin/approval-rules'), api<Budget[]>('/admin/budgets')]);
        setUsers(results[0]); setDivisions(results[1]); setCategories(results[2]); setRules(results[3]); setBudgets(results[4]);
      } else if (me.role === 'AUDITOR') setUsers(await api<Profile[]>('/identity/users'));
      if (['SUPER_ADMIN', 'AUDITOR'].includes(me.role)) setAudit(await api<Audit[]>('/operations/audit'));
    }).catch(e => setError(e.message));
  }, []);

  const refreshUsers = () => { void api<Profile[]>('/identity/users').then(setUsers); };

  return <>
    <div className="mb-8"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">System</p><h1 className="mt-1 text-3xl font-bold">Administration</h1><p className="mt-2 text-slate-500">Manage identities, organization and approval routing.</p></div>
    {error && <p role="alert" className="card p-6 text-red-600">{error}</p>}
    {profile && <section className="card p-6"><h2 className="text-lg font-semibold">Your account</h2><dl className="mt-4 grid gap-4 sm:grid-cols-3"><div><dt className="text-sm text-slate-500">Name</dt><dd>{profile.name}</dd></div><div><dt className="text-sm text-slate-500">Email</dt><dd>{profile.email}</dd></div><div><dt className="text-sm text-slate-500">Role</dt><dd>{profile.role.replaceAll('_', ' ')}</dd></div></dl></section>}
    {profile?.role === 'SUPER_ADMIN' && <div className="mt-6 grid gap-6 lg:grid-cols-2"><Resource title="Divisions" href="/admin/divisions/new" action="Add division" columns={['Code', 'Name']} rows={divisions.map(item => [item.code, item.name])} /><Resource title="Categories" href="/admin/categories/new" action="Add category" columns={['Name', 'Kind']} rows={categories.map(item => [item.name, item.kind])} /><Resource title="Budgets" href="/admin/budgets/new" action="Add budget" columns={['Division', 'Year', 'Allocation']} rows={budgets.map(item => [item.division.name, String(item.year), Number(item.allocation).toLocaleString('id-ID')])} /><Resource title="Approval rules" href="/admin/approval-rules/new" action="Add rule" columns={['Module', 'Step', 'Role']} rows={rules.map(item => [item.recordType, String(item.step), item.role.replaceAll('_', ' ')])} /></div>}
    {profile?.role === 'SUPER_ADMIN' && <UserManagement users={users} onChanged={refreshUsers} />}
    {profile?.role === 'SUPER_ADMIN' && <DocumentTemplates />}
    {profile?.role === 'AUDITOR' && <Resource title="Users" columns={['Name', 'Role', 'Status']} rows={users.map(item => [item.name, item.role.replaceAll('_', ' '), item.active ? 'Active' : 'Inactive'])} />}
    {audit.length > 0 && <section className="card mt-6 p-6"><h2 className="text-lg font-semibold">Recent audit activity</h2><ul className="mt-4 divide-y text-sm">{audit.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3"><span>{item.action} · {item.entity}</span><time className="text-slate-500">{formatDateTime(item.createdAt)}</time></li>)}</ul></section>}
  </>;
}

function Resource({ title, href, action, columns, rows }: { title: string; href?: string; action?: string; columns: string[]; rows: string[][] }) { return <section className="card overflow-hidden"><div className="flex items-center justify-between gap-3 border-b p-5"><h2 className="text-lg font-semibold">{title}</h2>{href && <Link className="btn text-sm" href={href}>{action}</Link>}</div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50"><tr>{columns.map(column => <th className="px-5 py-3 font-medium" key={column}>{column}</th>)}</tr></thead><tbody className="divide-y">{rows.length === 0 ? <tr><td className="p-5 text-slate-500" colSpan={columns.length}>No records yet.</td></tr> : rows.map((row, index) => <tr key={index}>{row.map((cell, i) => <td className="px-5 py-3" key={i}>{cell}</td>)}</tr>)}</tbody></table></div></section>; }
