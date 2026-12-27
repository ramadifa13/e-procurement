# E-Procurement Requirements Checklist

Source of truth: E-ProcurementRevisi.docx and the active goal objective, as revised by the latest user instruction. Functional scope remains unchanged. Unit and Playwright E2E execution are excluded from the active work; source implementation, migrations, and Vercel deployment remain in scope.

Status legend:

- [x] Complete and verified with evidence.
- [~] Core implementation exists, but the full scope or required verification is still open.
- [ ] Not implemented or no sufficient evidence.

## Active execution policy — Remote-first / Low-RAM

The user subsequently removed GitHub Actions, unit test execution, and Playwright E2E execution from the process. This changes verification scope, not the 16 functional modules or 11 roles.

- Local machine is for source editing, reading, lightweight static inspection, commit and push only. Do not start local services or execute local tests, lint, typecheck, builds, Prisma generation/migrations/seed, or dependency installation. Never fabricate lockfile contents.
- Use Vercel automatic builds and deployments. Apply necessary database migrations through a safe remote process against the confirmed isolated Supabase test project. Production checks must be non-destructive. Do not expose secrets.
- Group implementation into logical batches, commit and push each completed source batch as requested, and reuse the automatic Vercel deployment rather than triggering duplicate builds. Do not repeatedly poll deployment status.
- Keep [x] for source implementation backed by current code and relevant remote deployment evidence, [~] for partial work or implementation awaiting required migration/build, and [ ] for unimplemented work. Preserve historical test results separately; skipped tests are not evidence of coverage.
- The goal is complete only when all active functional and UI requirements are implemented, required migrations are applied, Vercel builds/deployments succeed, and the checklist records the remaining limitations honestly.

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
- [x] Source-level security review of state-changing API routes completed across records, workflow, vendor, contract, invoice/receipt, documents/storage, user administration, performance, reporting, and cron handlers. Access checks, role scopes, transactional rechecks, audit events, and notification ownership were reviewed; source fixes are noted in this checklist and the current Git history. Unit and Playwright execution remain excluded by the user's instruction.
- [~] Current-revision Vercel build and deployed role-by-role workflow review remain pending. Recent source audit batches recheck vendor ownership of invoice and contract-obligation writes inside their serializable transactions, constrain contract activate/terminate updates by record type and expected status, revalidate actionable approval step and role inside its transaction, recheck invoice/record/bid state before document metadata is stored, and require active approvers for each step. Admin transition changes require notes and recheck user role/division constraints inside serializable updates.

### C. Sixteen required modules

#### 01 — Dashboard Management [~]

- [x] Procurement value, budget allocation/spent, approvals, requisitions, orders, tenders, contracts, vendors, recent records.
- [x] Twelve-month procurement value chart.
- [~] Yearly and 12-month charts are implemented and historically build-verified. The yearly chart now queries the full three-year window. Dashboard aggregation follows module read permissions and vendor invitation/open-tender scope; unassigned Requesters cannot see organization budget totals. Pending approvals count only the currently actionable step, including Super Administrator override access. Current build plus responsive and visual review remain open.

#### 02 — Procurement Planning [~]

- [x] Planning form, division/category, estimate, funding, schedule, budget validation, persistence, status, and documents. Production smoke also verifies requester document access scoped to their division.
- [~] Historical production smoke covered planning → requisition → RFQ/tender → vendor bid acceptance. Annual allocation, commitment, paid realization, and category summaries are implemented with division scoping; Vercel build passed for `371918f`. Budget edits guard against dropping below active plan totals as well as commitments/spend. Draft/revision plans now have a dedicated edit form; estimate revisions validate both the allocation and approved requisition total in a serializable transaction. Remaining planning source/deployed audit is open.

#### 03 — Purchase Requisition [~]

- [x] Request form, specifications, quantity, price, priority, documents, numbering, persistence, submission, and approval history.
- [~] Revision/edit audit history is exposed in record detail (`28e07db`). Draft/revision requisitions now have a dedicated item edit form; their total is recalculated from the saved lines and checked against the approved source plan. Source validation rejects unsupported metadata and invalid schedule/budget-year changes; remote build and deployed review remain open.

#### 04 — Approval Management [~]

- [~] Configurable approval rules, amount/division routing, approve/reject/revision notes, delegation, notifications, and audit exist. Admin can view full ranges/divisions, edit, and activate/deactivate rules; backend rejects approver roles without module read access and overlapping active ranges for the same division/step. Division-specific rules take precedence over global rules at the same step. Delegation rechecks record status, active approval step, assigner and active same-role delegate inside a serializable transaction. Submission resolves rules inside a serializable transaction, rejects stale record revisions, and requires an active user for every configured role. Evaluation submission also notifies its first approver; decision transitions validate the next step's active recipients. Current Vercel build and UI workflow review remain open.
- [x] Source audit of threshold and routing combinations: inclusive minimum/maximum bounds, invalid ranges, same-scope overlapping ranges, division-over-global precedence, and ascending multi-step order are enforced in the rule editor and submission/evaluation queries. Approval decisions now re-read the record and current actionable step inside a serializable transaction and authorize the acting role/delegate against that live step. The rule editor only offers modules that have a submission/approval workflow. UI behavior and remote build remain pending.

#### 05 — Vendor Management [~]

- [~] Vendor profile, classification/categories, legal documents, expiry validation, approval/rejection, AVL eligibility, blacklist, and transactions exist. Procurement Officer/Super Administrator can now verify or reject each vendor legal document with an audited note; approval and sourcing eligibility require a current verified document. Independent active/inactive status migration `20261226080000_vendor_active` is applied to the isolated test database; runtime verification remains open.
- [~] Vendor audit history endpoint and detail timeline are implemented (`a902b37`, `d76c9df`). Procurement Officer/Super Administrator can create a supplier from the vendor list, then complete classification and documents in detail. Procurement staff can deactivate/reactivate with a review note; current source now requires a note for any status, active, or blacklist transition and applies the decision with category changes in a serializable transaction. Eligibility and dashboards exclude inactive vendors. Remote build and responsive review remain open.

#### 06 — Vendor Portal [~]

- [~] Registration, onboarding, profile, private uploads, opportunity visibility, bids, notifications, and vendor-scoped records exist. Vendors can see document review status; unverified or rejected legal documents do not qualify for bids. Offer documents are linked to bids in source and their migration is applied to the isolated test database; remote build and vendor/officer access review are pending.
- [~] Historical production smoke verified missing/expired document rejection, expiry invitation blocking, bid/registration blocking, and blacklist enforcement. Bid submission now rechecks status, deadline, invitation/registration and current vendor eligibility inside a serializable transaction with an audit event. Vendors can attach private offer documents to their bids until the deadline; only the owning vendor can see them before opening. Award and PO conversion recheck current vendor eligibility inside their transactions; migration and complete portal review remain open.

#### 07 — E-Sourcing and RFQ [~]

- [x] RFQ creation, requisition selection, eligible invitations, deadlines, bids, comparison, evaluation, award, duplicate-bid protection (production smoke confirms HTTP 409), clarification, and negotiation messages; production smoke confirms vendor/officer thread visibility isolation. Bid audits omit sealed amounts.
- [~] Negotiation messages support explicit recipient selection for officers, private-thread labels, and an award result banner. Reply targets, sourcing status and invitation authorization are rechecked inside serializable message transactions; open tender vendor messages stay public. Public messages cannot reference private threads. Vendor-facing sourcing list/detail responses are narrowed to avoid leaking winner identity or PO references. Award rechecks the approved evaluation and source revision in its serializable transaction; Vercel build and remaining multi-vendor review are open.

#### 08 — E-Tendering [~]

- [x] Tender creation, publication, invitations, registration, sealed bids, evaluation, award, vendor visibility, and audited minutes with meeting metadata; production smoke verifies minutes and meeting metadata.
- [~] Open/restricted tender schedule, pre-opening registration/bid guards, publication timestamp, and required package document flow are implemented; Vercel build passed for `8c4b560`. Registration rechecks deadline, opening time, vendor eligibility and restricted invitations inside a serializable transaction. Publication rechecks source status, deadline and tender documents transactionally. Aanwijzing has a distinct public meeting record with time, location, attendees and audit; minutes status, deadline and reply targets are rechecked in a serializable transaction. Complete tender source and deployed audit remain open.

#### 09 — Bid Evaluation [~]

- [x] Administrative/technical/price scores, configurable weights, ranking, recommendation, approval, sealed bids, and PO conversion.
- [~] Evaluation minutes are captured and shown with the ranked evaluation; supporting documents can be uploaded by the evaluation author while approval is pending. Evaluation creation now reads bids and approval rules in the same serializable transaction as duplicate/state checks and score persistence, rejecting stale sourcing revisions. Bid-document migration is applied to the isolated test database; Vercel build and complete evaluation source audit remain open.

#### 10 — Purchase Order [~]

- [x] RFQ/tender conversion, numbering, lines, tax, discount, payment terms, delivery, editing, approval, dispatch, and receipt/invoice integration.
- [~] Purchase-order print action with print stylesheet and direct PDF export are implemented; the new export endpoint and download action await a remote build and deployed review.
- [~] Cancellation and dispatch API/UI implemented in source; conversion now rechecks the awarded source revision, approved evaluation, winning bid, vendor eligibility and existing order inside its serializable transaction. Vercel build and complete order workflow review are pending. Revision history is available through the generic audit timeline.

#### 11 — Contract Management [~]

- [x] Registry, value/period, files, milestones, obligations, addenda, verification, termination, expiry monitoring, and detail view.
- [~] Renewal API exists and the contract detail exposes a renewal form and links to successor contracts. Contract creation/renewal duplicate checks run inside serializable transactions, and addendum approval revalidates active status, final value and dates against milestones/obligations. Milestone, obligation and addendum writes now recheck the contract state inside serializable transactions, preventing completion or submission after termination. Contract document verification/rejection with audit and a final-approval guard are implemented in source; migration applied remotely. This audit also constrains activation/termination updates by contract type and expected status and rechecks vendor ownership inside obligation submission. Current Vercel build and responsive review remain open.

#### 12 — Goods and Service Receipt [~]

- [x] PO verification, partial/full receipt, line quantities, quality/discrepancy notes, evidence, and invoice matching.
- [~] Receipt returns, BAST, and delivery tracking persistence/API/UI are implemented (`bed3ad5`, `c695a87`, `be6467e`, `4677819`). BAST print uses live PO data and is visible to authorized PO readers; issue remains limited to receiving roles and requires an approved order with lines. Receipt return now blocks after BAST issuance or invoice verification/approval/payment, preserving certificate and three-way-match integrity. The receipt page hides return actions when a BAST exists and updates immediately after issuance. Current build and full workflow review remain open.

#### 13 — Invoice Management [~]

- [x] Registration, documents, three-way verification, approval, due date, payment state, and paid transition.
- [~] Payment-proof upload, payment reference, and verification/payment history UI are implemented (`7d294c0`). Invoice list/detail/document reads use the same role matrix; unlinked vendor profiles cannot match null vendor IDs. Invoice submission rechecks the PO, vendor ownership and combined non-cancelled invoice value inside a serializable transaction. Approval is serializable; paid transition rechecks PO state and both PO and budget commitments before adjusting balances. Remaining vendor-to-finance source/deployed audit remains open; the current source batch still needs the remote Vercel build.

#### 14 — Vendor Performance [~]

- [x] Configurable quality/timeliness/price/compliance/service weights, scorecards, scores, ranking, and review persistence.
- [~] Recommendation and persisted review-history UI are implemented. Eligibility excludes returned receipts. Review creation now reads the PO, accepted receipts and active weights in the same serializable transaction as score calculation and persistence. Complete calculation/workflow and deployed review remain open.

#### 15 — Reporting and Analytics [~]

- [x] Date/division/category overview, budgets, vendors, savings, timeline, XLSX export, PDF export, and reports page.
- [~] Report page now charts timeline, division value, category value, and module record counts from the live overview API. Vendor transactions and performance are summarized by filtered PO and reviews, shown in a table and included in XLSX/PDF exports. Current source build, export flow and responsive review remain open.

#### 16 — System Administration [~]

- [x] Users, RBAC, divisions, categories, budgets, approval rules, notifications, audit activity, REST/Swagger, Auth seed, and private Storage.
- [~] User invite, RBAC, role/division edit, activate/deactivate controls, approval rules, budget allocation controls, audit and private storage upload/download audit are implemented. Finance and Super Administrator can view/adjust budgets via the UI. Super Administrator can edit users, divisions, categories and a goods/services catalog; requester division constraints are rechecked in a serializable user update, and changing a used category's kind is blocked. Requisition lines can link active catalog items with matching category/unit. Catalog migrations are applied to the isolated test database; remote build/review remain open. Configurable PO, contract, and BAST templates are implemented in `5370271`; migration applied remotely, but Vercel build was rate-limited. Email delivery source is implemented through the notification cron and its migration is applied remotely; verified sender/API key and Vercel build remain open. PostgreSQL and private Storage recovery source/runbook exist; an isolated restore rehearsal remains open.

### D. Phase 1 source and deployment acceptance

- [~] Source-level review of state-changing API endpoints and role restrictions continues; record creation/edit now rejects cross-module vendor, invitation, line, and parent/budget fields. Remaining endpoint review is open.
- [~] Historical deployed role/login and workflow smoke evidence exists; current source revision needs a read-only deployment review after implementation.
- [~] All authored Prisma migrations through `20261226100000_catalog_lines` are applied to the user-confirmed isolated Supabase test project `rjdiwyedghxnnnfzeywh`. On 2026-12-26, the four previously pending migrations (`20261226070000_bid_documents`, `20261226080000_vendor_active`, `20261226090000_catalog_items`, `20261226100000_catalog_lines`) were applied remotely through Supabase `apply_migration` in order, with matching SHA-256 checksums recorded in `_prisma_migrations`. Read-only SQL confirmed all four history entries finished and their target table/columns exist. This is schema evidence only; the latest `b95e39a` source passed the automatic Vercel production build and read-only route checks, while authenticated workflow and role review remain open. Unit and Playwright E2E execution are excluded by the latest user instruction.
- [~] Vercel build of `5f777d5` failed in the Nest API stage with two TypeScript errors: missing `Prisma` import in `documents.controller.ts` and nullable `vendorId` passed to the bid lookup in `workflow.controller.ts`. Both are corrected in the next source batch; the next automatic Vercel build must confirm the result.
- [~] Automatic Vercel build of `e859bda` passed Prisma generation, Nest API compilation and Next.js compilation, then failed Next.js type checking because the planning edit page destructured nullable `useParams()`. The planning and requisition edit pages now use the same dynamic-route param assertion already used by the other module pages. The next automatic build must confirm the frontend type check.
- [x] Automatic Vercel production deployment for `b95e39a` completed READY at [deployment 5zPXWQJTrbir9kszUrwRzN7n3kRa](https://vercel.com/rama-9abb/e-procurement/5zPXWQJTrbir9kszUrwRzN7n3kRa). Its remote build passed Prisma generation, Nest API compilation, Next.js compilation/type checking, and production packaging. Read-only deployed GET checks returned HTTP 200 for `/api/health`, `/login`, and `/modules/rfqs/525e4a72-6cf0-4722-98ed-a4e570a46e51`. Authenticated workflow and role review remain open; a page HTTP 200 alone does not prove its client-side data loaded.
- [x] Automatic Vercel production deployment for source batch `9f2772f` completed READY at [deployment 2kzWyWxF18RZE4VGCkgwwTRNkg29](https://vercel.com/rama-9abb/e-procurement/2kzWyWxF18RZE4VGCkgwwTRNkg29). The revision with vendor/contract transaction-scope changes passed the Vercel production build. This evidence applies only to `9f2772f`; the current approval, invoice and document transaction batch still requires its own build.
- [x] Automatic Vercel production deployments for source batches `ec51bbe`, `fc87e72`, and `3be31fc` completed READY: [ec51bbe deployment](https://vercel.com/rama-9abb/e-procurement/5QBc6wPT5uXPYkGcx8qtvUoTqk83), [fc87e72 deployment](https://vercel.com/rama-9abb/e-procurement/8Jrivi2y9jTU71cN4jKCr2uZsAuZ), and [3be31fc deployment](https://vercel.com/rama-9abb/e-procurement/2eoSYA7jpFrYpa5aaRtNBWwHKoKG). These builds include the document, vendor/user, and approval source fixes from those revisions. The latest `7a2c660` checklist-only deployment was INITIALIZING at the last Vercel check; authenticated role workflows and visual review remain open.

## Phase 2 — Full UI/UX redesign

### A. Redesign objective and boundaries

- [~] The product-wide redesign is underway in source: shared app navigation and hierarchy, dashboard composition, record lists/details, and dedicated planning, requisition, sourcing, contract, invoice, and evaluation forms now use revised layouts and interactions. Remaining role-specific screens and responsive review are open.
- [~] Shared routes and existing workflows have been reviewed while refactoring; a full screen-by-screen journey review for all roles remains open.
- [~] A colorful teal/indigo visual direction, semantic status colors, accessible focus states, and reduced-motion styles are in the shared design foundation. Consistent application to every page remains open.
- [~] The current redesign preserves existing API calls, capability checks, and business actions in the refactored shared components. Remote build and full regression review remain open.

### B. First Phase 2 implementation task — Vercel Analytics

- [x] Added `@vercel/analytics` and one App Router root-layout import/render; production builds reached READY and Vercel Web Analytics reports live visits.
- [x] Vercel Web Analytics is enabled for the project. The Vercel pageview query for 25–28 December 2026 returned 2 visitors and 105 pageviews (read-only connector result, checked after `15d59ec`).

### C. Design system, shadcn/ui, and reusable components

- [~] Reworked Tailwind base styles, semantic color/status tokens, focus states, reduced motion, and legacy field/button/card compatibility. Remaining pages still need to adopt the tokens consistently.
- [~] Responsive workspace layout and mobile navigation are being restyled; full narrow-width and keyboard review is open.
- [~] Collapsible desktop sidebar now has a new visual hierarchy, accessible active states, capability-filtered links, module icons, breadcrumbs, and keyboard-search navigation. Remote visual review is pending.
- [~] Added shadcn configuration and a shared Radix-backed primitive layer; applied it to shared list/detail and several create flows. Full page adoption and current remote build remain open.
- [~] Design tokens cover semantic color, status, radius, border, elevation, focus, and reduced motion. Typography and spacing use shared conventions but are not yet normalized across all screens.
- [~] Added reusable button, input, textarea, label/form-field, select, multi-select, checkbox, radio, switch, combobox/autocomplete, date/date-range, and file dropzone components. All remaining workspace `NativeSelect` call sites were migrated to the shared Radix Select in admin, catalog, user access, receipt, and record workflows (`3c4c9a5`). Upload progress supports indeterminate state; actual percentage remains unavailable for signed uploads.
- [~] Added page header, breadcrumb, tabs, dropdown menu, command, dialog/alert-dialog, sheet, tooltip, table, pagination, card, badge, skeleton, alert, empty state, and confirmation primitives. Not all are adopted across all routes yet.
- [~] Shared document panel now groups private file metadata, verification state, upload controls, and errors into a responsive section, using the shared dropzone/date/select controls. Record details expose a reusable approval/action area and history. Reusable line-item editing, eligible-vendor selection, and bid comparison/scoring components are now in source; final adoption and review remain open.

### D. Pages to redesign and review

- [x] Login page redesigned with enterprise split layout, branding, benefits, validation, loading, and error states.
- [x] Register page redesigned with supplier-focused enterprise layout, validation, loading, and confirmation states.
- [x] Vendor onboarding redesigned with company-profile layout, validation, loading, error, and responsive states.
- [~] Dashboard cards, budget summary, charts, status distribution, recent activity, loading, and error retry now use the shared visual system. Remote visual review remains open.
- [~] Workspace shell includes responsive navigation, collapsible desktop sidebar, active states, top-bar notifications, capability loading, breadcrumbs, role identity, and navigation search. Permission/profile loading now runs concurrently, handles session/API errors, and times out with retry guidance after 20 seconds. The workspace loader has its own spin keyframe so the global reduced-motion rule does not freeze its icon. Deployed/runtime and mobile/desktop review remain open.
- [~] Shared module lists use TanStack Table, shared status badges, dropdown actions, search, filters, pagination controls, skeleton, and empty/error states. Vendor list adds client-side status filtering, sorting, and pagination (`a46880b`); invoice list adds search, status filter, sorting, and pagination; performance scorecards add search, sorting, and pagination (`608af7c`). Other role-specific list interaction review remains open.
- [~] Planning, requisition, sourcing/tender, contract, invoice, and bid-evaluation creation flows use the shared form/layout patterns; planning, requisition, and purchase-order editing also use shared field and validation patterns. Required autocomplete controls now expose required/invalid ARIA state, and sourcing, invoice, and contract submit handlers verify selected records. Responsive review and final shared-control adoption remain open.
- [~] Generic record detail, invoice, receipt, vendor, and performance detail pages now share a responsive `DetailHeader` with a clear return path, eyebrow, title, description, and status. Budget and catalog lists now have search, sorting, and pagination; remaining admin/resource tables and specialized detail layouts still need review.
- [~] Detail page hierarchy and responsive cards were refreshed across the shared module detail route (planning, requisitions, RFQs/tenders, evaluations, orders, and contracts) plus invoice, receipt, vendor profile, vendor performance, and contract operations (`f0be5bb` and current source batch). Actions and existing data/API flows were preserved; current Vercel build and desktop/tablet/mobile review remain pending.

### E. Interaction and accessibility

- [~] Shared record tables use database-backed search, status filters, sorting across all pages, pagination, responsive overflow, and row action menus. Creation links now appear only when a dedicated creation workflow exists. User, vendor, invoice, performance, approval-rule, catalog, budget, organization, auditor, and audit-history lists have interactive search/filter/sort/page controls; remaining tables and final interaction review remain open.
- [~] Search icon/placeholder alignment and one-row responsive search/filter toolbar.
- [~] Shared loading skeletons now use a higher contrast shimmer animation, and client GET requests time out after 20 seconds with a readable error so detail pages do not remain on loading placeholders forever. Mutations and downloads keep their existing request behavior. Reduced-motion preferences still disable the shimmer. Remaining page-level interaction review remains open.
- [~] Confirmation dialogs now cover sign-out, vendor decisions, receipt returns, invoice payment, record approval/rejection/revision/bid actions, and contract termination/obligation/addendum decisions (`0147ee1`, `326ead8`, `c994e0f`, `167468a`); remaining destructive actions still need audit.
- [~] Icon-only navigation, notifications, search-clear and record action controls have accessible labels and native title tooltips; remaining icon controls and visual review are open.
- [~] Shared primitives define hover, focus, disabled, selected, and validation states. Combobox supports required/invalid/described-by state; required source record selections are validated in form handlers. Consistent adoption and deployed interaction review across every existing control remain open.
- [~] Shared date formatter uses dd MMMM yyyy, HH:mm:ss; record, document, invoice, receipt, vendor, and admin views now use it. Remaining date displays and deployed visual review are open.
- [~] Shared controls have keyboard/focus and ARIA behavior from Radix primitives; repository-wide screen-reader and contrast review remains open.

### F. Responsive and visual verification

- [ ] Review redesigned screens at desktop, tablet, and mobile sizes, including narrow mobile widths and long/empty/error states.
- [~] `/modules/rfqs/new` and the shared tender create form now use a wider responsive grid and a live package summary; deployed desktop/tablet/mobile visual review and other complex forms remain open.
- [ ] Confirm no overlapping icons/placeholders, clipped tables, broken dialogs, awkward whitespace, or inconsistent page hierarchy.
- [ ] Confirm redesigned screens preserve role-specific actions and existing business workflows; document and fix regressions found during review.

## Historical evidence and definition of done

The evidence below is inherited from the original checklist and has not been independently revalidated by this edit. It is not proof of later revisions.

- Vercel deployments through commit d27434e completed successfully.
- Monorepo test gate passes: API 4 files/10 tests; database and web have no test files and explicitly pass with `--passWithNoTests`. Lint/typecheck and production build also pass; generated build-info files are not tracked as source changes.
- Live production role smoke checks verified all 11 roles and 110 module read/write permission checks. Playwright currently discovers 26 browser tests across desktop/mobile auth and vendor review/profile; full workflow coverage remains open. Write checks use nonexistent IDs and are not sufficient proof of every workflow.
- Remaining [~] and [ ] items are intentionally open until implementation and matching evidence exist.
- Historical automated-test targets above are retained for context but are excluded from active acceptance by the latest user instruction. Completion still requires every active source requirement to be [x] with truthful build, migration, and deployment evidence.

## Execution order

1. Review source document, current repository, and deployment errors; plan logical source batches.
2. Close Phase 1 implementation gaps, including required database migrations, permissions, and workflows.
3. At the beginning of Phase 2, add `@vercel/analytics` to the Next.js root layout and enable Vercel Web Analytics; verify visit data after the user deploys the completed source.
4. Audit journeys and page structure, establish the shadcn/ui design system and reusable components, then fully redesign every page in source. Commit and push logical batches while preserving Phase 1 workflows and permissions.
5. Review desktop, tablet, and mobile layouts and accessibility; resolve regressions and mark only items supported by source and available deployment evidence [x].

### Gap-based roadmap from the current checklist

1. Continue applying the shared shadcn-based design system to remaining Phase 2 routes and specialized workflows; preserve Phase 1 permission and API behavior.
2. Complete source review for all 16 modules, all role-specific navigation paths, all create/edit/detail forms, and responsive/accessibility states.
3. Keep remote build, deployed analytics visit evidence, authenticated workflow regression review, and desktop/tablet/mobile visual review open until the completed source revision has matching evidence. Unit and Playwright E2E execution remain excluded by the latest user instruction.

## Verification ledger (append at each checkpoint)

Record: source batch, commit SHA, environment/URL, Vercel build and migration results, pending items, and blockers. Never record secrets. Historical CI evidence remains below and does not imply current test coverage.

### Current execution ledger

- Phase 2 source overview (work committed across earlier batches): added Vercel Analytics integration and a shared Radix/shadcn primitive layer; redesigned workspace shell, dashboard, shared module table/detail, reports, vendor/invoice/receipt/performance scorecard, vendor review/profile, invoice/receipt details, BAST, contract milestone/obligation/addendum/renewal dialogs, administration tabs/user access/resource forms, approval rules, budgets, catalog, document templates, login/register/vendor onboarding, sourcing/planning/contract/invoice create flows, reusable requisition line-item editor shared by create/edit, eligible-vendor selector, bid comparison/scoring table, planning/requisition/PO edit flows, and document dropzone/panel. Remote build/deployment and full remaining-page visual review remain pending.
- Source batch `462dbb5`: added admin user table search/status/sort/pagination; required autocomplete ARIA state and submit-time validation for sourcing, invoice, and contract record selectors; workspace permission loading now runs concurrently and has error handling plus a 20-second timeout/retry screen. `git diff --check` passed; no build, lint, typecheck, test, browser, or deployment verification was run.
- Source batch `b9362f1`: the shared reduced-motion CSS rule and `motion-safe` utility prevented the workspace loader from spinning for reduced-motion users. A dedicated CSS keyframe now keeps the workspace loader moving. Source diff check only; remote deployment remains unverified.
- Source batch `6bfbc93`: autocomplete items use option IDs as values and labels as searchable keywords. Disabled styling now targets `aria-disabled=true`; the old presence-based `data-disabled` selector could dim and block every item when the command library emitted `data-disabled=false`. Catalog and budget lists also gained search, sorting, and pagination.
- Vercel build for `6bfbc93` failed during TypeScript validation because `catalog-items.tsx` rendered `TableCell` without importing it. The import was restored in `7ab3c66`, which deployed READY: [Vercel deployment](https://vercel.com/rama-9abb/e-procurement/2ZrKQ4NovH3QTrfCAyy3CNvYKgBF). Workspace route changes in that revision also close mobile navigation and search results on every route change so a leftover overlay cannot block clicks on the destination page. Vercel runtime error aggregation returned no errors in the last 24 hours; this does not by itself verify the reported click freeze.
- Source batch `8de7b76`: reusable admin organization/auditor resource tables now have client-side search, sorting, and pagination. Its production Vercel deployment reached READY and includes alias `e-procurement-dun.vercel.app`: [deployment](https://vercel.com/rama-9abb/e-procurement/myHEsgCK2fKm3dK9rZZ46Gq5qhga). A direct Vercel fetch for `/modules/invoices` returned HTTP 200 and the expected client app-shell loading markup; this checks route delivery only, not post-hydration clicks. Runtime error aggregation returned no errors over 24 hours.
- Source batch `fe66250`: notifications now have search/read-status filter/sort/pagination controls, preserve mark-one/all-read behavior, and add retry for loading errors. `git diff --check` passed; no local build/lint/typecheck/test/browser run. Its production Vercel deployment reached READY: [deployment](https://vercel.com/rama-9abb/e-procurement/CsRvZTzMNJtnEFHkCtyDDQb8tjNi).
- Source batch `b9a690e`: approval-rule lists now add search, active-status filter, sorting, and pagination. `git diff --check` passed; no local build/lint/typecheck/test/browser run. Its Vercel production deployment reached READY: [deployment](https://vercel.com/rama-9abb/e-procurement/9zHPqPHukP3RMpwuUbWACZ3kezcp).
- Source batch `7b0e2c4`: the Super Admin/Auditor audit history now has searchable entries and date sorting/pagination while retaining the existing audit records and date formatting. Its follow-up revision `ecca185` reached READY in Vercel: [deployment](https://vercel.com/rama-9abb/e-procurement/8YeqnUdseLBEPbzit2Yk2paTw313).
- Source batch `9085866`: document-template loading, loading failure/retry, empty/search-empty states, and saved-template search now have distinct UI states; dates use the shared formatter. Its Vercel production deployment reached READY: [deployment](https://vercel.com/rama-9abb/e-procurement/7RKzkLGDYmzonk8eradkw2JPirfy).
- Source batch `8a485e2`: Vercel rejected the attempted `modal` prop on the shared Radix Select because the installed Root type does not expose that prop. The Select change is being reverted in the current follow-up; this deployment did not pass and cannot serve as freeze-fix evidence.
- Current source batch: `DetailHeader` now standardizes generic module, invoice, receipt, vendor, and performance detail headers; client GET requests now have a 20-second timeout; skeleton contrast and motion were updated. `git diff --check` passed. No local test/build/browser run; remote build and interaction review are pending.
- Current navigation follow-up: invoice, shared module, receipt, performance, vendor, and dashboard detail actions now use browser-native anchors to force a clean document navigation instead of relying on a potentially stuck client-side route transition. The detail GET timeout remains in place. Base revision `0661b9a` reached READY at [Vercel deployment](https://vercel.com/rama-9abb/e-procurement/3ZW3nKij8dcTPDAAeAi65TgNP5Gs); fetching the reported invoice detail route returned HTTP 200 and the expected invoice client chunk, which does not verify post-hydration clicks. The native-navigation follow-up is source-only until its next auto-deployment completes.
- Source batch `f2cbf24`: invoice detail is reorganized into summary metrics, linked purchase-order details, role/status-aware workflow actions, history, and documents; shared detail-stat and retryable load-error components are used across invoice, receipt, vendor, performance, and generic record details. Sidebar module links use native document navigation to clear stale client overlays when leaving a page such as Vendors. The shared API helper treats empty successful responses as `null` and reports malformed JSON clearly, covering the weights endpoint when no policy exists. The scoring-policy screen now has explicit loading, empty-policy, retry, validation, and responsive form states. Vercel production deployment [AmoXSsdhNiM2DeGTAKHMo6frvVrf](https://vercel.com/rama-9abb/e-procurement/AmoXSsdhNiM2DeGTAKHMo6frvVrf) reached READY. No local build, test, or browser interaction was run; deployed click/visual review remains pending.
- Vendor freeze report clarified: it occurs immediately when clicking **Add vendor**, before the dialog opens. This rules out the vendor POST as the cause of that specific freeze. Batch `8917196` added a timeout for potentially stalled mutations/downloads; the user then confirmed the freeze persisted before the dialog opened. Batch `e6d11a8` replaced the AlertDialog form with a standard Dialog and reached Vercel READY, but the user reported the opening freeze persisted. Current source follow-up removes the overlay entirely: **Add vendor** is a native full-page link to `/vendors/new`, with a role-checked responsive form. This avoids depending on modal hydration or overlay state for the action. Remote build and real click verification remain pending.
- Sign-out freeze follow-up: the shared `ConfirmationDialog` now renders a nonmodal confirmation panel without a Radix backdrop or page-wide pointer lock. All existing confirmation callers retain their confirm/cancel and busy behavior. Sign-out checks the Supabase result, reports errors, and uses full-page navigation after success. Vercel build and deployed interaction review remain pending; no local tests or browser automation were run.
- Remaining modal freeze source batch: shared contract and print-preview `Dialog` now uses nonmodal Radix behavior without its page-wide overlay. Shared table action `DropdownMenu` is nonmodal as well, so opening an action menu cannot install a modal pointer lock. Direct usage inventory found these shared wrappers cover the remaining dialog/menu callers; deployed click, close, and navigation review remains pending. No local verification commands were run.
- Phase 2 recovery-state source batch: workspace routes now have an error boundary with a retry/dashboard action and a shared loading skeleton. Reports validate date ranges, allow retry for data and filter-option failures, and disable export while data is invalid or loading. Invoice, receipt and performance lists plus vendor profile and scorecard detail have retryable errors. Confirmation panels restore prior keyboard focus and close on Escape; compact dialog content scrolls within the viewport. Source diff review passed; Vercel build, role interaction and responsive visual review remain pending.
- Phase 2 route recovery follow-up: the shared record list and planning, requisition and purchase-order edit routes now expose retryable load errors instead of trapping the user in an error message or indefinitely suggesting loading. A source search found no empty click handlers, placeholder links, or TODO actions in workspace TSX. Browser-cloud visual review could not start because its sandbox rejected initialization; this is a verification blocker, not a passed audit. Vercel build and deployed role interaction review remain pending.
- Administration and missing-route source review: administration waits for its role-scoped data set before rendering controls; an incomplete load shows a retryable error instead of empty editable tables. A workspace 404 page now provides a dashboard return action. The `5023b01` Vercel production build reached READY; `8dd7e88` was still BUILDING at the latest check. Neither build proves authenticated interactions or desktop/tablet/mobile visual quality.
- Workspace navigation source follow-up: logo, breadcrumb, notification entry, and navigation-search results now use native document navigation, consistent with sidebar and detail links. This removes the remaining AppShell client-route transitions that could carry a stale overlay into the next page; deployed click testing is still required to prove the freeze report is resolved.
- Reporting accessibility follow-up: the spend-trend chart now has a readable value table, a meaningful empty state, and higher-contrast axis labels. Shared empty states no longer render an empty decorative icon when no icon was provided. Source review is complete for these controls; screen-reader, responsive, and deployed interaction checks remain open.
- Shared header layout follow-up: page and detail headers now keep their actions below the heading until desktop width and allow long titles/actions to wrap within the viewport. Mobile/tablet visual inspection remains pending because the cloud browser did not initialize.
- Create-form data-state follow-up: contract, invoice and vendor-performance creation now distinguish loading, failed load with retry, and a genuinely empty eligible-order set before showing the form. Successful submits navigate to their details with a clean document load. Source diff check passed; Vercel build and deployed interactions are pending.

- Latest user scope change: stop GitHub Actions, unit test execution, and Playwright E2E execution; focus on completing source functionality. `.github/workflows/ci.yml` is removed in the current source batch. Historical test results below remain historical only.
- RFQ detail incident: Vercel runtime logs for `/api/records/rfqs/525e4a72-6cf0-4722-98ed-a4e570a46e51` showed Prisma `P2022` because `Receipt.returned` was missing. On the user-confirmed isolated Supabase test project, remote `prisma migrate status` found three pending migrations; remote `prisma migrate deploy` applied `20261226010000_receipt_returns`, `20261226020000_receipt_certificate`, and `20261226030000_receipt_delivery_tracking`. A subsequent authenticated, read-only GET to that exact deployed RFQ API returned HTTP 200. Migration credentials were not recorded in the repository.
- Source batch `e3cfa7a`: purchase-order cancellation with transactional budget restoration, dependency guards, reason and audit trail; approved-order dispatch with vendor notification; UI actions and history display. Interactive behavior remains unverified under the current source-focused process.
- [Vercel deployment for `e3cfa7a`](https://vercel.com/rama-9abb/e-procurement/965uYdfg3zo54LaqekNUCyfWkdM7) completed successfully. Interactive purchase-order actions have not been executed; the build is evidence of compilation and deployment only.
- Planning overview source batch `371918f`: API aggregation by budget, division, year, and category plus a dedicated planning page for allocation, planned value, commitments, paid realization, and available balance. [Vercel build](https://vercel.com/rama-9abb/e-procurement/5h26mK36Gik7AebwPy7f34YJovZP) succeeded. Interactive behavior remains unverified.
- Tender source batch `8c4b560`: scheduled registration/bidding start, publication timestamp, document requirement at publication, and tender detail schedule display. [Vercel build](https://vercel.com/rama-9abb/e-procurement/EphETftcmQHECX8C3DHFN1oRbE4r) succeeded. Interactive behavior remains unverified.
- Evaluation source batch `e2aff7a`: required evaluation minutes plus document upload before approval and minutes on detail. [Vercel build](https://vercel.com/rama-9abb/e-procurement/9oX3fMKUM2o4dUjjtTz9gpZdx875) succeeded; interactive behavior remains unverified.
- Sourcing detail batch `c336383`: officer recipient selector, private/public message labels, and award result banner with role-scoped vendor disclosure. [Vercel build](https://vercel.com/rama-9abb/e-procurement/HUxJV7cnaHhLfrPLfe6Am6giscGc) succeeded; interactive behavior remains unverified.
- Administration source batch `5370271`: configurable document templates for PO, contract and BAST with one active template per kind, admin editor, print preview, audit events and migration `20261226040000_document_templates`. Remote Vercel Sandbox `prisma migrate deploy` applied the migration successfully to the user-confirmed isolated Supabase test project. GitHub Vercel status for this commit is `failure` with `upgradeToPro=build-rate-limit`; there is no build result for this revision. Do not count it as deployed verification.
- Current contract source batch: renewal form and successor registry in contract detail. Build pending after commit/push.
- Notification source batch `253c597`: queued email delivery with claim/retry state and provider idempotency via the existing daily cron. Migration `20261226050000_notification_email` applied successfully through the remote Vercel Sandbox to isolated Supabase test. Vercel build pending due to the account build rate limit; sender/API key are not yet configured, so live email sending is unverified.
- Backup and restore runbook covers PostgreSQL, private Storage objects, checksums, isolated rehearsal, and production recovery safeguards. Procedure is not yet exercised; it does not establish a successful recovery result.
- Private Storage archive utility now supports backup and isolated-target restore with per-file checksums and target confirmation. It has not been run; recovery remains unverified.
- Shared module list sort is now applied by Prisma before pagination, with a stable ID tie-break and validation for sort/status/search parameters. Remote build and interactive verification are pending.
- Confirmation dialogs now retain keyboard focus inside the dialog and restore focus to the trigger on close. Several detail/list views now share the requested date formatter. Keyboard and visual review remain pending.
- Approval delegation now records the previous/new assignee and alerts the delegate in the same database transaction. A delegated step can be acted on only by its assignee or Super Administrator; frontend action visibility matches. Remote build and complete routing review remain pending.
- Approval submission and each approved step now notify the current/next role (or assigned delegate), with deterministic step ordering shared by API and UI. Remote build and actual delivery remain unverified.
- BAST detail/print now uses its linked PO's real vendor, value, title, and due date; read and issue capabilities are separated. Remote build and interactive review remain pending.
- Contract source batch `0e6d760`: files have verified/rejected status and a Legal review action with reason and audit. Final contract approval requires at least one document and no unverified documents. Vendor document responses hide internal review notes. Migration `20261226060000_document_verification` applied successfully through Vercel Sandbox to isolated Supabase test. Remote build remains blocked by Vercel build rate limit.
- Targeted remote build on Vercel Sandbox `sbx_jsMJlOcmYKATRA1II0KWhT2x95Ok` for revision `554e139` ran `pnpm build` and finished exit code 0. It generated Prisma Client and built the database, Nest API and Next web packages. Only public Supabase build variables were supplied. This is compilation evidence for that revision, not a successful Vercel deployment or workflow verification. The targeted build was justified by three applied migrations and the continuing deployment rate limit.
- Reporting chart source batch: division/category value and module count charts use the existing filtered overview data, with empty states and tables retained. Remote build and visual review remain pending.
- Workspace shell source review fixed the collapsed-desktop to mobile transition so menu labels and width remain available; active links now expose `aria-current`. Responsive visual review remains pending.
- Invoice RBAC source review aligned list, detail, document, and menu permissions and rejected vendor access where both profile and record vendor IDs are null. Remote build and role-scoped deployed checks remain pending.
- Vendor performance eligibility now counts only accepted receipts that have not been returned; remote build and calculation review remain pending.
- Receipt return now rejects orders with a verified, approved, or paid invoice so the accepted quantity used for three-way matching cannot be invalidated silently. Remote build and workflow review remain pending.
- Root package scripts no longer advertise missing `smoke:*` files or the skipped unit/Playwright execution commands. README points to this ledger for historical evidence instead of giving broken run instructions.
- Budget allocation edits now compare against both live financial commitments/spend and the sum of non-cancelled plans inside a serializable transaction. Remote build and workflow review remain pending.
- Manual vendor creation now has a role-gated list action and a transactional `CREATE_VENDOR` audit event. Classification/document approval remains the existing workflow. Remote build and interaction review remain pending.
- Approval-rule administration now exposes range/division/status and edit/activation controls; backend validates that the assigned role can read the target module. Remote build and routing behavior review remain pending.
- Record creation/edit now rejects cross-module linkage fields instead of storing or silently ignoring them. The generic create page for modules without a valid creation workflow now returns 404; dedicated module forms remain. Remote build and workflow review remain pending.
- Award and PO conversion now recheck winning supplier approval, category, blacklist, and current documents at decision time, so later eligibility changes cannot silently produce a new order. Remote build/workflow review remain pending.
- Dashboard aggregation now filters by readable module and vendor opportunity visibility; budget totals are hidden for roles without planning/budget access, and pending approval counts exclude future steps. Current remote build and role review remain pending.
- Annual PO chart now reads the full current/prior-two-year window instead of reusing only the last 12 months. Current remote build and visual review remain pending.
- Shared API error handling now extracts form and field messages from validation responses, and signed document downloads reserve their browser tab synchronously. Remote build and interactive review remain pending.
- Record list pagination now rejects fractional, negative, non-numeric, and oversized page inputs with HTTP 400 instead of passing invalid offsets to Prisma. Remote build remains pending.
- Finance and Super Administrator can now open budget management, adjust allocations with confirmation, and create budgets using the division endpoint they can read. Backend allocation guards remain authoritative. Remote build/interaction review remain pending.
- Consolidated remote Vercel Sandbox build on revision `efc5bd1` (`sbx_m9fU39Mrb1KCdkMHtWxlCxVHs8bA`) finished exit code 0: database and API builds completed and Next web compiled successfully. This covers source compilation through the finance budget batch; production deployment and interactive workflows remain unverified because automatic Vercel builds are rate-limited.
- Administration catalog editing source batch: Super Administrator can update division code/name and category name/kind through the admin page; API validates changes, audits them transactionally, and blocks kind changes after category use. Remote build and interaction review remain pending.
- Approval routing source batch: reject overlapping active ranges per module/division/step and prefer a matching division-specific rule over the global default at that step for submissions and evaluations. Remote build and route combination review remain pending.
- Consolidated remote Vercel Sandbox build for `0439d3f` in session `sbx_NAoKtL9R6DOqKZzQire2GBS1FRSh`, command `cmd_5d69ba7d653a4ab29055dbe7ded5`, finished exit code 0. Prisma generation, database and Nest API builds, and Next production compilation completed. This verifies compilation of the administration, sourcing-thread and approval-routing source batches; production deployment and interactive workflow verification remain open.
- Dashboard scope follow-up: budget summary requires a Requester division and uses the current budget year; Super Administrator's pending count includes steps they can approve through the override. This source change is after the last remote build and awaits the next consolidated remote gate.
- Shared record-list source audit found that Receipts showed a "New record" link to a 404 route. Creation belongs to the PO receiving flow; the list now offers creation only for modules with a real dedicated form. This source change is awaiting the next consolidated remote build.
- Fulfillment source review: BAST issuance now requires an approved order with line items, and accepted receipts cannot be returned after BAST issuance. The checks and mutations use serializable transactions; a certificate correction flow would be required to reverse an issued BAST. Remote build and workflow verification remain pending.
- Planning revision source batch: a dedicated plan edit page updates title, description, estimate and dates. The API permits estimate edits only for editable plans and checks all other active plans against the same budget allocation transactionally. Remote build and interaction verification remain pending.
- Requisition revision source batch: a dedicated edit page updates specifications, priority, schedule and line items; the API recalculates the total and checks the approved plan's remaining amount in a serializable transaction. Remote build and interaction verification remain pending.
- Contract consistency source batch: creation and renewal recheck duplicate successors transactionally; addendum approval rechecks active contract, nonnegative value and end date after the latest milestone/obligation. Remote build and workflow verification remain pending.
- Document response source audit found that generic record/invoice detail joins exposed raw document rows, bypassing the document endpoint's response projection. Those joins are removed; the separate authorized document endpoints supply metadata and signed downloads. Remote build and role verification remain pending.
- Bid submission source batch: remove arbitrary client bid JSON, recheck sourcing state and vendor eligibility at transaction time, and audit submission without exposing the sealed amount. Remote build and role/workflow verification remain pending.
- Evaluation/PO source batch: recheck sourcing state and duplicate evaluation in the evaluation transaction, and recheck awarded status and existing order in the PO conversion transaction. Remote build and workflow verification remain pending.
- Record relation scope follow-up: generic record detail no longer joins invoice and receipt rows that could expose finance/receiving data to roles with only order access. Dedicated fulfillment endpoints retain their own guards. Remote build and role verification remain pending.
- Identity administration source batch: add invite and role/division edit controls to the user table; require a division for Requesters in UI and API. Invitation now checks duplicate profile email before calling Supabase Auth and no longer risks deleting an existing Auth user on a later database error. Remote build and live invitation review remain pending.
- Direct-route UI authorization batch: administration and resource-create pages now hide forms from unauthorized roles; plan/requisition edit pages check the actual writer role before rendering. API guards remain authoritative. Remote build and role review remain pending.
- Offer-document source batch: add private bid-linked documents, signed upload/download authorization and vendor attachment UI. Documents remain optional so an existing bid without files cannot deadlock evaluation after the deadline. Migration `20261226070000_bid_documents` is authored but not yet applied to isolated Supabase test; remote build and sealed-document access review remain pending.
- Vendor lifecycle source batch: add independent active status, staff deactivation/reactivation with review note and audit, vendor portal status, and eligibility/reporting filters. Migration `20261226080000_vendor_active` is authored but not yet applied; remote build and role review remain pending.
- Purchase-order export source batch: add an authenticated, audited PDF endpoint with vendor, schedule, terms and line items, plus an export action beside print. Remote build and document review remain pending.
- Tender aanwijzing source batch: distinguish the pre-deadline public briefing from tender minutes, capture meeting metadata, expose it to eligible vendors and audit publication. Remote build and workflow review remain pending.
- Approval delegation UI batch: add a scoped active-approver directory and a delegate picker on the currently actionable step. The existing transactional API records and notifies the assignment. Remote build and role interaction review remain pending.
- Goods/services master source batch: add an audited category-scoped catalog with active status and a Super Administrator management UI. Requisition create/edit can link a catalog item and prefill its standard name/unit; API validates active category and unit. Migrations `20261226090000_catalog_items` and `20261226100000_catalog_lines` are authored but not yet applied; remote build and workflow review remain pending.
- RFQ/tender create layout source batch: the form uses available workspace width with a responsive summary based on the selected requisition and eligible vendors. Visual review remains pending while Vercel builds are rate-limited.
- Source security review found that vendor-facing RFQ/tender list and detail responses exposed winner vendor metadata and linked PO references. The response now omits those fields for other vendors. Remote build and deployed role checks remain pending.
- Record mutation source review now restricts client-controlled JSON metadata to sourcing mode on creation and purchase-order payment terms on edit, and validates changed schedule/budget year. This closes paths for clients to forge workflow metadata; remote build/deployed behavior remains unverified.
- Remote gate infrastructure: CI workflow added in `bdc7fab`; browser configuration hardening added in `e241aa7`.
- Environment: GitHub Actions for `main`; no successful run is currently available for either checkpoint.
- Latest inspected run: [CI 51835567146](https://github.com/ramadifa13/e-procurement/actions/runs/51835567146) for `2fbfc1d` failed in `pnpm lint`: the database package imported `PrismaClient` before `prisma generate`. Typecheck, tests, build, and browser job were skipped. This run is failure evidence, not a passed gate.
- Vercel [build events for `2fbfc1d`](https://vercel.com/rama-9abb/e-procurement/J2Ac2C7jDsin96Xko2cUrzga4ECG) confirm the same `contract-panel.tsx` syntax error seen in GitHub Actions. The component was repaired in `5f000eb` and its subsequent Vercel deployment succeeded.
- CI source fix in `a0e6506`: run the production build, which generates the Prisma client and compiles workspace packages, before lint/typecheck/test. This order passed on `5f000eb`.
- [CI 51838008261](https://github.com/ramadifa13/e-procurement/actions/runs/51838008261) for `a0e6506` confirmed Prisma generation and API compilation, then failed in the Next.js build because `apps/web/src/components/contract-panel.tsx` contained a pasted terminal truncation message and incomplete JSX. The matching [Vercel deployment status](https://vercel.com/rama-9abb/e-procurement/HZNbENBqcF4RE1Qtv4LN9qTaHCMq) is also failed; its private build log remains unavailable.
- Contract panel source was reconstructed against the existing contract API, including milestones, obligations, addenda and termination. Its build passed on `5f000eb`; interactive UI behavior remains unverified.
- On `5f000eb`, [CI 51838316827](https://github.com/ramadifa13/e-procurement/actions/runs/51838316827) passed production build, lint, typecheck and unit tests. The browser job failed at its configuration guard: both `PLAYWRIGHT_BASE_URL` and `SEED_TEST_PASSWORD` were empty. No E2E tests ran, and this is not Checkpoint A.
- [Vercel deployment for `5f000eb`](https://vercel.com/rama-9abb/e-procurement/A6BQZ32bJG6jXEN1nkcFkZXeo36S) reports success. Non-destructive production GET checks returned HTTP 200 for `/api/health` (which queries the database) and `/login`; `/` redirected with HTTP 307 as expected. Full workflow and visual verification remain open.
- Prior workflow blocker (no longer active): the repository's GitHub Actions secrets endpoint returned HTTP 403, so seeded E2E could not run. The user later removed GitHub Actions and E2E execution from active scope. No credential values are recorded here.
