# E-Procurement

This repository is an **incomplete implementation** of the requirements in `E-ProcurementRevisi.docx`. See [requirements checklist](docs/requirements.md) for the full scope and current status. It must not be used for real procurement until the remaining workflows, access checks, tests, and deployment verification are complete.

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

The connected test project has been seeded with emails in the form `eproc-test-<role>@example.test`, using lowercase role names with hyphens. For example: `eproc-test-super-admin@example.test`, `eproc-test-procurement-officer@example.test`, and `eproc-test-vendor@example.test`. The shared test password is the one supplied for this workspace. Set `SEED_TEST_PASSWORD` in your shell and run `pnpm --filter @eproc/database verify:seed` to check all 11 sign-ins and the private bucket. With the API running, `pnpm smoke:workflow` exercises plan, requisition, RFQ, tender, approval, publication, registration, and bidding against the connected database. It creates clearly labeled `TEST` records.

Database and private Storage recovery steps are documented in [docs/backup-restore.md](docs/backup-restore.md). Rehearse restore only on an isolated project.

## Deployment direction

For the single Vercel project, set Root Directory to `apps/web` and Framework Preset to Next.js. Its build script compiles the Prisma and Nest packages before Next.js. The catch-all `/api/*` route runs Nest in the same deployment and domain. Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, and `CRON_SECRET` in Vercel for every environment you deploy. Apply migrations before routing traffic. `GET /api/health` verifies the deployed API and database connection. `NEXT_PUBLIC_API_URL` is no longer used by the frontend. To deliver notification emails, also set `RESEND_API_KEY` and a verified sender in `EMAIL_FROM`. The daily Vercel cron processes pending email notifications in batches; failed deliveries remain pending for retry and never block in-app notifications.

**Database URL on Vercel:** Supabase's direct `db.<project-ref>.supabase.co:5432` connection normally requires IPv6 and is unreachable from Vercel. For the serverless API, open Supabase **Connect → Transaction pooler** and copy that project's exact connection string (port `6543`, user `postgres.<project-ref>`). Replace its password placeholder with the database password and set it as Vercel's `DATABASE_URL`. Append `pgbouncer=true&connection_limit=1` as URL query parameters so Prisma works with the transaction pooler and each function uses one client connection. Keep `DIRECT_URL` as the direct database connection for migrations, which should be run from an IPv6-capable environment. Pooler hostnames include a cluster index that cannot safely be inferred from the project region; use the dashboard's exact value. Redeploy after changing environment variables. The session pooler on port `5432` may exhaust its session pool under concurrent Vercel requests.

The connected Supabase test project has the initial migration, a private `procurement-documents` bucket, and 11 test role accounts. The Vercel deployment returned HTTP 200 from `/api/health`. Against that deployment, `pnpm smoke:workflow` passed planning through vendor bidding, and `pnpm smoke:fulfillment` passed evaluation through a paid invoice with receipt and documents. Set `SMOKE_API_URL=https://e-procurement-dun.vercel.app/api` and `SEED_TEST_PASSWORD` in your shell to rerun these checks. They create `TEST` records.

`pnpm smoke:roles` signs in as all 11 seeded roles and checks `/operations/me`, reported capabilities, and 110 module read and 110 module write guards against the deployed API. It checks anonymous access to `/operations/me` returns 401. The write checks use a nonexistent record ID and cannot modify data. Set `SMOKE_PERMISSION_MODE=read` or `write` to run just one half. These smoke checks do not establish complete workflow write behavior, UI, or Playwright coverage; see the requirements checklist.

`pnpm smoke:planning-docs` checks that a Requester can read documents for another user's procurement plan in the same division. The check passed against the Vercel deployment after commit `556e0ff`.

`pnpm smoke:vendor-review` creates a labeled TEST vendor, verifies that approval requires a category and a current legal, tax or license document, uploads a TEST PDF through signed Supabase Storage, and checks approval and blacklisting. The test leaves the TEST vendor blacklisted. Procurement officers can review vendor documents and categories at `/vendors/[id]`; vendor profile uploads can include document type and expiry date.

`pnpm smoke:vendor-expiry` requires `SEED_TEST_DATA=YES` and temporarily expires only the seed vendor's `seed-test/` documents. It verifies RFQ bidding and tender registration return 403, then restores the original expiry dates in `finally`. The seeded vendor has a TEST legal PDF in the private bucket, and `verify:seed` checks its database row and Storage object. Invitation creation also rejects vendors whose documents have expired.

`pnpm smoke:sourcing-messages` posts a labeled clarification on a live TEST RFQ as the seeded vendor and verifies that the vendor and Procurement Officer can read the correct thread. Vendor messages are scoped to that vendor plus public messages; sourcing staff can read the full event thread.

`pnpm smoke:tender-minutes` posts and reads a labeled `MINUTES` record on a published TEST tender as Procurement Officer. Tender Committee, Procurement Officer and Super Administrator can create these minutes; eligible vendors can read published minutes.

`pnpm test:e2e` runs Playwright sign-in and dashboard checks for all 11 seeded roles on desktop and mobile, plus vendor review and vendor profile checks on both viewports. Set `PLAYWRIGHT_BASE_URL` to the Vercel URL and `SEED_TEST_PASSWORD` in your shell. After switching Vercel `DATABASE_URL` to the transaction pooler, all 22 login checks and the vendor review/profile checks passed against the deployed app. This suite does not yet cover every module workflow or responsive detail.
