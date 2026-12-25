import { createRequire } from 'node:module';

if (process.env.SEED_TEST_DATA !== 'YES') throw new Error('Set SEED_TEST_DATA=YES for this test-only database fixture');
const requireFromDatabase = createRequire(new URL('../packages/database/package.json', import.meta.url));
const { PrismaClient } = requireFromDatabase('@prisma/client');
const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password || !process.env.DATABASE_URL) throw new Error('Supabase and database test settings are required');

const signIn = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: `eproc-test-vendor@${domain}`, password }),
});
const session = await signIn.json();
if (!signIn.ok || !session.access_token) throw new Error(`Seed vendor sign-in failed: ${signIn.status}`);
const headers = { Authorization: `Bearer ${session.access_token}` };

async function request(path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, { method, headers: { ...headers, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => null);
  return { status: response.status, data };
}
async function get(path) {
  const response = await request(path);
  if (response.status !== 200) throw new Error(`GET ${path}: ${response.status}`);
  return response.data;
}

const vendor = await get('/operations/vendors/me');
if (vendor.name !== 'Test Qualified Vendor' || vendor.email !== `eproc-test-vendor@${domain}` || !vendor.eligible) throw new Error('Expected eligible seed vendor only');
const rfqs = await get('/records/rfqs?pageSize=100');
const tenders = await get('/records/tenders?pageSize=100');
const open = item => ['PUBLISHED', 'OPEN'].includes(item.status) && item.dueAt && new Date(item.dueAt) > new Date();
const rfq = rfqs.items.find(open);
const tender = tenders.items.find(open);
if (!rfq || !tender) throw new Error('Open TEST RFQ and tender required; run smoke:workflow first');

const databaseUrl = new URL(process.env.DATABASE_URL);
databaseUrl.searchParams.set('connection_limit', '1');
const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } } });
const documents = await prisma.document.findMany({ where: { vendorId: vendor.id, purpose: { in: ['LEGAL', 'TAX', 'LICENSE'] } }, select: { id: true, expiresAt: true, storagePath: true } });
if (!documents.length || documents.some(item => !item.storagePath.startsWith(`seed-test/${vendor.id}/`))) throw new Error('Only seed-test vendor documents may be changed');

try {
  await prisma.document.updateMany({ where: { id: { in: documents.map(item => item.id) } }, data: { expiresAt: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
  const expired = await get('/operations/vendors/me');
  if (expired.eligible) throw new Error('Expired vendor still reports eligible');
  const bid = await request(`/workflow/rfqs/${rfq.id}/bids`, 'POST', { amount: 47000 });
  if (bid.status !== 403) throw new Error(`Expired vendor bid expected 403, got ${bid.status}`);
  const registration = await request(`/workflow/tenders/${tender.id}/register`, 'POST');
  if (registration.status !== 403) throw new Error(`Expired vendor registration expected 403, got ${registration.status}`);
  console.log(`Expired documents blocked RFQ bid and tender registration for ${vendor.name}.`);
} finally {
  for (const document of documents) await prisma.document.update({ where: { id: document.id }, data: { expiresAt: document.expiresAt } });
  await prisma.$disconnect();
}
const restored = await get('/operations/vendors/me');
if (!restored.eligible) throw new Error('Seed vendor eligibility was not restored');
console.log('Seed vendor document expiry and eligibility restored.');
