# Family OS disaster recovery

A PostgreSQL backup does not contain Vault files or profile-photo bytes. Recovery needs the database dump and the private object store.

Do not restore over `familyos`, `familyos_test`, or a live production database. Restore into a disposable database and a separate file folder, then switch traffic only after checks pass.

## What must be backed up

1. PostgreSQL, using `pg_dump --format=custom`.
2. Vault files. In development those files are under `backend/data/uploads`. In production they are private objects in the configured bucket.
3. Profile photos. In development those files are under `backend/data/uploads`. In production they are private objects under the `profile-photos/` prefix in the same bucket.
4. The environment configuration, stored in the host secret store. Do not put secrets in Git.

Existing local profile photos remain readable until they are migrated. Do not delete `backend/data/uploads` during a backup or restore.

## Database backup

```bash
cd backend
set BACKUP_FILE=D:\backups\familyos_prod.dump
node scripts/backup-database.mjs
```

Keep dumps encrypted, off the API server, and retained for at least 14 days. Prefer the host's automated backups and point-in-time recovery when they are available. Take an extra dump immediately before `prisma migrate deploy`.

If a backup job fails, alert the hosting owner. A missed backup is a recovery gap.

## Database restore

```bash
cd backend
set DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/familyos_restore_check?sslmode=require
set BACKUP_FILE=D:\backups\familyos_prod.dump
node scripts/restore-database.mjs
```

The restore script refuses `familyos` and `familyos_test`.

After restore:

1. Run `npx prisma migrate status`.
2. Start a non-production API against the restored database only if that test is approved.
3. Confirm `/health` returns `{"ok":true}`.
4. Confirm document metadata rows still point at the expected `storageUrl` values.

## Vault file backup

Local development files:

```bash
cd backend
set BACKUP_DIR=D:\backups\vault-local
node scripts/backup-vault.mjs
```

The backup writes a SHA-256 manifest and includes local profile photos when they are still on disk. Production object storage should also enable bucket versioning. Versioning recovers an overwritten or deleted Vault object or profile photo without using a public URL.

## Vault file restore

```bash
cd backend
set BACKUP_DIR=D:\backups\vault-local
set STORAGE_LOCAL_ROOT=D:\restore\uploads
node scripts/restore-vault.mjs
```

The restore script refuses to write over `backend/data/uploads` unless `ALLOW_RESTORE_DEV_UPLOADS=true`. Restored files stay behind the same download authorization. A restored file is not public.

## Archive and deletion

Archive keeps the stored file for 15 days so restore can succeed. Purge and the 15-day cleanup delete the stored object or local file. Backup retention is separate from that archive window. A backup can still contain a file that the live system has already purged. Treat backup access as sensitive.

## Orphan detection

```bash
cd backend
node scripts/detect-vault-orphans.mjs
node scripts/detect-photo-orphans.mjs
```

These reports show counts only. They do not delete files.

## Local-to-object migration

Existing `local:` documents remain readable after production switches to object storage. Copy them later with:

```bash
cd backend
node scripts/migrate-local-vault.mjs
```

The default run is a dry run. `--apply` copies each file, checks the stored bytes, then rewrites that document to `object:`. Local files are kept. Apply requires `CONFIRM_VAULT_MIGRATION=yes` and configured object storage.

Existing local profile photos can be copied later with:

```bash
cd backend
node scripts/migrate-local-photos.mjs
```

The default run is a dry run. `--apply` copies each photo, checks the stored bytes, then rewrites that profile to `object:`. Local files are kept. Apply requires `CONFIRM_PHOTO_MIGRATION=yes`. Do not run apply against `familyos` or `familyos_test`.

## Encryption keys

- TLS certificates belong to the hosting owner.
- PostgreSQL encryption at rest belongs to the database host.
- Vault object encryption uses `STORAGE_SSE=AES256` or `aws:kms`. The hosting owner holds the bucket keys. Family OS does not invent a custom file cipher.
- `JWT_SECRET` and storage credentials stay on the server. Rotate them by issuing a new secret, restarting the API, and invalidating old sessions if the JWT secret changes.

## Recovery order

1. Restore PostgreSQL to a new database.
2. Restore Vault files and profile photos, or confirm object versions.
3. Point the API at the restored database and storage.
4. Confirm `/health`.
5. Confirm an authorized user can download a restored document and an unauthorized user cannot.
6. Only then move production traffic.
