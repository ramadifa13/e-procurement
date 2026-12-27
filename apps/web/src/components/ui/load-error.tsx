'use client';

import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './button';
import { Card } from './card';

export function LoadError({
  title,
  message,
  backHref,
  backLabel,
  onRetry,
}: {
  title: string;
  message: string;
  backHref?: string;
  backLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <Card className="mx-auto mt-8 max-w-2xl border-rose-200 bg-gradient-to-br from-white to-rose-50/70 p-5 shadow-sm sm:p-7">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-700"><AlertTriangle size={18} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h1 className="font-semibold text-slate-900">{title}</h1>
          <p className="mt-1 break-words text-sm leading-relaxed text-slate-600" role="alert">{message}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={onRetry ?? (() => window.location.reload())}><RefreshCw size={15} />Try again</Button>
            {backHref && <Button asChild type="button" variant="ghost"><a href={backHref}>{backLabel ?? 'Go back'}</a></Button>}
          </div>
        </div>
      </div>
    </Card>
  );
}
