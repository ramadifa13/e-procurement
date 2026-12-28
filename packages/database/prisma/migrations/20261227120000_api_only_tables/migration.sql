-- NestJS enforces per-user permissions. Prisma connects as the table owner.
-- Include migration metadata when present. Keep shadow databases portable.
DO $secure$
DECLARE
  target text;
  client_role text;
BEGIN
  FOREACH target IN ARRAY ARRAY[
    'UserProfile',
    'Division',
    'Category',
    'CatalogItem',
    'Vendor',
    'VendorCategory',
    'Budget',
    'ProcurementRecord',
    'RecordLine',
    'ApprovalRule',
    'Approval',
    'Bid',
    'OpportunityInvitation',
    'SourcingMessage',
    'Receipt',
    'ReceiptCertificate',
    'Invoice',
    'ContractMilestone',
    'ContractObligation',
    'ContractAddendum',
    'Document',
    'DocumentTemplate',
    'Notification',
    'PerformanceWeights',
    'PerformanceReview',
    'AuditLog',
    '_prisma_migrations'
  ] LOOP
    IF target = '_prisma_migrations' AND to_regclass('public._prisma_migrations') IS NULL THEN
      CONTINUE;
    END IF;
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target);
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', target);
    FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated') LOOP
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', target, client_role);
    END LOOP;
  END LOOP;
END
$secure$;
