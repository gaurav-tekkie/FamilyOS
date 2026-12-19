-- CreateTable
CREATE TABLE "legacy_plan_setups" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "current_step" INTEGER NOT NULL DEFAULT 1,
    "selected_items" JSONB NOT NULL DEFAULT '[]',
    "confirmed_at" TIMESTAMP(6),
    "updated_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_plan_setups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legacy_item_exclusions" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "subject_type" "legacy_subject_type" NOT NULL,
    "subject_id" UUID NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "legacy_item_exclusions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "legacy_plan_setups_family_id_owner_user_id_key" ON "legacy_plan_setups"("family_id", "owner_user_id");
CREATE UNIQUE INDEX "legacy_item_exclusions_owner_user_id_subject_type_subject_id_key" ON "legacy_item_exclusions"("owner_user_id", "subject_type", "subject_id");
CREATE INDEX "idx_legacy_item_exclusions_family" ON "legacy_item_exclusions"("family_id");

-- AddForeignKey
ALTER TABLE "legacy_plan_setups" ADD CONSTRAINT "legacy_plan_setups_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_plan_setups" ADD CONSTRAINT "legacy_plan_setups_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_item_exclusions" ADD CONSTRAINT "legacy_item_exclusions_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "legacy_item_exclusions" ADD CONSTRAINT "legacy_item_exclusions_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
