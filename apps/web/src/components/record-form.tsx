'use client';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import type { ModuleSlug } from '@/lib/modules';
export function RecordForm({ module, title }: { module: ModuleSlug; title: string }) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    const data = new FormData(event.currentTarget);
    const body = {
      title: String(data.get('title')),
      description: String(data.get('description')),
      amount: data.get('amount') ? Number(data.get('amount')) : undefined,
      priority: String(data.get('priority')),
      dueAt: data.get('dueAt') ? new Date(String(data.get('dueAt'))).toISOString() : undefined,
    };
    try {
      const record = await api<{ id: string }>(`/records/${module}`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      toast.success('Record created');
      router.push(`/modules/${module}/${record.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save');
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="mb-8">
        <Link href={`/modules/${module}`} className="text-sm text-teal-700">
          ← Back to {title}
        </Link>
        <h1 className="mt-3 text-3xl font-bold">New {title}</h1>
      </div>
      <form onSubmit={submit} className="card max-w-3xl space-y-6 p-6">
        <label className="block text-sm font-medium">
          Title *
          <input className="field mt-2" name="title" minLength={3} maxLength={200} required />
        </label>
        <label className="block text-sm font-medium">
          Description
          <textarea className="field mt-2 min-h-28" name="description" maxLength={10000} />
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Estimated amount (IDR)
            <input className="field mt-2" type="number" name="amount" min="0" step="0.01" />
          </label>
          <label className="block text-sm font-medium">
            Priority
            <select className="field mt-2" name="priority" defaultValue="NORMAL">
              <option value="LOW">Low</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent</option>
            </select>
          </label>
        </div>
        <label className="block text-sm font-medium">
          Deadline
          <input className="field mt-2" type="datetime-local" name="dueAt" />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3 border-t pt-5">
          <Link href={`/modules/${module}`} className="rounded-xl border px-4 py-2">
            Cancel
          </Link>
          <button className="btn" disabled={saving}>
            {saving ? 'Saving…' : 'Create record'}
          </button>
        </div>
      </form>
    </>
  );
}
