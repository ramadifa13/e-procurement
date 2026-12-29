'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, LockKeyhole } from 'lucide-react';
import { api, supabase } from '@/lib/api';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { DeveloperCard } from '@/components/developer-card';

export default function LoginPage() {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      const result = await supabase().auth.signInWithPassword({
        email: String(data.get('email')),
        password: String(data.get('password')),
      });
      if (result.error) {
        setError(result.error.message);
        return;
      }
      try {
        await api('/operations/me');
        window.location.replace('/dashboard');
      } catch (err) {
        if (result.data.user?.user_metadata?.registration_type === 'vendor') window.location.replace('/vendor/onboard');
        else setError(err instanceof Error ? err.message : 'Unable to load your account profile');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8 sm:px-8 lg:flex lg:items-center lg:justify-center">
      <div className="grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden bg-ink p-10 text-white lg:flex lg:flex-col lg:justify-between">
          <div>
            <div className="inline-flex rounded-2xl bg-white px-3 py-2"><img src="/e-procurement-logo.webp" alt="E-Procurement" className="h-14 w-auto max-w-[260px] object-contain" /></div>
            <h2 className="mt-20 max-w-md text-4xl font-semibold leading-tight">Make every procurement decision clear, controlled, and accountable.</h2>
            <p className="mt-5 max-w-md text-slate-300">A unified workspace for planning, sourcing, approvals, fulfillment, and supplier performance.</p>
          </div>
          <div className="space-y-3 text-sm text-slate-300">
            <p className="flex items-center gap-2"><CheckCircle2 size={17} className="text-teal-400" /> Role-based access for every team</p>
            <p className="flex items-center gap-2"><CheckCircle2 size={17} className="text-teal-400" /> Audited workflows and live status</p>
            <p className="flex items-center gap-2"><CheckCircle2 size={17} className="text-teal-400" /> Secure document collaboration</p>
          </div>
        </section>
        <section className="p-7 sm:p-10 lg:p-14">
          <div className="mb-10 lg:hidden"><img src="/e-procurement-logo.webp" alt="E-Procurement" className="h-12 w-auto max-w-[230px] object-contain" /></div>
          <div className="flex items-center gap-2 text-sm font-medium text-teal-700"><LockKeyhole size={16} /> Secure workspace access</div>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-ink">Welcome back</h1>
          <p className="mt-2 text-slate-500">Sign in to your procurement workspace.</p>
          <form onSubmit={submit} className="mt-9 space-y-5">
            <FormField id="login-email" label="Email" required><Input id="login-email" name="email" type="email" autoComplete="email" placeholder="you@company.com" required /></FormField>
            <FormField id="login-password" label="Password" required><Input id="login-password" name="password" type="password" autoComplete="current-password" placeholder="Enter your password" required /></FormField>
            {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
            <Button className="w-full py-3" disabled={loading}>{loading ? 'Signing in…' : <>Sign in <ArrowRight size={17} /></>}</Button>
          </form>
          <p className="mt-7 text-center text-sm text-slate-500">New vendor? <Link className="font-medium text-teal-700 hover:underline" href="/register">Register your company</Link></p>
        </section>
      </div>
      <DeveloperCard />
    </main>
  );
}
