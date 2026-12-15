-- Enforce blueprint ownership rules:
-- every document and account has a creator, and a household has one Owner.
-- Does not drop or alter can_edit, access_scope, confidentiality_level,
-- is_shared_with_family, or family_accessible.
--
-- Safe to run more than once.
-- The data changes below are the same statements as backfill.sql.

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

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM documents WHERE created_by_user_id IS NULL) THEN
    RAISE EXCEPTION 'documents.created_by_user_id still has empty creators';
  END IF;
  IF EXISTS (SELECT 1 FROM financial_assets WHERE created_by_user_id IS NULL) THEN
    RAISE EXCEPTION 'financial_assets.created_by_user_id still has empty creators';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM family_memberships
    WHERE role = 'OWNER'
    GROUP BY family_id
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'a household already has more than one Owner';
  END IF;
END $$;

ALTER TABLE documents
  ALTER COLUMN created_by_user_id SET NOT NULL;

ALTER TABLE financial_assets
  ALTER COLUMN created_by_user_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_documents_family_creator
  ON documents (family_id, created_by_user_id);

CREATE INDEX IF NOT EXISTS idx_financial_assets_family_creator
  ON financial_assets (family_id, created_by_user_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner
  ON family_memberships (family_id)
  WHERE role = 'OWNER';
