import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from './card';
import { cn } from '@/lib/utils';

const tones = {
  teal: 'bg-teal-50 text-teal-700 ring-teal-100',
  sky: 'bg-sky-50 text-sky-700 ring-sky-100',
  amber: 'bg-amber-50 text-amber-700 ring-amber-100',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-100',
} as const;

export function DetailStat({
  icon: Icon,
  label,
  value,
  detail,
  tone = 'teal',
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  detail?: string;
  tone?: keyof typeof tones;
}) {
  return (
    <Card className="min-w-0 p-4 transition-shadow hover:shadow-md sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-[.12em] text-slate-500">{label}</p>
        <span className={cn('grid h-9 w-9 shrink-0 place-items-center rounded-xl ring-1', tones[tone])}>
          <Icon size={17} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3 min-w-0 break-words text-base font-semibold tracking-tight text-slate-900 sm:text-lg">{value}</div>
      {detail && <p className="mt-1 truncate text-xs text-slate-500">{detail}</p>}
    </Card>
  );
}
