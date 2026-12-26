-- CreateEnum
CREATE TYPE "legacy_dispute_correction_status" AS ENUM ('MISTAKE_REPORTED', 'UNDER_REVIEW', 'MISTAKE_ACKNOWLEDGED', 'CONCERN_UNRESOLVED', 'REVIEW_CLOSED');

-- CreateTable
CREATE TABLE "legacy_dispute_corrections" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "case_id" UUID NOT NULL,
    "request_id" UUID NOT NULL,
    "helper_user_id" UUID NOT NULL,
    "disputed_at" TIMESTAMP(6) NOT NULL,
    "reported_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "legacy_dispute_correction_status" NOT NULL DEFAULT 'MISTAKE_REPORTED',
    "reviewer_user_id" UUID,
    "reviewed_at" TIMESTAMP(6),
    "review_outcome" VARCHAR(80),
    "resolution_reason" VARCHAR(300),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "legacy_dispute_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "legacy_dispute_corrections_request_id_key" ON "legacy_dispute_corrections"("request_id");

-- CreateIndex
CREATE INDEX "idx_legacy_dispute_corrections_family" ON "legacy_dispute_corrections"("family_id");

-- CreateIndex
CREATE INDEX "idx_legacy_dispute_corrections_case" ON "legacy_dispute_corrections"("case_id");

-- CreateIndex
CREATE INDEX "idx_legacy_dispute_corrections_helper" ON "legacy_dispute_corrections"("helper_user_id");

-- AddForeignKey
ALTER TABLE "legacy_dispute_corrections" ADD CONSTRAINT "legacy_dispute_corrections_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "legacy_dispute_corrections" ADD CONSTRAINT "legacy_dispute_corrections_case_id_fkey" FOREIGN KEY ("case_id") REFERENCES "legacy_verification_cases"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "legacy_dispute_corrections" ADD CONSTRAINT "legacy_dispute_corrections_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "legacy_verification_requests"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "legacy_dispute_corrections" ADD CONSTRAINT "legacy_dispute_corrections_helper_user_id_fkey" FOREIGN KEY ("helper_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "legacy_dispute_corrections" ADD CONSTRAINT "legacy_dispute_corrections_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
