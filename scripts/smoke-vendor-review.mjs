import { createRequire } from 'node:module';

const requireFromApi = createRequire(new URL('../apps/api/package.json', import.meta.url));
const requireFromDatabase = createRequire(new URL('../packages/database/package.json', import.meta.url));
const { createClient } = requireFromApi('@supabase/supabase-js');
const { PDFDocument } = requireFromApi('pdf-lib');
const { PrismaClient } = requireFromDatabase('@prisma/client');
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
const storage = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
async function uploadDocument(label, expiresAt) {
  const meta = { vendorId: vendor.id, name: `TEST-legal-${label}-${run}.pdf`, mimeType: 'application/pdf', size: file.length, purpose: 'LEGAL', expiresAt };
  const intent = await api('/documents/upload-intent', 'POST', meta, 201);
  const upload = await storage.storage.from(intent.bucket).uploadToSignedUrl(intent.path, intent.token, new Blob([file], { type: 'application/pdf' }), { contentType: 'application/pdf' });
  if (upload.error) throw upload.error;
  await api('/documents/complete', 'POST', { ...meta, path: intent.path }, 201);
}

await uploadDocument('expired', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
await api(`/operations/vendors/${vendor.id}`, 'PATCH', { categoryIds: [category.id], status: 'APPROVED', reviewNote: 'Expired document must be rejected' }, 400);
await uploadDocument('current', new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString());

const approved = await api(`/operations/vendors/${vendor.id}`, 'PATCH', { categoryIds: [category.id], status: 'APPROVED', reviewNote: 'Test legal document checked' });
if (approved.status !== 'APPROVED' || approved.categories.length !== 1) throw new Error('Vendor approval or category assignment failed');
const detail = await api(`/operations/vendors/${vendor.id}`);
if (detail.id !== vendor.id || detail.categories.length !== 1 || !detail.eligible) throw new Error('Vendor detail or eligibility is incomplete');

const databaseUrl = new URL(process.env.DATABASE_URL ?? '');
databaseUrl.searchParams.set('connection_limit', '1');
const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } } });
try {
  await prisma.document.updateMany({ where: { vendorId: vendor.id, purpose: 'LEGAL' }, data: { expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
} finally { await prisma.$disconnect(); }

const expiredDetail = await api(`/operations/vendors/${vendor.id}`);
if (expiredDetail.eligible) throw new Error('Vendor remained eligible after all legal documents expired');
const requisitions = await api('/records/requisitions?pageSize=100');
const requisition = requisitions.items.find(item => item.status === 'APPROVED' && item.categoryId === category.id);
if (!requisition) throw new Error('No approved test requisition in vendor category; run smoke:workflow first');
await api('/records/rfqs', 'POST', {
  title: `TEST RFQ Expired Vendor ${run}`, parentId: requisition.id,
  dueAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(), data: { mode: 'RESTRICTED' }, vendorIds: [vendor.id],
}, 400);

const blacklisted = await api(`/operations/vendors/${vendor.id}`, 'PATCH', { blacklisted: true, reviewNote: 'Automated blacklist test' });
if (!blacklisted.blacklisted) throw new Error('Vendor blacklist failed');
await api(`/operations/vendors/${vendor.id}`, 'PATCH', { status: 'APPROVED' }, 400);
console.log(`Verified vendor review: missing/expired document rejected, expiry blocks invitations, blacklist enforced (${vendor.name}).`);
