# HRMS Cloud API

NestJS + PostgreSQL service for the SaaS edition. The existing Electron/SQLite application remains independent and unchanged.

## Local setup

1. Install Node.js 22 and PostgreSQL 16+.
2. Create a dedicated runtime database role that is **not** a superuser and does **not** have BYPASSRLS. Use a separate privileged migration role for schema migrations.
3. Copy `.env.example` to `.env`. Generate two different random secrets of at least 32 characters for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
4. Set `DATABASE_URL` to the restricted runtime role, then run `npm install`.
5. Run migrations using the privileged migration connection: `npx prisma migrate deploy`.
6. Run `npx prisma generate`, then `npm run start:dev`.

API prefix: `/api/v1`.

## Authentication

- Access tokens are short-lived JWTs (default 10 minutes), signed with HS256 and checked for issuer, audience, token purpose, user status, tenant status and authVersion.
- Refresh tokens use a separate secret and are stored only as SHA-256 hashes of their random JTI values.
- Refresh rotation is transactional. Reuse of a revoked token revokes the remaining sessions in that token family.
- Refresh tokens are delivered only in an HttpOnly, SameSite=Strict cookie scoped to `/api/v1/auth`; production also sets Secure.
- Login and refresh endpoints have stricter per-IP throttling. MFA and password-reset/invitation flows remain future work.

## Tenant isolation

- Tenant identity comes only from a verified access/refresh token, never from request body or query parameters.
- All tenant-owned queries run through `PrismaService.withTenant`, which sets transaction-local `app.tenant_id`.
- PostgreSQL RLS is enabled and forced on Branch, User, Employee, Role, UserRole, RolePermission, AuditLog and RefreshSession.
- Composite foreign keys bind employee-to-branch and user-to-role relationships to the same tenant.
- The runtime database role must be NOSUPERUSER and NOBYPASSRLS. Table owners and superusers can bypass ordinary RLS protections; use a separate migration owner and restricted application role.
- The Tenant directory table is intentionally not RLS-protected so login can resolve a tenant slug before authentication. Unauthenticated queries select only the tenant ID and status; authenticated tenant profile reads are scoped by the verified tenant ID.

## Security controls

Helmet headers, allow-listed credentialed CORS, DTO validation with unknown-field rejection, rate limiting, transaction-scoped RLS context, short access-token lifetime, refresh rotation/reuse detection, and audit records for branch/employee creation.

## Endpoints

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `GET /api/v1/tenants/me`
- `GET|POST /api/v1/branches`
- `GET|POST /api/v1/employees`
- `GET /api/v1/audit-logs`

## Validation

The PostgreSQL integration suite is enabled when `DATABASE_URL` points to a dedicated non-superuser, NOBYPASSRLS application role after migrations are deployed. It covers cross-tenant reads, writes, employee/branch foreign keys and role assignments. Without a database URL, that suite is explicitly skipped; unit tests and Prisma validation remain runnable.

## Remaining before production

MFA/TOTP, password reset and invitation flows, admin-managed authVersion increments, audit retention/immutability controls, shared Redis-backed rate-limit storage for multi-instance deployments, secret-manager integration, backup/restore drills, production migration review and independent penetration testing are still required.

## Compatibility

The root Electron app, local sql.js database, existing SQLite schema and offline workflow are not modified by this cloud API hardening branch.
