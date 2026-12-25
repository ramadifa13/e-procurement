ALTER TABLE "Receipt" ADD COLUMN "returned" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Receipt" ADD COLUMN "returnReason" TEXT;
ALTER TABLE "Receipt" ADD COLUMN "returnedAt" TIMESTAMP(3);
ALTER TABLE "Receipt" ADD COLUMN "returnedById" UUID;

CREATE INDEX "Receipt_recordId_returned_idx" ON "Receipt"("recordId", "returned");
