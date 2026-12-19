ALTER TABLE "legacy_release_rules" ADD COLUMN "owner_user_id" UUID;

UPDATE "legacy_release_rules" AS rule
SET "owner_user_id" = membership."user_id"
FROM "family_memberships" AS membership
WHERE membership."family_id" = rule."family_id"
  AND membership."role" = 'OWNER';

DELETE FROM "legacy_release_rules" WHERE "owner_user_id" IS NULL;

ALTER TABLE "legacy_release_rules" ALTER COLUMN "owner_user_id" SET NOT NULL;

DROP INDEX "uq_legacy_release_rules_family";

CREATE UNIQUE INDEX "legacy_release_rules_family_id_owner_user_id_key" ON "legacy_release_rules"("family_id", "owner_user_id");

ALTER TABLE "legacy_release_rules" ADD CONSTRAINT "legacy_release_rules_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

CREATE TABLE "legacy_plan_helpers" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_plan_helpers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "legacy_plan_helpers_family_id_owner_user_id_member_id_key" ON "legacy_plan_helpers"("family_id", "owner_user_id", "member_id");
CREATE INDEX "idx_legacy_plan_helpers_owner" ON "legacy_plan_helpers"("family_id", "owner_user_id");

ALTER TABLE "legacy_plan_helpers" ADD CONSTRAINT "legacy_plan_helpers_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_plan_helpers" ADD CONSTRAINT "legacy_plan_helpers_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_plan_helpers" ADD CONSTRAINT "legacy_plan_helpers_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "family_members"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

INSERT INTO "legacy_plan_helpers" ("family_id", "owner_user_id", "member_id")
SELECT member."family_id", rule."owner_user_id", member."id"
FROM "family_members" AS member
JOIN "legacy_release_rules" AS rule ON rule."family_id" = member."family_id"
WHERE member."is_executor" = true
  AND member."is_deleted" = false
  AND member."user_id" IS NOT NULL
  AND member."user_id" <> rule."owner_user_id"
ON CONFLICT ("family_id", "owner_user_id", "member_id") DO NOTHING;
