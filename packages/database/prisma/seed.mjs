import { PrismaClient, Role } from '@prisma/client';
import { createRequire } from 'node:module';

const requireFromApi = createRequire(new URL('../../../apps/api/package.json', import.meta.url));
const { createClient } = requireFromApi('@supabase/supabase-js');
const { PDFDocument } = requireFromApi('pdf-lib');

if (process.env.SEED_TEST_DATA !== 'YES' || process.env.NODE_ENV === 'production') {
  throw new Error('Test seed requires SEED_TEST_DATA=YES and a nonproduction environment');
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!url || !key || !password || password.length < 8) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and SEED_TEST_PASSWORD (8+ characters)');
}
if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) throw new Error('Invalid SEED_TEST_EMAIL_DOMAIN');

const seedDatabaseUrl = new URL(process.env.DATABASE_URL ?? '');
seedDatabaseUrl.searchParams.set('connection_limit', '1');
seedDatabaseUrl.searchParams.set('connect_timeout', '60');
seedDatabaseUrl.searchParams.set('pool_timeout', '120');
const prisma = new PrismaClient({ datasources: { db: { url: seedDatabaseUrl.toString() } } });
const authBase = `${url.replace(/\/$/, '')}/auth/v1/admin/users`;
const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };

async function authRequest(path, init = {}) {
  const response = await fetch(`${authBase}${path}`, { ...init, headers });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Supabase Auth ${response.status}: ${body.msg ?? body.message ?? body.error ?? 'request failed'}`);
  return body;
}

async function authUser(email, name) {
  let page = 1;
  for (;;) {
    const result = await authRequest(`?page=${page}&per_page=100`);
    const users = result.users ?? [];
    const existing = users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (existing) return existing.id;
    if (users.length < 100) break;
    page += 1;
  }
  const user = await authRequest('', {
    method: 'POST',
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { display_name: name } }),
  });
  if (!user.id) throw new Error(`Supabase did not return a user ID for ${email}`);
  return user.id;
}

async function main() {
  const division = await prisma.division.upsert({
    where: { code: 'TEST-PROC' },
    update: { name: 'Test Procurement Division' },
    create: { code: 'TEST-PROC', name: 'Test Procurement Division' },
  });
  const categories = [];
  for (const item of [{ name: 'Test IT Equipment', kind: 'GOODS' }, { name: 'Test Professional Services', kind: 'SERVICE' }]) {
    categories.push(await prisma.category.upsert({ where: { name: item.name }, update: item, create: item }));
  }
  await prisma.budget.upsert({
    where: { divisionId_year_source: { divisionId: division.id, year: new Date().getFullYear(), source: 'TEST FUND' } },
    update: {},
    create: { divisionId: division.id, year: new Date().getFullYear(), source: 'TEST FUND', allocation: 1000000000 },
  });

  const profiles = {};
  for (const role of Object.values(Role)) {
    const name = `Test ${role.replaceAll('_', ' ')}`;
    const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
    const id = await authUser(email, name);
    profiles[role] = await prisma.userProfile.upsert({
      where: { id },
      update: { email, name, role, divisionId: role === Role.VENDOR ? null : division.id, active: true },
      create: { id, email, name, role, divisionId: role === Role.VENDOR ? null : division.id },
    });
  }

  const vendorEmail = profiles.VENDOR.email;
  const vendor = await prisma.vendor.upsert({
    where: { email: vendorEmail },
    update: { name: 'Test Qualified Vendor', status: 'APPROVED', blacklisted: false },
    create: { email: vendorEmail, name: 'Test Qualified Vendor', status: 'APPROVED', blacklisted: false },
  });
  await prisma.userProfile.update({ where: { id: profiles.VENDOR.id }, data: { vendorId: vendor.id } });
  for (const category of categories) {
    await prisma.vendorCategory.upsert({
      where: { vendorId_categoryId: { vendorId: vendor.id, categoryId: category.id } },
      update: {},
      create: { vendorId: vendor.id, categoryId: category.id },
    });
  }

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([400, 240]);
  page.drawText('TEST DOCUMENT - NOT A LEGAL CERTIFICATE', { x: 36, y: 180, size: 12 });
  const bytes = await pdf.save();
  const path = `seed-test/${vendor.id}/legal.pdf`;
  const storage = createClient(url, key, { auth: { persistSession: false } });
  const uploaded = await storage.storage.from('procurement-documents').upload(path, new Blob([bytes], { type: 'application/pdf' }), { upsert: true, contentType: 'application/pdf' });
  if (uploaded.error) throw uploaded.error;
  await prisma.document.upsert({
    where: { storagePath: path },
    update: { vendorId: vendor.id, name: 'TEST legal document.pdf', mimeType: 'application/pdf', size: bytes.length, purpose: 'LEGAL', expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), verifiedAt: new Date(), rejectedAt: null, verifiedById: profiles.PROCUREMENT_OFFICER.id, verificationNote: 'Isolated test fixture' },
    create: { vendorId: vendor.id, name: 'TEST legal document.pdf', mimeType: 'application/pdf', size: bytes.length, purpose: 'LEGAL', storagePath: path, expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), verifiedAt: new Date(), verifiedById: profiles.PROCUREMENT_OFFICER.id, verificationNote: 'Isolated test fixture' },
  });

  const rules = [
    ['planning', Role.PROCUREMENT_MANAGER],
    ['requisitions', Role.PROCUREMENT_MANAGER],
    ['rfqs', Role.PROCUREMENT_MANAGER],
    ['tenders', Role.PROCUREMENT_MANAGER],
    ['evaluations', Role.PROCUREMENT_MANAGER],
    ['orders', Role.PROCUREMENT_MANAGER],
    ['contracts', Role.LEGAL],
    ['invoices', Role.FINANCE],
  ];
  for (const [recordType, role] of rules) {
    const existing = await prisma.approvalRule.findFirst({ where: { recordType, divisionId: division.id, step: 1, role, minAmount: 0, maxAmount: null } });
    if (!existing) await prisma.approvalRule.create({ data: { recordType, divisionId: division.id, step: 1, role } });
  }
  console.log(`Seeded ${Object.values(Role).length} test roles, ${categories.length} categories, one vendor, budget, and approval rules for ${new Date().getFullYear()}.`);
}

try {
  await main();
} finally {
  await prisma.$disconnect();
}
