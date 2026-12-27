'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Building2, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { LoadError } from '@/components/ui/load-error';
import { PageHeader } from '@/components/ui/page-header';
import { Skeleton } from '@/components/ui/skeleton';

const vendorSchema = z.object({
  name: z.string().trim().min(2, 'Company name must have at least 2 characters.').max(200),
  email: z.string().trim().email('Enter a valid email address.').max(320),
  taxId: z.string().trim().min(3, 'Tax ID must have at least 3 characters.').max(100).optional(),
  phone: z.string().trim().max(50).optional(),
});

export default function NewVendorPage() {
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [canCreate, setCanCreate] = useState(false);
  const [accessError, setAccessError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [phone, setPhone] = useState('');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadAccess() {
    setCheckingAccess(true);
    setAccessError('');
    try {
      const profile = await api<{ role: string }>('/operations/me');
      setCanCreate(['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role));
    } catch (cause) {
      setAccessError(cause instanceof Error ? cause.message : 'Could not check your access.');
    } finally {
      setCheckingAccess(false);
    }
  }

  useEffect(() => { void loadAccess(); }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = vendorSchema.safeParse({
      name,
      email,
      taxId: taxId.trim() || undefined,
      phone: phone.trim() || undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Review the vendor details.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const vendor = await api<{ id: string }>('/operations/vendors', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      window.location.assign(`/vendors/${vendor.id}`);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : 'Unable to create vendor.');
      setSaving(false);
    }
  }

  if (checkingAccess) {
    return <div className="space-y-4" role="status" aria-label="Checking vendor access"><Skeleton className="h-24" /><Skeleton className="h-[28rem]" /></div>;
  }
  if (accessError) {
    return <LoadError title="Vendor access could not be checked" message={accessError} backHref="/vendors" backLabel="Vendors" onRetry={() => void loadAccess()} />;
  }
  if (!canCreate) {
    return <LoadError title="Vendor creation is unavailable" message="Your role does not have permission to create vendor profiles." backHref="/vendors" backLabel="Vendors" />;
  }

  return (
    <>
      <PageHeader
        eyebrow="Supplier network"
        title="Add vendor"
        description="Create the supplier profile. Categories and legal documents can be completed in the vendor review workspace."
        actions={<Button asChild variant="outline"><a href="/vendors"><ArrowLeft size={16} />Back to vendors</a></Button>}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(17rem,.7fr)]">
        <Card className="overflow-hidden">
          <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700"><Building2 size={18} /></span>
              <div><CardTitle>Company information</CardTitle><CardDescription>Enter the supplier’s primary contact and registration details.</CardDescription></div>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={event => void submit(event)} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="new-vendor-name" label="Company name" required>
                  <Input id="new-vendor-name" autoComplete="organization" value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={200} required />
                </FormField>
                <FormField id="new-vendor-email" label="Email" required>
                  <Input id="new-vendor-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={320} required />
                </FormField>
                <FormField id="new-vendor-tax" label="Tax ID" hint="Optional; if entered, provide at least 3 characters.">
                  <Input id="new-vendor-tax" value={taxId} onChange={event => setTaxId(event.target.value)} maxLength={100} />
                </FormField>
                <FormField id="new-vendor-phone" label="Phone">
                  <Input id="new-vendor-phone" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} maxLength={50} />
                </FormField>
              </div>
              {formError && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{formError}</p>}
              <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
                <Button type="button" variant="outline" asChild><a href="/vendors">Cancel</a></Button>
                <Button type="submit" disabled={saving}>{saving ? 'Creating vendor…' : 'Create vendor'}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
        <aside className="rounded-2xl border border-teal-100 bg-gradient-to-br from-white to-teal-50/70 p-5 shadow-sm xl:sticky xl:top-24">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 text-teal-700"><ShieldCheck size={18} /></span>
          <h2 className="mt-4 font-semibold text-slate-900">Next review steps</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">New vendors start in review. Open the profile after creation to add categories, upload current legal documents, and record the review decision.</p>
        </aside>
      </div>
    </>
  );
}
