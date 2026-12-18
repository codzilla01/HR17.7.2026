# HRMS Cloud API
NestJS + PostgreSQL service for the SaaS edition. The existing Electron/SQLite application remains independent and unchanged.

## Local setup
1. Install Node.js 22 and PostgreSQL 16+.
2. Copy `.env.example` to `.env`; configure database credentials and a unique JWT secret (32+ random bytes).
3. `npm install`
4. `npx prisma generate`
5. `npx prisma migrate dev --name init`
6. `npm run start:dev`

API prefix: `/api/v1`.

## Initial endpoints
- `POST /api/v1/auth/login`
- `GET /api/v1/tenants/me`
- `GET|POST /api/v1/branches`
- `GET|POST /api/v1/employees`
- `GET /api/v1/audit-logs`

## Security boundaries
- Tenant identity is derived from a verified signed access token; caller-supplied tenant IDs are never authoritative.
- Tenant-scoped controllers explicitly constrain queries by `tenantId`.
- Role permissions are checked server-side for write operations.
- This is an initial foundation, not a production-ready public SaaS release. Before production: implement refresh-token rotation/revocation, MFA, account registration/invitations, rate limiting, security headers, audit-write service, PostgreSQL RLS policies and migration verification, secret management, backups, and full cross-tenant integration tests.
- Never commit real secrets. Use TLS in deployed environments.

## Compatibility
The root Electron app, local sql.js database, existing SQLite schema, and offline workflow are not modified by this cloud API foundation.