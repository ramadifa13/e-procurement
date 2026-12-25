const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

async function token(role) {
  const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(`${role} sign-in failed: ${response.status}`);
  return data.access_token;
}
async function api(accessToken, path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}

const [officer, vendor] = await Promise.all([token('PROCUREMENT_OFFICER'), token('VENDOR')]);
const rfqs = await api(vendor, '/records/rfqs?pageSize=100');
const target = rfqs.items.find(item => ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(item.status));
if (!target) throw new Error('No visible RFQ found; run smoke:workflow first');
const body = `TEST clarification ${crypto.randomUUID().slice(0, 8)}`;
const posted = await api(vendor, `/workflow/rfqs/${target.id}/messages`, 'POST', { body, kind: 'CLARIFICATION' });
const vendorMessages = await api(vendor, `/workflow/rfqs/${target.id}/messages`);
if (!vendorMessages.some(item => item.id === posted.id && item.body === body)) throw new Error('Vendor cannot read its own sourcing message');
const officerMessages = await api(officer, `/workflow/rfqs/${target.id}/messages`);
if (!officerMessages.some(item => item.id === posted.id && item.vendorId)) throw new Error('Sourcing officer cannot read vendor message');
console.log(`Sourcing message visibility verified for ${target.number}: vendor and officer can access the correct thread.`);
