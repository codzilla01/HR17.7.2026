# HRMS License migration — implementation notes

## Architecture boundary

- The NestJS Cloud API and its independent PostgreSQL database are unchanged.
- Supabase is reserved for the HRMS License Service schema `hrms_license`.
- The Electron application's SQLite database remains local for offline application data and cached signed license proof.
- The ECDSA private key remains on the License Server host and is never stored in Supabase or shipped to desktop clients.

## Changes staged on this branch

- `migrations/001_hrms_license.sql`: schema, tables, constraints, indexes, forced RLS, and narrowly scoped policies. This is a review artifact only; it has not been executed.
- `postgres-store.js`: PostgreSQL persistence adapter with transaction/row-lock protection around seat allocation.
- `.env.example`: runtime configuration template; contains placeholders only.
- `package.json`: adds the `pg` driver. The legacy `sql.js` dependency is intentionally retained until the HTTP server is switched and compatibility tests pass.

## Database role provisioning

The migration creates the non-login privilege role `hrms_license_api`. Before using the adapter, provision a separate LOGIN role with a strong password, grant it membership in `hrms_license_api`, and set `DATABASE_URL` to that login. Do not use Supabase `service_role`, an owner/superuser connection, or a browser-exposed key from the desktop app.

The schema must remain excluded from Supabase Data API exposure. The policies grant access only to `hrms_license_api`; `anon` and `authenticated` receive no table privileges.

## Not yet performed

- No SQL was run against the Supabase project.
- No production SQLite data was read, exported, or migrated.
- No production keypair was rotated or replaced.
- No server deployment or production cutover was performed.
- No change was made to `cloud-api/`, its independent PostgreSQL database, or the legacy `aqari_license` schema.

## Required before cutover

1. Obtain a verified backup/export of the production `license-server/data/licenses.db` and preserve its existing ECDSA keypair.
2. Review and approve the SQL migration and restricted login-role setup.
3. Wire the HTTP API to `PostgresLicenseStore` and move admin CRUD to the same store.
4. Add migration/import tooling with staging count and checksum comparisons.
5. Run unit, concurrency, API-compatibility, RLS-denial, and restore tests.
6. Deploy only after explicit production approval.
