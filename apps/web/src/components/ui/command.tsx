'use client';
import * as React from 'react';
import { Command as CommandPrimitive } from 'cmdk';
import { Search } from 'lucide-react';
import { cn } from '@/lib/utils';
export const Command = React.forwardRef<React.ElementRef<typeof CommandPrimitive>, React.ComponentPropsWithoutRef<typeof CommandPrimitive>>(({ className, ...props }, ref) => <CommandPrimitive ref={ref} className={cn('flex h-full w-full flex-col overflow-hidden rounded-xl bg-white text-slate-900', className)} {...props} />);
Command.displayName = CommandPrimitive.displayName;
export function CommandInput({ className, ...props }: React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>) { return <div className="flex items-center gap-2 border-b border-slate-100 px-3"><Search className="h-4 w-4 shrink-0 text-slate-400" /><CommandPrimitive.Input className={cn('flex h-11 w-full bg-transparent text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50', className)} {...props} /></div>; }
export const CommandList = React.forwardRef<React.ElementRef<typeof CommandPrimitive.List>, React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>>(({ className, ...props }, ref) => <CommandPrimitive.List ref={ref} className={cn('max-h-72 overflow-y-auto overflow-x-hidden p-1.5', className)} {...props} />);
CommandList.displayName = CommandPrimitive.List.displayName;
export const CommandEmpty = (props: React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>) => <CommandPrimitive.Empty className="py-7 text-center text-sm text-slate-500" {...props} />;
export const CommandGroup = React.forwardRef<React.ElementRef<typeof CommandPrimitive.Group>, React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>>(({ className, ...props }, ref) => <CommandPrimitive.Group ref={ref} className={cn('overflow-hidden p-1 text-slate-700 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-slate-400', className)} {...props} />);
CommandGroup.displayName = CommandPrimitive.Group.displayName;
export const CommandItem = React.forwardRef<React.ElementRef<typeof CommandPrimitive.Item>, React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>>(({ className, ...props }, ref) => <CommandPrimitive.Item ref={ref} className={cn('relative flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-2 text-sm text-slate-800 outline-none aria-selected:bg-teal-50 aria-selected:text-teal-900 aria-disabled:pointer-events-none aria-disabled:opacity-50', className)} {...props} />);
CommandItem.displayName = CommandPrimitive.Item.displayName;
export const CommandSeparator = (props: React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>) => <CommandPrimitive.Separator className="-mx-1 my-1 h-px bg-slate-100" {...props} />;
