'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MoreHorizontal, Plus, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/format';
import type { ModuleSlug } from '@/lib/modules';

type RecordItem = {
  id: string;
  number: string;
  title: string;
  status: string;
  amount: string | null;
  createdAt: string;
};
const statuses = [
  'DRAFT',
  'SUBMITTED',
  'IN_REVIEW',
  'APPROVED',
  'REJECTED',
  'REVISION_REQUIRED',
  'PUBLISHED',
  'OPEN',
  'CLOSED',
  'AWARDED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
  'PAID',
];
const creatableModules: ModuleSlug[] = ['planning', 'requisitions', 'rfqs', 'tenders', 'contracts', 'invoices', 'performance'];
const statusClass = (status: string) =>
  ['APPROVED', 'PAID', 'COMPLETED', 'AWARDED'].includes(status)
    ? 'bg-emerald-50 text-emerald-700'
    : ['REJECTED', 'CANCELLED'].includes(status)
      ? 'bg-red-50 text-red-700'
      : ['IN_REVIEW', 'OPEN'].includes(status)
        ? 'bg-amber-50 text-amber-700'
        : 'bg-slate-100 text-slate-700';

export function RecordList({ module, title }: { module: ModuleSlug; title: string }) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('created-desc');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    api<Record<string, { read: boolean; write: boolean }>>('/operations/capabilities')
      .then((data) => setCanWrite(Boolean(data[module]?.write)))
      .catch(() => setCanWrite(false));
  }, [module]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<{ items: RecordItem[]; total: number }>(
      `/records/${module}?page=${page}&pageSize=20&search=${encodeURIComponent(search)}&status=${status}&sort=${sort}`
    )
      .then((data) => {
        if (active) {
          setItems(data.items);
          setTotal(data.total);
          setError('');
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load records');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [module, page, search, status, sort]);
  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-teal-700">Records</p>
          <h1 className="mt-1 text-3xl font-bold">{title}</h1>
          <p className="mt-2 text-slate-500">Manage and track procurement records.</p>
        </div>
        {canWrite && creatableModules.includes(module) && (
          <Link className="btn" href={`/modules/${module}/new`}>
            <Plus size={18} /> New record
          </Link>
        )}
      </div>
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b bg-slate-50/70 p-4 md:flex-row md:items-center">
          <label className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              aria-label="Search records"
              className="field h-11 pl-10 pr-10"
              placeholder="Search title or number"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                title="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                onClick={() => { setSearch(''); setPage(1); }}
              >
                <X size={16} />
              </button>
            )}
          </label>
          <select
            aria-label="Filter status"
            className="field h-11 md:w-48"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            <option value="">All statuses</option>
            {statuses.map((value) => (
              <option value={value} key={value}>
                {value.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort records"
            className="field h-11 md:w-48"
            value={sort}
            onChange={(event) => { setSort(event.target.value); setPage(1); }}
          >
            <option value="created-desc">Newest first</option>
            <option value="created-asc">Oldest first</option>
            <option value="title-asc">Title A–Z</option>
            <option value="title-desc">Title Z–A</option>
            <option value="number-asc">Number A–Z</option>
          </select>
        </div>
        {loading ? (
          <div className="space-y-3 p-6" aria-label="Loading records">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="h-14 animate-pulse rounded-xl bg-slate-200" />
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="p-8 text-center text-red-700">
            {error}
          </div>
        ) : items.length === 0 ? (
          <div className="p-14 text-center">
            <p className="font-medium text-slate-700">No records found</p>
            <p className="mt-1 text-sm text-slate-500">Try changing the search or status filter.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-white text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  {['Number', 'Title', 'Status', 'Amount', 'Created', ''].map((label) => (
                    <th key={label} className="px-5 py-3 font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="transition-colors hover:bg-teal-50/30">
                    <td className="px-5 py-4 font-semibold text-teal-700">{item.number}</td>
                    <td className="max-w-xs px-5 py-4 font-medium text-slate-800">{item.title}</td>
                    <td className="px-5 py-4">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(item.status)}`}
                      >
                        {item.status.replaceAll('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-slate-700">
                      {item.amount
                        ? new Intl.NumberFormat('id-ID', {
                            style: 'currency',
                            currency: 'IDR',
                            maximumFractionDigits: 0,
                          }).format(Number(item.amount))
                        : '—'}
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="relative px-5 py-4">
                      <button
                        type="button"
                        aria-label={`Actions for ${item.number}`}
                        title={`Actions for ${item.number}`}
                        aria-expanded={menu === item.id}
                        className="rounded-lg p-2 hover:bg-slate-100"
                        onClick={() => setMenu(menu === item.id ? null : item.id)}
                        onKeyDown={(event) => { if (event.key === 'Escape') setMenu(null); }}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menu === item.id && (
                        <div className="absolute right-5 z-10 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                          <Link
                            className="block rounded-lg px-3 py-2 hover:bg-slate-100"
                            href={`/modules/${module}/${item.id}`}
                            onClick={() => setMenu(null)}
                          >
                            View details
                          </Link>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm text-slate-500">
          <span>
            {total} records · Page {page}
          </span>
          <div className="flex gap-2">
            <button
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <button
              className="rounded-lg border border-slate-300 px-3 py-1.5 disabled:opacity-40"
              disabled={page * 20 >= total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
