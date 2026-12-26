ALTER TABLE "Document" ADD COLUMN "bidId" UUID;
CREATE INDEX "Document_bidId_idx" ON "Document"("bidId");
ALTER TABLE "Document" ADD CONSTRAINT "Document_bidId_fkey" FOREIGN KEY ("bidId") REFERENCES "Bid"("id") ON DELETE CASCADE ON UPDATE CASCADE;
