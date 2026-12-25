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
  if (!response.ok) throw new Error(`${role} sign-in failed: ${response.status}`);
  return data.access_token;
}
async function api(accessToken, path, method = 'GET', body) {
  const response = await fetch(`${base}${path}`, { method, headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(data)}`);
  return data;
}
const officer = await token('PROCUREMENT_OFFICER');
const tenders = await api(officer, '/records/tenders?pageSize=100');
const tender = tenders.items.find(item => ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(item.status));
if (!tender) throw new Error('No published TEST tender found; run smoke:workflow first');
const body = `TEST aanwijzing minutes ${crypto.randomUUID().slice(0, 8)}`;
const meetingAt = new Date(Date.now() - 60 * 60 * 1000).toISOString();
await api(officer, `/workflow/tenders/${tender.id}/minutes`, 'POST', { body, meetingAt, location: 'TEST Meeting Room', attendees: ['Test Procurement Officer', 'Test Tender Committee'] });
const minutes = await api(officer, `/workflow/tenders/${tender.id}/minutes`);
if (!minutes.some(item => item.body === body && item.kind === 'MINUTES' && item.location === 'TEST Meeting Room' && item.attendees?.length === 2)) throw new Error('Tender minutes metadata was not persisted');
console.log(`Tender minutes and meeting metadata verified for ${tender.number}.`);
