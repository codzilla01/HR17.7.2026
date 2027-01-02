# HRMS Pro — License Server

خادم ترخيص مستقل لتطبيق HRMS. يحتفظ بقاعدة التراخيص المركزية في PostgreSQL (Supabase) ويصدر إثباتات ECDSA P-256 يتحقق منها تطبيق Desktop محلياً.

## Architecture

- License Server: Node.js HTTP API + PostgreSQL adapter (`pg`).
- Supabase: schema `hrms_license` فقط لهذا المنتج.
- Electron/Desktop: يحتفظ ببيانات التطبيق المحلية ونسخة proof الموقعة لاستخدام Offline ضمن Grace Period.
- NestJS Cloud API: يبقى على PostgreSQL المستقل الخاص به؛ لا اتصال بينه وبين Supabase License schema.
- المفتاح الخاص ECDSA يبقى على خادم الترخيص في `SIGNING_KEY_FILE` ولا يوضع في قاعدة البيانات أو تطبيق Desktop.

## Runtime configuration

1. Copy `.env.example` to `.env` on the server.
2. Set `DATABASE_URL` to a PostgreSQL login that is a member of the restricted `hrms_license_api` role. Do not use a Supabase `service_role` key, owner, or superuser.
3. Set a strong `ADMIN_API_KEY` using a secret manager/environment injection.
4. Preserve the existing production signing key at `data/private.pem`. Do not generate a replacement during migration.
5. Set `CORS_ORIGINS` only if a trusted browser-based admin UI needs it. Desktop requests do not require browser CORS.

Required environment variables:
- `DATABASE_URL`
- `ADMIN_API_KEY`
- `SIGNING_KEY_FILE` (defaults to `./data/private.pem`)

Optional: `PORT` (4000), `GRACE_DAYS` (7), `PG_POOL_MAX` (10), `PG_IDLE_TIMEOUT_MS` (30000), `PG_CONNECTION_TIMEOUT_MS` (10000), `CORS_ORIGINS`.

## Database setup

The SQL in `migrations/001_hrms_license.sql` is a review artifact. It has **not** been executed against Supabase. Review and apply it separately only after provisioning the restricted login role and approving the production data migration.

The adapter expects:
- `hrms_license.licenses`
- `hrms_license.activations`
- `hrms_license.events`
- `hrms_license.rate_limits` (reserved for the distributed limiter phase)

Do not expose this schema through the Supabase Data API. Do not grant access to `anon` or `authenticated`.

## Run

```bash
cd license-server
npm install
# Configure DATABASE_URL, ADMIN_API_KEY and SIGNING_KEY_FILE in the environment.
node server.js
```

Health check: `GET /api/v1/health`. The service reports healthy only after PostgreSQL connectivity succeeds.

## API v1

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/v1/health` | GET | Service and PostgreSQL health |
| `/api/v1/activate` | POST | Atomic activation and seat enforcement |
| `/api/v1/verify` | POST | Verify active device and issue fresh proof |
| `/api/v1/deactivate` | POST | Remove device activation |
| `/api/v1/admin/licenses` | GET | List licenses and activated device IDs (Bearer) |
| `/api/v1/admin/licenses` | POST | Create license (Bearer) |
| `/api/v1/admin/licenses/:key` | PATCH | Change status, expiry, seats, email, reset devices (Bearer) |
| `/api/v1/admin/log` | GET | Read audit events (Bearer) |

The response shape and ECDSA proof payload remain compatible with the current Desktop `LicenseVerifier`.

## Docker Compose

```bash
cp .env.example .env
# Edit .env with real secrets and DB credentials.
docker compose up -d --build
```

Compose binds the service to localhost; expose it through a TLS reverse proxy. Keep `data/private.pem` on a persistent protected volume and back it up securely.

## Migration safety gates

- No automatic SQLite-to-PostgreSQL data import is performed by this server.
- Do not start the new server against an empty schema until production licenses/devices/events have been exported and reconciled.
- Keep the original SQLite database and current ECDSA keypair as rollback material.
- Rate limiting in this API version is process-local; distributed PostgreSQL-backed rate limiting is a separate required hardening step before multi-instance production.
- Run API contract tests and a real PostgreSQL concurrency/RLS integration suite before cutover.

## Vercel Preview

The `api/[...path].js` entrypoint adapts the existing HTTP API to Vercel Functions. Configure the Vercel project root directory as `license-server` and provide `DATABASE_URL`, `ADMIN_API_KEY`, and the unchanged existing ECDSA PEM key as the sensitive `SIGNING_PRIVATE_KEY` environment variable. The serverless adapter uses `/tmp` only for runtime scratch space; persistent license data stays in PostgreSQL. Do not deploy until the `hrms_license` schema and restricted database login are provisioned and verified. Keep the Preview project separate from the production project.
