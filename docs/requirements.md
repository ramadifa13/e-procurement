# Requirement checklist and roadmap

Source: `E-ProcurementRevisi.docx`. The document describes features and roles; it does not specify approval thresholds, scoring weights, or document templates. These must be configurable.

## Modules

- [ ] 01 Dashboard: procurement value, budget realization, statuses, approvals, tenders, POs, contracts, vendor statistics, monthly and yearly charts.
- [ ] 02 Planning: annual and division plans, categories, estimates, funding, schedules, realization, allocation controls.
- [ ] 03 PR: unit requests, specifications, quantity, price, priority, supporting documents, numbering, statuses, history.
- [ ] 04 Approval: amount and division routing, approve/reject/revise, notes, delegation, notifications, audit history.
- [ ] 05 Vendor management: profiles, classification, legal documents, verification, AVL, expiry, active status, blacklist, transactions.
- [ ] 06 Vendor portal: registration, profile and legal uploads, opportunities, bids, tender and PO/contract status, invoices, notifications.
- [ ] 07 RFQ: creation, category vendor selection, invitations, deadlines, online bids, price comparison, clarification, negotiation, award, history.
- [ ] 08 Tender: open/restricted packages, schedule, publication, invitations, documents, registration, aanwijzing, sealed bids, opening, clarification, negotiation, award, announcement, minutes.
- [ ] 09 Evaluation: administrative/technical/price scores, weights, comparison, ranking, recommendation, approval, minutes.
- [ ] 10 PO: RFQ/tender conversion, numbering, lines, tax, discount, payment terms, delivery, approval, dispatch, revision/cancellation, monitoring, print/export.
- [ ] 11 Contracts: registry, files, value, period, milestones, progress, addenda, expiry, obligations, renewal/termination, history.
- [ ] 12 Receipt: PO verification, quantity and quality, partial/full receipt, discrepancies, returns, BAST, evidence, delivery tracking.
- [ ] 13 Invoice: vendor submission, registration, document check, three-way match, approval, due date, payment state/proof, history.
- [ ] 14 Vendor performance: configurable quality/timeliness/price/compliance/service weights, scorecards, ranking, history, recommendation.
- [ ] 15 Reports: daily/monthly/yearly, division/category, budgets, PR/PO, tenders, contracts, vendors, efficiency, Excel/PDF.
- [ ] 16 Administration: users, RBAC, organization, catalog, approval workflow, templates, email/in-app notifications, audit/activity, backup/restore, REST API.

## Cross-cutting acceptance

- [ ] Supabase authentication and all 11 roles: Super Administrator, Requester, Procurement Officer, Procurement Manager, Tender Committee, Finance, Warehouse / Receiving, Legal, Management, Auditor, Vendor.
- [ ] PostgreSQL/Prisma persistence, Supabase Storage, serverless NestJS API with Swagger, transactions and validation.
- [ ] Responsive Next.js UI using Tailwind and component libraries, dedicated complex forms, action menus, loading/empty/error states, confirmation and notifications.
- [ ] Unit, integration and Playwright E2E coverage for modules, roles and workflows; lint, typecheck and production builds pass.
- [ ] Migrations, test seed, `.env.example`, README and Vercel/Supabase deployment instructions.

## Roadmap

1. Foundation: monorepo, database, authentication, permissions and audit.
2. Master data and planning, PR and approval.
3. Vendor portal, RFQ, tender and evaluation.
4. PO, contract, receipt, invoice and performance.
5. Dashboards, reports, exports, notifications and administration.
6. Automated tests, responsive review, deployment verification and final audit.

Progress: specification extracted; monorepo, Prisma schema and initial migration, authenticated NestJS API, vendor onboarding, staff invitations, configurable divisions/categories/budgets/approval rules, notifications, private document upload/download flow, sealed-bid evaluation and award, PO conversion and editing, line-level receipts, invoice verification/payment, contracts, performance scorecards, reporting, and dashboard views exist. Planning and requisitions have dedicated creation forms and budget checks. RFQ and tender creation selects approved requisitions and eligible vendors; tender registration, invitations, and vendor visibility rules are implemented. The initial migration and private storage bucket are applied in the connected Supabase test project. The deployed Vercel API returned HTTP 200 from `/api/health`; live HTTP smoke tests passed for planning through vendor bids and evaluation through paid invoice. All 11 seeded roles authenticated against the deployed API, with `/operations/me`, reported capabilities, 110 module read permission checks, and 110 write guard checks passing. The write checks use a nonexistent record ID and do not verify actual state changes. A Requester can now read documents for plans in their division; this was verified against the deployment. Ten unit tests, type checking, API and web builds passed locally earlier. Many document-specific features, full workflow write and module E2E tests, responsive review, and final audit remain incomplete. Checkboxes remain open until each item is implemented and verified end to end.

Deployment verification: after changing Vercel `DATABASE_URL` to Supabase's transaction pooler, `/api/health` returned 200 and all 22 Playwright sign-in/dashboard checks passed for 11 roles on desktop and mobile. A duplicate vendor bid now returns 409 instead of 500, confirmed by a deployed API regression check. The bid detail UI now refreshes its own bid list after submission; browser verification of that interaction remains open. Full module workflows and responsive detail checks remain open.

Vendor review progress: staff detail page now shows company information, document types and expiry, category assignment, recent transactions, and approve/reject/blacklist actions. Approval requires a category, at least one current vendor document and a review note. Rejection and blacklisting require a review note, and blacklisting changes status to rejected. A deployed API smoke test passed category/document rejection, signed TEST PDF upload, approval, and blacklist checks. Current vendor documents are now required when creating invitations, registering for tenders, and submitting bids. Expiring the seed vendor's TEST document caused bidding and registration to return 403; restoring its date restored eligibility. An approved vendor with expired documents was also rejected from a new RFQ invitation. Playwright opened the review and vendor profile pages on desktop and mobile. Full vendor workflow coverage and remaining module features remain open.

Sourcing communication progress: RFQ and tender records now have persisted clarification and negotiation messages with author, vendor scope, reply target, audit log and timestamps. A deployed smoke test confirmed a vendor can post and read its own clarification while a Procurement Officer can read the event thread. The UI displays the thread and allows clarification or negotiation posts. A full multi-vendor isolation test and remaining sourcing features such as formal aanwijzing/minutes remain open.

Tender minutes progress: published tenders now support audited `MINUTES` entries through a staff-only endpoint and the sourcing UI. Procurement Officer, Tender Committee and Super Administrator can create minutes; vendor visibility follows published tender visibility. Meeting time, location, and attendee metadata are persisted in the database and rendered in the sourcing thread. The metadata smoke script is committed, but a fresh live run requires the local smoke environment variables. Document attachments and broader tender workflow coverage remain open.
