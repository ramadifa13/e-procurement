'use client';
import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';

export function ConfirmationDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const dialogId = useId();
  useEffect(() => {
    if (!open) return;
    cancelButtonRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [busy, onCancel, open]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4"
      role="presentation"
      onMouseDown={() => { if (!busy) onCancel(); }}
    >
        <section
        className="card w-full max-w-md p-6 shadow-xl"
        role="alertdialog"
        aria-modal="true"
          aria-labelledby={`${dialogId}-title`}
          aria-describedby={`${dialogId}-description`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-start gap-4">
          <span
            className={`rounded-xl p-3 ${danger ? 'bg-red-50 text-red-700' : 'bg-teal-50 text-teal-700'}`}
          >
            <AlertTriangle size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id={`${dialogId}-title`} className="text-lg font-semibold text-slate-900">
              {title}
            </h2>
            <p id={`${dialogId}-description`} className="mt-2 text-sm leading-6 text-slate-600">
              {description}
            </p>
          </div>
          <button
            type="button"
            className="btn-icon"
            aria-label="Close dialog"
            title="Close dialog"
            onClick={onCancel}
            disabled={busy}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
        <div className="mt-6 flex justify-end gap-3">
          <button ref={cancelButtonRef} type="button" className="btn-secondary" onClick={onCancel} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={
              danger
                ? 'rounded-xl bg-red-700 px-4 py-2 font-medium text-white transition hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50'
                : 'btn'
            }
            onClick={onConfirm}
            disabled={busy || confirmDisabled}
          >
            {busy ? 'Processing…' : confirmLabel}
          </button>
        </div>
      </section>
    </div>
  );
}
