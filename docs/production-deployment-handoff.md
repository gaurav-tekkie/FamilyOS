# Family OS production deployment handoff

This guide is for the person who will host Family OS. The repository is ready for that work. Hosted infrastructure has not been created.

For a Render closed-beta package, including `render.yaml`, service settings, and the unconfirmed `familyos-beta-db` connection steps, see `docs/render-beta-deployment.md`.

Do not copy `familyos` or `familyos_test` into production. Do not enable `LEGACY_SIMULATION` or `LEGACY_RELEASE_AUTOMATION`. Do not put secrets in Git.

## Responsibilities

### Developer

Completed in this repository:

- Local Vault storage for development and tests
- Private S3-compatible Vault storage adapter for production
- Existing `local:` documents remain readable
- Upload type and size checks
- Production HTTPS, CORS, TLS, and startup guards
- Production environment template with names and safe examples
- Backup, restore, orphan-detection, and dry-run migration scripts
- Android and iOS production build settings that require an HTTPS API URL

### Hosting owner

Requires hosted infrastructure:

- Backend host with HTTPS reverse proxy
- PostgreSQL 15 or newer, private network, TLS, backups
- Private S3-compatible bucket with encryption and versioning
- DNS, TLS certificates, firewall rules
- Production secrets
- `prisma migrate deploy`
- Backup jobs and a restore drill

### Manual

Requires account ownership or a physical device:

- Choose and pay for hosting if a free tier is not enough
- Create the Expo, Apple, and Google accounts used for builds
- Set `EXPO_PUBLIC_API_URL` for the production build
- Install a production build on a real Android phone and iPhone
- Confirm document picker, biometrics, download, and preview on those devices
- Confirm profile-photo upload, display, replacement, and removal on those devices

## 1. Backend hosting requirements

- Node.js 22 or newer
- A long-running process or container for `backend`
- HTTPS reverse proxy in front of the API
- `TRUST_PROXY=true`
- Outbound HTTPS to PostgreSQL, object storage, and Brevo
- Disk is not used for production Vault files or profile photos

Start:

```bash
cd backend
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build
npm start
```

## 2. PostgreSQL hosting requirements

- PostgreSQL 15+
- Database name other than `familyos` or `familyos_test`
- `sslmode=require` or stricter
- Separate migration and application roles if the host allows it
- No public database port
- Automated backups and point-in-time recovery if available

Use `MIGRATE_DATABASE_URL` only during `prisma migrate deploy`. Run the API with the application role in `DATABASE_URL`.

Do not use `prisma db push` or `prisma migrate reset`.

## 3. Object storage requirements

Use a private S3-compatible bucket. Suitable low-cost options include Cloudflare R2, Backblaze B2, or another S3-compatible host with a free or low entry tier. No provider has been provisioned.

Required:

- Private bucket
- No public-read ACL
- No public download URLs
- HTTPS endpoint
- Server-side encryption
- Versioning or an equivalent backup
- Credentials that exist only on the API server

The Expo app never receives storage credentials. Every upload and download still goes through the Family OS API and the existing Vault permission checks. Profile photos use the same private bucket under the `profile-photos/` prefix and stay behind the existing profile authorization checks.

## 4. Environment variable names

See `backend/.env.production.example`.

| Name | Purpose |
| --- | --- |
| `NODE_ENV` | `production` |
| `PORT` | API port |
| `PUBLIC_API_URL` | HTTPS API URL |
| `TRUST_PROXY` | `true` behind the HTTPS proxy |
| `CORS_ORIGIN` | HTTPS web origins, comma-separated |
| `DATABASE_URL` | Application database URL with TLS |
| `MIGRATE_DATABASE_URL` | Optional migration role URL |
| `DATABASE_CONNECTION_LIMIT` | Optional Prisma pool size, default 5 |
| `JWT_SECRET` | Token signing secret |
| `JWT_ACCESS_TTL_SECONDS` | Access token lifetime |
| `JWT_REFRESH_TTL_SECONDS` | Refresh token lifetime |
| `STORAGE_PROVIDER` | `s3` in production |
| `STORAGE_BUCKET` | Private bucket name |
| `STORAGE_REGION` | Bucket region |
| `STORAGE_ENDPOINT` | HTTPS S3-compatible endpoint, if required |
| `STORAGE_ACCESS_KEY_ID` | Server-side storage key |
| `STORAGE_SECRET_ACCESS_KEY` | Server-side storage secret |
| `STORAGE_FORCE_PATH_STYLE` | `true` for many S3-compatible hosts |
| `STORAGE_SSE` | `AES256` or `aws:kms` |
| `STORAGE_KMS_KEY_ID` | Required only for `aws:kms` |
| `BREVO_API_KEY` | Email delivery secret |
| `BREVO_SENDER_EMAIL` | Verified sender |
| `BREVO_SENDER_NAME` | Sender name |
| `REGISTER_OTP_ENABLED` | Set deliberately |
| `LEGACY_RELEASE_AUTOMATION` | Leave unset |
| `LEGACY_SIMULATION` | Leave unset |
| `FAMILYOS_TEST_DB` | Leave unset |

## 5. Required secrets

- `DATABASE_URL`
- `JWT_SECRET`
- `STORAGE_ACCESS_KEY_ID`
- `STORAGE_SECRET_ACCESS_KEY`
- `BREVO_API_KEY`, if email is used
- TLS private key, held by the host or proxy

## 6. Network and firewall

- Expose only 443 on the public API hostname
- Keep PostgreSQL and the bucket off the public internet where the host allows it
- Allow the API host to reach PostgreSQL and object storage
- Allow the hosting owner's admin path for migrations and backups

## 7. TLS certificates

- Use a certificate for the API hostname
- Redirect HTTP to HTTPS at the proxy
- Forward `X-Forwarded-Proto: https`
- Production startup refuses a non-HTTPS `PUBLIC_API_URL`

## 8. Prisma migration procedure

```bash
cd backend
npx prisma migrate deploy
npx prisma migrate status
```

Use the production database URL. Do not rename the three truncated PostgreSQL indexes.

## 9. Backup configuration

Follow `docs/disaster-recovery.md`. Back up PostgreSQL and Vault files separately. Enable bucket versioning.

## 10. Restore procedure

Restore into a disposable database and a separate file folder. Confirm metadata, file integrity, and permission checks before any cutover.

## 11. Health checks

`GET /health` returns `{"ok":true}` when Prisma can run `SELECT 1`. The production HTTPS guard allows this path so a proxy can probe the API.

## 12. Monitoring

Alert on:

- API process down
- `/health` failing
- Database disk, CPU, and connection saturation
- Backup job failure
- Object storage errors
- TLS certificate expiry

Do not log tokens, passwords, storage secrets, or document contents.

## 13. Deployment verification checklist

- Production refuses `familyos` and `familyos_test`
- `LEGACY_RELEASE_AUTOMATION` is unset
- `/health` succeeds over HTTPS
- A user can register only through the intended production email settings
- Vault upload and download work for an authorized user
- A private document stays hidden from other members
- The production app uses an HTTPS API URL
- No development secrets are present in the app build

## 14. Rollback

1. Stop the new API process.
2. Start the previous backend build.
3. If a migration changed the schema, restore the pre-deploy database backup onto a new database and point the previous build at that restore.
4. Keep the failed database unchanged until the cause is known.

## 15. Estimated recurring costs

These are planning ranges, not quotes:

- Backend host: free to about USD 5-12 per month for a small instance
- PostgreSQL: free to about USD 0-15 per month at the low end
- Object storage: often free at a small starting quota, then a few dollars per month
- Domain: about USD 10-20 per year
- Apple Developer Program: USD 99 per year, required for iOS distribution
- Google Play: one-time USD 25, required for Play distribution
- Expo Build: a free tier may be enough for occasional builds

No paid service has been purchased.

## Mobile build notes

Android application ID: `com.familyos.app`  
iOS bundle identifier: `com.familyos.app`  
Production EAS profile: `production`

Set `EXPO_PUBLIC_API_URL` to the HTTPS API before a production build. The preview profile still points at a local LAN HTTP address for development testing.

iOS needs an Apple Developer account, a registered bundle identifier, and device testing outside Expo Go for Face ID. Android release signing is handled by EAS credentials. Neither app has been submitted to a store.
