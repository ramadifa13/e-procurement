import { PrismaClient, Role } from '@prisma/client';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.SEED_TEST_PASSWORD;
const domain = process.env.SEED_TEST_EMAIL_DOMAIN ?? 'example.test';
if (!url || !anonKey || !password) throw new Error('Supabase URL, anon key, and test password are required');

const databaseUrl = new URL(process.env.DATABASE_URL ?? '');
databaseUrl.searchParams.set('connection_limit', '1');
databaseUrl.searchParams.set('connect_timeout', '60');
databaseUrl.searchParams.set('pool_timeout', '120');
const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl.toString() } } });

try {
  for (const role of Object.values(Role)) {
    const email = `eproc-test-${role.toLowerCase().replaceAll('_', '-')}@${domain}`;
    const response = await fetch(`${url.replace(/\/$/, '')}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const session = await response.json();
    if (!response.ok || !session.user?.id || !session.access_token) throw new Error(`${role}: password sign-in failed (${response.status})`);
    const profile = await prisma.userProfile.findUnique({ where: { id: session.user.id } });
    if (!profile || profile.role !== role || !profile.active || (role === Role.VENDOR && !profile.vendorId)) throw new Error(`${role}: database profile mismatch`);
    console.log(`${role}: authenticated and profile matched`);
  }
  const bucketResponse = await fetch(`${url.replace(/\/$/, '')}/storage/v1/bucket/procurement-documents`, {
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}` },
  });
  const bucket = await bucketResponse.json();
  if (!bucketResponse.ok || bucket.public !== false) throw new Error('Private procurement-documents bucket is missing');
  console.log('Private document bucket verified');
} finally {
  await prisma.$disconnect();
}
