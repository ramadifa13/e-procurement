'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Building2, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';

export default function RegisterPage() {
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    try {
      const result = await supabase().auth.signUp({ email: String(data.get('email')), password: String(data.get('password')), options: { emailRedirectTo: window.location.origin + '/vendor/onboard', data: { registration_type: 'vendor' } } });
      if (result.error) { setError(result.error.message); return; }
      if (result.data.session) window.location.assign('/vendor/onboard'); else setMessage('Check your email to confirm your account, then sign in and complete the vendor profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return <main className="min-h-screen bg-slate-100 px-5 py-8 sm:px-8 lg:flex lg:items-center lg:justify-center"><div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl lg:grid-cols-[1.05fr_0.95fr]"><section className="hidden bg-ink p-10 text-white lg:flex lg:flex-col lg:justify-between"><div><div className="flex items-center gap-3 text-lg font-bold"><span className="rounded-xl bg-teal-500 px-3 py-2">EP</span>E-Procurement</div><h2 className="mt-20 max-w-md text-4xl font-semibold leading-tight">Grow your business through trusted procurement opportunities.</h2><p className="mt-5 max-w-md text-slate-300">Register once, complete your company profile, and discover relevant sourcing events.</p></div><p className="flex items-center gap-2 text-sm text-slate-300"><CheckCircle2 size={17} className="text-teal-400" /> Secure supplier onboarding</p></section><section className="p-7 sm:p-10 lg:p-14"><Link href="/login" className="text-sm font-medium text-teal-700 hover:underline">← Sign in</Link><div className="mt-10 flex items-center gap-2 text-sm font-medium text-teal-700"><Building2 size={17} /> Supplier registration</div><h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">Join the supplier network</h1><p className="mt-2 text-slate-500">Create an account to submit your company profile for review.</p>{message ? <div role="status" className="mt-7 rounded-2xl border border-teal-200 bg-teal-50 p-5 text-sm text-teal-900">{message}<Link href="/vendor/onboard" className="mt-4 inline-flex items-center gap-2 font-semibold text-teal-800 underline">Complete profile <ArrowRight size={16} /></Link></div> : <form className="mt-8 space-y-5" onSubmit={submit}><FormField id="register-email" label="Work email" required><Input id="register-email" type="email" name="email" autoComplete="email" placeholder="supplier@company.com" required /></FormField><FormField id="register-password" label="Password" required hint="Use at least 8 characters."><Input id="register-password" type="password" name="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" required /></FormField>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<Button className="w-full py-3" disabled={busy}>{busy ? 'Creating account…' : <>Create supplier account <ArrowRight size={17} /></>}</Button></form>}</section></div></main>;
}
