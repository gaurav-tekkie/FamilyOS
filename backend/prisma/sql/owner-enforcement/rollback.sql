-- Removes the ownership constraints and indexes added by migration.sql.
-- Restores creators only for rows this backfill filled, using owner_creator_backfill_log.
-- Does not restore or remove can_edit, access_scope, confidentiality_level,
-- is_shared_with_family, or family_accessible.

DROP INDEX IF EXISTS uq_family_memberships_one_owner;
DROP INDEX IF EXISTS idx_documents_family_creator;
DROP INDEX IF EXISTS idx_financial_assets_family_creator;

ALTER TABLE documents
  ALTER COLUMN created_by_user_id DROP NOT NULL;

ALTER TABLE financial_assets
  ALTER COLUMN created_by_user_id DROP NOT NULL;

UPDATE documents AS document
SET created_by_user_id = NULL
FROM owner_creator_backfill_log AS log
WHERE log.table_name = 'documents'
  AND log.row_id = document.id
  AND document.created_by_user_id = log.filled_user_id;

UPDATE financial_assets AS asset
SET created_by_user_id = NULL
FROM owner_creator_backfill_log AS log
WHERE log.table_name = 'financial_assets'
  AND log.row_id = asset.id
  AND asset.created_by_user_id = log.filled_user_id;

DROP TABLE IF EXISTS owner_creator_backfill_log;
