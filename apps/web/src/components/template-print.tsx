'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

type Template = { name: string; content: string };
type Kind = 'PO' | 'CONTRACT' | 'BAST';

export function TemplatePrint({ kind, values, label }: { kind: Kind; values: Record<string, string>; label: string }) {
  const [template, setTemplate] = useState<Template | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  async function show() {
    setBusy(true);
    try {
      const active = await api<Template | null>(`/admin/templates/active/${kind}`);
      if (!active) { window.print(); return; }
      setTemplate(active); setOpen(true);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to load document template'); }
    finally { setBusy(false); }
  }
  const rendered = template?.content.replace(/\{\{\s*(number|title|vendor|amount|deadline|description)\s*\}\}/g, (_, field: string) => values[field] ?? '—') ?? '';
  return <>
    <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => void show()}>{busy ? 'Loading…' : label}</button>
    {open && template && <div role="dialog" aria-modal="true" aria-label="Document print preview" className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/50 p-4"><div className="mx-auto max-w-3xl rounded-xl bg-white p-6 shadow-xl"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">{template.name}</h2><div className="flex gap-2"><button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Close</button><button type="button" className="btn" onClick={() => window.print()}>Print</button></div></div><pre className="print-template whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-900">{rendered}</pre></div></div>}
  </>;
}
