-- CreateEnum
CREATE TYPE "legacy_verification_state" AS ENUM ('GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'RELEASED', 'CANCELLED', 'EXPIRED', 'ON_HOLD');

-- CreateEnum
CREATE TYPE "legacy_subject_type" AS ENUM ('DOCUMENT', 'ASSET', 'CONFIDENTIAL');

-- CreateEnum
CREATE TYPE "legacy_request_status" AS ENUM ('PENDING', 'APPROVED', 'DISPUTED', 'EXPIRED', 'INVALIDATED');

-- AlterTable
ALTER TABLE "legacy_release_rules" ADD COLUMN "last_owner_check_in_at" TIMESTAMP(6);

UPDATE "legacy_release_rules" AS rule
SET "last_owner_check_in_at" = COALESCE(family."last_check_in_at", rule."created_at")
FROM "families" AS family
WHERE family."id" = rule."family_id"
  AND rule."last_owner_check_in_at" IS NULL;

UPDATE "legacy_release_rules"
SET "last_owner_check_in_at" = "created_at"
WHERE "last_owner_check_in_at" IS NULL;

ALTER TABLE "legacy_release_rules" ALTER COLUMN "last_owner_check_in_at" SET NOT NULL;
ALTER TABLE "legacy_release_rules" ALTER COLUMN "last_owner_check_in_at" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateTable
CREATE TABLE "legacy_verification_cases" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "rule_id" UUID NOT NULL,
    "state" "legacy_verification_state" NOT NULL,
    "check_in_snapshot" TIMESTAMP(6) NOT NULL,
    "overdue_at" TIMESTAMP(6) NOT NULL,
    "grace_ends_at" TIMESTAMP(6) NOT NULL,
    "final_notice_ends_at" TIMESTAMP(6),
    "required_approvals" INTEGER NOT NULL,
    "hold_reason" VARCHAR(200),
    "released_at" TIMESTAMP(6),
    "cancelled_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_verification_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_verification_requests" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "case_id" UUID NOT NULL,
    "helper_member_id" UUID NOT NULL,
    "helper_user_id" UUID NOT NULL,
    "status" "legacy_request_status" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(6) NOT NULL,
    "responded_at" TIMESTAMP(6),
    "authenticated_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_verification_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_item_recipients" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "subject_type" "legacy_subject_type" NOT NULL,
    "subject_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_item_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_case_items" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "case_id" UUID NOT NULL,
    "subject_type" "legacy_subject_type" NOT NULL,
    "subject_id" UUID NOT NULL,
    "recipient_member_id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_case_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_release_grants" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "case_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "subject_type" "legacy_subject_type" NOT NULL,
    "subject_id" UUID NOT NULL,
    "recipient_member_id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "granted_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(6),
    CONSTRAINT "legacy_release_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_release_events" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "case_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_type" VARCHAR(80) NOT NULL,
    "message" VARCHAR(300) NOT NULL,
    "dedupe_key" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_release_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_legacy_verification_cases_family_state" ON "legacy_verification_cases"("family_id", "state");
CREATE INDEX "idx_legacy_verification_cases_rule" ON "legacy_verification_cases"("rule_id", "created_at");
CREATE UNIQUE INDEX "uq_legacy_verification_one_open_case" ON "legacy_verification_cases"("rule_id") WHERE "state" IN ('GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'ON_HOLD');
CREATE UNIQUE INDEX "legacy_verification_requests_case_id_helper_user_id_key" ON "legacy_verification_requests"("case_id", "helper_user_id");
CREATE INDEX "idx_legacy_verification_requests_helper" ON "legacy_verification_requests"("helper_user_id");
CREATE UNIQUE INDEX "legacy_item_recipients_subject_type_subject_id_member_id_key" ON "legacy_item_recipients"("subject_type", "subject_id", "member_id");
CREATE INDEX "idx_legacy_item_recipients_family" ON "legacy_item_recipients"("family_id");
CREATE UNIQUE INDEX "legacy_case_items_case_id_subject_type_subject_id_recipient_user_id_key" ON "legacy_case_items"("case_id", "subject_type", "subject_id", "recipient_user_id");
CREATE UNIQUE INDEX "legacy_release_grants_case_id_subject_type_subject_id_recipient_user_id_key" ON "legacy_release_grants"("case_id", "subject_type", "subject_id", "recipient_user_id");
CREATE INDEX "idx_legacy_release_grants_recipient" ON "legacy_release_grants"("recipient_user_id", "family_id");
CREATE UNIQUE INDEX "legacy_release_events_dedupe_key_key" ON "legacy_release_events"("dedupe_key");
CREATE INDEX "idx_legacy_release_events_case" ON "legacy_release_events"("case_id");

-- AddForeignKey
ALTER TABLE "legacy_verification_cases" ADD CONSTRAINT "legacy_verification_cases_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_verification_cases" ADD CONSTRAINT "legacy_verification_cases_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "legacy_release_rules"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_verification_requests" ADD CONSTRAINT "legacy_verification_requests_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_verification_requests" ADD CONSTRAINT "legacy_verification_requests_helper_member_id_fkey" FOREIGN KEY ("helper_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "legacy_verification_requests" ADD CONSTRAINT "legacy_verification_requests_helper_user_id_fkey" FOREIGN KEY ("helper_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "legacy_item_recipients" ADD CONSTRAINT "legacy_item_recipients_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_item_recipients" ADD CONSTRAINT "legacy_item_recipients_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_case_items" ADD CONSTRAINT "legacy_case_items_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_case_items" ADD CONSTRAINT "legacy_case_items_recipient_member_id_fkey" FOREIGN KEY ("recipient_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "legacy_release_grants" ADD CONSTRAINT "legacy_release_grants_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_release_grants" ADD CONSTRAINT "legacy_release_grants_recipient_member_id_fkey" FOREIGN KEY ("recipient_member_id") REFERENCES "family_members"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "legacy_release_grants" ADD CONSTRAINT "legacy_release_grants_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "legacy_release_events" ADD CONSTRAINT "legacy_release_events_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_release_events" ADD CONSTRAINT "legacy_release_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
