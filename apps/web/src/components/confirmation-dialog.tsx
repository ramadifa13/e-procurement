'use client';

import { useEffect, useRef } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';

export function ConfirmationDialog({ open, title, description, confirmLabel = 'Confirm', cancelLabel = 'Cancel', danger = false, busy = false, confirmDisabled = false, onConfirm, onCancel, children }: { open: boolean; title: string; description: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean; busy?: boolean; confirmDisabled?: boolean; onConfirm: () => void; onCancel: () => void; children?: React.ReactNode }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (!open) return; const previous = document.activeElement; return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); }; }, [open]);

  return <Dialog open={open} onOpenChange={nextOpen => { if (!nextOpen && !busy) onCancel(); }}>
    <DialogContent showClose={false} className="max-w-md gap-0 p-0" onOpenAutoFocus={event => { event.preventDefault(); cancelRef.current?.focus(); }} onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onInteractOutside={event => { if (busy) event.preventDefault(); }}>
      <div className={`h-1.5 w-full ${danger ? 'bg-rose-500' : 'bg-teal-600'}`} />
      <div className="p-5 sm:p-6">
        <DialogHeader className="flex-row items-start gap-3 pr-2">
          <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${danger ? 'bg-rose-50 text-rose-700' : 'bg-teal-50 text-teal-700'}`}>{danger ? <AlertTriangle size={21} aria-hidden="true" /> : <CheckCircle2 size={21} aria-hidden="true" />}</span>
          <div className="min-w-0 flex-1"><DialogTitle>{title}</DialogTitle><DialogDescription className="mt-1.5 leading-relaxed">{description}</DialogDescription></div>
        </DialogHeader>
        {children && <div className="mt-5">{children}</div>}
        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
          <Button ref={cancelRef} type="button" variant="outline" disabled={busy} onClick={onCancel}>{cancelLabel}</Button>
          <Button type="button" variant={danger ? 'destructive' : 'default'} disabled={busy || confirmDisabled} onClick={onConfirm}>{busy ? 'Processing…' : confirmLabel}</Button>
        </div>
      </div>
    </DialogContent>
  </Dialog>;
}
