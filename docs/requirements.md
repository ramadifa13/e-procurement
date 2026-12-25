# E-Procurement Requirements Checklist

Source of truth: E-ProcurementRevisi.docx and the active goal objective. This checklist covers both implementation phases and is updated only from verifiable repository, test, or deployment evidence.

Status legend:

- [x] Complete and verified with evidence.
- [~] Core implementation exists, but the full scope or required verification is still open.
- [ ] Not implemented or no sufficient evidence.

## Mandatory execution policy — Remote-first / Low-RAM

This policy overrides any conflicting execution or verification instruction in the goal or checklist, but does not reduce functional scope or final acceptance criteria.

- Local machine is for source editing, reading, lightweight static inspection (git diff, git status, targeted search), commit and push only. Do not start localhost, dev servers, local databases, Docker, browser automation, watchers, or background services. Do not execute local tests, smoke scripts, lint, typecheck, builds, Prisma generation/migrations/seed, or dependency installation. Edit scripts, lockfiles only through reliable tooling, and CI configuration as needed; delegate dependency resolution and execution to remote CI. Never fabricate lockfile contents.
- Use Vercel for remote builds/deployments and remote CI (e.g. GitHub Actions if the repository uses GitHub) for lint, typecheck, unit, integration, API and Playwright tests. Use deployed preview/staging URLs and an isolated Supabase test environment for mutating tests. Do not run destructive tests or seed against production. Production smoke must be non-destructive. Do not expose secrets.
- Inspect existing evidence once; group related implementation changes into coherent batches. Do not run tests, smoke, build, or trigger a dedicated verification pipeline after each file, edit, or small fix. Write/update tests alongside implementation but defer execution. Use lightweight source review before committing.
- Commit and push every completed logical batch (not every file). Use a working branch and consolidate remote verification triggers at milestones where repository permissions/configuration allow. Respect branch protection and required checks; never disable them to save resources. Existing automatic Vercel deployments or mandatory checks may run on push; reuse their results rather than triggering duplicates. Do not repeatedly poll deployment status.
- Checkpoint A: after Phase 1 implementation is complete, run one consolidated remote functional gate (lint, typecheck, unit, integration/API, relevant E2E, build and deployed workflow smoke). Phase 2 starts only after Phase 1 is verified.
- Checkpoint B: after the entire Phase 2 redesign is implemented, run one consolidated remote final gate (lint, typecheck, unit, integration/API, full Playwright E2E, production build, deployment smoke and desktop/tablet/mobile visual regression review). Reuse successful evidence for the same revision/environment. Verify production deployment after promotion with non-destructive smoke.
- If a gate fails, collect all failures, fix related causes together, and rerun only affected remote checks plus required dependent gates. Full rerun only when needed for final acceptance or mandated by CI. Security-critical, migration or deployment-risk changes may require an earlier targeted remote gate; document why. Never loop on unchanged failures or retry blindly.
- If remote CI, preview deployment, isolated test database, credentials or permissions are missing, configure what is safely possible and continue independent work. Record blockers and request only necessary access. Never fall back to local execution without explicit user approval. Do not claim remote checks passed without actual results.
- Keep [x] for complete and verified, [~] for partial or implemented awaiting verification, [ ] for unimplemented or insufficient evidence. Update checklist after each batch with implementation status, commit reference (if available), pending gate and evidence links/results. Preserve historical evidence and distinguish it from current-revision verification. Do not mark all items [x] merely to satisfy the goal. Do not count skipped tests or --passWithNoTests as coverage.
- Goal completion requires all original requirements and both checkpoints to pass with evidence. No local execution is required for completion. If blocked, report remaining items and continue other independent work; never falsely declare completion.

## Phase 1 — Functional implementation

### A. Foundation and architecture

- [x] pnpm monorepo with modular web, API, and database packages.
- [x] Next.js + TypeScript + Tailwind frontend.
- [x] NestJS REST API with Swagger.
- [x] PostgreSQL/Supabase persistence through Prisma.
- [x] Vercel serverless catch-all API deployment.
- [x] Environment-based secrets and .env.example.
- [x] Prisma schema, migrations, test seed, README, and deployment guide.
- [x] Production build, lint, and typecheck passed on `5f000eb` in [GitHub Actions CI 51838316827](https://github.com/ramadifa13/e-procurement/actions/runs/51838316827).

### B. Authentication, roles, security, and audit

- [x] Supabase Auth login, registration, vendor onboarding, and session handling.
- [x] Eleven roles: Super Administrator, Requester, Procurement Officer, Procurement Manager, Tender Committee, Finance, Warehouse/Receiving, Legal, Management, Auditor, Vendor.
- [x] Backend authorization guards and frontend capability-based navigation.
- [x] Role-specific data scope and unauthorized request rejection.
- [x] Zod/class validation and consistent API error handling in implemented endpoints.
- [x] Audit events for implemented state-changing workflows.
- [x] Notifications and activity records.
- [x] Private Supabase Storage with signed upload/download URLs.
- [~] Complete security review and every role's state-changing workflow test.

### C. Sixteen required modules

#### 01 — Dashboard Management [~]

- [x] Procurement value, budget allocation/spent, approvals, requisitions, orders, tenders, contracts, vendors, recent records.
- [x] Twelve-month procurement value chart.
- [~] Yearly and 12-month charts are implemented and build-verified; final responsive and visual review remains open. Status monitoring is backed by API aggregation and rendered as a dashboard summary.

#### 02 — Procurement Planning [~]

- [x] Planning form, division/category, estimate, funding, schedule, budget validation, persistence, status, and documents. Production smoke also verifies requester document access scoped to their division.
- [~] Production smoke workflow now verifies planning → requisition → RFQ/tender → vendor bid acceptance; full annual realization/allocation controls and complete workflow E2E remain open.

#### 03 — Purchase Requisition [~]

- [x] Request form, specifications, quantity, price, priority, documents, numbering, persistence, submission, and approval history.
- [~] Revision/edit audit history is exposed in record detail (`28e07db`); full revision workflow E2E remains open.

#### 04 — Approval Management [~]

- [x] Configurable approval rules, amount/division routing, approve/reject/revision notes, delegation, notifications, and audit.
- [ ] Every threshold/routing combination and complete UI workflow test.

#### 05 — Vendor Management [~]

- [x] Vendor profile, classification/categories, legal documents, expiry validation, approval/rejection, AVL eligibility, blacklist, and transactions.
- [~] Vendor audit history endpoint and detail timeline are implemented (`a902b37`, `d76c9df`); responsive runtime review remains open.

#### 06 — Vendor Portal [~]

- [x] Registration, onboarding, profile, private uploads, opportunity visibility, bids, notifications, and vendor-scoped records.
- [~] Production smoke verifies missing/expired document rejection, expiry invitation blocking, bid/registration blocking, and blacklist enforcement; complete portal workflow E2E and all document/status views remain open.

#### 07 — E-Sourcing and RFQ [~]

- [x] RFQ creation, requisition selection, eligible invitations, deadlines, bids, comparison, evaluation, award, duplicate-bid protection (production smoke confirms HTTP 409), clarification, and negotiation messages; production smoke confirms vendor/officer thread visibility isolation.
- [ ] Full negotiation/award history UI and multi-vendor isolation test.

#### 08 — E-Tendering [~]

- [x] Tender creation, publication, invitations, registration, sealed bids, evaluation, award, vendor visibility, and audited minutes with meeting metadata; production smoke verifies minutes and meeting metadata.
- [ ] Open/restricted schedule, announcement, attachment workflow, and complete tender E2E.

#### 09 — Bid Evaluation [~]

- [x] Administrative/technical/price scores, configurable weights, ranking, recommendation, approval, sealed bids, and PO conversion.
- [ ] Evaluation minutes/attachments and full UI E2E.

#### 10 — Purchase Order [~]

- [x] RFQ/tender conversion, numbering, lines, tax, discount, payment terms, delivery, editing, approval, dispatch, and receipt/invoice integration.
- [x] Purchase-order print action with print stylesheet.
- [ ] Cancellation/revision history and complete workflow E2E.

#### 11 — Contract Management [~]

- [x] Registry, value/period, files, milestones, obligations, addenda, verification, termination, expiry monitoring, and detail view.
- [ ] Renewal workflow, file verification, and responsive E2E.

#### 12 — Goods and Service Receipt [~]

- [x] PO verification, partial/full receipt, line quantities, quality/discrepancy notes, evidence, and invoice matching.
- [~] Receipt returns and BAST persistence/API/UI are implemented (`bed3ad5`, `c695a87`, `be6467e`, `4677819`); delivery tracking and dedicated E2E tests remain open.

#### 13 — Invoice Management [~]

- [x] Registration, documents, three-way verification, approval, due date, payment state, and paid transition.
- [~] Payment-proof upload, payment reference, and verification/payment history UI are implemented (`7d294c0`); complete vendor-to-finance E2E remains open.

#### 14 — Vendor Performance [~]

- [x] Configurable quality/timeliness/price/compliance/service weights, scorecards, scores, ranking, and review persistence.
- [~] Recommendation and persisted review-history UI are implemented; complete calculation/workflow E2E remains open.

#### 15 — Reporting and Analytics [~]

- [x] Date/division/category overview, budgets, vendors, savings, timeline, XLSX export, PDF export, and reports page.
- [ ] Browser export verification, complete chart coverage, and responsive audit.

#### 16 — System Administration [~]

- [x] Users, RBAC, divisions, categories, budgets, approval rules, notifications, audit activity, REST/Swagger, Auth seed, and private Storage.
- [~] User invite, RBAC, activate/deactivate controls, approval rules, audit and private storage upload/download audit are implemented (`b651d21`, `8e64d13`, `371e73a`); configurable templates, email delivery, backup/restore and administration E2E remain open.

### D. Phase 1 testing and acceptance

- [x] Unit tests for permissions, deadlines, bid evaluation, performance calculations, and order totals.
- [~] Integration/API tests for all state-changing endpoints.
- [~] Playwright tests for every module, role, workflow, and permission.
- [x] Deployed role/login smoke tests for all 11 roles.
- [x] Deployed workflow smoke tests through bidding, paid invoice, vendor review, document access, sourcing messages, and tender minutes.
- [~] Complete lint, typecheck, production build, and final runtime audit after all changes.

## Phase 2 — Comprehensive UI/UX redesign

### A. Design system and layout

- [x] Shared Tailwind base styles, field, button, card, and enterprise color tokens exist.
- [x] Responsive workspace layout and mobile navigation exist.
- [x] Collapsible desktop sidebar with active state and icon titles.
- [ ] Final design-token audit for spacing, typography, radius, elevation, and color contrast.
- [ ] Consistent reusable modal, confirmation dialog, tooltip, and table primitives.

### B. Pages to redesign and review

- [x] Login page redesigned with enterprise split layout, branding, benefits, validation, loading, and error states.
- [x] Register page redesigned with supplier-focused enterprise layout, validation, loading, and confirmation states.
- [x] Vendor onboarding redesigned with company-profile layout, validation, loading, error, and responsive states.
- [~] Dashboard and charts redesigned with monthly/yearly analytics; final visual review remains open.
- [~] Workspace shell includes responsive navigation, collapsible icon sidebar, active states, and modern permission loading; top bar/notifications and final visual review remain open.
- [ ] All 16 module list pages.
- [ ] All module create/edit forms and dedicated complex-form pages.
- [ ] All detail, evaluation, contract, receipt, invoice, vendor, report, and administration pages.

### C. Shared interaction requirements

- [~] Tables use search, filters, sorting, pagination, responsive overflow, and row action menus.
- [~] Search icon/placeholder alignment and one-row responsive search/filter toolbar.
- [~] Loading skeleton, loading animation, empty state, error state, and toast notification.
- [~] Confirmation dialogs now cover sign-out, vendor decisions, receipt returns, invoice payment, record approval/rejection/revision/bid actions, and contract termination/obligation/addendum decisions (`0147ee1`, `326ead8`, `c994e0f`, `167468a`); remaining destructive actions still need audit.
- [ ] Tooltip coverage for icon-only actions.
- [ ] Clear hover, focus, disabled, active, and validation states for every interactive control.
- [ ] Date/time display standardized to dd MMMM yyyy, HH:mm:ss.
- [ ] Accessibility review for labels, keyboard navigation, focus order, contrast, and ARIA names.

### D. Responsive and visual verification

- [ ] Desktop review at standard wide viewport.
- [ ] Tablet review.
- [ ] Mobile review.
- [ ] Visual review of /modules/rfqs/new and all other complex forms.
- [ ] No overlapping icons/placeholders, clipped tables, broken dialogs, or excessive whitespace.
- [ ] No functional regression after redesign.

## Historical evidence and definition of done

The evidence below is inherited from the original checklist and has not been independently revalidated by this edit. It is not proof of later revisions.

- Vercel deployments through commit d27434e completed successfully.
- Monorepo test gate passes: API 4 files/10 tests; database and web have no test files and explicitly pass with `--passWithNoTests`. Lint/typecheck and production build also pass; generated build-info files are not tracked as source changes.
- Live production role smoke checks verified all 11 roles and 110 module read/write permission checks. Playwright currently discovers 26 browser tests across desktop/mobile auth and vendor review/profile; full workflow coverage remains open. Write checks use nonexistent IDs and are not sufficient proof of every workflow.
- Remaining [~] and [ ] items are intentionally open until implementation and matching evidence exist.
- The goal is complete only when every Phase 1 and Phase 2 item is [x], all automated gates pass, and a final visual/regression audit is recorded.

## Execution order

1. Review source document and existing repository evidence; plan logical batches and remote gates.
2. Close Phase 1 implementation gaps and author missing tests without local execution.
3. Run remote Checkpoint A and resolve failures in batches before starting Phase 2.
4. Finish shared UI primitives and redesign every page; commit and push logical batches.
5. Run remote Checkpoint B, including desktop/tablet/mobile review and deployment verification.
6. Audit every requirement against actual evidence; mark only proven items [x].

### Gap-based roadmap from the current checklist

1. Complete remaining Phase 1 business flows: planning realization controls, approval routing combinations, sourcing negotiation history, tender schedules/documents/announcements, evaluation minutes, PO cancellation history, contract renewal verification, and invoice/vendor workflow coverage. Preserve already implemented endpoints and records.
2. Complete administration requirements still open: configurable document templates, email delivery, backup and restore with a safe recovery procedure. Add permissions, audit events, and transaction boundaries where those flows change records.
3. Add meaningful API/integration and Playwright coverage for state changes and all 11 roles. Use an isolated Supabase test project and a deployed preview/staging URL. Record test data and cleanup behavior before a remote gate.
4. Run Checkpoint A once Phase 1 functionality is complete. Only then begin the page-by-page Phase 2 redesign and the final Checkpoint B visual and regression review.

## Verification ledger (append at each checkpoint)

Record: checkpoint, commit SHA, environment/URL, CI run link, checks and results, coverage gaps, pending items, and blockers. Never record secrets. No new execution evidence was produced by this policy revision.

### Current execution ledger

- Remote gate infrastructure: CI workflow added in `bdc7fab`; browser configuration hardening added in `e241aa7`.
- Environment: GitHub Actions for `main`; no successful run is currently available for either checkpoint.
- Latest inspected run: [CI 51835567146](https://github.com/ramadifa13/e-procurement/actions/runs/51835567146) for `2fbfc1d` failed in `pnpm lint`: the database package imported `PrismaClient` before `prisma generate`. Typecheck, tests, build, and browser job were skipped. This run is failure evidence, not a passed gate.
- Vercel [build events for `2fbfc1d`](https://vercel.com/rama-9abb/e-procurement/J2Ac2C7jDsin96Xko2cUrzga4ECG) confirm the same `contract-panel.tsx` syntax error seen in GitHub Actions. The component was repaired in `5f000eb` and its subsequent Vercel deployment succeeded.
- CI source fix in `a0e6506`: run the production build, which generates the Prisma client and compiles workspace packages, before lint/typecheck/test. This order passed on `5f000eb`.
- [CI 51838008261](https://github.com/ramadifa13/e-procurement/actions/runs/51838008261) for `a0e6506` confirmed Prisma generation and API compilation, then failed in the Next.js build because `apps/web/src/components/contract-panel.tsx` contained a pasted terminal truncation message and incomplete JSX. The matching [Vercel deployment status](https://vercel.com/rama-9abb/e-procurement/HZNbENBqcF4RE1Qtv4LN9qTaHCMq) is also failed; its private build log remains unavailable.
- Contract panel source was reconstructed against the existing contract API, including milestones, obligations, addenda and termination. Its build passed on `5f000eb`; interactive UI behavior remains unverified.
- On `5f000eb`, [CI 51838316827](https://github.com/ramadifa13/e-procurement/actions/runs/51838316827) passed production build, lint, typecheck and unit tests. The browser job failed at its configuration guard: both `PLAYWRIGHT_BASE_URL` and `SEED_TEST_PASSWORD` were empty. No E2E tests ran, and this is not Checkpoint A.
- [Vercel deployment for `5f000eb`](https://vercel.com/rama-9abb/e-procurement/A6BQZ32bJG6jXEN1nkcFkZXeo36S) reports success. Non-destructive production GET checks returned HTTP 200 for `/api/health` (which queries the database) and `/login`; `/` redirected with HTTP 307 as expected. Full workflow and visual verification remain open.
- Pending: establish a deployed isolated test URL and seeded E2E credential for the browser job, then run Checkpoint A after Phase 1 implementation is complete. Checkpoint B remains pending after the redesign. Do not run mutating checks against the production database.
- Access blocker: the repository's GitHub Actions secrets endpoint returns HTTP 403 to this connection, so the agent cannot configure `SEED_TEST_PASSWORD`. The user confirmed the supplied Supabase project is reserved for testing; an isolated preview/staging deployment URL and GitHub Actions secret/variable still need to be configured. No credential values are recorded here.
