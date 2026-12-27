'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { formatDate } from '@/lib/format';
import { Alert, AlertDescription } from './ui/alert';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Card, CardContent } from './ui/card';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Textarea } from './ui/textarea';
import { Checkbox } from './ui/checkbox';

type Kind = 'PO' | 'CONTRACT' | 'BAST';
type Template = { id: string; kind: Kind; name: string; content: string; active: boolean; updatedAt: string };

export function DocumentTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [kind, setKind] = useState<Kind>('PO');
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const reload = useCallback(async () => {
    setLoading(true); setLoadError('');
    try { setTemplates(await api<Template[]>('/admin/templates')); }
    catch (cause) { setLoadError(cause instanceof Error ? cause.message : 'Unable to load templates'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  const visibleTemplates = templates.filter(template => `${template.name} ${template.kind} ${template.active ? 'active' : 'inactive'}`.toLowerCase().includes(search.trim().toLowerCase()));
  function reset() { setEditing(null); setKind('PO'); setName(''); setContent(''); setActive(false); }
  function edit(template: Template) { setEditing(template.id); setKind(template.kind); setName(template.name); setContent(template.content); setActive(template.active); }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await api(editing ? `/admin/templates/${editing}` : '/admin/templates', {
        method: editing ? 'PATCH' : 'POST',
        body: JSON.stringify(editing ? { name, content, active } : { kind, name, content, active }),
      });
      toast.success(editing ? 'Template updated' : 'Template created');
      reset(); await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to save template'); }
    finally { setBusy(false); }
  }
  return <Card className="mt-6"><CardContent className="p-5 sm:p-6">
    <h2 className="text-lg font-semibold">Document templates</h2>
    <p className="mt-1 text-sm text-slate-500">Create text templates for purchase orders, contracts, and BAST. One template can be active per type. Available fields: {'{{number}}'}, {'{{title}}'}, {'{{vendor}}'}, {'{{amount}}'}, {'{{deadline}}'}, {'{{description}}'}.</p>
    <div className="mt-5 grid gap-6 lg:grid-cols-2">
      <section><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-medium">Saved templates</h3><label className="relative w-full sm:max-w-xs"><Input aria-label="Search document templates" className="h-9 bg-white" placeholder="Search name or type…" value={search} onChange={event => setSearch(event.target.value)} /></label></div>{loading ? <div className="mt-3 space-y-2" role="status" aria-label="Loading templates">{[1, 2, 3].map(item => <div key={item} className="skeleton h-14" />)}</div> : loadError ? <Alert className="mt-3" variant="destructive"><AlertDescription>{loadError}</AlertDescription><Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void reload()}>Retry</Button></Alert> : visibleTemplates.length === 0 ? <p className="mt-3 rounded-xl border border-dashed border-slate-200 px-3 py-5 text-center text-sm text-slate-500">{templates.length ? 'No templates match this search.' : 'No templates configured.'}</p> : <ul className="mt-3 divide-y divide-slate-100 text-sm">{visibleTemplates.map(template => <li key={template.id} className="flex items-center justify-between gap-3 py-3"><span className="min-w-0"><strong className="block truncate">{template.name}</strong><span className="mt-1 block text-xs text-slate-500">{template.kind} · Updated {formatDate(template.updatedAt)}</span></span><div className="flex shrink-0 items-center gap-2"><Badge variant={template.active ? 'success' : 'secondary'}>{template.active ? 'Active' : 'Inactive'}</Badge><Button type="button" variant="outline" size="sm" onClick={() => edit(template)}>Edit</Button></div></li>)}</ul>}</section>
      <form onSubmit={event => void save(event)} className="space-y-4 rounded-xl bg-slate-50/80 p-4"><h3 className="font-medium">{editing ? 'Edit template' : 'New template'}</h3><FormField id="template-kind" label="Type" required><Select value={kind} onValueChange={value => setKind(value as Kind)} disabled={Boolean(editing)}><SelectTrigger id="template-kind"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="PO">Purchase order</SelectItem><SelectItem value="CONTRACT">Contract</SelectItem><SelectItem value="BAST">BAST</SelectItem></SelectContent></Select></FormField><FormField id="template-name" label="Name" required><Input id="template-name" value={name} onChange={event => setName(event.target.value)} minLength={3} maxLength={120} required /></FormField><FormField id="template-content" label="Template text" hint="Use the supported fields listed above." required><Textarea id="template-content" className="font-mono text-xs" rows={9} value={content} onChange={event => setContent(event.target.value)} minLength={10} maxLength={20000} required /></FormField><label className="flex items-center gap-2 text-sm"><Checkbox checked={active} onCheckedChange={value => setActive(value === true)} /> Set as active template</label>{error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}<div className="flex flex-wrap gap-2"><Button disabled={busy}>{busy ? 'Saving…' : 'Save template'}</Button>{editing && <Button type="button" variant="outline" onClick={reset} disabled={busy}>Cancel edit</Button>}</div></form>
    </div>
  </CardContent></Card>;
}
