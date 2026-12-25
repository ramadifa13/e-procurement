CREATE TABLE "SourcingMessage" (
    "id" UUID NOT NULL,
    "recordId" UUID NOT NULL,
    "vendorId" UUID,
    "authorId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "replyToId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SourcingMessage_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SourcingMessage_recordId_createdAt_idx" ON "SourcingMessage"("recordId", "createdAt");
CREATE INDEX "SourcingMessage_vendorId_recordId_idx" ON "SourcingMessage"("vendorId", "recordId");

ALTER TABLE "SourcingMessage" ADD CONSTRAINT "SourcingMessage_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ProcurementRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SourcingMessage" ADD CONSTRAINT "SourcingMessage_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SourcingMessage" ADD CONSTRAINT "SourcingMessage_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "UserProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SourcingMessage" ADD CONSTRAINT "SourcingMessage_replyToId_fkey" FOREIGN KEY ("replyToId") REFERENCES "SourcingMessage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
