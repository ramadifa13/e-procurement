const base = process.env.SMOKE_API_URL ?? 'http://localhost:3001/api';
const supabaseUrl = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!supabaseUrl || !anonKey || !password) throw new Error('Set Supabase URL, anon key, and seed test password');

const email = `eproc-test-requester@${domain}`;
const signIn = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
  method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password }),
});
const session = await signIn.json();
if (!signIn.ok || !session.access_token) throw new Error(`Requester sign-in failed: ${signIn.status}`);
const headers = { Authorization: `Bearer ${session.access_token}` };

async function api(path) {
  const response = await fetch(`${base}${path}`, { headers });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`GET ${path}: ${response.status} ${JSON.stringify(body)}`);
  return body;
}

const me = await api('/operations/me');
const plans = await api('/records/planning?pageSize=100');
const plan = plans.items.find(item => item.ownerId !== me.id && item.divisionId === me.divisionId);
if (!plan) throw new Error('No plan owned by another user in the requester division');
await api(`/documents/record/${plan.id}`);
console.log(`Requester can read documents for a plan in their division: ${plan.number}`);
