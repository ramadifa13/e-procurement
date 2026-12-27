import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
const badgeVariants = cva('inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold leading-none transition-colors', { variants: { variant: { default: 'border-teal-200 bg-teal-50 text-teal-800', secondary: 'border-slate-200 bg-slate-100 text-slate-700', destructive: 'border-rose-200 bg-rose-50 text-rose-700', outline: 'border-slate-200 bg-white text-slate-600', success: 'border-emerald-200 bg-emerald-50 text-emerald-700', warning: 'border-amber-200 bg-amber-50 text-amber-800', info: 'border-sky-200 bg-sky-50 text-sky-700' } }, defaultVariants: { variant: 'default' } });
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, variant, ...props }: BadgeProps) { return <span className={cn(badgeVariants({ variant }), className)} {...props} />; }
