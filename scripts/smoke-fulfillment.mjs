import { createRequire } from 'node:module';

const requireFromApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const { createClient } = requireFromApi('@supabase/supabase-js');
const { PDFDocument } = requireFromApi('pdf-lib');
const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

async function token(role) {
  const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) throw new Error(`${role} sign-in failed: ${response.status}`);
  return body.access_token;
}

async function api(accessToken, path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, {
    method, headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

async function uploadPdf(accessToken, invoiceId, purpose, text) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 240]);
  page.drawText(text, { x: 36, y: 180, size: 16 });
  const bytes = await pdf.save();
  const meta = { name: `${purpose.toLowerCase()}-test.pdf`, mimeType: 'application/pdf', size: bytes.length, invoiceId, purpose };
  const intent = await api(accessToken, '/documents/upload-intent', 'POST', meta);
  const client = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const file = new Blob([bytes], { type: 'application/pdf' });
  const uploaded = await client.storage.from(intent.bucket).uploadToSignedUrl(intent.path, intent.token, file, { contentType: 'application/pdf' });
  if (uploaded.error) throw uploaded.error;
  return api(accessToken, '/documents/complete', 'POST', { ...meta, path: intent.path });
}

const [officer, manager, warehouse, vendor, finance] = await Promise.all([
  token('PROCUREMENT_OFFICER'), token('PROCUREMENT_MANAGER'), token('WAREHOUSE'), token('VENDOR'), token('FINANCE'),
]);
const rfqs = await api(officer, '/records/rfqs?status=PUBLISHED&pageSize=100');
let source;
for (const item of rfqs.items) {
  if (!item.title.startsWith('TEST RFQ ') || !item.dueAt || new Date(item.dueAt) > new Date()) continue;
  if (!(await api(officer, `/workflow/rfqs/${item.id}/evaluation`))) { source = item; break; }
}
if (!source) throw new Error('No expired, unevaluated TEST RFQ is available. Run smoke:workflow and retry after its deadline.');
const bids = await api(officer, `/workflow/rfqs/${source.id}/bids`);
if (!bids.length) throw new Error('Selected RFQ has no bids');
const evaluation = await api(officer, `/workflow/rfqs/${source.id}/evaluate`, 'POST', {
  weights: { administrative: 20, technical: 30, price: 50 },
  scores: bids.map((bid) => ({ bidId: bid.id, administrative: 100, technical: 100 })),
});
await api(manager, `/workflow/evaluations/${evaluation.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test evaluation approval' });
await api(officer, `/workflow/rfqs/${source.id}/award`, 'POST');
const order = await api(officer, `/workflow/rfqs/${source.id}/convert-to-order`, 'POST');
await api(officer, `/records/orders/${order.id}`, 'PATCH', {
  dueAt: new Date(Date.now() + 7 * 86400000).toISOString(), data: { paymentTerms: 'Net 30 days' },
});
await api(officer, `/workflow/orders/${order.id}/submit`, 'POST');
await api(manager, `/workflow/orders/${order.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test PO approval' });
const approvedOrder = await api(officer, `/records/orders/${order.id}`);
if (approvedOrder.status !== 'APPROVED' || approvedOrder.lines.length !== 1) throw new Error('Approved PO is incomplete');
await api(warehouse, `/fulfillment/orders/${order.id}/receipts`, 'POST', {
  lineId: approvedOrder.lines[0].id, quantity: 1, accepted: true,
});
const invoice = await api(vendor, '/fulfillment/invoices', 'POST', {
  orderId: order.id, number: `TEST-INV-${crypto.randomUUID().slice(0, 8)}`,
  amount: Number(order.amount), dueAt: new Date(Date.now() + 30 * 86400000).toISOString(),
});
await uploadPdf(vendor, invoice.id, 'INVOICE', 'Automated test invoice');
await api(finance, `/fulfillment/invoices/${invoice.id}/verify`, 'POST');
await api(finance, `/fulfillment/invoices/${invoice.id}/approve`, 'POST');
await uploadPdf(finance, invoice.id, 'PAYMENT_PROOF', 'Automated test payment proof');
const paid = await api(finance, `/fulfillment/invoices/${invoice.id}/paid`, 'POST', { paymentReference: `TEST-PAY-${crypto.randomUUID().slice(0, 8)}` });
if (paid.status !== 'PAID') throw new Error('Invoice did not reach PAID status');
console.log(`Fulfillment verified: ${source.number} → ${order.number} → ${invoice.number} PAID, with receipt and documents.`);
