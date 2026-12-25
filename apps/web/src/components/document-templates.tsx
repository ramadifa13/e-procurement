'use client';

import { FormEvent, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api } from '@/lib/api';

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
  const reload = async () => setTemplates(await api<Template[]>('/admin/templates'));
  useEffect(() => { void reload().catch(cause => setError(cause instanceof Error ? cause.message : 'Unable to load templates')); }, []);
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
  return <section className="card mt-6 p-6">
    <h2 className="text-lg font-semibold">Document templates</h2>
    <p className="mt-1 text-sm text-slate-500">Create text templates for purchase orders, contracts, and BAST. One template can be active per type. Available fields: {'{{number}}'}, {'{{title}}'}, {'{{vendor}}'}, {'{{amount}}'}, {'{{deadline}}'}, {'{{description}}'}.</p>
    <div className="mt-5 grid gap-6 lg:grid-cols-2">
      <div><h3 className="font-medium">Saved templates</h3><ul className="mt-3 divide-y text-sm">{templates.length === 0 ? <li className="py-3 text-slate-500">No templates configured.</li> : templates.map(template => <li key={template.id} className="flex items-center justify-between gap-3 py-3"><span><strong>{template.name}</strong><span className="ml-2 text-slate-500">{template.kind} · {template.active ? 'Active' : 'Inactive'}</span></span><button type="button" className="btn-secondary text-xs" onClick={() => edit(template)}>Edit</button></li>)}</ul></div>
      <form onSubmit={event => void save(event)} className="space-y-3"><h3 className="font-medium">{editing ? 'Edit template' : 'New template'}</h3><label className="block text-sm font-medium">Type<select className="field mt-1" value={kind} onChange={event => setKind(event.target.value as Kind)} disabled={Boolean(editing)}><option value="PO">Purchase order</option><option value="CONTRACT">Contract</option><option value="BAST">BAST</option></select></label><label className="block text-sm font-medium">Name<input className="field mt-1" value={name} onChange={event => setName(event.target.value)} minLength={3} maxLength={120} required /></label><label className="block text-sm font-medium">Template text<textarea className="field mt-1 font-mono text-xs" rows={9} value={content} onChange={event => setContent(event.target.value)} minLength={10} maxLength={20000} required /></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} /> Set as active template</label>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}<div className="flex gap-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save template'}</button>{editing && <button type="button" className="btn-secondary" onClick={reset} disabled={busy}>Cancel edit</button>}</div></form>
    </div>
  </section>;
}
