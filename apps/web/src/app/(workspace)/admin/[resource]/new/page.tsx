'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { sections } from '@/lib/modules';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const resources = ['users', 'divisions', 'categories', 'budgets', 'approval-rules'] as const;
const roles = ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR'];
const approvalRoles = roles.filter(role => role !== 'REQUESTER');
const approvalModuleSlugs = ['planning', 'requisitions', 'rfqs', 'tenders', 'evaluations', 'orders', 'contracts', 'invoices'];

export default function NewAdminResource() {
  const params = useParams<{ resource: string }>()!; const resource = params.resource;
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [selectedRole, setSelectedRole] = useState('REQUESTER');
  const [divisionId, setDivisionId] = useState('');
  const [profileRole, setProfileRole] = useState<string | null>(null);
  const [divisions, setDivisions] = useState<{ id: string; name: string }[]>([]);
  const [divisionsLoading, setDivisionsLoading] = useState(['users', 'approval-rules', 'budgets'].includes(resource));
  const [divisionsError, setDivisionsError] = useState('');
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => { let active = true; void api<{ role: string }>('/operations/me').then(profile => { if (active) { setProfileRole(profile.role); setError(''); } }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to check access'); }); return () => { active = false; }; }, [retryKey]);
  useEffect(() => { if (!['users', 'approval-rules', 'budgets'].includes(resource)) { setDivisionsLoading(false); return; } let active = true; setDivisionsLoading(true); void api<{ id: string; name: string }[]>(resource === 'budgets' ? '/operations/divisions' : '/admin/divisions').then(result => { if (active) { setDivisions(result); setDivisionsError(''); } }).catch(cause => { if (active) setDivisionsError(cause instanceof Error ? cause.message : 'Unable to load divisions'); }).finally(() => { if (active) setDivisionsLoading(false); }); return () => { active = false; }; }, [resource, retryKey]);
  if (!resources.some(item => item === resource)) return <Alert variant="destructive"><AlertDescription>Unknown resource.</AlertDescription></Alert>;
  if (error && profileRole === null) return <LoadError title="Access could not be checked" message={error} backHref="/admin" backLabel="Administration" onRetry={() => setRetryKey(value => value + 1)} />;
  if (profileRole === null) return <Skeleton className="h-52" role="status" aria-label="Checking access" />;
  if (profileRole !== 'SUPER_ADMIN' && !(resource === 'budgets' && profileRole === 'FINANCE')) return <Alert variant="destructive"><AlertDescription>You do not have permission to create this resource.</AlertDescription></Alert>;
  if (divisionsLoading) return <Skeleton className="h-52" role="status" aria-label="Loading divisions" />;
  if (divisionsError) return <LoadError title="Divisions could not load" message={divisionsError} backHref="/admin" backLabel="Administration" onRetry={() => setRetryKey(value => value + 1)} />;
  if (resource === 'budgets' && divisions.length === 0) return <Card><EmptyState title="No divisions available" description="A division is required before a budget can be created." action={<Button asChild variant="outline"><Link href="/admin">Back to administration</Link></Button>} /></Card>;
  const title = resource === 'users' ? 'Invite user' : resource === 'divisions' ? 'Add division' : resource === 'categories' ? 'Add category' : resource === 'budgets' ? 'Add budget' : 'Add approval rule';
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); const data = new FormData(event.currentTarget);
    let body: object;
    if (resource === 'users') { const selectedDivision = String(data.get('divisionId') ?? ''); body = { name: String(data.get('name')), email: String(data.get('email')), role: String(data.get('role')), divisionId: selectedDivision || undefined }; }
    else if (resource === 'divisions') body = { name: String(data.get('name')), code: String(data.get('code')).toUpperCase() };
    else if (resource === 'categories') body = { name: String(data.get('name')), kind: String(data.get('kind')) };
    else if (resource === 'budgets') body = { divisionId: String(data.get('divisionId')), year: Number(data.get('year')), source: String(data.get('source')), allocation: Number(data.get('allocation')) };
    else { const selectedDivision = String(data.get('divisionId') ?? ''); body = { recordType: String(data.get('recordType')), step: Number(data.get('step')), role: String(data.get('role')), minAmount: Number(data.get('minAmount')), maxAmount: data.get('maxAmount') ? Number(data.get('maxAmount')) : null, divisionId: selectedDivision || null }; }
    try { await api(resource === 'users' ? '/identity/users' : `/admin/${resource}`, { method: 'POST', body: JSON.stringify(body) }); toast.success('Saved successfully'); window.location.assign('/admin'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to save'); }
    finally { setBusy(false); }
  }
  return <><section className="mb-6 rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-white to-indigo-50/60 p-4 shadow-sm sm:p-6"><PageHeader className="mb-0" eyebrow="System administration" title={title} description="Complete the required fields. Changes are saved to the procurement workspace and recorded in the audit trail." actions={<Button variant="outline" asChild><Link href="/admin">Back to administration</Link></Button>} /></section><Card className="max-w-3xl overflow-hidden border-indigo-100"><div className="border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-indigo-700">Configuration</p><h2 className="mt-1 text-lg font-semibold text-slate-900">Resource details</h2></div><CardContent className="p-5 sm:p-6"><form onSubmit={submit} className="space-y-5">
    {['users', 'divisions', 'categories'].includes(resource) && <FormField id="resource-name" label="Name" required><Input id="resource-name" name="name" minLength={2} required /></FormField>}
    {resource === 'users' && <><FormField id="resource-email" label="Email" required><Input id="resource-email" type="email" name="email" autoComplete="email" required /></FormField><FormField id="resource-role" label="Role" required><Select name="role" value={selectedRole} onValueChange={setSelectedRole} required><SelectTrigger id="resource-role"><SelectValue /></SelectTrigger><SelectContent>{roles.map(role => <SelectItem key={role} value={role}>{role.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField><FormField id="resource-division" label="Division" required={selectedRole === 'REQUESTER'} hint={selectedRole === 'REQUESTER' ? 'Requesters must belong to a division.' : 'Optional for this role.'}><Select name="divisionId" value={divisionId} onValueChange={setDivisionId} required={selectedRole === 'REQUESTER'}><SelectTrigger id="resource-division"><SelectValue placeholder="Choose a division" /></SelectTrigger><SelectContent>{divisions.map(division => <SelectItem value={division.id} key={division.id}>{division.name}</SelectItem>)}</SelectContent></Select></FormField></>}
    {resource === 'divisions' && <FormField id="resource-code" label="Code" required hint="Use letters, numbers, underscores, or hyphens."><Input id="resource-code" name="code" pattern="[A-Za-z0-9_-]+" required /></FormField>}
    {resource === 'categories' && <FormField id="resource-kind" label="Kind" required><Select name="kind" defaultValue="GOODS"><SelectTrigger id="resource-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="GOODS">Goods</SelectItem><SelectItem value="SERVICE">Service</SelectItem></SelectContent></Select></FormField>}
    {resource === 'budgets' && <><FormField id="resource-division" label="Division" required><Select name="divisionId" required><SelectTrigger id="resource-division"><SelectValue placeholder="Select division" /></SelectTrigger><SelectContent>{divisions.map(division => <SelectItem value={division.id} key={division.id}>{division.name}</SelectItem>)}</SelectContent></Select></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-year" label="Year" required><Input id="resource-year" type="number" name="year" min="2020" max="2100" defaultValue={new Date().getFullYear()} required /></FormField><FormField id="resource-allocation" label="Allocation (IDR)" required><Input id="resource-allocation" type="number" name="allocation" min="0" step="0.01" required /></FormField></div><FormField id="resource-source" label="Funding source" required><Input id="resource-source" name="source" minLength={2} required /></FormField></>}
    {resource === 'approval-rules' && <><FormField id="resource-module" label="Module" required><Select name="recordType" defaultValue={sections.find(item => approvalModuleSlugs.includes(item.slug))?.slug}><SelectTrigger id="resource-module"><SelectValue /></SelectTrigger><SelectContent>{sections.filter(item => approvalModuleSlugs.includes(item.slug)).map(item => <SelectItem value={item.slug} key={item.slug}>{item.label}</SelectItem>)}</SelectContent></Select></FormField><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-step" label="Step" required><Input id="resource-step" type="number" name="step" min="1" defaultValue="1" required /></FormField><FormField id="resource-approver" label="Approver role" required><Select name="role" defaultValue={approvalRoles[0]}><SelectTrigger id="resource-approver"><SelectValue /></SelectTrigger><SelectContent>{approvalRoles.map(role => <SelectItem key={role} value={role}>{role.replaceAll('_', ' ')}</SelectItem>)}</SelectContent></Select></FormField></div><div className="grid gap-4 sm:grid-cols-2"><FormField id="resource-min" label="Minimum amount" required><Input id="resource-min" type="number" name="minAmount" min="0" defaultValue="0" required /></FormField><FormField id="resource-max" label="Maximum amount"><Input id="resource-max" type="number" name="maxAmount" min="0" /></FormField></div><FormField id="resource-division" label="Division"><Select name="divisionId" defaultValue=""><SelectTrigger id="resource-division"><SelectValue placeholder="All divisions" /></SelectTrigger><SelectContent>{divisions.map(division => <SelectItem value={division.id} key={division.id}>{division.name}</SelectItem>)}</SelectContent></Select></FormField></>}
    {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex justify-end gap-3 border-t pt-5"><Button type="button" variant="outline" asChild><Link href="/admin">Cancel</Link></Button><Button disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button></div>
  </form></CardContent></Card></>;
}
