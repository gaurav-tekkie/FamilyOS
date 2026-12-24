-- Persist logout and password-reset invalidation across process restarts.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "session_epoch" INTEGER NOT NULL DEFAULT 0;
