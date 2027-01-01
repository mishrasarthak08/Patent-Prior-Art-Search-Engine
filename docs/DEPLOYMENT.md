# Running and deploying

## Local development (no Docker, no paid keys)

Requirements: Python 3.12 and Node 22 with npm 11 (`npm install -g npm@11`).

```bash
python3.12 -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt -r backend/requirements-dev.txt
cp .env.example .env            # set JWT_SECRET_KEY; the other defaults suit local development
uvicorn backend.app.main:app --port 8000
```

On first start the backend:

- creates `data/app.db` (SQLite) and migrates it;
- seeds the demo organisation and accounts (`DEMO_MODE=true`);
- loads the EP corpus (573 documents);
- downloads the local embedding model, about 65 MB, into `data/models/`;
- builds the dense index in the background, which takes about 3 minutes.

Searches work immediately but run lexical-only until the dense index is ready. `GET /ready`
reports its state.

```bash
cd frontend && npm ci && npm run dev     # http://localhost:3000, proxies /api to :8000
```

If the backend runs elsewhere, set `BACKEND_INTERNAL_URL` when running `npm run dev` or
`npm run build`. The rewrites are fixed at build time.

**Demo accounts.** The login page lists them while demo mode is on: owner, researcher, reviewer,
viewer, and "partner", a user in a second organisation used to demonstrate tenant isolation.
All are `…@demo.example.com`. Their shared password is shown on the login page. Demo mode is
refused in production.

**Emails** (password reset, invitations) are written to `data/email_spool/*.eml` unless
`EMAIL_BACKEND=smtp`.

## Docker Compose (PostgreSQL, Qdrant, backend, frontend)

```bash
cp .env.example .env     # set the four database passwords and JWT_SECRET_KEY
docker compose up --build
```

- **postgres.** Runs `deploy/postgres/init-roles.sh` on first start, which creates three roles:

  | Role | Purpose | Row-level security |
  |---|---|---|
  | `pase_owner` | owns the schema, runs migrations | subject to FORCE RLS |
  | `pase_app` | runtime role, data privileges only | NOBYPASSRLS |
  | `pase_backup` | `pg_dump` / `pg_restore` | BYPASSRLS, used for backups only |

- **migrate.** A one-off container runs `python -m backend.app.db.migrate` as `pase_owner`
  before the backend starts.
- **backend.** Connects as `pase_app` and uses the Qdrant server.
- **frontend.** The Next.js standalone server. It proxies to `http://backend:8000` and starts
  when the backend is healthy.
- Ports are bound to 127.0.0.1. If 3000 or 8000 is taken, set `FRONTEND_PORT` / `BACKEND_PORT`
  in `.env`.
- Compose runs in demo mode: demo accounts are seeded and emails go to a volume. It is for
  evaluation, not production.

Check a running stack with:

```bash
./scripts/smoke_test.sh   # health, readiness, proxy, demo login with CSRF, one search
```

## Production checklist

With `ENVIRONMENT=production`, the backend refuses to start if any of these is wrong:

- `JWT_SECRET_KEY` is a random secret of at least 32 characters;
- `DATABASE_URL` is PostgreSQL (SQLite is refused) and its role is not a superuser and has no
  BYPASSRLS;
- `DEMO_MODE=false`;
- `CORS_ORIGINS` lists explicit origins;
- `EMAIL_BACKEND=smtp` with `SMTP_HOST` set;
- `CORPUS_MODE=authentic`;
- `FRONTEND_URL` is `https://`.

In production, cookies are `Secure`, HSTS is sent, and `/docs` and `/openapi.json` are disabled.

You also need to:

- Run migrations as a release step (`python -m backend.app.db.migrate` with
  `DATABASE_ADMIN_URL`), and set `DB_AUTO_MIGRATE=false` on the app.
- Set `EXTERNAL_AI_POLICY=deny` unless you have agreements in place with the AI providers.
  Users can still force local-only processing per request.
- Put the backend behind a TLS-terminating proxy. Set `FORWARDED_ALLOW_IPS` to the proxy's
  address so rate limits use the real client address.
- Give the backend about 1.5 GB of RAM (corpus snapshot, BM25 index, embedding model) and
  persistent storage for `MODEL_CACHE_DIR`, or accept a model download on each cold start.

## Health checks

| Endpoint | Meaning |
|---|---|
| `GET /health` | The process is up. |
| `GET /ready` | The database is reachable and the corpus is loaded; returns 503 otherwise. It also reports the dense index state (`building` / `ready`). A building index does not make the service unready, because searches say they are lexical-only. |
| `GET /api/v1/system/status` | Signed-in users see the corpus fingerprint, index states, providers and external-AI policy. |

Logs are JSON lines on stdout. They never contain claim text.

## Backup and restore

```bash
# PostgreSQL: run as pase_backup (BYPASSRLS). pg_dump must match the server's major version.
python -m backend.app.db.backup_restore backup  --url postgresql://pase_backup:…@host/pase --out data/backups
python -m backend.app.db.backup_restore restore --url postgresql://pase_backup:…@host/pase --file data/backups/<file>.dump

# SQLite (local): online backup API plus an integrity check
python -m backend.app.db.backup_restore backup --url sqlite:///data/app.db --out data/backups
```

Every backup gets a SHA-256 sidecar file, and restore refuses a file whose checksum does not
match. With FORCE RLS, `pg_dump` run by any role other than `pase_backup` fails outright; it does
not silently produce a partial dump. The integration tests check that a backup as a non-bypass role is
refused, then back up, delete a row, restore, and confirm that the row is back.

## Hosted platforms (not verified)

`render.yaml` (Render Blueprint), `railway.json` (backend on Railway) and `vercel.json` (frontend
on Vercel) describe how to deploy to those platforms. **None of them has been deployed or
tested by the maintainers.** Review them before use, and note:

- The free tiers are too small for the backend.
- A managed database's default user usually owns the tables. FORCE RLS still applies to the
  owner, and the backend checks for BYPASSRLS at start-up. For the three-role setup, run
  `deploy/postgres/init-roles.sh` yourself and point `DATABASE_URL` / `DATABASE_ADMIN_URL` at
  the new roles.
- On Vercel, set `BACKEND_INTERNAL_URL` to the backend's public https URL before building.
