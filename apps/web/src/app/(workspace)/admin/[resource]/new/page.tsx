'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sections } from '@/lib/modules';

const resources = ['users', 'divisions', 'categories', 'budgets', 'approval-rules'] as const;
const roles = ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'];
const approvalRoles = roles.filter(role => role !== 'REQUESTER');
const approvalModuleSlugs = ['planning', 'requisitions', 'rfqs', 'tenders', 'evaluations', 'orders', 'contracts', 'invoices'];

export default function NewAdminResource() {
  const params = useParams<{ resource: string }>()!; const router = useRouter(); const resource = params.resource;
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [selectedRole, setSelectedRole] = useState('REQUESTER');
  const [profileRole, setProfileRole] = useState<string | null>(null);
  const [divisions, setDivisions] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { void api<{ role: string }>('/operations/me').then(profile => setProfileRole(profile.role)).catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to check access')); }, []);
  useEffect(() => { if (resource === 'users' || resource === 'approval-rules' || resource === 'budgets') void api<{ id: string; name: string }[]>(resource === 'budgets' ? '/operations/divisions' : '/admin/divisions').then(setDivisions).catch(() => setDivisions([])); }, [resource]);
  if (!resources.some(item => item === resource)) return <div className="card p-8">Unknown resource.</div>;
  if (error && profileRole === null) return <p role="alert" className="card p-6 text-red-700">{error}</p>;
  if (profileRole === null) return <div className="card h-52 animate-pulse bg-slate-100" role="status" aria-label="Checking access" />;
  if (profileRole !== 'SUPER_ADMIN' && !(resource === 'budgets' && profileRole === 'FINANCE')) return <p role="alert" className="card p-6 text-red-700">You do not have permission to create this resource.</p>;
  const title = resource === 'users' ? 'Invite user' : resource === 'divisions' ? 'Add division' : resource === 'categories' ? 'Add category' : resource === 'budgets' ? 'Add budget' : 'Add approval rule';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); const data = new FormData(event.currentTarget);
    let body: object;
    if (resource === 'users') body = { name: String(data.get('name')), email: String(data.get('email')), role: String(data.get('role')), divisionId: String(data.get('divisionId')) || undefined };
    else if (resource === 'divisions') body = { name: String(data.get('name')), code: String(data.get('code')).toUpperCase() };
    else if (resource === 'categories') body = { name: String(data.get('name')), kind: String(data.get('kind')) };
    else if (resource === 'budgets') body = { divisionId: String(data.get('divisionId')), year: Number(data.get('year')), source: String(data.get('source')), allocation: Number(data.get('allocation')) };
    else body = { recordType: String(data.get('recordType')), step: Number(data.get('step')), role: String(data.get('role')), minAmount: Number(data.get('minAmount')), maxAmount: data.get('maxAmount') ? Number(data.get('maxAmount')) : null, divisionId: data.get('divisionId') ? String(data.get('divisionId')) : null };
    try { await api(resource === 'users' ? '/identity/users' : `/admin/${resource}`, { method: 'POST', body: JSON.stringify(body) }); toast.success('Saved successfully'); router.push('/admin'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to save'); }
    finally { setBusy(false); }
  }
  return <><Link href="/admin" className="text-sm text-teal-700">← Administration</Link><h1 className="mb-8 mt-4 text-3xl font-bold">{title}</h1><form onSubmit={submit} className="card max-w-2xl space-y-5 p-6">
    {['users', 'divisions', 'categories'].includes(resource) && <label className="block text-sm font-medium">Name<input className="field mt-1" name="name" minLength={2} required /></label>}
    {resource === 'users' && <><label className="block text-sm font-medium">Email<input className="field mt-1" type="email" name="email" required /></label><label className="block text-sm font-medium">Role<select className="field mt-1" name="role" value={selectedRole} onChange={event => setSelectedRole(event.target.value)}>{roles.map(role => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</select></label><label className="block text-sm font-medium">Division {selectedRole === 'REQUESTER' ? '*' : '(optional)'}<select className="field mt-1" name="divisionId" required={selectedRole === 'REQUESTER'}><option value="">No division</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</select></label></>}
    {resource === 'divisions' && <label className="block text-sm font-medium">Code<input className="field mt-1" name="code" pattern="[A-Za-z0-9_-]+" required /></label>}
    {resource === 'categories' && <label className="block text-sm font-medium">Kind<select className="field mt-1" name="kind"><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></label>}
    {resource === 'budgets' && <><label className="block text-sm font-medium">Division<select className="field mt-1" name="divisionId" required><option value="">Select division</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</select></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Year<input className="field mt-1" type="number" name="year" min="2020" max="2100" defaultValue={new Date().getFullYear()} required /></label><label className="block text-sm font-medium">Allocation (IDR)<input className="field mt-1" type="number" name="allocation" min="0" step="0.01" required /></label></div><label className="block text-sm font-medium">Funding source<input className="field mt-1" name="source" minLength={2} required /></label></>}
    {resource === 'approval-rules' && <><label className="block text-sm font-medium">Module<select className="field mt-1" name="recordType">{sections.filter(item => approvalModuleSlugs.includes(item.slug)).map(item => <option value={item.slug} key={item.slug}>{item.label}</option>)}</select></label><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Step<input className="field mt-1" type="number" name="step" min="1" defaultValue="1" required /></label><label className="block text-sm font-medium">Approver role<select className="field mt-1" name="role">{approvalRoles.map(role => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</select></label></div><div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-medium">Minimum amount<input className="field mt-1" type="number" name="minAmount" min="0" defaultValue="0" required /></label><label className="block text-sm font-medium">Maximum amount (optional)<input className="field mt-1" type="number" name="maxAmount" min="0" /></label></div><label className="block text-sm font-medium">Division (optional)<select className="field mt-1" name="divisionId"><option value="">All divisions</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</select></label></>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}<div className="flex justify-end gap-3 border-t pt-5"><Link href="/admin" className="rounded-xl border px-4 py-2">Cancel</Link><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
  </form></>;
}
