'use client';
import * as React from 'react';
import { Circle } from 'lucide-react';
import { cn } from '@/lib/utils';

type RadioGroupState = { value?: string; name: string; disabled?: boolean; setValue: (value: string) => void };
const RadioGroupContext = React.createContext<RadioGroupState | null>(null);

type RadioGroupProps = Omit<React.HTMLAttributes<HTMLDivElement>, 'defaultValue' | 'onChange'> & {
  value?: string;
  defaultValue?: string;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  onValueChange?: (value: string) => void;
};

export const RadioGroup = React.forwardRef<HTMLDivElement, RadioGroupProps>(({ className, value, defaultValue, name, disabled, required, onValueChange, ...props }, ref) => {
  const [internalValue, setInternalValue] = React.useState(defaultValue);
  const generatedName = React.useId();
  const setValue = React.useCallback((next: string) => {
    if (value === undefined) setInternalValue(next);
    onValueChange?.(next);
  }, [onValueChange, value]);
  const state = React.useMemo(() => ({ value: value ?? internalValue, name: name ?? generatedName, disabled, setValue }), [value, internalValue, name, generatedName, disabled, setValue]);
  return <RadioGroupContext.Provider value={state}><div ref={ref} role="radiogroup" aria-required={required || undefined} aria-disabled={disabled || undefined} className={cn('grid gap-2', className)} {...props} /></RadioGroupContext.Provider>;
});
RadioGroup.displayName = 'RadioGroup';

type RadioGroupItemProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'name' | 'checked' | 'defaultChecked' | 'onChange'> & {
  value: string;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
};

export const RadioGroupItem = React.forwardRef<HTMLInputElement, RadioGroupItemProps>(({ className, value, disabled, required, onChange, ...props }, ref) => {
  const group = React.useContext(RadioGroupContext);
  const checked = group?.value === value;
  const isDisabled = disabled || group?.disabled;
  return <span className={cn('relative inline-grid h-5 w-5 shrink-0 place-items-center', className)}><input ref={ref} type="radio" name={group?.name} value={value} checked={checked} disabled={isDisabled} required={required} onChange={event => { if (event.target.checked) group?.setValue(value); onChange?.(event); }} className="peer sr-only" {...props} /><span aria-hidden="true" className="grid h-4 w-4 place-items-center rounded-full border border-slate-300 bg-white text-teal-700 transition peer-checked:border-teal-700 peer-focus-visible:outline-none peer-focus-visible:ring-2 peer-focus-visible:ring-teal-500 peer-focus-visible:ring-offset-2 peer-disabled:opacity-50">{checked && <Circle className="h-2.5 w-2.5 fill-current" />}</span></span>;
});
RadioGroupItem.displayName = 'RadioGroupItem';
