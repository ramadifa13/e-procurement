'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
type Review = { id: string; period: string; orderId: string; quality: string; timeliness: string; price: string; compliance: string; service: string; total: string; recommendation: string; notes: string | null; createdAt: string };
type Scorecard = { vendor: { name: string; status: string; blacklisted: boolean }; reviews: Review[]; average: string | null; count: number };
export default function VendorScorecardPage() {
  const { vendorId } = useParams<{ vendorId: string }>()!; const [data, setData] = useState<Scorecard | null>(null); const [error, setError] = useState('');
  useEffect(() => { api<Scorecard>(`/performance/vendors/${vendorId}`).then(setData).catch(e => setError(e.message)); }, [vendorId]);
  if (error) return <p role="alert" className="card p-6 text-red-600">{error}</p>;
  if (!data) return <div className="card h-52 animate-pulse bg-slate-100" />;
  return <><Link href="/modules/performance" className="text-sm text-teal-700">← Vendor performance</Link><div className="mb-8 mt-4"><p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Scorecard</p><h1 className="mt-1 text-3xl font-bold">{data.vendor.name}</h1><p className="mt-2 text-slate-500">{data.vendor.blacklisted ? 'Blacklisted' : data.vendor.status} · {data.count} reviews · Average {Number(data.average ?? 0).toFixed(2)} / 100</p></div><section className="card overflow-hidden"><h2 className="border-b p-5 text-lg font-semibold">Review history</h2>{data.reviews.length === 0 ? <p className="p-8 text-slate-500">No reviews yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-slate-50"><tr>{['Period', 'Quality', 'Timeliness', 'Price', 'Compliance', 'Service', 'Total', 'Recommendation'].map(label => <th key={label} className="p-4 font-medium">{label}</th>)}</tr></thead><tbody className="divide-y">{data.reviews.map(review => <tr key={review.id}><td className="p-4">{review.period}</td><td className="p-4">{review.quality}</td><td className="p-4">{review.timeliness}</td><td className="p-4">{review.price}</td><td className="p-4">{review.compliance}</td><td className="p-4">{review.service}</td><td className="p-4 font-semibold">{review.total}</td><td className="p-4">{review.recommendation}</td></tr>)}</tbody></table></div>}</section></>;
}
