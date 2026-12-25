const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: `eproc-test-vendor@${domain}`, password }),
});
const session = await response.json();
if (!response.ok || !session.access_token) throw new Error(`Vendor sign-in failed: ${response.status}`);
const headers = { Authorization: `Bearer ${session.access_token}` };
async function get(path) {
  const result = await fetch(`${base}${path}`, { headers });
  if (!result.ok) throw new Error(`GET ${path}: ${result.status}`);
  return result.json();
}

const rfqs = await get('/records/rfqs?pageSize=100');
let target;
for (const rfq of rfqs.items) {
  if (!['PUBLISHED', 'OPEN'].includes(rfq.status) || !rfq.dueAt || new Date(rfq.dueAt) <= new Date()) continue;
  const bids = await get(`/workflow/rfqs/${rfq.id}/bids`);
  if (bids.length) { target = rfq; break; }
}
if (!target) throw new Error('No open RFQ with an existing vendor bid; run smoke:workflow first');
const duplicate = await fetch(`${base}/workflow/rfqs/${target.id}/bids`, {
  method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ amount: 47000 }),
});
if (duplicate.status !== 409) throw new Error(`Duplicate bid expected 409, got ${duplicate.status}: ${(await duplicate.text()).slice(0, 300)}`);
console.log(`Duplicate bid rejected with 409 for ${target.number}.`);
