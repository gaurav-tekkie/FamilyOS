-- Server-managed biometric enrollments. One active device-login credential per enrollment.
CREATE TABLE IF NOT EXISTS "device_login_enrollments" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "revoked_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "device_login_enrollments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "idx_device_login_enrollments_user_id" ON "device_login_enrollments"("user_id");
CREATE INDEX IF NOT EXISTS "idx_device_login_enrollments_secret_hash" ON "device_login_enrollments"("secret_hash");

DO $$ BEGIN
  ALTER TABLE "device_login_enrollments"
    ADD CONSTRAINT "device_login_enrollments_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "device_login_tokens" ADD COLUMN IF NOT EXISTS "enrollment_id" UUID;

CREATE INDEX IF NOT EXISTS "idx_device_login_tokens_enrollment_id" ON "device_login_tokens"("enrollment_id");

DO $$ BEGIN
  ALTER TABLE "device_login_tokens"
    ADD CONSTRAINT "device_login_tokens_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "device_login_enrollments"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Controlled reset: credentials issued before enrollment identity cannot be tied to a device.
UPDATE "device_login_tokens"
SET "revoked_at" = CURRENT_TIMESTAMP
WHERE "revoked_at" IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "idx_device_login_tokens_one_active_enrollment"
  ON "device_login_tokens"("enrollment_id")
  WHERE "revoked_at" IS NULL AND "enrollment_id" IS NOT NULL;
