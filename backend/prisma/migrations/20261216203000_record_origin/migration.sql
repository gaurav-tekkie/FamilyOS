-- Origin household and the creator backfill log.
-- These objects were already applied on the live database through
-- prisma/sql/record-origin.sql and prisma/sql/owner-enforcement/migration.sql.
-- Each statement is idempotent so an existing database is left unchanged.

ALTER TABLE financial_assets
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

ALTER TABLE confidential_instructions
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_financial_assets_origin ON financial_assets (origin_family_id);
CREATE INDEX IF NOT EXISTS idx_documents_origin ON documents (origin_family_id);
CREATE INDEX IF NOT EXISTS idx_confidential_instructions_origin ON confidential_instructions (origin_family_id);

CREATE TABLE IF NOT EXISTS owner_creator_backfill_log (
  table_name text NOT NULL,
  row_id uuid NOT NULL,
  filled_user_id uuid NOT NULL,
  applied_at timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT owner_creator_backfill_log_pkey PRIMARY KEY (table_name, row_id)
);
