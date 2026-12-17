-- Rollback:
-- DROP INDEX IF EXISTS idx_financial_assets_origin;
-- DROP INDEX IF EXISTS idx_documents_origin;
-- DROP INDEX IF EXISTS idx_confidential_instructions_origin;
-- ALTER TABLE financial_assets DROP COLUMN IF EXISTS origin_family_id;
-- ALTER TABLE documents DROP COLUMN IF EXISTS origin_family_id;
-- ALTER TABLE confidential_instructions DROP COLUMN IF EXISTS origin_family_id;

ALTER TABLE financial_assets
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

ALTER TABLE documents
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

ALTER TABLE confidential_instructions
  ADD COLUMN IF NOT EXISTS origin_family_id uuid REFERENCES families(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_financial_assets_origin ON financial_assets (origin_family_id);
CREATE INDEX IF NOT EXISTS idx_documents_origin ON documents (origin_family_id);
CREATE INDEX IF NOT EXISTS idx_confidential_instructions_origin ON confidential_instructions (origin_family_id);
