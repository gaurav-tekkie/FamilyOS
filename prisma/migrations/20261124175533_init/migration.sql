-- uuid_generate_v4() is provided by uuid-ossp. Prisma cannot declare extensions.
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- CreateEnum
CREATE TYPE "confidential_instruction_action" AS ENUM ('CREATED', 'UPDATED', 'VIEWED', 'RELEASED', 'DELETED');

-- CreateEnum
CREATE TYPE "document_category" AS ENUM ('INSURANCE', 'PROPERTY', 'IDENTITY', 'BANKING', 'LEGAL', 'VEHICLE', 'MEDICAL', 'EDUCATION', 'OTHER');

-- CreateEnum
CREATE TYPE "access_scope_type" AS ENUM ('SPECIFIC_MEMBER', 'EXECUTORS', 'BENEFICIARIES', 'ALL_ADULTS', 'FAMILY');

-- CreateEnum
CREATE TYPE "instruction_category" AS ENUM ('EMERGENCY', 'BANKING', 'INVESTMENTS', 'INSURANCE', 'PROPERTY', 'LEGAL', 'FAMILY', 'LEGACY', 'OTHER');

-- CreateEnum
CREATE TYPE "release_trigger_type" AS ENUM ('MANUAL', 'INACTIVITY', 'DEATH_VERIFIED', 'DUAL_APPROVAL', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "release_rule_status" AS ENUM ('ACTIVE', 'PAUSED', 'DISABLED');

-- CreateEnum
CREATE TYPE "confidentiality_level" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "relationship_type" AS ENUM ('SELF', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER');

-- CreateEnum
CREATE TYPE "finding_severity" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "finding_status" AS ENUM ('OPEN', 'RESOLVED');

-- CreateEnum
CREATE TYPE "asset_type" AS ENUM ('BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY', 'GOLD', 'DOCUMENT', 'EMERGENCY_INFO', 'OTHER');

-- CreateEnum
CREATE TYPE "asset_status" AS ENUM ('ACTIVE', 'INACTIVE', 'EXPIRED');

-- CreateEnum
CREATE TYPE "family_role" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'VIEWER');

-- CreateEnum
CREATE TYPE "finding_category" AS ENUM ('VISIBILITY', 'ACCESS', 'DOCUMENTATION', 'CONTINUITY', 'EMERGENCY', 'INSURANCE', 'NOMINEE', 'OTHER');

-- CreateEnum
CREATE TYPE "notification_type" AS ENUM ('READINESS', 'RENEWAL', 'DOCUMENT', 'EMERGENCY', 'ACCESS', 'SYSTEM');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "email" VARCHAR(255),
    "mobile" VARCHAR(20),
    "full_name" VARCHAR(200) NOT NULL,
    "password_hash" VARCHAR(255),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "families" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_name" VARCHAR(200) NOT NULL,
    "last_check_in_at" TIMESTAMP(6),
    "inactivity_threshold_days" INTEGER DEFAULT 180,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "families_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_memberships" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "family_role" NOT NULL,
    "joined_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_members" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "user_id" UUID,
    "full_name" VARCHAR(200) NOT NULL,
    "nickname" VARCHAR(100),
    "mobile" VARCHAR(20),
    "email" VARCHAR(255),
    "relationship" "relationship_type" NOT NULL,
    "date_of_birth" DATE,
    "photo_url" TEXT,
    "is_primary_financial_manager" BOOLEAN NOT NULL DEFAULT false,
    "is_executor" BOOLEAN NOT NULL DEFAULT false,
    "is_guardian" BOOLEAN NOT NULL DEFAULT false,
    "is_emergency_contact" BOOLEAN NOT NULL DEFAULT false,
    "access_level" SMALLINT NOT NULL DEFAULT 0,
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "profile_completion_pct" DECIMAL(5,2) DEFAULT 0,
    "last_reviewed_at" TIMESTAMP(6),
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_assets" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "owner_member_id" UUID,
    "asset_type" "asset_type" NOT NULL,
    "asset_name" VARCHAR(255) NOT NULL,
    "institution_name" VARCHAR(255),
    "asset_status" "asset_status" DEFAULT 'ACTIVE',
    "estimated_value" DECIMAL(18,2),
    "maturity_date" DATE,
    "renewal_date" DATE,
    "document_available" BOOLEAN DEFAULT false,
    "family_accessible" BOOLEAN DEFAULT false,
    "notes" TEXT,
    "last_reviewed_at" TIMESTAMP(6),
    "is_deleted" BOOLEAN DEFAULT false,
    "is_critical" BOOLEAN DEFAULT false,
    "completeness_percentage" DECIMAL(5,2) DEFAULT 0,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "financial_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_nominees" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "asset_id" UUID NOT NULL,
    "nominee_member_id" UUID,
    "nominee_name" VARCHAR(200),
    "relationship" "relationship_type",
    "percentage_share" DECIMAL(5,2),
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_nominees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "family_instructions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "created_by" UUID NOT NULL,
    "category" "instruction_category" NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "instruction_text" TEXT NOT NULL,
    "priority_order" INTEGER DEFAULT 1,
    "is_active" BOOLEAN DEFAULT true,
    "is_deleted" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_instructions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "owner_member_id" UUID,
    "uploaded_by" UUID,
    "document_type" "document_category",
    "file_name" VARCHAR(500) NOT NULL,
    "original_file_name" VARCHAR(500) NOT NULL,
    "storage_url" TEXT NOT NULL,
    "mime_type" VARCHAR(100),
    "file_size_bytes" BIGINT,
    "expiry_date" DATE,
    "is_shared_with_family" BOOLEAN DEFAULT false,
    "is_deleted" BOOLEAN DEFAULT false,
    "last_reviewed_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "uploaded_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "emergency_contacts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "family_member_id" UUID,
    "contact_name" VARCHAR(200),
    "phone" VARCHAR(20),
    "email" VARCHAR(255),
    "priority_order" INTEGER,
    "is_external" BOOLEAN DEFAULT false,
    "is_deleted" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "emergency_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "readiness_assessment" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "overall_score" DECIMAL(5,2),
    "visibility_score" DECIMAL(5,2),
    "family_access_score" DECIMAL(5,2),
    "documentation_score" DECIMAL(5,2),
    "continuity_score" DECIMAL(5,2),
    "financial_hygiene_score" DECIMAL(5,2),
    "calculated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "readiness_assessment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "readiness_findings" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "severity" "finding_severity" NOT NULL,
    "status" "finding_status" NOT NULL DEFAULT 'OPEN',
    "category" "finding_category" NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "finding" TEXT NOT NULL,
    "recommendation" TEXT,
    "related_entity_type" VARCHAR(50),
    "related_entity_id" UUID,
    "is_action_required" BOOLEAN DEFAULT true,
    "is_deleted" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(6),

    CONSTRAINT "readiness_findings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "user_id" UUID,
    "notification_type" "notification_type" NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "related_entity_type" VARCHAR(50),
    "related_entity_id" UUID,
    "is_read" BOOLEAN DEFAULT false,
    "is_deleted" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "onboarding_progress" (
    "family_id" UUID NOT NULL,
    "completed_percentage" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "onboarding_progress_pkey" PRIMARY KEY ("family_id")
);

-- CreateTable
CREATE TABLE "readiness_score_history" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "overall_score" DECIMAL(5,2) NOT NULL,
    "visibility_score" DECIMAL(5,2) NOT NULL,
    "family_access_score" DECIMAL(5,2) NOT NULL,
    "documentation_score" DECIMAL(5,2) NOT NULL,
    "continuity_score" DECIMAL(5,2) NOT NULL,
    "financial_hygiene_score" DECIMAL(5,2) NOT NULL,
    "calculated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "readiness_score_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "confidential_instructions" (
    "instruction_id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "instruction_title" VARCHAR(200) NOT NULL,
    "instruction_category" "instruction_category" NOT NULL,
    "instruction_text" TEXT NOT NULL,
    "confidentiality_level" "confidentiality_level" NOT NULL DEFAULT 'HIGH',
    "release_trigger" "release_trigger_type" NOT NULL,
    "release_after_days" INTEGER,
    "access_scope" "access_scope_type" NOT NULL DEFAULT 'FAMILY',
    "recipient_member_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_released" BOOLEAN NOT NULL DEFAULT false,
    "is_deleted" BOOLEAN NOT NULL DEFAULT false,
    "released_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confidential_instructions_pkey" PRIMARY KEY ("instruction_id")
);

-- CreateTable
CREATE TABLE "confidential_instruction_audit" (
    "audit_id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "instruction_id" UUID NOT NULL,
    "performed_by_user_id" UUID NOT NULL,
    "performed_for_member_id" UUID,
    "action_type" "confidential_instruction_action" NOT NULL,
    "action_comments" TEXT,
    "action_timestamp" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "confidential_instruction_audit_pkey" PRIMARY KEY ("audit_id")
);

-- CreateTable
CREATE TABLE "legacy_release_rules" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "inactivity_days" INTEGER,
    "required_approvals" INTEGER NOT NULL DEFAULT 0,
    "owner_release_enabled" BOOLEAN NOT NULL DEFAULT true,
    "status" "release_rule_status" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legacy_release_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "revoked" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMP(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_mobile_key" ON "users"("mobile");

-- CreateIndex
CREATE INDEX "idx_family_memberships_family_id" ON "family_memberships"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "family_memberships_family_id_user_id_key" ON "family_memberships"("family_id", "user_id");

-- CreateIndex
CREATE INDEX "idx_family_members_family_id" ON "family_members"("family_id");

-- CreateIndex
CREATE INDEX "idx_financial_assets_family_id" ON "financial_assets"("family_id");

-- CreateIndex
CREATE INDEX "idx_financial_assets_owner_member_id" ON "financial_assets"("owner_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_nominees_asset_id_nominee_member_id_key" ON "asset_nominees"("asset_id", "nominee_member_id");

-- CreateIndex
CREATE INDEX "idx_documents_family_id" ON "documents"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "readiness_assessment_family_id_key" ON "readiness_assessment"("family_id");

-- CreateIndex
CREATE INDEX "idx_readiness_findings_family_id" ON "readiness_findings"("family_id");

-- CreateIndex
CREATE INDEX "idx_notifications_family_id" ON "notifications"("family_id");

-- CreateIndex
CREATE INDEX "idx_readiness_score_history_family_id" ON "readiness_score_history"("family_id");

-- CreateIndex
CREATE INDEX "ix_cia_instruction" ON "confidential_instruction_audit"("instruction_id");

-- CreateIndex
CREATE INDEX "ix_cia_timestamp" ON "confidential_instruction_audit"("action_timestamp");

-- CreateIndex
CREATE INDEX "ix_cia_user" ON "confidential_instruction_audit"("performed_by_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_legacy_release_rules_family" ON "legacy_release_rules"("family_id");

-- AddForeignKey
ALTER TABLE "family_memberships" ADD CONSTRAINT "family_memberships_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "family_memberships" ADD CONSTRAINT "family_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "family_members" ADD CONSTRAINT "family_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "financial_assets" ADD CONSTRAINT "financial_assets_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "financial_assets" ADD CONSTRAINT "financial_assets_owner_member_id_fkey" FOREIGN KEY ("owner_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "asset_nominees" ADD CONSTRAINT "asset_nominees_asset_id_fkey" FOREIGN KEY ("asset_id") REFERENCES "financial_assets"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "asset_nominees" ADD CONSTRAINT "asset_nominees_nominee_member_id_fkey" FOREIGN KEY ("nominee_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "family_instructions" ADD CONSTRAINT "family_instructions_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "family_instructions" ADD CONSTRAINT "family_instructions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_owner_member_id_fkey" FOREIGN KEY ("owner_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "emergency_contacts" ADD CONSTRAINT "emergency_contacts_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "emergency_contacts" ADD CONSTRAINT "emergency_contacts_family_member_id_fkey" FOREIGN KEY ("family_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "readiness_assessment" ADD CONSTRAINT "readiness_assessment_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "readiness_findings" ADD CONSTRAINT "readiness_findings_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "onboarding_progress" ADD CONSTRAINT "onboarding_progress_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "readiness_score_history" ADD CONSTRAINT "readiness_score_history_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instructions" ADD CONSTRAINT "confidential_instructions_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instructions" ADD CONSTRAINT "confidential_instructions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instructions" ADD CONSTRAINT "confidential_instructions_recipient_member_id_fkey" FOREIGN KEY ("recipient_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instruction_audit" ADD CONSTRAINT "confidential_instruction_audit_instruction_id_fkey" FOREIGN KEY ("instruction_id") REFERENCES "confidential_instructions"("instruction_id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instruction_audit" ADD CONSTRAINT "confidential_instruction_audit_performed_by_user_id_fkey" FOREIGN KEY ("performed_by_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "confidential_instruction_audit" ADD CONSTRAINT "confidential_instruction_audit_performed_for_member_id_fkey" FOREIGN KEY ("performed_for_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "legacy_release_rules" ADD CONSTRAINT "legacy_release_rules_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
