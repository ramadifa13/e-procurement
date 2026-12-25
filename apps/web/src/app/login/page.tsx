'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, supabase } from '@/lib/api';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setError('');
    const data = new FormData(event.currentTarget);
    const result = await supabase().auth.signInWithPassword({ email: String(data.get('email')), password: String(data.get('password')) });
    setLoading(false);
    if (result.error) setError(result.error.message); else {
      try { await api('/operations/me'); router.replace('/dashboard'); }
      catch (err) {
        if (result.data.user?.user_metadata?.registration_type === 'vendor') router.replace('/vendor/onboard');
        else setError(err instanceof Error ? err.message : 'Unable to load your account profile');
      }
    }
  }
  return <main className="flex min-h-screen items-center justify-center p-6"><section className="card w-full max-w-md p-8"><div className="mb-8 rounded-xl bg-teal-700 p-3 text-white w-fit">EP</div><h1 className="text-2xl font-bold">E-Procurement</h1><p className="mt-2 text-slate-500">Sign in to your procurement workspace.</p><form onSubmit={submit} className="mt-8 space-y-4"><label className="block text-sm font-medium">Email<input className="field mt-1" name="email" type="email" required /></label><label className="block text-sm font-medium">Password<input className="field mt-1" name="password" type="password" required /></label>{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<button className="btn w-full" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button></form><p className="mt-5 text-center text-sm text-slate-500">New vendor? <Link className="font-medium text-teal-700" href="/register">Register your company</Link></p></section></main>;
}
