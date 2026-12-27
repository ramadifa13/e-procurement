'use client';

import { Badge } from './ui/badge';
import { Checkbox } from './ui/checkbox';

export type EligibleVendorOption = { id: string; name: string; status: string };

export function VendorEligibilitySelector({ vendors, selectedIds, onChange, disabled = false }: {
  vendors: EligibleVendorOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
}) {
  return <fieldset className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4" disabled={disabled}>
    <legend className="px-2 text-sm font-semibold text-slate-800">Invite approved vendors</legend>
    {vendors.length === 0 ? <p className="text-sm text-slate-500">No approved vendors match this requisition category.</p> : <div className="grid gap-3 sm:grid-cols-2">{vendors.map(vendor => {
      const checked = selectedIds.includes(vendor.id);
      return <label key={vendor.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm transition ${checked ? 'border-teal-300 bg-teal-50/70' : 'border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40'}`}>
        <Checkbox checked={checked} onCheckedChange={value => onChange(value === true ? [...selectedIds, vendor.id] : selectedIds.filter(id => id !== vendor.id))} />
        <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{vendor.name}</span><Badge variant="success">Eligible</Badge>
      </label>;
    })}</div>}
  </fieldset>;
}
