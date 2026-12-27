'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';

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
    <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => void show()}>{busy ? 'Loading…' : label}</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-3xl"><DialogHeader><DialogTitle>{template?.name ?? 'Document print preview'}</DialogTitle></DialogHeader><div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Close</Button><Button type="button" onClick={() => window.print()}>Print</Button></div><pre className="print-template max-h-[65vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-5 font-sans text-sm leading-7 text-slate-900">{rendered}</pre></DialogContent></Dialog>
  </>;
}
