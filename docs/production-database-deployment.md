# Family OS production database deployment

This guide is for the person hosting the Family OS backend. Prisma 6.19.3 remains the ORM. The schema is `backend/prisma/schema.prisma`. The migration history is `backend/prisma/migrations`.

Do not copy `familyos` or `familyos_test` into production. Those databases contain development and test data. A production database starts empty and receives only the committed migrations.

Do not use `prisma db push`. Do not use `prisma migrate reset`. Do not edit a migration after it has been applied. Do not run `backend/prisma/sql/extensions_and_checks.sql` as a deployment step. Those CHECK constraints are a proposal and are not part of the live migration history.

Leave `LEGACY_RELEASE_AUTOMATION` unset. Automatic Legacy release stays off unless that variable is exactly `true`. Production startup refuses to run if it is set to `true`.

## 1. PostgreSQL hosting requirements

- PostgreSQL 15 or newer. The local development server used for validation should be confirmed with `SELECT version()` on the new database. Hosted PostgreSQL 16 is a suitable default.
- The database role that runs the first migration must be allowed to create the `uuid-ossp` extension, or the host must install that extension before `prisma migrate deploy`.
- Start with at least 20 GB of storage. Vault files are stored outside PostgreSQL, but database backups, indexes, and audit rows still grow with household use. Enable storage alerts before the disk is full.
- Use a dedicated database, for example `familyos_prod`. Do not reuse `familyos` or `familyos_test`.
- Require TLS for every remote connection. Put `sslmode=require` in `DATABASE_URL`. Prefer `sslmode=verify-full` when the host provides a CA certificate.
- Keep PostgreSQL off the public internet. Allow connections only from the backend host, a private network, or a tightly restricted administrator address.
- Use separate credentials for the application and for migrations if the host supports two roles. The migration role needs permission to change schema. The application role needs permission to read and write rows, and does not need permission to drop the database.
- Enable automated backups and point-in-time recovery if the host offers them.
- Turn on connection, disk, CPU, and replication monitoring.

The backend is a long-running Node process. A small Prisma connection pool is enough for one server. If the host requires PgBouncer in transaction mode, add `pgbouncer=true` to `DATABASE_URL` and keep the Prisma connection limit low. Do not point production at a pooler until a restore test has succeeded with the same connection settings.

## 2. Environment variable names

Set these on the backend host. Do not commit them.

| Name | Production use |
| --- | --- |
| `DATABASE_URL` | Hosted PostgreSQL URL for the empty production database, including TLS. |
| `NODE_ENV` | `production` |
| `PORT` | Port the host expects, often `3000`. |
| `JWT_SECRET` | A long random secret that is not the development secret. |
| `JWT_ACCESS_TTL_SECONDS` | Access token lifetime. The default is 900. |
| `JWT_REFRESH_TTL_SECONDS` | Refresh token lifetime. The default is 2592000. |
| `TRUST_PROXY` | `true` when the API sits behind the host's HTTPS proxy. |
| `COOKIE_SECURE` | Leave unset in production. Production cookies are already marked Secure. |
| `REGISTER_OTP_ENABLED` | Set deliberately. Do not copy a development value without checking delivery. |
| `BREVO_API_KEY` | Email delivery secret, if Brevo is used. |
| `BREVO_SENDER_EMAIL` | Verified sender address. |
| `BREVO_SENDER_NAME` | Sender name. |
| `RECOVERY_DELIVERY_URL` | Recovery delivery endpoint, if used. |
| `RECOVERY_DELIVERY_TOKEN` | Recovery delivery secret, if used. |
| `LEGACY_RELEASE_AUTOMATION` | Leave unset. |
| `FAMILYOS_TEST_DB` | Leave unset. |
| `LEGACY_SIMULATION` | Leave unset. |

`backend/.env.example` shows the names only. It does not contain real credentials.

## 3. Database creation procedure

1. Create an empty PostgreSQL database named `familyos_prod`, or another name that is not `familyos` or `familyos_test`.
2. Create the application role and, if possible, a separate migration role.
3. Grant the migration role permission to connect and to create objects in that database.
4. Restrict network access to the backend and to the administrator path used for migrations and backups.
5. Store the connection URL in the host's secret store. Do not put it in Git.
6. Confirm the new database has no tables other than the PostgreSQL catalog.

Do not restore a dump from `familyos` or `familyos_test` into this database.

## 4. Prisma migration deployment procedure

From the `backend` directory, with `DATABASE_URL` pointing only at the new production database:

```bash
npx prisma generate
npx prisma migrate deploy
npx prisma migrate status
```

`migrate deploy` applies committed folders that are not yet recorded in `_prisma_migrations`, in timestamp order:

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
18. `20261224190000_session_epoch`
19. `20261224210000_revoked_access_tokens`
20. `20261224223000_device_login_enrollments`
21. `20261224233000_legacy_simulation`
22. `20261226133000_legacy_dispute_corrections`
23. `20261228123000_email_verification`

The init migration creates `uuid-ossp`. The vault membership migration creates the partial unique index `uq_family_memberships_one_owner`.

`20261219234000_legacy_personal_plans` deletes Legacy release rules that have no owner. On an empty production database that statement deletes nothing. Do not rewrite that migration.

After deploy, confirm the schema matches Prisma:

```bash
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --script
```

An empty diff means the database matches `schema.prisma`. Also confirm `uq_family_memberships_one_owner` exists.

A fresh local validation on PostgreSQL 18 applied all 23 migrations and reported the schema up to date. `prisma migrate diff` still proposed three index renames, because PostgreSQL truncated those long index names to 63 characters. That difference does not mean a migration failed. Do not apply the rename script as part of the first production deploy, and do not edit the existing migration files to chase the truncated names.

If `migrate status` reports a checksum error or a migration that exists in the database but not in Git, stop. Do not repair the ledger by hand and do not generate a new baseline unless a later review decides the history cannot be applied.

## 5. Backend startup procedure

1. Install dependencies in `backend`.
2. Run `npx prisma generate`.
3. Run `npx prisma migrate deploy` with the production `DATABASE_URL`.
4. Run `npm run build`.
5. Start the API with `NODE_ENV=production` and `npm start`.

Production startup refuses `familyos` and `familyos_test`. Local development on port 3000 still requires `familyos`. The test API on port 3001 still requires `familyos_test`.

No seed script is required. The API starts against an empty migrated database.

## 6. Database connectivity checks

After the API starts:

```bash
curl -fsS http://127.0.0.1:3000/health
```

A healthy API returns `{"ok":true}`. The check runs `SELECT 1` through Prisma and does not return the database name, credentials, or household data.

Also confirm:

- `npx prisma migrate status` reports that the schema is up to date.
- `users`, `refresh` or session tables, and Legacy tables contain no development rows.
- `LEGACY_RELEASE_AUTOMATION` is unset in the running process.

## 7. Backup configuration

- Take automated daily backups of the production database.
- Keep backups encrypted and outside the application server.
- Retain enough history to recover from a bad migration or an accidental delete.
- Back up vault files separately. A database dump does not contain the uploaded documents.
- Take an extra backup immediately before every future `prisma migrate deploy`.

A manual backup can use PostgreSQL's own tools:

```bash
pg_dump --format=custom --file=familyos_prod.dump "$DATABASE_URL"
```

Do not put the dump in the Git repository.

## 8. Restore testing

Restore is not proven until a dump has been loaded into a separate empty database and checked.

1. Create a disposable database that is not production, `familyos`, or `familyos_test`.
2. Restore the dump into that disposable database.
3. Point a non-production API at the restored database.
4. Confirm `/health` succeeds and `prisma migrate status` is up to date.
5. Confirm a known household can sign in only if that restore test is allowed to use production data. Otherwise check table counts and migration status only.
6. Drop the disposable database after the test.

Repeat this restore test after the first production backup and after any change to backup settings.

## 9. Rollback considerations

`prisma migrate deploy` does not undo a migration. To reverse a schema change, restore the backup taken before that deploy, or add a new reviewed migration that puts the structure back.

Do not delete rows from `_prisma_migrations` to force a retry. That makes the next deploy try to create objects that already exist.

If a deploy fails halfway, stop the API, keep the failed database unchanged, and restore the pre-deploy backup onto a new database before deciding whether to retry.

Application rollback is a previous backend build plus the database backup that matches that build. Do not start an older API against a newer schema unless that combination has been checked.

## 10. Troubleshooting

| Symptom | What to check |
| --- | --- |
| `Missing environment variable DATABASE_URL` | The host secret is not loaded into the process. |
| `production must not use the development or test database` | `NODE_ENV=production` is set, but `DATABASE_URL` still points at `familyos` or `familyos_test`. |
| `port 3000 must use familyos` | The local development guard is active because `NODE_ENV` is not `production`. |
| TLS or SSL errors | Add `sslmode=require` and confirm the host certificate. |
| `uuid_generate_v4()` does not exist | The migration role could not create `uuid-ossp`. Ask the host to enable the extension, then rerun `migrate deploy`. |
| Migration checksum mismatch | A committed migration file was edited after it was applied. Restore the original file. |
| `/health` returns 503 | The API is running but Prisma cannot reach PostgreSQL. Check the URL, TLS, firewall, and credentials. |
| Automatic Legacy release refused | Unset `LEGACY_RELEASE_AUTOMATION` and restart. |
| Empty production database shows development users | The wrong database was restored or the URL points at a development database. Stop and replace the URL. |
