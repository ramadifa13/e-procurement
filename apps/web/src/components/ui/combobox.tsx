'use client';
import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './command';
import { Popover, PopoverContent, PopoverTrigger } from './popover';

export type ComboboxOption = { value: string; label: string; keywords?: string[] };
export function Combobox({ id, options, value, onValueChange, placeholder = 'Select an option…', searchPlaceholder = 'Search options…', emptyText = 'No results found.', disabled, required, invalid, describedBy }: { id?: string; options: ComboboxOption[]; value?: string; onValueChange: (value: string) => void; placeholder?: string; searchPlaceholder?: string; emptyText?: string; disabled?: boolean; required?: boolean; invalid?: boolean; describedBy?: string }) {
  const [open, setOpen] = React.useState(false);
  const selected = options.find((option) => option.value === value);
  return <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button id={id} type="button" variant="outline" role="combobox" aria-expanded={open} aria-required={required || undefined} aria-invalid={invalid || undefined} aria-describedby={describedBy} disabled={disabled} className={cn('h-10 w-full justify-between rounded-xl px-3 font-normal text-slate-700', invalid && 'border-rose-400 focus-visible:ring-rose-300')}><span className={cn('truncate', !selected && 'text-slate-400')}>{selected?.label ?? placeholder}</span><ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 text-slate-400" /></Button></PopoverTrigger><PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0" align="start"><Command><CommandInput placeholder={searchPlaceholder} /><CommandList><CommandEmpty>{emptyText}</CommandEmpty><CommandGroup>{options.map((option) => <CommandItem key={option.value} value={option.value} keywords={[option.label, ...(option.keywords ?? [])]} onSelect={() => { onValueChange(option.value); setOpen(false); }}><Check className={cn('h-4 w-4', value === option.value ? 'opacity-100 text-teal-700' : 'opacity-0')} />{option.label}</CommandItem>)}</CommandGroup></CommandList></Command></PopoverContent></Popover>;
}
