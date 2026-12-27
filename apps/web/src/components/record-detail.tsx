'use client';

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { CalendarDays, Clock3, Flag, Gavel, Banknote } from 'lucide-react';
import { api, downloadApi } from '@/lib/api';
import type { ModuleSlug } from '@/lib/modules';
import { formatDate, formatDateTime } from '@/lib/format';
import { DocumentPanel } from './document-panel';
import { ConfirmationDialog } from './confirmation-dialog';
import { TemplatePrint } from './template-print';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { DetailHeader } from './ui/detail-header';
import { DetailStat } from './ui/detail-stat';
import { Textarea } from './ui/textarea';
import { LoadError } from './ui/load-error';
import { DateField } from './ui/date-field';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Skeleton } from './ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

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
  const [record, setRecord] = useState<RecordData | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyTotal, setHistoryTotal] = useState<number | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [evaluation, setEvaluation] = useState<{ id: string; status: string } | null>(null);
  const [messages, setMessages] = useState<SourcingMessage[]>([]);
  const [bidsError, setBidsError] = useState('');
  const [messagesError, setMessagesError] = useState('');
  const [evaluationError, setEvaluationError] = useState('');
  const [bidsLoading, setBidsLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(true);
  const [evaluationLoading, setEvaluationLoading] = useState(true);
  const [sourcingRetryKey, setSourcingRetryKey] = useState(0);
  const [messageBody, setMessageBody] = useState('');
  const [messageVendorId, setMessageVendorId] = useState('');
  const [messageKind, setMessageKind] = useState<'CLARIFICATION' | 'NEGOTIATION' | 'MINUTES' | 'AANWIJZING'>('CLARIFICATION');
  const [meetingAt, setMeetingAt] = useState('');
  const [meetingLocation, setMeetingLocation] = useState('');
  const [attendees, setAttendees] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [decision, setDecision] = useState<'APPROVED' | 'REJECTED' | 'REVISION_REQUIRED' | 'BID' | null>(null);
  const [workflowAction, setWorkflowAction] = useState<'submit' | 'publish' | 'register' | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [bidAmount, setBidAmount] = useState('');
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [dispatchOpen, setDispatchOpen] = useState(false);
  const [awardOpen, setAwardOpen] = useState(false);
  const [delegateOpen, setDelegateOpen] = useState(false);
  const [delegateCandidates, setDelegateCandidates] = useState<ApproverCandidate[]>([]);
  const [delegateId, setDelegateId] = useState('');
  const sourcing = module === 'rfqs' || module === 'tenders';
  const reload = () =>
    api<RecordData>(`/records/${module}/${id}`)
      .then(result => { setRecord(result); setHistoryPage(1); setHistoryTotal(null); })
      .catch((e) => setError(e.message));

  async function loadMoreHistory() {
    if (historyBusy) return;
    setHistoryBusy(true);
    try {
      const page = historyPage + 1;
      const result = await api<{ items: HistoryEntry[]; total: number }>(`/records/${module}/${id}/history?page=${page}`);
      setRecord(current => current ? { ...current, history: [...(current.history ?? []), ...result.items.filter(item => !current.history?.some(existing => existing.id === item.id))] } : current);
      setHistoryPage(page);
      setHistoryTotal(result.total);
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Unable to load older history');
    } finally {
      setHistoryBusy(false);
    }
  }

  useEffect(() => {
    let active = true;
    setRecord(null);
    setProfile(null);
    setError('');
    setHistoryPage(1);
    setHistoryTotal(null);
    void api<RecordData>(`/records/${module}/${id}`)
      .then(result => { if (active) setRecord(result); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load record'); });
    void api<Profile>('/operations/me')
      .then(result => { if (active) setProfile(result); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Unable to load profile'); });
    return () => { active = false; };
  }, [module, id]);
  useEffect(() => {
    if (sourcing && profile) {
      let active = true;
      setBidsLoading(true);
      void api<Bid[]>(`/workflow/${module}/${id}/bids`)
        .then(result => { if (active) { setBids(result); setBidsError(''); } })
        .catch(cause => { if (active) { setBids([]); setBidsError(cause instanceof Error ? cause.message : 'Unable to load bids'); } })
        .finally(() => { if (active) setBidsLoading(false); });
      return () => { active = false; };
    }
  }, [module, id, sourcing, profile, record?.status, sourcingRetryKey]);
  useEffect(() => {
    if (sourcing && profile) { let active = true; setMessagesLoading(true); void api<SourcingMessage[]>(`/workflow/${module}/${id}/messages`).then(result => { if (active) { setMessages(result); setMessagesError(''); } }).catch(cause => { if (active) { setMessages([]); setMessagesError(cause instanceof Error ? cause.message : 'Unable to load messages'); } }).finally(() => { if (active) setMessagesLoading(false); }); return () => { active = false; }; }
  }, [module, id, sourcing, profile, record?.status, sourcingRetryKey]);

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
    if (sourcing && profile && profile.role !== 'VENDOR') {
      let active = true;
      setEvaluationLoading(true);
      void api<{ id: string; status: string } | null>(`/workflow/${module}/${id}/evaluation`)
        .then(result => { if (active) { setEvaluation(result); setEvaluationError(''); } })
        .catch(cause => { if (active) { setEvaluation(null); setEvaluationError(cause instanceof Error ? cause.message : 'Unable to load evaluation'); } })
        .finally(() => { if (active) setEvaluationLoading(false); });
      return () => { active = false; };
    }
  }, [module, id, sourcing, profile, record?.status, sourcingRetryKey]);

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
        try { setBids(await api<Bid[]>(`/workflow/${module}/${id}/bids`)); setBidsError(''); }
        catch (cause) { setBidsError(cause instanceof Error ? cause.message : 'Unable to refresh bids'); }
      }
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function convert() {
    setBusy(true);
    try {
      const order = await api<{ id: string }>(`/workflow/${module}/${id}/convert-to-order`, { method: 'POST' });
      toast.success('Draft purchase order created');
      window.location.assign(`/modules/orders/${order.id}/edit`);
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

  if (error) return <LoadError title={`${title} details could not load`} message={error} backHref={`/modules/${module}`} backLabel={`Back to ${title}`} />;
  if (!record || !profile) return <div className="space-y-4" role="status" aria-label="Loading record"><Skeleton className="h-24" /><div className="grid gap-4 lg:grid-cols-3"><Skeleton className="h-80 lg:col-span-2" /><Skeleton className="h-80" /></div></div>;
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
    !bidsLoading && !bidsError &&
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
    !bidsLoading && !evaluationLoading && !bidsError && !evaluationError &&
    !evaluation &&
    ['PUBLISHED', 'OPEN', 'CLOSED'].includes(record.status) &&
    !!record.dueAt &&
    new Date(record.dueAt) <= new Date() &&
    bids.length > 0;
  const mayAward =
    sourcing &&
    ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'TENDER_COMMITTEE'].includes(profile.role) &&
    !evaluationLoading && evaluation?.status === 'APPROVED' &&
    ['PUBLISHED', 'OPEN', 'CLOSED'].includes(record.status);
  const mayConvert = sourcing && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && record.status === 'AWARDED' && !record.children?.length;
  const mayMessage = profile.role === 'VENDOR' || ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) || (module === 'tenders' && profile.role === 'TENDER_COMMITTEE');
  async function confirmDecision() {
    if (!decision) return;
    const current = decision;
    const completed = current === 'BID'
      ? await action('bids', { amount: Number(bidAmount) })
      : await action('approval', { decision: current, note: decisionNote.trim() });
    if (completed) { setDecision(null); setDecisionNote(''); setBidAmount(''); }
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
        {decision === 'BID' ? <FormField id="record-bid-amount" className="mt-4" label="Bid amount (IDR)" required><Input id="record-bid-amount" type="number" min="0.01" value={bidAmount} onChange={event => setBidAmount(event.target.value)} required /></FormField> : <FormField id="record-decision-note" className="mt-4" label="Note" required><Textarea id="record-decision-note" value={decisionNote} onChange={event => setDecisionNote(event.target.value)} minLength={3} required /></FormField>}
      </ConfirmationDialog>
      <ConfirmationDialog open={delegateOpen} title="Delegate approval" description="Choose an active user with the required approver role. The assignment will be audited and the delegate notified." confirmLabel="Delegate" busy={busy} confirmDisabled={!delegateId} onCancel={() => setDelegateOpen(false)} onConfirm={() => void delegate()}>
        <FormField id="record-delegate" className="mt-4" label="Approver" required><Select value={delegateId || 'none'} onValueChange={value => setDelegateId(value === 'none' ? '' : value)}><SelectTrigger id="record-delegate"><SelectValue placeholder="Select a user" /></SelectTrigger><SelectContent><SelectItem value="none">Select a user</SelectItem>{delegateCandidates.map(candidate => <SelectItem key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.email}</SelectItem>)}</SelectContent></Select></FormField>
        {delegateCandidates.length === 0 && <p className="mt-2 text-sm text-slate-600">No other active user has this role.</p>}
      </ConfirmationDialog>
      <ConfirmationDialog open={awardOpen} title="Award this opportunity?" description="The approved evaluation winner will be selected and notified. Review the evaluation and vendor before confirming." confirmLabel="Award winner" busy={busy} onCancel={() => setAwardOpen(false)} onConfirm={() => { void action('award').then(completed => { if (completed) setAwardOpen(false); }); }} />
      <ConfirmationDialog open={Boolean(workflowAction)} title={workflowAction === 'submit' ? 'Submit this record for approval?' : workflowAction === 'publish' ? 'Publish this opportunity?' : 'Register for this tender?'} description={workflowAction === 'publish' ? 'Eligible vendors will be able to view the opportunity after publication.' : workflowAction === 'register' ? 'Your company will be registered for this tender.' : 'The configured approvers will be notified and the record will enter review.'} confirmLabel={workflowAction === 'submit' ? 'Submit' : workflowAction === 'publish' ? 'Publish' : 'Register'} busy={busy} onCancel={() => setWorkflowAction(null)} onConfirm={() => { if (workflowAction) void action(workflowAction).then(completed => { if (completed) setWorkflowAction(null); }); }} />
      <DetailHeader backHref={`/modules/${module}`} backLabel={`Back to ${title}`} eyebrow={`${title} · ${record.number}`} title={record.title} description={`Created ${formatDate(record.createdAt)}${record.vendor?.name ? ` · ${record.vendor.name}` : ''}`} status={<Badge variant={record.status === 'APPROVED' || record.status === 'AWARDED' || record.status === 'PAID' ? 'success' : record.status === 'REJECTED' || record.status === 'CANCELLED' ? 'destructive' : record.status === 'IN_REVIEW' || record.status === 'OPEN' ? 'warning' : 'info'} className="px-3 py-1.5">{record.status.replaceAll('_', ' ')}</Badge>} />
      {sourcing && (bidsError || messagesError || evaluationError) && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span>Some sourcing information could not load: {[bidsError, messagesError, evaluationError].filter(Boolean).join('; ')}</span><Button type="button" variant="outline" size="sm" onClick={() => setSourcingRetryKey(value => value + 1)}>Retry details</Button></div>}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(280px,.8fr)]">
        <Card className="overflow-hidden p-0">
          <div className="border-b border-slate-100 bg-gradient-to-r from-slate-50/90 to-white px-5 py-4 sm:px-6"><h2 className="text-lg font-semibold tracking-tight">Record overview</h2><p className="mt-1 text-sm text-slate-500">Description, key figures, and related activity</p></div>
          <div className="p-5 sm:p-6">
          <p className="whitespace-pre-wrap leading-relaxed text-slate-600">
            {record.description || 'No description provided.'}
          </p>
          {sourcing && record.status === 'AWARDED' && <div role="status" className="mt-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900"><p className="font-semibold">Award announced{record.closedAt ? ` · ${formatDateTime(record.closedAt)}` : ''}</p><p className="mt-1">{profile.role === 'VENDOR' ? record.vendorId === profile.vendorId ? 'Your company was selected.' : 'Another vendor was selected.' : `Selected vendor: ${record.vendor?.name ?? 'Unavailable'}`}</p></div>}
          {module === 'evaluations' && record.data?.minutes && <section className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4"><h3 className="font-semibold">Evaluation minutes</h3><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{record.data.minutes}</p></section>}
          {(record.amount !== null || record.priority || record.dueAt || module === 'tenders') && <section aria-label="Record key information" className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {record.amount !== null && <DetailStat icon={Banknote} label="Amount" value={new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(Number(record.amount))} tone="teal" />}
            {record.priority && <DetailStat icon={Flag} label="Priority" value={record.priority.replaceAll('_', ' ')} tone="amber" />}
            {record.dueAt && <DetailStat icon={CalendarDays} label="Deadline" value={formatDateTime(record.dueAt)} tone="sky" />}
            {module === 'tenders' && <>
              <DetailStat icon={Gavel} label="Tender type" value={record.data?.mode === 'RESTRICTED' ? 'Restricted' : 'Open'} tone="indigo" />
              {record.startsAt && <DetailStat icon={Clock3} label="Registration opens" value={formatDateTime(record.startsAt)} tone="sky" />}
              {record.data?.publishedAt && <DetailStat icon={CalendarDays} label="Published" value={formatDateTime(record.data.publishedAt)} tone="teal" />}
            </>}
          </section>}
          {record.lines.length > 0 && (
            <div className="mt-8">
              <h3 className="font-semibold">Items</h3>
              <ul className="mt-3 divide-y">
                {record.lines.map((line) => (
                  <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white px-3 py-3 text-sm" key={line.id}>
                    <span className="min-w-0 flex-1 font-medium text-slate-700">{line.description}</span>
                    <span className="shrink-0 rounded-lg bg-teal-50 px-2.5 py-1 font-semibold text-teal-800">
                      {line.quantity} {line.unit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {record.history && <section className="mt-8 border-t pt-6"><h3 className="font-semibold">Revision history</h3>{record.history.length === 0 ? <p className="mt-3 text-sm text-slate-500">No changes recorded yet.</p> : <ol className="mt-3 divide-y text-sm">{record.history.map(entry => { const before = entry.before as { version?: number } | null; const after = entry.after as { version?: number; reason?: string } | null; return <li className="flex flex-wrap justify-between gap-3 py-3" key={entry.id}><span><span className="font-medium">{entry.action.replaceAll('_', ' ')}</span>{before?.version !== undefined && after?.version !== undefined && <span className="ml-2 text-xs text-slate-500">v{before.version} → v{after.version}</span>}{after?.reason && <span className="ml-2 text-slate-600">{after.reason}</span>}</span><time className="text-slate-500">{formatDateTime(entry.createdAt)}</time></li>; })}</ol>}{record.history.length >= 100 && (historyTotal === null || historyPage * 100 < historyTotal) && <Button type="button" variant="outline" size="sm" className="mt-4" disabled={historyBusy} onClick={() => void loadMoreHistory()}>{historyBusy ? 'Loading…' : 'Load older history'}</Button>}</section>}
          {sourcing && bidsLoading && <Skeleton className="mt-8 h-20" role="status" aria-label="Loading bids" />}
          {sourcing && !bidsLoading && bids.length > 0 && (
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
              {messagesLoading ? <Skeleton className="h-16" role="status" aria-label="Loading messages" /> : messagesError ? <p className="text-sm text-amber-800">Message history is unavailable.</p> : messages.length === 0 ? <p className="text-sm text-slate-500">No messages yet.</p> : messages.map(message =>
                <article key={message.id} className="rounded-xl bg-slate-50 p-3 text-sm">
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500"><span>{message.author.name} · {message.kind.replaceAll('_', ' ')} · {message.vendorId ? `Private: ${message.vendor?.name ?? (profile.role === 'VENDOR' ? 'your company' : 'vendor')}` : 'All participants'}</span><time>{formatDateTime(message.createdAt)}</time></div>
                  {['MINUTES', 'AANWIJZING'].includes(message.kind) && <p className="mt-1 text-xs text-slate-500">{message.meetingAt ? `Meeting: ${formatDateTime(message.meetingAt)}` : ''}{message.location ? ` · ${message.location}` : ''}{message.attendees?.length ? ` · ${message.attendees.length} attendees` : ''}</p>}
                  <p className="mt-2 whitespace-pre-wrap">{message.body}</p>
                </article>)}
            </div>
            {mayMessage && <div className="mt-4 space-y-2">
              <div className="flex flex-wrap gap-2">
                <Select value={messageKind} onValueChange={value => setMessageKind(value as 'CLARIFICATION' | 'NEGOTIATION' | 'MINUTES' | 'AANWIJZING')}><SelectTrigger aria-label="Message type" className="w-auto min-w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="CLARIFICATION">Clarification</SelectItem><SelectItem value="NEGOTIATION">Negotiation</SelectItem>{module === 'tenders' && profile.role !== 'VENDOR' && <><SelectItem value="MINUTES">Tender minutes</SelectItem><SelectItem value="AANWIJZING">Aanwijzing</SelectItem></>}</SelectContent></Select>
                {profile.role !== 'VENDOR' && !['MINUTES', 'AANWIJZING'].includes(messageKind) && <Select value={messageVendorId || 'all'} onValueChange={value => setMessageVendorId(value === 'all' ? '' : value)}><SelectTrigger aria-label="Message recipient" className="w-auto min-w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All participants</SelectItem>{record.invitations?.map(invitation => <SelectItem key={invitation.vendorId} value={invitation.vendorId}>{invitation.vendor?.name ?? invitation.vendorId}</SelectItem>)}</SelectContent></Select>}
                <Button disabled={busy || messageBody.trim().length < 3 || (messageKind === 'AANWIJZING' && !meetingAt)} onClick={() => void sendMessage()}>Post message</Button>
              </div>
              {['MINUTES', 'AANWIJZING'].includes(messageKind) && <div className="grid gap-2 sm:grid-cols-3"><FormField id="meeting-time" label="Meeting time"><DateField id="meeting-time" aria-label="Meeting time" type="datetime-local" value={meetingAt} onChange={event => setMeetingAt(event.target.value)} /></FormField><FormField id="meeting-location" label="Location"><Input id="meeting-location" aria-label="Meeting location" value={meetingLocation} onChange={event => setMeetingLocation(event.target.value)} /></FormField><FormField id="meeting-attendees" label="Attendees"><Input id="meeting-attendees" aria-label="Meeting attendees" placeholder="Comma separated" value={attendees} onChange={event => setAttendees(event.target.value)} /></FormField></div>}
              <Textarea aria-label="Sourcing message" rows={3} placeholder="Ask a clarification or record a negotiation point" value={messageBody} onChange={event => setMessageBody(event.target.value)} />
            </div>}
          </section>}
          </div>
        </Card>
        <Card className="h-fit border-teal-100/80 p-5 shadow-[0_12px_36px_-28px_rgba(15,118,110,.5)] sm:p-6 xl:sticky xl:top-24">
          <div className="mb-5 flex items-center justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[.16em] text-teal-700">Next steps</p><h2 className="mt-1 text-lg font-semibold tracking-tight">Workflow</h2></div><span className="rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-800">Actions</span></div>
          <div className="mt-5 space-y-3">
            {maySubmit && (
              <Button className="w-full" disabled={busy} onClick={() => setWorkflowAction('submit')}>
                Submit for approval
              </Button>
            )}
            {mayApprove && (
              <>
                <Button
                  className="w-full"
                  disabled={busy}
                  onClick={() => {
                    setDecision('APPROVED');
                  }}
                >
                  Approve
                </Button>
                <Button variant="outline"
                  className="w-full border-rose-200 text-rose-700 hover:bg-rose-50"
                  disabled={busy}
                  onClick={() => {
                    setDecision('REJECTED');
                  }}
                >
                  Reject
                </Button>
                <Button variant="outline"
                  className="w-full"
                  disabled={busy}
                  onClick={() => {
                    setDecision('REVISION_REQUIRED');
                  }}
                >
                  Request revision
                </Button>
                <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => { if (pending) void openDelegate(pending.role); }}>Delegate approval</Button>
              </>
            )}
            {mayPublish && (
                  <Button className="w-full" disabled={busy} onClick={() => setWorkflowAction('publish')}>
                Publish opportunity
              </Button>
            )}
            {mayBid && (
              <Button
                className="w-full"
                disabled={busy}
                onClick={() => {
                  setDecision('BID');
                }}
              >
                Submit bid
              </Button>
            )}
            {mayRegister && (
              <Button className="w-full" disabled={busy} onClick={() => setWorkflowAction('register')}>
                Register for tender
              </Button>
            )}
            {mayEvaluate && (
              <Button asChild className="w-full"><a href={`/modules/${module}/${id}/evaluate`}>
                Evaluate bids
              </a></Button>
            )}
            {evaluation && (
              <a
                className="block text-center text-sm text-teal-700"
                href={`/modules/evaluations/${evaluation.id}`}
              >
                Evaluation: {evaluation.status.replaceAll('_', ' ')}
              </a>
            )}
            {mayAward && (
              <Button
                className="w-full"
                disabled={busy}
                onClick={() => setAwardOpen(true)}
              >
                Award winner
              </Button>
            )}
            {mayConvert && <Button className="w-full" disabled={busy} onClick={convert}>Create purchase order</Button>}
            {sourcing && record.children?.map(child => <a key={child.id} className="block text-center text-sm text-teal-700" href={`/modules/orders/${child.id}`}>Purchase order: {child.number}</a>)}
            {module === 'planning' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role) && <Button asChild className="w-full"><a href={`/modules/planning/${id}/edit`}>Edit plan</a></Button>}
            {module === 'requisitions' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && (profile.role === 'SUPER_ADMIN' || (profile.role === 'REQUESTER' && record.ownerId === profile.id)) && <Button asChild className="w-full"><a href={`/modules/requisitions/${id}/edit`}>Edit requisition</a></Button>}
            {module === 'orders' && ['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && <Button asChild className="w-full"><a href={`/modules/orders/${id}/edit`}>Edit purchase order</a></Button>}
            {module === 'orders' && record.status === 'APPROVED' && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(profile.role) && <Button type="button" className="w-full" disabled={busy} onClick={() => setDispatchOpen(true)}>Send purchase order to vendor</Button>}
            {module === 'orders' && ['DRAFT', 'REVISION_REQUIRED', 'REJECTED', 'IN_REVIEW', 'APPROVED'].includes(record.status) && ['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(profile.role) && <Button type="button" variant="outline" className="w-full border-rose-200 text-rose-700 hover:bg-rose-50" disabled={busy} onClick={() => setCancelOpen(true)}>Cancel purchase order</Button>}
            {module === 'orders' && <TemplatePrint kind="PO" label="Print purchase order" values={{ number: record.number, title: record.title, vendor: record.vendor?.name ?? '—', amount: `${Number(record.amount ?? 0).toLocaleString('id-ID')} IDR`, deadline: record.dueAt ? formatDateTime(record.dueAt) : '—', description: record.description ?? '—' }} />}
            {module === 'orders' && <Button type="button" variant="outline" className="w-full" onClick={() => void downloadApi(`/workflow/orders/${id}/export`, `${record.number}.pdf`).catch(cause => toast.error(cause instanceof Error ? cause.message : 'Unable to export order'))}>Export PO as PDF</Button>}
          </div>
            {record.approvals && (
            <ol className="mt-6 space-y-3 border-t border-slate-100 pt-5 text-sm">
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
        </Card>
      </div>
      <ConfirmationDialog open={cancelOpen} title="Cancel purchase order?" description="The order commitment will be returned to its source requisition. Orders with receipts, invoices or an active contract cannot be cancelled." confirmLabel="Cancel order" danger busy={busy} confirmDisabled={cancelReason.trim().length < 3} onCancel={() => { setCancelOpen(false); setCancelReason(''); }} onConfirm={() => void cancelOrder()}><label className="mt-4 block text-sm font-medium">Reason<Textarea className="mt-1" value={cancelReason} onChange={event => setCancelReason(event.target.value)} minLength={3} maxLength={2000} required /></label></ConfirmationDialog>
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

