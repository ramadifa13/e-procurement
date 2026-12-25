CREATE TABLE "ReceiptCertificate" (
  "id" UUID NOT NULL,
  "recordId" UUID NOT NULL,
  "number" TEXT NOT NULL,
  "note" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "issuedById" UUID NOT NULL,
  CONSTRAINT "ReceiptCertificate_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReceiptCertificate_recordId_key" ON "ReceiptCertificate"("recordId");
CREATE UNIQUE INDEX "ReceiptCertificate_number_key" ON "ReceiptCertificate"("number");
CREATE INDEX "ReceiptCertificate_issuedAt_idx" ON "ReceiptCertificate"("issuedAt");
ALTER TABLE "ReceiptCertificate" ADD CONSTRAINT "ReceiptCertificate_recordId_fkey" FOREIGN KEY ("recordId") REFERENCES "ProcurementRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;
