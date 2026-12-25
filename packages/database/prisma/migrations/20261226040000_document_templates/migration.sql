CREATE TABLE "DocumentTemplate" (
  "id" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DocumentTemplate_kind_active_idx" ON "DocumentTemplate"("kind", "active");
CREATE UNIQUE INDEX "DocumentTemplate_one_active_per_kind_idx" ON "DocumentTemplate"("kind") WHERE "active" = true;
