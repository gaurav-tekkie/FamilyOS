# Database migration strategy, current

This successor updates the inventory in `docs/database-migration-strategy.md`. The earlier repair notes stay in that file.

Prisma 6.19.3 and `backend/prisma/schema.prisma` are the source of truth. Apply changes with a new folder under `backend/prisma/migrations`. Do not use `prisma db push` on the live database. Do not edit a migration after it has been applied.

## Current inventory

1. `20261124175533_init`
2. `20261126123000_password_reset_tokens`
3. `20261126133000_family_invitations`
4. `20261129181500_add_query_indexes`
5. `20261216203000_record_origin`
6. `20261216224500_vault_membership_and_owner`
7. `20261217194500_legacy_verification`
8. `20261218143000_legacy_contact_attempts`
9. `20261218223000_legacy_plan_setup`
10. `20261219141000_legacy_visibility_independent`
11. `20261219234000_legacy_personal_plans`
12. `20261221130000_register_otp_and_device_login`
13. `20261222182000_password_reset_attempts`
14. `20261223140000_archive_expiry`
15. `20261223160000_readiness_scoring_version`
16. `20261223170000_finding_archive`
17. `20261224120000_emergency_mode_fields`

A fresh database runs `npx prisma migrate deploy` from `backend` and then `npx prisma migrate status`.

## Development and test databases

- Development uses `familyos`.
- Integration tests rewrite `DATABASE_URL` to `familyos_test` in `backend/src/test/preload.ts` and apply the same migrations with `prisma migrate deploy`.
- The earlier `familyos_test` history was repaired so tests no longer use `db push`. A leftover rolled-back ledger row for `20261217194500_legacy_verification` can remain beside the successful row. `migrate status` currently reports the test database up to date.

## Backup and verification

Take a PostgreSQL dump before a ledger or structure change. After deploy, confirm migration status and that a schema diff against `schema.prisma` is empty. Do not reset either database to repair history.
