-- CreateTable
CREATE TABLE "register_otps" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "email" VARCHAR(255),
    "mobile" VARCHAR(20),
    "full_name" VARCHAR(200) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "code_hash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "consumed_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "register_otps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_login_tokens" (
    "id" UUID NOT NULL DEFAULT uuid_generate_v4(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(6) NOT NULL,
    "revoked_at" TIMESTAMP(6),
    "created_at" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_login_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_register_otps_email" ON "register_otps"("email");

-- CreateIndex
CREATE INDEX "idx_register_otps_mobile" ON "register_otps"("mobile");

-- CreateIndex
CREATE INDEX "idx_device_login_tokens_user_id" ON "device_login_tokens"("user_id");

-- CreateIndex
CREATE INDEX "idx_device_login_tokens_token_hash" ON "device_login_tokens"("token_hash");

-- AddForeignKey
ALTER TABLE "device_login_tokens" ADD CONSTRAINT "device_login_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
