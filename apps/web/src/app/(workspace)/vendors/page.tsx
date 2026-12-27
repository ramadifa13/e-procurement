'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Building2, MoreHorizontal, Plus, Search } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ConfirmationDialog } from '@/components/confirmation-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { EmptyState } from '@/components/ui/empty-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
type Vendor = { id: string; name: string; email: string; status: string; active: boolean; blacklisted: boolean; eligible: boolean; categories: { category: { name: string } }[] };
export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [canCreate, setCanCreate] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [phone, setPhone] = useState('');
  useEffect(() => { void api<{ role: string }>('/operations/me').then((profile) => setCanCreate(['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role))).catch(() => setCanCreate(false)); }, []);
  useEffect(() => { let active = true; setLoading(true); api<Vendor[]>(`/operations/vendors?search=${encodeURIComponent(search)}`).then((data) => { if (active) { setVendors(data); setError(''); } }).catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load vendors'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [search]);
  async function createVendor() {
    if (name.trim().length < 2 || !email.includes('@')) return;
    setCreating(true);
    try { const vendor = await api<{ id: string }>('/operations/vendors', { method: 'POST', body: JSON.stringify({ name: name.trim(), email: email.trim(), ...(taxId.trim() ? { taxId: taxId.trim() } : {}), ...(phone.trim() ? { phone: phone.trim() } : {}) }) }); toast.success('Vendor created'); setCreateOpen(false); router.push(`/vendors/${vendor.id}`); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to create vendor'); }
    finally { setCreating(false); }
  }
  return <><PageHeader eyebrow="Supplier network" title="Vendors" description="Review company profiles, documents, categories, and eligibility." actions={canCreate ? <Button onClick={() => setCreateOpen(true)}><Plus size={16} />Add vendor</Button> : undefined} /><ConfirmationDialog open={createOpen} title="Add vendor" description="Create a supplier profile, then add categories and review its documents before approval." confirmLabel="Create vendor" busy={creating} confirmDisabled={name.trim().length < 2 || !email.includes('@')} onCancel={() => setCreateOpen(false)} onConfirm={() => void createVendor()}><div className="mt-4 grid gap-3"><FormField id="new-vendor-name" label="Company name" required><Input id="new-vendor-name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={200} required /></FormField><FormField id="new-vendor-email" label="Email" required><Input id="new-vendor-email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></FormField><div className="grid gap-3 sm:grid-cols-2"><FormField id="new-vendor-tax" label="Tax ID"><Input id="new-vendor-tax" value={taxId} onChange={(event) => setTaxId(event.target.value)} maxLength={100} /></FormField><FormField id="new-vendor-phone" label="Phone"><Input id="new-vendor-phone" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={50} /></FormField></div></div></ConfirmationDialog><Card className="overflow-hidden"><div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:p-4"><label className="relative min-w-0 flex-1"><Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><Input className="bg-white pl-9" aria-label="Search vendors" placeholder="Search vendors…" value={search} onChange={(event) => setSearch(event.target.value)} /></label><p className="text-xs text-slate-500">{vendors.length} vendors</p></div>{loading ? <div className="space-y-3 p-4" role="status" aria-label="Loading vendors">{[1, 2, 3].map((item) => <div key={item} className="skeleton h-12" />)}</div> : error ? <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div> : vendors.length === 0 ? <EmptyState icon={Building2} title="No vendors found" description={search ? 'Try another company name or email.' : 'Vendor profiles will appear here after onboarding.'} /> : <Table><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Vendor</TableHead><TableHead>Email</TableHead><TableHead>Categories</TableHead><TableHead>Status</TableHead><TableHead className="w-12"><span className="sr-only">Actions</span></TableHead></TableRow></TableHeader><TableBody>{vendors.map((vendor) => { const status = !vendor.active ? 'Inactive' : vendor.blacklisted ? 'Blacklisted' : vendor.status === 'APPROVED' && !vendor.eligible ? 'Not eligible' : vendor.status.replaceAll('_', ' '); const variant = !vendor.active || vendor.blacklisted ? 'destructive' : vendor.status === 'APPROVED' && vendor.eligible ? 'success' : vendor.status === 'IN_REVIEW' ? 'warning' : 'secondary'; return <TableRow key={vendor.id}><TableCell><div className="font-semibold text-slate-900">{vendor.name}</div></TableCell><TableCell className="text-slate-600">{vendor.email}</TableCell><TableCell className="max-w-64 text-xs text-slate-500">{vendor.categories.map((item) => item.category.name).join(', ') || '—'}</TableCell><TableCell><Badge variant={variant}>{status}</Badge></TableCell><TableCell><DropdownMenu><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${vendor.name}`}><MoreHorizontal size={18} /></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem asChild><Link href={`/vendors/${vendor.id}`}>Review vendor</Link></DropdownMenuItem></DropdownMenuContent></DropdownMenu></TableCell></TableRow>; })}</TableBody></Table>}</Card></>;
}
