# Backup and restore runbook

The application stores relational data in Supabase PostgreSQL and uploaded files in the private `procurement-documents` Storage bucket. A database dump alone does not contain the file bytes. Treat both as one recovery set and keep credentials and archives outside the repository.

## Backup

1. Identify the Supabase project and environment. Record the project reference, backup timestamp, application commit and latest applied migration. Use a remote operator machine with `pg_dump`, a secure archive location, and short lived access to the connection string.
2. Export PostgreSQL in custom format using a **session pooler or direct connection**. Do not use the transaction pooler for `pg_dump`:

   ```sh
   umask 077
   pg_dump --dbname="$DIRECT_URL" --format=custom --no-owner --no-acl --file=eproc-db.dump
   sha256sum eproc-db.dump > eproc-db.dump.sha256
   ```

3. Export every object in the private `procurement-documents` bucket through an authorized Storage client. Preserve exact object paths and content types in a manifest. Compute a SHA-256 checksum for each file and store the object archive with the database dump. Supabase's database backups do not include Storage objects.
4. Encrypt the recovery set in the organization backup store and restrict access to recovery operators. Check retention, rotation, and restore access with the project's Supabase backup policy. Do not commit dumps, manifests containing personal data, or secrets.

## Restore rehearsal on an isolated project

1. Create a **new, empty, isolated** Supabase project with a private Storage bucket. Never point a rehearsal at the live project. Confirm the target project reference and obtain approval before any destructive production recovery.
2. Verify the dump checksum. Restore PostgreSQL to the empty target using a direct or session pooler connection:

   ```sh
   sha256sum --check eproc-db.dump.sha256
   pg_restore --dbname="$RESTORE_DATABASE_URL" --no-owner --no-acl --exit-on-error eproc-db.dump
   ```

3. Upload the archived Storage objects to the target bucket at their original paths and with their original content types. Compare object count and checksums with the manifest. Keep the bucket private.
4. Configure the app's staging Vercel environment with the restored project's URLs and keys. Run `prisma migrate status` remotely and apply any newer migrations with `prisma migrate deploy` only after reviewing the schema difference.
5. Check read-only health, a record with a document, signed download, role-scoped access, and a sample audit history in staging. Record the restore duration, backup age, discrepancies, and signoff. Discard the isolated target after the rehearsal according to retention policy.

Production restore requires an incident decision, a fresh pre-restore backup, a maintenance window, a rollback plan, and a separately approved target. Do not invoke `pg_restore` against production as a routine deployment step.
