# Family OS Render closed-beta deployment

This package prepares a Render closed-beta deploy. Nothing in this repository has been deployed. The requested database `familyos-beta-db` / `familyos_beta` is not confirmed as created.

Do not copy `familyos` or `familyos_test` into the beta database. Do not enable `LEGACY_SIMULATION` or `LEGACY_RELEASE_AUTOMATION`. Do not put secrets in Git.

## Why the Blueprint does not create the database

`render.yaml` defines only the backend web service `familyos-beta-api`.

A Blueprint `databases` entry named `familyos-beta-db` is unsafe until the hosting owner confirms the current state:

- If the database does not exist, applying that entry would create it.
- If the database already exists, Render attempts to apply the Blueprint configuration to that existing instance.

Connect the existing or newly created database by setting `DATABASE_URL` in the Render Dashboard. Do not create a second database with the same purpose.

`fromDatabase` is not used here. Render's internal connection string does not include `sslmode=require`. Family OS production startup requires TLS. After the database exists, paste the internal URL and add `sslmode=require` if it is missing. The API also adds `sslmode=require` in production when the URL omits it. An explicit `sslmode=disable` is still refused.

## Render web service settings

Use these values if the Blueprint is not applied. They match `render.yaml` and the existing backend scripts.

| Setting | Value |
| --- | --- |
| Service type | Web Service |
| Name | `familyos-beta-api` |
| Repository | `gaurav-tekkie/FamilyOS` |
| Branch | `main` |
| Root directory | `backend` |
| Runtime | Node |
| Node.js version | `22.22.0` (`NODE_VERSION`) |
| Plan | Paid plan `0.5c-512mb` or larger. Pre-deploy migrations are not available on Free. |
| Region | Same region as `familyos-beta-db`. The Blueprint default is `oregon` only if the database is also in Oregon. |
| Install / build command | `npm ci --include=dev && npx prisma generate && npm run build` |
| Prisma generate | `npx prisma generate` |
| Pre-deploy / migration command | `npx prisma migrate deploy` |
| Start command | `npm start` |
| Health check path | `/health` |
| Auto-deploy | Off until the hosting owner approves automatic deploys |

`npm ci --include=dev` is required because `prisma` and `typescript` are backend `devDependencies`. If `NODE_ENV=production` is present during the build, a plain `npm ci` skips those packages.

The API already reads Render's `PORT` value and listens on `0.0.0.0`. Do not hard-code `PORT=3000` on Render.

`GET /health` returns `{"ok":true}` when Prisma can run `SELECT 1`. The production HTTPS guard allows this path.

## Database connection

1. Confirm whether `familyos-beta-db` exists. If it does not, create it only after the hosting owner approves that step.
2. Use PostgreSQL 15 or newer. Render's current default is 18.
3. Set the database name to `familyos_beta` if it is still unset. The database name cannot be changed after creation.
4. Place the database and `familyos-beta-api` in the same region.
5. Copy the **internal** database URL.
6. If the URL has no query string, append `?sslmode=require`. If it already has a query string, append `&sslmode=require`.
7. Set that value as `DATABASE_URL` on `familyos-beta-api`.
8. Prefer clearing the database IP allow list after the service can connect internally. Keep a temporary allow-list entry only if an administrator must run a one-time migration or backup from outside Render.
9. Confirm the empty database has no copied development or test accounts.

Do not restore a dump from `familyos` or `familyos_test`.

Paid Render Postgres is required for backups and point-in-time recovery. Free Render Postgres expires after 30 days and does not provide backups.

## Environment variables

Use names from `backend/.env.production.example`. Set secrets only in the Render Dashboard.

| Name | Required | Description |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production`. Render also sets this at runtime. |
| `NODE_VERSION` | Yes | `22.22.0` |
| `PORT` | Provided by Render | Leave unset so Render can supply the listen port. |
| `PUBLIC_API_URL` | Yes | HTTPS URL of the beta API, such as the `onrender.com` URL. |
| `TRUST_PROXY` | Yes | `true`. Render terminates HTTPS in front of the API. |
| `CORS_ORIGIN` | Yes | Comma-separated HTTPS origins allowed to call the API. |
| `DATABASE_URL` | Yes | Internal PostgreSQL URL for `familyos_beta` with TLS. |
| `MIGRATE_DATABASE_URL` | No | Optional separate migration role URL. Unused unless the host creates that role. |
| `DATABASE_CONNECTION_LIMIT` | No | Prisma pool size. Default `5`. |
| `JWT_SECRET` | Yes | At least 32 characters. The Blueprint can generate this once. |
| `JWT_ACCESS_TTL_SECONDS` | Yes | `900` |
| `JWT_REFRESH_TTL_SECONDS` | Yes | `2592000` |
| `STORAGE_PROVIDER` | Yes | `s3` |
| `STORAGE_BUCKET` | Yes | Private bucket name |
| `STORAGE_REGION` | Yes | Bucket region, often `auto` for S3-compatible hosts |
| `STORAGE_ENDPOINT` | Yes for most S3-compatible hosts | HTTPS endpoint |
| `STORAGE_ACCESS_KEY_ID` | Yes | Server-side access key |
| `STORAGE_SECRET_ACCESS_KEY` | Yes | Server-side secret key |
| `STORAGE_FORCE_PATH_STYLE` | Recommended | `true` for many S3-compatible hosts |
| `STORAGE_SSE` | Yes | `AES256` or `aws:kms` |
| `STORAGE_KMS_KEY_ID` | Only for `aws:kms` | KMS key id |
| `BREVO_API_KEY` | If email is used | Brevo API key |
| `BREVO_SENDER_EMAIL` | If email is used | Verified sender address |
| `BREVO_SENDER_NAME` | No | Defaults to `Family OS` |
| `REGISTER_OTP_ENABLED` | No | Leave unset unless registration OTP is intentionally enabled |
| `RECOVERY_DELIVERY_URL` | No | Optional recovery webhook |
| `RECOVERY_DELIVERY_TOKEN` | No | Optional recovery webhook token |
| `FAMILYOS_TEST_DB` | Leave unset | Production refuses this flag |
| `LEGACY_SIMULATION` | Leave unset | Production refuses this flag |
| `LEGACY_RELEASE_AUTOMATION` | Leave unset | Automatic Legacy release stays off |

Production startup refuses:

- `familyos` or `familyos_test`
- a database URL without TLS
- local disk storage
- missing object-storage credentials or encryption
- a non-HTTPS API URL, CORS origin, or storage endpoint
- `TRUST_PROXY` other than `true`
- Legacy simulation or automatic Legacy release

## Prisma migrations

There are 23 committed migrations in `backend/prisma/migrations`.

On a paid web service, `preDeployCommand` runs:

```bash
npx prisma migrate deploy
```

If the first deploy happens before the pre-deploy command can run, apply the same command once from a trusted admin path with `DATABASE_URL` pointing only at `familyos_beta`.

Verify:

```bash
npx prisma migrate status
```

The schema is ready when status reports that the database is up to date.

Do not use `prisma db push`. Do not use `prisma migrate reset`. Do not run these commands against `familyos` or `familyos_test`.

## Object storage

No bucket has been created. Production must use a private S3-compatible bucket. The API is the only download path.

Required adapter settings:

- `STORAGE_PROVIDER=s3`
- `STORAGE_BUCKET`
- `STORAGE_REGION`
- `STORAGE_ACCESS_KEY_ID`
- `STORAGE_SECRET_ACCESS_KEY`
- `STORAGE_SSE=AES256` or `aws:kms`
- `STORAGE_ENDPOINT=https://...` when the provider is not AWS
- `STORAGE_FORCE_PATH_STYLE=true` when the provider requires path-style URLs
- `STORAGE_KMS_KEY_ID` only when `STORAGE_SSE=aws:kms`

Bucket requirements:

- Private bucket
- No public-read ACL
- No public or permanent download URLs
- HTTPS endpoint
- Server-side encryption
- Versioning or an equivalent object backup
- Credentials stored only on the API service

Vault objects use the document key layout already stored in PostgreSQL. Profile photos use the `profile-photos/` prefix in the same bucket.

## Backups

Real backups are not configured yet.

PostgreSQL checklist:

- Use a paid Render Postgres plan
- Enable automated backups and point-in-time recovery
- Take a manual dump before the first `prisma migrate deploy` and before later migrations
- Keep dumps encrypted and outside Git
- Retain dumps for at least 14 days

Vault object checklist:

- Enable bucket versioning
- Keep a separate copy or replication target if the provider supports it
- Do not make the backup bucket public

Profile-photo checklist:

- Photos live under `profile-photos/` in the same private bucket
- Versioning covers overwritten or deleted photos
- Database rows store `object:` keys, not public URLs

Restore test:

1. Create a disposable database that is not `familyos`, `familyos_test`, or `familyos_beta`.
2. Restore a dump into that disposable database with `backend/scripts/restore-database.mjs`.
3. Confirm `npx prisma migrate status`.
4. Confirm object versions or a restored private copy of Vault files and profile photos.
5. Start a non-production API against the restored resources only if that test is approved.
6. Confirm `/health` and that an unauthorized download is rejected.
7. Drop the disposable database after the test.

The restore script refuses `familyos` and `familyos_test`.

## Monitoring

Alert on:

- API process down
- `/health` failing
- Database disk, CPU, and connections
- Backup or point-in-time recovery failure
- Object-storage errors
- TLS certificate expiry

Do not log tokens, passwords, storage secrets, or document contents.

## Manual steps for the hosting developer

1. Confirm whether `familyos-beta-db` already exists. Do not create a duplicate.
2. If it does not exist, create it only after approval, with database name `familyos_beta`, PostgreSQL 15+, and a paid plan if backups are required.
3. Create a private S3-compatible bucket and credentials. Do not make the bucket public.
4. Apply this Blueprint only after the hosting owner approves the Git change and a manual deploy.
5. Apply `render.yaml`, or create `familyos-beta-api` with the settings above.
6. Keep auto-deploy off.
7. Set the secret environment variables in the Dashboard.
8. Set `PUBLIC_API_URL` to the HTTPS service URL after the service exists.
9. Deploy manually.
10. Confirm `/health` over HTTPS.
11. Confirm `npx prisma migrate status` against `familyos_beta` only.
12. Set the mobile production `EXPO_PUBLIC_API_URL` to the same HTTPS API before a device build.

## Expected costs

These are Render list prices and planning ranges, not quotes:

- Web service `0.5c-512mb`: USD 7 per month
- Postgres `0.1c-256mb`: USD 6 per month, plus storage at USD 0.30 per GB
- Postgres `0.5c-1g`: USD 19 per month if the smallest paid database is too small
- Free web and Free Postgres plans exist, but Free web services spin down and Free Postgres has no backups and expires after 30 days
- Object storage: often free at a small starting quota, then a few dollars per month
- Domain, Apple, Google, and Expo costs are unchanged from `docs/production-deployment-handoff.md`

No paid service has been purchased by this task.

## Remaining blockers

- `familyos-beta-db` is not confirmed as created
- No object-storage bucket or credentials exist
- `PUBLIC_API_URL` and `CORS_ORIGIN` are unknown until the service URL exists
- No Render service has been created or modified
