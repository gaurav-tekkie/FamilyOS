-- CreateEnum
CREATE TYPE "legacy_contact_status" AS ENUM ('UNCONFIRMED', 'DELIVERED', 'FAILED');

-- CreateTable
CREATE TABLE "legacy_notification_attempts" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "case_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "purpose" VARCHAR(40) NOT NULL,
    "channel" VARCHAR(20) NOT NULL,
    "status" "legacy_contact_status" NOT NULL DEFAULT 'UNCONFIRMED',
    "failure_reason" VARCHAR(200),
    "notification_id" UUID,
    "attempt_number" INTEGER NOT NULL,
    "attempted_at" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_notification_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_legacy_notification_attempts_case_purpose" ON "legacy_notification_attempts"("case_id", "purpose", "status");

-- AddForeignKey
ALTER TABLE "legacy_notification_attempts" ADD CONSTRAINT "legacy_notification_attempts_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
