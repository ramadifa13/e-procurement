# E-Procurement requirements checklist

Source of truth: E-ProcurementRevisi.docx (16 modules, 11 roles). This checklist separates implementation status from the original requirements so a checked item always has evidence.

Legend: **[x]** implemented and verified, **[~]** core flow exists but the full document scope is not yet verified, **[ ]** not implemented or evidence is missing.

## Module audit

### [~] 01 — Dashboard Management
- [x] Procurement value, requisitions, purchase orders, active tenders, expiring contracts, vendors, budget, pending approvals, 12-month chart and recent activity.
- [ ] Separate yearly chart, complete status monitoring and responsive visual audit.

### [~] 02 — Procurement Planning
- [x] Dedicated form, division/category, estimate, funding, schedule, budget check, persistence, statuses and documents.
- [ ] Full annual realization/allocation controls and module E2E coverage.

### [~] 03 — Purchase Requisition (PR)
- [x] Form with specifications, quantity, price, priority, documents, numbering, persistence, submission and approval history.
- [ ] Complete edit/revision history UI and workflow E2E coverage.

### [~] 04 — Approval Management
- [x] Configurable rules, amount/division routing, approve/reject/revision notes, delegation, notifications and audit events.
- [ ] Evidence for every threshold/routing combination and complete UI workflow coverage.

### [~] 05 — Vendor Management
- [x] Profiles, categories, legal documents, expiry checks, approval/rejection, blacklist, AVL eligibility and transaction summary.
- [ ] Complete vendor-history/reporting coverage and responsive workflow audit.

### [~] 06 — Vendor Portal
- [x] Registration, onboarding, profile, private uploads, opportunities, bids, notifications and vendor-scoped record access.
- [ ] Complete portal workflow E2E coverage and all document/status views.

### [~] 07 — E-Sourcing & RFQ
- [x] RFQ creation, eligible invitations, deadlines, bids, comparison/evaluation, award, duplicate protection and clarification/negotiation messages.
- [ ] Full negotiation/award history UI and multi-vendor isolation E2E test.

### [~] 08 — E-Tendering
- [x] Tender creation, publication, invitations, registration, sealed bids, evaluation, award, vendor visibility and audited minutes with meeting metadata.
- [ ] Complete open/restricted schedule, announcement, attachments and end-to-end tender coverage.

### [~] 09 — Bid Evaluation
- [x] Administrative/technical/price scoring, configurable weights, ranking, recommendation, approval, sealed bids and PO conversion.
- [ ] Evaluation minutes/attachments and full UI E2E coverage.

### [~] 10 — Purchase Order (PO)
- [x] Conversion, numbering, lines, tax, discount, terms, delivery, editing, approval, dispatch and receipt/invoice integration.
- [ ] Print/export, cancellation/revision history and complete workflow E2E coverage.

### [~] 11 — Contract Management
- [x] Registry, value/period, milestones, obligations, addenda, verification, termination, expiry monitoring and detail UI.
- [ ] Renewal workflow, file verification and responsive E2E coverage.

### [~] 12 — Goods & Service Receipt
- [x] PO verification, partial/full receipts, line quantities, quality/discrepancy notes and evidence; feeds invoice matching.
- [ ] Returns, BAST and delivery tracking workflows with dedicated E2E tests.

### [~] 13 — Invoice Management
- [x] Registration, documents, three-way verification, approval, payment state and paid transition.
- [ ] Payment proof/history UI and complete vendor-to-finance E2E coverage.

### [~] 14 — Vendor Performance
- [x] Configurable weights, scorecards, scores, ranking and review persistence.
- [ ] Recommendation/history UI and complete calculation/workflow E2E coverage.

### [~] 15 — Reporting & Analytics
- [x] Date/division/category overview, budgets, vendors, savings, timeline and XLSX/PDF exports.
- [ ] Browser export verification, complete charts and responsive audit.

### [~] 16 — System Administration
- [x] Users, RBAC, divisions, categories, budgets, approval rules, notifications, audit, REST/Swagger, Auth seed and private Storage.
- [ ] Templates, email delivery, backup/restore and full administration E2E coverage.

## Cross-cutting acceptance

- [x] Supabase Auth, PostgreSQL/Prisma, migrations, private Storage, NestJS serverless API and Swagger.
- [x] Eleven seeded roles and deployed login/permission smoke checks.
- [x] Validation, authorization guards, audit events and transactions in implemented workflows.
- [~] Responsive UI with loading, empty, error, search, filters, pagination, menus and notifications; full page review remains open.
- [~] Unit, smoke and Playwright role/login tests exist; complete module/workflow integration and E2E coverage remains open.
- [x] .env.example, migrations, test seed, README and Vercel/Supabase deployment instructions.

## Verification evidence

- API and web typechecks pass.
- Vercel deployments for commits 72bb4e1, 988e314 and c0a12a4 completed successfully.
- Live smoke checks passed for planning → PR → RFQ/tender → bids and evaluation → PO → receipt → invoice → paid.
- Live role smoke checks passed for all 11 roles, including 110 read and 110 write guards. Write checks use nonexistent IDs and do not prove every state-changing workflow.
- Remaining [~] and [ ] items are intentionally not marked complete until their evidence exists.

## Next implementation order

1. Finish tender attachments/announcement and evaluation minutes.
2. Add returns/BAST, payment proof/history, contract renewal and PO export/cancellation.
3. Add module-level integration and Playwright tests for every state-changing workflow and viewport.
4. Run the complete lint, typecheck, unit, integration, E2E and production-build audit, then change only proven items to [x].
