'use client';
import * as React from 'react';
import { CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from './input';
export const DateField = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, ...props }, ref) => <div className="relative"><Input ref={ref} type="date" className={cn('pr-10', className)} {...props} /><CalendarDays aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /></div>);
DateField.displayName = 'DateField';
