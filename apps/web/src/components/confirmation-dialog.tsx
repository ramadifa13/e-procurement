'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { Button } from './ui/button';

export function ConfirmationDialog({ open, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, confirmDisabled = false, onConfirm, onCancel, children }: { open: boolean; title: string; description: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean; busy?: boolean; confirmDisabled?: boolean; onConfirm: () => void; onCancel: () => void; children?: React.ReactNode }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!open) return; const previous = document.activeElement; cancelRef.current?.focus(); return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); }; }, [open]);
  if (!open) return null;

  return (
    <section role="dialog" aria-modal="false" aria-label={title} onKeyDown={event => { if (event.key === 'Escape' && !busy) { event.stopPropagation(); onCancel(); } }} className="fixed inset-x-4 top-20 z-[45] mx-auto max-h-[calc(100dvh-6rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:right-6 sm:left-auto sm:mx-0 sm:p-6">
      <div className="flex items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${danger ? 'bg-rose-50 text-rose-700' : 'bg-teal-50 text-teal-700'}`}><AlertTriangle size={19} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><h2 className="text-lg font-semibold text-slate-900">{title}</h2><p className="mt-2 text-sm leading-relaxed text-slate-500">{description}</p></div>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" disabled={busy} onClick={onCancel} aria-label="Close confirmation"><X size={17} /></Button>
      </div>
      {children}
      <div className="mt-5 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
        <Button ref={cancelRef} type="button" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
        <Button type="button" variant={danger ? 'destructive' : 'default'} disabled={busy || confirmDisabled} onClick={onConfirm}>{busy ? 'Processing…' : confirmLabel}</Button>
      </div>
    </section>
  );
}
