-- Stores revoked access-token ids so one device can sign out without ending other devices.
CREATE TABLE IF NOT EXISTS "revoked_access_tokens" (
    "token_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    CONSTRAINT "revoked_access_tokens_pkey" PRIMARY KEY ("token_id")
);

CREATE INDEX IF NOT EXISTS "idx_revoked_access_tokens_expires_at" ON "revoked_access_tokens"("expires_at");

DO $$ BEGIN
  ALTER TABLE "revoked_access_tokens"
    ADD CONSTRAINT "revoked_access_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
