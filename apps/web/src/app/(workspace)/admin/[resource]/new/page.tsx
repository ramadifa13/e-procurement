'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sections } from '@/lib/modules';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { NativeSelect } from '@/components/ui/native-select';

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
  if (!resources.some(item => item === resource)) return <Alert variant="destructive"><AlertDescription>Unknown resource.</AlertDescription></Alert>;
  if (error && profileRole === null) return <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>;
  if (profileRole === null) return <Skeleton className="h-52" role="status" aria-label="Checking access" />;
  if (profileRole !== 'SUPER_ADMIN' && !(resource === 'budgets' && profileRole === 'FINANCE')) return <Alert variant="destructive"><AlertDescription>You do not have permission to create this resource.</AlertDescription></Alert>;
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
  return <><PageHeader eyebrow="System administration" title={title} description="Complete the required fields. Changes are saved to the procurement workspace and recorded in the audit trail." actions={<Button variant="outline" asChild><Link href="/admin">Back to administration</Link></Button>} /><Card className="max-w-3xl"><CardContent className="p-5 sm:p-6"><form onSubmit={submit} className="space-y-5">
    {['users', 'divisions', 'categories'].includes(resource) && <FormField id="resource-name" label="Name" required><Input id="resource-name" name="name" minLength={2} required /></FormField>}
    {resource === 'users' && <><FormField id="resource-email" label="Email" required><Input id="resource-email" type="email" name="email" autoComplete="email" required /></FormField><FormField id="resource-role" label="Role" required><NativeSelect id="resource-role" name="role" value={selectedRole} onChange={event => setSelectedRole(event.target.value)}>{roles.map(role => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</NativeSelect></FormField><FormField id="resource-division" label="Division" required={selectedRole === 'REQUESTER'} hint={selectedRole === 'REQUESTER' ? 'Requesters must belong to a division.' : 'Optional for this role.'}><NativeSelect id="resource-division" name="divisionId" required={selectedRole === 'REQUESTER'}><option value="">No division</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</NativeSelect></FormField></>}
    {resource === 'divisions' && <FormField id="resource-code" label="Code" required hint="Use letters, numbers, underscores, or hyphens."><Input id="resource-code" name="code" pattern="[A-Za-z0-9_-]+" required /></FormField>}
    {resource === 'categories' && <FormField id="resource-kind" label="Kind" required><NativeSelect id="resource-kind" name="kind"><option value="GOODS">Goods</option><option value="SERVICE">Service</option></NativeSelect></FormField>}
    {resource === 'budgets' && <><FormField id="resource-division" label="Division" required><NativeSelect id="resource-division" name="divisionId" required><option value="">Select division</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</NativeSelect></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-year" label="Year" required><Input id="resource-year" type="number" name="year" min="2020" max="2100" defaultValue={new Date().getFullYear()} required /></FormField><FormField id="resource-allocation" label="Allocation (IDR)" required><Input id="resource-allocation" type="number" name="allocation" min="0" step="0.01" required /></FormField></div><FormField id="resource-source" label="Funding source" required><Input id="resource-source" name="source" minLength={2} required /></FormField></>}
    {resource === 'approval-rules' && <><FormField id="resource-module" label="Module" required><NativeSelect id="resource-module" name="recordType">{sections.filter(item => approvalModuleSlugs.includes(item.slug)).map(item => <option value={item.slug} key={item.slug}>{item.label}</option>)}</NativeSelect></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-step" label="Step" required><Input id="resource-step" type="number" name="step" min="1" defaultValue="1" required /></FormField><FormField id="resource-approver" label="Approver role" required><NativeSelect id="resource-approver" name="role">{approvalRoles.map(role => <option key={role} value={role}>{role.replaceAll('_', ' ')}</option>)}</NativeSelect></FormField></div><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-min" label="Minimum amount" required><Input id="resource-min" type="number" name="minAmount" min="0" defaultValue="0" required /></FormField><FormField id="resource-max" label="Maximum amount"><Input id="resource-max" type="number" name="maxAmount" min="0" /></FormField></div><FormField id="resource-division" label="Division"><NativeSelect id="resource-division" name="divisionId"><option value="">All divisions</option>{divisions.map(division => <option value={division.id} key={division.id}>{division.name}</option>)}</NativeSelect></FormField></>}
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end gap-3 border-t pt-5"><Button type="button" variant="outline" asChild><Link href="/admin">Cancel</Link></Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
  </form></CardContent></Card></>;
}
