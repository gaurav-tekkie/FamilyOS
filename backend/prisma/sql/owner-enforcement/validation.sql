-- Expect zero rows from each of these checks after migration.sql.

SELECT 'documents_missing_creator' AS check_name, COUNT(*) AS row_count
FROM documents
WHERE created_by_user_id IS NULL

UNION ALL

SELECT 'assets_missing_creator', COUNT(*)
FROM financial_assets
WHERE created_by_user_id IS NULL

UNION ALL

SELECT 'households_with_multiple_owners', COUNT(*)
FROM (
  SELECT family_id
  FROM family_memberships
  WHERE role = 'OWNER'
  GROUP BY family_id
  HAVING COUNT(*) > 1
) AS extra_owners;

SELECT table_name, column_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('documents', 'financial_assets')
  AND column_name = 'created_by_user_id'
ORDER BY table_name;

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND indexname IN (
    'idx_documents_family_creator',
    'idx_financial_assets_family_creator',
    'uq_family_memberships_one_owner'
  )
ORDER BY indexname;
