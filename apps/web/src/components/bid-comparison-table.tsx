'use client';

import { Card } from './ui/card';
import { Input } from './ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

export type ComparableBid = { id: string; amount: string; vendor: { name: string } };
const money = (value: string | number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value));

export function BidComparisonTable({ bids }: { bids: ComparableBid[] }) {
  const lowest = bids.reduce((minimum, bid) => Math.min(minimum, Number(bid.amount)), Number.POSITIVE_INFINITY);
  return <Card className="overflow-hidden">
    <div className="border-b border-slate-100 p-5 sm:p-6"><h2 className="font-semibold text-slate-900">Bid comparison and scoring</h2><p className="mt-1 text-sm text-slate-500">Price index compares each offer against the lowest submitted amount. Enter the committee’s administrative and technical scores.</p></div>
    <div className="overflow-x-auto"><Table className="min-w-[780px]"><TableHeader><TableRow className="hover:bg-transparent"><TableHead>Vendor</TableHead><TableHead>Bid amount</TableHead><TableHead>Price index</TableHead><TableHead className="min-w-44">Administrative score</TableHead><TableHead className="min-w-44">Technical score</TableHead></TableRow></TableHeader><TableBody>{bids.map(bid => {
      const amount = Number(bid.amount);
      const score = Number.isFinite(lowest) && amount > 0 ? Math.min(100, lowest / amount * 100) : 0;
      return <TableRow key={bid.id}><TableCell><p className="font-semibold text-slate-800">{bid.vendor.name}</p></TableCell><TableCell className="whitespace-nowrap font-medium text-slate-700">{money(amount)}</TableCell><TableCell><div className="min-w-32"><div className="flex justify-between gap-2 text-xs"><span className="font-semibold text-slate-700">{score.toFixed(1)}%</span><span className="text-slate-400">price score</span></div><div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-teal-500 to-cyan-500" style={{ width: `${score}%` }} /></div></div></TableCell><TableCell><Input aria-label={`Administrative score for ${bid.vendor.name}`} type="number" name={`admin-${bid.id}`} min="0" max="100" required placeholder="0–100" /></TableCell><TableCell><Input aria-label={`Technical score for ${bid.vendor.name}`} type="number" name={`technical-${bid.id}`} min="0" max="100" required placeholder="0–100" /></TableCell></TableRow>;
    })}</TableBody></Table></div>
  </Card>;
}
