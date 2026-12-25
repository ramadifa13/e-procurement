const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

// Keep this expected access matrix independent of the API implementation.
const access = {
  SUPER_ADMIN: 'planning requisitions rfqs tenders evaluations orders contracts receipts invoices performance',
  REQUESTER: 'planning requisitions',
  PROCUREMENT_OFFICER: 'planning requisitions rfqs tenders evaluations orders contracts receipts invoices performance',
  PROCUREMENT_MANAGER: 'planning requisitions rfqs tenders evaluations orders contracts performance',
  TENDER_COMMITTEE: 'requisitions tenders evaluations',
  FINANCE: 'planning requisitions orders receipts invoices',
  WAREHOUSE: 'orders receipts',
  LEGAL: 'orders contracts',
  MANAGEMENT: 'planning requisitions tenders evaluations orders contracts invoices performance',
  AUDITOR: 'planning requisitions rfqs tenders evaluations orders contracts receipts invoices performance',
  VENDOR: 'rfqs tenders orders contracts invoices',
};
const modules = access.SUPER_ADMIN.split(' ');

async function signIn(role) {
  const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
  const response = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error(`${role}: sign-in failed (${response.status})`);
  return data.access_token;
}

async function get(path, token) {
  return fetch(`${base}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
}

const anonymous = await get('/operations/me');
if (anonymous.status !== 401) throw new Error(`Anonymous /operations/me: expected 401, got ${anonymous.status}`);

for (const [role, allowedList] of Object.entries(access)) {
  const token = await signIn(role);
  const meResponse = await get('/operations/me', token);
  if (meResponse.status !== 200) throw new Error(`${role}: /operations/me returned ${meResponse.status}`);
  const me = await meResponse.json();
  if (me.role !== role) throw new Error(`${role}: profile role is ${me.role}`);

  const capabilitiesResponse = await get('/operations/capabilities', token);
  if (capabilitiesResponse.status !== 200) throw new Error(`${role}: capabilities returned ${capabilitiesResponse.status}`);
  const capabilities = await capabilitiesResponse.json();
  const allowed = new Set(allowedList.split(' '));
  for (const module of modules) {
    const expected = allowed.has(module);
    if (capabilities[module]?.read !== expected) throw new Error(`${role}: ${module} capability mismatch`);
    const response = await get(`/records/${module}?pageSize=1`, token);
    const expectedStatus = expected ? 200 : 403;
    if (response.status !== expectedStatus) {
      const body = await response.text();
      throw new Error(`${role}: GET ${module} expected ${expectedStatus}, got ${response.status}: ${body.slice(0, 300)}`);
    }
  }
  console.log(`${role}: profile, capabilities, and ${modules.length} module permissions verified`);
}
console.log(`Verified ${Object.keys(access).length} roles and ${Object.keys(access).length * modules.length} module read permissions.`);
