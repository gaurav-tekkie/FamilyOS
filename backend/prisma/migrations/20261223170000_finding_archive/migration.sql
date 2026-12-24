-- Additive archive clock for readiness findings. Existing archived findings get a fresh 15-day window.
ALTER TABLE "readiness_findings" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
UPDATE "readiness_findings" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
