ALTER TABLE "SourcingMessage" ADD COLUMN "meetingAt" TIMESTAMP(3);
ALTER TABLE "SourcingMessage" ADD COLUMN "location" TEXT;
ALTER TABLE "SourcingMessage" ADD COLUMN "attendees" JSONB;
