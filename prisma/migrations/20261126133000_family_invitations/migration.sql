CREATE TABLE "family_invitations" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "family_id" UUID NOT NULL,
    "invited_by_user_id" UUID NOT NULL,
    "token" TEXT NOT NULL,
    "role" "family_role" NOT NULL DEFAULT 'MEMBER',
    "expires_at" TIMESTAMP(6) NOT NULL,
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "family_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "family_invitations_token_key" ON "family_invitations"("token");

CREATE INDEX "family_invitations_family_id_idx" ON "family_invitations"("family_id");

ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_family_id_fkey" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_invited_by_user_id_fkey" FOREIGN KEY ("invited_by_user_id") REFERENCES "users"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
