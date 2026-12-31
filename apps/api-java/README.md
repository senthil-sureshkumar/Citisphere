# CitiSphere API (Java)

Spring Boot 3 / Java 17 backend for CitiSphere. It talks to the **same PostgreSQL database** as the NestJS API in
`apps/api`: entities are generated from `apps/api/prisma/schema.prisma`, Prisma stays the schema owner until the last
module is ported, and the web app sees the same URLs (`/api/v1`, port 4000) and the same response shapes.

Status: **auth is ported** (login, email-code MFA, resend, `me`, sessions, revoke, logout). Everything else is still
served by `apps/api`; see `docs/development/JAVA_MIGRATION.md` for the module order. It compiles and its unit tests pass
(`mvn verify`: 171 sources, 8 tests, JDK 17, Maven 3.9). It has not yet been started against the real database, so the
entity-to-table mappings are still unverified until the first `mvn spring-boot:run`.

## Run

```bash
docker compose up -d postgres          # repo root; the database both backends share
pnpm --filter @citisphere/api prisma migrate deploy   # schema is owned by Prisma
cd apps/api-java
mvn spring-boot:run                    # http://localhost:4000/api/v1
```

Settings come from environment variables: `DB_URL` (JDBC form, default `jdbc:postgresql://localhost:5432/citisphere`),
`DB_USER`, `DB_PASSWORD`, `PORT`, `SECURE_COOKIE` (true behind HTTPS), `WEB_ORIGIN` (comma separated, enforced as an
origin check on state-changing requests when `SECURE_COOKIE` is true).

Do not run both backends on port 4000 at once; stop `apps/api` first, or set `PORT`.

## Layout

| Package            | Purpose                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| `domain`           | Generated entities and enums (`tools/generate_entities.py`). Do not edit by hand.                       |
| `repository`       | Spring Data repositories; generated empty, query methods added by hand.                                 |
| `auth`, `security` | Cookie session filter, Argon2 login, email-code MFA.                                                    |
| `tenant`           | Per-request tenant id and the Hibernate filter that scopes every query to it.                           |
| `common`           | Error type and handler (keeps the `{statusCode, message, retryAfterSeconds}` shape), ids, audit writer. |

## Rules that carry over from the NestJS API

- Tenant isolation: every tenant table extends `TenantScoped`. The Hibernate filter does not apply to `findById`, so
  use `findByIdAndOrganizationId` for lookups by id.
- Sessions are the `citisphere_session` cookie; only a sha256 digest is stored. Passwords are Argon2id and the
  existing hashes keep verifying.
- Login answers with one message for every failure and always spends one password check, so timing and wording do not
  reveal whether an account exists.

## Regenerating entities

```bash
python3 tools/generate_entities.py
```

Entities and enums are overwritten; a repository is only created when missing, so hand-written queries are safe.

## Known gaps

- Not yet started against PostgreSQL: mappings (quoted camelCase columns, Postgres enums, JSON columns) are unverified.
- Rate limiting (the NestJS `@Throttle` limits on auth routes) is not ported.
- Password reset, invitation activation, change password, MFA settings and email verification are not ported.
- If two requests race to issue a login code, the loser may surface as a server error rather than the intended 429.
