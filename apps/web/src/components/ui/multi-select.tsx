'use client';
import * as React from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
export function MultiSelect({ options, value, onValueChange, placeholder = 'Choose options…', searchPlaceholder = 'Search…', disabled }: { options: { value: string; label: string }[]; value: string[]; onValueChange: (value: string[]) => void; placeholder?: string; searchPlaceholder?: string; disabled?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const selected = options.filter((option) => value.includes(option.value));
  const toggle = (item: string) => onValueChange(value.includes(item) ? value.filter((current) => current !== item) : [...value, item]);
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button type="button" variant="outline" disabled={disabled} role="combobox" aria-expanded={open} className="h-auto min-h-10 w-full justify-between gap-2 px-3 py-2 font-normal"><span className={cn('flex min-w-0 flex-1 flex-wrap gap-1', !selected.length && 'text-slate-400')}>{selected.length ? selected.map((option) => <span key={option.value} className="max-w-full truncate rounded-md bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-800">{option.label}</span>) : placeholder}</span><ChevronDown className="h-4 w-4 shrink-0 text-slate-400" /></Button></PopoverTrigger><PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start"><Command><CommandInput placeholder={searchPlaceholder} /><CommandList><CommandEmpty>No options found.</CommandEmpty><CommandGroup>{options.map((option) => <CommandItem key={option.value} value={option.value} keywords={[option.label]} onSelect={() => toggle(option.value)}><span className={cn('mr-1 grid h-4 w-4 place-items-center rounded border', value.includes(option.value) ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 text-transparent')}><Check className="h-3 w-3" /></span>{option.label}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>;
}
