'use client';

import { FormEvent, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api } from '@/lib/api';

type Bid = { id: string; amount: string; vendor: { name: string } };
export default function EvaluatePage() {
  const params = useParams<{ module: string; id: string }>()!; const router = useRouter();
  const [bids, setBids] = useState<Bid[]>([]); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (!['rfqs', 'tenders'].includes(params.module)) return; api<Bid[]>(`/workflow/${params.module}/${params.id}/bids`).then(setBids).catch(e => setError(e.message)); }, [params.module, params.id]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget); setBusy(true); setError('');
    const weights = { administrative: Number(data.get('administrativeWeight')), technical: Number(data.get('technicalWeight')), price: Number(data.get('priceWeight')) };
    if (weights.administrative + weights.technical + weights.price !== 100) { setError('Weights must total 100'); setBusy(false); return; }
    const scores = bids.map(bid => ({ bidId: bid.id, administrative: Number(data.get(`admin-${bid.id}`)), technical: Number(data.get(`technical-${bid.id}`)) }));
    try { const result = await api<{ id: string }>(`/workflow/${params.module}/${params.id}/evaluate`, { method: 'POST', body: JSON.stringify({ weights, scores, minutes: String(data.get('minutes')).trim() }) }); toast.success('Evaluation submitted for approval'); router.push(`/modules/evaluations/${result.id}`); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to submit evaluation'); }
    finally { setBusy(false); }
  }
  if (!['rfqs', 'tenders'].includes(params.module)) return <div className="card p-8">Evaluation is available for sourcing opportunities.</div>;
  return <><Link href={`/modules/${params.module}/${params.id}`} className="text-sm text-teal-700">← Back to opportunity</Link><h1 className="mb-8 mt-4 text-3xl font-bold">Bid evaluation</h1><form onSubmit={submit} className="space-y-6"><section className="card p-6"><h2 className="text-lg font-semibold">Scoring weights</h2><p className="mt-1 text-sm text-slate-500">The weights must total 100. Price score is calculated from the lowest bid.</p><div className="mt-5 grid gap-4 sm:grid-cols-3"><label className="text-sm font-medium">Administrative %<input className="field mt-1" type="number" name="administrativeWeight" min="0" max="100" defaultValue="20" required /></label><label className="text-sm font-medium">Technical %<input className="field mt-1" type="number" name="technicalWeight" min="0" max="100" defaultValue="50" required /></label><label className="text-sm font-medium">Price %<input className="field mt-1" type="number" name="priceWeight" min="0" max="100" defaultValue="30" required /></label></div></section><section className="card overflow-hidden"><h2 className="border-b p-6 text-lg font-semibold">Participants</h2>{bids.length === 0 ? <p className="p-8 text-slate-500">No bids available for evaluation.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50"><tr><th className="p-4">Vendor</th><th className="p-4">Bid amount</th><th className="p-4">Administrative score</th><th className="p-4">Technical score</th></tr></thead><tbody className="divide-y">{bids.map(bid => <tr key={bid.id}><td className="p-4 font-medium">{bid.vendor.name}</td><td className="p-4">{Number(bid.amount).toLocaleString('id-ID')} IDR</td><td className="p-4"><input className="field" aria-label={`Administrative score for ${bid.vendor.name}`} type="number" name={`admin-${bid.id}`} min="0" max="100" required /></td><td className="p-4"><input className="field" aria-label={`Technical score for ${bid.vendor.name}`} type="number" name={`technical-${bid.id}`} min="0" max="100" required /></td></tr>)}</tbody></table></div>}</section><section className="card p-6"><label className="block text-sm font-medium">Evaluation minutes<textarea className="field mt-2" name="minutes" rows={6} minLength={10} maxLength={10000} required placeholder="Record the administrative, technical and price assessment, clarifications, and recommendation." /></label><p className="mt-2 text-xs text-slate-500">Supporting files can be uploaded from the evaluation detail before approval.</p></section>{error && <p role="alert" className="text-red-600">{error}</p>}<div className="flex justify-end"><button className="btn" disabled={busy || bids.length === 0}>{busy ? 'Submitting…' : 'Submit evaluation'}</button></div></form></>;
}
