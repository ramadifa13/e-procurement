import * as React from 'react';
import { Label } from './label';
import { cn } from '@/lib/utils';
export function FormField({ id, label, hint, error, required, className, children }: { id: string; label: string; hint?: string; error?: string; required?: boolean; className?: string; children: React.ReactNode }) { const messageId = `${id}-message`; return <div className={cn('grid gap-2', className)}><Label htmlFor={id}>{label}{required && <span aria-hidden="true" className="ml-1 text-rose-600">*</span>}</Label>{children}{(hint || error) && <p id={messageId} role={error ? 'alert' : undefined} className={cn('text-xs leading-relaxed', error ? 'text-rose-600' : 'text-slate-500')}>{error ?? hint}</p>}</div>; }
