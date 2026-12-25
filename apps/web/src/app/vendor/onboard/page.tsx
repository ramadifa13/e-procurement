'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';

export default function VendorOnboardPage() {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const data = new FormData(event.currentTarget);
    try {
      await api('/identity/vendor-onboard', {
        method: 'POST',
        body: JSON.stringify({
          name: String(data.get('name')),
          taxId: String(data.get('taxId')) || undefined,
          address: String(data.get('address')) || undefined,
          phone: String(data.get('phone')) || undefined,
        }),
      });
      router.replace('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register vendor');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <section className="card w-full max-w-xl p-8">
        <Link href="/login" className="text-sm text-teal-700">
          ← Sign in
        </Link>
        <h1 className="mt-5 text-2xl font-bold">Complete vendor profile</h1>
        <p className="mt-2 text-slate-500">
          Your company will be reviewed before bidding is enabled.
        </p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium">
            Company name *<input className="field mt-1" name="name" minLength={2} required />
          </label>
          <label className="block text-sm font-medium">
            Tax ID
            <input className="field mt-1" name="taxId" />
          </label>
          <label className="block text-sm font-medium">
            Address
            <input className="field mt-1" name="address" />
          </label>
          <label className="block text-sm font-medium">
            Phone
            <input className="field mt-1" name="phone" />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button className="btn w-full" disabled={busy}>
            {busy ? 'Saving…' : 'Submit for verification'}
          </button>
        </form>
      </section>
    </main>
  );
}
