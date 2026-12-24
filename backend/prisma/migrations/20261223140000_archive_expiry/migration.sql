-- AlterTable
ALTER TABLE "financial_assets" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
ALTER TABLE "family_members" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
ALTER TABLE "emergency_contacts" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
ALTER TABLE "family_instructions" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);
ALTER TABLE "confidential_instructions" ADD COLUMN IF NOT EXISTS "archived_at" TIMESTAMP(6);

UPDATE "financial_assets" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
UPDATE "documents" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
UPDATE "family_members" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "link_enabled" = true AND "archived_at" IS NULL;
UPDATE "emergency_contacts" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
UPDATE "family_instructions" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
UPDATE "confidential_instructions" SET "archived_at" = CURRENT_TIMESTAMP WHERE "is_deleted" = true AND "archived_at" IS NULL;
