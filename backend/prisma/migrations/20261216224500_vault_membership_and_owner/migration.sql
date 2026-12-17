-- Bring a database created from the historical migrations up to the current schema.
-- These objects already exist on the live database, so that database records this
-- migration as applied without executing it again.

-- CreateEnum
CREATE TYPE "record_visibility" AS ENUM ('PRIVATE', 'SHARED', 'HOUSEHOLD', 'LEGACY');

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "asset_id" UUID,
ADD COLUMN     "created_by_user_id" UUID NOT NULL,
ADD COLUMN     "visibility" "record_visibility" NOT NULL DEFAULT 'PRIVATE';

-- AlterTable
ALTER TABLE "family_members" ADD COLUMN     "emergency_opt_out" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "link_enabled" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "financial_assets" ADD COLUMN     "created_by_user_id" UUID NOT NULL,
ADD COLUMN     "visibility" "record_visibility" NOT NULL DEFAULT 'PRIVATE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "photo_url" TEXT;

-- CreateTable
CREATE TABLE "family_audit_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_type" VARCHAR(64) NOT NULL,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_restorations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "phone_key" VARCHAR(10) NOT NULL,
    "previous_role" "family_role" NOT NULL,
    "relationship" VARCHAR(20) NOT NULL,
    "left_at" TIMESTAMP(6) NOT NULL,
    "restore_until" TIMESTAMP(6) NOT NULL,
    "consumed_at" TIMESTAMP(6),
    "snapshot" JSONB NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_restorations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_shares" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "document_id" UUID NOT NULL,
    "shared_with_user_id" UUID NOT NULL,
    "can_edit" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_shares" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "asset_id" UUID NOT NULL,
    "shared_with_user_id" UUID NOT NULL,
    "can_edit" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_shares_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_family_audit_events_family_id" ON "family_audit_events"("family_id");

-- CreateIndex
CREATE INDEX "idx_membership_restorations_family_user" ON "membership_restorations"("family_id", "user_id");

-- CreateIndex
CREATE INDEX "idx_document_shares_user" ON "document_shares"("shared_with_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "document_shares_document_id_shared_with_user_id_key" ON "document_shares"("document_id", "shared_with_user_id");

-- CreateIndex
CREATE INDEX "idx_asset_shares_user" ON "asset_shares"("shared_with_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_shares_asset_id_shared_with_user_id_key" ON "asset_shares"("asset_id", "shared_with_user_id");

-- CreateIndex
CREATE INDEX "idx_documents_asset_id" ON "documents"("asset_id");

-- CreateIndex
CREATE INDEX "idx_documents_family_creator" ON "documents"("family_id", "created_by_user_id");

-- CreateIndex
CREATE INDEX "idx_financial_assets_family_creator" ON "financial_assets"("family_id", "created_by_user_id");

-- AddForeignKey
ALTER TABLE "family_audit_events" ADD CONSTRAINT "family_audit_events_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "membership_restorations" ADD CONSTRAINT "membership_restorations_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "membership_restorations" ADD CONSTRAINT "membership_restorations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "financial_assets" ADD CONSTRAINT "financial_assets_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "financial_assets"("id") ON DELETE SET NULL ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "document_shares" ADD CONSTRAINT "document_shares_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "document_shares" ADD CONSTRAINT "document_shares_shared_with_user_id_fkey" FOREIGN KEY ("shared_with_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "asset_shares" ADD CONSTRAINT "asset_shares_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "financial_assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "asset_shares" ADD CONSTRAINT "asset_shares_shared_with_user_id_fkey" FOREIGN KEY ("shared_with_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- Prisma cannot declare a partial unique index. This is the live definition.
CREATE UNIQUE INDEX "uq_family_memberships_one_owner" ON "family_memberships"("family_id") WHERE (role = 'OWNER'::family_role);
