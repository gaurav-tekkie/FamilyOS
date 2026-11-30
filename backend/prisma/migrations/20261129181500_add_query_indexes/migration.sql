-- CreateIndex
CREATE INDEX "idx_family_memberships_user_id" ON "family_memberships"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_token" ON "refresh_tokens"("token");

-- CreateIndex
CREATE INDEX "idx_password_reset_tokens_token_hash" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_family_instructions_family_id" ON "family_instructions"("family_id");

-- CreateIndex
CREATE INDEX "idx_confidential_instructions_family_id" ON "confidential_instructions"("family_id");

-- CreateIndex
CREATE INDEX "idx_emergency_contacts_family_id" ON "emergency_contacts"("family_id");
