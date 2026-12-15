-- Fill created_by_user_id where it was never stored.
-- This does not change a creator that is already set.
-- Run before migration.sql, or run migration.sql alone. It includes this backfill.
--
-- Documents use the uploader. That is the existing fallback when the creator column is empty.
-- Accounts and policies use the linked member's account when one exists.
-- Rows that still have no person use the household Owner. Each of those households has one Owner.
-- A missing creator is not assigned to anyone else.

CREATE TABLE IF NOT EXISTS owner_creator_backfill_log (
  table_name text NOT NULL,
  row_id uuid NOT NULL,
  filled_user_id uuid NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (table_name, row_id)
);

INSERT INTO owner_creator_backfill_log (table_name, row_id, filled_user_id)
SELECT 'documents', id, uploaded_by
FROM documents
WHERE created_by_user_id IS NULL
  AND uploaded_by IS NOT NULL
ON CONFLICT (table_name, row_id) DO NOTHING;

UPDATE documents AS document
SET created_by_user_id = log.filled_user_id
FROM owner_creator_backfill_log AS log
WHERE log.table_name = 'documents'
  AND log.row_id = document.id
  AND document.created_by_user_id IS NULL;

INSERT INTO owner_creator_backfill_log (table_name, row_id, filled_user_id)
SELECT 'financial_assets', asset.id, member.user_id
FROM financial_assets AS asset
JOIN family_members AS member ON member.id = asset.owner_member_id
WHERE asset.created_by_user_id IS NULL
  AND member.user_id IS NOT NULL
ON CONFLICT (table_name, row_id) DO NOTHING;

UPDATE financial_assets AS asset
SET created_by_user_id = log.filled_user_id
FROM owner_creator_backfill_log AS log
WHERE log.table_name = 'financial_assets'
  AND log.row_id = asset.id
  AND asset.created_by_user_id IS NULL;

INSERT INTO owner_creator_backfill_log (table_name, row_id, filled_user_id)
SELECT 'financial_assets', asset.id, owner_membership.user_id
FROM financial_assets AS asset
JOIN family_memberships AS owner_membership
  ON owner_membership.family_id = asset.family_id
 AND owner_membership.role = 'OWNER'
WHERE asset.created_by_user_id IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM owner_creator_backfill_log AS log
    WHERE log.table_name = 'financial_assets'
      AND log.row_id = asset.id
  )
ON CONFLICT (table_name, row_id) DO NOTHING;

UPDATE financial_assets AS asset
SET created_by_user_id = log.filled_user_id
FROM owner_creator_backfill_log AS log
WHERE log.table_name = 'financial_assets'
  AND log.row_id = asset.id
  AND asset.created_by_user_id IS NULL;
