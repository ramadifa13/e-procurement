'use client';
import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter(); const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    const result = await supabase().auth.signUp({ email: String(data.get('email')), password: String(data.get('password')), options: { emailRedirectTo: `${window.location.origin}/vendor/onboard`, data: { registration_type: 'vendor' } } });
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    if (result.data.session) router.push('/vendor/onboard'); else setMessage('Check your email to confirm your account, then sign in and complete the vendor profile.');
  }
  return <main className="flex min-h-screen items-center justify-center p-6"><section className="card w-full max-w-md p-8"><Link href="/login" className="text-sm text-teal-700">← Sign in</Link><h1 className="mt-5 text-2xl font-bold">Vendor registration</h1><p className="mt-2 text-slate-500">Create your account to join the supplier network.</p>{message ? <div role="status" className="mt-6 rounded-xl bg-teal-50 p-4 text-sm text-teal-800">{message}<Link href="/vendor/onboard" className="mt-3 block font-semibold underline">Complete profile</Link></div> : <form className="mt-6 space-y-4" onSubmit={submit}><label className="block text-sm font-medium">Work email<input className="field mt-1" type="email" name="email" required /></label><label className="block text-sm font-medium">Password<input className="field mt-1" type="password" name="password" minLength={8} required /></label>{error && <p role="alert" className="text-sm text-red-600">{error}</p>}<button className="btn w-full" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button></form>}</section></main>;
}
