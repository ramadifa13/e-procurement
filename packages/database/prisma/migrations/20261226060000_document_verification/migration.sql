ALTER TABLE "Document" ADD COLUMN "verifiedAt" TIMESTAMP(3);
ALTER TABLE "Document" ADD COLUMN "rejectedAt" TIMESTAMP(3);
ALTER TABLE "Document" ADD COLUMN "verifiedById" UUID;
ALTER TABLE "Document" ADD COLUMN "verificationNote" TEXT;
