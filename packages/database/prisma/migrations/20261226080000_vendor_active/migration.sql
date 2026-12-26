ALTER TABLE "Vendor" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Vendor" SET "status" = 'APPROVED' WHERE "status" = 'ACTIVE';
