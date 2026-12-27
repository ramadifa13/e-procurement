import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

export function DetailHeader({
  backHref,
  backLabel,
  eyebrow,
  title,
  description,
  status,
  actions,
  className,
}: {
  backHref: string;
  backLabel: string;
  eyebrow: string;
  title: string;
  description?: string;
  status?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('relative mb-6 overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm', className)}>
      <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full bg-teal-100/60 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 right-1/3 h-44 w-44 rounded-full bg-cyan-100/40 blur-3xl" />
      <div className="relative p-5 sm:p-7">
        <Link href={backHref} className="mb-5 inline-flex min-h-9 items-center gap-2 rounded-xl px-2.5 text-sm font-medium text-slate-500 transition-colors hover:bg-teal-50 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
          <ArrowLeft size={16} aria-hidden="true" />
          {backLabel}
        </Link>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[.2em] text-teal-700 sm:text-[11px]">{eyebrow}</p>
            <h1 className="mt-2 break-words text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">{title}</h1>
            {description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-500 sm:text-[15px]">{description}</p>}
          </div>
          {(status || actions) && <div className="flex shrink-0 flex-wrap items-center gap-2">{status}{actions}</div>}
        </div>
      </div>
    </section>
  );
}
