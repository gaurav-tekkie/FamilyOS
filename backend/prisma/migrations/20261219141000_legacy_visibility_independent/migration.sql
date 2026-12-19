-- Records prepared for Legacy used to be rewritten from PRIVATE to LEGACY.
-- Everyday visibility is now independent of Legacy recipients, and the old
-- rewrite only ever started from PRIVATE.
UPDATE "documents"
SET "visibility" = 'PRIVATE',
    "is_shared_with_family" = false
WHERE "visibility" = 'LEGACY';

UPDATE "financial_assets"
SET "visibility" = 'PRIVATE',
    "family_accessible" = false
WHERE "visibility" = 'LEGACY';
