ALTER TABLE "RecordLine" ADD COLUMN "catalogItemId" UUID;
CREATE INDEX "RecordLine_catalogItemId_idx" ON "RecordLine"("catalogItemId");
ALTER TABLE "RecordLine" ADD CONSTRAINT "RecordLine_catalogItemId_fkey" FOREIGN KEY ("catalogItemId") REFERENCES "CatalogItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
