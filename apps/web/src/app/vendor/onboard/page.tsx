'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowRight, Building2, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';

export default function VendorOnboardPage() {
  const router = useRouter(); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    try { await api('/identity/vendor-onboard', { method: 'POST', body: JSON.stringify({ name: String(data.get('name')), taxId: String(data.get('taxId')) || undefined, address: String(data.get('address')) || undefined, phone: String(data.get('phone')) || undefined }) }); router.replace('/dashboard'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to register vendor'); } finally { setBusy(false); }
  }
  return <main className="min-h-screen bg-slate-100 px-5 py-8 sm:px-8 lg:flex lg:items-center lg:justify-center"><div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl lg:grid-cols-[0.85fr_1.15fr]"><section className="hidden bg-ink p-10 text-white lg:flex lg:flex-col lg:justify-between"><div><div className="flex items-center gap-3 text-lg font-bold"><span className="rounded-xl bg-teal-500 px-3 py-2">EP</span>E-Procurement</div><h2 className="mt-20 max-w-sm text-4xl font-semibold leading-tight">Set up your company profile.</h2><p className="mt-5 max-w-sm text-slate-300">Your information will be reviewed by the procurement team before bidding is enabled.</p></div><p className="flex items-center gap-2 text-sm text-slate-300"><ShieldCheck size={18} className="text-teal-400" /> Your profile is securely stored</p></section><section className="p-7 sm:p-10 lg:p-14"><Link href="/login" className="text-sm font-medium text-teal-700 hover:underline">← Sign in</Link><div className="mt-10 flex items-center gap-2 text-sm font-medium text-teal-700"><Building2 size={17} /> Company profile</div><h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">Complete vendor profile</h1><p className="mt-2 text-slate-500">Provide your company details for verification.</p><form className="mt-8 space-y-5" onSubmit={submit}><FormField id="company-name" label="Company name" required><Input id="company-name" name="name" minLength={2} placeholder="Your legal company name" required /></FormField><div className="grid gap-5 sm:grid-cols-2"><FormField id="company-tax-id" label="Tax ID"><Input id="company-tax-id" name="taxId" placeholder="Optional" /></FormField><FormField id="company-phone" label="Phone"><Input id="company-phone" name="phone" type="tel" placeholder="Optional" /></FormField></div><FormField id="company-address" label="Address"><Input id="company-address" name="address" placeholder="Registered company address" /></FormField>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<Button className="w-full py-3" disabled={busy}>{busy ? 'Saving profile…' : <>Submit for verification <ArrowRight size={17} /></>}</Button></form></section></div></main>;
}
