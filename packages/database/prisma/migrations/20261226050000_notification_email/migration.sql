ALTER TABLE "Notification" ADD COLUMN "emailClaimedAt" TIMESTAMP(3);
ALTER TABLE "Notification" ADD COLUMN "emailSentAt" TIMESTAMP(3);
ALTER TABLE "Notification" ADD COLUMN "emailError" TEXT;
CREATE INDEX "Notification_emailSentAt_emailClaimedAt_idx" ON "Notification"("emailSentAt", "emailClaimedAt");
