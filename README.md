# E-Procurement

**Status: deployed to production.** The application is running on Vercel. Build, API health, access controls for 11 roles across 10 modules, and isolated purchase order through payment checks have passed. Real-user end-to-end acceptance and production backup recovery have not yet been verified, so operational sign-off remains with the deployment owner.

## Product package and documentation

- Installation and deployment steps: [`docs/INSTALASI.md`](docs/INSTALASI.md)
- Manual Book/User Guide: [`docs/PANDUAN_PENGGUNA.md`](docs/PANDUAN_PENGGUNA.md)
- One-month bug warranty: [`docs/GARANSI_1_BULAN.md`](docs/GARANSI_1_BULAN.md)
- Product logo: `apps/web/public/e-procurement-logo.webp`

Demo URL: <https://e-procurement-dun.vercel.app/login>. Demo accounts are shared and use synthetic data only. Never connect them to a production database or enter personal/customer data in the demo.

## Stack

- `apps/web`: Next.js, TypeScript, Tailwind CSS, Supabase Auth client.
- `apps/api`: NestJS REST API, Swagger at `/api/docs`, Supabase JWT verification, Vercel serverless handler.
- `packages/database`: Prisma schema and PostgreSQL migration.

## Local setup

1. Install Node.js 22 or newer and pnpm 10.
2. Copy `.env.example` to `.env` and enter a Supabase project URL, anon key, service role key, and PostgreSQL connection strings. Set `WEB_ORIGIN=http://localhost:3000` for the API.
3. Run `pnpm install` and `pnpm --filter @eproc/database generate`.
4. Run `pnpm --filter @eproc/database migrate:deploy` to apply the initial schema.
5. Create a **private** Supabase Storage bucket named `procurement-documents`. The API issues signed upload and download URLs after checking record or vendor access; uploads are limited to PDF, JPG, PNG, DOCX and XLSX files up to 20 MB.
6. Bootstrap one Super Administrator by creating a Supabase Auth user and a matching `UserProfile` row (same UUID, role `SUPER_ADMIN`). Staff can then be invited from Administration; vendors can register through `/register` and complete `/vendor/onboard` after email confirmation.
7. Run `pnpm dev`. Web is at `http://localhost:3000`, API at `http://localhost:3001/api`, Swagger at `http://localhost:3001/api/docs`.

For an isolated test Supabase project, set `SEED_TEST_DATA=YES`, `SEED_TEST_PASSWORD` (8+ characters), and `SEED_TEST_EMAIL_DOMAIN`. Run `pnpm --filter @eproc/database seed:test` after migrations. The seed creates Auth accounts and matching profiles for all 11 roles, a division, two categories, a qualified vendor, a budget, and approval rules. It refuses to run with `NODE_ENV=production`. Never enable this seed against a live procurement project.

The isolated Supabase test project has seeded accounts for all 11 roles. Keep the seed password outside the repository.

Back up PostgreSQL and the private Storage bucket together. Rehearse restoration on an isolated project before relying on backups for recovery.

## Deployment direction

For the single Vercel project, set Root Directory to `apps/web` and Framework Preset to Next.js. Its build script compiles the Prisma and Nest packages before Next.js. The catch-all `/api/*` route runs Nest in the same deployment and domain. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, and `CRON_SECRET` in Vercel for every environment you deploy. Apply migrations before routing traffic. `GET /api/health` verifies the deployed API and database connection. `NEXT_PUBLIC_API_URL` is no longer used by the frontend. To deliver notification emails, also set `RESEND_API_KEY` and a verified sender in `EMAIL_FROM`. The daily Vercel cron processes pending email notifications in batches; failed deliveries remain pending for retry and never block in-app notifications.

**Database URL on Vercel:** Supabase's direct `db.<project-ref>.supabase.co:5432` connection normally requires IPv6 and is unreachable from Vercel. For the serverless API, open Supabase **Connect → Transaction pooler** and copy that project's exact connection string (port `6543`, user `postgres.<project-ref>`). Replace its password placeholder with the database password and set it as Vercel's `DATABASE_URL`. Append `pgbouncer=true&connection_limit=1` as URL query parameters so Prisma works with the transaction pooler and each function uses one client connection. Keep `DIRECT_URL` as the direct database connection for migrations, which should be run from an IPv6-capable environment. Pooler hostnames include a cluster index that cannot safely be inferred from the project region; use the dashboard's exact value. Redeploy after changing environment variables. The session pooler on port `5432` may exhaust its session pool under concurrent Vercel requests.

The old `smoke:*` scripts are unavailable. Use the isolated API check described below for current backend coverage.

## Production release checks

- Deploy the web and Nest API on one origin. Leave WEB_ORIGIN unset for same-origin production or list exact trusted origins separated by commas for a standalone API. Swagger is available only outside production.
- Use a separate production Supabase project with no test users or seed settings. Run Prisma migrations using the table owner. The Nest backend must use the owner connection or an appropriately authorized database role. Browser clients use Auth, signed Storage URLs and the Nest API. Direct access to public tables is disabled.
- After each migration, verify that all public tables have row level security enabled and that `anon` and `authenticated` have no direct table privileges. Include RLS and revoke client grants in every new table migration. Confirm the documents bucket is private.
- On the isolated project, the API-only SQL was applied through Supabase. The Prisma migration intentionally supports reapplication. Run normal migrate:deploy to record it in Prisma before release.
- Verify the preview against isolated data. Confirm /api/health returns 200, /api/docs returns 404 and signed-out /api/records/requisitions returns 401. Check all 11 roles, vendor isolation, private files, approval, bid, order, receipt, invoice, payment, audit and email delivery before promotion. Rehearse database and Storage recovery on an isolated project. If the app fails, revert the application deployment and check backend database permissions while keeping RLS enabled.

### Isolated API release check

Use a disposable PostgreSQL instance on 127.0.0.1. Set DATABASE_URL and DIRECT_URL to that instance, apply Prisma migrations and build the database and API packages. From the repository root run `DISPOSABLE_DB=YES node apps/api/scripts/check-release.cjs`. The script leaves synthetic rows in that database. Discard the instance afterwards.

This exercises Nest HTTP routes with a loopback Auth fixture, 110 role/module read decisions, vendor separation and an approved PO through receipts, invoice matching, approval, payment and audit. Document metadata is synthetic. Real Supabase login, file transfers, upstream approvals and browser flows still require staging verification.
