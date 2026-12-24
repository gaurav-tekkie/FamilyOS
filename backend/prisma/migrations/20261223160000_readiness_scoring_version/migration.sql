-- Additive readiness scoring metadata. Existing scores stay version 1 and are not recalculated.
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "scoring_version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "assessment_complete" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "partial_score" DECIMAL(5,2);
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "dimension_status" JSONB;
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "coverage" JSONB;
ALTER TABLE "readiness_assessment" ADD COLUMN IF NOT EXISTS "critical_gaps" JSONB;

ALTER TABLE "readiness_score_history" ADD COLUMN IF NOT EXISTS "scoring_version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "readiness_score_history" ADD COLUMN IF NOT EXISTS "assessment_complete" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "readiness_score_history" ALTER COLUMN "overall_score" DROP NOT NULL;
ALTER TABLE "readiness_score_history" ALTER COLUMN "visibility_score" DROP NOT NULL;
ALTER TABLE "readiness_score_history" ALTER COLUMN "family_access_score" DROP NOT NULL;
ALTER TABLE "readiness_score_history" ALTER COLUMN "documentation_score" DROP NOT NULL;
ALTER TABLE "readiness_score_history" ALTER COLUMN "continuity_score" DROP NOT NULL;
ALTER TABLE "readiness_score_history" ALTER COLUMN "financial_hygiene_score" DROP NOT NULL;
