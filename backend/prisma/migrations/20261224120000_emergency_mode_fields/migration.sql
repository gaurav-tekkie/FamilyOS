-- Additive emergency and insurance fields. Existing rows stay valid with null values.
ALTER TABLE "emergency_contacts" ADD COLUMN IF NOT EXISTS "contact_type" VARCHAR(20);
ALTER TABLE "emergency_contacts" ADD COLUMN IF NOT EXISTS "address" VARCHAR(255);
ALTER TABLE "financial_assets" ADD COLUMN IF NOT EXISTS "policy_number" VARCHAR(80);
ALTER TABLE "financial_assets" ADD COLUMN IF NOT EXISTS "helpline" VARCHAR(30);
