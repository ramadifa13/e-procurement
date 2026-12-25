const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

async function token(role) {
  const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) throw new Error(`${role} sign-in failed: ${response.status}`);
  return body.access_token;
}

async function api(accessToken, path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

const [officer, manager, requester, vendor] = await Promise.all([
  token('PROCUREMENT_OFFICER'), token('PROCUREMENT_MANAGER'), token('REQUESTER'), token('VENDOR'),
]);
const [budgets, categories, vendors] = await Promise.all([
  api(officer, '/admin/budgets'), api(officer, '/operations/categories'), api(officer, '/operations/vendors'),
]);
const budget = budgets.find((item) => item.source === 'TEST FUND' && item.year === new Date().getFullYear());
const category = categories.find((item) => item.name === 'Test IT Equipment');
const qualifiedVendor = vendors.find((item) => item.name === 'Test Qualified Vendor');
if (!budget || !category || !qualifiedVendor) throw new Error('Test seed master data is missing');

const run = crypto.randomUUID().slice(0, 8);
const endOfYear = new Date(Date.UTC(new Date().getUTCFullYear(), 11, 31, 12));
if (endOfYear <= new Date()) throw new Error('Run the test before the end of the seeded budget year');
const bidDeadline = new Date(Math.min(Date.now() + 60 * 60 * 1000, endOfYear.getTime()));

const plan = await api(officer, '/records/planning', 'POST', {
  title: `TEST Plan ${run}`, description: 'Automated workflow smoke test', budgetId: budget.id,
  divisionId: budget.divisionId, categoryId: category.id, amount: 100000,
  startsAt: new Date().toISOString(), dueAt: endOfYear.toISOString(),
});
await api(officer, `/workflow/planning/${plan.id}/submit`, 'POST');
await api(manager, `/workflow/planning/${plan.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test approval' });

const requisition = await api(requester, '/records/requisitions', 'POST', {
  title: `TEST Requisition ${run}`, parentId: plan.id, priority: 'NORMAL',
  lines: [{ description: 'Test equipment', unit: 'PCS', quantity: 2, unitPrice: 25000, taxRate: 0, discount: 0 }],
});
await api(requester, `/workflow/requisitions/${requisition.id}/submit`, 'POST');
await api(manager, `/workflow/requisitions/${requisition.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test approval' });

const rfq = await api(officer, '/records/rfqs', 'POST', {
  title: `TEST RFQ ${run}`, parentId: requisition.id, dueAt: bidDeadline.toISOString(),
  data: { mode: 'RESTRICTED' }, vendorIds: [qualifiedVendor.id],
});
await api(officer, `/workflow/rfqs/${rfq.id}/submit`, 'POST');
await api(manager, `/workflow/rfqs/${rfq.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test approval' });
await api(officer, `/workflow/rfqs/${rfq.id}/publish`, 'POST');
const vendorView = await api(vendor, `/records/rfqs/${rfq.id}`);
if (vendorView.id !== rfq.id) throw new Error('Invited vendor cannot view published RFQ');
await api(vendor, `/workflow/rfqs/${rfq.id}/bids`, 'POST', { amount: 47000, data: { note: 'Smoke test bid' } });
const vendorBids = await api(vendor, `/workflow/rfqs/${rfq.id}/bids`);
if (vendorBids.length !== 1) throw new Error('Vendor bid was not recorded');

const tender = await api(officer, '/records/tenders', 'POST', {
  title: `TEST Tender ${run}`, parentId: requisition.id, dueAt: bidDeadline.toISOString(),
  data: { mode: 'OPEN' }, vendorIds: [],
});
await api(officer, `/workflow/tenders/${tender.id}/submit`, 'POST');
await api(manager, `/workflow/tenders/${tender.id}/approval`, 'POST', { decision: 'APPROVED', note: 'Smoke test approval' });
await api(officer, `/workflow/tenders/${tender.id}/publish`, 'POST');
await api(vendor, `/records/tenders/${tender.id}`);
await api(vendor, `/workflow/tenders/${tender.id}/register`, 'POST');
await api(vendor, `/workflow/tenders/${tender.id}/bids`, 'POST', { amount: 48000, data: { note: 'Smoke test tender bid' } });
const tenderBids = await api(vendor, `/workflow/tenders/${tender.id}/bids`);
if (tenderBids.length !== 1) throw new Error('Registered tender bid was not recorded');
console.log(`Live workflow verified: ${plan.number} → ${requisition.number} → ${rfq.number} and ${tender.number}; vendor bids accepted.`);
