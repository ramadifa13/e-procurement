'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { api, downloadApi } from '@/lib/api';
import type { ModuleSlug } from '@/lib/modules';
import { formatDate, formatDateTime } from '@/lib/format';
import { DocumentPanel } from './document-panel';
import { ConfirmationDialog } from './confirmation-dialog';
import { TemplatePrint } from './template-print';

type Approval = {
  id: string;
  step: number;
  role: string;
  status: string;
  note: string | null;
  delegatedToId: string | null;
};
type HistoryEntry = { id: string; action: string; createdAt: string; before: unknown; after: unknown };
type RecordData = {
  id: string;
  ownerId: string;
  vendorId: string | null;
  vendor?: { name: string } | null;
  number: string;
  title: string;
  description: string | null;
  status: string;
  amount: string | null;
  priority: string | null;
  dueAt: string | null;
  startsAt: string | null;
  createdAt: string;
  closedAt?: string | null;
  data?: { mode?: string; publishedAt?: string; minutes?: string };
  approvals?: Approval[];
  children?: { id: string; number: string }[];
  invitations?: { vendorId: string; status: string; vendor?: { name: string } }[];
  history?: HistoryEntry[];
  lines: { id: string; description: string; quantity: string; unit: string; unitPrice: string }[];
};
type Profile = { id: string; role: string; vendorId: string | null };
type Bid = { id: string; amount: string; submittedAt: string; vendor?: { name: string } };
type ApproverCandidate = { id: string; name: string; email: string };
type SourcingMessage = { id: string; body: string; kind: string; vendorId: string | null; vendor?: { name: string } | null; meetingAt?: string | null; location?: string | null; attendees?: string[] | null; createdAt: string; author: { name: string; role: string } };

export function RecordDetail({
  module,
  id,
  title,
}: {
  module: ModuleSlug;
  id: string;
  title: string;
}) {
  const router = useRouter();
  const [record, setRecord] = useState<RecordData | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [evaluation, setEvaluation] = useState<{ id: string; status: string } | null>(null);
  const [messages, setMessages] = useState<SourcingMessage[]>([]);
  const [messageBody, setMessageBody] = useState('');
  const [messageVendorId, setMessageVendorId] = useState('');
  const [messageKind, setMessageKind] = useState<'CLARIFICATION' | 'NEGOTIATION' | 'MINUTES' | 'AANWIJZING'>('CLARIFICATION');
  const [meetingAt, setMeetingAt] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');
  const [attendees, setAttendees] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'REVISION_REQUIRED' | 'BID' | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [delegateCandidates, setDelegateCandidates] = useState<ApproverCandidate[]>([]);
  const [delegateId, setDelegateId] = useState('');
  const sourcing = module === 'rfqs' || module === 'tenders';
  const reload = () =>
    api<RecordData>(`/records/${module}/${id}`)
      .then(setRecord)
      .catch((e) => setError(e.message));

  useEffect(() => {
    void reload();
    void api<Profile>('/operations/me')
      .then(setProfile)
      .catch((e) => setError(e.message));
  }, [module, id]);
  useEffect(() => {
    if (sourcing && profile)
      void api<Bid[]>(`/workflow/${module}/${id}/bids`)
        .then(setBids)
        .catch(() => setBids([]));
  }, [module, id, sourcing, profile, record?.status]);
  useEffect(() => {
    if (sourcing && profile) void api<SourcingMessage[]>(`/workflow/${module}/${id}/messages`).then(setMessages).catch(() => setMessages([]));
  }, [module, id, sourcing, profile, record?.status]);

  async function sendMessage() {
    if (messageBody.trim().length < 3) return;
    setBusy(true);
    try {
      const endpoint = ['MINUTES', 'AANWIJZING'].includes(messageKind) ? `/workflow/tenders/${id}/minutes` : `/workflow/${module}/${id}/messages`;
      const payload = ['MINUTES', 'AANWIJZING'].includes(messageKind) ? { kind: messageKind, body: messageBody, meetingAt: meetingAt || undefined, location: meetingLocation || undefined, attendees: attendees.split(',').map(value => value.trim()).filter(Boolean) } : { body: messageBody, kind: messageKind, vendorId: profile?.role === 'VENDOR' ? undefined : messageVendorId || undefined };
      await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      setMessageBody(''); setMeetingAt(''); setMeetingLocation(''); setAttendees('');
      setMessages(await api<SourcingMessage[]>(`/workflow/${module}/${id}/messages`));
      toast.success('Message posted');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Unable to post message'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (sourcing && profile && profile.role !== 'VENDOR')
      void api<{ id: string; status: string } | null>(`/workflow/${module}/${id}/evaluation`)
        .then(setEvaluation)
        .catch(() => setEvaluation(null));
  }, [module, id, sourcing, profile, record?.status]);

  async function action(path: string, body?: object) {
    setBusy(true);
    try {
      await api(`/workflow/${module}/${id}/${path}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      });
      toast.success('Action completed');
      await reload();
      if (path === 'bids') {
        setBids(await api<Bid[]>(`/workflow/${module}/${id}/bids`));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    setBusy(true);
    try {
      const order = await api<{ id: string }>(`/workflow/${module}/${id}/convert-to-order`, { method: 'POST' });
      toast.success('Draft purchase order created');
      router.push(`/modules/orders/${order.id}/edit`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setBusy(false);
    }
  }

  async function cancelOrder() {
    if (cancelReason.trim().length < 3) return;
    setBusy(true);
    try {
      await api(`/workflow/orders/${id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: cancelReason.trim() }) });
      setCancelOpen(false);
      setCancelReason('');
      toast.success('Purchase order cancelled');
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to cancel purchase order');
    } finally { setBusy(false); }
  }

  async function dispatchOrder() {
    setBusy(true);
    try {
      await api(`/workflow/orders/${id}/dispatch`, { method: 'POST' });
      setDispatchOpen(false);
      toast.success('Purchase order sent to vendor portal');
      await reload();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to send purchase order');
    } finally { setBusy(false); }
  }

  if (error)
    return (
      <div role="alert" className="card p-8 text-red-600">
        {error}
      </div>
    );
  if (!record || !profile) return <div className="card h-64 animate-pulse bg-slate-100" />;
  const pending = record.approvals
    ?.filter((a) => a.status === 'IN_REVIEW')
    .sort((a, b) => a.step - b.step || a.id.localeCompare(b.id))[0];
  const mayApprove =
    pending &&
    (profile.role === 'SUPER_ADMIN' ||
      (pending.delegatedToId ? pending.delegatedToId === profile.id : pending.role === profile.role));
  const maySubmit =
    record.ownerId === profile.id && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status);
  const mayPublish =
    sourcing &&
    ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'TENDER_COMMITTEE'].includes(profile.role) &&
    ['APPROVED', 'SUBMITTED'].includes(record.status);
  const mayBid =
    sourcing &&
    profile.role === 'VENDOR' &&
    ['PUBLISHED', 'OPEN'].includes(record.status) &&
    !!record.dueAt &&
    new Date(record.dueAt) > new Date() &&
    (module !== 'tenders' || !record.startsAt || new Date(record.startsAt) <= new Date()) &&
    bids.length === 0 &&
    (module === 'rfqs' || record.invitations?.some((invitation) => invitation.status === 'REGISTERED'));
  const mayRegister =
    module === 'tenders' &&
    profile.role === 'VENDOR' &&
    ['PUBLISHED', 'OPEN'].includes(record.status) &&
    !!record.dueAt &&
    new Date(record.dueAt) > new Date() &&
    (!record.startsAt || new Date(record.startsAt) <= new Date()) &&
    !record.invitations?.some((invitation) => invitation.status === 'REGISTERED');
  const mayEvaluate =
    sourcing &&
    ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'TENDER_COMMITTEE'].includes(profile.role) &&
    !evaluation &&
    ['PUBLISHED', 'OPEN', 'CLOSED'].includes(record.status) &&
    !!record.dueAt &&
    new Date(record.dueAt) <= new Date() &&
    bids.length > 0;
  const mayAward =
    sourcing &&
    ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'TENDER_COMMITTEE'].includes(profile.role) &&
    evaluation?.status === 'APPROVED' &&
    ['PUBLISHED', 'OPEN', 'CLOSED'].includes(record.status);
  const mayConvert = sourcing && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && record.status === 'AWARDED' && !record.children?.length;
  const mayMessage = profile.role === 'VENDOR' || ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) || (module === 'tenders' && profile.role === 'TENDER_COMMITTEE');
  async function confirmDecision() {
    if (!decision) return;
    const current = decision; setDecision(null);
    if (current === 'BID') await action('bids', { amount: Number(bidAmount) });
    else await action('approval', { decision: current, note: decisionNote.trim() });
    setDecisionNote(''); setBidAmount('');
  }

  async function openDelegate(role: string) {
    setBusy(true);
    try {
      const candidates = await api<ApproverCandidate[]>(`/identity/approvers/${role}`);
      setDelegateCandidates(candidates.filter(candidate => candidate.id !== profile?.id));
      setDelegateId(''); setDelegateOpen(true);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to load approvers'); }
    finally { setBusy(false); }
  }

  async function delegate() {
    if (!delegateId) return;
    setBusy(true);
    try {
      await api(`/workflow/${module}/${id}/delegate`, { method: 'POST', body: JSON.stringify({ userId: delegateId }) });
      toast.success('Approval delegated'); setDelegateOpen(false); await reload();
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Unable to delegate approval'); }
    finally { setBusy(false); }
  }

  return (
    <>
      <ConfirmationDialog open={Boolean(decision)} title={decision === 'BID' ? 'Submit bid' : `${decision?.replaceAll('_', ' ')} record`} description="Provide the required details before continuing this workflow action." confirmLabel="Continue" busy={busy} confirmDisabled={decision === 'BID' ? Number(bidAmount) <= 0 : decisionNote.trim().length < 3} onCancel={() => setDecision(null)} onConfirm={() => void confirmDecision()}>
        {decision === 'BID' ? <label className="mt-4 block text-sm font-medium">Bid amount (IDR)<input className="field mt-1" type="number" min="0.01" value={bidAmount} onChange={event => setBidAmount(event.target.value)} required /></label> : <label className="mt-4 block text-sm font-medium">Note<textarea className="field mt-1" value={decisionNote} onChange={event => setDecisionNote(event.target.value)} minLength={3} required /></label>}
      </ConfirmationDialog>
      <ConfirmationDialog open={delegateOpen} title="Delegate approval" description="Choose an active user with the required approver role. The assignment will be audited and the delegate notified." confirmLabel="Delegate" busy={busy} confirmDisabled={!delegateId} onCancel={() => setDelegateOpen(false)} onConfirm={() => void delegate()}>
        <label className="mt-4 block text-sm font-medium">Approver<select className="field mt-1" value={delegateId} onChange={event => setDelegateId(event.target.value)}><option value="">Select a user</option>{delegateCandidates.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.email}</option>)}</select></label>
        {delegateCandidates.length === 0 && <p className="mt-2 text-sm text-slate-600">No other active user has this role.</p>}
      </ConfirmationDialog>
      <Link href={`/modules/${module}`} className="text-sm text-teal-700">
        ← Back to {title}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-teal-700">{record.number}</p>
          <h1 className="mt-1 text-3xl font-bold">{record.title}</h1>
          <p className="mt-2 text-sm text-slate-500">
            Created {formatDate(record.createdAt)}
          </p>
        </div>
        <span className="rounded-full bg-teal-50 px-4 py-2 text-sm font-medium text-teal-700">
          {record.status.replaceAll('_', ' ')}
        </span>
      </div>
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <section className="card p-6 lg:col-span-2">
          <h2 className="text-lg font-semibold">Details</h2>
          <p className="mt-4 whitespace-pre-wrap text-slate-600">
            {record.description || 'No description provided.'}
          </p>
          {sourcing && record.status === 'AWARDED' && <div role="status" className="mt-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900"><p className="font-semibold">Award announced{record.closedAt ? ` · ${formatDateTime(record.closedAt)}` : ''}</p><p className="mt-1">{profile.role === 'VENDOR' ? record.vendorId === profile.vendorId ? 'Your company was selected.' : 'Another vendor was selected.' : `Selected vendor: ${record.vendor?.name ?? 'Unavailable'}`}</p></div>}
          {module === 'evaluations' && record.data?.minutes && <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-semibold">Evaluation minutes</h3><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{record.data.minutes}</p></section>}
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-slate-500">Amount</dt>
              <dd className="font-medium">
                {record.amount
                  ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(
                      Number(record.amount)
                    )
                  : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Priority</dt>
              <dd className="font-medium">{record.priority ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate-500">Deadline</dt>
              <dd className="font-medium">
                {record.dueAt ? formatDateTime(record.dueAt) : '—'}
              </dd>
            </div>
            {module === 'tenders' && <><div><dt className="text-sm text-slate-500">Tender type</dt><dd className="font-medium">{record.data?.mode === 'RESTRICTED' ? 'Restricted' : 'Open'}</dd></div><div><dt className="text-sm text-slate-500">Registration and bidding opens</dt><dd className="font-medium">{record.startsAt ? formatDateTime(record.startsAt) : '—'}</dd></div>{record.data?.publishedAt && <div><dt className="text-sm text-slate-500">Published</dt><dd className="font-medium">{formatDateTime(record.data.publishedAt)}</dd></div>}</>}
          </dl>
          {record.lines.length > 0 && (
            <div className="mt-8">
              <h3 className="font-semibold">Items</h3>
              <ul className="mt-3 divide-y">
                {record.lines.map((line) => (
                  <li className="flex justify-between py-3 text-sm" key={line.id}>
                    <span>{line.description}</span>
                    <span>
                      {line.quantity} {line.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {record.history && <section className="mt-8 border-t pt-6"><h3 className="font-semibold">Revision history</h3>{record.history.length === 0 ? <p className="mt-3 text-sm text-slate-500">No changes recorded yet.</p> : <ol className="mt-3 divide-y text-sm">{record.history.map(entry => { const before = entry.before as { version?: number } | null; const after = entry.after as { version?: number; reason?: string } | null; return <li className="flex flex-wrap justify-between gap-3 py-3" key={entry.id}><span><span className="font-medium">{entry.action.replaceAll('_', ' ')}</span>{before?.version !== undefined && after?.version !== undefined && <span className="ml-2 text-xs text-slate-500">v{before.version} → v{after.version}</span>}{after?.reason && <span className="ml-2 text-slate-600">{after.reason}</span>}</span><time className="text-slate-500">{formatDateTime(entry.createdAt)}</time></li>; })}</ol>}</section>}
          {sourcing && bids.length > 0 && (
            <div className="mt-8">
              <h3 className="font-semibold">Bids</h3>
              <ul className="mt-3 divide-y text-sm">
                {bids.map((bid) => (
                  <li key={bid.id} className="flex justify-between py-3">
                    <span>{bid.vendor?.name ?? 'Your bid'}</span>
                    <span>{Number(bid.amount).toLocaleString('id-ID')} IDR</span>
                  </li>
                ))}
              </ul>
              {bids.map(bid => <DocumentPanel key={bid.id} target={{ bidId: bid.id }} heading={`${bid.vendor?.name ?? 'Your'} offer documents`} editable={profile.role === 'VENDOR' && ['PUBLISHED', 'OPEN'].includes(record.status) && !!record.dueAt && new Date(record.dueAt) > new Date()} />)}
            </div>
          )}
          {sourcing && <section className="mt-8 border-t pt-6">
            <h3 className="font-semibold">Clarifications and negotiation</h3>
            <div className="mt-3 max-h-72 space-y-3 overflow-y-auto">
              {messages.length === 0 ? <p className="text-sm text-slate-500">No messages yet.</p> : messages.map(message =>
                <article key={message.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>{message.author.name} · {message.kind.replaceAll('_', ' ')} · {message.vendorId ? `Private: ${message.vendor?.name ?? (profile.role === 'VENDOR' ? 'your company' : 'vendor')}` : 'All participants'}</span><time>{formatDateTime(message.createdAt)}</time></div>
                  {['MINUTES', 'AANWIJZING'].includes(message.kind) && <p className="mt-1 text-xs text-slate-500">{message.meetingAt ? `Meeting: ${formatDateTime(message.meetingAt)}` : ''}{message.location ? ` · ${message.location}` : ''}{message.attendees?.length ? ` · ${message.attendees.length} attendees` : ''}</p>}
                  <p className="mt-2 whitespace-pre-wrap">{message.body}</p>
                </article>)}
            </div>
            {mayMessage && <div className="mt-4 space-y-2">
              <div className="flex flex-wrap gap-2">
                <select aria-label="Message type" className="field w-auto" value={messageKind} onChange={event => setMessageKind(event.target.value as 'CLARIFICATION' | 'NEGOTIATION' | 'MINUTES' | 'AANWIJZING')}><option value="CLARIFICATION">Clarification</option><option value="NEGOTIATION">Negotiation</option>{module === 'tenders' && profile.role !== 'VENDOR' && <><option value="MINUTES">Tender minutes</option><option value="AANWIJZING">Aanwijzing</option></>}</select>
                {profile.role !== 'VENDOR' && !['MINUTES', 'AANWIJZING'].includes(messageKind) && <select aria-label="Message recipient" className="field w-auto" value={messageVendorId} onChange={event => setMessageVendorId(event.target.value)}><option value="">All participants</option>{record.invitations?.map(invitation => <option key={invitation.vendorId} value={invitation.vendorId}>{invitation.vendor?.name ?? invitation.vendorId}</option>)}</select>}
                <button className="btn" disabled={busy || messageBody.trim().length < 3 || (messageKind === 'AANWIJZING' && !meetingAt)} onClick={() => void sendMessage()}>Post message</button>
              </div>
              {['MINUTES', 'AANWIJZING'].includes(messageKind) && <div className="grid gap-2 sm:grid-cols-3"><label className="text-sm">Meeting time<input aria-label="Meeting time" className="field mt-1" type="datetime-local" value={meetingAt} onChange={event => setMeetingAt(event.target.value)} /></label><label className="text-sm">Location<input aria-label="Meeting location" className="field mt-1" value={meetingLocation} onChange={event => setMeetingLocation(event.target.value)} /></label><label className="text-sm">Attendees<input aria-label="Meeting attendees" className="field mt-1" placeholder="Comma separated" value={attendees} onChange={event => setAttendees(event.target.value)} /></label></div>}
              <textarea aria-label="Sourcing message" className="field" rows={3} placeholder="Ask a clarification or record a negotiation point" value={messageBody} onChange={event => setMessageBody(event.target.value)} />
            </div>}
          </section>}
        </section>
        <section className="card p-6">
          <h2 className="text-lg font-semibold">Workflow</h2>
          <div className="mt-5 space-y-3">
            {maySubmit && (
              <button className="btn w-full" disabled={busy} onClick={() => action('submit')}>
                Submit for approval
              </button>
            )}
            {mayApprove && (
              <>
                <button
                  className="btn w-full"
                  disabled={busy}
                  onClick={() => {
                    setDecision('APPROVED');
                  }}
                >
                  Approve
                </button>
                <button
                  className="w-full rounded-xl border border-red-200 px-4 py-2 text-red-700"
                  disabled={busy}
                  onClick={() => {
                    setDecision('REJECTED');
                  }}
                >
                  Reject
                </button>
                <button
                  className="w-full rounded-xl border px-4 py-2"
                  disabled={busy}
                  onClick={() => {
                    setDecision('REVISION_REQUIRED');
                  }}
                >
                  Request revision
                </button>
                <button type="button" className="btn-secondary w-full" disabled={busy} onClick={() => { if (pending) void openDelegate(pending.role); }}>Delegate approval</button>
              </>
            )}
            {mayPublish && (
              <button className="btn w-full" disabled={busy} onClick={() => action('publish')}>
                Publish opportunity
              </button>
            )}
            {mayBid && (
              <button
                className="btn w-full"
                disabled={busy}
                onClick={() => {
                  setDecision('BID');
                }}
              >
                Submit bid
              </button>
            )}
            {mayRegister && (
              <button className="btn w-full" disabled={busy} onClick={() => action('register')}>
                Register for tender
              </button>
            )}
            {mayEvaluate && (
              <Link className="btn w-full" href={`/modules/${module}/${id}/evaluate`}>
                Evaluate bids
              </Link>
            )}
            {evaluation && (
              <Link
                className="block text-center text-sm text-teal-700"
                href={`/modules/evaluations/${evaluation.id}`}
              >
                Evaluation: {evaluation.status.replaceAll('_', ' ')}
              </Link>
            )}
            {mayAward && (
              <button
                className="btn w-full"
                disabled={busy}
                onClick={() => {
                  if (confirm('Award this opportunity to the approved vendor?'))
                    void action('award');
                }}
              >
                Award winner
              </button>
            )}
            {mayConvert && <button className="btn w-full" disabled={busy} onClick={convert}>Create purchase order</button>}
            {sourcing && record.children?.map(child => <Link key={child.id} className="block text-center text-sm text-teal-700" href={`/modules/orders/${child.id}`}>Purchase order: {child.number}</Link>)}
            {module === 'planning' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role) && <Link className="btn w-full" href={`/modules/planning/${id}/edit`}>Edit plan</Link>}
            {module === 'requisitions' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && (profile.role === 'SUPER_ADMIN' || (profile.role === 'REQUESTER' && record.ownerId === profile.id)) && <Link className="btn w-full" href={`/modules/requisitions/${id}/edit`}>Edit requisition</Link>}
            {module === 'orders' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && <Link className="btn w-full" href={`/modules/orders/${id}/edit`}>Edit purchase order</Link>}
            {module === 'orders' && record.status === 'APPROVED' && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && <button type="button" className="btn w-full" disabled={busy} onClick={() => setDispatchOpen(true)}>Send purchase order to vendor</button>}
            {module === 'orders' && ['DRAFT', 'REVISION_REQUIRED', 'REJECTED', 'IN_REVIEW', 'APPROVED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role) && <button type="button" className="w-full rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50" disabled={busy} onClick={() => setCancelOpen(true)}>Cancel purchase order</button>}
            {module === 'orders' && <TemplatePrint kind="PO" label="Print purchase order" values={{ number: record.number, title: record.title, vendor: record.vendor?.name ?? '—', amount: `${Number(record.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: record.dueAt ? formatDateTime(record.dueAt) : '—', description: record.description ?? '—' }} />}
            {module === 'orders' && <button type="button" className="btn-secondary w-full" onClick={() => void downloadApi(`/workflow/orders/${id}/export`, `${record.number}.pdf`).catch(cause => toast.error(cause instanceof Error ? cause.message : 'Unable to export order'))}>Export PO as PDF</button>}
          </div>
          {record.approvals && (
            <ol className="mt-6 space-y-3 text-sm">
              {record.approvals.map((step) => (
                <li key={step.id} className="rounded-xl bg-slate-50 p-3">
                  <strong>
                    Step {step.step}: {step.role.replaceAll('_', ' ')}
                  </strong>
                  <p className="text-slate-500">{step.status.replaceAll('_', ' ')}</p>
                  {step.note && <p className="mt-1">{step.note}</p>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      <ConfirmationDialog open={cancelOpen} title="Cancel purchase order?" description="The order commitment will be returned to its source requisition. Orders with receipts, invoices or an active contract cannot be cancelled." confirmLabel="Cancel order" danger busy={busy} confirmDisabled={cancelReason.trim().length < 3} onCancel={() => { setCancelOpen(false); setCancelReason(''); }} onConfirm={() => void cancelOrder()}><label className="mt-4 block text-sm font-medium">Reason<textarea className="field mt-1" value={cancelReason} onChange={event => setCancelReason(event.target.value)} minLength={3} maxLength={2000} required /></label></ConfirmationDialog>
      <ConfirmationDialog open={dispatchOpen} title="Send purchase order?" description="The approved order will become active and the vendor will be notified in the portal." confirmLabel="Send order" busy={busy} onCancel={() => setDispatchOpen(false)} onConfirm={() => void dispatchOrder()} />
      <DocumentPanel
        target={{ recordId: id }}
        contractDocument={module === 'contracts'}
        contractReview={module === 'contracts' && ['LEGAL', 'SUPER_ADMIN'].includes(profile.role) && ['DRAFT', 'IN_REVIEW', 'REVISION_REQUIRED'].includes(record.status)}
        editable={
          record.ownerId === profile.id && (['DRAFT', 'REVISION_REQUIRED'].includes(record.status) || (module === 'tenders' && record.status === 'APPROVED') || (module === 'evaluations' && record.status === 'IN_REVIEW'))
        }
      />
    </>
  );
}

