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

const signIn = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: `eproc-test-procurement-officer@${domain}`, password }),
});
const session = await signIn.json();
if (!signIn.ok || !session.access_token) throw new Error(`Officer sign-in failed: ${signIn.status}`);
const headers = { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' };

async function api(path, method = 'GET', body, expectedStatus = 200) {
  const response = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => null);
  if (response.status !== expectedStatus) throw new Error(`${method} ${path}: expected ${expectedStatus}, got ${response.status} ${JSON.stringify(data)}`);
  return data;
}

const categories = await api('/operations/categories');
const category = categories.find(item => item.name === 'Test IT Equipment');
if (!category) throw new Error('Seed category is missing');

const run = crypto.randomUUID().slice(0, 8);
const vendor = await api('/operations/vendors', 'POST', {
  name: `TEST Vendor Review ${run}`, email: `eproc-test-review-${run}@${domain}`,
}, 201);
await api(`/operations/vendors/${vendor.id}`, 'PATCH', { status: 'APPROVED', reviewNote: 'Checking category validation' }, 400);
await api(`/operations/vendors/${vendor.id}`, 'PATCH', { categoryIds: [category.id], status: 'APPROVED', reviewNote: 'Checking document validation' }, 400);

const pdf = await PDFDocument.create();
const page = pdf.addPage([400, 240]);
page.drawText('TEST DOCUMENT - NOT A LEGAL CERTIFICATE', { x: 36, y: 180, size: 12 });
const file = await pdf.save();
const meta = {
  vendorId: vendor.id, name: `TEST-legal-${run}.pdf`, mimeType: 'application/pdf', size: file.length, purpose: 'LEGAL',
  expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
};
const intent = await api('/documents/upload-intent', 'POST', meta, 201);
const storage = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
const upload = await storage.storage.from(intent.bucket).uploadToSignedUrl(intent.path, intent.token, new Blob([file], { type: 'application/pdf' }), { contentType: 'application/pdf' });
if (upload.error) throw upload.error;
await api('/documents/complete', 'POST', { ...meta, path: intent.path }, 201);

const approved = await api(`/operations/vendors/${vendor.id}`, 'PATCH', { categoryIds: [category.id], status: 'APPROVED', reviewNote: 'Test legal document checked' });
if (approved.status !== 'APPROVED' || approved.categories.length !== 1) throw new Error('Vendor approval or category assignment failed');
const detail = await api(`/operations/vendors/${vendor.id}`);
if (detail.id !== vendor.id || detail.categories.length !== 1) throw new Error('Vendor detail is incomplete');
const blacklisted = await api(`/operations/vendors/${vendor.id}`, 'PATCH', { blacklisted: true, reviewNote: 'Automated blacklist test' });
if (!blacklisted.blacklisted) throw new Error('Vendor blacklist failed');
await api(`/operations/vendors/${vendor.id}`, 'PATCH', { status: 'APPROVED' }, 400);
console.log(`Verified vendor review: missing category/document rejected, current document approved, blacklist enforced (${vendor.name}).`);
